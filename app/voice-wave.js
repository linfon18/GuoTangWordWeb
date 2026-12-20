const float = Math.fround;
const heights = [.23, .42, .71, .4, .94, .64, .85, .5, .31, .57, .27].map(float);

function paintWave(context, width, height, active) {
  const step = float(float(width) / heights.length);
  const center = float(float(height) / 2);
  context.clearRect(0, 0, width, height);
  context.lineWidth = float(float(.46) * step);
  context.lineCap = 'round';
  for (let index = 0; index < heights.length; index++) {
    const factor = active ? float(Math.sin(Math.trunc(performance.now()) * .018 + index) * .22 + .78) : 1;
    const x = float(step * float(index + .5));
    const extent = float(float(float(float(.87) * center) * heights[index]) * factor);
    context.beginPath();
    context.moveTo(x, float(center - extent));
    context.lineTo(x, float(center + extent));
    context.stroke();
  }
}

export function setupVoiceWave(canvas) {
  const frame = canvas?.parentElement;
  const context = canvas?.getContext('2d');
  if (!frame || !context) return;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const dark = matchMedia('(prefers-color-scheme: dark)');
  let active = false;
  let stopped = false;
  let timer;

  function draw() {
    clearTimeout(timer);
    if (stopped) return;
    if (!canvas.isConnected) return stop();
    const bounds = frame.getBoundingClientRect();
    const density = devicePixelRatio || 1;
    const width = Math.max(1, Math.round(bounds.width * density));
    const height = Math.max(1, Math.round(bounds.height * density));
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
    // Paint at the viewport origin; position the bitmap after Chromium's layout snap.
    Object.assign(canvas.style, {
      width: `${width}px`, height: `${height}px`,
      transform: `matrix(${1 / density},0,0,${1 / density},${Math.round(bounds.left * density) / density},${Math.round(bounds.top * density) / density})`
    });
    const moving = active && !document.hidden && !reduced.matches &&
      document.documentElement.dataset.motion !== 'reduce' && Boolean(bounds.width && bounds.height);
    context.strokeStyle = getComputedStyle(frame).color;
    paintWave(context, width, height, moving);
    if (moving) timer = setTimeout(draw, 85);
  }

  function setActive(value) {
    if (stopped) return;
    active = Boolean(value);
    draw();
  }

  function stop() {
    if (stopped) return;
    stopped = true;
    clearTimeout(timer);
    observer.disconnect();
    resize.disconnect();
    reduced.removeEventListener('change', draw);
    dark.removeEventListener('change', draw);
    window.removeEventListener('resize', draw);
    window.removeEventListener('scroll', draw);
    document.removeEventListener('visibilitychange', draw);
    canvas.width = canvas.height = 0;
  }

  const observer = new MutationObserver(draw);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-motion', 'data-theme'] });
  const resize = new ResizeObserver(draw);
  resize.observe(frame);
  reduced.addEventListener('change', draw);
  dark.addEventListener('change', draw);
  window.addEventListener('resize', draw);
  window.addEventListener('scroll', draw, { passive: true });
  document.addEventListener('visibilitychange', draw);
  draw();
  return { setActive, stop };
}
