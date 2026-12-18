const light = {
  base: '#f9fdff9c', panel: '#f5f8fdf2', opaque: '#f9fbff', press: '#00000010',
  sheen: ['#ffffff96', '#ffffff08', '#2b58720a', '#ffffff64'],
  rim: ['#fffffff2', '#ffffff88', '#737a8317', '#96a0ab55']
};
const dark = {
  base: '#15203385', panel: '#222630f0', opaque: '#252933', press: '#ffffff17',
  sheen: ['#dbeaff30', '#baccdf05', '#0005130b', '#d0e6ff20'],
  rim: ['#ffffff68', '#ffffff28', '#757e8518', '#d0d8e340']
};

function frost(image, night) {
  let source = image;
  let width = image.naturalWidth;
  let height = image.naturalHeight;
  while (Math.max(width, height) > 96) {
    width = Math.max(1, Math.floor(width / 2));
    height = Math.max(1, Math.floor(height / 2));
    const next = document.createElement('canvas');
    next.width = width;
    next.height = height;
    next.getContext('2d').drawImage(source, 0, 0, width, height);
    if (source !== image) source.width = source.height = 0;
    source = next;
  }
  const result = document.createElement('canvas');
  result.width = width;
  result.height = height;
  const context = result.getContext('2d');
  context.drawImage(source, 0, 0);
  if (source !== image) source.width = source.height = 0;
  const pixels = context.getImageData(0, 0, width, height);
  const saturation = night ? .58 : .77;
  const scale = night ? .4 : 1;
  const tint = night ? [9, 16, 28] : [255, 255, 255];
  for (let i = 0; i < pixels.data.length; i += 4) {
    const luminance = pixels.data[i] * .213 + pixels.data[i + 1] * .715 + pixels.data[i + 2] * .072;
    for (let channel = 0; channel < 3; channel++) {
      pixels.data[i + channel] = (luminance + (pixels.data[i + channel] - luminance) * saturation) * scale +
        tint[channel] * (1 - scale);
    }
  }
  context.putImageData(pixels, 0, 0);
  return result;
}

export function setupMapGlass(atlas) {
  const controls = [...(atlas?.querySelectorAll('.atlas-book, .atlas-actions .secondary') || [])];
  return setupGlass(atlas, controls);
}

export function setupDockGlass(element) {
  return setupGlass(element, [element], true);
}

