import { coverGlyph, drawStamp } from './album-mark.js';

function stock(context, kind, width, height, night, cloth) {
  const fill = (color, shape) => {
    context.fillStyle = color;
    const path = new Path2D();
    shape(path);
    context.fill(path);
  };
  const rounded = (color, x, y, w, h, radius) =>
    fill(color, path => path.roundRect(x, y, w, h, radius));
  const circle = (color, x, y, radius) =>
    fill(color, path => path.arc(x, y, radius, 0, Math.PI * 2));
  const line = (color, thickness, points) => {
    context.strokeStyle = color;
    context.lineWidth = thickness;
    context.beginPath();
    context.moveTo(points[0], points[1]);
    for (let i = 2; i < points.length; i += 2) context.lineTo(points[i], points[i + 1]);
    context.stroke();
  };
  if (kind === 'envelope') {
    const seam = night ? '#704750' : '#e9b6a8';
    rounded(night ? '#31262b' : '#fffaf3', 0, 0, width, height, 16);
    fill(night ? '#49343b' : '#f8e1d9', path => {
      path.moveTo(width * .67, 0);
      path.lineTo(width, 0);
      path.lineTo(width, height * .51);
      path.lineTo(width * .79, height * .69);
      path.closePath();
    });
    line(seam, .7, [width * .67, 0, width * .805, height * .67, width, height * .51]);
    line(seam, .65, [width * .67, height, width * .795, height * .58, width * .98, height]);
    const x = width * .84;
    const y = height * .61;
    circle('#842b4e', x, y + 2, 17);
    circle('#cf5471', x, y, 17);
    circle('#f29eaa', x, y, 13);
    circle('#bd4565', x, y, 11.9);
    fill('#ffedcf', path => {
      path.moveTo(x, y + 6);
      path.bezierCurveTo(x - 15, y - 3, x - 5, y - 12, x, y - 5);
      path.bezierCurveTo(x + 7, y - 13, x + 15, y - 3, x, y + 6);
    });
  } else if (kind === 'week') {
    const gradient = context.createLinearGradient(0, 0, width, height);
    gradient.addColorStop(0, night ? '#192a3a' : '#e4f1fc');
    gradient.addColorStop(1, night ? '#1c1e23' : '#fff');
    rounded(gradient, 0, 3, width, height - 3, 18);
    context.strokeStyle = night ? '#39454e' : '#d2dbdf';
    context.lineWidth = .9;
    context.beginPath();
    context.roundRect(.5, 3.5, width - 1, height - 4, 18);
    context.stroke();
    context.strokeStyle = '#7195b2';
    context.lineWidth = 2;
    for (const x of [23, width - 23]) {
      context.beginPath();
      context.roundRect(x - 2.7, 1, 5.4, 10, 2.6);
      context.stroke();
    }
  } else if (kind === 'route') {
    context.strokeStyle = '#26689548';
    context.lineWidth = 1;
    context.setLineDash([1, 3]);
    const day = width / 7;
    for (let i = 0; i < 6; i++) {
      context.beginPath();
      context.moveTo((i + .5) * day + 7, 7);
      context.quadraticCurveTo((i + 1) * day, i % 2 === 0 ? 14 : 1, (i + 1.5) * day - 7, 7);
      context.stroke();
    }
    context.setLineDash([]);
  } else if (kind === 'pocket') {
    const gradient = context.createLinearGradient(0, 0, width, height);
    gradient.addColorStop(0, '#286774');
    gradient.addColorStop(1, '#10343d');
    context.fillStyle = gradient;
    context.fillRect(0, 0, width, height);
    context.fillStyle = '#d4af70';
    context.fillRect(0, 2, width, 2);
    context.strokeStyle = '#c1a66ab5';
    context.lineWidth = .8;
    context.setLineDash([1, 3]);
    context.beginPath();
    context.roundRect(6, 8, width - 12, height - 13, 6);
    context.stroke();
    context.setLineDash([]);
    rounded('#e6bf77', width / 2 - 11, 0, 22, 10, 2);
    rounded('#896b3f', width / 2 - 4, 4, 8, 2, 1);
  } else if (kind === 'cover') {
    rounded(cloth, 0, 0, width, height, 6);
    context.fillStyle = '#00000030';
    context.fillRect(width * .05, 0, width * .05, height);
    context.strokeStyle = '#ffe4a024';
    context.lineWidth = .55;
    for (let i = 0; i < 5; i++) {
      const radius = (i * .085 + .39) * width;
      for (const [x, y] of [[width * 1.12, height * -.08], [width * -.12, height * 1.1]]) {
        context.beginPath();
        context.arc(x, y, radius, 0, Math.PI * 2);
        context.stroke();
      }
    }
  } else if (kind === 'jacket-spine') {
    const gradient = context.createLinearGradient(0, 0, width, 0);
    for (const [offset, color] of [[0, '#00000067'], [.5, '#ffffff28'], [1, '#ffffff00']]) {
      gradient.addColorStop(offset, color);
    }
    context.fillStyle = gradient;
    context.fillRect(0, 0, width, height);
  } else if (kind === 'jacket-ribbon') {
    fill('#ff8b2e', path => {
      path.moveTo(0, 0);
      path.lineTo(width, 0);
      path.lineTo(width, height * .88);
      path.quadraticCurveTo(width, height, width * .86, height * .93);
      path.lineTo(width * .5, height * .7);
      path.lineTo(width * .14, height * .93);
      path.quadraticCurveTo(0, height, 0, height * .88);
      path.closePath();
    });
  } else if (kind === 'edges') {
    rounded(cloth, 0, height - 6, width, 6, 3);
    rounded('#e7dfcb', 1, height - 6, width - 2, 4.2, 1.8);
    line('#afaa9d', .65, [3, height - 3.5, width - 2, height - 3.5]);
    line('#faf5e8', .65, [3, height - 5, width - 2, height - 5]);
    const gradient = context.createLinearGradient(0, 0, 10, 0);
    for (const [offset, color] of [[0, '#00000090'], [.28, '#00000018'], [.46, '#ffffff5b'], [.62, '#00000035'], [1, '#00000000']]) {
      gradient.addColorStop(offset, color);
    }
    context.fillStyle = gradient;
    context.fillRect(0, 0, 10, height - 4);
  }
}

