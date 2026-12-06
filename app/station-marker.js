const digits = [
  'M5 .7 A3.8 3.8 0 0 1 8.8 4.5 V9.5 A3.8 3.8 0 0 1 1.2 9.5 V4.5 A3.8 3.8 0 0 1 5 .7 Z',
  'M2.2 3.6 L5.6 .9 V13.1',
  'M1.3 3.6 C2.5 -1 9 -.2 8.7 4.2 C8.5 7 4.1 9.3 1.1 13 H9.1',
  'M1.5 2.1 C7.8 -2.2 12.2 5.1 5 6.7 C12.5 7.3 8.8 16.6 1.2 12',
  'M7.4 13.2 V.8 L.7 9.2 H9.7',
  'M8.5 1 H2 L1.6 6.4 C11 2.6 12.4 16.8 1 12.1',
  'M7.8 .8 C3.2 1.6 .6 6.2 1.1 10 C2 15.9 10.3 13.4 8.8 8.6 C8 5.5 3.4 5.2 1.4 8.5',
  'M.8 1 H9 Q5 7.5 3.7 13.2',
  'M5 .7 A3.2 3.05 0 1 1 5 6.8 A3.2 3.05 0 1 1 5 .7 Z M5 6.8 A4 3.3 0 1 1 5 13.4 A4 3.3 0 1 1 5 6.8 Z',
  'M2.2 13.2 C6.8 12.4 9.4 7.8 8.9 4 C8 -1.9 -.3 .6 1.2 5.4 C2 8.5 6.6 8.8 8.6 5.5'
].map(path => new Path2D(path));

function color(argb) {
  const hex = (argb >>> 0).toString(16).padStart(8, '0');
  return `#${hex.slice(2)}${hex.slice(0, 2)}`;
}

const palettes = {
  mastered: [-4727, -23552, -10014720],
  stamped: [-20342, -690857, -14606820],
  active: [-18324, -31196, -14606820],
  normal: [-14054995, -16753003, -1]
};

function roundRect(x, y, width, height, radius) {
  const path = new Path2D();
  if (path.roundRect) path.roundRect(x, y, width, height, radius);
  else {
    const right = x + width, bottom = y + height;
    const r = Math.min(radius, width / 2, height / 2);
    path.moveTo(x + r, y);
    path.arcTo(right, y, right, bottom, r);
    path.arcTo(right, bottom, x, bottom, r);
    path.arcTo(x, bottom, x, y, r);
    path.arcTo(x, y, right, y, r);
    path.closePath();
  }
  return path;
}

export function drawStationMarker(canvas) {
  const { number, marker } = canvas.dataset;
  const { width, height } = canvas;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const density = Math.min(3, window.devicePixelRatio || 1);
  canvas.width = Math.round(width * density);
  canvas.height = Math.round(height * density);
  ctx.scale(canvas.width / width, canvas.height / height);
  const mastered = marker === 'mastered';
  const faceWidth = width * .93;
  const faceHeight = height * (mastered ? .775 : .895);
  const x = width / 2;
  const y = height * .025 + faceHeight / 2;
  const outline = height * .041;
  const [start, end, numeral] = palettes[marker];
  const fill = ctx.createLinearGradient(0, 0, width, height);
  fill.addColorStop(0, color(start));
  fill.addColorStop(1, color(end));
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#fff';

  if (mastered) {
    const ribbons = new Path2D();
    for (const offset of [.28, .55]) {
      ribbons.moveTo(width * offset, height * .59);
      ribbons.lineTo(width * (offset + .16), height * .6);
      ribbons.lineTo(width * (offset + .18), height * .95);
      ribbons.lineTo(width * (offset + .09), height * .87);
      ribbons.lineTo(width * offset, height * .94);
      ribbons.closePath();
    }
    ctx.fillStyle = color(-16221292);
    ctx.fill(ribbons);
    ctx.lineWidth = outline * .7;
    ctx.stroke(ribbons);

    const points = Array.from({ length: 10 }, (_, index) => {
      const angle = index * Math.PI / 5 - Math.PI / 2;
      const distance = index % 2 ? .34 : .53;
      return [x + Math.cos(angle) * faceWidth * distance, y + Math.sin(angle) * faceHeight * distance];
    });
    const star = new Path2D();
    const last = points.at(-1);
    star.moveTo((last[0] + points[0][0]) / 2, (last[1] + points[0][1]) / 2);
    points.forEach(([px, py], index) => {
      const [nextX, nextY] = points[(index + 1) % points.length];
      star.quadraticCurveTo(px, py, (px + nextX) / 2, (py + nextY) / 2);
    });
    star.closePath();
    ctx.fillStyle = fill;
    ctx.fill(star);
    ctx.lineWidth = outline;
    ctx.stroke(star);
  } else {
    const face = roundRect(width * .035, height * .025, faceWidth, faceHeight, faceHeight * .4);
    ctx.save();
    ctx.translate(0, height * .045);
    ctx.fillStyle = color(1713789809);
    ctx.fill(face);
    ctx.restore();
    ctx.fillStyle = fill;
    ctx.fill(face);
    ctx.lineWidth = outline;
    ctx.stroke(face);
    ctx.beginPath();
    ctx.moveTo(width * .16, height * .19);
    ctx.lineTo(width * .30, height * .14);
    ctx.lineWidth = outline * 1.15;
    ctx.strokeStyle = color(-1107296257);
    ctx.stroke();
  }

  const scale = Math.min(faceHeight * (mastered ? .42 : .48) / 16.5, faceWidth * .72 / (number.length * 13 - 2));
  ctx.save();
  ctx.translate(x - (number.length * 13 - 3) * scale / 2, y - 7 * scale);
  ctx.scale(scale, scale);
  ctx.strokeStyle = color(numeral);
  ctx.lineWidth = 3.3;
  for (const digit of number) {
    ctx.stroke(digits[Number(digit)]);
    ctx.translate(13, 0);
  }
  ctx.restore();
  if (marker === 'stamped') {
    ctx.fillStyle = '#fff';
    ctx.fill(roundRect(width * .4, height * .76, width * .2, height * .04, outline));
  }
}

export function drawStationMarkers(root) {
  const markers = root.querySelectorAll('canvas[data-marker]');
  if (!('IntersectionObserver' in window)) {
    markers.forEach(drawStationMarker);
    return;
  }
  const observer = new IntersectionObserver(entries => {
    for (const { target, isIntersecting } of entries) {
      if (!isIntersecting) continue;
      observer.unobserve(target);
      drawStationMarker(target);
    }
  }, { rootMargin: '120px' });
  markers.forEach(marker => observer.observe(marker));
  return () => observer.disconnect();
}
