import { state, save, familiarity, familiarityKey, wordKey } from './store.js';
import { allWords, completeWordNotes, decorateImages, json, releaseImages, wordPhonetic } from './data.js';
import { lightPicker, portraitMap, wordRows } from './travel.js';
import { art, button, dialog, empty, enc, esc, icon, iconButton, link, main, onSearch, search, showDialog, title } from './ui.js';

const shelfFilters = [['all', '全部'], ['saved', '收藏'], ['difficult', '易错']];
const shelfTiers = {
  junior: [['', '全书'], ['foundation', '小学基础'], ['junior', '初中新增'], ['3', '义教附表']],
  senior: [['', '全书'], ['1', '高中必修'], ['2', '选择性必修'], ['4', '国家附表']]
};
let shelfQuery = '';
let shelfFilter = 'all';
let shelfTier = '';
let shelfEntry;

const shelfOrigins = ['map', 'tools', 'catalog'];

function portraitWordShelf(book, origin) {
  const entry = `${book.id}/${origin || ''}`;
  if (document.body.dataset.page !== 'words' || shelfEntry !== entry) {
    shelfEntry = entry;
    shelfQuery = '';
    shelfFilter = 'all';
    shelfTier = '';
  }
  const back = shelfOrigins.includes(origin) ? origin : `book/${book.id}`;
  return `<section class="word-shelf">
    <div class="word-shelf-head">
      <header class="check-in-header"><a class="icon-btn" href="#${back}" aria-label="返回" title="返回">${icon('arrow-left')}</a><h1>随身词册</h1></header>
      <output id="shelf-count" aria-live="polite"></output>
      <input type="search" id="search" aria-label="搜索英文、中文或同条收录的词" placeholder="搜索英文、中文或同条收录的词" value="${esc(shelfQuery)}">
      <div class="word-shelf-filters">
        ${shelfFilters.map(([id, label]) =>
          `<button type="button" data-shelf-filter="${id}" aria-pressed="${shelfFilter === id}">${label}</button>`).join('')}
        ${shelfTiers[book.id] ? '<button type="button" id="shelf-tier">学段</button>' : ''}
      </div>
      <button type="button" id="shelf-practice" data-action="shelf-practice" hidden></button>
    </div>
    <div id="shelf-words" class="word-shelf-words" role="region" aria-label="单词列表" tabindex="0"></div>
  </section>`;
}

export async function referenceView(mode, book, origin) {
  const heading = { words: '随身词册', dictionary: '图解词典', custom: '我的采词簿', curriculum: '课标词表', tools: '旅行手册' }[mode];
  if (mode === 'words' && portraitMap.matches) return portraitWordShelf(book, origin);
  if (mode === 'tools') {
    return `${title(heading)}<div class="manual-links">
      ${link('图解词典', 'dictionary', 'search', 'btn secondary')}
      ${link('课标词表', 'curriculum', 'list', 'btn secondary')}
      ${link('动词放映机', 'widgets/verbs', 'panel-top', 'btn secondary')}
      ${link('一词两面', 'widgets/senses', 'layers', 'btn secondary')}
      ${link('我的采词簿', 'custom', 'bookmark', 'btn secondary')}
      ${link('随身词册', `words/${book.id}/tools`, 'book-open', 'btn secondary')}
      </div>`;
  }
  const actions = mode === 'custom' ? button('采一个词', 'add-word', 'plus', 'btn primary') : '';
  const caption = mode === 'words' ? book.title : '';
  const filters = mode === 'words' || mode === 'custom' ? `<label class="field-inline">显示
    <select id="familiarity" aria-label="筛选熟悉度"><option value="">全部</option><option value="blue">已会</option>
    <option value="yellow">模糊</option><option value="red">不会</option><option value="new">未学习</option></select></label>` : '';
  return `${title(heading, caption, actions)}<div class="section-head search-line">
      ${search(mode === 'words' ? '搜索单词、中文或例句' : '搜索英文或中文')}${filters}</div><div id="matches"></div>`;
}

