import { fold, matchWord, searchFields } from './catalog.js';
import { allWords, json, wordPhonetic, wordsAt } from './data.js';
import { playCue } from './sound.js';
import { bookmarkedTerms, familiarityKey, state } from './store.js';
import { lightPicker } from './travel.js';
import { bookmarkLabel, enc, esc, iconButton } from './ui.js';

function wordRow(book, word, phonetics, bookmarks) {
  const target = `${book}/${enc(word.id)}`;
  const saved = bookmarks.has(familiarityKey(word));
  const ipa = state.settings.phonetics === false ? '' : wordPhonetic(phonetics, word);
  return `<article class="station-paper-word book-leaf-word">
    ${lightPicker(word, book, undefined, true)}
    <button type="button" class="station-paper-term" data-action="word/${esc(target)}">
      <span><strong lang="en">${esc(word.term)}</strong></span>
      ${ipa ? `<small lang="en">/${esc(ipa)}/</small>` : ''}
      <span>${esc(word.meaning)}</span>
    </button>
    ${iconButton(bookmarkLabel(saved), `save/${target}`, 'bookmark', `aria-pressed="${saved}"`)}
  </article>`;
}

export function setupBookDirectory(root, book, stations, rememberWords) {
  if (!stations.length) return;
  const form = root.querySelector('.book-lookup');
  const input = form.querySelector('input');
  const clear = form.querySelector('button');
  const directory = root.querySelector('.book-leaf-directory');
  const results = root.querySelector('.book-lookup-results');
  const count = root.querySelector('.book-lookup-count');
  const scroll = root.querySelector('.book-leaf-scroll');
  const controller = new AbortController();
  const { signal } = controller;
  const phonetics = state.settings.phonetics !== false ? json('data/widget-phonetics.json').catch(() => ({})) : {};
  let index;
  let timer;
  let expanded;
  let expansionVersion = 0;
  let searchVersion = 0;
  let directoryTop = 0;

  directory.addEventListener('click', async event => {
    const toggle = event.target.closest('.book-leaf-toggle');
    if (!toggle) return;
    const version = ++expansionVersion;
    playCue('paper-turn');
    if (expanded) {
      expanded.setAttribute('aria-expanded', 'false');
      expanded.nextElementSibling.hidden = true;
      expanded.nextElementSibling.replaceChildren();
    }
    if (expanded === toggle) {
      expanded = null;
      return;
    }
    expanded = toggle;
    const words = toggle.nextElementSibling;
    toggle.setAttribute('aria-expanded', 'true');
    words.hidden = false;
    words.textContent = '正在打开本站单词…';
    try {
      const [data, speech] = await Promise.all([wordsAt(book, toggle.dataset.bookStation, stations), phonetics]);
      if (signal.aborted || version !== expansionVersion) return;
      rememberWords(data.byId, book);
      const bookmarks = bookmarkedTerms();
      words.innerHTML = data.words.map(word => wordRow(book, word, speech, bookmarks)).join('');
    } catch {
      if (!signal.aborted && version === expansionVersion) words.textContent = '暂时打不开本站单词';
    }
  }, { signal });

  function buildIndex() {
    return Promise.all([allWords(book, { signal }), json('data/meanings.json').catch(() => ({}))])
      .then(([words, meanings]) => {
        if (signal.aborted) return [];
        const byId = new Map(words.map(word => [word.id, word]));
        rememberWords(byId, book);
        return stations.flatMap(station => {
          const name = fold(station.title);
          return station.words.map(id => {
            const word = byId.get(id);
            if (!word) return null;
            const extra = word.id.startsWith('user-') ? '' : meanings[word.term];
            const full = [word.pos, word.meaning, extra].filter(Boolean).join(' ');
            return { station, name, word, fields: searchFields(word, full) };
          }).filter(Boolean);
        });
      }).catch(error => {
        index = undefined;
        throw error;
      });
  }

  async function search(query, version) {
    try {
      const [entries, speech] = await Promise.all([index ||= buildIndex(), phonetics]);
      if (signal.aborted || version !== searchVersion) return;
      const stationNumber = query.replaceAll(' ', '').replace(/^第/, '').replace(/站$/, '').replace(/^0+(?=\d)/, '');
      const numeric = /^[0-9]+$/.test(stationNumber);
      const scores = Array.from({ length: 8 }, () => []);
      for (const entry of entries) {
        let rank = numeric ? (String(entry.station.id) === stationNumber ? 0 : Infinity) : matchWord(entry.fields, query);
        if (!numeric && entry.name.includes(query)) rank = Math.min(rank, entry.name === query ? 2 : 7);
        if (rank < Infinity) scores[rank].push(entry);
      }
      const hits = scores.flat();
      count.textContent = hits.length ? `找到 ${hits.length} 个单词` : '本书没有找到，试试其他关键词';
      let offset = 0;
      const append = () => {
        if (signal.aborted || version !== searchVersion) return;
        const bookmarks = bookmarkedTerms();
        results.insertAdjacentHTML('beforeend', hits.slice(offset, offset + 48).map(({ word, station }) =>
          `<div class="book-lookup-hit"><p>第 ${esc(station.id)} 站 · ${esc(station.title)}</p>${wordRow(book, word, speech, bookmarks)}</div>`).join(''));
        offset += 48;
      };
      moreResults = () => { if (offset < hits.length) append(); };
      append();
    } catch {
      if (!signal.aborted && version === searchVersion) count.textContent = '暂时打不开本书单词';
    }
  }

  let moreResults;
  scroll.addEventListener('scroll', () => {
    if (!results.hidden && scroll.scrollHeight - scroll.clientHeight - scroll.scrollTop < 480) moreResults?.();
  }, { passive: true, signal });

  function update(delay) {
    clearTimeout(timer);
    const version = ++searchVersion;
    moreResults = undefined;
    const query = fold(input.value);
    const wasSearching = !results.hidden;
    const searching = Boolean(query);
    clear.hidden = !input.value;
    if (searching && !wasSearching) directoryTop = scroll.scrollTop;
    directory.hidden = searching;
    results.hidden = !searching;
    count.hidden = !searching;
    results.replaceChildren();
    scroll.scrollTop = searching ? 0 : directoryTop;
    if (!searching) return;
    count.textContent = '正在整理本书单词…';
    timer = setTimeout(() => search(query, version), delay);
  }

  input.addEventListener('input', () => update(100), { signal });
  form.addEventListener('submit', event => {
    event.preventDefault();
    update(0);
    input.blur();
  }, { signal });
  clear.addEventListener('click', () => {
    input.value = '';
    input.blur();
    update(0);
  }, { signal });
  return () => {
    controller.abort();
    clearTimeout(timer);
  };
}
