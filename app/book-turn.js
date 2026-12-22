import { createMeshRenderer } from './book-mesh.js';
import { createBookBackdrop } from './book-backdrop.js';

const strips = 18;
const float = Math.fround;
const mix = (from, to, amount) => from + (to - from) * amount;
const clamp = value => Math.max(0, Math.min(1, value));

function ease(progress, start, end) {
  const value = clamp((progress - start) / (end - start));
  return value * value * (3 - 2 * value);
}

function frameBlend(from, to, amount) {
  return float(float(from) + float(float(float(to) - float(from)) * float(amount)));
}

function frameEase(progress, start, end) {
  const value = clamp(float(float(float(progress) - float(start)) / float(float(end) - float(start))));
  return float(float(value * value) * float(3 - float(value * 2)));
}

function bookFrame(progress, width, height, origin, unit) {
  const approach = frameEase(progress, 0, .51), expand = frameEase(progress, .59, 1);
  const spread = Math.min(float(float(width) * float(.43)), float(float(height) * float(.4)));
  const spreadHeight = float(float(float(origin.height) * spread) / float(origin.width));
  const w = frameBlend(frameBlend(origin.width, spread, approach), width, expand);
  const h = frameBlend(frameBlend(origin.height, spreadHeight, approach), height, expand);
  const x = frameBlend(frameBlend(origin.left, float(float(width) * float(.5)), approach), 0, expand);
  const y = frameBlend(frameBlend(origin.top, float(float(float(height) - spreadHeight) * float(.44)), approach), 0, expand);
  const contact = float(frameEase(progress, 0, .25) * float(1 - expand));
  return {
    x, y, width: w, height: h,
    shadow: [float(float(float(10 * contact) + 2) * float(unit)), float(float(unit) * contact),
      float(float(unit) * float(float(contact * 6) + 2))],
    backing: [1, 3, float(w + 2), float(h + 4), 5, 5],
    clips: [[float(-w * float(1.5)), float(-h), 0, float(h * 2)],
      [0, float(-h), float(w * float(1.5)), float(h * 2)]],
    leaves: [frameEase(progress, .065, .675), frameEase(progress, .34, .835), frameEase(progress, .45, .93)]
  };
}

function color(argb) {
  const hex = (argb >>> 0).toString(16).padStart(8, '0');
  return `#${hex.slice(2)}${hex.slice(0, 2)}`;
}

function texture(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

function stock(height, fill, line, crestY, title) {
  const canvas = texture(240, height);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = fill;
  ctx.fillRect(0, 0, 240, height);
  ctx.strokeStyle = line;
  ctx.beginPath();
  ctx.roundRect(13, 14, 214, height - 28, 3);
  ctx.stroke();
  if (crestY) {
    const y = height * crestY;
    for (const radius of [23, 19]) {
      ctx.beginPath();
      ctx.arc(120, y, radius, 0, 2 * Math.PI);
      ctx.stroke();
    }
    for (let i = 0; i < 8; i++) {
      ctx.save();
      ctx.translate(120, y);
      ctx.rotate(i * Math.PI / 4);
      ctx.beginPath();
      ctx.moveTo(-3, 1);
      ctx.lineTo(0, i % 2 ? -14 : -31);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i % 2 ? -14 : -31);
      ctx.lineTo(3, -1);
      ctx.stroke();
      ctx.restore();
    }
  }
  if (title) {
    ctx.fillStyle = title.ink;
    ctx.font = `bold ${Math.min(25, 206 / Math.max(1, title.text.length))}px serif`;
    ctx.textAlign = 'center';
    ctx.fillText(title.text, 120, height * .54, 212);
  }
  return canvas;
}