async function setupWordShelf(book, showWords) {
  const region = main.querySelector('#shelf-words');
  const count = main.querySelector('#shelf-count');
  const practice = main.querySelector('#shelf-practice');
  count.textContent = book.label;
  const [rows, phonetics] = await Promise.all([
    allWords(book.id),
    state.settings.phonetics !== false ? json('data/widget-phonetics.json').catch(() => ({})) : {}
  ]);
  if (!region.isConnected) return;
  showWords(new Map(rows.map(word => [word.id, word])), book.id);
  let bookmarks = new Set();
  let matches = [];
  let offset = 0;
  function appendRows() {
    const batch = matches.slice(offset, offset + 60);
    offset += batch.length;
    region.insertAdjacentHTML('beforeend', batch.map(word => {
      const id = `${book.id}/${enc(word.id)}`;
      const ipa = wordPhonetic(phonetics, word);
      const bookmarked = bookmarks.has(familiarityKey(word));
      return `<article class="word-shelf-row">
        ${lightPicker(word, book.id, undefined, true)}
        <button type="button" class="word-shelf-term" data-action="word/${esc(id)}" aria-label="${esc(`查看 ${word.term}`)}">
          <strong lang="en">${esc(word.term)}</strong>${ipa ? `<small lang="en">/${esc(ipa)}/</small>` : ''}<span>${esc(word.meaning)}</span>
        </button>
        ${iconButton(bookmarked ? '移除书签' : '添加书签', `shelf-save/${id}`, 'bookmark', `aria-pressed="${bookmarked}"`)}
      </article>`;
    }).join(''));
  }
  function update(reset = true) {
    const query = shelfQuery.trim().toLowerCase();
    bookmarks = new Set(Object.values(state.saved).concat(Object.values(state.custom)).map(familiarityKey));
    matches = rows.filter(word => {
      if (shelfFilter === 'saved' && !bookmarks.has(familiarityKey(word))) return false;
      if (shelfFilter === 'difficult' && familiarity(word)?.light !== 'red') return false;
      if (shelfTier === 'foundation' && word.foundation !== true) return false;
      if (shelfTier === 'junior' && word.foundation !== false) return false;
      if (shelfTier && /^\d+$/.test(shelfTier) && String(word.tier) !== shelfTier) return false;
      return !query || [word.term, word.meaning, ...(word.aliases || [])].join(' ').toLowerCase().includes(query);
    });
    const filterLabel = shelfFilters.find(([id]) => id === shelfFilter)[1];
    const emptyLabel = shelfFilter === 'all' ? '没有相符的词' : `暂无${filterLabel}词`;
    count.textContent = `${book.label} · ${matches.length} 词${matches.length ? '' : ` · ${emptyLabel}`}`;
    practice.hidden = shelfFilter === 'all' || !matches.length;
    const drafts = book.id === state.book ? state : state.bookDrafts[book.id];
    practice.textContent = drafts?.resume ? '接着上一题' : `练这组词 · ${Math.min(state.settings.goal, matches.length)} 词`;
    const previous = region.scrollTop;
    const active = region.contains(document.activeElement) ? document.activeElement : null;
    const loaded = reset ? 60 : offset;
    region.replaceChildren();
    offset = 0;
    while (offset < Math.min(loaded, matches.length)) appendRows();
    region.scrollTop = reset ? 0 : previous;
    if (active?.dataset?.action) {
      const row = region.querySelector(`[data-action="${CSS.escape(active.dataset.action)}"]`) ||
        region.querySelector(`[data-action^="light/${CSS.escape(active.dataset.action.split('/').slice(1, 3).join('/'))}/"]`);
      (row || region).focus({ preventScroll: true });
    }
  }
  region.addEventListener('scroll', () => {
    if (offset < matches.length && region.scrollHeight - region.scrollTop - region.clientHeight < 240) appendRows();
  }, { passive: true });
  const shelf = region.closest('.word-shelf');
  shelf.querySelectorAll('[data-shelf-filter]').forEach(control => control.addEventListener('click', () => {
    shelfFilter = control.dataset.shelfFilter;
    shelf.querySelectorAll('[data-shelf-filter]').forEach(item => item.setAttribute('aria-pressed', String(item === control)));
    update();
  }));
  shelf.querySelector('#shelf-tier')?.addEventListener('click', () => {
    showDialog('筛选学段', `<div class="word-shelf-tiers">${shelfTiers[book.id].map(([id, label]) =>
      `<button type="button" data-action="shelf-tier/${id}" aria-pressed="${id === shelfTier}">${label}</button>`).join('')}</div>`);
  });
  onSearch(value => { shelfQuery = value; update(); });
  update();
  const cardDue = word => state.records[wordKey(book.id, word.id)]?.legacyCard?.due || 0;
  return {
    book: book.id,
    refresh: () => update(false),
    setTier(tier) {
      if (!shelfTiers[book.id]?.some(([id]) => id === tier)) return;
      shelfTier = tier;
      update();
    },
    practiceWords: () => [...matches].sort((a, b) => cardDue(a) - cardDue(b))
  };
}

