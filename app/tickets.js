import { defaultMark, drawStamp, stampGlyph } from './album-mark.js';
import { allWords, decorateImages, groups, json, releaseImages, wordPhonetic, wordsAt } from './data.js';
import { bookmarkedTerms, dateKey, familiarityKey, state } from './store.js';
import { offeredThanks, thanksDesign } from './thanks.js';
import { lightPicker, portraitMap } from './travel.js';
import { art, button, dialog, drawArt, empty, enc, esc, glassBack, icon, link, loadArt, paperBookmark, showDialog } from './ui.js';

const filedDate = ticket => new Date(ticket.date).getTime() || 0;

export function collectedTickets() {
  const tickets = [];
  const letters = new Map();
  for (const entry of Object.entries(state.tickets)) {
    const [, ticket] = entry;
    if (ticket.book !== 'thanks') {
      tickets.push(entry);
      continue;
    }
    const { group } = thanksDesign(ticket.souvenir);
    const previous = letters.get(group)?.[1];
    if (!previous || (ticket.pinned && !previous.pinned) ||
        (Boolean(ticket.pinned) === Boolean(previous.pinned) && filedDate(ticket) < filedDate(previous))) {
      letters.set(group, entry);
    }
  }
  return [...letters.values(), ...tickets].sort(([, a], [, b]) => filedDate(b) - filedDate(a));
}

async function ticketWords(ticket, { chapter, archived = false, full = false } = {}) {
  const station = ticket.destination || ticket.id;
  let stations = [];
  if (!archived) {
    stations = chapter?.shards ? [chapter] : await groups(ticket.book, { includeRemoved: true }).catch(() => []);
  }
  const details = stations.length ? await wordsAt(ticket.book, station, stations).catch(() => null) : null;
  const wordIDs = ticket.wordIDs || details?.group.words || [];
  const firstID = ticket.androidArchive ? ticket.androidArchive.firstWord : wordIDs[0];
  const recoveredIDs = full ? ticket.recovered || [] : [];
  const byId = details?.byId || new Map();
  const needed = [ticket.pictureWord, firstID, ...(full ? wordIDs : []), ...recoveredIDs].filter(Boolean);
  if (needed.some(id => !byId.has(id))) {
    const vocabulary = await allWords(ticket.book, { includeRemoved: true }).catch(() => []);
    for (const word of vocabulary) byId.set(word.id, word);
    if (ticket.book === 'custom') {
      for (const word of vocabulary) {
        if (word.sourceId && !byId.has(word.sourceId)) byId.set(word.sourceId, word);
      }
    }
  }
  const first = byId.get(firstID);
  return { chapter: details?.group || chapter, byId, wordIDs, first, picture: byId.get(ticket.pictureWord) || first };
}

export async function ticketWidgetFace([key, ticket], books) {
  if (ticket.book === 'thanks') {
    const { name, serial, source } = thanksDesign(ticket.souvenir);
    return { name, source, caption: `感谢来信  |  ${serial}`, meaning: '旅行手帐 · 感谢收藏', stamp: '\u{1f48c}' };
  }
  const archived = key !== `${ticket.book}/${ticket.id}`;
  const label = books.find(book => book.id === ticket.book)?.label || '我的词书';
  const { chapter, first, picture } = await ticketWords(ticket, { archived });
  return {
    name: ticket.name || chapter?.ticket || ticket.title || '旅行票根',
    source: picture?.art || picture?.id || ticket.art || chapter?.art || `jacket-${ticket.book}`,
    caption: `${label}  |  # ${String(ticket.id).padStart(3, '0')}`,
    meaning: [picture?.term || ticket.term, picture?.meaning || ticket.meaning].filter(Boolean).join('  '),
    stamp: archived ? '\u2726' : (chapter && stampGlyph(chapter, first)) || defaultMark
  };
}

export function fileLegacyTicket(ticket) {
  const prefix = `android/${ticket.book}/`;
  const matchesWords = existing => {
    const useNativeIDs = existing.androidArchive?.wordIDs && ticket.androidArchive?.wordIDs;
    const incoming = useNativeIDs ? ticket.androidArchive.wordIDs : ticket.wordIDs;
    const filed = useNativeIDs ? existing.androidArchive.wordIDs : existing.wordIDs;
    return JSON.stringify(filed) === JSON.stringify(incoming);
  };
  if (Object.entries(state.tickets).some(([key, existing]) =>
    key.startsWith(prefix) && existing.name === ticket.name && matchesWords(existing))) return;
  let index = 0;
  while (Object.hasOwn(state.tickets, prefix + index)) index++;
  state.tickets[prefix + index] = { ...ticket, date: new Date().toISOString() };
}

export function featuredTickets(tickets = collectedTickets()) {
  const pinned = tickets.filter(([, ticket]) => ticket.pinned).sort(([, a], [, b]) => a.pinned - b.pinned);
  return [...pinned, ...tickets.filter(([, ticket]) => !ticket.pinned)].slice(0, 3);
}

