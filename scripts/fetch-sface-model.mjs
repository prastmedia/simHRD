import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile, rename, rm } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';

const destination = resolve('public/models/face_recognition_sface_2021dec.onnx');
const expectedSize = 38696353;
const expectedSha256 = '0ba9fbfa01b5270c96627c4ef784da859931e02f04419c829e83484087c34e79';
const modelUrl = 'https://huggingface.co/opencv/face_recognition_sface/resolve/89e1f6f89ab68a12ab974b5b65162abf464a461f/face_recognition_sface_2021dec.onnx';

async function verify(bytes) {
  if (bytes.length !== expectedSize) throw new Error(`Unexpected SFace model size: ${bytes.length}`);
  const hash = createHash('sha256').update(bytes).digest('hex');
  if (hash !== expectedSha256) throw new Error(`SFace model SHA-256 mismatch: ${hash}`);
}

try {
  const existing = await readFile(destination).catch(() => null);
  if (existing) {
    await verify(existing);
    console.log('SFace model already present and verified.');
  } else {
    const response = await fetch(modelUrl, { redirect: 'follow' });
    if (!response.ok) throw new Error(`Model download failed: HTTP ${response.status}`);
    const bytes = Buffer.from(await response.arrayBuffer());
    await verify(bytes);
    await mkdir(dirname(destination), { recursive: true });
    const temporary = destination + '.download';
    await writeFile(temporary, bytes, { mode: 0o644 });
    await rename(temporary, destination);
    console.log('Downloaded and verified official OpenCV SFace model.');
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