function coverTexture(rect) {
  const density = devicePixelRatio || 1;
  const width = Math.max(1, Math.round(rect.width * density));
  const height = Math.max(1, Math.round(rect.height * density));
  const scale = Math.min(1, float(650 / Math.max(width, height)));
  const canvas = texture(Math.max(1, Math.round(float(width * scale))), Math.max(1, Math.round(float(height * scale))));
  canvas.getContext('2d').scale(density * scale, density * scale);
  return canvas;
}

function captureLabel(ctx, element, rect, scrollContainer) {
  const style = getComputedStyle(element);
  const top = element.getBoundingClientRect().top;
  const origin = scrollContainer?.getBoundingClientRect();
  const scrollLeft = scrollContainer?.scrollLeft || 0, scrollTop = scrollContainer?.scrollTop || 0;
  const lineTop = origin ? top - origin.top + scrollTop : top;
  // Preserve inline leading while matching the page's vertical paint snapping.
  const paintOffset = Math.round(lineTop) - lineTop;
  ctx.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
  ctx.fillStyle = style.color;
  ctx.textBaseline = 'alphabetic';
  const range = document.createRange();
  const lines = [];
  let offset = 0;
  for (const letter of element.textContent) {
    range.setStart(element.firstChild, offset);
    offset += letter.length;
    range.setEnd(element.firstChild, offset);
    const bounds = range.getBoundingClientRect();
    const previous = lines.at(-1);
    if (previous && Math.abs(previous.bounds.top - bounds.top) < .5) previous.text += letter;
    else lines.push({ text: letter, bounds });
  }
  for (const { text, bounds } of lines) {
    const ascent = ctx.measureText(text).fontBoundingBoxAscent;
    if (origin) {
      // Rasterize scroll content before applying its snapped viewport translation.
      const density = devicePixelRatio || 1;
      const originX = Math.round((origin.left + scrollX) * density) - Math.round(scrollX * density);
      const originY = Math.round((origin.top + scrollY) * density) - Math.round(scrollY * density);
      const x = (bounds.left - origin.left + scrollLeft) * density +
        originX - Math.round(scrollLeft * density) - Math.round(rect.left * density);
      const y = (bounds.top - origin.top + scrollTop + ascent + paintOffset) * density +
        originY - Math.round(scrollTop * density) - Math.round(rect.top * density);
      ctx.fillText(text, x / density, y / density);
    } else ctx.fillText(text, bounds.left - rect.left, bounds.top - rect.top + ascent + paintOffset);
  }
}

function captureJacket(jacket, rect) {
  const canvas = coverTexture(rect);
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  const image = jacket.querySelector('img');
  const cloth = getComputedStyle(jacket).getPropertyValue('--jacket-cloth').trim();
  ctx.beginPath();
  ctx.roundRect(0, 0, rect.width, rect.height, parseFloat(getComputedStyle(jacket).borderTopLeftRadius) || 0);
  ctx.clip();
  ctx.fillStyle = cloth;
  ctx.fillRect(0, 0, rect.width, rect.height);
  const imageRect = image.getBoundingClientRect();
  const zoom = Math.max(imageRect.width / image.naturalWidth, imageRect.height / image.naturalHeight);
  const fittedWidth = image.naturalWidth * zoom, fittedHeight = image.naturalHeight * zoom;
  const fittedX = imageRect.left + (imageRect.width - fittedWidth) / 2;
  const fittedY = imageRect.top + (imageRect.height - fittedHeight) / 2;
  // Snap the fitted image before mapping its visible crop, as the page painter does.
  const x = Math.round(fittedX), y = Math.round(fittedY);
  const w = Math.round(fittedX + fittedWidth) - x, h = Math.round(fittedY + fittedHeight) - y;
  const left = Math.max(x, Math.round(imageRect.left)), top = Math.max(y, Math.round(imageRect.top));
  const right = Math.min(x + w, Math.round(imageRect.right)), bottom = Math.min(y + h, Math.round(imageRect.bottom));
  ctx.save();
  ctx.beginPath();
  const imageStyle = getComputedStyle(image);
  ctx.roundRect(imageRect.left - rect.left, imageRect.top - rect.top, imageRect.width, imageRect.height,
    [imageStyle.borderTopLeftRadius, imageStyle.borderTopRightRadius, imageStyle.borderBottomRightRadius,
      imageStyle.borderBottomLeftRadius].map(radius => parseFloat(radius) || 0));
  ctx.clip();
  ctx.drawImage(image, (left - x) * image.naturalWidth / w, (top - y) * image.naturalHeight / h,
    (right - left) * image.naturalWidth / w, (bottom - top) * image.naturalHeight / h,
    left - rect.left, top - rect.top, right - left, bottom - top);
  ctx.restore();
  const label = jacket.querySelector('.jacket-label');
  const bounds = label.getBoundingClientRect();
  const labelTop = bounds.top - rect.top;
  const shade = ctx.createLinearGradient(0, labelTop, 0, labelTop + bounds.height);
  shade.addColorStop(0, 'transparent');
  shade.addColorStop(.5, '#0e152099');
  shade.addColorStop(1, '#141f20e3');
  ctx.fillStyle = shade;
  ctx.fillRect(bounds.left - rect.left, labelTop, bounds.width, bounds.height);
  for (const text of label.children) if (text.textContent) captureLabel(ctx, text, rect);
  for (const layer of jacket.querySelectorAll('canvas[data-journal-stock]')) {
    if (!layer.width || !layer.height) continue;
    const box = layer.getBoundingClientRect();
    ctx.drawImage(layer, box.left - rect.left, box.top - rect.top, box.width, box.height);
  }
  return { canvas, cloth, title: label.querySelector('strong').textContent };
}

