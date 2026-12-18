import { GoogleGenAI, Type } from '@google/genai';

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
      if (i < candidateModels.length - 1) {
        continue;
      }
      break;
    }
  }
  throw lastError || new Error('All Gemini model candidates exhausted');
};

export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  try {
    const { liveImageBase64, referenceImageBase64, namaKaryawan, nik } = req.body || {};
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
      return res.status(200).json({ success: true, data: parsed });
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
    return res.status(500).json({
      success: false,
      failClosed: true,
      error: err.message || 'Gagal membandingkan biometrik wajah',
    });
  }
}
