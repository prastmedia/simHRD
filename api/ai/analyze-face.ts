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
    const { imageBase64, nama } = req.body || {};
    if (!imageBase64) {
      return res.status(400).json({ error: 'imageBase64 parameter is required' });
    }

    const ai = getGeminiClient();
    if (!ai) {
      return res.status(503).json({
        success: false,
        failClosed: true,
        error: 'GEMINI_API_KEY belum dikonfigurasi. Analisis sekunder AI tidak tersedia.',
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
      return res.status(200).json({ success: true, data: parsed });
    } catch (geminiErr: any) {
      console.warn('Gemini API analyzer unavailable (fail-closed):', geminiErr?.message || geminiErr);
      return res.status(503).json({
        success: false,
        failClosed: true,
        error: geminiErr?.message || 'Layanan Gemini Vision sedang tidak tersedia (fail-closed).',
      });
    }
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      failClosed: true,
      error: err.message || 'Gagal menganalisa wajah dengan AI',
    });
  }
}
