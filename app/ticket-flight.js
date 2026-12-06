const clamp = value => Math.min(1, Math.max(0, value));
const mix = (from, to, amount) => from + (to - from) * amount;
const fade = (value, from, to) => {
  const t = clamp((value - from) / (to - from));
  return t * t * (3 - 2 * t);
};
const onScreen = (top, height) => height > 0 && top < innerHeight && top + height > 0;

function easing(time) {
  // Android PathInterpolator(.31, .12, .48, 1) uses x as the elapsed fraction.
  const curve = (t, a, b) => 3 * (1 - t) ** 2 * t * a + 3 * (1 - t) * t ** 2 * b + t ** 3;
  let low = 0;
  let high = 1;
  for (let step = 0; step < 12; step++) {
    const t = (low + high) / 2;
    if (curve(t, .31, .48) < time) low = t;
    else high = t;
  }
  return curve((low + high) / 2, .12, 1);
}

function timeAt(progress) {
  let low = 0;
  let high = 1;
  for (let step = 0; step < 14; step++) {
    const time = (low + high) / 2;
    if (easing(time) < progress) low = time;
    else high = time;
  }
  return (low + high) / 2;
}

function freeze(node) {
  const copy = node.cloneNode(true);
  const copiedMedia = copy.querySelectorAll('img, canvas');
  node.querySelectorAll('img, canvas').forEach((media, index) => {
    const image = media.tagName === 'IMG';
    const width = image ? media.naturalWidth : media.width;
    const height = image ? media.naturalHeight : media.height;
    if (!width || !height) {
      copiedMedia[index].remove();
      return;
    }
    const canvas = image ? document.createElement('canvas') : copiedMedia[index];
    const scale = Math.min(1, 650 / Math.max(width, height));
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    canvas.getContext('2d')?.drawImage(media, 0, 0, canvas.width, canvas.height);
    if (image) {
      canvas.className = 'ticket-art-copy';
      copiedMedia[index].replaceWith(canvas);
    }
  });
  return copy;
}

export function captureTicketScene(root, pocket, snapshot = false) {
  const scene = root.querySelector(pocket ? '.journal-pocket' : '.ticket-cabinet');
  if (!scene) return null;
  const fan = scene.querySelector('.journal-pocket-fan');
  const fanRect = fan?.getBoundingClientRect();
  const lip = scene.querySelector('.journal-pocket-tab')?.getBoundingClientRect().top || 0;
  if (pocket && (lip <= 0 || lip >= innerHeight)) return null;
  const prints = new Map();
  for (const node of scene.querySelectorAll(pocket ? '[data-ticket-slot]' : '[data-ticket-print]')) {
    const rect = pocket ? {
      left: fanRect.left + node.offsetLeft, top: fanRect.top + node.offsetTop,
      width: node.offsetWidth, height: node.offsetHeight
    } : node.getBoundingClientRect();
    if (!rect.width || !onScreen(rect.top, rect.height)) continue;
    const key = pocket ? node.dataset.ticketSlot : node.dataset.ticketPrint;
    prints.set(key, { node, rect, angle: Number(node.dataset.angle || 0) });
  }
  if (!prints.size) return null;
  const box = scene.getBoundingClientRect();
  const copy = snapshot && pocket ? freeze(scene) : null;
  if (copy) {
    copy.removeAttribute('href');
    copy.inert = true;
    copy.classList.add('ticket-flight-pocket');
    copy.style.cssText = `left:${box.left}px;top:${box.top}px;width:${box.width}px`;
  }
  if (snapshot && !pocket) for (const card of prints.values()) card.copy = freeze(card.node.querySelector('.ticket-face'));
  return { prints, scene, lip, copy };
}

export function restorePocketScroll(root, offset) {
  const pocket = root.querySelector('.journal-pocket');
  if (!pocket) return;
  if (offset !== undefined) window.scrollTo({ top: offset, behavior: 'instant' });
  const nav = document.querySelector('.sidebar')?.getBoundingClientRect();
  const limit = nav && nav.top > innerHeight / 2 ? nav.top : innerHeight;
  const { bottom } = pocket.getBoundingClientRect();
  const delta = Math.ceil(bottom + 12 - limit);
  if (delta > 0) window.scrollBy({ top: delta, behavior: 'instant' });
}

function usePicture(target, source) {
  if (target.querySelector('.ticket-art-copy')) return;
  const picture = source.querySelector('.ticket-art-copy');
  if (picture) {
    const copy = picture.cloneNode();
    copy.getContext('2d')?.drawImage(picture, 0, 0);
    target.prepend(copy);
  }
}

