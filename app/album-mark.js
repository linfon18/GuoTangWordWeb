import { marksByArt, marksByTitle } from './album-mark-data.js';

const lookup = (table, key) => Object.hasOwn(table, key) ? table[key] : '';
export const defaultMark = '\u270f\ufe0f';

export function stampGlyph(row, firstWord) {
  const title = row.title?.split(' · ', 1)[0];
  return row.stamp || lookup(marksByTitle, title) || lookup(marksByArt, row.art) ||
    lookup(marksByArt, firstWord?.art ?? firstWord?.id);
}

export function drawStamp(canvas, glyph, { size, ink }) {
  canvas.width = canvas.height = size;
  const context = canvas.getContext('2d');
  if (!context) return;
  context.fillStyle = '#fff';
  context.font = `${0.88 * size}px "Noto Color Emoji", "Apple Color Emoji", "Segoe UI Emoji", sans-serif`;
  context.textAlign = 'center';
  const { fontBoundingBoxAscent, fontBoundingBoxDescent } = context.measureText(glyph);
  const baseline = Number.isFinite(fontBoundingBoxAscent + fontBoundingBoxDescent)
    ? (size + fontBoundingBoxAscent - fontBoundingBoxDescent) / 2 : size * .8;
  context.fillText(glyph, size / 2, baseline);
  const image = context.getImageData(0, 0, size, size);
  const pixels = image.data;
  const [red, green, blue] = ink;
  // AlbumMark keeps the glyph's luminance as varying opacity in one ink color.
  for (let i = 0; i < pixels.length; i += 4) {
    const luminance = (pixels[i] * .24 + pixels[i + 1] * .59 + pixels[i + 2] * .17) / 255;
    pixels[i] = red;
    pixels[i + 1] = green;
    pixels[i + 2] = blue;
    pixels[i + 3] *= 1 - luminance * .67;
  }
  context.putImageData(image, 0, 0);
}
