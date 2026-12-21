// Match Android's float interpolation and property blending.
const float = Math.fround;
const progress = (time, duration) => float(Math.max(0, Math.min(1, time / duration)));
const blend = (from, to, amount) => float(float(from) + float(float(float(to) - float(from)) * amount));

// Android Path.approximate(.002f) samples, including its cubic inflection check.
const choreography = [
  [0, 0], [.0274185166, .0133697502], [.0552856438, .0307861343],
  [.112285152, .0766015649], [.170837402, .135131836], [.230781257, .204062492],
  [.29195556, .281079113], [.354199231, .363867193], [.481249988, .537500024],
  [.610644519, .706445336], [.675817847, .783374071], [.741093755, .852187514],
  [.806311011, .910571337], [.871308565, .956210971], [.903674603, .973528445],
  [.935925305, .986791968], [.968040466, .99571228], [1, 1]
].map(point => point.map(float));
const book = [
  [0, 0], [.0227072146, .00462829601], [.0440795906, .0145263672],
  [.0643057227, .0293389894], [.0835742205, .0487109385], [.119992673, .0997119173],
  [.154843748, .164687499], [.18963623, .240795895], [.225878894, .325195313],
  [.265080571, .41504395], [.308750004, .507499993], [.358395994, .59972167],
  [.415527344, .688867211], [.481652826, .772094727], [.558281243, .846562505],
  [.601005554, .879623413], [.646921396, .909428716], [.696217358, .935623169],
  [.749082029, .957851529], [.805704057, .975758672], [.866271973, .988989234],
  [.930974424, .997188091], [1, 1]
].map(point => point.map(float));
const press = [
  [0, 0], [.0299072266, .13482666], [.0601953119, .258300781],
  [.0917138681, .370788574], [.125312492, .47265625], [.161840826, .56427002],
  [.202148438, .645996094], [.247084975, .718200684], [.297500014, .78125],
  [.354243159, .835510254], [.418164074, .881347656], [.490112305, .919128418],
  [.570937514, .94921875], [.661489248, .971984863], [.762617171, .987792969],
  [.875170887, .997009277], [1, 1]
].map(point => point.map(float));

export function arrivalCurve(amount, binding = false) {
  return pathCurve(amount, binding ? book : choreography);
}

function pathCurve(amount, points) {
  const t = float(amount);
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  let start = 0;
  let end = points.length - 1;
  while (end - start > 1) {
    const middle = Math.trunc((start + end) / 2);
    if (t < points[middle][0]) end = middle;
    else start = middle;
  }
  const range = float(points[end][0] - points[start][0]);
  if (!range) return points[start][1];
  const fraction = float(float(t - points[start][0]) / range);
  return blend(points[start][1], points[end][1], fraction);
}

function interval(amount, from, to) {
  const t = float(Math.max(0, Math.min(1, float(float(amount - float(from)) / float(float(to) - float(from))))));
  return float(float(t * t) * float(3 - float(t * 2)));
}

function cosine(amount) {
  return float(float(Math.cos(float(amount + 1) * Math.PI) / 2) + .5);
}

function overshoot(amount, tension) {
  const t = float(amount - 1);
  const s = float(tension);
  return float(float(float(t * t) * float(float(float(s + 1) * t) + s)) + 1);
}

export function arrivalPressFrame(time, { down, compact, density, elevation, scale = 1, z = 0 }) {
  const amount = down ? pathCurve(progress(time, 82), press) : overshoot(progress(time, 255), 1.12);
  return {
    scale: blend(scale, down ? compact ? .943 : .973 : 1, amount),
    z: blend(z, down ? -Math.min(elevation, Math.round(float(2 * float(density)))) : 0, amount)
  };
}

const scales = new WeakMap();
function writeScale(node, value, owner) {
  node.style.scale = String(value);
  scales.set(node, { value, owner, css: node.style.scale });
}

function readScale(node) {
  const previous = scales.get(node);
  return previous && node.style.scale === previous.css
    ? previous.value : parseFloat(getComputedStyle(node).scale) || 1;
}

function clearScale(node, owner) {
  if (owner && scales.get(node)?.owner !== owner) return;
  scales.delete(node);
  node.style.removeProperty('scale');
}

