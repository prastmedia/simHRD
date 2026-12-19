import express from 'express';
import fs from 'node:fs';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI, Type } from '@google/genai';
import dotenv from 'dotenv';

import verifySyncHandler from './api/attendance/verify-sync.ts';
import { checkDatabaseReady } from './server/db.ts';
import { registerAuthRoutes, getSessionUser } from './server/auth.ts';
import { registerDocumentRoutes } from './server/document-routes.ts';

dotenv.config();

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT || 3000);

  app.use(express.json({ limit: '15mb' }));

  // Server-side authentication backed by MariaDB; no client-side password checks.
  registerAuthRoutes(app);
  registerDocumentRoutes(app);

  // AI endpoints must never be publicly callable.
  app.use('/api/ai', async (req, res, next) => {
    try {
      const user = await getSessionUser(req);
      if (!user) return res.status(401).json({ error: 'Sesi login diperlukan.' });
      return next();
    } catch {
      return res.status(503).json({ error: 'Layanan autentikasi belum tersedia.' });
    }
  });

  // Initialize Gemini API client on server-side with custom User-Agent
  const getGeminiClient = () => {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
      return null;
    }
    return new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  };

  // Resilient multi-tier model invoker using supported Gemini models
  const generateGeminiContentWithFallback = async (ai: GoogleGenAI, requestPayload: any) => {
    const candidateModels = ['gemini-4-hydrogen', 'gemini-3.5-flash-lite'];
    let lastError: any = null;

    for (let i = 0; i < candidateModels.length; i++) {
      const model = candidateModels[i];
      try {
        const response = await ai.models.generateContent({
          ...requestPayload,
          model,
        });
        return response;
      } catch (err: any) {
        lastError = err;
        const msg = err?.message || String(err);
        const code = err?.status || err?.code;
        const isTemporary =
          code === 503 ||
          code === 429 ||
          code === 404 ||
          msg.includes('high demand') ||
          msg.includes('UNAVAILABLE') ||
          msg.includes('overloaded') ||
          msg.includes('RESOURCE_EXHAUSTED');

        if (isTemporary && i < candidateModels.length - 1) {
          console.warn(
            `Model ${model} temporarily unavailable (${code || 'spike'}). Retrying with ${candidateModels[i + 1]}...`
          );
          continue;
        }
        break;
      }
    }
    throw lastError || new Error('All Gemini model candidates exhausted');
  };

  // API 1: Health check
  // Liveness: confirms the Node process and HTTP server are responding.
  app.get('/api/health', (req, res) => {
    res.json({ status: 'ok', time: new Date().toISOString() });
  });

  // Readiness: confirms the MariaDB connection is available.
  // Kept separate from liveness so orchestrators can distinguish a live process
  // from a service that is not yet ready to serve persistent HRD data.
  app.get('/api/ready', async (_req, res) => {
    const databaseReady = await checkDatabaseReady();
    if (!databaseReady) {
      return res.status(503).json({
        status: 'not_ready',
        database: 'unavailable',
        time: new Date().toISOString(),
      });
    }
    return res.json({
      status: 'ready',
      database: 'connected',
      time: new Date().toISOString(),
    });
  });

  // API 1B: Offline Attendance Sync Anti-Replay & Hash Integrity Verification
  app.post('/api/attendance/verify-sync', async (req, res) => {
    try {
      const user = await getSessionUser(req);
      if (!user) return res.status(401).json({ error: 'Sesi login diperlukan.' });
      if (user.role === 'Karyawan' && (!user.nik || String(req.body?.record?.nik || '') !== user.nik)) {
        return res.status(403).json({ error: 'Karyawan hanya dapat menyinkronkan presensi milik sendiri.' });
      }
      const origin = req.headers.origin;
      if (origin && new URL(origin).host !== req.headers.host) {
        return res.status(403).json({ error: 'Origin tidak diizinkan.' });
      }
      return verifySyncHandler(req, res);
    } catch {
      return res.status(503).json({ error: 'Layanan autentikasi belum tersedia.' });
    }
  });

  // API 2: AI Face ID Biometric Analyzer (Fail-Closed: returns 503 when Gemini is unavailable)
  app.post('/api/ai/analyze-face', async (req, res) => {
    try {
      const { imageBase64, nama } = req.body;
      if (!imageBase64) {
        return res.status(400).json({ error: 'imageBase64 parameter is required' });
      }

      const ai = getGeminiClient();
      if (!ai) {
        return res.status(503).json({
          success: false,
          failClosed: true,
          error: 'GEMINI_API_KEY belum dikonfigurasi. Analisis sekunder AI ditolak (fail-closed).',
        });
      }

      try {
        const cleanBase64 = imageBase64.replace(/^data:image\/\w+;base64,/, '');
        const imagePart = {
          inlineData: {
            mimeType: 'image/jpeg',
            data: cleanBase64,
          },
        };

        const prompt = `Analisa foto wajah karyawan (${nama || 'Karyawan'}) ini untuk audit keamanan presensi HR.
Evaluasi karakteristik biometrik wajah berikut dalam format JSON (jangan menebak jika foto blur/gelap/tidak jelas):
- polaWajah:Deskripsi pola geometri kontur wajah
- modelRambut:Deskripsi gaya & warna rambut (singkat)
- bentukWajah:Bentuk oval/bulat/persegi/lonjong
- mata:Karakteristik mata
- alis:Bentuk alis
- hidung:Bentuk hidung
- mulut:Bentuk bibir/mulut
- telinga:Tipe telinga
- dagu:Bentuk dagu dan garis rahang
- pipi:Kontur tulang pipi
- jidat:Bentuk dahi/jidat
- scoreLiveness:Skala 0-100 persen indikasi wajah asli manusia live (bukan cetakan kertas/foto layar)
- kualitasPencahayaan:Kualitas foto (Sangat Baik / Cukup / Redup)
- rincianKeamanan:Catatan ringkas keamanan verifikasi biometrik`;

        const response = await generateGeminiContentWithFallback(ai, {
          contents: {
            parts: [imagePart, { text: prompt }],
          },
          config: {
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                polaWajah: { type: Type.STRING },
                modelRambut: { type: Type.STRING },
                bentukWajah: { type: Type.STRING },
                mata: { type: Type.STRING },
                alis: { type: Type.STRING },
                hidung: { type: Type.STRING },
                mulut: { type: Type.STRING },
                telinga: { type: Type.STRING },
                dagu: { type: Type.STRING },
                pipi: { type: Type.STRING },
                jidat: { type: Type.STRING },
                scoreLiveness: { type: Type.NUMBER },
                kualitasPencahayaan: { type: Type.STRING },
                rincianKeamanan: { type: Type.STRING },
              },
              required: ['bentukWajah', 'mata', 'hidung', 'mulut', 'scoreLiveness'],
            },
          },
        });

        const jsonText = response.text || '{}';
        const parsed = JSON.parse(jsonText);
        return res.json({ success: true, data: parsed });
      } catch (geminiErr: any) {
        console.warn('Gemini API analyzer unavailable (fail-closed):', geminiErr?.message || geminiErr);
        return res.status(503).json({
          success: false,
          failClosed: true,
          error: geminiErr?.message || 'Layanan Gemini Vision sedang tidak tersedia (fail-closed).',
        });
      }
    } catch (err: any) {
      res.status(500).json({
        success: false,
        failClosed: true,
        error: err.message || 'Gagal menganalisa wajah dengan AI',
      });
    }
  });

  // API 3: AI Face ID Comparison & Anti-Spoofing Verification (Fail-Closed: NEVER auto-verifies)
  app.post('/api/ai/compare-faces', async (req, res) => {
    try {
      const { liveImageBase64, referenceImageBase64, namaKaryawan, nik } = req.body;
      if (!liveImageBase64 || !referenceImageBase64) {
        return res.status(400).json({ error: 'liveImageBase64 and referenceImageBase64 are required' });
      }

      const ai = getGeminiClient();
      if (!ai) {
        return res.status(503).json({
          success: false,
          failClosed: true,
          error: 'GEMINI_API_KEY belum dikonfigurasi. Verifikasi sekunder AI ditolak (fail-closed).',
          data: {
            matchConfidence: 0,
            verified: false,
            isLiveHuman: false,
            livenessScore: 0,
            similarityNotes: 'Layanan AI tidak aktif.',
            securityAlert: 'Audit AI server tidak dikonfigurasi.',
          },
        });
      }

      try {
        const cleanLive = liveImageBase64.replace(/^data:image\/\w+;base64,/, '');
        const cleanRef = referenceImageBase64.replace(/^data:image\/\w+;base64,/, '');

        const livePart = {
          inlineData: {
            mimeType: 'image/jpeg',
            data: cleanLive,
          },
        };

        const refPart = {
          inlineData: {
            mimeType: 'image/jpeg',
            data: cleanRef,
          },
        };

        const prompt = `Anda adalah Auditor Sekunder Keamanan Face ID HRD.
Foto 1 adalah: Kamera Live Scan Presensi.
Foto 2 adalah: Foto Referensi Karyawan terdaftar (${namaKaryawan || ''} - NIK: ${nik || ''}).

Bandingkan kedua wajah dengan ketat dan objektif:
1. matchConfidence: Persentase kemiripan (0 - 100). Jika ragu atau orang berbeda, beri nilai rendah dan verified = false.
2. verified: true HANYA jika sangat yakin orang yang sama (matchConfidence >= 75), false jika ragu atau berbeda.
3. isLiveHuman: true jika Foto 1 tampak manusia langsung, false jika tampak layar HP/foto cetak/manipulasi.
4. livenessScore: Skor keaslian liveness (0 - 100).
5. similarityNotes: Penjelasan perbandingan objektif.
6. securityAlert: Peringatan bila ada indikasi perbedaan identitas atau spoofing.`;

        const response = await generateGeminiContentWithFallback(ai, {
          contents: {
            parts: [livePart, refPart, { text: prompt }],
          },
          config: {
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                matchConfidence: { type: Type.NUMBER },
                verified: { type: Type.BOOLEAN },
                isLiveHuman: { type: Type.BOOLEAN },
                livenessScore: { type: Type.NUMBER },
                similarityNotes: { type: Type.STRING },
                securityAlert: { type: Type.STRING },
              },
              required: ['matchConfidence', 'verified', 'isLiveHuman', 'livenessScore', 'similarityNotes'],
            },
          },
        });

        const jsonText = response.text || '{}';
        const parsed = JSON.parse(jsonText);
        return res.json({ success: true, data: parsed });
      } catch (geminiErr: any) {
        console.warn('Gemini Face comparison unavailable (fail-closed):', geminiErr?.message || geminiErr);
        return res.status(503).json({
          success: false,
          failClosed: true,
          error: geminiErr?.message || 'Layanan perbandingan Gemini AI gagal merespons (fail-closed).',
          data: {
            matchConfidence: 0,
            verified: false,
            isLiveHuman: false,
            livenessScore: 0,
            similarityNotes: 'Server AI gagal merespons.',
            securityAlert: 'Pemeriksaan AI gagal — tidak mengesahkan identitas secara otomatis.',
          },
        });
      }
    } catch (err: any) {
      res.status(500).json({
        success: false,
        failClosed: true,
        error: err.message || 'Gagal membandingkan biometrik wajah',
      });
    }
  });

  // API 4: AI Live Face Detector Engine & Telemetry Analysis (Fail-Closed: returns 503 if unavailable)
  app.post('/api/ai/live-detect', async (req, res) => {
    const startTime = Date.now();
    try {
      const { imageBase64 } = req.body;
      if (!imageBase64) {
        return res.status(400).json({ error: 'imageBase64 is required' });
      }

      const ai = getGeminiClient();
      if (!ai) {
        return res.status(503).json({
          success: false,
          failClosed: true,
          error: 'GEMINI_API_KEY belum dikonfigurasi. Diagnostik AI kamera tidak tersedia.',
        });
      }

      try {
        const cleanBase64 = imageBase64.replace(/^data:image\/\w+;base64,/, '');
        const imagePart = {
          inlineData: {
            mimeType: 'image/jpeg',
            data: cleanBase64,
          },
        };

        const prompt = `Analisa citra langsung dari kamera terminal presensi secara objektif:
1. faceDetected: true jika ada wajah manusia jelas terdeteksi, false jika tidak ada
2. confidence: Nilai keyakinan deteksi wajah (0 - 100)
3. isLiveHuman: true jika manusia langsung, false jika tampak layar HP/foto cetak/topeng
4. livenessScore: Skor keaslian liveness (0 - 100)
5. lightingQuality: Tingkat pencahayaan (Sangat Baik / Cukup / Kurang / Silau / Redup)
6. headPose: Deskripsi pose kepala
7. symmetryScore: Skor simetri wajah (0 - 100)
8. biometricFeatures: Ringkasan untuk 9 titik (polaWajah, mata, alis, hidung, mulut, telinga, dagu, pipi, jidat)
9. aiSummary: Ringkasan evaluasi AI`;

        const response = await generateGeminiContentWithFallback(ai, {
          contents: {
            parts: [imagePart, { text: prompt }],
          },
          config: {
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                faceDetected: { type: Type.BOOLEAN },
                confidence: { type: Type.NUMBER },
                isLiveHuman: { type: Type.BOOLEAN },
                livenessScore: { type: Type.NUMBER },
                lightingQuality: { type: Type.STRING },
                headPose: { type: Type.STRING },
                symmetryScore: { type: Type.NUMBER },
                biometricFeatures: {
                  type: Type.OBJECT,
                  properties: {
                    polaWajah: { type: Type.STRING },
                    mata: { type: Type.STRING },
                    alis: { type: Type.STRING },
                    hidung: { type: Type.STRING },
                    mulut: { type: Type.STRING },
                    telinga: { type: Type.STRING },
                    dagu: { type: Type.STRING },
                    pipi: { type: Type.STRING },
                    jidat: { type: Type.STRING },
                  },
                },
                aiSummary: { type: Type.STRING },
              },
              required: ['faceDetected', 'confidence', 'isLiveHuman', 'livenessScore', 'lightingQuality', 'aiSummary'],
            },
          },
        });

        const jsonText = response.text || '{}';
        const parsed = JSON.parse(jsonText);
        parsed.latencyMs = Date.now() - startTime;
        return res.json({ success: true, data: parsed });
      } catch (geminiErr: any) {
        console.warn('Gemini Live Detect unavailable (fail-closed):', geminiErr?.message || geminiErr);
        return res.status(503).json({
          success: false,
          failClosed: true,
          error: geminiErr?.message || 'Layanan Gemini Live Detect gagal merespons (fail-closed).',
        });
      }
    } catch (err: any) {
      res.status(500).json({
        success: false,
        failClosed: true,
        error: err.message || 'Gagal memproses deteksi langsung AI',
      });
    }
  });

  // Serve local static biometric models and WASM runtimes directly before Vite middleware
  // (No runtime GitHub auto-download; fail-closed if static model file is missing or incomplete).
  const publicDir = path.join(process.cwd(), 'public');
  const sfaceModelLocalPath = path.join(publicDir, 'models', 'face_recognition_sface_2021dec.onnx');

  app.get('/models/face_recognition_sface_2021dec.onnx', (req, res, next) => {
    if (!fs.existsSync(sfaceModelLocalPath)) {
      return res.status(503).json({
        error: 'Asset statis model SFace ONNX (/models/face_recognition_sface_2021dec.onnx) tidak ditemukan.',
      });
    }
    const stat = fs.statSync(sfaceModelLocalPath);
    if (stat.size !== 38696353) {
      return res.status(503).json({
        error: `Asset model SFace ONNX tidak valid (${stat.size} bytes).`,
      });
    }
    return next();
  });

  app.use('/onnxruntime', express.static(path.join(publicDir, 'onnxruntime')));
  app.use('/mediapipe', express.static(path.join(publicDir, 'mediapipe')));
  app.use('/models', express.static(path.join(publicDir, 'models')));

  // Vite middleware setup for dev & static serving for prod
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server AI Face ID running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
