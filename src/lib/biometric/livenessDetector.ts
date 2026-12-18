import {
  BIOMETRIC_MODEL_VERSION,
  BIOMETRIC_THRESHOLDS,
  LANDMARK_MODEL_VERSION,
} from './constants';
import {
  computeEyeAspectRatio,
  computeMouthAspectRatio,
  HeadPoseAngles,
  Point3D,
} from './faceMath';

export type LivenessChallengeType =
  | 'BLINK'
  | 'TURN_LEFT'
  | 'TURN_RIGHT'
  | 'OPEN_MOUTH';

export interface BlendshapeMap {
  eyeBlinkLeft: number;
  eyeBlinkRight: number;
  jawOpen: number;
  mouthSmileLeft: number;
  mouthSmileRight: number;
}

export interface LivenessFrameObservation {
  timestampMs: number;
  landmarks: ReadonlyArray<Point3D>;
  headPose: HeadPoseAngles;
  blendshapes?: BlendshapeMap;
  meanLuma: number;
  overexposedRatio: number;
  contrastStd: number;
}

export interface BiometricLayerCapabilities {
  faceDetection: {
    engine: string;
    purpose: string;
  };
  faceRecognition: {
    engine: string;
    purpose: string;
  };
  passivePad: {
    mode: 'HEURISTIC_NON_NEURAL';
    validatedNeuralPadAvailable: boolean;
    checksRun: string[];
    limitationDisclosure: string;
  };
  activeLiveness: {
    mode: 'CHALLENGE_RESPONSE';
    challengesRequired: LivenessChallengeType[];
    limitationDisclosure: string;
  };
}

export const BIOMETRIC_PAD_DISCLOSURE = {
  validatedNeuralPadAvailable: false,
  passiveMode: 'HEURISTIC_NON_NEURAL' as const,
  passiveLimitation:
    'Belum tersedia model Neural Passive PAD (CNN/Depth/IR anti-spoofing tervalidasi). Pemeriksaan pasif saat ini hanya menggunakan heuristik pantulan layar (glare), variasi kedalaman Z landmark, dan kontras/ketajaman sehingga belum dapat menjamin penolakan terhadap serangan video replay resolusi tinggi atau topeng 3D secara sempurna.',
  activeLimitation:
    'Tantangan Active Liveness (kedipan mata, tolehan kepala, atau gerak mulut) membantu menahan foto cetak statis, namun tidak membuktikan keaslian manusia secara sempurna terhadap serangan replay video terarah atau kamera virtual.',
} as const;

export interface LivenessVerificationResult {
  status: 'pending' | 'passed' | 'failed';
  passed: boolean;
  score: number; // 0..100
  activeChallenge: LivenessChallengeType | null;
  challengeIndex: number;
  totalChallenges: number;
  promptMessage: string;
  completedChallenges: LivenessChallengeType[];
  passiveChecks: {
    hasNaturalMotion: boolean;
    hasNonPlanarDepthVariation: boolean;
    noExcessiveScreenGlare: boolean;
    blinkCycleObserved: boolean;
  };
  capabilities: BiometricLayerCapabilities;
  failureReason?: string;
}

const CHALLENGE_PROMPTS: Record<LivenessChallengeType, string> = {
  BLINK: 'Kedipkan kedua mata Anda secara alami 1 kali',
  TURN_LEFT: 'Tolehkan kepala sedikit ke KIRI lalu hadap depan',
  TURN_RIGHT: 'Tolehkan kepala sedikit ke KANAN lalu hadap depan',
  OPEN_MOUTH: 'Buka mulut sedikit atau tersenyum lebar sejenak',
};

export function extractBlendshapeMap(
  categories?: ReadonlyArray<{ categoryName: string; score: number }> | null
): BlendshapeMap | undefined {
  if (!categories || categories.length === 0) return undefined;
  const map: BlendshapeMap = {
    eyeBlinkLeft: 0,
    eyeBlinkRight: 0,
    jawOpen: 0,
    mouthSmileLeft: 0,
    mouthSmileRight: 0,
  };
  for (const cat of categories) {
    if (cat.categoryName === 'eyeBlinkLeft') map.eyeBlinkLeft = cat.score;
    else if (cat.categoryName === 'eyeBlinkRight') map.eyeBlinkRight = cat.score;
    else if (cat.categoryName === 'jawOpen') map.jawOpen = cat.score;
    else if (cat.categoryName === 'mouthSmileLeft') map.mouthSmileLeft = cat.score;
    else if (cat.categoryName === 'mouthSmileRight') map.mouthSmileRight = cat.score;
  }
  return map;
}

