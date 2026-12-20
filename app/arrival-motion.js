// Match Android's float interpolation and property blending.
const float = Math.fround;
const progress = (time, duration) => float(Math.max(0, Math.min(1, time / duration)));
const blend = (from, to, amount) => float(float(from) + float(float(float(to) - float(from)) * amount));

function cosine(amount) {
  return float(float(Math.cos(float(amount + 1) * Math.PI) / 2) + .5);
}

function overshoot(amount, tension) {
  const t = float(amount - 1);
  const s = float(tension);
  return float(float(float(t * t) * float(float(float(s + 1) * t) + s)) + 1);
}

export function ticketEntranceFrame(time, height) {
  const amount = overshoot(progress(time, 700), 1.1);
  return {
    opacity: amount,
    y: blend(float(height * float(.78)), 0, amount),
    rotation: blend(-6, 0, amount),
    shade: cosine(progress(time, 230)),
    glint: cosine(progress(time - 380, 690))
  };
}

export function stampPrintFrame(time, fromScale) {
  const amount = overshoot(progress(time, 440), 1.1);
  const page = time < 70
    ? blend(fromScale, .973, float(progress(time, 70) ** 2))
    : blend(.973, 1, overshoot(progress(time - 70, 380), 1.4));
  const remaining = float(1 - progress(time, 340));
  return {
    opacity: amount, scale: blend(1.6, 1, amount), rotation: blend(-16, -5, amount),
    page, rays: blend(1, 0, float(1 - float(remaining * remaining)))
  };
}

export function drawArrivalRays(ctx, width, height, density, alpha) {
  const radius = Math.min(float(width * float(.45)), float(height * float(.52)));
  const start = float(radius * float(1 - float(float(.22) * alpha)));
  const end = float(radius * float(float(float(.1) * alpha) + 1));
  ctx.save();
  ctx.translate(float(width / 2), float(height / 2));
  ctx.strokeStyle = '#c57635';
  ctx.lineWidth = Math.round(2 * density);
  ctx.lineCap = 'round';
  for (let index = 0; index < 8; index++) {
    ctx.beginPath();
    ctx.moveTo(start, 0);
    ctx.lineTo(end, 0);
    ctx.stroke();
    ctx.rotate(Math.PI / 4);
  }
  ctx.restore();
}

function play(root, duration, paint, release = () => {}) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const listeners = new AbortController();
  let frame;
  let started;
  let stopped = false;
  const stop = () => {
    if (stopped) return;
    stopped = true;
    cancelAnimationFrame(frame);
    listeners.abort();
    release();
  };
  const finish = () => { if (!stopped) { paint(duration); stop(); } };
  const hidden = () => { if (document.hidden) finish(); };
  document.addEventListener('visibilitychange', hidden, { signal: listeners.signal });
  window.addEventListener('pagehide', finish, { signal: listeners.signal });
  reduced.addEventListener('change', () => { if (reduced.matches) finish(); }, { signal: listeners.signal });
  function update(now) {
    if (!root.isConnected) return stop();
    const time = Math.trunc(now);
    started ??= time;
    const elapsed = Math.min(duration, time - started);
    paint(elapsed);
    if (elapsed < duration) frame = requestAnimationFrame(update);
    else stop();
  }
  paint(0);
  if (document.hidden || reduced.matches) finish();
  else frame = requestAnimationFrame(update);
  return stop;
}

export function playArrivalShade(overlay, duration) {
  return play(overlay, duration, time => {
    overlay.style.setProperty('--arrival-shade', cosine(progress(time, duration)));
  });
}

export function playTicketEntrance(overlay) {
  const face = overlay.querySelector('.arrival-ticket');
  const glint = face.querySelector('.arrival-glint');
  let rising = true;
  let dimensions = '';
  const stop = play(overlay, 1070, time => {
    const density = devicePixelRatio || 1;
    const width = face.clientWidth;
    const glintWidth = Math.max(30, Math.trunc(width / 4));
    const height = glint.parentElement.clientHeight;
    const pixelWidth = Math.round(glintWidth * density);
    const pixelHeight = Math.round(height * density);
    const key = `${pixelWidth}/${pixelHeight}`;
    if (dimensions !== key) {
      dimensions = key;
      glint.width = pixelWidth;
      glint.height = pixelHeight;
      glint.style.width = `${glintWidth}px`;
      glint.style.height = `${height}px`;
      const ctx = glint.getContext('2d');
      const gradient = ctx.createLinearGradient(0, float(pixelHeight * float(.6)), pixelWidth, float(pixelHeight * float(.4)));
      gradient.addColorStop(0, '#ffffff00');
      gradient.addColorStop(.5, '#ffffff68');
      gradient.addColorStop(1, '#ffffff00');
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, pixelWidth, pixelHeight);
    }
    const pose = ticketEntranceFrame(time, Math.round(overlay.clientHeight * density));
    if (rising) {
      face.style.opacity = pose.opacity;
      face.style.transform = `translateY(${pose.y / density}px) rotate(${pose.rotation}deg)`;
    }
    overlay.style.setProperty('--arrival-shade', pose.shade);
    const x = blend(-pixelWidth, Math.round(width * density), pose.glint);
    glint.style.transform = `translateX(${x / density}px)`;
  }, () => {
    glint.width = glint.height = 0;
    glint.remove();
  });
  return { stop, cancelRise() { rising = false; } };
}

export function playStampPrint(overlay, fromScale) {
  const page = overlay.querySelector('.arrival-album');
  const print = page.querySelector('.arrival-print');
  const rays = print.querySelector('.arrival-rays');
  let recoiling = true;
  const stop = play(overlay, 450, time => {
    const pose = stampPrintFrame(time, fromScale);
    if (recoiling) page.style.setProperty('scale', String(pose.page), 'important');
    print.style.opacity = pose.opacity;
    print.style.transform = `rotate(${pose.rotation}deg) scale(${pose.scale})`;
    rays.style.opacity = pose.rays;
    const density = devicePixelRatio || 1;
    const width = Math.round(rays.clientWidth * density);
    const height = Math.round(rays.clientHeight * density);
    if (rays.width !== width || rays.height !== height) {
      rays.width = width;
      rays.height = height;
    }
    const ctx = rays.getContext('2d');
    ctx.clearRect(0, 0, width, height);
    if (pose.rays) drawArrivalRays(ctx, width, height, density, pose.rays);
  }, () => {
    page.style.removeProperty('scale');
    rays.width = rays.height = 0;
  });
  return {
    stop,
    cancelPage() {
      recoiling = false;
      page.style.removeProperty('scale');
    }
  };
}