function setupGlass(root, controls, dock = false) {
  if (!controls.length) return { terrain() {}, stop() {} };
  const onMap = !dock || document.body.dataset.page === 'map';
  const ready = dock ? 'data-dock-glass-ready' : 'data-map-glass-ready';
  const listeners = new AbortController();
  const systemTheme = matchMedia('(prefers-color-scheme: dark)');
  const contrast = matchMedia('(prefers-contrast: more)');
  const forcedColors = matchMedia('(forced-colors: active)');
  const surfaces = controls.map(control => {
    const canvas = document.createElement('canvas');
    canvas.className = dock ? 'dock-glass-surface' : 'map-glass-surface';
    canvas.setAttribute('aria-hidden', 'true');
    control.prepend(canvas);
    return { control, canvas, pressed: false };
  });
  let active = true;
  let frame;
  let image;
  let sampled;
  let sampledTheme;

  function schedule() {
    if (active && frame === undefined) frame = requestAnimationFrame(draw);
  }

  function draw() {
    frame = undefined;
    if (!active || !root.isConnected) return;
    const theme = document.documentElement.dataset.theme;
    const night = theme === 'dark' || theme !== 'light' && systemTheme.matches;
    const palette = night ? dark : light;
    const opaque = contrast.matches || forcedColors.matches;
    if (image?.naturalWidth && (!sampled || sampledTheme !== night)) {
      if (sampled) sampled.width = sampled.height = 0;
      sampled = frost(image, night);
      sampledTheme = night;
    }
    const terrain = image?.getBoundingClientRect();
    const density = Math.max(1, window.devicePixelRatio || 1);
    for (const { control, canvas, pressed } of surfaces) {
      const width = control.clientWidth;
      const height = control.clientHeight;
      if (!width || !height) continue;
      const bounds = control.getBoundingClientRect();
      canvas.width = Math.round(width * density);
      canvas.height = Math.round(height * density);
      const context = canvas.getContext('2d');
      context.scale(canvas.width / width, canvas.height / height);
      const radius = Math.min(width / 2, height / 2, control.classList.contains('atlas-book') ? 24 : Infinity);
      const contour = new Path2D();
      contour.roundRect(0, 0, width, height, radius);
      context.save();
      context.clip(contour);
      if (!opaque && sampled && terrain?.width && terrain.height) {
        const scale = Math.max(terrain.width / sampled.width, terrain.height / sampled.height);
        // GlassMaterial zooms the centered terrain sample about the control's center.
        const zoom = 1.075;
        const x = (terrain.left - bounds.left + (terrain.width - sampled.width * scale) / 2) * zoom + width / 2 * (1 - zoom);
        const y = (terrain.top - bounds.top + (terrain.height - sampled.height * scale) / 2) * zoom + height / 2 * (1 - zoom);
        context.drawImage(sampled, x, y, sampled.width * scale * zoom, sampled.height * scale * zoom);
      }
      context.fillStyle = opaque ? palette.opaque : palette[onMap ? 'base' : 'panel'];
      context.fill(contour);
      const gradient = (ratio, colors, positions) => {
        const paint = context.createLinearGradient(0, 0, width * ratio, height);
        positions.forEach((position, i) => paint.addColorStop(position, colors[i]));
        return paint;
      };
      context.fillStyle = gradient(.07, palette.sheen, [0, .36, .78, 1]);
      context.fill(contour);
      if (pressed) {
        context.fillStyle = palette.press;
        context.fill(contour);
      }
      context.strokeStyle = gradient(.36, palette.rim, [0, .32, .73, 1]);
      context.lineWidth = .7;
      context.beginPath();
      context.roundRect(.35, .35, width - .7, height - .7, radius);
      context.stroke();
      context.restore();
      control.setAttribute(ready, '');
    }
  }

  function terrain(next) {
    if (!active || image === next) return;
    image = next;
    if (sampled) sampled.width = sampled.height = 0;
    sampled = undefined;
    if (next && !next.complete) next.addEventListener('load', schedule, { once: true, signal: listeners.signal });
    schedule();
  }

  for (const surface of dock ? [] : surfaces) {
    const press = value => {
      if (surface.pressed === value) return;
      surface.pressed = value;
      schedule();
    };
    surface.control.addEventListener('pointerdown', event => {
      if (event.isPrimary && event.button === 0) press(true);
    }, { signal: listeners.signal });
    surface.control.addEventListener('pointerleave', () => press(false), { signal: listeners.signal });
    surface.control.addEventListener('keydown', event => {
      if (event.key === 'Enter' || event.key === ' ') press(true);
    }, { signal: listeners.signal });
    surface.control.addEventListener('blur', () => press(false), { signal: listeners.signal });
  }
  for (const type of ['pointerup', 'pointercancel', 'keyup', 'blur']) {
    window.addEventListener(type, () => {
      const changed = surfaces.some(surface => surface.pressed);
      for (const surface of surfaces) surface.pressed = false;
      if (changed) schedule();
    }, { signal: listeners.signal });
  }
  window.addEventListener('resize', schedule, { signal: listeners.signal });
  for (const query of [systemTheme, contrast, forcedColors]) query.addEventListener('change', schedule, { signal: listeners.signal });
  const themeObserver = new MutationObserver(schedule);
  themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  const sizeObserver = new ResizeObserver(schedule);
  for (const control of new Set([...controls, root])) sizeObserver.observe(control);
  const mapRoot = dock ? document.querySelector('main') : root;
  const updateTerrain = () => terrain(onMap ? [...mapRoot.querySelectorAll('.atlas-art')].at(-1) : undefined);
  const terrainObserver = dock && onMap ? new MutationObserver(updateTerrain) : undefined;
  terrainObserver?.observe(mapRoot, { childList: true, subtree: true });
  updateTerrain();
  schedule();
  return {
    terrain,
    stop() {
      active = false;
      if (frame !== undefined) cancelAnimationFrame(frame);
      listeners.abort();
      themeObserver.disconnect();
      sizeObserver.disconnect();
      terrainObserver?.disconnect();
      if (sampled) sampled.width = sampled.height = 0;
      sampled = image = undefined;
      for (const { control, canvas } of surfaces) {
        canvas.width = canvas.height = 0;
        canvas.remove();
        control.removeAttribute(ready);
      }
    }
  };
}