export const ticketListRoute = category => `journal/tickets${category ? `/${enc(category)}` : ''}`;
const ticketInk = [34, 87, 106];

function ticketMeasurements(height) {
  const scale = Math.min(1.18, Math.round(height) / 183);
  const scaled = (size, minimum = 0) => Math.max(minimum, Math.round(size * scale));
  const lineHeight = size => size + (size >= 28 ? 7 : size >= 17 ? 5 : size >= 12 ? 4 : 2);
  const label = scaled(12, 9);
  const title = scaled(24, 13);
  const serial = scaled(10, 8);
  const mark = scaled(8, 6);
  return {
    inset: scaled(17, 6), top: scaled(12, 5),
    label, 'label-line': lineHeight(label), 'label-icon': scaled(14, 9),
    title, 'title-line': lineHeight(title), serial, 'serial-line': lineHeight(serial),
    'text-right': scaled(77), 'stamp-width': scaled(58, 34), 'stamp-height': scaled(48, 26),
    'stamp-bottom': scaled(13, 7), 'stamp-art': scaled(31), mark, 'mark-line': lineHeight(mark),
    'motif-width': scaled(41, 20), 'motif-height': scaled(42, 20),
    'motif-bottom': scaled(12, 6), 'motif-art': scaled(25, 12), 'motif-inset': scaled(3, 1)
  };
}

export function layoutTicketPaper(root) {
  const faces = [...root.querySelectorAll('.ticket-paper')];
  if (!faces.length) return;
  const measured = new WeakMap();
  const layout = (face, height) => {
    height = Math.round(height);
    if (!face.isConnected || height <= 0) return;
    if (measured.get(face) === height) return;
    measured.set(face, height);
    const metrics = ticketMeasurements(height);
    for (const [name, value] of Object.entries(metrics)) face.style.setProperty(`--ticket-${name}`, `${value}px`);
    face.style.setProperty('--ticket-title-weight', metrics.title >= 28 ? '850' : '700');
    const density = Math.min(devicePixelRatio || 1, 3);
    const stamp = face.querySelector('.ticket-face-stamp canvas');
    const size = Math.round(metrics['stamp-art'] * density);
    if (stamp?.dataset.glyph && stamp.width !== size) drawStamp(stamp, stamp.dataset.glyph, { size, ink: ticketInk });
    const motif = face.querySelector('.ticket-thanks-motif canvas');
    if (motif && motif.width !== Math.round(metrics['motif-art'] * density)) {
      drawThanksMotif(motif, motif.dataset.motif, metrics['motif-art']);
    }
  };
  const observer = new ResizeObserver(entries => {
    for (const { target, contentRect } of entries) layout(target, contentRect.height);
  });
  const watch = face => { layout(face, face.clientHeight); observer.observe(face); };
  const visit = (node, action) => {
    if (!(node instanceof Element)) return;
    if (node.matches('.ticket-paper')) action(node);
    node.querySelectorAll('.ticket-paper').forEach(action);
  };
  const heights = faces.map(face => face.clientHeight);
  faces.forEach((face, index) => { layout(face, heights[index]); observer.observe(face); });
  // Lazy cabinet rows replace their ticket face after resolving the archived word.
  const changes = new MutationObserver(records => {
    for (const record of records) {
      for (const node of record.removedNodes) visit(node, face => observer.unobserve(face));
      for (const node of record.addedNodes) visit(node, watch);
    }
  });
  changes.observe(root, { childList: true, subtree: true });
  return () => { changes.disconnect(); observer.disconnect(); };
}

export function drawTicketMark(root, glyph) {
  const canvas = root.querySelector('.ticket-face-stamp canvas');
  if (canvas && glyph) {
    canvas.dataset.glyph = glyph;
    drawStamp(canvas, glyph, { size: Math.round((canvas.clientHeight || 31) * Math.min(devicePixelRatio || 1, 3)), ink: ticketInk });
  }
  for (const motif of root.querySelectorAll('.ticket-thanks-motif canvas')) {
    drawThanksMotif(motif, motif.dataset.motif, motif.clientWidth || (motif.closest('.thanks-letter') ? 33 : 25));
  }
}

