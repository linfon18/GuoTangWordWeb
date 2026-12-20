// Keep the original Java float arithmetic for the particle trajectories.
const f = Math.fround;
const add = (a, b) => f(f(a) + f(b));
const sub = (a, b) => f(f(a) - f(b));
const mul = (a, b) => f(f(a) * f(b));
const div = (a, b) => f(f(a) / f(b));
const pow = (a, b) => f(Math.pow(a, b));
const colors = [-20434, -1, -36009, -11020563];
const ticketSky = [
  [.19, .21, .02, .34, .22, 0, 0], [.83, .28, .25, .36, .24, 3, 1],
  [.57, .13, .67, .36, .18, 2, 0], [.21, .76, .92, .26, .15, 3, 0]
].map(row => row.map(f));
const stampSky = [
  [.19, .31, .02, .21, .22, 3, 1], [.82, .2, .09, .27, .24, 0, 0],
  [.7, .77, .47, .29, .18, 2, 0], [.33, .15, .82, .28, .19, 0, 1]
].map(row => row.map(f));
const color = value => `#${(value >>> 0).toString(16).padStart(8, '0').slice(2)}`;

export function drawChapterCelebration(ctx, width, height, density, millis, stamp) {
  const time = div(millis, 1000);
  if (time >= f(2.65)) return;
  ctx.lineCap = 'round';
  const glow = (x, y, radius, index, alpha) => {
    if (radius < 1 || alpha < 1) return;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(radius, radius);
    const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    gradient.addColorStop(0, '#ffffff');
    gradient.addColorStop(f(.26), `${color(colors[index])}a0`);
    gradient.addColorStop(1, `${color(colors[index])}00`);
    ctx.fillStyle = gradient;
    ctx.globalAlpha = alpha / 255;
    ctx.beginPath();
    ctx.arc(0, 0, 1, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };
  const line = (x1, y1, x2, y2, size, alpha, ink) => {
    ctx.strokeStyle = color(ink);
    ctx.lineWidth = size;
    ctx.globalAlpha = alpha / 255;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  };
  glow(mul(width, .5), mul(height, .38), Math.min(mul(.85, width), mul(density, 310)),
    0, Math.trunc(Math.sin(Math.min(1, div(time, 2.6)) * Math.PI) * 55));
  for (const [cx, cy, delay, launch, reach, ink, star] of stamp ? stampSky : ticketSky) {
    const elapsed = sub(time, delay);
    if (elapsed < 0 || elapsed > add(launch, 1.2)) continue;
    const x = mul(cx, width), y = mul(cy, height);
    const radius = mul(Math.min(width, height), reach);
    if (elapsed < launch) {
      const t = div(elapsed, launch);
      const head = sub(1, pow(sub(1, t), 1.35));
      const tail = sub(1, pow(sub(1, Math.max(0, sub(t, .09))), 1.35));
      const startX = mul(cx < .5 ? .11 : .88, width);
      const dx = sub(x, startX), dy = sub(y, height);
      const headX = add(mul(dx, head), startX), headY = add(height, mul(head, dy));
      line(add(startX, mul(dx, tail)), add(height, mul(dy, tail)),
        headX, headY, mul(density, 2), 255, colors[ink]);
      glow(headX, headY, mul(density, 5), ink, 195);
      continue;
    }
    const t = div(sub(elapsed, launch), 1.2);
    const tailTime = Math.max(0, sub(t, .115));
    if (t < f(.35)) {
      glow(x, y, mul(radius, add(mul(1.3, t), .14)), ink,
        Math.trunc(mul(sub(1, div(t, .35)), 190)));
    }
    const count = star ? 40 : 32;
    const fade = sub(1, t);
    const head = sub(1, pow(fade, 2.9));
    const tail = sub(1, pow(sub(1, tailTime), 2.9));
    for (let i = 0; i < count; i++) {
      const angle = i * 2 * Math.PI / count - Math.PI / 2;
      const tooth = i % 8;
      const length = mul(star ? sub(1, mul(Math.min(tooth, 8 - tooth), .1))
        : i % 3 === 0 ? f(.65) : add(.81, mul(i % 5, .045)), radius);
      const dx = mul(f(Math.cos(angle)), length), dy = mul(length, f(Math.sin(angle)));
      const headX = add(x, mul(dx, head));
      const gravity = mul(.31, radius);
      const headY = add(add(y, mul(dy, head)), mul(mul(gravity, t), t));
      const tailX = add(x, mul(dx, tail));
      const tailY = add(add(mul(mul(gravity, tailTime), tailTime), y), mul(dy, tail));
      const alpha = Math.trunc(mul(Math.min(1, mul(2.5, fade)), 255));
      const sparkColor = colors[i % 5 === 0 ? (ink + 1) % colors.length : ink];
      line(tailX, tailY, headX, headY, mul(density, 4.8), Math.trunc(alpha / 4), sparkColor);
      line(tailX, tailY, headX, headY, mul(density, 1.8), alpha, sparkColor);
      if (i % 4 === 0) {
        ctx.fillStyle = color(sparkColor);
        ctx.beginPath();
        ctx.arc(headX, headY, mul(density, 1.6), 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  const travel = Math.min(height, mul(density, 820));
  for (let i = 0; i < 36; i++) {
    const seed = div(i * 37 % 53, 53);
    const direction = i % 2 === 0 ? -1 : 1;
    const t = div(sub(time, mul(i % 5, .048)), add(mul(.55, seed), 1.15));
    if (t <= 0 || t >= 1) continue;
    const remaining = sub(1, t), ease = sub(1, mul(remaining, remaining));
    const spread = stamp ? add(mul(add(mul(.18, seed), .26), ease), .12)
      : sub(.51, mul(add(mul(.32, seed), .12), ease));
    const x = mul(width, add(mul(spread, direction), .5));
    const upper = i % 4 < 2;
    const y = stamp
      ? add(add(mul(height, upper ? .36 : .64),
        mul(mul(mul(upper ? -1 : 1, travel), add(mul(.13, seed), .1)), ease)), mul(mul(mul(.065, travel), t), t))
      : sub(mul(height, .62), mul(add(mul(add(mul(.15, seed), .35),
        f(Math.sin(t * Math.PI))), mul(.08, t)), travel));
    ctx.save();
    ctx.translate(x, y);
    const scale = mul(density, 1.22);
    ctx.scale(scale, scale);
    const angle = mul(direction, add(mul(6, t), seed));
    const degrees = f(angle * 180 / Math.PI);
    ctx.rotate(degrees * Math.PI / 180);
    ctx.fillStyle = ctx.strokeStyle = color(colors[i % colors.length]);
    ctx.globalAlpha = Math.round(mul(mul(Math.min(1, mul(12, t)), 255), Math.min(1, mul(remaining, 4)))) / 255;
    ctx.beginPath();
    if (i % 3 === 0) {
      const size = mul(add(mul(seed, 4), 4), add(mul(f(Math.sin(mul(t, 9))), .25), .75));
      for (let point = 0; point < 8; point++) {
        const theta = point * Math.PI / 4;
        const radius = point % 2 === 0 ? size : mul(.27, size);
        const x = mul(f(Math.cos(theta)), radius), y = mul(radius, f(Math.sin(theta)));
        if (!point) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.fill();
    } else if (i % 3 === 1) {
      ctx.moveTo(-3, -7);
      ctx.bezierCurveTo(mul(f(Math.sin(add(mul(t, 8), seed))), 8), -3, -7, 3, 2, 7);
      ctx.lineWidth = f(2.4);
      ctx.stroke();
    } else {
      const halfWidth = div(add(mul(Math.abs(f(Math.cos(add(mul(t, 9), seed)))), 3), 2), 2);
      ctx.roundRect(-halfWidth, -3.5, mul(halfWidth, 2), 7, 1);
      ctx.fill();
    }
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}

export function celebrateChapter(parent, stamp = false) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  if (reduced.matches || document.hidden || !parent.isConnected) return;
  const canvas = document.createElement('canvas');
  canvas.className = 'study-confetti';
  canvas.setAttribute('aria-hidden', 'true');
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  parent.append(canvas);
  const listeners = new AbortController();
  const started = Math.floor(performance.now());
  let frame, stopped = false;
  function stop() {
    if (stopped) return;
    stopped = true;
    cancelAnimationFrame(frame);
    listeners.abort();
    canvas.remove();
    canvas.width = canvas.height = 0;
  }
  function draw() {
    const elapsed = Math.floor(performance.now()) - started;
    if (elapsed >= 2650 || !canvas.isConnected) return stop();
    const density = devicePixelRatio || 1;
    const width = Math.max(1, Math.round(canvas.clientWidth * density));
    const height = Math.max(1, Math.round(canvas.clientHeight * density));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    ctx.clearRect(0, 0, width, height);
    drawChapterCelebration(ctx, width, height, density, elapsed, stamp);
    frame = requestAnimationFrame(draw);
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); }, { signal: listeners.signal });
  window.addEventListener('pagehide', stop, { signal: listeners.signal });
  reduced.addEventListener('change', () => { if (reduced.matches) stop(); }, { signal: listeners.signal });
  draw();
  return stop;
}
