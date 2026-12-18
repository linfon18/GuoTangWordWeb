import { createAlbumCurl, drawAlbumPaper } from './album-curl.js';
import { coverGlyph, defaultMark, drawStamp, stampGlyph } from './album-mark.js';
import { allWords, decorateImages, json, releaseImages, wordPhonetic, wordsAt } from './data.js';
import { dateKey, restore, state, undatedStamp, wordKey } from './store.js';
import { art, dialog, esc, icon, showDialog, toast } from './ui.js';

const gold = [247, 214, 155];
const number = id => String(id).padStart(2, '0');
const albumColor = design => /^[a-f\d]{6}$/i.test(design?.color) ? `#${design.color}` : '#214d68';
const hasStamp = key => Boolean(state.stations[key] || state.tickets[key]);

export function albumView(book, design, stations) {
  const total = stations.filter(row => hasStamp(wordKey(book.id, row.id))).length;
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
  const paperObserver = new ResizeObserver(entries => {
    for (const { target } of entries) drawAlbumPaper(target);
  });
  const code = design?.code || book.id.toUpperCase();
  const color = albumColor(design).slice(1);
  const ink = [0, 2, 4].map(offset => parseInt(color.slice(offset, offset + 2), 16));
  const ratio = Math.min(devicePixelRatio || 1, 3);
  const reducedMotion = () => state.settings.reduceMotion || matchMedia('(prefers-reduced-motion: reduce)').matches;
  const drawn = (canvas, glyph, size, color) => drawStamp(canvas, glyph, { ink: color, size: Math.round(size * ratio) });
  const stamped = row => hasStamp(wordKey(book.id, row.id));
  const loads = new Map();
  let volume;
  let page = 0;
  let pages;
  let earnedOnly = false;
  let activeTurn;
  let gesture;
  let suppressClick = false;
  let dialogType;
  let restorePreview;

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

  async function pictureWord(row, info) {
    const selected = state.albumPictures?.[wordKey(book.id, row.id)];
    const first = info?.byId.get(row.words[0]);
    if (!selected) return first;
    const current = info?.byId.get(selected);
    if (current) return current;
    volume ||= allWords(book.id, { includeRemoved: true }).then(words =>
      new Map(words.map(word => [word.id, word]))).catch(() => null);
    return (await volume)?.get(selected) || first;
  }

  function syncPageNumber() {
    prev.disabled = page === 0;
    next.disabled = page === pages.length - 1;
    pageButton.disabled = pages.length < 2;
    pageButton.textContent = `${page + 1} / ${pages.length}`;
  }

  function createSheet(index) {
    const rows = pages[index];
    const mirrored = Array.from(book.id).reduce((value, char) => (value * 31 + char.charCodeAt(0)) % 1000003, index * 131) % 2 === 0;
    const sheet = document.createElement('section');
    sheet.className = 'album-leaf';
    sheet.dataset.count = rows.length;
    sheet.dataset.edition = book.id;
    sheet.classList.toggle('mirrored', mirrored);
    sheet.classList.toggle('three-offset', index % 3 === 0);
    sheet.innerHTML = `<div class="album-inner"><canvas class="album-paper" aria-hidden="true"></canvas>
      <small class="album-sheet-index">${esc(code)}   /   ${number(index + 1)}</small>
      ${rows.length ? rows.map((row, index) => {
        const stamp = stamped(row);
        const stampDate = state.stations[wordKey(book.id, row.id)];
        const date = stampDate === undatedStamp ? null : new Date(stampDate);
        const caption = stamp ? (date && Number.isFinite(date.valueOf()) ? dateKey(date).replaceAll('-', '.') : '') : '待盖章';
        const label = stamp ? `${code} · ${number(row.id)}` : number(row.id);
        const side = (index % 2 === 0) === mirrored ? 'picture-first' : '';
        return `<article class="album-clipping ${side}${stamp ? ' stamped' : ''}" style="--photo-angle:${[5, -5, 3][row.id % 3]}deg">
          ${stamp ? `<button type="button" class="album-photo" aria-label="查看${esc(row.title)}插画" disabled></button>` : '<div class="album-photo"></div>'}
          <div class="album-caption">${stamp ? '<canvas aria-hidden="true"></canvas>' : ''}<strong>${esc(label)}</strong>
            <h2>${esc(row.title)}</h2>${caption ? `<small>${caption}</small>` : ''}</div>
        </article>`;
      }).join('') : '<p class="album-empty">还没有收集到印章</p>'}</div>`;
    Promise.all(rows.map(async row => {
      const info = await station(row);
      return { info, word: await pictureWord(row, info) };
    })).then(contents => {
      if (signal.aborted || !sheet.isConnected) return;
      const clippings = sheet.querySelectorAll('.album-clipping');
      for (const [index, row] of rows.entries()) {
        const { info, word } = contents[index];
        const item = clippings[index];
        const photo = item.querySelector('.album-photo');
        const canvas = item.querySelector('canvas');
        photo.innerHTML = art(word?.art || row.art || `jacket-${book.id}`, '', '', true);
        if (canvas) drawn(canvas, stampGlyph(row, info?.byId.get(row.words[0])) || defaultMark, 54, ink);
        if (photo instanceof HTMLButtonElement) {
          photo.disabled = !word;
          if (word) photo.onclick = () => showPicture(row, word, info);
        }
      }
      decorateImages(sheet);
      sheet.dispatchEvent(new Event('album-content'));
    });
    paperObserver.observe(sheet.firstElementChild);
    return sheet;
  }

  function discardSheet(sheet) {
    paperObserver.unobserve(sheet.firstElementChild);
    releaseImages(sheet);
    const paper = sheet.querySelector('.album-paper');
    paper.width = paper.height = 0;
    sheet.remove();
  }

  function showPage(index) {
    endTurn(false);
    for (const sheet of Array.from(pager.children)) discardSheet(sheet);
    page = index;
    pager.append(createSheet(page));
    syncPageNumber();
  }

  function beginTurn(target) {
    if (activeTurn || target === page || target < 0 || target >= pages.length) return false;
    const current = pager.firstElementChild;
    const other = createSheet(target);
    const forwards = target > page;
    current.inert = other.inert = true;
    pager.prepend(other);
    const curl = reducedMotion() ? null : createAlbumCurl(pager, forwards ? current : other, forwards);
    activeTurn = { current, other, target, curl, progress: 0, direction: forwards ? -1 : 1 };
    curl?.render(0);
    return true;
  }

  function endTurn(commit) {
    if (!activeTurn) return;
    const { current, other, target, curl, timing, frame } = activeTurn;
    activeTurn = undefined;
    if (frame !== undefined) cancelAnimationFrame(frame);
    timing?.cancel();
    curl?.stop();
    const keep = commit ? other : current;
    const discard = commit ? current : other;
    discardSheet(discard);
    keep.inert = false;
    if (commit) page = target;
    syncPageNumber();
  }

  function finishTurn(commit) {
    const turn = activeTurn;
    if (!turn || turn.timing) return;
    if (!turn.curl || reducedMotion()) {
      endTurn(commit);
      return;
    }
    const start = turn.progress;
    const distance = Number(commit) - start;
    const duration = Math.max(100, Math.round(Math.abs(distance) * 490));
    const timing = new Animation(new KeyframeEffect(null, [], {
      duration, easing: 'cubic-bezier(.23,.68,.21,1)', fill: 'both'
    }), document.timeline);
    turn.timing = timing;
    timing.play();
    function update() {
      const progress = timing.effect.getComputedTiming().progress;
      if (timing.playState === 'finished') {
        endTurn(commit);
        return;
      }
      turn.curl.render(start + distance * (progress ?? 0));
      turn.frame = requestAnimationFrame(update);
    }
    turn.frame = requestAnimationFrame(update);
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
    openPicture(row, word, info, phonetics);
  }

  function openPicture(row, word, info, phonetics) {
    const ipa = wordPhonetic(phonetics, word);
    const choices = info?.words.filter(candidate => candidate.art) || [];
    open('picture', row.title, `<div class="album-preview">
      ${art(word.art || row.art || `jacket-${book.id}`, '', '', true)}
      <div class="album-preview-copy">
        <h3><span lang="en">${esc(word.term)}</span>${ipa ? `<small lang="en">/${esc(ipa)}/</small>` : ''}</h3>
        <p>${esc(word.meaning)}</p>
        <button type="button" class="btn primary" data-album="change">更换本站插画</button>
      </div>
    </div>`);
    const back = dialog.querySelector('header button');
    back.setAttribute('aria-label', '返回');
    back.title = '返回';
    back.innerHTML = icon('arrow-left');
    dialog.scrollTop = 0;
    const change = dialog.querySelector('[data-album="change"]');
    change.onclick = () => {
      const scroll = dialog.scrollTop;
      const picture = dialog.querySelector('.album-preview img');
      const { naturalWidth, naturalHeight } = picture;
      restorePreview = () => {
        openPicture(row, word, info, phonetics);
        if (naturalWidth && naturalHeight) {
          dialog.querySelector('.album-preview img').style.aspectRatio = `auto ${naturalWidth} / ${naturalHeight}`;
        }
        dialog.querySelector('[data-album="change"]').focus({ preventScroll: true });
        dialog.scrollTop = scroll;
      };
      open('picker', '本站插画', `<div class="album-picture-choices check-in-art-grid">${choices.map((candidate, index) => {
        const selected = candidate.id === word.id;
        const phonetic = wordPhonetic(phonetics, candidate);
        return `<button type="button" data-choice="${index}" aria-pressed="${selected}">
          <span class="check-in-art-preview">${art(candidate.art)}${selected ? icon('check') : ''}</span>
          <strong lang="en">${esc(candidate.term)}</strong>${phonetic ? `<span class="phonetic" lang="en">/${esc(phonetic)}/</span>` : ''}
        </button>`;
      }).join('')}</div>`);
      const done = dialog.querySelector('header button');
      done.className = 'check-in-original';
      done.removeAttribute('aria-label');
      done.removeAttribute('title');
      done.textContent = '完成';
      dialog.scrollTop = 0;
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
        restorePreview = undefined;
        dialog.close();
        showPage(page);
      };
    };
  }
  dialog.addEventListener('close', () => {
    if (dialog.open || dialog.dataset.view !== 'album-picker' || !restorePreview) return;
    const reopen = restorePreview;
    restorePreview = undefined;
    reopen();
  }, { signal });

  function go(target) {
    if (beginTurn(target)) {
      gesture = undefined;
      finishTurn(true);
    }
  }

  view.addEventListener('click', event => {
    const action = event.target.closest('[data-album]')?.dataset.album;
    if (action === 'prev' || action === 'next') {
      go(page + (action === 'prev' ? -1 : 1));
    } else if (action === 'filter') {
      const pointer = gesture?.id;
      gesture = undefined;
      if (pointer !== undefined && pager.hasPointerCapture(pointer)) pager.releasePointerCapture(pointer);
      earnedOnly = !earnedOnly;
      filters[0].textContent = earnedOnly ? '显示全部' : '只看已收集';
      for (const control of filters) control.setAttribute('aria-pressed', earnedOnly);
      buildPages();
      showPage(0);
    } else if (action === 'pages') {
      open('pages', '选择页码', `<div class="album-page-choices" role="radiogroup" aria-labelledby="album-dialog-title">
        ${pages.map((_, index) => `<label><span>第 ${index + 1} 页</span>
          <input type="radio" name="album-page" value="${index}" ${index === page ? 'checked' : ''}></label>`).join('')}
      </div>`);
      dialog.querySelector('header button').remove();
      const choices = dialog.querySelector('.album-page-choices');
      const selected = choices.querySelector(':checked');
      selected.focus({ preventScroll: true });
      selected.closest('label').scrollIntoView({ block: 'nearest' });
      const select = event => {
        const control = event.target;
        if (!dialog.open || !(control instanceof HTMLInputElement)) return;
        dialog.close();
        go(Number(control.value));
      };
      choices.onclick = choices.onchange = select;
    }
  }, { signal });
  pager.addEventListener('pointerdown', event => {
    if (!activeTurn && event.isPrimary && event.button === 0) {
      suppressClick = false;
      gesture = { id: event.pointerId, x: event.clientX, y: event.clientY };
    }
  }, { signal });
  function drag(event) {
    if (event.pointerId !== gesture?.id) return false;
    const dx = event.clientX - gesture.x;
    const dy = event.clientY - gesture.y;
    if (!activeTurn && Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy) * 1.5) {
      if (!beginTurn(page + (dx < 0 ? 1 : -1))) return false;
      suppressClick = true;
      pager.setPointerCapture(event.pointerId);
    }
    if (!activeTurn) return false;
    const turn = activeTurn;
    turn.progress = Math.max(0, Math.min(1, dx * turn.direction / Math.max(1, pager.clientWidth * .83)));
    turn.curl?.render(turn.progress);
    return true;
  }
  pager.addEventListener('pointermove', drag, { signal });
  pager.addEventListener('pointerup', event => {
    if (event.pointerId !== gesture?.id) return;
    const turning = drag(event);
    gesture = undefined;
    if (turning) finishTurn(activeTurn.progress > .19);
  }, { signal });
  const cancelDrag = event => {
    if (event.pointerId !== gesture?.id) return;
    gesture = undefined;
    finishTurn(false);
  };
  pager.addEventListener('pointercancel', cancelDrag, { signal });
  pager.addEventListener('lostpointercapture', event => {
    if (event.target === pager) cancelDrag(event);
  }, { signal });
  pager.addEventListener('dragstart', event => event.preventDefault(), { signal });
  pager.addEventListener('click', event => {
    if (!suppressClick || event.detail === 0) return;
    suppressClick = false;
    event.stopPropagation();
  }, { capture: true, signal });
  buildPages();
  showPage(0);
  return () => {
    controller.abort();
    endTurn(false);
    for (const sheet of Array.from(pager.children)) discardSheet(sheet);
    paperObserver.disconnect();
    if (dialog.open && dialog.dataset.view === dialogType) dialog.close();
  };
}