export function setupJournalStock(root, { pixelBounds = false } = {}) {
  const canvases = [...root.querySelectorAll('[data-journal-stock]')];
  const marks = [...root.querySelectorAll('.journal-album-mark')];
  const gradients = [...root.querySelectorAll('.journal-shop, .journal-week-check-in')];
  const theme = matchMedia('(prefers-color-scheme: dark)');
  const listeners = new AbortController();
  let active = true;
  let frame;
  function schedule() {
    if (active && frame === undefined) frame = requestAnimationFrame(draw);
  }
  function draw() {
    frame = undefined;
    if (!active) return;
    const setting = document.documentElement.dataset.theme;
    const night = setting === 'dark' || setting !== 'light' && theme.matches;
    const density = pixelBounds ? Math.fround(devicePixelRatio || 1) : Math.max(1, devicePixelRatio || 1);
    for (const control of gradients) {
      if (!control.isConnected) continue;
      const width = control.clientWidth;
      const height = control.clientHeight;
      if (!width || !height) continue;
      const up = control.classList.contains('journal-shop');
      control.style.setProperty('--journal-gradient-angle', `${Math.atan2(width, up ? height : -height)}rad`);
    }
    for (const canvas of canvases) {
      const parent = canvas.parentElement;
      if (!parent?.isConnected) continue;
      const jacket = canvas.closest('.book-art');
      if (jacket && !matchMedia('(orientation: portrait)').matches) {
        canvas.width = canvas.height = 0;
        continue;
      }
      const bounds = jacket ? canvas.getBoundingClientRect() : pixelBounds ? getComputedStyle(parent) : parent;
      const width = jacket ? bounds.width : pixelBounds ? parseFloat(bounds.width) : parent.clientWidth;
      const height = jacket ? bounds.height : pixelBounds ? parseFloat(bounds.height) : parent.clientHeight;
      if (!width || !height) continue;
      canvas.width = Math.round(width * density);
      canvas.height = Math.round(height * density);
      const context = canvas.getContext('2d');
      const scale = Math.fround(density);
      // Pixel-sized layers retain Android's bounds/density coordinates at fractional DPR.
      context.scale(pixelBounds ? scale : canvas.width / width, pixelBounds ? scale : canvas.height / height);
      const style = getComputedStyle(parent);
      stock(context, canvas.dataset.journalStock,
        pixelBounds ? Math.fround(canvas.width / scale) : width,
        pixelBounds ? Math.fround(canvas.height / scale) : height, night,
        (style.getPropertyValue('--album') || style.getPropertyValue('--jacket-cloth')).trim());
    }
    for (const canvas of marks) {
      if (!canvas.isConnected) continue;
      const size = Math.round(36 * density);
      if (canvas.width === size && canvas.height === size) continue;
      drawStamp(canvas, coverGlyph(canvas.closest('[data-cover-book]').dataset.coverBook), {
        size, ink: [247, 214, 155]
      });
    }
  }
  const sizeObserver = new ResizeObserver(schedule);
  for (const control of new Set([...canvases.map(canvas => canvas.parentElement), ...gradients])) sizeObserver.observe(control);
  const themeObserver = new MutationObserver(schedule);
  themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  theme.addEventListener('change', schedule, { signal: listeners.signal });
  window.addEventListener('resize', schedule, { signal: listeners.signal });
  draw();
  return () => {
    active = false;
    if (frame !== undefined) cancelAnimationFrame(frame);
    sizeObserver.disconnect();
    themeObserver.disconnect();
    listeners.abort();
    for (const canvas of [...canvases, ...marks]) {
      canvas.width = canvas.height = 0;
      canvas.remove();
    }
  };
}