function drawThanksMotif(canvas, motif, width) {
  const size = Math.round(width * Math.min(devicePixelRatio || 1, 3));
  if (motif !== 'soda' && motif !== 'lamp') {
    drawStamp(canvas, motif, { size, ink: [255, 255, 255] });
    return;
  }
  canvas.width = canvas.height = size;
  const context = canvas.getContext('2d');
  if (!context) return;
  context.scale(size / 24, size / 24);
  const round = (x, y, width, height, radius) => {
    context.beginPath();
    if (context.roundRect) context.roundRect(x, y, width, height, radius);
    else context.rect(x, y, width, height);
    context.fill();
  };
  context.fillStyle = '#fff';
  if (motif === 'soda') {
    round(9, 2, 6, 3, 1);
    round(10, 4, 4, 4, 1);
    round(6.5, 7, 11, 15, 3.5);
    context.fillStyle = '#616161a0';
    round(8.5, 12, 7, 4, 1);
  } else {
    context.beginPath();
    context.moveTo(8, 4);
    context.lineTo(16, 4);
    context.lineTo(20, 13);
    context.lineTo(4, 13);
    context.closePath();
    context.fill();
    round(11, 12, 2, 8, 1);
    round(7, 19, 10, 2, 1);
  }
}

function thanksSeal(motif, ink) {
  return `<span class="ticket-thanks-motif" style="--seal-ink:${ink}" aria-hidden="true"><canvas data-motif="${esc(motif)}"></canvas></span>`;
}

export function ticketFace({ source, label, name, serial, mark, glyph, locked, motif, ink, full = false, paper = false }) {
  return `<div class="ticket-face${paper ? ' ticket-paper' : ''}${locked ? ' ticket-face-locked' : ''}">${source ? art(source, '', '', full) : ''}
    <span class="ticket-face-label">${icon('paper-ticket')}<span>${esc(label)}</span></span>
    <div class="ticket-face-name"><h2>${esc(name)}</h2><small>${esc(serial)}</small></div>
    ${locked ? `<span class="ticket-locked-label">${icon('lock')}未收藏</span>` : ''}
    ${motif ? thanksSeal(motif, locked ? '#6c6c6c' : ink) :
      `<div class="ticket-face-stamp" aria-hidden="true">${glyph ? '<canvas></canvas>' : icon('award')}<small>${esc(mark)}</small></div>`}
  </div>`;
}

const datedSerial = (serial, date) => `${serial}${date ? ` · ${dateKey(new Date(date)).replaceAll('-', '/')}` : ''}`;

function earnedFace([key, ticket], label = '旅行票根', chapter) {
  const date = filedDate(ticket);
  if (ticket.book === 'thanks') {
    const face = thanksDesign(ticket.souvenir);
    return { ...face, key, serial: datedSerial(face.serial, date) };
  }
  const archived = key !== `${ticket.book}/${ticket.id}`;
  return {
    key, ticket, chapter, archived, label, name: ticket.name || ticket.title || label,
    mark: `${String(ticket.book || '').toUpperCase()} · ${String(ticket.id).padStart(2, '0')}`,
    serial: datedSerial(`№ ${String(ticket.id).padStart(3, '0')}`, date),
    source: ticket.art || chapter?.art || `jacket-${ticket.book}`,
    glyph: archived ? '\u2726' : chapter ? stampGlyph(chapter) || defaultMark : defaultMark
  };
}

async function resolveFace(face, chapter = face.chapter) {
  if (!chapter && !face.ticket) return face;
  const ticket = face.ticket || { book: face.book, id: chapter.id };
  const resolved = await ticketWords(ticket, { chapter, archived: face.archived });
  const glyph = !face.archived && resolved.chapter ? stampGlyph(resolved.chapter, resolved.first) || defaultMark : face.glyph;
  return { ...face, source: resolved.picture?.art || face.source, glyph };
}

export function ticketPocket(books) {
  const tickets = collectedTickets();
  const faces = featuredTickets(tickets).map(entry =>
    earnedFace(entry, books.find(book => book.id === entry[1].book)?.label));
  const slots = faces.map((face, index) =>
    `<div class="journal-ticket-slot" data-ticket-slot="${esc(face.key)}" data-angle="${[-7, 2, 8][index]}">${ticketFace(face)}</div>`);
  return {
    faces,
    markup: `<a class="journal-pocket" href="#journal/tickets" aria-label="票根收藏">
      <div class="journal-pocket-fan" aria-hidden="true">${slots.join('') || '<p>当完全完成特定地图关卡时，才会获取到对应票根</p>'}</div>
      <div class="journal-pocket-tab"><canvas class="journal-stock" data-journal-stock="pocket" aria-hidden="true"></canvas>${icon('travel-suitcase')}<strong>票根收藏</strong><span>${tickets.length} 张  ›</span></div>
    </a>`
  };
}

export function guideTicketWidth(available) {
  const requested = Math.min(285, Math.max(120, Math.floor((document.documentElement.clientWidth - 76) * .88)));
  return Math.max(1, Math.min(requested, available));
}

