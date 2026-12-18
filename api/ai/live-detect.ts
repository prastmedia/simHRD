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

  const startTime = Date.now();
  try {
    const { imageBase64 } = req.body || {};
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
      return res.status(200).json({ success: true, data: parsed });
    } catch (geminiErr: any) {
      console.warn('Gemini Live Detect unavailable (fail-closed):', geminiErr?.message || geminiErr);
      return res.status(503).json({
        success: false,
        failClosed: true,
        error: geminiErr?.message || 'Layanan Gemini Live Detect gagal merespons (fail-closed).',
      });
    }
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      failClosed: true,
      error: err.message || 'Gagal memproses deteksi langsung AI',
    });
  }
}