export function setupArrivalPress(overlay, control, target, compact) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const listeners = new AbortController();
  const options = { signal: listeners.signal };
  const owner = {};
  let stopMotion;
  let pointer;
  let key;
  let suppressPointerClick = false;
  let z = 0;
  let stopped = false;
  const reset = () => {
    stopMotion?.();
    stopMotion = undefined;
    pointer = key = undefined;
    z = 0;
    clearScale(target, owner);
    target.style.removeProperty('translate');
  };
  const stop = () => {
    if (stopped) return;
    stopped = true;
    listeners.abort();
    reset();
  };
  const animate = down => {
    stopMotion?.();
    if (stopped) return;
    if (reduced.matches || document.hidden) {
      stopMotion = undefined;
      z = 0;
      clearScale(target, owner);
      target.style.removeProperty('translate');
      return;
    }
    const density = float(devicePixelRatio || 1);
    const initial = { down, compact, density, elevation: Math.round(float((compact ? 7 : 3) * density)),
      scale: readScale(target), z };
    stopMotion = play(overlay, down ? 82 : 255, time => {
      const pose = arrivalPressFrame(time, initial);
      writeScale(target, pose.scale, owner);
      z = pose.z;
      target.style.translate = `0px 0px ${z / density}px`;
    }, () => { if (!control.isConnected) stop(); });
  };
  control.addEventListener('pointerdown', event => {
    if (event.button !== 0 || event.isPrimary === false || pointer !== undefined || key) return;
    suppressPointerClick = false;
    pointer = event.pointerId;
    animate(true);
  }, options);
  const releasePointer = event => {
    if (pointer !== event.pointerId) return;
    pointer = undefined;
    animate(false);
  };
  window.addEventListener('pointerup', releasePointer, options);
  window.addEventListener('pointercancel', event => {
    if (pointer !== event.pointerId) return;
    suppressPointerClick = true;
    releasePointer(event);
  }, options);
  window.addEventListener('pointermove', event => {
    if (pointer !== event.pointerId) return;
    const rect = control.getBoundingClientRect();
    const density = float(devicePixelRatio || 1);
    const slop = Math.round(float(8 * density)) / density;
    if (event.clientX < rect.left - slop || event.clientX > rect.right + slop ||
        event.clientY < rect.top - slop || event.clientY > rect.bottom + slop) {
      suppressPointerClick = true;
      releasePointer(event);
    }
  }, options);
  control.addEventListener('click', event => {
    if (!suppressPointerClick || event.detail === 0) return;
    suppressPointerClick = false;
    event.preventDefault();
    event.stopImmediatePropagation();
  }, { ...options, capture: true });
  control.addEventListener('keydown', event => {
    if (![' ', 'Enter'].includes(event.key)) return;
    event.preventDefault();
    if (event.repeat || key || pointer !== undefined) return;
    key = event.key;
    animate(true);
  }, options);
  control.addEventListener('keyup', event => {
    if (event.key !== key) return;
    event.preventDefault();
    key = undefined;
    animate(false);
    control.click();
  }, options);
  control.addEventListener('blur', () => {
    if (!key) return;
    key = undefined;
    animate(false);
  }, options);
  window.addEventListener('blur', reset, options);
  window.addEventListener('pagehide', reset, options);
  document.addEventListener('visibilitychange', () => { if (document.hidden) reset(); }, options);
  reduced.addEventListener('change', () => { if (reduced.matches) reset(); }, options);
  return stop;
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

