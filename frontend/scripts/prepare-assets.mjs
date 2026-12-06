import { readdir, mkdir, readFile, writeFile, copyFile, rm } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { dirname, resolve, parse } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const output = resolve(root, 'frontend/public/media');
const data = resolve(root, 'frontend/src/data');
const files = (await readdir(resolve(root, 'img')))
  .filter((name) => /\.(png|jpe?g)$/i.test(name))
  .sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));

// Only generated output is replaced. The source img/ and logos are never written.
await rm(output, { recursive: true, force: true });
await mkdir(resolve(output, 'thumbs'), { recursive: true });
await mkdir(resolve(output, 'originals'), { recursive: true });
await mkdir(data, { recursive: true });

let originalBytes = 0;
let thumbnailBytes = 0;
const flashes = [];
for (const [index, file] of files.entries()) {
  const source = resolve(root, 'img', file);
  const buffer = await readFile(source);
  const metadata = await sharp(buffer).metadata();
  const id = parse(file).name;
  const thumbnails = [];
  for (const width of [360, 720, 1200]) {
    const name = `${id}-${width}.webp`;
    let { data: thumbnail, info: result } = await sharp(buffer)
      .resize({ width, withoutEnlargement: true })
      .webp({ quality: 82, effort: 5 })
      .toBuffer({ resolveWithObject: true });
    // A few highly compressed line-art PNGs need a smaller WebP quality budget.
    if (thumbnail.length >= buffer.length) {
      ({ data: thumbnail, info: result } = await sharp(buffer)
        .resize({ width, withoutEnlargement: true })
        .webp({ quality: 60, effort: 5 })
        .toBuffer({ resolveWithObject: true }));
    }
    await writeFile(resolve(output, 'thumbs', name), thumbnail);
    thumbnailBytes += result.size;
    thumbnails.push({ width: result.width, src: `/media/thumbs/${encodeURIComponent(name)}`, bytes: result.size });
  }
  await copyFile(source, resolve(output, 'originals', file));
  originalBytes += buffer.length;
  flashes.push({
    id, file, number: String(index + 1).padStart(2, '0'),
    width: metadata.width, height: metadata.height,
    original: `/media/originals/${encodeURIComponent(file)}`,
    bytes: buffer.length, sha256: createHash('sha256').update(buffer).digest('hex'),
    thumbnails,
  });
}
for (const file of ['logo.png', 'logo2.png', 'favicon.png']) {
  await copyFile(resolve(root, file), resolve(output, file));
}
// Self-contained SVG tile keeps the supplied mark intact, with generous equal spacing.
const patternMark = (await readFile(resolve(root, 'favicon.png'))).toString('base64');
await writeFile(resolve(output, 'logo-pattern.svg'), `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="320" viewBox="0 0 320 320"><image x="128" y="128" width="64" height="64" href="data:image/png;base64,${patternMark}"/></svg>\n`);
await sharp(resolve(root, 'logo2.png'))
  .trim()
  .resize({ width: 320, withoutEnlargement: true })
  .webp({ quality: 90 })
  .toFile(resolve(output, 'logo-thumbnail.webp'));
await writeFile(resolve(data, 'flashes.json'), `${JSON.stringify(flashes, null, 2)}\n`);
console.log(`Prepared ${flashes.length} sheets. Originals: ${(originalBytes / 1048576).toFixed(2)} MiB; all 3 WebP sizes: ${(thumbnailBytes / 1048576).toFixed(2)} MiB.`);