export function setupTicketPocket(root, faces, { guide = false } = {}) {
  const fan = root.querySelector('.journal-pocket-fan');
  const slots = [...fan.querySelectorAll('[data-ticket-slot]')];
  let active = true;
  function layout() {
    const available = fan.clientWidth - 18;
    const width = guide
      ? guideTicketWidth(fan.clientWidth)
      : Math.max(1, Math.min(178, Math.round(available / (slots.length >= 3 ? 1.89 : 1.48))));
    const height = Math.round((guide ? width / 1.97 : 173 * width / 340));
    const stride = guide
      ? Math.min(.42 * width, Math.max(0, available - 1.07 * width) / Math.max(1, slots.length - 1))
      : Math.min(.69 * width, Math.max(0, available - 1.07 * width) / Math.max(1, slots.length - 1));
    slots.forEach((slot, index) => {
      const x = Math.round((fan.clientWidth - width) / 2 + (index - (slots.length - 1) / 2) * stride);
      const y = guide ? Math.round(92 - height / 2)
        : Math.round((index % 2 ? 90 : 94) - .14 * width - height / 2);
      Object.assign(slot.style, {
        left: `${x}px`, top: `${y}px`, width: `${width}px`, height: `${height}px`,
        transform: `rotate(${slot.dataset.angle}deg)`
      });
      slot.style.setProperty('--ticket-scale', width / 340);
    });
  }
  layout();
  const observer = slots.length && typeof ResizeObserver === 'function' ? new ResizeObserver(layout) : null;
  observer?.observe(fan);
  slots.forEach(async (slot, index) => {
    const face = faces[index];
    drawTicketMark(slot, face.glyph);
    if (!face.ticket) return;
    const updated = await resolveFace(face);
    if (!active || !slot.isConnected || (updated.source === face.source && updated.glyph === face.glyph)) return;
    releaseImages(slot);
    slot.innerHTML = ticketFace(updated);
    drawTicketMark(slot, updated.glyph);
    decorateImages(slot);
  });
  return () => {
    active = false;
    observer?.disconnect();
    for (const slot of slots) releaseImages(slot);
  };
}

export async function ticketList(books, requestedCategory) {
  const categories = [['', '全部'], ['thanks', '感谢来信'], ...books.map(book => [book.id, book.label])];
  const category = categories.some(([id]) => id === requestedCategory) ? requestedCategory : '';
  const availableBooks = books.filter(book => !category || category === book.id);
  const chapters = new Map(await Promise.all(availableBooks.map(async ({ id }) =>
    [id, await groups(id, { includeRemoved: true }).catch(() => [])])));
  const collected = collectedTickets();
  const featured = category ? [] : featuredTickets(collected);
  const featuredKeys = new Set(featured.map(([key]) => key));
  const earned = collected.filter(([key, ticket]) => !featuredKeys.has(key) && (!category || category === ticket.book));
  const labels = new Map(categories);
  const faces = [];
  const faceFor = ([key, ticket]) => {
    const chapter = chapters.get(ticket.book)?.find(row => row.id === (ticket.destination || ticket.id));
    return earnedFace([key, ticket], labels.get(ticket.book), chapter);
  };
  const row = (face, inPocket) => {
    const slot = faces.push(face) - 1;
    const markup = ticketFace({ ...face, source: inPocket ? face.source : '', full: true, paper: true });
    return `<article class="cabinet-row" data-face="${slot}">
      ${face.key ? `<a href="#journal/ticket/${enc(face.key)}${category ? `/${enc(category)}` : ''}" aria-label="${esc(face.name)}"${inPocket ? ` data-ticket-print="${esc(face.key)}"` : ''}>${markup}</a>` : markup}
      ${face.requirement ? `<p>${esc(face.requirement)}</p>` : ''}
    </article>`;
  };
  const section = (title, items, inPocket = false) => items.length
    ? `<section class="cabinet-section${inPocket ? ' cabinet-featured' : ''}">${!category && title ? `<h2>${inPocket ? `${icon('inbox')} ` : ''}${esc(title)}</h2>` : ''}<div>${items.map(face => row(face, inPocket)).join('')}</div></section>`
    : '';
  let content = section(collected.some(([, ticket]) => ticket.pinned) ? '首页票根' : '最近收藏', featured.map(faceFor), true);
  content += section('其余收藏', earned.map(faceFor));
  if (!category || category === 'thanks') {
    const claimed = new Set(collected.filter(([, ticket]) => ticket.book === 'thanks')
      .map(([, ticket]) => thanksDesign(ticket.souvenir).group));
    const locked = offeredThanks.filter(face => !claimed.has(face.group));
    content += section('感谢来信', locked.map(face => ({ ...face, locked: true })));
  }
  for (const book of availableBooks) {
    content += section(book.label, chapters.get(book.id).filter(chapter => !Object.hasOwn(state.tickets, `${book.id}/${chapter.id}`)).map(chapter => ({
      book: book.id, chapter, locked: true, label: book.label, name: chapter.ticket,
      serial: `№ ${String(chapter.id).padStart(3, '0')}`, mark: `${book.id.toUpperCase()} · ${String(chapter.id).padStart(2, '0')}`,
      source: chapter.art || `jacket-${book.id}`, glyph: stampGlyph(chapter) || defaultMark,
      requirement: `需完全完成${book.label}第${chapter.id}关 · ${chapter.title}`
    })));
  }
  return {
    faces,
    markup: `<section class="ticket-cabinet">
      <div class="cabinet-back">${glassBack('journal', '返回旅行手帐')}</div>
      <header><h1>票根收藏</h1>
        ${collected.length ? '' : '<p>当完全完成特定地图关卡时，才会获取到对应票根</p>'}
        <nav class="cabinet-categories" aria-label="票根分类">${categories.map(([id, label]) =>
          `<a href="#${esc(ticketListRoute(id))}"${id === category ? ' aria-current="page"' : ''}>${esc(label)}</a>`).join('')}</nav>
      </header>
      ${content || '<p class="cabinet-empty">这本词书还没有站点。</p>'}
    </section>`
  };
}

