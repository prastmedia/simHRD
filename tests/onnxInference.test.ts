import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, it, expect } from 'vitest';
import * as ort from 'onnxruntime-web/wasm';
import { cosineSimilarity, isValidEmbedding, l2Normalize } from '../src/lib/biometric/faceMath';
import { SFACE_MODEL_SPEC } from '../src/lib/biometric/constants';
import { verifyOnnxModelIntegrity } from '../src/lib/biometric/biometricEngine';

describe('Real SFace ONNX Runtime Inference & Integrity Verification', () => {
  it('verifies exact byte size, SHA-256 checksum, and tensor IO schema of OpenCV Zoo SFace ONNX', async () => {
    const modelPath = path.resolve(process.cwd(), 'public/models/face_recognition_sface_2021dec.onnx');
    const wasmDir = path.resolve(process.cwd(), 'public/onnxruntime');
    const landmarkerPath = path.resolve(process.cwd(), 'public/models/face_landmarker.task');

    expect(fs.existsSync(modelPath)).toBe(true);
    expect(fs.existsSync(landmarkerPath)).toBe(true);
    expect(fs.existsSync(path.join(wasmDir, 'ort-wasm-simd-threaded.wasm'))).toBe(true);

    const fileBuf = fs.readFileSync(modelPath);
    const arrayBuf: ArrayBuffer = Uint8Array.from(fileBuf).buffer;

    const validCheck = await verifyOnnxModelIntegrity(arrayBuf);
    expect(validCheck.valid).toBe(true);
    expect(validCheck.byteSize).toBe(SFACE_MODEL_SPEC.expectedByteSize);
    expect(validCheck.sha256).toBe(SFACE_MODEL_SPEC.sha256);

    // Reject HTML placeholder or corrupted model buffer (fail-closed)
    const encodedPlaceholder = new TextEncoder().encode('<!doctype html><html><body>Not Found</body></html>');
    const placeholder = new ArrayBuffer(encodedPlaceholder.byteLength);
    new Uint8Array(placeholder).set(encodedPlaceholder);
    const badCheck = await verifyOnnxModelIntegrity(placeholder);
    expect(badCheck.valid).toBe(false);
    expect(badCheck.reason).toBeTruthy();

    // Point ONNX Runtime Web WASM backend to local self-hosted files in public/onnxruntime
    ort.env.wasm.wasmPaths = pathToFileURL(wasmDir + path.sep).href;
    ort.env.wasm.numThreads = 1;
    ort.env.logLevel = 'error';

    const modelBytes = new Uint8Array(fileBuf);
    const session = await ort.InferenceSession.create(modelBytes, {
      executionProviders: ['wasm'],
      graphOptimizationLevel: 'all',
    });

    expect(session.inputNames).toContain(SFACE_MODEL_SPEC.inputName);
    expect(session.outputNames).toContain(SFACE_MODEL_SPEC.outputName);

    const inputName = SFACE_MODEL_SPEC.inputName;
    const outputName = SFACE_MODEL_SPEC.outputName;

    // Synthetic face-like structured tensor A (1 x 3 x 112 x 112)
    const size = 3 * 112 * 112;
    const tensorDataA = new Float32Array(size);
    const tensorDataB = new Float32Array(size);
    for (let c = 0; c < 3; c++) {
      for (let y = 0; y < 112; y++) {
        for (let x = 0; x < 112; x++) {
          const idx = c * 112 * 112 + y * 112 + x;
          const dx = (x - 56) / 34;
          const dy = (y - 56) / 44;
          const oval = Math.max(0, 1 - (dx * dx + dy * dy));
          tensorDataA[idx] = Math.min(255, Math.max(0, 60 + oval * 140 + (c === 0 ? 18 : 0)));
          tensorDataB[idx] = ((x * (c + 2) + y * 3) % 255);
        }
      }
    }

    const outA1 = await session.run({ [inputName]: new ort.Tensor('float32', tensorDataA, [1, 3, 112, 112]) });
    const outA2 = await session.run({ [inputName]: new ort.Tensor('float32', tensorDataA, [1, 3, 112, 112]) });
    const outB = await session.run({ [inputName]: new ort.Tensor('float32', tensorDataB, [1, 3, 112, 112]) });

    const embA1 = l2Normalize(outA1[outputName].data as Float32Array);
    const embA2 = l2Normalize(outA2[outputName].data as Float32Array);
    const embB = l2Normalize(outB[outputName].data as Float32Array);

    expect(embA1).not.toBeNull();
    expect(embA2).not.toBeNull();
    expect(embB).not.toBeNull();

    expect(isValidEmbedding(embA1, 128)).toBe(true);
    expect(isValidEmbedding(embB, 128)).toBe(true);

    expect(cosineSimilarity(embA1!, embA2!)).toBeGreaterThan(0.99999);
    expect(cosineSimilarity(embA1!, embB!)).toBeLessThan(0.9);
  });
});