function captureAlbumCover(cover, rect) {
  const canvas = coverTexture(rect);
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  const { width, height, left, top } = rect;
  const cloth = getComputedStyle(cover).getPropertyValue('--album').trim();
  ctx.beginPath();
  ctx.roundRect(0, 0, width, height, 6);
  ctx.clip();
  ctx.fillStyle = cloth;
  ctx.fillRect(0, 0, width, height);
  const stock = cover.querySelector('.journal-album-stock');
  if (stock.width && stock.height) ctx.drawImage(stock, 0, 0, width, height);
  const label = cover.querySelector('.journal-album-label');
  const scrollContainer = cover.closest('.journal-albums');
  const bounds = label.getBoundingClientRect();
  ctx.strokeStyle = getComputedStyle(label).borderTopColor;
  ctx.beginPath();
  ctx.roundRect(bounds.left - left + .5, bounds.top - top + .5, bounds.width - 1, bounds.height - 1, 2);
  ctx.stroke();
  for (const child of label.children) {
    const box = child.getBoundingClientRect();
    if (child instanceof HTMLCanvasElement) {
      const size = Math.min(box.width, box.height);
      if (child.width && child.height) ctx.drawImage(child, box.left - left + (box.width - size) / 2, box.top - top, size, size);
    } else if (child.textContent) captureLabel(ctx, child, rect, scrollContainer);
  }
  const edges = cover.querySelector('.journal-album-edges');
  if (edges.width && edges.height) ctx.drawImage(edges, 0, 0, width, height);
  return { canvas, cloth, title: label.querySelector('span').textContent };
}

export function captureBookPassage(jacket) {
  const rect = jacket.getBoundingClientRect();
  if (!rect.width || !rect.height || rect.bottom <= 0 || rect.top >= innerHeight) return;
  if (jacket.matches('.journal-album')) return { rect, print: captureAlbumCover(jacket, rect) };
  const image = jacket.querySelector('img');
  if (!image?.naturalWidth) return;
  return { rect, print: captureJacket(jacket, rect) };
}