export function flyTickets(root, before, opening, onFinish, { duration = opening ? 820 : 720 } = {}) {
  if (typeof Element.prototype.animate !== 'function') return;
  const after = captureTicketScene(root, !opening);
  if (!after) return;
  const pocket = opening ? before : after;
  const drawer = opening ? after : before;
  const overlay = document.createElement('div');
  overlay.className = 'ticket-flight';
  overlay.setAttribute('aria-hidden', 'true');
  if (pocket.copy) overlay.append(pocket.copy);
  const cards = document.createElement('div');
  cards.className = 'ticket-flight-cards';
  overlay.append(cards);
  const flights = [];
  for (const [key, from] of pocket.prints) {
    const to = drawer.prints.get(key);
    if (!to) continue;
    const source = pocket.copy
      ? [...pocket.copy.querySelectorAll('[data-ticket-slot]')].find(slot => slot.dataset.ticketSlot === key)
      : from.node;
    const pocketFace = freeze(from.node.querySelector('.ticket-face'));
    const drawerFace = to.copy || freeze(to.node.querySelector('.ticket-face'));
    usePicture(pocketFace, drawerFace);
    usePicture(drawerFace, pocketFace);
    const card = document.createElement('div');
    card.className = 'ticket-flight-card';
    card.style.width = `${to.rect.width}px`;
    card.style.height = `${to.rect.height}px`;
    const paper = document.createElement('div');
    paper.className = 'ticket-flight-paper';
    const smallPaper = document.createElement('div');
    smallPaper.className = 'ticket-flight-pocket-face';
    smallPaper.style.setProperty('--flight-scale', to.rect.width / 340);
    smallPaper.append(pocketFace);
    const largePaper = document.createElement('div');
    largePaper.className = 'ticket-flight-drawer-face';
    largePaper.append(drawerFace);
    paper.append(smallPaper, largePaper);
    card.append(paper);
    cards.append(card);
    flights.push({ from, to, source, card, smallPaper, largePaper });
  }
  if (!flights.length) return;
  document.body.append(overlay);
  const options = { duration, direction: opening ? 'normal' : 'reverse', fill: 'both' };
  const animations = [];
  const play = (element, keyframes) => animations.push(element.animate(keyframes, options));
  const stops = Array.from({ length: 61 }, (_, index) => index / 60);
  const swap = (property, before, after, offset) => [
    { [property]: before, offset: 0 },
    { [property]: before, offset },
    { [property]: after, offset },
    { [property]: after, offset: 1 }
  ];
  const viewportWidth = document.documentElement.clientWidth;
  const clip = `inset(0px 0px ${Math.max(0, innerHeight - pocket.lip)}px 0px)`;
  play(cards, swap('clipPath', clip, 'inset(0px)', timeAt(.43)));
  const reveal = (scene, reverse = false) => play(scene, stops.map(offset => {
    const alpha = fade(easing(offset), .22, .56);
    return { offset, opacity: reverse ? 1 - alpha : alpha };
  }));
  if (opening) reveal(drawer.scene);
  if (pocket.copy) reveal(pocket.copy, true);
  flights.forEach(({ from, to, source, card, smallPaper, largePaper }, index) => {
    const cut = timeAt(.43 * .936 + index * .032);
    const samples = [...stops.filter(offset => offset < cut), cut, cut, ...stops.filter(offset => offset > cut)];
    const travel = samples.map((offset, sample) => {
      const inDrawer = offset > cut || (offset === cut && samples[sample - 1] === cut);
      const t = offset === cut ? .43 : clamp((easing(offset) - index * .032) / .936);
      return { offset, ...trajectory(from, to, t, index, inDrawer, viewportWidth) };
    });
    play(source, travel.map(({ offset, emerge }) => ({ offset, opacity: 1 - emerge })));
    if (opening) play(to.node, travel.map(({ offset, land }) => ({ offset, opacity: land })));
    play(card, travel.map(({ offset, emerge, land, transform }) => ({ offset, opacity: emerge * (1 - land), transform })));
    play(smallPaper, swap('opacity', 1, 0, cut));
    play(largePaper, swap('opacity', 0, 1, cut));
  });
  function finish() {
    window.removeEventListener('resize', finish);
    for (const animation of animations) animation.cancel();
    overlay.remove();
    onFinish();
  }
  window.addEventListener('resize', finish, { once: true });
  animations[0].finished.then(finish, () => {});
  return finish;
}

function trajectory(from, to, t, index, inDrawer, viewportWidth) {
  const start = from.rect;
  const end = to.rect;
  const clearance = Math.hypot(end.width, end.height) / 2 + 16;
  const startScale = start.width / end.width;
  let x, y, scale, rotation, tilt;
  if (!inDrawer) {
    const part = t / .43;
    const arc = part ** 2.8;
    x = mix(start.left + start.width / 2, -clearance, arc);
    y = start.top + start.height / 2 - (56 + 5 * index) * Math.sin(part * Math.PI / 2) - 28 * arc;
    scale = mix(startScale, .76, part);
    rotation = mix(from.angle, -15, part);
    tilt = -8 * Math.sin(part * Math.PI);
  } else {
    const part = (t - .43) / .57;
    const left = 1 - part;
    const arc = left ** 2.6;
    const wave = Math.sin(part * Math.PI);
    x = mix(end.left + end.width / 2, viewportWidth + clearance, arc);
    y = end.top + end.height / 2 + ((index - 1) * 25 - 20) * arc - 17 * wave * left;
    scale = 1 - .24 * arc + .026 * wave * part;
    rotation = 12 * arc - 3.4 * wave * left;
    tilt = 5 * arc;
  }
  const scaleY = inDrawer ? scale : scale * (start.height / end.height) / startScale;
  return {
    emerge: fade(t, 0, .065), land: fade(t, .87, 1),
    transform: `translate(${x - end.width / 2}px, ${y - end.height / 2}px) perspective(2400px) rotate(${rotation}deg) rotateX(${tilt}deg) scale(${scale}, ${scaleY})`
  };
}
