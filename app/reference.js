import { state, save, familiarity } from './store.js';
import { allWords, decorateImages, json } from './data.js';
import { lightPicker, wordRows } from './travel.js';
import { art, button, empty, enc, esc, icon, iconButton, link, main, onSearch, search, showDialog, title } from './ui.js';

export async function referenceView(mode, book) {
  const heading = { words: '随身词册', dictionary: '图解词典', custom: '我的采词簿', curriculum: '课标词表', tools: '旅行手册' }[mode];
  if (mode === 'catalog') {
    const books = await json('data/books.json');
    return `${title('总词录', '', link('图解词典', 'dictionary', 'search'))}
      <div class="manual-links">${books.map(book => link(book.label, book.id === 'custom' ? 'custom' : `words/${book.id}`, 'book-open')).join('')}</div>
      <div class="section-head"><h2>课标</h2><div class="actions">${link('课标词表', 'curriculum', 'list')}${link('旅行手册', 'tools', 'compass')}</div></div>`;
  }
  if (mode === 'tools') {
    return `${title(heading)}<div class="manual-links">
      ${link('图解词典', 'dictionary', 'search', 'btn secondary')}
      ${link('课标词表', 'curriculum', 'list', 'btn secondary')}
      ${link('动词放映机', 'widgets/verbs', 'panel-top', 'btn secondary')}
      ${link('一词两面', 'widgets/senses', 'layers', 'btn secondary')}
      ${link('我的采词簿', 'custom', 'bookmark', 'btn secondary')}
      ${link('随身词册', `words/${book.id}`, 'book-open', 'btn secondary')}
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

export async function setupReference(mode, book, showWords) {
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
    region.innerHTML = list.length ? `${wordRows(list, modeBook, { remove: mode === 'custom' })}${more}`
      : empty(mode === 'custom' ? 'bookmark' : 'search', mode === 'custom' && !query ? '还没有收藏的单词' : '没有找到符合条件的单词');
    region.querySelector('#load-more')?.addEventListener('click', () => { limit += 40; update(); });
  }
  filter?.addEventListener('change', () => { limit = 40; update(); });
  onSearch(value => { query = value.toLowerCase(); limit = 40; update(); });
  update();
}

export async function wordDetail(word, book) {
  const phonetics = state.settings.phonetics !== false ? await json('data/widget-phonetics.json').catch(() => ({})) : {};
  const ipa = phonetics[`${word.id}|${word.term.trim()}`] || phonetics[word.term.trim().toLowerCase()];
  const id = `${book}/${enc(word.id)}`;
  showDialog('单词详情', `<div class="detail-card">
    ${word.art ? art(word.art, 'detail-art') : ''}
    <div class="term-head"><h3 lang="en">${esc(word.term)}</h3>${lightPicker(word, book)}${iconButton('听单词', `speak/${id}/term`, 'volume-2')}</div>
    ${ipa ? `<p class="phonetic">/${esc(ipa)}/</p>` : ''}
    <p class="meaning">${esc(word.pos)} ${esc(word.meaning)}</p>
    ${word.aliases?.length ? `<p>课标同条收录 · ${esc(word.aliases.join(' / '))}</p>` : ''}
    ${word.page ? `<p>课标第 ${esc(word.page)} 页</p>` : ''}
    ${word.example ? `<blockquote><p lang="en">${esc(word.example)}</p><small>${esc(word.translation)}</small>
    ${iconButton('听例句', `speak/${id}/example`, 'volume-2')}</blockquote>` : ''}
    ${word.review ? `<blockquote><p lang="en">${esc(word.review)}</p><small>${esc(word.reviewTranslation)}</small>
    ${iconButton('听复习句', `speak/${id}/review`, 'volume-2')}</blockquote>` : ''}
    <div class="actions">${button(state.saved[`${book}/${word.id}`] ? '移除书签' : '收藏单词', `save/${id}`, 'bookmark')}
    ${button('复习这个词', `review-word/${id}`, 'rotate-ccw')}</div></div>`);
  decorateImages(document.querySelector('#dialog'));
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