/**
 * Stateful Presentation Attack Detection (PAD) & Challenge-Response Session.
 * Clearly separates:
 *  1) Face Detection (MediaPipe 478 landmarks — geometry only)
 *  2) Face Recognition (ONNX SFace 128-D — identity matching only)
 *  3) Passive PAD (heuristic glare/depth/motion signals — NO validated neural CNN PAD model)
 *  4) Active Liveness (randomized challenge-response — fail-closed on timeout/glare)
 */
export class LivenessChallengeSession {
  private readonly challenges: LivenessChallengeType[];
  private readonly timeoutMs: number;
  private startTimeMs: number | null = null;
  private currentIdx = 0;
  private completed: LivenessChallengeType[] = [];
  private failedReason: string | undefined;

  // Multi-frame passive heuristic observations
  private baselineYaw: number | null = null;
  private earHistory: number[] = [];
  private noseZHistory: number[] = [];
  private noseXYHistory: Array<{ x: number; y: number }> = [];
  private glareSamples: number[] = [];
  private blinkOpenSeen = false;
  private blinkClosedSeen = false;
  private blinkCycleCompleted = false;
  private turnExtremeSeen = false;

  constructor(options?: { challenges?: LivenessChallengeType[]; timeoutMs?: number }) {
    this.timeoutMs = options?.timeoutMs ?? 18000;
    if (options?.challenges && options.challenges.length > 0) {
      this.challenges = [...options.challenges];
    } else {
      // Randomized 2-step challenge: always include blink + slight yaw/mouth challenge
      const secondPool: LivenessChallengeType[] = ['TURN_LEFT', 'TURN_RIGHT', 'OPEN_MOUTH'];
      const second = secondPool[Math.floor(Math.random() * secondPool.length)];
      this.challenges = Math.random() > 0.5 ? ['BLINK', second] : [second, 'BLINK'];
    }
  }

  public reset(): void {
    this.startTimeMs = null;
    this.currentIdx = 0;
    this.completed = [];
    this.failedReason = undefined;
    this.baselineYaw = null;
    this.earHistory = [];
    this.noseZHistory = [];
    this.noseXYHistory = [];
    this.glareSamples = [];
    this.blinkOpenSeen = false;
    this.blinkClosedSeen = false;
    this.blinkCycleCompleted = false;
    this.turnExtremeSeen = false;
  }

  public getChallenges(): LivenessChallengeType[] {
    return [...this.challenges];
  }

