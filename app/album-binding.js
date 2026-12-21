import { bindingFrame, bindingLayout, playArrivalMotion } from './arrival-motion.js';
import { setupJournalStock } from './journal-stock.js';
import { esc } from './ui.js';

export const bindingDuration = 1420;

export function bindAlbum(overlay, { book, label, collected, design }, complete) {
  const page = overlay.querySelector('.arrival-album');
  const movement = page.style;
  const confetti = overlay.querySelector('.study-confetti');
  const bookLayers = document.createElement('div');
  bookLayers.className = 'arrival-binding';
  bookLayers.setAttribute('aria-hidden', 'true');
  const tint = design?.color;
  bookLayers.style.setProperty('--album', /^[a-f\d]{6}$/i.test(tint) ? `#${tint}` : '#214d68');
  bookLayers.innerHTML = `<div class="binding-back"><i></i></div>
    <div class="binding-hinge">
      <div class="binding-projection">
        <div class="binding-cover journal-album" data-cover-book="${esc(book)}">
          <canvas class="journal-album-stock" data-journal-stock="cover"></canvas>
          <span class="binding-cover-label journal-album-label">
            <small>${esc(design?.code || book.toUpperCase())}</small><canvas class="journal-album-mark"></canvas>
            <strong>旅行集章册</strong><span>${esc(label)}</span><small>已收集 ${collected} 枚</small>
          </span><canvas class="journal-album-edges" data-journal-stock="edges"></canvas>
          <div class="binding-inner-cover"></div>
        </div><canvas class="binding-edge"></canvas>
      </div>
    </div>`;
  overlay.insertBefore(bookLayers, page);
  const back = bookLayers.querySelector('.binding-back');
  const hinge = bookLayers.querySelector('.binding-hinge');
  const projection = bookLayers.querySelector('.binding-projection');
  const cover = bookLayers.querySelector('.binding-cover');
  const coverLabel = bookLayers.querySelector('.binding-cover-label');
  const mark = coverLabel.querySelector('canvas');
  const inside = bookLayers.querySelector('.binding-inner-cover');
  const edge = bookLayers.querySelector('.binding-edge');
  let geometry;
  let layout;
  let stopStock;

  function measure() {
    const density = Math.fround(devicePixelRatio || 1);
    const width = overlay.clientWidth;
    const height = overlay.clientHeight;
    const faceWidth = page.offsetWidth;
    const faceHeight = page.offsetHeight;
    const key = `${width}/${height}/${faceWidth}/${faceHeight}/${density}`;
    if (geometry === key) return;
    geometry = key;
    layout = bindingLayout({
      width: Math.min(430, width - 42), height: Math.round(height * density),
      viewportWidth: Math.round(width * density), density,
      faceWidth: Math.round(faceWidth * density), faceHeight: Math.round(faceHeight * density)
    });
    const dp = value => Math.round(Math.fround(value * density));
    const px = value => `${value / density}px`;
    bookLayers.style.setProperty('--bound-width', px(layout.width));
    bookLayers.style.setProperty('--bound-height', px(layout.height));
    for (const [node, w, h] of [[back, layout.width, layout.height], [hinge, layout.viewportWidth, layout.hingeHeight]]) {
      node.style.width = px(w);
      node.style.height = px(h);
      node.style.left = px(Math.trunc((layout.viewportWidth - w) / 2));
      node.style.top = px(Math.trunc((layout.viewportHeight - h) / 2));
    }
    back.style.borderRadius = px(dp(6));
    back.firstElementChild.style.inset = px(dp(3));
    back.firstElementChild.style.borderRadius = px(dp(4));
    cover.style.width = px(layout.coverWidth);
    cover.style.height = px(layout.coverHeight);
    cover.style.borderRadius = inside.style.borderRadius = px(dp(6));
    inside.style.width = px(layout.coverWidth - dp(2));
    inside.style.height = px(layout.coverHeight - dp(5));
    inside.style.boxShadow = `inset 0 0 0 ${px(dp(1))} var(--album)`;
    coverLabel.style.inset = `${px(dp(5))} ${px(dp(5) + dp(2))} ${px(dp(5) * 2)} ${px(dp(5))}`;
    coverLabel.style.padding = `${px(dp(5))} ${px(dp(4))}`;
    coverLabel.style.borderRadius = px(dp(2));
    coverLabel.style.boxShadow = `inset 0 0 0 ${px(dp(1))} #8a754e88`;
    mark.style.width = px(dp(36));
    mark.style.height = px(dp(36));
    mark.style.paddingInline = px((dp(40) - dp(36)) / 2);
    mark.style.marginTop = px(dp(6));
    const children = coverLabel.children;
    children[0].style.lineHeight = px(dp(12));
    children[2].style.lineHeight = px(dp(20));
    children[2].style.marginTop = px(dp(3));
    children[3].style.lineHeight = px(dp(16));
    children[4].style.lineHeight = px(dp(13));
    children[4].style.marginTop = px(dp(8));
  }

  function paint(time) {
    measure();
    const pose = bindingFrame(time, layout);
    const density = layout.density;
    movement.transform = `translate(${pose.pageX / density}px, ${pose.pageY / density}px) rotate(${pose.pageRotation}deg) scale(${pose.pageScale})`;
    movement.opacity = pose.pageOpacity;
    back.style.transform = `translate(${pose.x / density}px, ${pose.y / density}px) scale(${pose.drift})`;
    back.style.opacity = pose.backOpacity;
    hinge.style.transform = `translate(${pose.x / density}px, ${pose.y / density}px)`;
    hinge.style.opacity = pose.coverOpacity;
    hinge.style.zIndex = pose.turn > 0 ? 3 : 1;
    projection.style.transform = `translate(${pose.originX / density}px, ${pose.originY / density}px) scale(${pose.drawScale})`;
    cover.style.transform = `matrix3d(${pose.cosine},0,0,${pose.perspective * density},0,1,0,0,0,0,1,0,0,${-layout.coverHeight / density / 2},0,1)`;
    cover.style.visibility = pose.coverVisible ? 'visible' : 'hidden';
    inside.hidden = !pose.inside;
    const edgePadding = Math.ceil(pose.edgeWidth / 2 + 1);
    const edgeHeight = Math.ceil(pose.edgeHalfHeight * 2 + 2);
    edge.width = edgePadding * 2;
    edge.height = edgeHeight;
    edge.style.width = `${edge.width / density}px`;
    edge.style.height = `${edge.height / density}px`;
    edge.style.left = `${(pose.edgeX - edgePadding) / density}px`;
    edge.style.top = `${-edgeHeight / density / 2}px`;
    const context = edge.getContext('2d');
    context.strokeStyle = `rgba(222,203,169,${pose.edgeAlpha / 255})`;
    context.lineWidth = pose.edgeWidth;
    context.beginPath();
    context.moveTo(edgePadding, edgeHeight / 2 - pose.edgeHalfHeight);
    context.lineTo(edgePadding, edgeHeight / 2 + pose.edgeHalfHeight);
    context.stroke();
    overlay.style.setProperty('--arrival-shade', pose.opacity);
    if (confetti) confetti.style.opacity = pose.opacity;
  }

  measure();
  stopStock = setupJournalStock(bookLayers, { pixelBounds: true });
  return playArrivalMotion(overlay, bindingDuration, paint, () => {
    stopStock();
    edge.width = edge.height = 0;
    bookLayers.remove();
    overlay.style.removeProperty('--arrival-shade');
    movement.removeProperty('transform');
    movement.removeProperty('opacity');
    confetti?.style.removeProperty('opacity');
  }, complete);
}
