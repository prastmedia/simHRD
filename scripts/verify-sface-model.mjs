import { createHash } from 'node:crypto';
import { createReadStream, statSync } from 'node:fs';
import { resolve } from 'node:path';

const modelPath = resolve(process.cwd(), 'public/models/face_recognition_sface_2021dec.onnx');
const expectedSize = 38696353;
const expectedSha256 = '0ba9fbfa01b5270c96627c4ef784da859931e02f04419c829e83484087c34e79';

try {
  const actualSize = statSync(modelPath).size;
  if (actualSize !== expectedSize) {
    throw new Error(`Ukuran model tidak sesuai: ${actualSize} bytes; diharapkan ${expectedSize} bytes.`);
  }

  const hash = createHash('sha256');
  await new Promise((resolvePromise, reject) => {
    const stream = createReadStream(modelPath);
    stream.on('data', chunk => hash.update(chunk));
    stream.on('error', reject);
    stream.on('end', resolvePromise);
  });

  const actualSha256 = hash.digest('hex');
  if (actualSha256 !== expectedSha256) {
    throw new Error(`SHA-256 model tidak sesuai: ${actualSha256}`);
  }

  console.log('SFace ONNX valid: ukuran dan SHA-256 cocok.');
} catch (error) {
  console.error(`SFace ONNX verification failed: ${error.message}`);
  process.exitCode = 1;
}