export function setupTicketList(root, faces, { rememberScroll, pocketPreview }) {
  const cabinet = root.querySelector('.ticket-cabinet');
  const rows = root.querySelectorAll('.cabinet-row');
  const hydrated = new Set();
  const animations = new Set();
  let revealObserver;
  let revealTimer;
  let active = true;
  if (pocketPreview) cabinet.dataset.pocketPreview = '';
  async function paint(row) {
    hydrated.add(row);
    const face = faces[row.dataset.face];
    const updated = await resolveFace(face);
    if (!active || !row.isConnected) return;
    const print = row.querySelector('[data-ticket-print]');
    if (print && updated.source === face.source && updated.glyph === face.glyph) return;
    releaseImages(row);
    row.querySelector('.ticket-face').outerHTML = ticketFace({ ...updated, full: true, paper: true });
    drawTicketMark(row, updated.glyph);
    decorateImages(row);
  }
  const observer = 'IntersectionObserver' in window ? new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      observer.unobserve(entry.target);
      paint(entry.target);
    }
  }, { rootMargin: '210px' }) : null;
  for (const row of rows) {
    if (row.querySelector('[data-ticket-print]')) drawTicketMark(row, faces[row.dataset.face].glyph);
    if (observer) observer.observe(row);
    else paint(row);
  }
  const selected = root.querySelector('.cabinet-categories [aria-current]');
  if (selected) selected.parentElement.scrollLeft = Math.max(0, selected.offsetLeft - 30);
  const onOpen = event => {
    if (event.target.closest('.cabinet-row a')) rememberScroll();
  };
  cabinet.addEventListener('click', onOpen);
  function reveal(fromPocket = false) {
    if (!active) return;
    if (state.settings.reduceMotion || matchMedia('(prefers-reduced-motion: reduce)').matches ||
        !cabinet.animate || !('IntersectionObserver' in window)) {
      delete cabinet.dataset.pocketPreview;
      return;
    }
    const deadline = performance.now() + 360;
    const back = cabinet.querySelector('.cabinet-back');
    const top = portraitMap.matches ? Math.max(0, back.getBoundingClientRect().bottom) : 0;
    revealObserver = new IntersectionObserver(entries => {
      if (!active) return;
      for (const entry of entries) {
        if (!entry.isIntersecting || entry.time > deadline) continue;
        revealObserver.unobserve(entry.target);
        const animation = entry.target.animate([{ opacity: 0 }, { opacity: 1 }], {
          duration: 280, easing: 'cubic-bezier(.22, .68, .25, 1)'
        });
        animations.add(animation);
        animation.finished.then(() => animations.delete(animation), () => animations.delete(animation));
      }
      delete cabinet.dataset.pocketPreview;
    }, { rootMargin: `-${top}px 0px 0px` });
    for (const item of cabinet.querySelectorAll('.cabinet-section > h2, .cabinet-row, .cabinet-empty')) {
      if (!fromPocket || !item.closest('.cabinet-featured')) revealObserver.observe(item);
    }
    revealTimer = setTimeout(() => {
      revealObserver.disconnect();
      delete cabinet.dataset.pocketPreview;
    }, 360);
  }
  function stop() {
    active = false;
    clearTimeout(revealTimer);
    revealObserver?.disconnect();
    for (const animation of animations) animation.cancel();
    animations.clear();
    observer?.disconnect();
    cabinet.removeEventListener('click', onOpen);
    for (const row of hydrated) releaseImages(row);
    hydrated.clear();
  }
  return { reveal, stop };
}

