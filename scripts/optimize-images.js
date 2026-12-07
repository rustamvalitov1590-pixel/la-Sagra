/**
 * Convert all JPG photos in assets/photos/ to optimized WebP
 * Usage: node scripts/optimize-images.js
 */
const fs = require('fs');
const path = require('path');
const sharp = require('sharp');

const PHOTOS_DIR = path.resolve(__dirname, '..', 'assets', 'photos');

async function main() {
  const files = fs.readdirSync(PHOTOS_DIR).filter(f => /\.jpe?g$/i.test(f));
  let totalBefore = 0;
  let totalAfter = 0;

  for (const file of files) {
    const srcPath = path.join(PHOTOS_DIR, file);
    const baseName = file.replace(/\.jpe?g$/i, '');
    const destPath = path.join(PHOTOS_DIR, `${baseName}.webp`);

    const beforeBytes = fs.statSync(srcPath).size;
    await sharp(srcPath)
      .rotate()
      .resize({ width: 1440, withoutEnlargement: true })
      .webp({ quality: 80 })
      .toFile(destPath);

    const afterBytes = fs.statSync(destPath).size;
    totalBefore += beforeBytes;
    totalAfter += afterBytes;
    const savedPct = Math.round((1 - afterBytes / beforeBytes) * 100);
    console.log(`${file} -> ${baseName}.webp: ${(beforeBytes / 1024).toFixed(0)} KB -> ${(afterBytes / 1024).toFixed(0)} KB (-${savedPct}%)`);
  }

  console.log(`\nConverted ${files.length} images: ${(totalBefore / 1024 / 1024).toFixed(2)} MB -> ${(totalAfter / 1024 / 1024).toFixed(2)} MB`);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
