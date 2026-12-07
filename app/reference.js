import { bookmarkedTerms, draftChapter, mapStationDraft, state, save, familiarity, familiarityKey, wordKey } from './store.js';
import { allWords, books, completeWordNotes, decorateImages, groups, json, releaseImages, wordPhonetic } from './data.js';
import { lightPicker, portraitMap, wordRows } from './travel.js';
import { art, bookmarkLabel, button, dialog, empty, enc, esc, icon, iconButton, link, main, onSearch, paperBookmark, search, showDialog, title } from './ui.js';
import { collectedTickets, ticketWidgetFace } from './tickets.js';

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

function wordShelfView(book, origin) {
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
  if (mode === 'words') return wordShelfView(book, origin);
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
  const shelf = region.closest('.word-shelf');
  shelfQuery = shelf.querySelector('#search').value.trim();
  let bookmarks = new Set();
  let matches = [];
  let offset = 0;
  const stopMarks = () => {
    for (const animation of region.getAnimations({ subtree: true })) animation.cancel();
  };
  function appendRows() {
    const batch = matches.slice(offset, offset + 60);
    bookmarks = bookmarkedTerms();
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
        ${paperBookmark(`save/${id}`, bookmarked)}
      </article>`;
    }).join(''));
  }
  function update(reset = true) {
    const query = shelfQuery.trim().toLowerCase();
    bookmarks = bookmarkedTerms();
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
    stopMarks();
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
    stop: stopMarks,
    async afterMark(word, control, animation) {
      if (shelfFilter === 'all') return;
      try {
        await animation?.finished;
      } catch {
        return;
      }
      if (!region.isConnected || !control.isConnected) return;
      const excluded = shelfFilter === 'saved' ? !bookmarkedTerms().has(familiarityKey(word)) :
        shelfFilter === 'difficult' && familiarity(word)?.light !== 'red';
      if (excluded) update(false);
    },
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
  let query = main.querySelector('#search').value.trim().toLowerCase();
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
    region.innerHTML = list.length ? `${wordRows(list, modeBook, { remove: mode === 'custom' })}${more}`
      : empty(mode === 'custom' ? 'bookmark' : 'search', mode === 'custom' && !query ? '还没有收藏的单词' : '没有找到符合条件的单词');
    region.querySelector('#load-more')?.addEventListener('click', () => { limit += 40; update(); });
  }
  filter?.addEventListener('change', () => { limit = 40; update(); });
  onSearch(value => { query = value.toLowerCase(); limit = 40; update(); });
  update();
}

let wordDetailRequest = 0;
let stopWordCardTitle;

function layoutWordCardTitle() {
  stopWordCardTitle?.();
  const title = dialog.querySelector('.word-card-header > div');
  const term = title.querySelector('h2');
  const phonetic = title.querySelector('.phonetic');
  if (!phonetic) return;
  const context = document.createElement('canvas').getContext('2d');
  const textWidth = element => {
    const style = getComputedStyle(element);
    context.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    return context.measureText(element.textContent).width;
  };
  const update = () => {
    if (stopWordCardTitle !== stop) return;
    if (!dialog.open || !title.isConnected) {
      stop();
      return;
    }
    // Phonetics.title reserves 12dp before choosing a horizontal title.
    title.classList.toggle('word-card-title-stacked', textWidth(term) + textWidth(phonetic) + 12 > title.clientWidth);
  };
  const observer = new ResizeObserver(update);
  const stop = () => {
    observer.disconnect();
    if (stopWordCardTitle === stop) stopWordCardTitle = undefined;
  };
  stopWordCardTitle = stop;
  observer.observe(title);
  document.fonts.ready.then(() => {
    if (stopWordCardTitle === stop) update();
  });
  update();
}

dialog.addEventListener('close', () => {
  if (!dialog.open) stopWordCardTitle?.();
});
window.addEventListener('pagehide', () => stopWordCardTitle?.());

export async function wordDetail(word, book, canReview = false, { paper = false } = {}) {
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
  stopWordCardTitle?.();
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
  if (portraitMap.matches || canReview || paper) {
    releaseImages(dialog);
    dialog.dataset.view = 'word-card';
    dialog.setAttribute('aria-labelledby', 'word-card-title');
    dialog.innerHTML = `<header class="word-card-header">
      <div><h2 id="word-card-title" lang="en">${esc(word.term)}</h2>${ipa ? `<span class="phonetic" lang="en">/${esc(ipa)}/</span>` : ''}</div>
      ${button('收好', 'close', '', 'btn word-card-pill')}</header>
      <div class="detail-card word-card-body" tabindex="0" role="region" aria-label="词条正文">
        <div>${picture ? art(picture, 'detail-art', '', true) : '<div class="detail-art" aria-hidden="true"></div>'}</div>
        <div>
          <p class="word-card-meaning">${esc([word.pos, word.meaning].filter(Boolean).join('  '))}</p>
          <p class="word-card-example" lang="en">${esc(word.example)}</p>
          <p class="word-card-translation">${esc(word.translation)}</p>
          ${button('听例句', `speak/${id}/example`, 'volume-2', 'btn word-card-pill word-card-listen')}
          ${button('单词发音', `speak/${id}/term`, 'volume-2', 'btn word-card-pill word-card-listen')}
          ${notes}
        </div>
      </div>${canReview ? button('复习这个词', `review-word/${id}`, '', 'btn word-card-review') : ''}`;
    decorateImages(dialog);
    if (!dialog.open) dialog.showModal();
    layoutWordCardTitle();
    return;
  }
  const bookmarked = bookmarkedTerms().has(familiarityKey(word));
  showDialog('单词详情', `<div class="detail-card">
    ${picture ? art(picture, 'detail-art', '', true) : ''}
    <div class="term-head"><h3 lang="en">${esc(word.term)}</h3>${lightPicker(word, book)}${iconButton('听单词', `speak/${id}/term`, 'volume-2')}</div>
    ${ipa ? `<p class="phonetic">/${esc(ipa)}/</p>` : ''}
    <p class="meaning">${esc(word.pos)} ${esc(word.meaning)}</p>
    ${word.example ? `<blockquote><p lang="en">${esc(word.example)}</p><small>${esc(word.translation)}</small>
    ${iconButton('听例句', `speak/${id}/example`, 'volume-2')}</blockquote>` : ''}
    ${word.review ? `<blockquote><p lang="en">${esc(word.review)}</p><small>${esc(word.reviewTranslation)}</small>
    ${iconButton('听复习句', `speak/${id}/review`, 'volume-2')}</blockquote>` : ''}
    ${notes}<div class="actions">${button(bookmarkLabel(bookmarked), `save/${id}`, 'bookmark')}</div></div>`);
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

const widgetLabels = ['潮汐邮票', '翻面猜词', '灯塔来信', '下一站', '图解词典', '动词放映机', '一词两面', '票根放映匣'];
const widgetShapes = ['compact', 'compact', 'wide', 'wide', 'tall', 'wide', 'wide', 'wide'];
const widgetChoicesKey = 'fructose-widget-preview';
const widgetPeriod = () => Math.floor(Date.now() / 1800000);
const wrapWidgetIndex = (index, count) => ((index % count) + count) % count;

function readWidgetChoices() {
  try {
    const choices = JSON.parse(localStorage.getItem(widgetChoicesKey));
    if (Array.isArray(choices)) return choices;
  } catch {}
  return [];
}

function widgetWord(word, index, side, phonetics, book, chapterByWord) {
  if (!word) return '<div class="widget-preview-empty"><strong>还没有单词</strong><span>点书签，把词收进这本书</span></div>';
  const ipa = [1, 4].includes(index) && state.settings.phonetics !== false ? wordPhonetic(phonetics, word) : '';
  const artKey = (word.art || word.id) === 'junior-13' ? 'junior-13-horns' : word.art || word.id;
  const back = index === 1 && side === 1;
  const showMeaning = index !== 1 && !(index === 3 && side === 1);
  const title = index === 3 ? book.label : index === 2 ? 'AIR MAIL    ➤' : widgetLabels[index];
  const tag = index === 1 ? 'button' : 'div';
  const flip = index === 1 ? ` type="button" data-widget-control="flip" data-widget-index="1"
      aria-label="${back ? '点击卡片看单词' : '点击卡片翻看释义'}"` : '';
  const dictionary = index === 4;
  const chapter = String(chapterByWord.get(word.id) || 0).padStart(2, '0');
  return `<${tag} class="widget-preview-word"${flip}>
    ${dictionary ? `<div class="widget-preview-field"><span>${title}</span><span lang="en">FIELD NOTES / ${chapter}</span></div>` : ''}
    ${artKey ? art(artKey, 'widget-preview-art') : ''}
    <span class="widget-preview-copy">
      ${index !== 0 && !dictionary ? `<span class="widget-preview-caption">${esc(title)}</span>` : ''}
      <strong lang="${back ? 'zh' : 'en'}">${esc(back ? word.meaning : word.term)}</strong>
      ${back ? `<span lang="en">${esc(word.term)}</span>` : ''}
      ${ipa && !back ? `<span class="widget-preview-phonetic" lang="en">/${esc(ipa)}/</span>` : ''}
      ${showMeaning ? `<span data-widget-meaning>${esc(index === 2 ? [word.pos, word.meaning].filter(Boolean).join(' ') : word.meaning)}</span>` : ''}
      ${[2, 3, 4].includes(index) && word.example ? `<small lang="en">${esc(word.example)}</small>` : ''}
      ${[2, 3, 4].includes(index) && showMeaning && word.translation ? `<small data-widget-translation>${esc(word.translation)}</small>` : ''}
    </span>
  </${tag}>`;
}

function widgetLesson(lesson, index, side) {
  const reading = lesson?.readings?.[side];
  if (!reading) return '<div class="widget-preview-empty"><strong>暂无课程内容</strong></div>';
  return `<div class="widget-preview-word">
    ${reading.art ? art(reading.art, 'widget-preview-art') : ''}
    <div class="widget-preview-copy">
      <span class="widget-preview-caption">${widgetLabels[index]}</span>
      <strong lang="en">${esc(reading.term || lesson.key)}</strong>
      <span>${esc(reading.meaning)}</span>
      <small lang="en">${esc(reading.example)}</small>
      <small>${esc(reading.translation)}</small>
    </div>
  </div>`;
}

function widgetTicket(ticket) {
  if (!ticket) return '<div class="widget-preview-empty"><strong>票根待收藏</strong><span>学会一站的全部单词，收进第一张票</span></div>';
  const ticketArt = ticket.source?.startsWith('assets/Art/')
    ? ticket.source.slice(11).replace(/\.webp$/, '') : ticket.source;
  return `<div class="widget-preview-ticket">
    ${ticketArt ? art(ticketArt, 'widget-ticket-art') : ''}
    <span>${esc(ticket.caption)}</span>
    <strong>${esc(ticket.name)}</strong>
    ${ticket.meaning ? `<small>${esc(ticket.meaning)}</small>` : ''}
    ${ticket.stamp ? `<b>${esc(ticket.stamp)}</b>` : ''}
  </div>`;
}

async function widgetGalleryView(book) {
  const [words, stations, lessonData, phonetics, catalog] = await Promise.all([
    allWords(book.id),
    groups(book.id),
    json('data/widget-lessons.json'),
    state.settings.phonetics !== false ? json('data/widget-phonetics.json').catch(() => ({})) : {},
    books()
  ]);
  const byId = new Map(words.map(word => [word.id, word]));
  const nextUnstudied = stations.find(row => row.words.some(id => {
    const word = byId.get(id);
    if (!word) return false;
    const record = familiarity(word, book.id);
    return !record || (record.previewOnly && record.light !== 'blue');
  }));
  const focus = stations.find(row => row.id === draftChapter(mapStationDraft(book.id))) ||
    nextUnstudied || stations.find(row => !state.stations[`${book.id}/${row.id}`]) || stations.at(-1);
  const routeWords = (focus?.words || []).map(id => byId.get(id)).filter(Boolean);
  const terms = new Set(words.map(word => word.term.toLocaleLowerCase()));
  const lessons = key => {
    const all = lessonData[key] || [];
    const matching = all.filter(entry => terms.has(entry.key.toLocaleLowerCase()));
    return matching.length ? matching : all;
  };
  const tickets = collectedTickets();
  const chapterByWord = new Map(stations.flatMap(row => row.words.map(id => [id, row.id])));
  const cards = [
    { kind: 'word', pool: words, size: widgetShapes[0] },
    { kind: 'word', pool: words, size: widgetShapes[1] },
    { kind: 'word', pool: words, size: widgetShapes[2] },
    { kind: 'route', pool: routeWords.length ? routeWords : words, size: widgetShapes[3] },
    { kind: 'word', pool: words, size: widgetShapes[4] },
    { kind: 'lesson', pool: lessons('verbs'), size: widgetShapes[5] },
    { kind: 'lesson', pool: lessons('senses'), size: widgetShapes[6] },
    { kind: 'ticket', pool: tickets, size: widgetShapes[7] }
  ];
  const choices = readWidgetChoices();
  const preview = async (index, period, tap) => {
    const card = cards[index];
    const ticket = card.kind === 'ticket';
    const lesson = card.kind === 'lesson';
    const offset = ticket || lesson ? 0 : index;
    const item = card.pool[wrapWidgetIndex(period + offset, card.pool.length)];
    const token = ticket ? `tickets/${period}/${card.pool.length}` : `${item?.key || item?.id || ''}/${period}`;
    const count = ticket ? card.pool.length : lesson ? item?.readings.length : item && [1, 3].includes(index) ? 2 : 0;
    const saved = choices[index];
    let side = count && saved?.token === token && Number.isInteger(saved.side) ? wrapWidgetIndex(saved.side, count) : 0;
    if (count && tap?.token === token) {
      side = wrapWidgetIndex(tap.tab ?? (side + tap.step), count);
      choices[index] = { token, side };
      try { localStorage.setItem(widgetChoicesKey, JSON.stringify(choices)); } catch {}
    }
    const buttonAttrs = control => `type="button" data-widget-control="${control}" data-widget-index="${index}"`;
    let body;
    let controls = '';
    if (lesson) {
      body = widgetLesson(item, index, side);
      controls = (item?.readings || []).slice(0, 3).map((reading, tab) =>
        `<button ${buttonAttrs('tab')} data-widget-side="${tab}" aria-pressed="${tab === side}">${esc(reading.tab)}</button>`).join('');
    } else if (ticket) {
      const position = wrapWidgetIndex(period + side, count);
      body = widgetTicket(count ? await ticketWidgetFace(card.pool[position], catalog) : null);
      if (count) {
        controls = `${count > 1 ? `<button ${buttonAttrs('previous')} aria-label="上一张票根">${icon('chevron-left')}</button>` : ''}
          <span>${position + 1}/${count}</span>
          ${count > 1 ? `<button ${buttonAttrs('next')} aria-label="下一张票根">${icon('chevron-right')}</button>` : ''}`;
      }
    } else {
      body = widgetWord(item, index, side, phonetics, book, chapterByWord);
      if (item && index === 1) controls = `<button ${buttonAttrs('flip')}>${side ? '看单词' : '翻看释义'} ${icon('rotate-ccw')}</button>`;
      if (item && index === 3) controls = `<button ${buttonAttrs('flip')} aria-label="${side ? '显示释义' : '隐藏释义'}">${side ? '显示' : '隐藏'}</button>`;
    }
    return {
      token,
      markup: `<div class="widget-preview-content" data-widget-content="${index}">${body}</div>
        ${controls ? `<div class="widget-preview-controls">${controls}</div>` : ''}`
    };
  };
  const manual = '长按桌面空白处，打开「添加小组件」或「安卓小部件」，选择「果糖单词」。';
  const period = widgetPeriod();
  const views = await Promise.all(cards.map((_, index) => preview(index, period)));
  const initial = cards.map((card, index) => {
    return `<article class="widget-preview-row">
      <header><h2>${widgetLabels[index]}</h2><button type="button" class="widget-add" data-widget-install="${index}" aria-label="添加${widgetLabels[index]}">添加到桌面</button></header>
      <div class="widget-preview-frame widget-preview-${card.size}" data-widget-frame="${index}">${views[index].markup}</div>
    </article>`;
  }).join('');
  return {
    markup: `<div class="widget-gallery">
        <header class="check-in-header"><a href="#settings" class="icon-btn" aria-label="返回设置">${icon('arrow-left')}</a><h1>桌面小组件</h1></header>
        <p class="widget-gallery-notice">由于安卓目前各平台商店未过审，因此无法使用小组件功能，请大家耐心等等</p>
        <h2 class="widget-gallery-title">桌面小组件预览</h2>
        <p class="widget-gallery-hint">${navigator.userAgent.toLowerCase().includes('miui')
          ? '小米桌面或负一屏显示卡片时，按半小时切换单词和票根。小部件中心展示需通过小米审核。'
          : '单词和票根会定时更换。具体刷新时间由手机系统安排。'}</p>
        <div class="widget-gallery-list">${initial}</div>
        <p class="widget-gallery-manual">${manual}</p>
      </div>`,
    setup(root) {
      const revisions = cards.map(() => 0);
      const onClick = async event => {
        const control = event.target.closest('[data-widget-control]');
        if (control) {
          const index = Number(control.dataset.widgetIndex);
          const frame = control.closest('[data-widget-frame]');
          const action = control.dataset.widgetControl;
          const controlIndex = [...frame.querySelectorAll('[data-widget-control]')].indexOf(control);
          const revision = ++revisions[index];
          const view = await preview(index, widgetPeriod(), {
            token: views[index].token,
            tab: action === 'tab' ? Number(control.dataset.widgetSide) : undefined,
            step: action === 'previous' ? -1 : 1
          });
          if (!frame.isConnected || revision !== revisions[index]) return;
          const focused = document.activeElement === control;
          views[index] = view;
          releaseImages(frame);
          frame.innerHTML = view.markup;
          decorateImages(frame);
          if (focused) frame.querySelectorAll('[data-widget-control]')[controlIndex]?.focus({ preventScroll: true });
          return;
        }
        const install = event.target.closest('[data-widget-install], [data-widget-frame]');
        if (install) {
          const index = Number(install.dataset.widgetInstall ?? install.dataset.widgetFrame);
          showDialog(`从桌面添加${widgetLabels[index]}`, `<p>${manual}</p><div class="actions">${button('知道了', 'close', '')}</div>`);
        }
      };
      root.addEventListener('click', onClick);
      return () => {
        root.removeEventListener('click', onClick);
        revisions.forEach((_, index) => { revisions[index]++; });
        root.querySelectorAll('[data-widget-frame]').forEach(releaseImages);
      };
    }
  };
}

export async function widgetsView(mode, current, book) {
  if (!mode || mode === 'gallery') return widgetGalleryView(book);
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
