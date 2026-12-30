// Reproducible extraction of the user's 1536×1024 sheet. No redraw of the character.
const sharp = require('../front-end/node_modules/sharp');
const fs = require('node:fs/promises');
const path = require('node:path');
const names = ['searching-schemes', 'analyzing-profile', 'matching-schemes', 'checking-eligibility', 'fetching-information', 'gathering-documents', 'preparing-recommendations', 'waiting', 'extended-processing', 'almost-there', 'generating-response', 'completed'];
async function main() {
  const source = process.argv[2];
  if (!source) throw new Error('Usage: node scripts/extract-stark-stickers.cjs /path/to/sheet.png');
  const dest = path.resolve(__dirname, '../front-end/public/images/stark-ai');
  await fs.mkdir(dest, { recursive: true });
  for (let i = 0; i < names.length; i++) {
    const row = Math.floor(i / 4);
    const top = [0, 343, 674][row];
    const height = [279, 267, 259][row];
    const { data, info } = await sharp(source).resize(1536, 1024).extract({ left: (i % 4) * 384, top, width: 384, height }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    // Preserve everything inside the outer white sticker outline, including
    // the open lower edge where the original caption was cropped away.
    const edges = [];
    for (let y = 0; y < info.height; y++) {
      let left = info.width, right = -1;
      for (let x = 0; x < info.width; x++) {
        const n = (y * info.width + x) * 4;
        if (data[n] > 244 && data[n + 1] > 244 && data[n + 2] > 244) {
          left = Math.min(left, x); right = x;
        }
      }
      edges.push([left, right]);
    }
    for (let y = 0; y < info.height; y++) {
      const nearby = edges.slice(Math.max(0, y - 3), y + 4);
      const left = Math.min(...nearby.map(e => e[0]));
      const right = Math.max(...nearby.map(e => e[1]));
      for (let x = 0; x < info.width; x++) {
        if (x < left || x > right) data[(y * info.width + x) * 4 + 3] = 0;
      }
    }
    // The source's "almost there" sticker includes a filled progress bar.
    // Remove that detached prop: the app has no measured progress percentage.
    if (i === 9) {
      for (let y = 158; y < 211; y++) {
        for (let x = y < 200 ? 207 : 225; x < 360; x++) data[(y * info.width + x) * 4 + 3] = 0;
      }
    }
    await sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } }).webp({ quality: 86, alphaQuality: 100 }).toFile(path.join(dest, `${names[i]}.webp`));
  }
}
main().catch((error) => { console.error(error); process.exitCode = 1; });