export async function setupReference(mode, book, showWords) {
  if (mode === 'words' && main.querySelector('.word-shelf')) return setupWordShelf(book, showWords);
  const region = main.querySelector('#matches');
  if (!region) return;
  region.innerHTML = '<p class="loading">正在整理词条…</p>';
  let rows;
  if (mode === 'words' || mode === 'custom') {
    rows = await allWords(mode === 'custom' ? 'custom' : book.id);
  } else if (mode === 'dictionary') {
    const [meanings, illustrations] = await Promise.all([json('data/meanings.json'), json('data/word-art.json')]);
    rows = Object.entries(meanings).map(([term, meaning]) => ({ id: term, term, meaning, art: illustrations[term] }));
  } else {
    const [curriculum, appendices] = await Promise.all([json('data/Curriculum/2025.json'), json('data/Curriculum/appendices.json')]);
    rows = curriculum.rows.concat(appendices.rows).map(row => ({ ...row, meaning: row.sourceLabel || row.printed || '' }));
  }
  if (!region.isConnected) return;
  const activeBook = mode === 'custom' ? 'custom' : book.id;
  const lookup = new Map(rows.map(row => [row.id, row]));
  showWords(lookup, mode === 'dictionary' || mode === 'curriculum' ? mode : activeBook);
  const filter = main.querySelector('#familiarity');
  let query = '';
  let limit = 40;
  function update() {
    if (!region.isConnected) return;
    const results = (mode === 'dictionary' && !query ? rows.filter(row => ['badge', 'boat', 'book', 'travel'].includes(row.term)) : rows)
      .filter(row => {
        const light = familiarity(row)?.light || 'new';
        if (filter?.value && filter.value !== light) return false;
        return [row.term, row.meaning, row.example, ...(row.aliases || [])].some(value =>
          String(value || '').toLowerCase().includes(query));
      });
    const more = results.length > limit ? `<button class="btn secondary" id="load-more">再显示 ${Math.min(40, results.length - limit)} 词</button>` : '';
    const list = results.slice(0, limit);
    const modeBook = mode === 'dictionary' || mode === 'curriculum' ? mode : activeBook;
    region.innerHTML = list.length ? `${wordRows(list, modeBook, {
      remove: mode === 'custom', initialLight: mode === 'words' ? 'red' : undefined
    })}${more}`
      : empty(mode === 'custom' ? 'bookmark' : 'search', mode === 'custom' && !query ? '还没有收藏的单词' : '没有找到符合条件的单词');
    region.querySelector('#load-more')?.addEventListener('click', () => { limit += 40; update(); });
  }
  filter?.addEventListener('change', () => { limit = 40; update(); });
  onSearch(value => { query = value.toLowerCase(); limit = 40; update(); });
  update();
}

let wordDetailRequest = 0;