function thanksView(key, ticket, returnRoute) {
  const design = thanksDesign(ticket.souvenir);
  const date = filedDate(ticket);
  const face = { ...design, serial: datedSerial(design.serial, date) };
  const letterDay = dateKey(new Date(date));
  const letterDate = letterDay.split('-').map(Number);
  return {
    ...face, key, ticket, illustrations: [],
    markup: `<section class="ticket-detail-view">
      <header class="check-in-header">${glassBack(returnRoute)}<h1>果糖的感谢信</h1></header>
      <div class="ticket-detail-preview">
        ${ticketFace({ ...face, full: true, paper: true })}
        <div class="ticket-detail-actions">${button('保存票根', 'save-ticket', 'paper-save', 'btn ticket-action ticket-action-save')}</div>
      </div>
      <div class="ticket-detail-content">
        <section class="thanks-letter" style="--seal-ink:${face.ink}">
          <svg class="thanks-letter-outline" aria-hidden="true"><rect x=".5" y=".5" rx="14.5"/></svg>
          <header><span>${icon('paper-mail')} 果糖的感谢信</span>
            <time datetime="${letterDay}">${letterDate[0]}年${letterDate[1]}月${letterDate[2]}日</time></header>
          <div class="thanks-letter-heading">${thanksSeal(face.motif, face.ink)}<div><h2>${esc(face.name)}</h2><small>感谢票  ${esc(design.serial)}</small></div></div>
          <p><strong>亲爱的小旅人，</strong></p>
          <p>${esc(face.message)} 谢谢你支持免费的学习软件。</p>
          <p class="thanks-letter-signature"><strong>果糖</strong></p>
        </section>
        <div class="ticket-detail-actions">${button(ticket.pinned ? '取消首页固定' : '设为首页票根', 'pin-ticket', 'paper-pin', 'btn ticket-action ticket-action-pin')}</div>
      </div>
    </section>`
  };
}

export async function ticketView(key, books, returnRoute = ticketListRoute('')) {
  const ticket = Object.hasOwn(state.tickets, key) ? state.tickets[key] : null;
  if (!ticket) return { markup: empty('ticket', '没有找到这张票根', link('返回票根收藏', returnRoute, 'arrow-left')) };
  if (ticket.book === 'thanks') return thanksView(key, ticket, returnRoute);
  const book = books.find(book => book.id === ticket.book);
  const archived = key !== `${ticket.book}/${ticket.id}`;
  const [{ chapter, byId, wordIDs, first, picture: word }, phonetics] = await Promise.all([
    ticketWords(ticket, { archived, full: true }),
    state.settings.phonetics !== false ? json('data/widget-phonetics.json').catch(() => ({})) : {}
  ]);
  const recoveredIDs = ticket.recovered || [];
  const words = wordIDs.map(id => byId.get(id)).filter(Boolean);
  const recovered = recoveredIDs.map(id => byId.get(id)).filter(Boolean);
  const illustrations = words.filter(word => word.art);
  const source = word?.art || ticket.art || chapter?.art || `jacket-${ticket.book}`;
  const label = book?.label || '旅行票根';
  const name = ticket.name || ticket.title || label;
  const date = new Date(ticket.date);
  const serial = `№ ${String(ticket.id).padStart(3, '0')}${Number.isFinite(date.valueOf()) ? ` · ${dateKey(date).replaceAll('-', '/')}` : ''}`;
  const mark = `${String(ticket.book).toUpperCase()} · ${String(ticket.id).padStart(2, '0')}`;
  const glyph = archived ? '\u2726'
    : chapter && Number(ticket.id) > 0
    ? stampGlyph(chapter, first) || defaultMark
    : '';
  const ipa = word && wordPhonetic(phonetics, word);
  return {
    key, ticket, label, name, serial, mark, glyph, source, illustrations, byId, phonetics, selectedArt: word?.id,
    markup: `<section class="ticket-detail-view">
      <header class="check-in-header">${glassBack(returnRoute)}<h1>票根详情</h1></header>
      <div class="ticket-detail-preview">
        ${ticketFace({ source, label, name, serial, mark, glyph, full: true, paper: true })}
        <div class="ticket-detail-actions">
          ${illustrations.length ? button('换票面', 'ticket-picker', 'paper-picture', 'btn ticket-action ticket-action-picture') : ''}
          ${button('保存票根', 'save-ticket', 'paper-save', 'btn ticket-action ticket-action-save')}
        </div>
      </div>
      <div class="ticket-detail-content">
        ${word ? `<section class="ticket-note">
          <header><h2>${icon('paper-ticket')} 票背词记</h2>
            ${button('听例句', `speak/${ticket.book}/${enc(word.id)}/example`, 'paper-speaker', 'ticket-listen')}</header>
          <h3 lang="en">${esc(word.term)} ${ipa ? `<small>/${esc(ipa)}/</small>` : ''}</h3>
          <p>${esc([word.pos, word.meaning].filter(Boolean).join(' '))}</p>
          <div class="ticket-example"><strong lang="en">${esc(word.example)}</strong><p>${esc(word.translation)}</p></div>
        </section>` : ''}
        ${recoveredIDs.length ? `<section class="ticket-recovered">
          <h2>这次重新记住了</h2>
          ${recovered.map(word => recoveredRow(word, ticket.book, phonetics)).join('')}
        </section>` : ''}
        <div class="ticket-detail-actions">${button(ticket.pinned ? '取消首页固定' : '设为首页票根', 'pin-ticket', 'paper-pin', 'btn ticket-action ticket-action-pin')}</div>
      </div>
    </section>`
  };
}

