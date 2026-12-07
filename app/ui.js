import { artPath, displayArt, releaseImages, url } from './data.js';

export function lampFace(color) {
  const mouth = { red: 'M9 16 Q12 11 15 16', yellow: 'M9 14 Q12 14 15 14', blue: 'M9 14 Q12 18 15 14' };
  return `<svg class="lamp-face" data-color="${color}" viewBox="0 0 24 24" aria-hidden="true">
    <rect x="2" y="2" width="20" height="20" rx="6.5"/>
    <circle cx="8" cy="10" r="1"/><circle cx="16" cy="10" r="1"/><path d="${mouth[color]}"/>
  </svg>`;
}

export const main = document.querySelector('main');
export const dialog = document.querySelector('#dialog');
export const esc = value => String(value ?? '').replace(/[&<>"']/g, char =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
export const enc = value => encodeURIComponent(value);
export const bookmarkLabel = saved => saved ? '移除书签' : '添加书签';
export const icon = (name, cls = '') => `<svg class="icon ${cls}" aria-hidden="true"><use href="#icon-${name}"></use></svg>`;

// External SVG references can bypass the service worker on an offline reload.
fetch(url('assets/icons.svg')).then(async response => {
  if (!response.ok) throw new Error(`Icon sprite: ${response.status}`);
  const sprite = new DOMParser().parseFromString(await response.text(), 'image/svg+xml').documentElement;
  if (sprite.localName !== 'svg') throw new Error('Icon sprite is invalid');
  for (const symbol of sprite.querySelectorAll('symbol[id]')) symbol.id = `icon-${symbol.id}`;
  sprite.setAttribute('width', '0');
  sprite.setAttribute('height', '0');
  sprite.setAttribute('aria-hidden', 'true');
  sprite.setAttribute('class', 'icon-sprite');
  document.body.prepend(sprite);
}).catch(console.error);
export const number = value => Number(value || 0).toLocaleString('zh-CN');
export const art = (key, cls = '', alt = '', full = false) => key?.includes('/')
  ? `<img class="${cls}" data-art="${esc(key)}"${full ? ' data-full-art' : ''} alt="${esc(alt)}">`
  : `<img class="${cls}" src="${esc(artPath(key || 'cover'))}" alt="${esc(alt)}">`;
export async function loadArt(key, full = false) {
  const packed = key.includes('/');
  const blob = packed ? (await displayArt(key, full)).blob : null;
  if (!blob && packed) return null;
  const image = new Image();
  image.src = blob ? URL.createObjectURL(blob) : artPath(key);
  try {
    await image.decode();
    return image;
  } catch {
    return null;
  } finally {
    if (blob) URL.revokeObjectURL(image.src);
  }
}

export function drawArt(context, image, x, y, width, height) {
  if (!image) return;
  const scale = Math.max(width / image.width, height / image.height);
  const sw = width / scale;
  const sh = height / scale;
  context.drawImage(image, (image.width - sw) / 2, (image.height - sh) / 2, sw, sh, x, y, width, height);
}
export const cover = id => `jacket-${id}`;
export const button = (label, action, name, cls = 'btn secondary') =>
  `<button type="button" class="${cls}" data-action="${esc(action)}">${name ? icon(name) : ''}<span>${esc(label)}</span></button>`;
export const iconButton = (label, action, name, extra = '') =>
  `<button type="button" class="icon-btn" data-action="${esc(action)}" aria-label="${esc(label)}" title="${esc(label)}" ${extra}>${icon(name)}</button>`;
export function paperBookmark(action, saved) {
  const label = bookmarkLabel(saved);
  return `<button type="button" class="icon-btn" data-paper-bookmark data-action="${esc(action)}"
    aria-label="${label}" title="${label}" aria-pressed="${saved}">
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5 Q5 3 7 3 H17 Q19 3 19 5 V20 L12 16.5 L5 20 Z"/></svg>
  </button>`;
}
export const link = (label, href, name, cls = 'btn secondary') =>
  `<a class="${cls}" href="#${href}">${name ? icon(name) : ''}<span>${esc(label)}</span></a>`;
export const title = (heading, sub, action = '') =>
  `<div class="page-title"><div><h1>${esc(heading)}</h1>${sub ? `<p>${esc(sub)}</p>` : ''}</div>${action}</div>`;
export const empty = (name, heading, action = '') =>
  `<div class="empty">${icon(name)}<h2>${esc(heading)}</h2>${action}</div>`;
export const search = (placeholder, value = '') => `<label class="search">${icon('search')}<input type="search" id="search" aria-label="${esc(placeholder)}" placeholder="${esc(placeholder)}" value="${esc(value)}"></label>`;

export function layoutPhoneticTitle(title, stackedClass = 'phonetic-title-stacked') {
  const term = title?.querySelector('h1, h2');
  const phonetic = title?.querySelector('.phonetic');
  if (!term || !phonetic) return () => {};
  const context = document.createElement('canvas').getContext('2d');
  const textWidth = element => {
    const style = getComputedStyle(element);
    context.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    return context.measureText(element.textContent).width;
  };
  let active = true;
  const stop = () => {
    active = false;
    observer.disconnect();
  };
  const update = () => {
    if (!active) return;
    if (!title.isConnected) return stop();
    // Phonetics.title reserves 12dp before choosing a horizontal title.
    title.classList.toggle(stackedClass, textWidth(term) + textWidth(phonetic) + 12 > title.clientWidth);
  };
  const observer = new ResizeObserver(update);
  observer.observe(title);
  document.fonts.ready.then(update);
  update();
  return stop;
}

let timer;
export function toast(message) {
  const notice = document.querySelector('#toast');
  notice.textContent = message;
  notice.hidden = false;
  clearTimeout(timer);
  timer = setTimeout(() => { notice.hidden = true; }, 3600);
}

export function showDialog(heading, content) {
  releaseImages(dialog);
  delete dialog.dataset.view;
  dialog.removeAttribute('aria-labelledby');
  dialog.innerHTML = `<header><h2>${esc(heading)}</h2>${iconButton('关闭', 'close', 'x')}</header>${content}`;
  if (!dialog.open) dialog.showModal();
}

export function onSearch(listener) {
  const field = main.querySelector('#search');
  let timer;
  field?.addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (field.isConnected) listener(field.value.trim());
    }, 120);
  });
}

export function download(name, blob) {
  const href = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = href;
  anchor.download = name;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(href), 3000);
}
