// Cuts the emblem out of design/brand/logo-original.jpeg, with a transparent background.
// Run from the project root: node scripts/make-logo.cjs
const { join } = require("node:path");
const root = join(__dirname, "..");
const sharp = require(join(root, "front-end/node_modules/sharp"));

(async () => {
  // The brand name is live text on the site, so it can be translated.
  const { data, info } = await sharp(join(root, "design/brand/logo-original.jpeg"))
    .removeAlpha().raw().toBuffer({ resolveWithObject: true });
  // The paper colour, averaged from an empty corner.
  const paper = [0, 0, 0];
  for (let y = 0; y < 20; y++) for (let x = 0; x < 20; x++) paper.forEach((_, k) => { paper[k] += data[(y * info.width + x) * 3 + k] / 400; });
  const out = Buffer.alloc(info.width * info.height * 4);
  for (let i = 0; i < info.width * info.height; i++) {
    const rgb = [data[i * 3], data[i * 3 + 1], data[i * 3 + 2]];
    const alpha = Math.min(1, Math.max(0, (Math.min(...paper) - Math.min(...rgb) - 16) / 105));
    // Take the paper colour out of edge pixels, so there is no pale halo.
    rgb.forEach((c, k) => { out[i * 4 + k] = alpha ? Math.max(0, Math.min(255, Math.round((c - paper[k] * (1 - alpha)) / alpha))) : 0; });
    out[i * 4 + 3] = Math.round(alpha * 255);
  }
  const emblem = await sharp(out, { raw: { width: info.width, height: info.height, channels: 4 } }).trim({ threshold: 20 }).png().toBuffer();
  const logo = await sharp(emblem).png({ compressionLevel: 9 }).toFile(join(root, "front-end/public/brand/emblem.png"));
  const clear = { r: 0, g: 0, b: 0, alpha: 0 };
  const app = join(root, "front-end/src/app");
  await sharp(emblem).resize(192, 192, { fit: "contain", background: clear }).png().toFile(join(app, "icon.png"));
  await sharp(emblem).resize(152, 152, { fit: "contain", background: clear }).extend({ top: 14, bottom: 14, left: 14, right: 14, background: clear })
    .flatten({ background: "#fff" }).png().toFile(join(app, "apple-icon.png"));
  console.log(logo.width, logo.height, logo.size);
})();