function captureNavigation() {
  const source = document.querySelector('#navigation[data-dock]')?.parentElement;
  const rect = source?.getBoundingClientRect();
  if (!rect?.width || !rect.height) return;
  const copy = source.cloneNode(true);
  // Keep the dock's painted layout when routing removes its ID and page-specific styles.
  const properties = [
    'display', 'position', 'box-sizing', 'width', 'height', 'min-width', 'min-height', 'max-width', 'max-height',
    'top', 'right', 'bottom', 'left', 'padding', 'margin', 'border', 'border-radius', 'background', 'box-shadow',
    'color', 'font-family', 'font-size', 'font-weight', 'line-height', 'text-align', 'text-decoration', 'white-space',
    'align-items', 'justify-content', 'flex-direction', 'flex', 'gap', 'grid-template-columns', 'grid-template-rows',
    'transform', 'transform-origin', 'isolation', 'z-index', 'overflow', 'opacity'
  ];
  const freeze = (from, to, pseudo) => {
    const style = getComputedStyle(from, pseudo);
    for (const property of properties) to.style.setProperty(property, style.getPropertyValue(property));
    to.style.transition = 'none';
    to.style.animation = 'none';
    to.removeAttribute('id');
  };
  const originals = [source, ...source.querySelectorAll('*')];
  const copies = [copy, ...copy.querySelectorAll('*')];
  originals.forEach((node, index) => {
    const clone = copies[index];
    freeze(node, clone);
    if (node instanceof HTMLCanvasElement && node.width && node.height) clone.getContext('2d')?.drawImage(node, 0, 0);
    if (node.id === 'navigation') {
      const indicator = document.createElement('div');
      freeze(node, indicator, '::before');
      clone.prepend(indicator);
    }
  });
  copy.className = 'book-turn-navigation';
  copy.style.position = 'absolute';
  copy.style.inset = 'auto';
  copy.style.left = `${rect.left}px`;
  copy.style.top = `${rect.top}px`;
  copy.style.width = `${rect.width}px`;
  copy.style.height = `${rect.height}px`;
  copy.style.margin = '0';
  copy.style.transform = 'none';
  copy.style.zIndex = '0';
  copy.inert = true;
  return copy;
}

export function captureSurface(root, sourceJacket) {
  const rect = root.getBoundingClientRect();
  const copy = document.createElement('div');
  copy.className = 'book-turn-scene';
  copy.inert = true;
  const sheet = document.createElement('div');
  copy.append(sheet);
  const navigation = sourceJacket && captureNavigation();
  if (navigation) copy.append(navigation);
  for (const child of root.children) sheet.append(child.cloneNode(true));
  sheet.className = 'book-turn-surface';
  for (const node of sheet.querySelectorAll('[id]')) node.removeAttribute('id');
  sheet.style.cssText = `left:${rect.left}px; top:${rect.top}px; width:${rect.width}px; height:${rect.height}px; padding:${getComputedStyle(root).padding};`;
  const jackets = '.book-art, .journal-album';
  const jacketIndex = sourceJacket ? [...root.querySelectorAll(jackets)].indexOf(sourceJacket) : -1;
  const scrollables = '.book-leaf-scroll, .journal-albums, .album-leaf';
  const scroll = [...root.querySelectorAll(scrollables)].map(node => [node.scrollLeft, node.scrollTop]);
  const canvases = root.querySelectorAll('canvas');
  for (const [index, node] of [...sheet.querySelectorAll('canvas')].entries()) {
    const source = canvases[index];
    if (source.width && source.height) node.getContext('2d')?.drawImage(source, 0, 0);
  }
  const photos = root.querySelectorAll('.album-photo img[data-art]');
  for (const [index, node] of [...sheet.querySelectorAll('.album-photo img[data-art]')].entries()) {
    const source = photos[index];
    if (!source.complete || !source.naturalWidth) continue;
    const image = texture(source.naturalWidth, source.naturalHeight);
    image.className = 'book-turn-photo';
    image.style.filter = getComputedStyle(source).filter;
    image.getContext('2d')?.drawImage(source, 0, 0);
    node.replaceWith(image);
  }
  return { copy, scroll, scrollables, navigation, jacket: sheet.querySelectorAll(jackets)[jacketIndex] };
}