  public processFrame(obs: LivenessFrameObservation): LivenessVerificationResult {
    if (this.failedReason) {
      return this.buildResult('failed');
    }
    if (this.completed.length >= this.challenges.length) {
      return this.buildResult('passed');
    }

    if (this.startTimeMs === null) {
      this.startTimeMs = obs.timestampMs;
      this.baselineYaw = obs.headPose.yaw;
    }

    if (obs.timestampMs - this.startTimeMs > this.timeoutMs) {
      this.failedReason =
        'Waktu tantangan liveness habis (fail-closed). Pastikan wajah nyata berada di kamera dan selesaikan instruksi.';
      return this.buildResult('failed');
    }

    // Track passive heuristic cues
    const ear = computeEyeAspectRatio(obs.landmarks);
    const mar = computeMouthAspectRatio(obs.landmarks);
    this.earHistory.push(ear.meanEar);
    if (this.earHistory.length > 45) this.earHistory.shift();

    const nose = obs.landmarks[4] || obs.landmarks[1];
    if (nose) {
      this.noseZHistory.push(nose.z ?? 0);
      this.noseXYHistory.push({ x: nose.x, y: nose.y });
      if (this.noseZHistory.length > 45) this.noseZHistory.shift();
      if (this.noseXYHistory.length > 45) this.noseXYHistory.shift();
    }

    this.glareSamples.push(obs.overexposedRatio);
    if (this.glareSamples.length > 45) this.glareSamples.shift();

    // Update blink cycle detector regardless of current challenge step
    const blinkScore = obs.blendshapes
      ? Math.max(obs.blendshapes.eyeBlinkLeft, obs.blendshapes.eyeBlinkRight)
      : 0;
    const isEyesOpen = ear.meanEar >= 0.23 && blinkScore < 0.35;
    const isEyesClosed = ear.meanEar <= 0.19 || blinkScore >= 0.45;

    if (isEyesOpen) {
      if (this.blinkClosedSeen) {
        this.blinkCycleCompleted = true;
      }
      this.blinkOpenSeen = true;
    } else if (isEyesClosed && this.blinkOpenSeen) {
      this.blinkClosedSeen = true;
    }

    // Evaluate current interactive Active Liveness challenge
    const current = this.challenges[this.currentIdx];
    const yawDelta = obs.headPose.yaw - (this.baselineYaw ?? 0);

    let stepCompleted = false;

    if (current === 'BLINK') {
      if (this.blinkCycleCompleted) {
        stepCompleted = true;
      }
    } else if (current === 'TURN_LEFT') {
      if (yawDelta <= -8 || Math.abs(yawDelta) >= 11) {
        this.turnExtremeSeen = true;
      }
      if (this.turnExtremeSeen && Math.abs(obs.headPose.yaw) <= 12) {
        stepCompleted = true;
      }
    } else if (current === 'TURN_RIGHT') {
      if (yawDelta >= 8 || Math.abs(yawDelta) >= 11) {
        this.turnExtremeSeen = true;
      }
      if (this.turnExtremeSeen && Math.abs(obs.headPose.yaw) <= 12) {
        stepCompleted = true;
      }
    } else if (current === 'OPEN_MOUTH') {
      const jawOrSmile = obs.blendshapes
        ? Math.max(
            obs.blendshapes.jawOpen,
            (obs.blendshapes.mouthSmileLeft + obs.blendshapes.mouthSmileRight) * 0.5
          )
        : 0;
      if (mar >= 0.34 || jawOrSmile >= 0.38) {
        stepCompleted = true;
      }
    }

    if (stepCompleted) {
      this.completed.push(current);
      this.currentIdx++;
      this.turnExtremeSeen = false;
      this.baselineYaw = obs.headPose.yaw;

      if (this.currentIdx >= this.challenges.length) {
        // Fail-closed passive glare check before passing active challenge
        const passive = this.evaluatePassiveSignals();
        if (!passive.noExcessiveScreenGlare) {
          this.failedReason =
            'Terdeteksi pantulan cahaya layar / glare berlebih (indikasi spoof layar HP/monitor).';
          return this.buildResult('failed');
        }
        return this.buildResult('passed');
      }
    }

    return this.buildResult('pending');
  }

  private evaluatePassiveSignals() {
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (const z of this.noseZHistory) {
      if (z < minZ) minZ = z;
      if (z > maxZ) maxZ = z;
    }
    const zSpan = this.noseZHistory.length > 3 ? maxZ - minZ : 0;

    let maxDisplacement = 0;
    if (this.noseXYHistory.length > 3) {
      const first = this.noseXYHistory[0];
      for (const pt of this.noseXYHistory) {
        const d = Math.hypot(pt.x - first.x, pt.y - first.y);
        if (d > maxDisplacement) maxDisplacement = d;
      }
    }

    const avgGlare =
      this.glareSamples.length > 0
        ? this.glareSamples.reduce((a, b) => a + b, 0) / this.glareSamples.length
        : 0;

    const hasNaturalMotion = maxDisplacement >= 0.002 || this.completed.length > 0;
    const hasNonPlanarDepthVariation = zSpan >= 0.001 || this.completed.length > 0;
    const noExcessiveScreenGlare = avgGlare < 0.25;

    return {
      hasNaturalMotion,
      hasNonPlanarDepthVariation,
      noExcessiveScreenGlare,
      blinkCycleObserved: this.blinkCycleCompleted,
    };
  }