export async function wordDetail(word, book, fromShelf = false, canReview = false) {
  const request = ++wordDetailRequest;
  const address = location.hash;
  const wasOpen = dialog.open;
  const previousContent = dialog.firstElementChild;
  const [phonetics, fields] = await Promise.all([
    state.settings.phonetics !== false ? json('data/widget-phonetics.json').catch(() => ({})) : {},
    completeWordNotes(word, book)
  ]);
  if (request !== wordDetailRequest || location.hash !== address || dialog.open !== wasOpen ||
      dialog.firstElementChild !== previousContent) return;
  const { aliases, caption, foundation, juniorPage, usage, page, sourceLabel = '课标词表' } = fields;
  const notes = `<div class="word-card-notes">
    ${aliases?.length ? `<p>课标同条收录 · ${esc(aliases.join(' / '))}</p>` : ''}
    ${caption ? `<p class="word-card-caption">${esc(caption)}</p>` : ''}
    ${juniorPage !== undefined ? `<p>${foundation ? '小学基础' : '初中新增'} · 义教三级词表第 ${esc(juniorPage)} 页</p>` : ''}
    ${usage ? `<p>${esc(usage)}</p>` : ''}
    ${page !== undefined ? `<p class="word-card-source">${esc(sourceLabel)}第 ${esc(page)} 页</p>` : ''}
  </div>`;
  const ipa = wordPhonetic(phonetics, word);
  const id = `${book}/${enc(word.id)}`;
  const sourceId = word.sourceId ?? word.id;
  const picture = word.art ?? (/^01-(?:0[1-9]|1\d|2[0-5])$/.test(sourceId) ? sourceId : '');
  if (portraitMap.matches) {
    releaseImages(dialog);
    dialog.dataset.view = 'word-card';
    dialog.setAttribute('aria-labelledby', 'word-card-title');
    dialog.innerHTML = `<header class="word-card-header">
      <div><h2 id="word-card-title" lang="en">${esc(word.term)}</h2>${ipa ? `<span class="phonetic" lang="en">/${esc(ipa)}/</span>` : ''}</div>
      ${button('收好', 'close', '', 'btn word-card-pill')}</header>
      <div class="detail-card word-card-body" tabindex="0" role="region" aria-label="词条正文">
        ${picture ? art(picture, 'detail-art', '', true) : '<div class="detail-art" aria-hidden="true"></div>'}
        <p class="word-card-meaning">${esc([word.pos, word.meaning].filter(Boolean).join('  '))}</p>
        <p class="word-card-example" lang="en">${esc(word.example)}</p>
        <p class="word-card-translation">${esc(word.translation)}</p>
        ${button('听例句', `speak/${id}/example`, 'volume-2', 'btn word-card-pill word-card-listen')}
        ${button('单词发音', `speak/${id}/term`, 'volume-2', 'btn word-card-pill word-card-listen')}
        ${notes}
      </div>${canReview ? button('复习这个词', `review-word/${id}`, '', 'btn word-card-review') : ''}`;
    decorateImages(dialog);
    if (!dialog.open) dialog.showModal();
    return;
  }
  const bookmarked = fromShelf
    ? Object.values(state.saved).concat(Object.values(state.custom)).some(item => familiarityKey(item) === familiarityKey(word))
    : state.saved[`${book}/${word.id}`];
  showDialog('单词详情', `<div class="detail-card">
    ${picture ? art(picture, 'detail-art', '', true) : ''}
    <div class="term-head"><h3 lang="en">${esc(word.term)}</h3>${lightPicker(word, book)}${iconButton('听单词', `speak/${id}/term`, 'volume-2')}</div>
    ${ipa ? `<p class="phonetic">/${esc(ipa)}/</p>` : ''}
    <p class="meaning">${esc(word.pos)} ${esc(word.meaning)}</p>
    ${word.example ? `<blockquote><p lang="en">${esc(word.example)}</p><small>${esc(word.translation)}</small>
    ${iconButton('听例句', `speak/${id}/example`, 'volume-2')}</blockquote>` : ''}
    ${word.review ? `<blockquote><p lang="en">${esc(word.review)}</p><small>${esc(word.reviewTranslation)}</small>
    ${iconButton('听复习句', `speak/${id}/review`, 'volume-2')}</blockquote>` : ''}
    ${notes}<div class="actions">${button(bookmarked ? '移除书签' : '收藏单词', `${fromShelf ? 'shelf-save' : 'save'}/${id}`, 'bookmark')}
    ${button('复习这个词', `review-word/${id}`, 'rotate-ccw')}</div></div>`);
  decorateImages(dialog);
}

export function addWord() {
  showDialog('采一个词', `<form id="new-word" class="form">
    <label>英语单词<input name="term" lang="en" required maxlength="100"></label>
    <label>中文释义<input name="meaning" required maxlength="200"></label>
    <label>英文例句<input name="example" lang="en" maxlength="400"></label>
    <label>例句翻译<input name="translation" maxlength="400"></label>
    <button class="btn primary">${icon('bookmark')}保存</button></form>`);
}

export function saveNewWord(form) {
  const values = Object.fromEntries(new FormData(form));
  const term = values.term.trim();
  const meaning = values.meaning.trim();
  if (!term || !meaning) throw new Error('请填写单词和释义');
  const key = term.toLowerCase();
  if (Object.hasOwn(state.custom, key)) throw new Error('这个词已经在本书中');
  state.custom[key] = { ...values, id: `personal-${key}`, term, meaning, book: 'custom' };
  save();
}

export async function widgetsView(mode, current) {
  const key = mode === 'senses' ? 'senses' : 'verbs';
  const data = (await json('data/widget-lessons.json'))[key];
  const item = data.find(entry => entry.key === current) || data[0];
  const readings = item.readings || item.cards || item.faces || item.senses || [];
  return { readings, markup: `${link('返回旅行手册', 'tools', 'arrow-left', 'back-link')}
    ${title(key === 'verbs' ? '动词放映机' : '一词两面')}
    <div class="widget-tabs">${data.map(entry => `<a href="#widgets/${key}/${enc(entry.key)}"
      class="${entry.key === item.key ? 'active' : ''}">${esc(entry.key)}</a>`).join('')}</div>
    <div class="widget-grid">${readings.map((reading, index) => `<article>${reading.art ? art(reading.art) : ''}
      <div><span class="eyebrow">${esc(reading.tab || reading.title)}</span><h2>${esc(reading.term || item.key)}</h2>
      <p>${esc(reading.meaning)}</p><p lang="en">${esc(reading.example)}</p><small>${esc(reading.translation)}</small>
      ${iconButton('听例句', `widget-audio/${index}`, 'volume-2')}</div></article>`).join('')}</div>` };
}