function vertices(angle, bend, width, height) {
  const sine = float(Math.sin(angle));
  width = float(width);
  height = float(height);
  return [0, 1].map(row => {
    let x = 0, depth = 0;
    return Array.from({ length: strips + 1 }, (_, i) => {
      const perspective = float(1 / float(1 - float(float(.21) * depth)));
      const point = [float(float(width * x) * perspective),
        float(height * float(float((row - .5) * perspective) + .5))];
      const curvature = float(float(float(float((i + .5) / strips) * float(1.18)) - float(.34)) +
        float((1 - row) * float(.34)));
      const rotation = float(angle + (bend ? float(curvature * sine) : 0));
      x = float(x + Math.cos(rotation) / strips);
      depth = float(depth + Math.sin(rotation) / strips);
      return point;
    });
  });
}

function shadeLeaf(bitmap, angle, bend, cache) {
  const base = Math.round(float(255 - float((bend ? 43 : 27) * float(Math.sin(angle)))));
  if (base === 255) return bitmap;
  let entry = cache.get(bitmap);
  if (!entry) {
    entry = { canvas: texture(bitmap.width, bitmap.height) };
    cache.set(bitmap, entry);
  }
  if (entry.base !== base) {
    const ctx = entry.canvas.getContext('2d');
    ctx.clearRect(0, 0, bitmap.width, bitmap.height);
    ctx.drawImage(bitmap, 0, 0);
    const shadow = ctx.createLinearGradient(0, 0, bitmap.width, 0);
    for (let i = 0; i <= strips; i++) {
      const gray = base + Math.trunc((255 - base) * i / strips);
      shadow.addColorStop(i / strips, `rgb(0 0 0 / ${1 - gray / 255})`);
    }
    // Tint in texture space so the native vertex shades follow each bent strip.
    ctx.globalCompositeOperation = 'source-atop';
    ctx.fillStyle = shadow;
    ctx.fillRect(0, 0, bitmap.width, bitmap.height);
    ctx.globalCompositeOperation = 'source-over';
    entry.base = base;
  }
  return entry.canvas;
}

function drawTriangle(ctx, bitmap, slice, index, points, origin, right, bottom) {
  const [a, b, c] = points;
  const areaTwice = Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
  if (areaTwice < .05) return;
  const ab = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const bc = Math.hypot(c[0] - b[0], c[1] - b[1]);
  const ca = Math.hypot(a[0] - c[0], a[1] - c[1]);
  const perimeter = ab + bc + ca;
  const incenter = [0, 1].map(axis => (bc * a[axis] + ca * b[axis] + ab * c[axis]) / perimeter);
  // Overlap the clipped triangles by a subpixel to close antialiasing gaps.
  const outset = 1 + .7 * perimeter / areaTwice;
  const expanded = points.map(point => point.map((coord, axis) => mix(incenter[axis], coord, outset)));
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(...expanded[0]);
  ctx.lineTo(...expanded[1]);
  ctx.lineTo(...expanded[2]);
  ctx.closePath();
  ctx.clip();
  ctx.transform((right[0] - origin[0]) / slice, (right[1] - origin[1]) / slice,
    (bottom[0] - origin[0]) / bitmap.height, (bottom[1] - origin[1]) / bitmap.height, ...origin);
  ctx.drawImage(bitmap, -index * slice, 0);
  ctx.restore();
}

