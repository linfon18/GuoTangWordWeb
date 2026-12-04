import { state, dateKey, streak, dueWords, wordKey } from './store.js';
import { groups, wordsAt, decorateImages } from './data.js';
import { art, cover, esc, enc, icon, iconButton, button, link, title, empty, search, number, main, onSearch } from './ui.js';

const maps = { primary: 'board-01', junior: 'map-junior', senior: 'board-senior', cet4: 'map-cet4',
  cet6: 'map-cet6', '01': 'cover', ielts: 'scene-ielts', toefl: 'scene-toefl',
  postgrad: 'scene-postgrad', tem8: 'cet6-22', custom: 'guide-mail' };
export const stageKey = (book, id) => `${book}/${id}`;
const dateFormat = new Intl.DateTimeFormat('zh-CN', { month: 'long', day: 'numeric', weekday: 'long' });

export function setupMap(book, stations) {
  onSearch(query => {
    const listing = main.querySelector('#trail');
    if (listing) {
      listing.innerHTML = stationRows(book, stations, query);
      decorateImages(listing);
    }
  });
}

export function mapView(book, stations) {
  const today = state.days[dateKey()]?.length || 0;
  const due = dueWords().length;
  const completed = stations.filter(row => state.stations[stageKey(book.id, row.id)]).length;
  const next = stations.find(row => !state.stations[stageKey(book.id, row.id)]) || stations[0];
  const summary = `<div class="stats">
      <div><span class="stat-icon mint">${icon('book-open')}</span><span>今日学习<strong>${today}<small> / ${state.settings.goal} 词</small></strong></span></div>
      <div><span class="stat-icon gold">${icon('flame')}</span><span>连续学习<strong>${streak()}<small> 天</small></strong></span></div>
      <a href="#review"><span class="stat-icon blue">${icon('rotate-ccw')}</span><span>待复习<strong>${due}<small> 词</small></strong></span>${icon('chevron-right', 'stat-arrow')}</a>
    </div>`;
  return `<div class="date-line">${icon('calendar-days')} ${dateFormat.format(new Date())}</div>
    ${title('旅行地图', '', link('切换词书', 'books', 'repeat-2', 'btn secondary'))}
    <section class="map-hero" aria-label="${esc(book.title)}">
      ${art(maps[book.id], 'hero-image')}
      <div class="hero-content">
        <span class="hero-label">${icon('compass')}${esc(book.label)}</span>
        <h2>${esc(book.title)}</h2>
        <p>${esc(book.subtitle)}</p>
        ${next ? link(state.resume?.book === book.id ? '继续学习' : '出发', state.resume?.book === book.id
          ? 'study' : `station/${book.id}/${next.id}`, 'arrow-right', 'btn hero-btn') : link('打开采词簿', 'custom', 'arrow-right', 'btn hero-btn')}
      </div>
    </section>
    ${summary}
    <section class="route-section">
      <div class="section-head"><div><h2>站点目录</h2><p>已完成 ${completed} / ${stations.length} 站</p></div>${search('搜索站名、站号或单词')}</div>
      <div class="trail" id="trail">${stationRows(book, stations, '')}</div>
    </section>`;
}

function stationRows(book, stations, query) {
  const all = query ? stations.filter(row =>
    `${row.id} 第${row.id}站 ${row.title} ${row.terms}`.toLowerCase().includes(query.toLowerCase())) : stations;
  const firstOpen = stations.find(row => !state.stations[stageKey(book.id, row.id)]);
  if (!all.length) return empty('map-pin', query ? '没有相符的站点' : '这本词书还没有站点',
    query ? '' : link('去采词', 'custom', 'plus'));
  return all.slice(0, query ? 100 : all.length).map(row => {
    const done = Boolean(state.stations[stageKey(book.id, row.id)]);
    const active = firstOpen === row;
    return `<a class="trail-row ${active ? 'current' : ''}" href="#station/${book.id}/${row.id}">
      <span class="trail-index ${done ? 'done' : ''}">${done ? icon('check') : String(row.id).padStart(2, '0')}</span>
      <span class="trail-text"><strong>${esc(row.title)}</strong><small>${row.count} 词${done ? ' · 已盖章' : ''}</small></span>
      ${active ? '<span class="trail-current">下一站</span>' : ''}${icon('chevron-right')}
    </a>`;
  }).join('');
}

