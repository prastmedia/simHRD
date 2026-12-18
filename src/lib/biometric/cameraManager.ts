export interface CameraAcquireResult {
  success: boolean;
  stream?: MediaStream;
  settings?: {
    width: number;
    height: number;
    frameRate: number;
    facingMode: string;
    deviceLabel: string;
    orientation: 'portrait' | 'landscape';
  };
  errorMessage?: string;
}

export function isCameraSupported(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices && typeof navigator.mediaDevices.getUserMedia === 'function')
  );
}

/**
 * Acquire optimal front-facing camera across Android Chrome, iOS Safari, iPadOS, Laptop, and Desktop.
 * Progressive constraint fallback prevents OverconstrainedError on heterogeneous sensors.
 */
export async function acquireFrontCameraStream(): Promise<CameraAcquireResult> {
  if (!isCameraSupported()) {
    const isHttps =
      typeof window !== 'undefined' &&
      (window.location.protocol === 'https:' || window.location.hostname === 'localhost');
    return {
      success: false,
      errorMessage: isHttps
        ? 'Browser perangkat ini tidak mendukung akses kamera (MediaDevices API tidak tersedia).'
        : 'Akses kamera ditolak browser karena koneksi bukan HTTPS aman.',
    };
  }

  const constraintTiers: MediaStreamConstraints[] = [
    {
      audio: false,
      video: {
        facingMode: { ideal: 'user' },
        width: { ideal: 1280, min: 640 },
        height: { ideal: 720, min: 480 },
        frameRate: { ideal: 30, min: 15 },
      },
    },
    {
      audio: false,
      video: {
        facingMode: 'user',
        width: { ideal: 640 },
        height: { ideal: 480 },
      },
    },
    {
      audio: false,
      video: true,
    },
  ];

  let lastError: any = null;

  for (const constraints of constraintTiers) {
    try {
      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      const track = stream.getVideoTracks()[0];

      // Attempt continuous autofocus if hardware/browser supports it (ignore unsupported)
      if (track && typeof track.getCapabilities === 'function') {
        try {
          const caps: any = track.getCapabilities();
          if (Array.isArray(caps?.focusMode) && caps.focusMode.includes('continuous')) {
            await track.applyConstraints({ advanced: [{ focusMode: 'continuous' } as any] });
          }
        } catch {
          // Non-fatal if camera driver ignores focusMode
        }
      }

      const rawSettings = track?.getSettings?.() || {};
      const width = rawSettings.width || 640;
      const height = rawSettings.height || 480;
      return {
        success: true,
        stream,
        settings: {
          width,
          height,
          frameRate: Math.round(rawSettings.frameRate || 30),
          facingMode: rawSettings.facingMode || 'user',
          deviceLabel: track?.label || 'Front Camera',
          orientation: height > width ? 'portrait' : 'landscape',
        },
      };
    } catch (err: any) {
      lastError = err;
      // Do not retry on explicit permission denial or missing hardware
      if (err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError') {
        break;
      }
      if (err?.name === 'NotFoundError' || err?.name === 'DevicesNotFoundError') {
        break;
      }
    }
  }

  const name = lastError?.name || '';
  let errorMessage = 'Gagal mengaktifkan kamera depan perangkat.';
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
    errorMessage =
      'Izin kamera ditolak. Silakan aktifkan izin kamera di pengaturan browser Android/iPhone/Laptop Anda lalu muat ulang.';
  } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    errorMessage = 'Kamera tidak ditemukan pada perangkat ini.';
  } else if (name === 'NotReadableError' || name === 'TrackStartError') {
    errorMessage =
      'Kamera sedang digunakan oleh aplikasi lain. Tutup aplikasi lain lalu coba kembali.';
  } else if (lastError?.message) {
    errorMessage = `Kesalahan kamera (${name || 'CameraError'}): ${lastError.message}`;
  }

  return {
    success: false,
    errorMessage,
  };
}

export function stopCameraStream(stream: MediaStream | null | undefined): void {
  if (!stream) return;
  try {
    stream.getTracks().forEach((track) => {
      try {
        track.stop();
      } catch {
        // ignore track cleanup errors
      }
    });
  } catch {
    // ignore
  }
}

export function bindStreamToVideoElement(
  video: HTMLVideoElement | null,
  stream: MediaStream | null
): void {
  if (!video || !stream) return;
  video.setAttribute('playsinline', 'true');
  video.setAttribute('webkit-playsinline', 'true');
  video.muted = true;
  video.autoplay = true;
  if (video.srcObject !== stream) {
    video.srcObject = stream;
  }
  video.play().catch((err) => {
    console.warn('Video element play pending/blocked:', err?.message || err);
  });
}