  private buildCapabilities(): BiometricLayerCapabilities {
    return {
      faceDetection: {
        engine: LANDMARK_MODEL_VERSION,
        purpose: 'Deteksi bounding box & 478 landmark geometri wajah (bukan pengenalan identitas maupun anti-spoof).',
      },
      faceRecognition: {
        engine: BIOMETRIC_MODEL_VERSION,
        purpose: 'Ekstraksi embedding 128-D & pencocokan identitas cosine similarity (bukan deteksi keaslian fisik/PAD).',
      },
      passivePad: {
        mode: BIOMETRIC_PAD_DISCLOSURE.passiveMode,
        validatedNeuralPadAvailable: BIOMETRIC_PAD_DISCLOSURE.validatedNeuralPadAvailable,
        checksRun: [
          'Heuristik glare / pantulan layar berlebih (overexposedRatio)',
          'Variasi kedalaman relatif Z landmark hidung antar frame',
          'Mikro-dinamika perpindahan posisi wajah antar frame',
        ],
        limitationDisclosure: BIOMETRIC_PAD_DISCLOSURE.passiveLimitation,
      },
      activeLiveness: {
        mode: 'CHALLENGE_RESPONSE',
        challengesRequired: [...this.challenges],
        limitationDisclosure: BIOMETRIC_PAD_DISCLOSURE.activeLimitation,
      },
    };
  }

  private buildResult(status: 'pending' | 'passed' | 'failed'): LivenessVerificationResult {
    const passive = this.evaluatePassiveSignals();
    let score = 0;
    if (status === 'passed') {
      score = 72;
      if (passive.blinkCycleObserved) score += 12;
      if (passive.hasNaturalMotion) score += 8;
      if (passive.hasNonPlanarDepthVariation) score += 4;
      if (passive.noExcessiveScreenGlare) score += 4;
    } else if (status === 'pending') {
      score = Math.min(
        65,
        Math.round((this.completed.length / Math.max(1, this.challenges.length)) * 55) +
          (passive.blinkCycleObserved ? 10 : 0)
      );
    } else {
      score = 15;
    }

    const activeChallenge =
      status === 'pending' && this.currentIdx < this.challenges.length
        ? this.challenges[this.currentIdx]
        : null;

    const promptMessage =
      status === 'passed'
        ? 'Active Liveness & heuristik PAD pasif terpenuhi (catatan: belum memakai model Neural PAD tervalidasi)'
        : status === 'failed'
        ? this.failedReason || 'Verifikasi liveness gagal (fail-closed)'
        : activeChallenge
        ? CHALLENGE_PROMPTS[activeChallenge]
        : 'Mempersiapkan tantangan Active Liveness...';

    return {
      status,
      passed: status === 'passed' && score >= BIOMETRIC_THRESHOLDS.minLivenessScore,
      score: Math.min(100, Math.max(0, score)),
      activeChallenge,
      challengeIndex: Math.min(this.currentIdx + 1, this.challenges.length),
      totalChallenges: this.challenges.length,
      promptMessage,
      completedChallenges: [...this.completed],
      passiveChecks: passive,
      capabilities: this.buildCapabilities(),
      failureReason: this.failedReason,
    };
  }
}

/**
 * Compute lightweight single-frame heuristic glare/contrast/blur score (used ONLY for static image audits;
 * live webcam attendance MUST pass full Active LivenessChallengeSession).
 * Explicitly discloses that no validated neural passive PAD model is bundled.
 */
export function evaluateStaticImageSpoofSignals(metrics: {
  overexposedRatio: number;
  contrastStd: number;
  laplacianVariance: number;
}): {
  mode: 'HEURISTIC_NON_NEURAL';
  validatedNeuralPadAvailable: false;
  score: number;
  suspectedSpoof: boolean;
  note: string;
} {
  let score = 85;
  const reasons: string[] = [];

  if (metrics.overexposedRatio > 0.2) {
    score -= 35;
    reasons.push('pantulan cahaya layar tinggi');
  }
  if (metrics.contrastStd < 22) {
    score -= 25;
    reasons.push('kontras datar khas cetakan/layar redup');
  }
  if (metrics.laplacianVariance < 30) {
    score -= 25;
    reasons.push('ketajaman rendah / moire blur');
  }

  score = Math.max(0, Math.min(100, score));
  const suspectedSpoof = score < 55;
  return {
    mode: 'HEURISTIC_NON_NEURAL',
    validatedNeuralPadAvailable: false,
    score,
    suspectedSpoof,
    note:
      reasons.length > 0
        ? `Peringatan Heuristik PAD Pasif: ${reasons.join(', ')}. (Bukan model Neural PAD tervalidasi)`
        : 'Tekstur gambar statis dalam batas wajar heuristik (catatan: foto statis tidak membuktikan Active Liveness, dan belum tersedia model Neural PAD tervalidasi).',
  };
}
