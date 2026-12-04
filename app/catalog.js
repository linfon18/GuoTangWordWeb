import { allWords, decorateImages, json, releaseImages, reviewArtKey, wordPhonetic } from './data.js';
import { playCue, stopAudio } from './sound.js';
import { familiarity, familiarityForKey, familiarityKey, markFamiliarity, save, state, toggleSaved, wordKey } from './store.js';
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
  const cards = new Map();
  const track = document.createElement('div');
  track.className = 'catalog-track';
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
  let offset = 0;
  let suppressClick = false;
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

  function ensureCard(position) {
    const item = results[position];
    if (!item || cards.has(position)) return;
    const { word, sources } = item;
    const id = actionID(word);
    const seen = new Set();
    const seenIDs = new Set();
    const saved = isSaved(word);
    const sentences = [];
    const words = new Map();
    for (const source of [word, ...sources]) {
      const sourceID = source.sourceId || source.id;
      if (seenIDs.has(sourceID)) continue;
      seenIDs.add(sourceID);
      words.set(wordKey(source.book, source.id), source);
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
    const scroll = document.createElement('div');
    scroll.className = 'catalog-slide';
    scroll.inert = true;
    scroll.setAttribute('aria-hidden', 'true');
    scroll.style.setProperty('--position', position - index);
    scroll.innerHTML = `<article class="catalog-card${picture ? ' has-picture' : ''}">
      ${picture ? `<div class="catalog-picture">${art(word.art, '', '', true)}</div>` : ''}
      <div class="catalog-copy">
        <div class="catalog-term"><div><h2 lang="en">${esc(word.term)}</h2>${ipa ? `<p class="phonetic">/${esc(ipa)}/</p>` : ''}</div>
          ${lightPicker(word, word.book, undefined, true)}
          ${iconButton(bookmarkLabel(saved), `catalog-save/${id}`, 'bookmark', `aria-pressed="${saved}"`)}</div>
        <div class="catalog-meaning"><p>${esc(full(word))}</p>${button('听发音', `speak/${id}/term`, 'volume-2', 'btn practice-listen')}</div>
        ${sentences.join('')}
      </div></article>`;
    cards.set(position, { scroll, words });
    track.append(scroll);
    decorateImages(scroll);
  }

  const portrait = matchMedia('(orientation: portrait)');
  const span = () => Math.max(1, deck.clientWidth - (portrait.matches ? 14 : 0));
  const lookup = (book, id) => cards.get(index)?.words.get(wordKey(book, id));

  function slide(distance) {
    offset = distance;
    track.style.setProperty('--catalog-offset', `${distance}px`);
  }

  function removeCard(position) {
    const { scroll } = cards.get(position);
    releaseImages(scroll);
    scroll.remove();
    cards.delete(position);
  }

  function selectCard() {
    for (const [position, { scroll }] of cards) {
      if (position !== index && scroll.contains(document.activeElement)) deck.focus({ preventScroll: true });
      scroll.inert = position !== index;
      if (position === index) scroll.removeAttribute('aria-hidden');
      else scroll.setAttribute('aria-hidden', 'true');
      scroll.style.setProperty('--position', position - index);
    }
    previous.disabled = index === 0 || !ready;
    next.disabled = index + 1 >= results.length || !ready;
    status.textContent = results.length ? `${index + 1} / ${results.length}` : '';
  }

  function land() {
    motion?.cancel();
    motion = null;
    slide(0);
    ensureCard(index - 1);
    ensureCard(index + 1);
    for (const [position, { scroll }] of cards) {
      if (Math.abs(position - index) > 1) removeCard(position);
      else if (position !== index) scroll.scrollTop = 0;
    }
  }

  function settle(position) {
    const distance = offset + (position - index) * span();
    ensureCard(position);
    if (position !== index) stopAudio();
    index = position;
    selectCard();
    slide(0);
    if (reduce || distance === 0) return land();
    const animation = track.animate([
      { transform: `translateX(${distance}px)` }, { transform: 'translateX(0)' }
    ], { duration: Math.round(140 + 125 * Math.min(1, Math.abs(distance) / span())), easing: 'cubic-bezier(.2,.72,.3,1)' });
    motion = animation;
    animation.onfinish = () => { if (motion === animation) land(); };
  }

  function draw() {
    stopAudio();
    clearTimeout(filterTimer);
    motion?.cancel();
    motion = null;
    start = null;
    slide(0);
    for (const position of cards.keys()) removeCard(position);
    if (!results.length) {
      deck.innerHTML = '<p role="status">没有找到符合条件的单词</p>';
    } else {
      deck.replaceChildren(track);
      ensureCard(index);
      land();
    }
    selectCard();
  }

  function refresh(reset = true) {
    if (!ready || signal.aborted) return;
    const selected = reset ? null : results[index]?.sources;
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
    if (reset) index = 0;
    else {
      const retained = results.findIndex(item => item.sources === selected);
      index = retained >= 0 ? retained : Math.max(0, Math.min(index, results.length - 1));
    }
    draw();
  }

  function turn(direction) {
    const position = index + direction;
    if (position < 0 || position >= results.length) return;
    if (motion) land();
    start = null;
    settle(position);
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
    suppressClick = false;
    if (event.pointerType === 'mouse') return;
    if (!event.isPrimary) {
      if (start?.axis === 'horizontal') settle(index);
      start = null;
      return;
    }
    if (motion) land();
    const x = event.clientX - deck.getBoundingClientRect().left;
    if (results.length <= 1 || x <= 16 || x >= deck.clientWidth - 16) return;
    start = { id: event.pointerId, x: event.clientX, y: event.clientY, axis: '', samples: [[event.timeStamp, event.clientX]] };
  }, { signal });
  deck.addEventListener('pointermove', event => {
    if (start?.id !== event.pointerId) return;
    const x = event.clientX - start.x;
    const y = event.clientY - start.y;
    if (!start.axis && Math.max(Math.abs(x), Math.abs(y)) > 8) {
      start.axis = Math.abs(x) > Math.abs(y) * 1.24 ? 'horizontal' : 'vertical';
      if (start.axis === 'horizontal') deck.setPointerCapture(event.pointerId);
    }
    if (start.axis !== 'horizontal') return;
    start.samples.push([event.timeStamp, event.clientX]);
    start.samples = start.samples.filter(([time]) => event.timeStamp - time <= 100);
    const position = index + (x < 0 ? 1 : -1);
    const valid = Boolean(results[position]);
    slide(valid ? Math.max(-span(), Math.min(span(), x)) : x * .17);
  }, { signal });

  function endGesture(event, cancelled) {
    if (start?.id !== event.pointerId) return;
    const gesture = start;
    start = null;
    if (gesture.axis !== 'horizontal') return;
    suppressClick = !cancelled;
    const x = event.clientX - gesture.x;
    const [time, previousX] = gesture.samples.find(([time]) => event.timeStamp - time <= 100)
      || [event.timeStamp, event.clientX];
    const velocity = (event.clientX - previousX) * 1000 / Math.max(1, event.timeStamp - time);
    const position = index + (x < 0 ? 1 : -1);
    const far = Math.abs(x) > span() * .24;
    const fast = Math.abs(x) > 24 && x * velocity > 0 && Math.abs(velocity) > 460;
    const advance = !cancelled && results[position] && (far || fast);
    if (advance) playCue('choice-tap');
    settle(advance ? position : index);
  }
  deck.addEventListener('pointerup', event => endGesture(event, false), { signal });
  deck.addEventListener('pointercancel', event => endGesture(event, true), { signal });
  deck.addEventListener('click', event => {
    if (!suppressClick || event.detail === 0) return;
    suppressClick = false;
    event.preventDefault();
    event.stopPropagation();
  }, { capture: true, signal });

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
    lookup,
    markLight(book, id, color, control) {
      const word = lookup(book, id);
      if (!word || !control.isConnected) return;
      markFamiliarity(word, book, color);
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
      return word;
    },
    bookmark(book, id, control) {
      const word = lookup(book, id);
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
      for (const position of cards.keys()) removeCard(position);
      entries.clear();
      results = [];
    }
  };
}
