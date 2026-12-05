const strips = 18;
const mix = (from, to, amount) => from + (to - from) * amount;
const clamp = value => Math.max(0, Math.min(1, value));

function ease(progress, start, end) {
  const value = clamp((progress - start) / (end - start));
  return value * value * (3 - 2 * value);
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
  ctx.strokeRect(13, 14, 214, height - 28);
  if (crestY) {
    const y = height * crestY;
    ctx.beginPath();
    for (const radius of [19, 23]) {
      ctx.moveTo(120 + radius, y);
      ctx.arc(120, y, radius, 0, 2 * Math.PI);
    }
    ctx.stroke();
    for (let i = 0; i < 8; i++) {
      ctx.save();
      ctx.translate(120, y);
      ctx.rotate(i * Math.PI / 4);
      ctx.beginPath();
      ctx.moveTo(-3, 1);
      ctx.lineTo(0, i % 2 ? -14 : -31);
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

function captureJacket(jacket, rect) {
  const height = Math.round(240 * rect.height / rect.width);
  const canvas = texture(240, height);
  const ctx = canvas.getContext('2d');
  const image = jacket.querySelector('img');
  const cloth = getComputedStyle(jacket).getPropertyValue('--jacket-cloth').trim();
  const scale = 240 / rect.width;
  ctx.fillStyle = cloth;
  ctx.fillRect(0, 0, 240, height);
  const imageRect = image.getBoundingClientRect();
  const zoom = Math.max(imageRect.width / image.naturalWidth, imageRect.height / image.naturalHeight);
  const sourceWidth = imageRect.width / zoom;
  const sourceHeight = imageRect.height / zoom;
  ctx.drawImage(image, (image.naturalWidth - sourceWidth) / 2, (image.naturalHeight - sourceHeight) / 2,
    sourceWidth, sourceHeight, 0, 0, imageRect.width * scale, imageRect.height * scale);
  const label = jacket.querySelector('.jacket-label');
  const labelTop = (label.getBoundingClientRect().top - rect.top) * scale;
  const shade = ctx.createLinearGradient(0, labelTop, 0, height);
  shade.addColorStop(0, 'transparent');
  shade.addColorStop(.5, '#0e152099');
  shade.addColorStop(1, '#141f20e3');
  ctx.fillStyle = shade;
  ctx.fillRect(0, labelTop, 240, height - labelTop);
  for (const text of label.children) {
    const style = getComputedStyle(text);
    const bounds = text.getBoundingClientRect();
    ctx.font = `${style.fontWeight} ${parseFloat(style.fontSize) * scale}px ${style.fontFamily}`;
    ctx.fillStyle = style.color;
    ctx.textBaseline = 'middle';
    ctx.fillText(text.textContent, (bounds.left - rect.left) * scale,
      (bounds.top - rect.top + bounds.height / 2) * scale, bounds.width * scale);
  }
  const spine = ctx.createLinearGradient(0, 0, 10 * scale, 0);
  for (const [offset, ink] of [[0, '#0009'], [.28, '#0002'], [.46, '#fff6'], [.62, '#0003'], [1, 'transparent']]) {
    spine.addColorStop(offset, ink);
  }
  ctx.fillStyle = spine;
  ctx.fillRect(0, 0, 10 * scale, height);
  ctx.fillStyle = '#f4ebd6';
  ctx.fillRect(scale, height - 5 * scale, 240 - 2 * scale, 3 * scale);
  const ribbon = jacket.querySelector('.book-ribbon');
  if (ribbon) {
    const bounds = ribbon.getBoundingClientRect();
    const x = (bounds.left - rect.left) * scale;
    const w = bounds.width * scale;
    const h = bounds.height * scale;
    ctx.fillStyle = getComputedStyle(ribbon).backgroundColor;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + w, 0);
    ctx.lineTo(x + w, h * .88);
    ctx.lineTo(x + w / 2, h * .7);
    ctx.lineTo(x, h * .88);
    ctx.fill();
  }
  return { canvas, cloth, title: label.querySelector('strong').textContent };
}

export function captureBookPassage(jacket) {
  const rect = jacket.getBoundingClientRect();
  const image = jacket.querySelector('img');
  if (!rect.width || !rect.height || rect.bottom <= 0 || rect.top >= innerHeight || !image?.naturalWidth) return;
  return { rect, print: captureJacket(jacket, rect) };
}

export function captureSurface(root, sourceJacket) {
  const rect = root.getBoundingClientRect();
  const copy = document.createElement('div');
  for (const child of root.children) copy.append(child.cloneNode(true));
  const scrollPosition = root.querySelector('.book-leaf-scroll')?.scrollTop;
  copy.classList.add('book-turn-surface');
  copy.inert = true;
  for (const node of copy.querySelectorAll('[id]')) node.removeAttribute('id');
  copy.style.cssText = `left:${rect.left}px; top:${rect.top}px; width:${rect.width}px; height:${rect.height}px; padding:${getComputedStyle(root).padding};`;
  const jacketIndex = sourceJacket ? [...root.querySelectorAll('.book-art')].indexOf(sourceJacket) : -1;
  return { copy, scrollPosition, jacket: copy.querySelectorAll('.book-art')[jacketIndex] };
}

function vertices(angle, bend, width, height) {
  const sine = Math.sin(angle);
  return [0, 1].map(row => {
    let x = 0, depth = 0;
    return Array.from({ length: strips + 1 }, (_, i) => {
      const perspective = 1 / (1 - .21 * depth);
      const point = [width * x * perspective, height * ((row - .5) * perspective + .5)];
      const rotation = angle + (bend ? (((i + .5) / strips) * 1.18 - .34 + (1 - row) * .34) * sine : 0);
      x += Math.cos(rotation) / strips;
      depth += Math.sin(rotation) / strips;
      return point;
    });
  });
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

function drawLeaf(ctx, bitmap, progress, bend, width, height) {
  const angle = Math.PI * progress;
  const [top, bottom] = vertices(angle, bend, width, height);
  if (top.every(point => Math.abs(point[0]) < .1) && bottom.every(point => Math.abs(point[0]) < .1)) return;
  const slice = bitmap.width / strips;
  const shade = Math.sin(angle) * (bend ? 43 : 27) / 255;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(...top[0]);
  for (const point of top.slice(1)) ctx.lineTo(...point);
  for (let i = strips; i >= 0; i--) ctx.lineTo(...bottom[i]);
  ctx.closePath();
  ctx.clip();
  for (let i = 0; i < strips; i++) {
    const a = top[i], b = top[i + 1], c = bottom[i], d = bottom[i + 1];
    drawTriangle(ctx, bitmap, slice, i, [a, b, c], a, b, c);
    const corner = [b[0] + c[0] - d[0], b[1] + c[1] - d[1]];
    drawTriangle(ctx, bitmap, slice, i, [b, d, c], corner, b, c);
  }
  if (shade) {
    const edge = (top[strips][0] + bottom[strips][0]) / 2;
    if (Math.abs(edge) > 1) {
      const shadow = ctx.createLinearGradient(0, 0, edge, 0);
      shadow.addColorStop(0, `rgb(0 0 0 / ${shade})`);
      shadow.addColorStop(1, 'transparent');
      ctx.fillStyle = shadow;
    } else ctx.fillStyle = `rgb(0 0 0 / ${shade / 2})`;
    ctx.fillRect(-1.5 * width, -height, 3 * width, 3 * height);
  }
  ctx.restore();
}

export function turnBook(passage, surface, opening, target, onFinish) {
  const { rect, print } = passage;
  const width = document.documentElement.clientWidth;
  const height = innerHeight;
  const dark = getComputedStyle(document.documentElement).colorScheme === 'dark';
  const overlay = document.createElement('div');
  overlay.className = 'book-turn';
  overlay.setAttribute('aria-hidden', 'true');
  const dim = document.createElement('div');
  dim.className = 'book-turn-dim';
  const density = Math.min(2, devicePixelRatio || 1);
  const canvas = texture(Math.round(width * density), Math.round(height * density));
  overlay.append(surface.copy, dim, canvas);
  document.body.append(overlay);
  const copyScroll = surface.copy.querySelector('.book-leaf-scroll');
  if (copyScroll) copyScroll.scrollTop = surface.scrollPosition || 0;
  const ctx = canvas.getContext('2d');
  ctx.scale(canvas.width / width, canvas.height / height);
  const paperHeight = Math.round(240 * rect.height / rect.width);
  const ink = color(dark ? -2033861719 : 1431783737);
  const lining = stock(paperHeight, print.cloth, color(-2130706433), .47);
  const printed = stock(paperHeight, color(dark ? -14079958 : -330263), ink, .47);
  const paper = stock(paperHeight, color(dark ? -13094097 : -1515572), ink);
  const title = stock(paperHeight, color(dark ? -14079958 : -330263), ink, .4,
    { text: print.title, ink: dark ? color(-1779004) : print.cloth });
  const duration = opening ? 1060 : 780;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  // Use the browser's cubic-bezier sampler for the Android animator's progress.
  const clock = canvas.animate([], {
    duration, easing: 'cubic-bezier(.22, .72, .21, 1)'
  });
  let frame;
  let finished = false;
  function draw(progress) {
    surface.copy.style.opacity = opening ? 1 - ease(progress, .67, .95) : ease(progress, .67, .95);
    if (surface.jacket) surface.jacket.style.opacity = 1 - ease(progress, 0, .14);
    dim.style.opacity = .32 * ease(progress, 0, .83) * (1 - ease(progress, .67, .95));
    if (target) target.style.opacity = 1 - ease(progress, 0, .08);
    const opacity = (target ? ease(progress, 0, .08) : 1) * (1 - ease(progress, .82, 1));
    canvas.style.visibility = opacity ? 'visible' : 'hidden';
    ctx.clearRect(0, 0, width, height);
    if (!opacity) return;
    const approach = ease(progress, 0, .51);
    const expand = ease(progress, .59, 1);
    const spread = Math.min(width * .43, height * .4);
    const spreadHeight = rect.height * spread / rect.width;
    const w = mix(mix(rect.width, spread, approach), width, expand);
    const h = mix(mix(rect.height, spreadHeight, approach), height, expand);
    const x = mix(mix(rect.left, width / 2, approach), 0, expand);
    const y = mix(mix(rect.top, (height - spreadHeight) * .44, approach), 0, expand);
    canvas.style.opacity = opacity;
    ctx.save();
    ctx.translate(x, y);
    const contact = ease(progress, 0, .25) * (1 - expand);
    ctx.shadowBlur = contact * 10 + 2;
    ctx.shadowOffsetX = contact;
    ctx.shadowOffsetY = contact * 6 + 2;
    ctx.shadowColor = color(dark ? -1124073472 : 2031030296);
    ctx.fillStyle = color(dark ? -13488336 : -1186086);
    ctx.fillRect(0, 0, w, h);
    ctx.shadowColor = 'transparent';
    ctx.fillStyle = color(dark ? -11713216 : -924470);
    ctx.fillRect(1, 3, w + 1, h + 1);
    ctx.drawImage(title, 0, 0, w, h);
    const covers = ease(progress, .065, .675);
    const leaves = [
      [covers < .5 ? print.canvas : lining, covers, false],
      [printed, ease(progress, .34, .835), true],
      [paper, ease(progress, .45, .93), true]
    ];
    for (const left of [true, false]) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(left ? -1.5 * w : 0, -h, w * 1.5, h * 3);
      ctx.clip();
      for (const index of left ? [0, 1, 2] : [2, 1, 0]) drawLeaf(ctx, ...leaves[index], w, h);
      ctx.restore();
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
    overlay.remove();
    if (target) target.style.removeProperty('opacity');
    canvas.width = canvas.height = 0;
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