export function stampEntranceFrame(time) {
  const opacity = arrivalCurve(progress(time, 225), true);
  return { opacity, scale: blend(.91, 1, opacity) };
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

export function ticketDropFrame(time, { width, height, faceWidth, density, y, rotation }) {
  const dp = value => Math.round(float(float(value) * float(density)));
  const pocketWidth = Math.min(266, Math.round(float(width * float(.78))));
  const rest = Math.min(float(height * float(.28)), dp(210));
  const target = float(float(pocketWidth * float(.78)) / width);
  const amount = arrivalCurve(progress(time, 1030));
  const a = interval(amount, 0, .33);
  const b = interval(amount, .26, .84);
  const c = interval(amount, .77, 1);
  const d = interval(amount, .07, .55);
  const sine = float(Math.sin(d * Math.PI));
  const scale = float(1 - float(float(1 - target) * d));
  const remaining = float(1 - a);
  const offset = float(float(dp(32) * remaining) + float(dp(24) * c));
  const halfHeight = float(float(dp(float(width / float(1.97))) * scale) / 2);
  const travel = float(float(float(rest + halfHeight) * b) - float(dp(9) * sine));
  return {
    pocketWidth: dp(pocketWidth),
    backY: float(rest + offset),
    lipY: float(float(dp(16) + rest) + offset),
    pocketAlpha: float(a * float(1 - c)),
    opacity: float(1 - c),
    scale,
    rotation: float(float(-5 * sine) + float(float(rotation) * remaining)),
    x: float(float(-faceWidth * float(.033)) * sine),
    y: float(travel + float(float(y) * remaining)),
    caption: float(1 - cosine(progress(time, 140)))
  };
}

export function bindingLayout({ width, height, viewportWidth, faceWidth, faceHeight, density }) {
  const d = float(density);
  const dp = value => Math.round(float(float(value) * d));
  const bookWidth = Math.max(1, Math.min(142, Math.round(float(width * float(.4))),
    Math.round(float(float(height / d) * float(.24)))));
  const bookHeight = Math.round(float(bookWidth * float(1.4137931)));
  return {
    width: dp(bookWidth), height: dp(bookHeight), viewportWidth,
    viewportHeight: height, density: d,
    hingeHeight: dp(Math.round(float(bookHeight * float(1.18)))),
    coverWidth: dp(116), coverHeight: dp(164),
    restingY: Math.min(float(height * float(.15)), dp(103)),
    insertScale: Math.min(float(dp(bookWidth - 14) / faceWidth), float(dp(bookHeight - 18) / faceHeight))
  };
}

export function bindingFrame(time, layout) {
  const { width, coverWidth, coverHeight, viewportWidth, viewportHeight, density, hingeHeight, restingY, insertScale } = layout;
  const dp = value => Math.round(float(float(value) * density));
  const amount = arrivalCurve(progress(time, 1420));
  const show = interval(amount, 0, .22);
  const insert = interval(amount, .04, .49);
  const turn = interval(amount, .49, .83);
  const leave = interval(amount, .84, 1);
  const remaining = float(1 - turn);
  const x = float(float(width * float(.45)) * remaining);
  const angle = float(remaining * -165);
  const wave = float(float(Math.sin(turn * Math.PI)) * dp(3));
  const y = float(float(restingY + wave) + float(float(viewportHeight * float(.16)) * leave));
  const drift = float(1 - float(float(.14) * leave));
  const opacity = float(1 - leave);
  const scale = float(float(1 - float(float(1 - insertScale) * insert)) * drift);
  const radians = angle * Math.PI / 180;
  const cosine = float(Math.cos(radians));
  const perspective = float(float(float(Math.abs(Math.sin(radians))) * float(-.037)) / Math.max(1, coverWidth));
  const drawScale = float(float(width * drift) / coverWidth);
  const strength = float(1 - Math.abs(cosine));
  const denominator = float(float(coverWidth * perspective) + 1);
  return {
    x, y, drift, angle, turn, opacity,
    pageX: float(x * insert), pageY: float(insert * y), pageScale: scale,
    pageRotation: float(float(Math.sin(insert * Math.PI)) * float(-2.2)),
    pageOpacity: float(1 - interval(turn, .95, 1)),
    backOpacity: turn >= 1 ? 0 : float(show * opacity),
    coverOpacity: float(show * opacity),
    elevation: dp(turn > 0 ? 10 : 2),
    inside: angle < -90,
    cosine, perspective, drawScale,
    originX: float(float(viewportWidth - float(width * drift)) * float(.5)),
    originY: float(hingeHeight * float(.5)),
    coverVisible: Math.abs(cosine) > float(.006),
    edgeX: float(float(cosine * coverWidth) / denominator),
    edgeHalfHeight: float(float(coverHeight * float(.49)) / denominator),
    edgeWidth: Math.max(1, float(float(coverWidth * float(.019)) * strength)),
    edgeAlpha: Math.round(float(strength * 230))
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

function play(root, duration, paint, release = () => {}, complete = () => {}) {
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
  const finish = () => { if (!stopped) { paint(duration); stop(); complete(); } };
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
    else { stop(); complete(); }
  }
  paint(0);
  if (document.hidden || reduced.matches) finish();
  else frame = requestAnimationFrame(update);
  return stop;
}

export { play as playArrivalMotion };

export function playArrivalShade(overlay, duration) {
  return play(overlay, duration, time => {
    overlay.style.setProperty('--arrival-shade', cosine(progress(time, duration)));
  });
}

export function playArrivalExit(overlay, complete) {
  const shade = Number(getComputedStyle(overlay).getPropertyValue('--arrival-shade'));
  return play(overlay, 180, time => {
    const opacity = float(1 - arrivalCurve(progress(time, 180), true));
    overlay.style.opacity = opacity;
    overlay.style.setProperty('--arrival-shade', float(shade * opacity));
  }, undefined, complete);
}

export function playTicketEntrance(overlay) {
  const face = overlay.querySelector('.arrival-ticket');
  const glint = face.querySelector('.arrival-glint');
  let rising = true;
  let current;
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
      current = pose;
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
  return {
    stop,
    cancelRise() {
      rising = false;
      return { y: current?.y || 0, rotation: current?.rotation || 0 };
    }
  };
}

export function playTicketDrop(overlay, initial, complete) {
  const face = overlay.querySelector('.arrival-ticket');
  const clip = face.parentElement;
  const back = overlay.querySelector('.arrival-pocket-back');
  const lip = overlay.querySelector('.arrival-pocket');
  const tab = lip.querySelector('i');
  const captions = face.querySelectorAll(':scope > h1, :scope > p');
  return play(overlay, 1030, time => {
    const density = float(devicePixelRatio || 1);
    const height = Math.round(overlay.clientHeight * density);
    const dp = value => Math.round(float(float(value) * density));
    const pose = ticketDropFrame(time, {
      width: Math.min(430, overlay.clientWidth - 42), height,
      faceWidth: Math.round(face.clientWidth * density), density, ...initial
    });
    back.style.borderRadius = `${dp(18) / density}px`;
    tab.style.width = `${dp(24) / density}px`;
    tab.style.height = `${dp(8) / density}px`;
    tab.style.borderRadius = `${dp(3) / density}px`;
    tab.style.left = `${Math.trunc((pose.pocketWidth - dp(24)) / 2) / density}px`;
    lip.style.lineHeight = `${dp(22) / density}px`;
    face.style.opacity = pose.opacity;
    face.style.transform = `translate(${pose.x / density}px, ${pose.y / density}px) rotate(${pose.rotation}deg) scale(${pose.scale})`;
    for (const caption of captions) caption.style.opacity = pose.caption;
    for (const [layer, size, offset] of [[back, 82, pose.backY], [lip, 49, pose.lipY]]) {
      const layerHeight = dp(size);
      layer.style.width = `${pose.pocketWidth / density}px`;
      layer.style.height = `${layerHeight / density}px`;
      layer.style.left = `${Math.trunc((Math.round(overlay.clientWidth * density) - pose.pocketWidth) / 2) / density}px`;
      layer.style.top = `${Math.trunc((height - layerHeight) / 2) / density}px`;
      layer.style.opacity = pose.pocketAlpha;
      layer.style.transform = `translateY(${offset / density}px)`;
    }
    const edge = float(float(Math.trunc((height - dp(49)) / 2) + pose.lipY) + dp(3));
    clip.style.clipPath = pose.pocketAlpha
      ? `inset(0 0 ${Math.max(0, height - edge) / density}px 0)` : 'none';
  }, undefined, complete);
}

export function playStampPrint(overlay, fromScale) {
  const page = overlay.querySelector('.arrival-album');
  const print = page.querySelector('.arrival-print');
  const rays = print.querySelector('.arrival-rays');
  let recoiling = true;
  const stop = play(overlay, 450, time => {
    const pose = stampPrintFrame(time, fromScale);
    if (recoiling) writeScale(page, pose.page);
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
    clearScale(page);
    rays.width = rays.height = 0;
  });
  return {
    stop,
    cancelPage() {
      recoiling = false;
      clearScale(page);
    }
  };
}

export function playStampEntrance(overlay) {
  const page = overlay.querySelector('.arrival-album');
  let scaling = true;
  let current;
  const stop = play(overlay, 225, time => {
    current = stampEntranceFrame(time);
    page.style.opacity = current.opacity;
    if (scaling) writeScale(page, current.scale);
  });
  return {
    stop,
    cancelScale() {
      scaling = false;
      return readScale(page);
    }
  };
}
