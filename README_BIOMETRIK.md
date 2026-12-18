# Dokumentasi Arsitektur & Audit Sistem Biometrik Wajah HRD

Dokumen ini merangkum hasil audit root-cause, arsitektur baru mesin pengenalan wajah deep learning, sistem anti-spoofing (PAD), mekanisme sinkronisasi offline, pengamanan database Firestore, serta hasil pengujian otomatis yang telah dijalankan.

---

## 1. Ringkasan Audit Akar Masalah (Root Cause Sebelumnya)

Berdasarkan inspeksi menyeluruh pada source code sebelumnya (`useFaceDetector.ts`, `aiFaceService.ts`, `AbsensiView.tsx`, `PresensiView.tsx`, `AuditVerifikasiWajahView.tsx`, dan route `api/ai/*`), ditemukan penyebab utama tertukarnya identitas Karyawan A dengan B:

1. **Representasi Wajah Berbasis Pixel Grayscale (`1024-dim`) & Fallback Buatan**: Template disimpan sebagai array piksel `32x32` grayscale mentah atau vektor fallback berbasis `Math.random()` / `Math.sin()` / avatar SVG ketika model atau kamera bermasalah. Piksel mentah sangat sensitif terhadap pencahayaan, background, dan pergeseran wajah sehingga karyawan dengan pencahayaan mirip mudah tertukar.
2. **Preprocessing & Alignment Tidak Konsisten**: Enrollment dan verifikasi sebelumnya mengambil crop kotak mentah tanpa canonical 5-point landmark alignment, sehingga kemiringan kepala atau jarak kamera menghasilkan vektor yang jauh berbeda.
3. **Pemilihan Kandidat Tanpa Margin Keamanan (`1:N`)**: Pencarian identitas memaksa memilih skor tertinggi di atas ambang statis rendah tanpa memeriksa selisih antara kandidat ke-1 dan ke-2 (`Top-1 - Top-2 Margin`).
4. **Fail-Open Fallback & Simulasi**: Endpoint API liveness/comparison memiliki fallback yang mengembalikan `verified: true` / `scoreLiveness: 98` saat kunci API tidak aktif, dan tampilan absensi memiliki tombol/mode simulasi override NIK.
5. **Tidak Ada Isolasi Versi Model**: Template lama (`1024-dim`) bercampur dengan template baru tanpa penanda `modelVersion`, serta tidak ada pemeriksaan duplikasi antar-NIK saat pendaftaran wajah.

---

## 2. Arsitektur Mesin Biometrik Baru (`SFace 128-D + MediaPipe 478`)

Seluruh pipeline pengenalan wajah sekarang berjalan **konsisten 100% secara lokal di browser** (dan offline-ready via PWA Workbox) pada saat enrollment maupun verifikasi:

1. **Deteksi & Landmark (`@mediapipe/tasks-vision`)**:
   - Model lokal: `/public/models/face_landmarker.task` dengan runtime WASM lokal `/public/mediapipe/wasm/*`.
   - Menghasilkan 478 titik landmark 3D, facial transformation matrix (yaw/pitch/roll), serta facial blendshapes.
2. **Gerbang Kualitas Pra-Inferensi (`src/lib/biometric/faceQuality.ts`)**:
   - Memastikan **tepat 1 wajah** (`NO_FACE` / `MULTIPLE_FACES`).
   - Memeriksa ketajaman fokus (Laplacian variance), pencahayaan (`TOO_DARK` / `TOO_BRIGHT` / overexposed glare ratio), kontras ROI wajah, jarak inter-ocular minimal, posisi tengah frame, serta batas sudut kepala (`yaw`, `pitch`, `roll`).
3. **Canonical Face Alignment (`src/lib/biometric/faceMath.ts`)**:
   - Mengambil 5 titik kanonis (pusat mata kiri, pusat mata kanan, ujung hidung, sudut mulut kiri, sudut mulut kanan) dalam koordinat frame unmirrored.
   - Menghitung transformasi similaritas 2D (*closed-form Umeyama least-squares*) menuju koordinat target standar OpenCV SFace `[112x112]` (`SFACE_DST_LANDMARKS`), lalu melakukan *bilinear inverse warp* menjadi tensor `Float32Array [1, 3, 112, 112]` RGB `[0..255]`.
4. **Deep Learning Embedding (`onnxruntime-web/wasm` + OpenCV Zoo SFace)**:
   - Model: `/public/models/face_recognition_sface_2021dec.onnx` (**OpenCV Zoo SFace MobileFaceNet**, lisensi **Apache-2.0**) dengan runtime WASM lokal `/public/onnxruntime/*`.
   - Output `128-d` dinormalisasi ke panjang unit (`L2 norm = 1.0`), divalidasi terhadap vektor nol, NaN, dimensi salah, atau vektor konstan (`isValidEmbedding`), lalu dicocokkan menggunakan **Cosine Similarity**.

---

## 3. Kebijakan Pendaftaran, Verifikasi, Threshold & Anti-Spoofing

