import { allWords, decorateImages, json, releaseImages, reviewArtKey, wordPhonetic } from './data.js';
import { playCue, stopAudio } from './sound.js';
import { familiarity, familiarityForKey, familiarityKey, mark, save, state, toggleSaved, wordKey } from './store.js';
import { lightPicker } from './travel.js';
import { art, button, enc, esc, icon, iconButton } from './ui.js';

const filters = [['red', '不会'], ['yellow', '模糊'], ['blue', '已会']];
const fold = value => String(value || '').normalize('NFKD').replace(/\p{M}+/gu, '')
  .replace(/[\u2018\u2019]/g, "'").replace(/\u2010/g, '-').replace(/\s+/g, ' ').trim().toLowerCase();

function searchFields(word, full) {
  return {
    term: fold(word.term), meaning: fold(word.meaning),
    aliases: [word.spellings, word.aliases].flat().filter(Boolean).map(fold),
    details: fold(full), examples: fold([word.example, word.translation, word.review, word.reviewTranslation].join(' '))
  };
}

function matchWord({ term, meaning, aliases, details, examples }, query) {
  if (term === query) return 0;
  if (meaning === query || aliases.includes(query)) return 1;
  if (term.startsWith(query)) return 2;
  if (term.includes(query) || aliases.some(alias => alias.includes(query))) return 3;
  if (meaning.includes(query)) return 4;
  if (details.includes(query)) return 5;
  return examples.includes(query) ? 6 : Infinity;
}

export function catalogView() {
  return `<section class="catalog-view">
    <div class="catalog-head">
    <header class="check-in-header"><a class="icon-btn" href="#books" title="返回" aria-label="返回">${icon('arrow-left')}</a><h1>总词录</h1></header>
    <div class="catalog-filters">${filters.map(([color, label]) =>
      `<button type="button" data-color="${color}" aria-pressed="false">${lampFace(color)}${label}</button>`).join('')}</div>
    <input class="catalog-search" aria-label="搜索单词、中文或例句" placeholder="搜索单词、中文或例句" type="search" autocomplete="off">
    <p class="catalog-coverage" role="status" hidden></p>
    </div>
    <div class="catalog-deck" tabindex="0" aria-label="词卡"><p role="status">正在打开总词录…</p></div>
    <footer class="catalog-dock">
      <button type="button" class="icon-btn" aria-label="上一词" title="上一词" disabled>${icon('chevron-left')}</button>
      <span aria-live="polite"></span>
      <button type="button" class="icon-btn" aria-label="下一词" title="下一词" disabled>${icon('chevron-right')}</button>
    </footer>
  </section>`;
}

function lampFace(color) {
  const mouth = { red: 'M9 16 Q12 11 15 16', yellow: 'M9 14 H15', blue: 'M9 14 Q12 18 15 14' };
  return `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2" y="2" width="20" height="20" rx="6.5"/>
    <circle cx="8" cy="10" r="1"/><circle cx="16" cy="10" r="1"/><path d="${mouth[color]}"/></svg>`;
}

