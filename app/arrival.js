import { decorateImages, releaseImages, wordsAt } from './data.js';
import { marksByArt, marksByTitle } from './album-mark-data.js';
import { confetti } from './milestone.js';
import { dateKey, state, wordKey } from './store.js';
import { playCue, tapFeedback } from './sound.js';
import { esc } from './ui.js';
import { ticketFace } from './tickets.js';

let stopArrival;

function stampGlyph(row, firstWord) {
  const title = row.title?.split(' · ', 1)[0];
  const lookup = (table, key) => Object.hasOwn(table, key) ? table[key] : '';
  return row.stamp || lookup(marksByTitle, title) || lookup(marksByArt, row.art) ||
    lookup(marksByArt, firstWord?.art ?? firstWord?.id);
}

function drawStamp(canvas, glyph) {
  const size = Math.round(104 * Math.min(devicePixelRatio || 1, 3));
  canvas.width = canvas.height = size;
  const context = canvas.getContext('2d');
  if (!context) return;
  context.fillStyle = '#fff';
  context.font = `${0.88 * size}px "Noto Color Emoji", "Apple Color Emoji", "Segoe UI Emoji", sans-serif`;
  context.textAlign = 'center';
  const { fontBoundingBoxAscent, fontBoundingBoxDescent } = context.measureText(glyph);
  const baseline = Number.isFinite(fontBoundingBoxAscent + fontBoundingBoxDescent)
    ? (size + fontBoundingBoxAscent - fontBoundingBoxDescent) / 2 : size * .8;
  context.fillText(glyph, size / 2, baseline);
  const image = context.getImageData(0, 0, size, size);
  const pixels = image.data;
  // AlbumMark keeps the glyph's luminance as varying opacity in one ink color.
  for (let i = 0; i < pixels.length; i += 4) {
    const luminance = (pixels[i] * .24 + pixels[i + 1] * .59 + pixels[i + 2] * .17) / 255;
    pixels[i] = 32;
    pixels[i + 1] = 87;
    pixels[i + 2] = 112;
    pixels[i + 3] *= 1 - luminance * .67;
  }
  context.putImageData(image, 0, 0);
}

const stampRays = Array.from({ length: 8 }, (_, i) => `<i style="--angle:${45 * i}deg"></i>`).join('');

export function clearArrival() {
  stopArrival?.();
}

export function showArrivals(awards, catalog) {
  if (!awards.length || stopArrival) return false;
  const overlay = document.createElement('dialog');
  overlay.className = 'chapter-arrival';
  overlay.setAttribute('aria-label', '到站纪念');
  document.body.append(overlay);
  const motion = !state.settings.reduceMotion && !matchMedia('(prefers-reduced-motion: reduce)').matches;
  overlay.classList.toggle('with-motion', motion);
  let timer;
  let stopConfetti;
  let index = 0;
  let press;
  const replace = markup => {
    releaseImages(overlay);
    overlay.innerHTML = markup;
    decorateImages(overlay);
    overlay.querySelector('button')?.focus({ preventScroll: true });
  };
  stopArrival = () => {
    clearTimeout(timer);
    stopConfetti?.();
    releaseImages(overlay);
    overlay.close();
    overlay.remove();
    stopArrival = undefined;
  };

  function wait(duration, callback) {
    clearTimeout(timer);
    if (motion && duration) timer = setTimeout(callback, duration);
    else callback();
  }

  function next() {
    stopConfetti?.();
    stopConfetti = undefined;
    if (index === awards.length) return clearArrival();
    const { book, row, ticket, stamp } = awards[index++];
    const label = catalog.find(item => item.id === book)?.label || book;
    const mark = `${book.toUpperCase()} · ${String(row.id).padStart(2, '0')}`;
    const stampScene = () => {
      replace(`<button type="button" class="arrival-album" aria-label="已盖章，返回地图">
        <span>${esc(label)} · 旅行集章册</span>
        <span class="arrival-print" aria-hidden="true">
          <span class="arrival-mark"><canvas></canvas>${motion ? `<span class="arrival-rays">${stampRays}</span>` : ''}</span>
          <small>${esc(mark)}</small>
        </span>
        <strong>${esc(row.title)}</strong><span>已盖章 · 返回地图</span></button>`);
      const canvas = overlay.querySelector('.arrival-mark canvas');
      const firstWord = state.records[wordKey(book, row.words[0])];
      const glyph = stampGlyph(row, firstWord);
      drawStamp(canvas, glyph || '\u270f\ufe0f');
      if (!glyph) {
        wordsAt(book, row.id).then(({ byId }) => {
          const fallback = stampGlyph(row, byId.get(row.words[0]));
          if (fallback && canvas.isConnected) drawStamp(canvas, fallback);
        }).catch(() => {});
      }
      overlay.dataset.phase = 'stamp';
      let printed = false;
      let closeRequested = false;
      const closeAlbum = () => {
        press = null;
        playCue('paper-turn');
        overlay.dataset.phase = 'binding';
        wait(1420, next);
      };
      press = () => {
        if (printed) closeAlbum();
        else closeRequested = true;
      };
      wait(190, () => {
        printed = true;
        overlay.dataset.phase = 'printed';
        playCue('stamp-press');
        tapFeedback();
        if (motion) {
          stopConfetti?.();
          stopConfetti = confetti(overlay);
        }
        if (closeRequested) wait(300, closeAlbum);
      });
    };
    const item = state.tickets[wordKey(book, row.id)];
    if (!ticket || !item) {
      if (stamp) wait(85, stampScene);
      else next();
      return;
    }
    const name = item.name || row.title;
    const date = dateKey(new Date(item.date)).replaceAll('-', '/');
    const serial = `№ ${String(row.id).padStart(3, '0')} · ${date}`;
    const pictureWord = item.pictureWord || row.words[0];
    const source = state.records[wordKey(book, pictureWord)]?.art || item.art || 'guide-ticket';
    replace(`<section class="arrival-ticket">
      <h1>获得新票根</h1>
      <div class="arrival-ticket-card">
        ${ticketFace({ source, label, name, serial, mark })}
        <button type="button" aria-label="${stamp ? '收下票根，打开集章册' : '收下票根，返回地图'}"></button>
      </div>
      <p>${stamp ? '轻点票根，去盖章' : '轻点收进票根收藏'}</p>
    </section><div class="arrival-pocket" aria-hidden="true">票根收藏</div>`);
    overlay.dataset.phase = 'ticket';
    const card = overlay.querySelector('.arrival-ticket-card');
    if (pictureWord && !state.records[wordKey(book, pictureWord)]) {
      wordsAt(book, row.id).then(({ byId }) => {
        const actual = byId.get(pictureWord)?.art;
        if (!actual || actual === source || !card.isConnected) return;
        const face = card.querySelector('.ticket-face');
        releaseImages(face);
        face.outerHTML = ticketFace({ source: actual, label, name, serial, mark });
        decorateImages(card);
      }).catch(() => {});
    }
    wait(85, () => {
      playCue('ticket-glint');
      if (motion) stopConfetti = confetti(overlay);
    });
    press = () => {
      press = null;
      playCue('paper-turn');
      overlay.dataset.phase = 'dropping';
      wait(motion ? 1030 + (stamp ? 0 : 180) : 0, stamp ? stampScene : next);
    };
  }

  overlay.addEventListener('click', event => {
    if (!event.target.closest('button') || !press) return;
    event.stopPropagation();
    tapFeedback();
    press();
  });
  overlay.addEventListener('cancel', event => {
    event.preventDefault();
    press?.();
  });
  overlay.showModal();
  next();
  return true;
}