function drawLeaf(ctx, bitmap, progress, bend, width, height, cache) {
  const angle = float(float(Math.PI) * float(progress));
  const [top, bottom] = vertices(angle, bend, width, height);
  if (top.every(point => Math.abs(point[0]) < .1) && bottom.every(point => Math.abs(point[0]) < .1)) return;
  const slice = bitmap.width / strips;
  bitmap = shadeLeaf(bitmap, angle, bend, cache);
  ctx.save();
  ctx.beginPath();
  // A bent mesh can fold over itself; clip to the union of its triangles.
  for (let i = 0; i < strips; i++) {
    for (const points of [[top[i], bottom[i], bottom[i + 1]], [top[i], bottom[i + 1], top[i + 1]]]) {
      let [a, b, c] = points;
      if ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) < 0) [b, c] = [c, b];
      ctx.moveTo(...a);
      ctx.lineTo(...b);
      ctx.lineTo(...c);
      ctx.closePath();
    }
  }
  ctx.clip();
  for (let i = 0; i < strips; i++) {
    const a = top[i], b = top[i + 1], c = bottom[i], d = bottom[i + 1];
    const right = [a[0] + d[0] - c[0], a[1] + d[1] - c[1]];
    drawTriangle(ctx, bitmap, slice, i, [a, c, d], a, right, c);
    const lower = [a[0] + d[0] - b[0], a[1] + d[1] - b[1]];
    drawTriangle(ctx, bitmap, slice, i, [a, d, b], a, b, lower);
  }
  ctx.restore();
}