export function setupCatalog(page, books) {
  const controller = new AbortController();
  const { signal } = controller;
  const deck = page.querySelector('.catalog-deck');
  const input = page.querySelector('.catalog-search');
  const status = page.querySelector('.catalog-dock span');
  const [previous, next] = page.querySelectorAll('.catalog-dock button');
  const entries = new Map();
  const matches = new WeakMap();
  const activeWords = new Map();
  let results = [];
  let meanings = {};
  let phonetics = {};
  let reviewArt = [];
  let filter = '';
  let index = 0;
  let ready = false;
  let timer;
  let filterTimer;
  let start;
  let motion;
  const reduce = state.settings.reduceMotion || matchMedia('(prefers-reduced-motion: reduce)').matches;
  const actionID = word => `${word.book}/${enc(word.id)}`;
  const bookmarkLabel = saved => saved ? '移除书签' : '添加书签';
  const isSaved = word => [state.saved, state.custom].some(collection =>
    Object.values(collection).some(entry => familiarityKey(entry) === familiarityKey(word)));
  const full = word => {
    const basic = `${word.pos || ''} ${word.meaning || ''}`.trim();
    const extra = word.id.startsWith('user-') ? '' : meanings[word.term];
    return extra && extra !== basic ? [basic, extra].filter(Boolean).join('\n') : basic;
  };

  function draw(direction = 0) {
    const item = results[index];
    stopAudio();
    clearTimeout(filterTimer);
    motion?.cancel();
    releaseImages(deck);
    activeWords.clear();
    previous.disabled = index === 0 || !ready;
    next.disabled = index + 1 >= results.length || !ready;
    status.textContent = results.length ? `${index + 1} / ${results.length}` : '';
    if (!item) {
      deck.innerHTML = `<p role="status">${ready ? '没有找到符合条件的单词' : '正在打开总词录…'}</p>`;
      return;
    }
    const { word, sources } = item;
    const id = actionID(word);
    const seen = new Set();
    const seenIDs = new Set();
    const saved = isSaved(word);
    const sentences = [];
    for (const source of [word, ...sources]) {
      const sourceID = source.sourceId || source.id;
      if (seenIDs.has(sourceID)) continue;
      seenIDs.add(sourceID);
      activeWords.set(wordKey(source.book, source.id), source);
      for (const [kind, translation] of [['example', 'translation'], ['review', 'reviewTranslation']]) {
        const text = source[kind];
        const key = fold(text);
        if (!key || seen.has(key)) continue;
        seen.add(key);
        const picture = kind === 'review' && reviewArtKey(source, reviewArt);
        sentences.push(`<section class="catalog-example">${picture ? art(picture, '', '', true) : ''}
          <strong lang="en">${esc(text)}</strong><p>${esc(source[translation])}</p>
          ${button('听例句', `speak/${actionID(source)}/${kind}`, 'volume-2', 'btn practice-listen')}</section>`);
      }
    }
    const picture = word.art && word.art !== 'jacket-custom' && !word.art.startsWith('user-');
    const ipa = wordPhonetic(phonetics, word);
    deck.innerHTML = `<article class="catalog-card${picture ? ' has-picture' : ''}">
      ${picture ? `<div class="catalog-picture">${art(word.art, '', '', true)}</div>` : ''}
      <div class="catalog-copy">
        <div class="catalog-term"><div><h2 lang="en">${esc(word.term)}</h2>${ipa ? `<p class="phonetic">/${esc(ipa)}/</p>` : ''}</div>
          ${lightPicker(word, word.book, undefined, true)}
          ${iconButton(bookmarkLabel(saved), `catalog-save/${id}`, 'bookmark', `aria-pressed="${saved}"`)}</div>
        <div class="catalog-meaning"><p>${esc(full(word))}</p>${button('听发音', `speak/${id}/term`, 'volume-2', 'btn practice-listen')}</div>
        ${sentences.join('')}
      </div></article>`;
    decorateImages(deck);
    deck.scrollTop = 0;
    if (direction && !reduce) {
      motion = deck.firstElementChild.animate([
        { transform: `translateX(${direction * 100}%)` }, { transform: 'translateX(0)' }
      ], { duration: 265, easing: 'cubic-bezier(.2,.72,.3,1)' });
    }
  }

  function refresh(reset = true) {
    if (!ready || signal.aborted) return;
    const query = fold(input.value);
    const ranked = Array.from({ length: 7 }, () => []);
    for (const [key, sources] of entries) {
      if (filter && (familiarityForKey(key)?.light || 'red') !== filter) continue;
      if (!query) {
        ranked[0].push({ word: sources[0], sources });
        continue;
      }
      let best = Infinity;
      let word;
      for (const source of sources) {
        if (!matches.has(source)) matches.set(source, searchFields(source, full(source)));
        const rank = matchWord(matches.get(source), query);
        if (rank >= best) continue;
        word = source;
        best = rank;
        if (rank === 0) break;
      }
      if (word) ranked[best].push({ word, sources });
    }
    results = ranked.flat();
    index = reset ? 0 : Math.max(0, Math.min(index, results.length - 1));
    draw();
  }

  function turn(direction) {
    if (index + direction < 0 || index + direction >= results.length) return;
    index += direction;
    draw(direction);
  }

  for (const control of page.querySelectorAll('.catalog-filters button')) {
    control.addEventListener('click', () => {
      filter = filter === control.dataset.color ? '' : control.dataset.color;
      for (const button of page.querySelectorAll('.catalog-filters button')) {
        button.setAttribute('aria-pressed', String(button.dataset.color === filter));
      }
      refresh();
    }, { signal });
  }
  input.addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(refresh, 100);
  }, { signal });
  previous.addEventListener('click', () => turn(-1), { signal });
  next.addEventListener('click', () => turn(1), { signal });
  deck.addEventListener('keydown', event => {
    if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
    event.preventDefault();
    turn(event.key === 'ArrowLeft' ? -1 : 1);
  }, { signal });
  deck.addEventListener('pointerdown', event => {
    if (event.isPrimary && event.pointerType !== 'mouse' && !event.target.closest('button')) {
      start = { id: event.pointerId, x: event.clientX, y: event.clientY, time: event.timeStamp };
      deck.setPointerCapture(event.pointerId);
    }
  }, { signal });
  deck.addEventListener('pointerup', event => {
    if (start?.id !== event.pointerId) return;
    const x = event.clientX - start.x;
    const threshold = event.timeStamp - start.time > 250 ? deck.clientWidth * .24 : 25;
    if (Math.abs(x) >= threshold && Math.abs(x) > Math.abs(event.clientY - start.y) * 1.24) turn(x < 0 ? 1 : -1);
    start = null;
  }, { signal });
  deck.addEventListener('pointercancel', () => { start = null; }, { signal });

  function pop(control, face = false) {
    if (reduce) return;
    control.querySelector('svg')?.animate([.84, 1.23, .97, 1].map(scale => ({
      transform: face ? `scale(${scale}) rotate(${(scale - 1) * 28}deg)`
        : `translateY(${(1 - scale) * 8}px) scale(${scale})`
    })), { duration: 325, easing: 'ease-out' });
  }

  async function load() {
    [meanings, phonetics, reviewArt] = await Promise.all([
      json('data/meanings.json').catch(() => ({})),
      state.settings.phonetics === false ? {} : json('data/widget-phonetics.json').catch(() => ({})),
      json('data/review-art.json').catch(() => [])
    ]);
    const editions = [...books.filter(book => book.id !== 'primary'), ...books.filter(book => book.id === 'primary')];
    let unavailable = 0;
    for (const book of editions) {
      if (signal.aborted) return;
      const removed = new Set(state.bookChanges[book.id]?.removed);
      const words = await allWords(book.id, { includeRemoved: true, signal }).catch(() => {
        unavailable += 1;
        return [];
      });
      if (signal.aborted) return;
      for (const word of words) {
        if (word.id.startsWith('user-') && removed.has(word.id)) continue;
        const key = familiarityKey(word);
        if (!entries.has(key)) entries.set(key, []);
        entries.get(key).push({ ...word, book: book.id });
      }
    }
    if (unavailable) {
      const coverage = page.querySelector('.catalog-coverage');
      coverage.textContent = `${unavailable} 本词书暂时无法读取，搜索只包含已加载的词书。`;
      coverage.hidden = false;
    }
    ready = true;
    refresh();
  }
  load().catch(error => {
    if (signal.aborted) return;
    deck.innerHTML = '<p role="status">暂时打不开总词录</p>';
    console.error(error);
  });
  return {
    lookup: (book, id) => activeWords.get(wordKey(book, id)),
    markLight(book, id, color, control) {
      const word = activeWords.get(wordKey(book, id));
      if (!word || !control.isConnected) return;
      mark(word, book, color, { preview: true });
      save();
      playCue(`lamp-${color}`);
      const replacement = document.createElement('template');
      replacement.innerHTML = lightPicker(word, book, color, true);
      const button = replacement.content.firstElementChild;
      control.dataset.light = color;
      control.dataset.action = button.dataset.action;
      control.title = button.title;
      control.setAttribute('aria-label', button.getAttribute('aria-label'));
      control.replaceChildren(...button.childNodes);
      pop(control, true);
      clearTimeout(filterTimer);
      if (filter && filter !== color) filterTimer = setTimeout(() => refresh(false), reduce ? 0 : 325);
    },
    bookmark(book, id, control) {
      const word = activeWords.get(wordKey(book, id));
      if (!word || !control.isConnected) return;
      const key = familiarityKey(word);
      const saved = isSaved(word);
      if (saved) {
        for (const collection of [state.saved, state.custom]) {
          for (const [id, entry] of Object.entries(collection)) {
            if (familiarityKey(entry) === key) delete collection[id];
          }
        }
        save();
      } else toggleSaved(word, book);
      control.setAttribute('aria-pressed', String(!saved));
      control.setAttribute('aria-label', bookmarkLabel(!saved));
      control.title = bookmarkLabel(!saved);
      playCue(saved ? 'bookmark-out' : 'bookmark-in');
      pop(control);
    },
    stop() {
      controller.abort();
      clearTimeout(timer);
      clearTimeout(filterTimer);
      motion?.cancel();
      stopAudio();
      releaseImages(deck);
      entries.clear();
      activeWords.clear();
      results = [];
    }
  };
}
