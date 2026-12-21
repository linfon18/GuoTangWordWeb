import { atlas, decorateImages, releaseImages, wordsAt } from './data.js';
import { bindAlbum } from './album-binding.js';
import { defaultMark, drawStamp, stampGlyph } from './album-mark.js';
import { celebrateChapter } from './chapter-celebration.js';
import { playArrivalExit, playArrivalShade, playStampEntrance, playStampPrint, playTicketDrop, playTicketEntrance, setupArrivalPress } from './arrival-motion.js';
import { setupJournalStock } from './journal-stock.js';
import { dateKey, state, wordKey } from './store.js';
import { playCue, tapFeedback } from './sound.js';
import { esc } from './ui.js';
import { drawTicketMark, layoutTicketPaper, ticketFace } from './tickets.js';

let stopArrival;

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
  let stopBinding;
  let stopTicketLayout;
  let ticketSizing;
  let ticketMotion;
  let printMotion;
  let pageMotion;
  let stopShade;
  let stopDrop;
  let stopExit;
  let stopPocketStock;
  let stopPress;
  let designs;
  let index = 0;
  let press;
  if (motion && awards.some(award => award.stamp)) {
    atlas().then(design => { designs = design.books; }).catch(() => {});
  }
  const replace = markup => {
    const celebration = overlay.querySelector(':scope > .study-confetti');
    celebration?.remove();
    stopPress?.();
    stopPress = undefined;
    ticketMotion?.stop();
    ticketMotion = undefined;
    printMotion?.stop();
    printMotion = undefined;
    pageMotion?.stop();
    pageMotion = undefined;
    stopDrop?.();
    stopDrop = undefined;
    stopPocketStock?.();
    stopPocketStock = undefined;
    stopTicketLayout?.();
    stopTicketLayout = undefined;
    ticketSizing?.disconnect();
    ticketSizing = undefined;
    releaseImages(overlay);
    overlay.innerHTML = markup;
    if (celebration) overlay.prepend(celebration);
    const face = overlay.querySelector('.arrival-ticket-card > .ticket-paper');
    if (face) {
      const glint = document.createElement('canvas');
      glint.className = 'arrival-glint';
      glint.setAttribute('aria-hidden', 'true');
      face.append(glint);
      const size = target => {
        target.style.height = `${Math.round(Math.fround(target.clientWidth / Math.fround(1.97)))}px`;
      };
      size(face);
      ticketSizing = new ResizeObserver(entries => entries.forEach(({ target }) => size(target)));
      ticketSizing.observe(face);
      stopTicketLayout = layoutTicketPaper(overlay);
    }
    decorateImages(overlay);
    overlay.querySelector('button')?.focus({ preventScroll: true });
    if (motion) {
      const control = overlay.querySelector('button');
      const page = overlay.querySelector('.arrival-album');
      if (control) stopPress = setupArrivalPress(overlay, control, page || control.parentElement, Boolean(page));
    }
  };
  stopArrival = () => {
    clearTimeout(timer);
    stopBinding?.();
    stopPress?.();
    stopConfetti?.();
    ticketMotion?.stop();
    printMotion?.stop();
    pageMotion?.stop();
    stopShade?.();
    stopDrop?.();
    stopExit?.();
    stopPocketStock?.();
    stopTicketLayout?.();
    ticketSizing?.disconnect();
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
    if (stopBinding) {
      stopBinding();
      stopBinding = undefined;
      replace('');
    }
    stopConfetti?.();
    stopConfetti = undefined;
    stopShade?.();
    stopShade = undefined;
    stopExit?.();
    stopExit = undefined;
    if (index === awards.length) return clearArrival();
    overlay.style.removeProperty('opacity');
    if (motion) overlay.style.setProperty('--arrival-shade', '0');
    const { book, row, ticket, stamp } = awards[index++];
    const label = catalog.find(item => item.id === book)?.label || book;
    const mark = `${book.toUpperCase()} · ${String(row.id).padStart(2, '0')}`;
    const firstId = row.words[0];
    let glyph = stampGlyph(row, state.records[wordKey(book, firstId)]);
    const stampScene = () => {
      replace(`<button type="button" class="arrival-album" aria-label="已盖章，返回地图">
        <span>${esc(label)} · 旅行集章册</span>
        <span class="arrival-print" aria-hidden="true">
          <span class="arrival-mark"><canvas></canvas>${motion ? '<canvas class="arrival-rays"></canvas>' : ''}</span>
          <small>${esc(mark)}</small>
        </span>
        <strong>${esc(row.title)}</strong><span>已盖章 · 返回地图</span></button>`);
      const canvas = overlay.querySelector('.arrival-mark canvas');
      const paint = token => drawStamp(canvas, token, {
        size: Math.round(104 * Math.min(devicePixelRatio || 1, 3)), ink: [32, 87, 112]
      });
      paint(glyph || defaultMark);
      if (!glyph) {
        wordsAt(book, row.id).then(({ byId }) => {
          glyph = stampGlyph(row, byId.get(firstId));
          if (glyph && canvas.isConnected) paint(glyph);
        }).catch(() => {});
      }
      overlay.dataset.phase = 'stamp';
      if (motion) pageMotion = playStampEntrance(overlay);
      let printed = false;
      let closeRequested = false;
      const closeAlbum = () => {
        press = null;
        playCue('paper-turn');
        if (!motion) return next();
        const collected = Object.keys(state.stations).filter(key => key.startsWith(`${book}/`)).length;
        pageMotion?.stop();
        printMotion?.cancelPage();
        stopPress?.();
        stopPress = undefined;
        overlay.dataset.phase = 'binding';
        stopBinding = bindAlbum(overlay, { book, label, collected, design: designs?.[book] }, next);
      };
      press = () => {
        if (printed) closeAlbum();
        else closeRequested = true;
      };
      wait(190, () => {
        printed = true;
        const page = overlay.querySelector('.arrival-album');
        const fromScale = pageMotion?.cancelScale() ?? (parseFloat(getComputedStyle(page).scale) || 1);
        overlay.dataset.phase = 'printed';
        playCue('stamp-press');
        tapFeedback();
        if (motion) {
          printMotion = playStampPrint(overlay, fromScale);
          stopConfetti?.();
          stopConfetti = celebrateChapter(overlay, true);
        }
        if (closeRequested) wait(300, closeAlbum);
      });
    };
    const item = state.tickets[wordKey(book, row.id)];
    if (!ticket || !item) {
      if (stamp) wait(85, () => {
        if (motion) stopShade = playArrivalShade(overlay, 210);
        stampScene();
      });
      else next();
      return;
    }
    const name = item.name || row.title;
    const date = dateKey(new Date(item.date)).replaceAll('-', '/');
    const serial = `№ ${String(row.id).padStart(3, '0')} · ${date}`;
    const pictureWord = item.pictureWord || firstId;
    const source = state.records[wordKey(book, pictureWord)]?.art || item.art || 'guide-ticket';
    replace(`<section class="arrival-ticket">
      <h1>获得新票根</h1>
      <div class="arrival-ticket-card">
        ${ticketFace({ source, label, name, serial, mark, glyph: glyph || defaultMark, paper: true })}
        <button type="button" aria-label="${stamp ? '收下票根，打开集章册' : '收下票根，返回地图'}"></button>
      </div>
      <p>${stamp ? '轻点票根，去盖章' : '轻点收进票根收藏'}</p>
    </section>`);
    overlay.dataset.phase = 'ticket';
    const card = overlay.querySelector('.arrival-ticket-card');
    drawTicketMark(card, glyph || defaultMark);
    const needPicture = pictureWord && !state.records[wordKey(book, pictureWord)];
    if (!glyph || needPicture) {
      wordsAt(book, row.id).then(({ byId }) => {
        glyph ||= stampGlyph(row, byId.get(firstId));
        if (!card.isConnected) return;
        const actual = needPicture && byId.get(pictureWord)?.art;
        if (actual && actual !== source) {
          const face = card.querySelector('.ticket-face');
          releaseImages(overlay);
          const height = face.style.height;
          const glint = face.querySelector('.arrival-glint');
          face.outerHTML = ticketFace({ source: actual, label, name, serial, mark, glyph: glyph || defaultMark, paper: true });
          const replacement = card.querySelector('.ticket-face');
          replacement.style.height = height;
          if (glint) replacement.append(glint);
          ticketSizing.unobserve(face);
          ticketSizing.observe(replacement);
          decorateImages(overlay);
        }
        drawTicketMark(card, glyph || defaultMark);
      }).catch(() => {});
    }
    wait(85, () => {
      playCue('ticket-glint');
      if (motion) {
        ticketMotion = playTicketEntrance(overlay);
        stopConfetti = celebrateChapter(overlay);
      }
    });
    press = () => {
      press = null;
      playCue('paper-turn');
      clearTimeout(timer);
      if (!motion) return stamp ? stampScene() : next();
      const initial = ticketMotion?.cancelRise() || { y: 0, rotation: 0 };
      const face = overlay.querySelector('.arrival-ticket');
      const clip = document.createElement('div');
      clip.className = 'arrival-ticket-clip';
      face.before(clip);
      clip.append(face);
      overlay.insertAdjacentHTML('beforeend', `<div class="arrival-pocket-back" aria-hidden="true"></div>
        <div class="arrival-pocket" aria-hidden="true"><canvas data-journal-stock="pocket"></canvas>
          <span>票根收藏</span><i></i></div>`);
      overlay.dataset.phase = 'dropping';
      stopDrop = playTicketDrop(overlay, initial, () => {
        if (stamp) stampScene();
        else stopExit = playArrivalExit(overlay, next);
      });
      if (overlay.querySelector('.arrival-pocket')) stopPocketStock = setupJournalStock(overlay, { pixelBounds: true });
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