export function shelfView(books) {
  return `${title('我的书架', `${books.length} 本词书`)}
    <div class="shelf">${books.map(book => `<article class="book">
      <a class="book-art" href="#book/${book.id}">${art(cover(book.id), '', book.title)}</a>
      <div class="book-info"><small>${esc(book.label)}</small><h2>${esc(book.title)}</h2>
        <p>${book.id === 'custom' ? `${Object.keys(state.saved).length + Object.keys(state.custom).length} 词`
          : `${number(book.wordCount)} 词 · ${number(book.stationCount)} 站`}</p>
        ${book.id === state.book ? '<span class="book-active">当前词书</span>' : link('打开词书', `book/${book.id}`, 'arrow-right', 'text-btn')}
      </div></article>`).join('')}</div>`;
}

export function bookView(book, stations) {
  return `${link('返回书架', 'books', 'arrow-left', 'back-link')}
    <div class="book-detail">${art(cover(book.id))}<div><span class="eyebrow">${esc(book.label)}</span>
      <h1>${esc(book.title)}</h1><p>${esc(book.subtitle)}</p>
      <p>${number(book.wordCount)} 词 · ${stations.length} 站</p>
      <div class="actions">${button('设为当前词书', `switch/${book.id}`, 'map', 'btn primary')}
      ${link('本书速查', `words/${book.id}`, 'list')}
      ${book.id !== 'custom' ? button('下载离线词书', `offline/${book.id}`, 'download') : ''}</div></div></div>
    <div class="section-head"><h2>站点目录</h2>${search('搜索站名、站号或单词')}</div>
    <div id="trail" class="trail">${stationRows(book, stations, '')}</div>`;
}

export function wordRows(words, book, { remove = false } = {}) {
  if (!words.length) return empty('book-open', '没有找到符合条件的单词');
  return `<div class="word-list">${words.map(word => {
    const id = `${book || word.book}/${enc(word.id)}`;
    const record = state.records[wordKey(book || word.book, word.id)];
    return `<article class="word-row">
      <button class="word-open" type="button" data-action="word/${id}"><strong lang="en">${esc(word.term)}</strong><span>${esc(word.pos)} ${esc(word.meaning)}</span></button>
      ${record ? `<span class="tag ${record.level < 0 ? 'warm' : ''}">${record.level < 0 ? '待复习' : '已记住'}</span>` : ''}
      ${iconButton('听单词', `speak/${id}/term`, 'volume-2')}
      ${remove ? iconButton('从个人词书移除', `remove/${id}`, 'trash-2') : iconButton('收藏单词', `save/${id}`, 'bookmark',
        `aria-pressed="${Boolean(state.saved[wordKey(book || word.book, word.id)])}"`)}
    </article>`;
  }).join('')}</div>`;
}

export function stationView(book, details) {
  const { group, words, index, collection } = details;
  const done = state.stations[stageKey(book.id, group.id)];
  const fallback = book.id === '01' ? `01-${String(Math.min(index * 5 + 1, 25)).padStart(2, '0')}` : maps[book.id];
  return `${link('返回地图', book.id === state.book ? 'map' : `book/${book.id}`, 'arrow-left', 'back-link')}
    <section class="station-banner">${art(group.art || fallback)}<div><span class="eyebrow">第 ${esc(group.id)} 站${done ? ' · 已盖章' : ''}</span>
    <h1>${esc(group.title)}</h1><p>${esc(group.ticket)} · ${words.length} 词</p>
    <div class="actions">${button(done ? '重温本站' : '从这站开始', `start/${book.id}/${group.id}`, 'play', 'btn primary')}
      ${button('直接测一测', `quiz/${book.id}/${group.id}`, 'zap')}</div></div></section>
    <div class="section-head"><h2>本站单词</h2><div class="actions">
      ${index > 0 ? link('上一站', `station/${book.id}/${collection[index - 1].id}`, 'arrow-left', 'text-btn') : ''}
      ${index + 1 < collection.length ? link('下一站', `station/${book.id}/${collection[index + 1].id}`, 'arrow-right', 'text-btn') : ''}
    </div></div>${wordRows(words, book.id)}`;
}

export async function stationLookup(book, id) {
  return wordsAt(book.id, id, await groups(book.id));
}