function recoveredRow(word, book, phonetics) {
  const id = `${book}/${enc(word.id)}`;
  const ipa = wordPhonetic(phonetics, word);
  const saved = bookmarkedTerms().has(familiarityKey(word));
  return `<article class="ticket-recovered-row">
    ${lightPicker(word, book, undefined, true)}
    <button class="ticket-recovered-word" type="button" data-action="word/${esc(id)}" aria-label="查看 ${esc(word.term)}">
      <span><strong lang="en">${esc(word.term)}</strong>${ipa ? `<small lang="en">/${esc(ipa)}/</small>` : ''}</span>
      <span>${esc(word.meaning)}</span>
    </button>
    ${paperBookmark(`save/${id}`, saved)}
  </article>`;
}

export function showTicketPicker(detail) {
  showDialog('挑选票面插画', `<div class="ticket-picker check-in-art-grid">${detail.illustrations.map(word => {
    const selected = word.id === detail.selectedArt;
    const ipa = wordPhonetic(detail.phonetics, word);
    return `<button type="button" data-action="ticket-art/${esc(enc(word.id))}" aria-pressed="${selected}">
      <span class="check-in-art-preview">${art(word.art)}${selected ? icon('check') : ''}</span>
      <strong lang="en">${esc(word.term)}</strong>${ipa ? `<span class="phonetic" lang="en">/${esc(ipa)}/</span>` : ''}</button>`;
  }).join('')}</div>`);
  dialog.dataset.view = 'ticket-picker';
  const heading = dialog.querySelector('h2');
  heading.id = 'ticket-picker-title';
  dialog.setAttribute('aria-labelledby', heading.id);
  dialog.querySelector('header button').outerHTML = button('完成', 'close', '', 'check-in-original');
  decorateImages(dialog);
}

function roundedTicketRect(context, x, y, width, height, radius) {
  const right = x + width;
  const bottom = y + height;
  context.moveTo(x + radius, y);
  context.arcTo(right, y, right, bottom, radius);
  context.arcTo(right, bottom, x, bottom, radius);
  context.arcTo(x, bottom, x, y, radius);
  context.arcTo(x, y, right, y, radius);
  context.closePath();
}

function printTicketText(context, node, text, left, top, width, height, ellipsis = false, align = 'start') {
  const style = getComputedStyle(node);
  context.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
  context.fillStyle = style.color;
  if (ellipsis && context.measureText(text).width > width) {
    const letters = Array.from(text);
    let low = 0;
    let high = letters.length;
    while (low < high) {
      const middle = Math.ceil((low + high) / 2);
      if (context.measureText(`${letters.slice(0, middle).join('')}…`).width <= width) low = middle;
      else high = middle - 1;
    }
    text = `${letters.slice(0, low).join('')}…`;
  }
  const { fontBoundingBoxAscent: ascent, fontBoundingBoxDescent: descent } = context.measureText(text);
  const baseline = Number.isFinite(ascent + descent) ? (height + ascent - descent) / 2 : height * .8;
  context.save();
  context.beginPath();
  context.rect(left, top, width, height);
  context.clip();
  context.textAlign = align;
  context.fillText(text, left + (align === 'center' ? width / 2 : 0), top + baseline);
  context.restore();
}

