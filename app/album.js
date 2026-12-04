import { coverGlyph, defaultMark, drawStamp, stampGlyph } from './album-mark.js';
import { decorateImages, json, releaseImages, wordPhonetic, wordsAt } from './data.js';
import { tapFeedback } from './sound.js';
import { dateKey, restore, state, wordKey } from './store.js';
import { art, dialog, esc, icon, showDialog, toast } from './ui.js';

const gold = [247, 214, 155];
const number = id => String(id).padStart(2, '0');
const albumColor = design => /^[a-f\d]{6}$/i.test(design?.color) ? `#${design.color}` : '#214d68';

export function albumView(book, design, stations) {
  const total = stations.filter(row => state.stations[wordKey(book.id, row.id)]).length;
  return `<section class="album-view" style="--album:${albumColor(design)}" aria-label="旅行集章册">
    <header class="album-actions">
      <a class="icon-btn" href="#journal" aria-label="返回旅行手帐">${icon('arrow-left')}</a>
      <button type="button" data-album="filter" aria-pressed="false">只看已收集</button>
      <button type="button" data-album="filter" class="album-emblem" aria-label="筛选已收集印章" aria-pressed="false"><canvas aria-hidden="true"></canvas></button>
    </header>
    <div class="album-volume">
      <header class="album-heading">
        <canvas aria-hidden="true"></canvas>
        <div><span>${esc(book.label)} · 集章册</span><h1>${esc(book.title || book.label)}</h1></div>
        <strong>${total} / ${stations.length}</strong>
      </header>
      <div class="album-pager"></div>
      <nav class="album-pagination" aria-label="集章册页码">
        <button type="button" data-album="prev" aria-label="上一页">${icon('chevron-left')}</button>
        <button type="button" data-album="pages" aria-label="选择页码"></button>
        <button type="button" data-album="next" aria-label="下一页">${icon('chevron-right')}</button>
      </nav>
    </div>
  </section>`;
}