- **Pendaftaran Multi-Sudut Terpandu (`src/components/FaceEnrollmentModal.tsx`)**:
  - Mengambil 3 sampel terarah (hadap depan, toleh kiri ringan, toleh kanan ringan) yang lolos seluruh gerbang kualitas.
  - Memeriksa konsistensi antar-sampel (`enrollmentConsistency >= 0.56`), menghitung *normalized centroid*, dan **memblokir pendaftaran apabila wajah cocok dengan NIK karyawan lain** (`duplicateFaceReject = 0.49`).
  - Menyimpan metadata versi (`sface-mobilefacenet-2021dec-v1`, `v2-sface-128d-l2`), skor kualitas, tanggal enrollment, serta mempertahankan riwayat arsip sebelum template lama dinonaktifkan (`needs_re_enroll` untuk data `1024-dim` lama).
- **Verifikasi 1:1 & Identifikasi 1:N (`src/lib/biometric/faceMatcher.ts`)**:
  - **1:1 Verification**: Membandingkan wajah dengan template target NIK aktif (`verify1To1 = 0.44`).
  - **1:N Identification**: Memindai seluruh karyawan aktif ber-template SFace, menolak jika `Top-1 < 0.48`, dan **menolak jika selisih `Top-1 - Top-2 < 0.08`** (`AMBIGUOUS_CANDIDATE_MARGIN`). Sistem tidak pernah memaksa memilih kandidat teratas bila ambang tidak terpenuhi.
  - **Kalibrasi Threshold**: Ambang default di atas disetel konservatif berdasarkan referensi kosinus SFace OpenCV (`0.363` pada LFW) dengan margin keamanan perusahaan. Untuk akurasi operasional optimal, gunakan utilitas `evaluateThresholdCalibration` (FAR, FRR, FMR, FNMR, EER) pada sampel kamera nyata karyawan perusahaan sebelum mengubah ambang produksi.
- **Presentation Attack Detection / Liveness (`src/lib/biometric/livenessDetector.ts`)**:
  - Sesi interaktif acak (`BLINK`, `TURN_LEFT`, `TURN_RIGHT`, `OPEN_MOUTH`) berbasis rasio EAR/MAR + blendshapes MediaPipe + batas timeout.
  - Pemeriksaan pasif multi-frame terhadap kedalaman non-planar (`nose zSpan`), mikromotion alami, serta deteksi pantulan layar (*overexposed screen glare*).
  - **Fail-Closed**: Unggahan foto statis pada mode diagnostik maupun endpoint Gemini `/api/ai/*` tidak pernah otomatis meluluskan absensi bila liveness gagal atau layanan AI tidak tersedia (HTTP `503 failClosed: true`).

---

## 4. Kamera Multi-Device, Offline PWA & Keamanan Backend

- **Kamera Multi-Device (`src/lib/biometric/cameraManager.ts`)**: Mendukung Android Chrome, iOS/iPadOS Safari (`playsInline`, `muted`, `facingMode: 'user'`), serta webcam laptop/desktop dengan resolusi ideal 720p/1080p dan pesan panduan real-time.
- **Mode Offline & Anti-Replay (`src/lib/biometric/offlineQueue.ts` + `vite.config.ts`)**:
  - Asset model `.onnx`, `.task`, dan `.wasm` di-precache serta dilayani strategi `CacheFirst` melalui `vite-plugin-pwa`.
  - Transaksi presensi saat offline disimpan ke IndexedDB dengan `transactionId`, `nonce` unik, timestamp window, bukti liveness/skor, dan digest **SHA-256 kanonis** (`payloadHash`).
  - Endpoint `/api/attendance/verify-sync` (`api/attendance/verify-sync.ts`) memvalidasi ulang integritas SHA-256 dengan `node:crypto`, status liveness, threshold skor, masa berlaku (maks 7 hari lampau / 5 menit masa depan), dan menolak replay nonce (`HTTP 409`).
- **Firestore Security Rules (`firestore.rules`)**:
  - Mengunci akses ke namespace `artifacts/90c2ae10-e03c-463d-aa12-950c4630a6bd`, memvalidasi tipe field karyawan & catatan absensi, menjadikan koleksi `biometric_audit_logs` bersifat *append-only* (tidak dapat diubah/dihapus klien), serta menerapkan *default deny*.

---

## 5. Pengujian & Verifikasi yang Telah Dijalankan

| Pengujian | Cakupan | Perintah Verifikasi |
|---|---|---|
| Unit & Integrasi Biometrik (Vitest) | Normalisasi L2, cosine similarity, transformasi Umeyama 5-titik, kalibrasi FAR/FRR/EER, matching 1:1 & 1:N + margin rejection, quality gate, sesi liveness PAD, integritas antrean SHA-256 + anti-replay `/api/attendance/verify-sync`, serta inferensi ONNX Runtime Web nyata terhadap `/public/models/face_recognition_sface_2021dec.onnx` | `npx vitest run` |
| Audit Aturan Keamanan Firestore | Validasi sintaks & aturan keamanan menggunakan `@firebase/eslint-plugin-security-rules` (`eslint.config.mjs`) | `npx eslint firestore.rules` |
| Type Check & Build Produksi | Validasi TypeScript `tsc --noEmit` & bundling Vite + Workbox Service Worker PWA | `npm run lint` & `npm run build` |
