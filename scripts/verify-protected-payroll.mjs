import { execFileSync } from 'node:child_process';

const protectedFiles = [
  {
    path: 'src/utils.ts',
    // Git blob SHA-1 captured from the approved migration baseline.
    expectedBlob: 'd32b13ee612e352a69c470e2404e3a37f90b9afb',
    purpose: 'rumus payroll dan helper perhitungan yang sudah ada',
  },
];

let failed = false;
for (const file of protectedFiles) {
  let actual;
  try {
    actual = execFileSync('git', ['hash-object', file.path], { encoding: 'utf8' }).trim();
  } catch {
    console.error(`Gagal membaca file yang dilindungi: ${file.path}`);
    failed = true;
    continue;
  }

  if (actual !== file.expectedBlob) {
    console.error(`PERLINDUNGAN GAGAL: ${file.path} berubah. Tujuan: ${file.purpose}.`);
    console.error(`Expected Git blob: ${file.expectedBlob}`);
    console.error(`Actual Git blob:   ${actual}`);
    failed = true;
  } else {
    console.log(`OK: ${file.path} identik dengan baseline payroll yang disetujui.`);
  }
}

if (failed) {
  console.error('Build dihentikan karena ada perubahan pada kode payroll yang dilindungi.');
  process.exit(1);
}