export function setupAlbum(root, book, design, stations) {
  const view = root.querySelector('.album-view');
  const pager = view.querySelector('.album-pager');
  const pageButton = view.querySelector('[data-album="pages"]');
  const prev = view.querySelector('[data-album="prev"]');
  const next = view.querySelector('[data-album="next"]');
  const filters = Array.from(view.querySelectorAll('[data-album="filter"]'));
  const controller = new AbortController();
  const { signal } = controller;
  const code = design?.code || book.id.toUpperCase();
  const color = albumColor(design).slice(1);
  const ink = [0, 2, 4].map(offset => parseInt(color.slice(offset, offset + 2), 16));
  const ratio = Math.min(devicePixelRatio || 1, 3);
  const reducedMotion = () => state.settings.reduceMotion || matchMedia('(prefers-reduced-motion: reduce)').matches;
  const drawn = (canvas, glyph, size, color) => drawStamp(canvas, glyph, { ink: color, size: Math.round(size * ratio) });
  const stamped = row => Boolean(state.stations[wordKey(book.id, row.id)]);
  const loads = new Map();
  let page = 0;
  let pages;
  let earnedOnly = false;
  let transition;
  let gesture;
  let suppressClick = false;
  let dialogType;

  drawn(view.querySelector('.album-heading canvas'), coverGlyph(book.id), 41, gold);
  drawn(view.querySelector('.album-emblem canvas'), coverGlyph(book.id), 19, ink);

  function station(row) {
    if (!loads.has(row.id)) {
      const pending = wordsAt(book.id, row.id, stations).catch(() => {
        loads.delete(row.id);
        return null;
      });
      loads.set(row.id, pending);
    }
    return loads.get(row.id);
  }

  function turn(target, animate = true) {
    if (target < 0 || target >= pages.length || signal.aborted) return;
    const previous = page;
    const current = pager.querySelector('.album-leaf');
    transition?.cancel();
    transition = undefined;
    page = target;
    prev.disabled = page === 0;
    next.disabled = page === pages.length - 1;
    pageButton.disabled = pages.length < 2;
    pageButton.textContent = `${page + 1} / ${pages.length}`;
    const rows = pages[page];
    const mirrored = Array.from(book.id).reduce((value, char) => (value * 31 + char.charCodeAt(0)) % 1000003, page * 131) % 2 === 0;
    const sheet = document.createElement('section');
    sheet.className = 'album-leaf';
    sheet.dataset.count = rows.length;
    sheet.classList.toggle('mirrored', mirrored);
    sheet.classList.toggle('primary', book.id === 'primary');
    sheet.classList.toggle('three-offset', page % 3 === 0);
    sheet.innerHTML = `<small class="album-sheet-index">${esc(code)} &nbsp; / &nbsp; ${number(page + 1)}</small>
      ${rows.map((row, index) => {
        const stamp = stamped(row);
        const date = new Date(state.stations[wordKey(book.id, row.id)]);
        const label = stamp ? `${code} · ${number(row.id)}` : number(row.id);
        const side = (index % 2 === 0) === mirrored ? 'picture-first' : '';
        return `<article class="album-clipping ${side}${stamp ? ' stamped' : ''}" style="--photo-angle:${[5, -5, 3][row.id % 3]}deg">
          ${stamp ? `<button type="button" class="album-photo" aria-label="查看${esc(row.title)}插画" disabled></button>` : '<div class="album-photo"></div>'}
          <div class="album-caption">${stamp ? '<canvas aria-hidden="true"></canvas>' : ''}<strong>${esc(label)}</strong>
            <h2>${esc(row.title)}</h2><small>${stamp ? (Number.isFinite(date.valueOf()) ? dateKey(date).replaceAll('-', '.') : '') : '待盖章'}</small></div>
        </article>`;
      }).join('') || '<p class="album-empty">还没有收集到印章</p>'}`;
    if (current) releaseImages(current);
    pager.replaceChildren(sheet);
    if (current && previous !== target && animate && !reducedMotion()) {
      const outgoing = previous < target ? current : sheet;
      const incoming = previous < target ? sheet : current;
      pager.replaceChildren(incoming, outgoing);
      (outgoing === current ? outgoing : incoming).inert = true;
      const fold = [{ clipPath: 'inset(0 0 0 0)', boxShadow: 'inset 0 0 transparent' },
        { clipPath: 'inset(0 62% 0 0)', boxShadow: 'inset -36px 0 35px #65472d55', offset: .62 },
        { clipPath: 'inset(0 100% 0 0)', boxShadow: 'inset 0 0 transparent' }];
      transition = outgoing.animate(previous < target ? fold :
        [fold[2], { ...fold[1], offset: .38 }, fold[0]], { duration: 490, easing: 'cubic-bezier(.23,.68,.21,1)' });
      transition.finished.then(() => { current.remove(); transition = undefined; }).catch(() => {});
    }
    Promise.all(rows.map(station)).then(contents => {
      if (signal.aborted || !sheet.isConnected || sheet.inert) return;
      const clippings = sheet.querySelectorAll('.album-clipping');
      for (const [index, row] of rows.entries()) {
        const info = contents[index];
        const item = clippings[index];
        const word = info?.byId.get(state.albumPictures?.[wordKey(book.id, row.id)]) || info?.byId.get(row.words[0]);
        const photo = item.querySelector('.album-photo');
        const canvas = item.querySelector('canvas');
        photo.innerHTML = art(word?.art || row.art || `jacket-${book.id}`);
        if (canvas) drawn(canvas, stampGlyph(row, info?.byId.get(row.words[0])) || defaultMark, 54, ink);
        if (photo instanceof HTMLButtonElement) {
          photo.disabled = !word;
          if (word) photo.onclick = () => showPicture(row, word, info);
        }
      }
      decorateImages(sheet);
    });
  }

  function buildPages() {
    const rows = earnedOnly ? stations.filter(stamped) : stations;
    pages = [];
    let start = 0;
    do {
      const end = start + (pages.length % 3 === 1 ? 2 : 3);
      pages.push(rows.slice(start, end));
      start = end;
    } while (start < rows.length);
  }

  function open(kind, title, markup) {
    showDialog(title, markup);
    dialogType = `album-${kind}`;
    dialog.dataset.view = dialogType;
    const heading = dialog.querySelector('h2');
    heading.id = 'album-dialog-title';
    dialog.setAttribute('aria-labelledby', heading.id);
    decorateImages(dialog);
  }

  async function showPicture(row, word, info) {
    const phonetics = state.settings.phonetics === false ? {} : await json('data/widget-phonetics.json').catch(() => ({}));
    if (signal.aborted) return;
    const ipa = wordPhonetic(phonetics, word);
    open('picture', row.title, `<div class="album-preview">
      ${art(word.art, '', '', true)}
      <h3><span lang="en">${esc(word.term)}</span>${ipa ? ` <small>/${esc(ipa)}/</small>` : ''}</h3>
      <p>${esc(word.meaning)}</p>
      <button type="button" class="btn primary" data-album="change">更换本站插画</button>
    </div>`);
    dialog.querySelector('[data-album="change"]').onclick = () => {
      const choices = info.words.filter(candidate => candidate.art);
      open('picker', '本站插画', `<div class="album-picture-choices">${choices.map((candidate, index) =>
        `<button type="button" data-choice="${index}" aria-pressed="${candidate.id === word.id}">
          ${art(candidate.art)}<span lang="en">${esc(candidate.term)}</span>
        </button>`).join('')}</div>`);
      dialog.querySelector('.album-picture-choices').onclick = event => {
        const control = event.target.closest('[data-choice]');
        if (!control) return;
        const key = wordKey(book.id, row.id);
        try {
          restore({ ...state, albumPictures: { ...state.albumPictures, [key]: choices[control.dataset.choice].id } });
        } catch (error) {
          toast(error.message);
          return;
        }
        dialog.close();
        turn(page, false);
      };
    };
  }

  function go(target) {
    if (transition || target === page || target < 0 || target >= pages.length) return;
    turn(target);
  }

  view.addEventListener('click', event => {
    const action = event.target.closest('[data-album]')?.dataset.album;
    if (action === 'prev' || action === 'next') {
      tapFeedback();
      go(page + (action === 'prev' ? -1 : 1));
    } else if (action === 'filter') {
      earnedOnly = !earnedOnly;
      filters[0].textContent = earnedOnly ? '显示全部' : '只看已收集';
      for (const control of filters) control.setAttribute('aria-pressed', earnedOnly);
      buildPages();
      turn(0, false);
    } else if (action === 'pages') {
      open('pages', '选择页码', `<div class="album-page-choices">${pages.map((_, index) =>
        `<button type="button" data-page-number="${index}" ${index === page ? 'aria-current="page"' : ''}>第 ${index + 1} 页</button>`).join('')}</div>`);
      dialog.querySelector('.album-page-choices').onclick = selection => {
        const control = selection.target.closest('[data-page-number]');
        if (!control) return;
        dialog.close();
        go(Number(control.dataset.pageNumber));
      };
    }
  }, { signal });
  pager.addEventListener('pointerdown', event => {
    if (event.isPrimary && event.button === 0) {
      suppressClick = false;
      gesture = { id: event.pointerId, x: event.clientX, y: event.clientY };
    }
  }, { signal });
  pager.addEventListener('pointerup', event => {
    if (event.pointerId !== gesture?.id) return;
    const dx = event.clientX - gesture.x;
    const dy = event.clientY - gesture.y;
    gesture = undefined;
    if (Math.abs(dx) > .19 * .83 * pager.clientWidth && Math.abs(dx) > Math.abs(dy) * 1.5) {
      suppressClick = true;
      go(page + (dx < 0 ? 1 : -1));
    }
  }, { signal });
  pager.addEventListener('pointercancel', () => { gesture = undefined; }, { signal });
  pager.addEventListener('click', event => {
    if (!suppressClick || event.detail === 0) return;
    suppressClick = false;
    event.stopPropagation();
  }, { capture: true, signal });
  buildPages();
  turn(0, false);
  return () => {
    controller.abort();
    transition?.cancel();
    for (const sheet of pager.children) releaseImages(sheet);
    if (dialog.open && dialog.dataset.view === dialogType) dialog.close();
  };
}
