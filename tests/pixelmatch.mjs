import fs from 'node:fs';
import path from 'node:path';
import { PNG } from 'pngjs';
import pixelmatch from 'pixelmatch';

const beforeDir = process.argv[2] || 'screenshots/before-cleanup';
const afterDir = process.argv[3] || 'screenshots/after-cleanup';
const diffDir = process.argv[4] || 'screenshots/diff';
fs.mkdirSync(diffDir, { recursive: true });
const files = fs.readdirSync(beforeDir).filter(name => name.endsWith('.png')).sort();
let totalDiff = 0;
let compared = 0;
for (const name of files) {
  const afterPath = path.join(afterDir, name);
  if (!fs.existsSync(afterPath)) {
    console.log('MISSING', name);
    continue;
  }
  const a = PNG.sync.read(fs.readFileSync(path.join(beforeDir, name)));
  const b = PNG.sync.read(fs.readFileSync(afterPath));
  if (a.width !== b.width || a.height !== b.height) {
    console.log('SIZE DIFF', name, a.width + 'x' + a.height, b.width + 'x' + b.height);
    totalDiff += 1;
    continue;
  }
  const diff = new PNG({ width: a.width, height: a.height });
  const count = pixelmatch(a.data, b.data, diff.data, a.width, a.height, { threshold: 0.1 });
  if (count > 0) {
    fs.writeFileSync(path.join(diffDir, name), PNG.sync.write(diff));
    console.log('DIFF', name, count);
    totalDiff += count;
  }
  compared += 1;
}
console.log('compared=' + compared, 'total_diff_pixels=' + totalDiff);
process.exit(totalDiff === 0 ? 0 : 1);
