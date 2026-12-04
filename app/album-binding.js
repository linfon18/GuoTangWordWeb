import { coverGlyph, drawStamp } from './album-mark.js';
import { esc } from './ui.js';

export const bindingDuration = 1420;

function interval(progress, start, end) {
  const x = Math.max(0, Math.min(1, (progress - start) / (end - start)));
  return x * x * (3 - 2 * x);
}

// Android's PathInterpolator supplies the same eased progress to all four parts.
function easedProgress(elapsed) {
  let low = 0;
  let high = 1;
  for (let i = 0; i < 12; i++) {
    const t = (low + high) / 2;
    const s = 1 - t;
    const x = 3 * s * s * t * .29 + 3 * s * t * t * .66 + t ** 3;
    if (x < elapsed) low = t;
    else high = t;
  }
  const t = (low + high) / 2;
  const s = 1 - t;
  return 3 * s * s * t * .12 + 3 * s * t * t * .98 + t ** 3;
}

export function bindAlbum(overlay, { book, label, collected, design }) {
  const page = overlay.querySelector('.arrival-album');
  const viewportHeight = overlay.clientHeight;
  const pageWidth = page.offsetWidth;
  const pageHeight = page.offsetHeight;
  const width = Math.max(1, Math.min(142, Math.round(pageWidth * .4), Math.round(viewportHeight * .24)));
  const height = Math.round(width * 164 / 116);
  const insertScale = Math.max(.01, Math.min((width - 14) / pageWidth, (height - 18) / pageHeight));
  const restingY = Math.min(viewportHeight * .15, 103);
  const movement = page.style;
  const confetti = overlay.querySelector('.study-confetti');
  const bookLayers = document.createElement('div');
  bookLayers.className = 'arrival-binding';
  bookLayers.setAttribute('aria-hidden', 'true');
  bookLayers.style.setProperty('--bound-width', `${width}px`);
  bookLayers.style.setProperty('--bound-height', `${height}px`);
  const tint = design?.color;
  bookLayers.style.setProperty('--album', /^[a-f\d]{6}$/i.test(tint) ? `#${tint}` : '#214d68');
  bookLayers.innerHTML = `<div class="binding-back"><i></i></div>
    <div class="binding-hinge">
      <div class="binding-cover">
        <div class="binding-cover-label">
          <small>${esc(design?.code || book.toUpperCase())}</small><canvas></canvas>
          <strong>旅行集章册</strong><span>${esc(label)}</span><small>已收集 ${collected} 枚</small>
        </div><div class="binding-inner-cover"></div>
      </div><i class="binding-edge"></i>
    </div>`;
  overlay.insertBefore(bookLayers, page);
  const back = bookLayers.querySelector('.binding-back');
  const hinge = bookLayers.querySelector('.binding-hinge');
  const cover = bookLayers.querySelector('.binding-cover');
  const inside = bookLayers.querySelector('.binding-inner-cover');
  const edge = bookLayers.querySelector('.binding-edge');
  drawStamp(cover.querySelector('canvas'), coverGlyph(book), {
    size: Math.round(36 * Math.min(devicePixelRatio || 1, 3)), ink: [247, 214, 155]
  });

  function paint(progress) {
    const showBook = interval(progress, 0, .22);
    const insert = interval(progress, .04, .49);
    const turn = interval(progress, .49, .83);
    const leave = interval(progress, .84, 1);
    const angle = -165 * (1 - turn);
    const radians = angle * Math.PI / 180;
    const cosine = Math.cos(radians);
    const perspective = -.037 * Math.abs(Math.sin(radians));
    const x = width * .45 * (1 - turn);
    const y = restingY + Math.sin(turn * Math.PI) * 3 + viewportHeight * .16 * leave;
    const drift = 1 - .14 * leave;
    const opacity = 1 - leave;
    const scale = (1 - (1 - insertScale) * insert) * drift;
    const rotation = -2.2 * Math.sin(insert * Math.PI);
    movement.transform = `translate(${x * insert}px, ${y * insert}px) rotate(${rotation}deg) scale(${scale})`;
    movement.opacity = 1 - interval(turn, .95, 1);
    back.style.transform = hinge.style.transform = `translate(${x}px, ${y}px) scale(${drift})`;
    back.style.opacity = turn < 1 ? showBook * opacity : 0;
    hinge.style.opacity = showBook * opacity;
    hinge.style.zIndex = turn > 0 ? 3 : 1;
    // Project the cover around the left edge, using the APK's 2D perspective matrix.
    cover.style.transform = `scale(${width / 116}) matrix3d(${cosine},0,0,${perspective / 116},0,1,0,0,0,0,1,0,0,0,0,1)`;
    cover.style.visibility = Math.abs(cosine) > .006 ? 'visible' : 'hidden';
    inside.hidden = angle >= -90;
    const edgeStrength = 1 - Math.abs(cosine);
    edge.style.left = `${width * cosine / (1 + perspective)}px`;
    edge.style.height = `${height * .98 / (1 + perspective)}px`;
    edge.style.width = `${Math.max(1, width * .019 * edgeStrength)}px`;
    edge.style.opacity = edgeStrength * .9;
    overlay.style.setProperty('--arrival-shade', opacity);
    if (confetti) confetti.style.opacity = opacity;
  }

  const start = performance.now();
  let frame;
  function update(now) {
    const elapsed = Math.min(1, (now - start) / bindingDuration);
    paint(elapsed === 1 ? 1 : easedProgress(elapsed));
    if (elapsed < 1) frame = requestAnimationFrame(update);
  }
  paint(0);
  frame = requestAnimationFrame(update);
  return () => {
    cancelAnimationFrame(frame);
    bookLayers.remove();
    overlay.style.removeProperty('--arrival-shade');
    movement.removeProperty('transform');
    movement.removeProperty('opacity');
    confetti?.style.removeProperty('opacity');
  };
}