export async function printTicket(ticket, face) {
  const image = await loadArt(ticket.source, true).catch(() => null);
  if (!face.isConnected) return null;
  const { width, height } = face.getBoundingClientRect();
  if (!width || !height) return null;
  const canvas = document.createElement('canvas');
  const density = window.devicePixelRatio || 1;
  canvas.width = Math.round(width * density);
  canvas.height = Math.round(height * density);
  const context = canvas.getContext('2d');
  context.scale(canvas.width / width, canvas.height / height);
  context.fillStyle = getComputedStyle(document.documentElement).colorScheme === 'dark' ? '#000' : '#fff';
  context.fillRect(0, 0, width, height);
  const unit = width / 360;
  const notch = 8 * unit;
  context.beginPath();
  roundedTicketRect(context, 0, 0, width, height, 12 * unit);
  for (const x of [0, width]) {
    context.moveTo(x + notch, height / 2);
    context.arc(x, height / 2, notch, 0, 2 * Math.PI);
  }
  context.clip('evenodd');
  context.fillStyle = '#213a40';
  context.fillRect(0, 0, width, height);
  drawArt(context, image, 0, 0, width, height);
  const shade = context.createLinearGradient(0, 0, 0, height);
  shade.addColorStop(0, '#00000016');
  shade.addColorStop(.5, '#0000000a');
  shade.addColorStop(1, '#000000cb');
  context.fillStyle = shade;
  context.fillRect(0, 0, width, height);
  const metrics = ticketMeasurements(height);
  const label = face.querySelector('.ticket-face-label');
  const labelBounds = label.getBoundingClientRect();
  const bounds = face.getBoundingClientRect();
  const labelX = labelBounds.left - bounds.left;
  const labelY = labelBounds.top - bounds.top;
  context.fillStyle = '#0009';
  context.beginPath();
  roundedTicketRect(context, labelX, labelY, labelBounds.width, labelBounds.height, 12);
  context.fill();
  const labelIcon = label.querySelector('svg').getBoundingClientRect();
  context.save();
  context.translate(labelIcon.left - bounds.left, labelIcon.top - bounds.top);
  context.scale(labelIcon.width / 24, labelIcon.height / 24);
  context.strokeStyle = '#fff';
  context.lineWidth = 2.35;
  context.lineJoin = context.lineCap = 'round';
  context.stroke(new Path2D('M6 4H18L22 8V16L18 20H6L2 16V8L6 4'));
  context.strokeRect(7, 8, 10, 8);
  context.restore();
  for (const [selector, text, ellipsis] of [
    ['.ticket-face-label > span', ticket.label, false],
    ['.ticket-face-name h2', ticket.name, true],
    ['.ticket-face-name > small', ticket.serial, false]
  ]) {
    const node = face.querySelector(selector);
    const rect = node.getBoundingClientRect();
    printTicketText(context, node, text, rect.left - bounds.left, rect.top - bounds.top, rect.width, rect.height, ellipsis);
  }
  context.save();
  printTicketStamp(context, ticket, width, height, metrics, face);
  context.restore();
  context.strokeStyle = '#ffffff72';
  context.lineWidth = Math.max(1 / density, .75 * unit);
  const inset = 5 * unit;
  context.beginPath();
  roundedTicketRect(context, inset, inset, width - 2 * inset, height - 2 * inset, 10 * unit);
  context.stroke();
  return new Promise(resolve => canvas.toBlob(resolve));
}

function printTicketStamp(context, ticket, width, height, metrics, face) {
  if (ticket.motif) {
    const motif = document.createElement('canvas');
    const motifSize = metrics['motif-art'];
    const motifWidth = metrics['motif-width'];
    const motifHeight = metrics['motif-height'];
    drawThanksMotif(motif, ticket.motif, motifSize);
    context.translate(width - metrics.inset - motifWidth / 2, height - metrics['motif-bottom'] - motifHeight / 2);
    context.fillStyle = ticket.ink;
    context.beginPath();
    context.ellipse(0, 0, motifWidth / 2, motifHeight / 2, 0, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = '#fffc';
    context.setLineDash([2, 2]);
    context.beginPath();
    context.ellipse(0, 0, motifWidth / 2 - metrics['motif-inset'], motifHeight / 2 - metrics['motif-inset'], 0, 0, Math.PI * 2);
    context.stroke();
    context.drawImage(motif, -motifSize / 2, -motifSize / 2, motifSize, motifSize);
    return;
  }
  const stampWidth = metrics['stamp-width'];
  const stampHeight = metrics['stamp-height'];
  context.translate(width - metrics.inset - stampWidth / 2, height - metrics['stamp-bottom'] - stampHeight / 2);
  context.rotate(-8 * Math.PI / 180);
  context.textAlign = 'center';
  if (ticket.glyph) {
    const stamp = face.querySelector('.ticket-face-stamp canvas');
    const artSize = metrics['stamp-art'];
    const markHeight = metrics['mark-line'];
    context.fillStyle = '#fff4d8';
    context.beginPath();
    roundedTicketRect(context, -stampWidth / 2, -stampHeight / 2, stampWidth, stampHeight, 7);
    context.fill();
    if (stamp) context.drawImage(stamp, -artSize / 2, -(artSize + markHeight) / 2, artSize, artSize);
    context.textAlign = 'start';
    const mark = face.querySelector('.ticket-face-stamp small');
    printTicketText(context, mark, ticket.mark, -stampWidth / 2, (artSize - markHeight) / 2, stampWidth, markHeight, false, 'center');
  } else {
    context.fillStyle = '#fff3d8';
    context.fillRect(-29, -24, 58, 48);
    context.strokeStyle = '#23406a';
    context.strokeRect(-25, -20, 50, 40);
    context.fillStyle = '#23406a';
    context.font = '700 12px sans-serif';
    context.fillText('旅行', 0, -2, 42);
    context.font = '700 8px monospace';
    context.fillText(ticket.mark, 0, 13, 45);
  }
}
