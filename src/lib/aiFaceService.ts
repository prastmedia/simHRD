export interface AIFaceAnalysisResult {
  polaWajah?: string;
  modelRambut: string;
  bentukWajah: string;
  mata: string;
  alis?: string;
  hidung: string;
  mulut: string;
  telinga: string;
  dagu: string;
  pipi?: string;
  jidat: string;
  scoreLiveness: number;
  kualitasPencahayaan: string;
  rincianKeamanan: string;
}

export interface AIFaceCompareResult {
  matchConfidence: number;
  verified: boolean;
  isLiveHuman: boolean;
  livenessScore: number;
  similarityNotes: string;
  securityAlert?: string;
  failClosed?: boolean;
}

export interface AILiveFaceDetectionResult {
  faceDetected: boolean;
  confidence: number;
  isLiveHuman: boolean;
  livenessScore: number;
  lightingQuality: string;
  headPose: string;
  symmetryScore: number;
  biometricFeatures: {
    polaWajah?: string;
    mata?: string;
    alis?: string;
    hidung?: string;
    mulut?: string;
    telinga?: string;
    dagu?: string;
    pipi?: string;
    jidat?: string;
  };
  aiSummary: string;
  latencyMs?: number;
  failClosed?: boolean;
}

/**
 * Perform server-side Gemini AI live camera face detection & 9-organ telemetry.
 * FAIL-CLOSED: returns null (never fakes faceDetected=true or isLiveHuman=true) when unavailable.
 */
export async function detectLiveFaceWithGeminiAI(
  imageBase64: string
): Promise<AILiveFaceDetectionResult | null> {
  try {
    const res = await fetch('/api/ai/live-detect', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ imageBase64 }),
    });

    if (!res.ok) {
      return null;
    }

    const json = await res.json();
    if (json.success && json.data && !json.failClosed) {
      return json.data as AILiveFaceDetectionResult;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Perform server-side Gemini AI facial biometric analysis on employee photo.
 */
export async function analyzeFaceWithGeminiAI(
  imageBase64: string,
  nama?: string
): Promise<AIFaceAnalysisResult | null> {
  try {
    const res = await fetch('/api/ai/analyze-face', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ imageBase64, nama }),
    });

    if (!res.ok) {
      return null;
    }

    const json = await res.json();
    if (json.success && json.data && !json.failClosed) {
      return json.data as AIFaceAnalysisResult;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Perform secondary server-side Gemini AI face comparison audit.
 * FAIL-CLOSED: returns verified: false if server is unreachable or returns non-OK.
 */
export async function compareFacesWithGeminiAI(
  liveImageBase64: string,
  referenceImageBase64: string,
  namaKaryawan?: string,
  nik?: string
): Promise<AIFaceCompareResult | null> {
  try {
    const res = await fetch('/api/ai/compare-faces', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ liveImageBase64, referenceImageBase64, namaKaryawan, nik }),
    });

    const json = await res.json().catch(() => null);
    if (!res.ok) {
      return {
        matchConfidence: 0,
        verified: false,
        isLiveHuman: false,
        livenessScore: 0,
        similarityNotes: json?.error || `Audit AI server gagal (HTTP ${res.status})`,
        securityAlert: json?.error || 'Audit sekunder AI tidak tersedia (fail-closed).',
        failClosed: true,
      };
    }

    if (json?.success && json?.data) {
      return json.data as AIFaceCompareResult;
    }
    return null;
  } catch {
    return null;
  }
}