export function turnBook(passage, surface, opening, target, onFinish) {
  const { print } = passage;
  const viewWidth = document.documentElement.clientWidth, viewHeight = innerHeight;
  // Android's view bounds and animation coordinates use physical pixels.
  const unit = devicePixelRatio || 1;
  const width = Math.round(viewWidth * unit), height = Math.round(viewHeight * unit);
  const rect = Object.fromEntries(['left', 'top', 'width', 'height'].map(key => [key, Math.round(passage.rect[key] * unit)]));
  const dark = getComputedStyle(document.documentElement).colorScheme === 'dark';
  const overlay = document.createElement('div');
  overlay.className = 'book-turn';
  overlay.setAttribute('aria-hidden', 'true');
  const dim = document.createElement('div');
  dim.className = 'book-turn-dim';
  const canvas = texture(1, 1);
  const meshCanvas = texture(width, height);
  let meshRenderer = createMeshRenderer(meshCanvas, width, height, unit);
  const paint = document.createElement('div');
  paint.className = 'book-turn-paint';
  paint.append(canvas);
  if (meshRenderer) paint.append(meshCanvas);
  // Fade the entire dimmed backdrop on entry; on return the dim stays behind the detail page.
  surface.copy.classList.add('book-turn-scene');
  if (opening) {
    surface.copy.append(dim);
    overlay.append(surface.copy, paint);
  } else overlay.append(dim, surface.copy, paint);
  document.body.append(overlay);
  const cover = target || surface.jacket;
  const navigation = opening ? surface.navigation : document.querySelector('#navigation[data-dock]')?.parentElement;
  const coverAlpha = cover ? Number(getComputedStyle(cover).opacity) : 1;
  const originals = [cover, navigation].filter(Boolean).map(element => ({
    element, opacity: element.style.getPropertyValue('opacity'), priority: element.style.getPropertyPriority('opacity')
  }));
  for (const [index, node] of [...surface.copy.querySelectorAll(surface.scrollables)].entries()) {
    [node.scrollLeft, node.scrollTop] = surface.scroll[index];
  }
  const ctx = canvas.getContext('2d');
  const paperHeight = Math.max(220, Math.min(420, Math.round(float(float(240 * rect.height) / rect.width))));
  const shadeCache = new Map();
  const ink = color(dark ? -2033861719 : 1431783737);
  const lining = stock(paperHeight, print.cloth, color(-2130706433), .47);
  const printed = stock(paperHeight, color(dark ? -14079958 : -330263), ink, .47);
  const paper = stock(paperHeight, color(dark ? -13094097 : -1515572), ink);
  const title = stock(paperHeight, color(dark ? -14079958 : -330263), ink, .4,
    { text: print.title, ink: dark ? color(-1779004) : print.cloth });
  let backdrop = meshRenderer ? createBookBackdrop(paint, title, unit, dark) : null;
  const duration = opening ? 1060 : 780;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  // Use the browser's cubic-bezier sampler for the Android animator's progress.
  const clock = canvas.animate([], {
    duration, easing: 'cubic-bezier(.31, .12, .48, 1)'
  });
  let frame;
  let finished = false;
  function releaseMesh() {
    backdrop?.stop();
    backdrop = null;
    meshRenderer?.stop();
    meshRenderer = null;
    meshCanvas.remove();
  }
  function draw(progress) {
    surface.copy.style.opacity = opening ? 1 - ease(progress, .67, .95) : ease(progress, .67, .95);
    if (navigation) navigation.style.opacity = 1 - ease(progress, 0, .14);
    dim.style.opacity = .32 * ease(progress, 0, .83);
    const coverFade = cover ? ease(progress, 0, .08) : 1;
    if (cover) cover.style.opacity = (1 - coverFade) * coverAlpha;
    const opacity = coverFade * (1 - ease(progress, .82, 1));
    paint.style.opacity = opacity;
    paint.style.visibility = opacity ? 'visible' : 'hidden';
    if (!opacity) return;
    const layout = bookFrame(progress, width, height, rect, unit);
    const { x, y, width: w, height: h } = layout;
    const shadowSigma = float(float(float(.57735) * layout.shadow[0]) + float(.5));
    if (!backdrop) {
      const padding = Math.ceil(3 * shadowSigma + Math.max(Math.abs(layout.shadow[1]), Math.abs(layout.shadow[2]))) + 3;
      const bounds = [x - padding, y - padding, x + w + padding + 2, y + h + padding + 4];
      for (const [index, amount] of layout.leaves.entries()) {
        for (const point of vertices(float(float(Math.PI) * float(amount)), index !== 0, w, h).flat()) {
          const px = x + point[0], py = y + point[1];
          bounds[0] = Math.min(bounds[0], px - 2); bounds[1] = Math.min(bounds[1], py - 2);
          bounds[2] = Math.max(bounds[2], px + 2); bounds[3] = Math.max(bounds[3], py + 2);
        }
      }
      const left = Math.max(0, Math.min(width - 1, Math.floor(bounds[0])));
      const top = Math.max(0, Math.min(height - 1, Math.floor(bounds[1])));
      const right = Math.max(left + 1, Math.min(width, Math.ceil(bounds[2])));
      const bottom = Math.max(top + 1, Math.min(height, Math.ceil(bounds[3])));
      const cw = right - left, ch = bottom - top;
      if (canvas.width !== cw) canvas.width = cw;
      if (canvas.height !== ch) canvas.height = ch;
      Object.assign(canvas.style, {
        inset: 'auto', left: '0', top: '0', width: `${cw}px`, height: `${ch}px`, transformOrigin: '0 0',
        transform: `matrix(${1 / unit},0,0,${1 / unit},${left / unit},${top / unit})`
      });
      ctx.setTransform(1, 0, 0, 1, -left, -top);
      ctx.clearRect(left, top, cw, ch);
    }
    ctx.save();
    ctx.translate(x, y);
    if (backdrop) backdrop.draw(layout, shadowSigma);
    else {
      // Android converts radius to sigma; Canvas uses twice sigma as shadowBlur.
      ctx.shadowBlur = 2 * shadowSigma;
      ctx.shadowOffsetX = layout.shadow[1];
      ctx.shadowOffsetY = layout.shadow[2];
      ctx.shadowColor = color(dark ? -1124073472 : 2031030296);
      ctx.fillStyle = color(dark ? -13488336 : -1186086);
      ctx.beginPath();
      ctx.roundRect(0, 0, w, h, 5);
      ctx.fill();
      ctx.shadowColor = 'transparent';
      ctx.fillStyle = color(dark ? -11713216 : -924470);
      ctx.beginPath();
      ctx.roundRect(layout.backing[0], layout.backing[1], layout.backing[2] - layout.backing[0],
        layout.backing[3] - layout.backing[1], layout.backing[4]);
      ctx.fill();
      ctx.drawImage(title, 0, 0, w, h);
    }
    const [covers, printedProgress, paperProgress] = layout.leaves;
    const leaves = [
      [covers < .5 ? print.canvas : lining, covers, false],
      [printed, printedProgress, true],
      [paper, paperProgress, true]
    ];
    const meshLeaves = meshRenderer ? leaves.map(([bitmap, amount, bend]) => {
      const angle = float(float(Math.PI) * float(amount));
      const base = Math.round(float(255 - float((bend ? 43 : 27) * float(Math.sin(angle)))));
      return {
        bitmap, points: vertices(angle, bend, w, h),
        shades: Array.from({ length: strips + 1 }, (_, i) => base + Math.trunc((255 - base) * i / strips))
      };
    }) : [];
    if (meshRenderer) {
      const points = meshLeaves.flatMap(leaf => leaf.points.flat());
      const xs = points.map(point => x + point[0]), ys = points.map(point => y + point[1]);
      const bounds = [Math.max(x + layout.clips[0][0], Math.min(...xs)), Math.max(y + layout.clips[0][1], Math.min(...ys)),
        Math.min(x + layout.clips[1][2], Math.max(...xs)), Math.min(y + layout.clips[0][3], Math.max(...ys))];
      if (!meshRenderer.begin(bounds)) {
        releaseMesh();
        ctx.restore();
        draw(progress);
        return;
      }
    }
    function paintLeaves() {
      for (const left of [true, false]) {
        const clip = layout.clips[left ? 0 : 1];
        if (!meshRenderer) {
          ctx.save();
          ctx.beginPath();
          ctx.rect(clip[0], clip[1], clip[2] - clip[0], clip[3] - clip[1]);
          ctx.clip();
        }
        try {
          for (const index of left ? [0, 1, 2] : [2, 1, 0]) {
            if (!meshRenderer) { drawLeaf(ctx, ...leaves[index], w, h, shadeCache); continue; }
            const { bitmap, points, shades } = meshLeaves[index];
            meshRenderer.leaf(bitmap, points, shades, x, y,
              [x + clip[0], y + clip[1], x + clip[2], y + clip[3]]);
          }
        } finally {
          if (!meshRenderer) ctx.restore();
        }
      }
    }
    try { paintLeaves(); } catch (error) {
      if (!meshRenderer) throw error;
      releaseMesh();
      ctx.restore();
      draw(progress);
      return;
    }
    ctx.restore();
  }
  function tick() {
    const progress = clock.effect.getComputedTiming().progress;
    if (progress !== null) draw(opening ? progress : 1 - progress);
    frame = requestAnimationFrame(tick);
  }
  function finish() {
    if (finished) return;
    finished = true;
    cancelAnimationFrame(frame);
    clock.cancel();
    window.removeEventListener('resize', finish);
    motion.removeEventListener('change', finish);
    releaseMesh();
    overlay.remove();
    for (const { element, opacity, priority } of originals) {
      if (opacity) element.style.setProperty('opacity', opacity, priority);
      else element.style.removeProperty('opacity');
    }
    for (const bitmap of [canvas, print.canvas, lining, printed, paper, title,
      ...[...shadeCache.values()].map(entry => entry.canvas), ...surface.copy.querySelectorAll('canvas')]) {
      bitmap.width = bitmap.height = 0;
    }
    shadeCache.clear();
    onFinish();
  }
  overlay.addEventListener('wheel', event => event.preventDefault(), { passive: false });
  window.addEventListener('resize', finish, { once: true });
  motion.addEventListener('change', finish, { once: true });
  draw(opening ? 0 : 1);
  frame = requestAnimationFrame(tick);
  clock.finished.then(finish, finish);
  return finish;
}
