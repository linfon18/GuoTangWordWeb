import { bookmarkedTerms, state, dateKey, draftChapter, streak, reviewWords, wordKey, familiarity, familiarityForKey, familiarityKey, legacyFamiliarity, mapStationDraft, recoveredWordKeys, studyDayCount } from './store.js';
import { allWords, artPath, baseGroups, groups, json, wordPhonetic, wordsAt } from './data.js';
import { art, bookmarkLabel, cover, esc, enc, glassBack, icon, iconButton, button, lampFace, paperBookmark, link, title, empty, search, number, main, onSearch } from './ui.js';
import { drawStationMarkers } from './station-marker.js';
import { setupMapGlass } from './map-glass.js';

const maps = { primary: 'board-01', junior: 'map-junior', senior: 'board-senior', cet4: 'map-cet4',
  cet6: 'map-cet6', '01': 'cover', ielts: 'scene-ielts', toefl: 'scene-toefl',
  postgrad: 'scene-postgrad', tem8: 'cet6-22', custom: 'guide-mail' };
export const stageKey = (book, id) => `${book}/${id}`;
const dateFormat = new Intl.DateTimeFormat('zh-CN', { month: 'long', day: 'numeric', weekday: 'long' });
const offsets = { '01': 36, primary: 90, junior: 0, senior: 6, cet4: 12, cet6: 48,
  ielts: 18, toefl: 24, postgrad: 72, tem8: 30, custom: 42 };

export function terrain(book, sheet) {
  if (sheet === 0) return `route-${book}`;
  const primary = [8, 47, 82, 79];
  const plate = book === 'primary' && sheet <= primary.length ? primary[sheet - 1]
    : ((offsets[book] || 0) + sheet - 1) % 102;
  return `map-plate-${String(plate).padStart(2, '0')}`;
}

export const portraitMap = matchMedia('(orientation: portrait)');

export async function stationTerms(book) {
  if (!Object.keys(state.lights).length) return {};
  const index = book === 'custom' ? {} : (await json('data/mastery-index.json').catch(() => ({})))[book] || {};
  if (book !== 'custom' && !state.bookChanges[book]) return index;
  const byId = new Map();
  if (book !== 'custom') {
    for (const row of await baseGroups(book)) {
      row.words.forEach((id, i) => {
        const term = index[row.id]?.[i];
        if (term) byId.set(id, term);
      });
    }
    for (const word of state.bookChanges[book].extras) byId.set(word.id, familiarityKey(word));
  } else {
    for (const word of await allWords(book)) byId.set(word.id, familiarityKey(word));
  }
  return Object.fromEntries((await groups(book)).map(row => [row.id, row.words.map(id => byId.get(id))]));
}

function stationFamiliarity(book, id, term) {
  if (term) return familiarityForKey(term) || legacyFamiliarity(book, id);
  const record = state.records[wordKey(book, id)];
  return record && familiarity(record, book);
}

export function masteredCount(book, row, terms) {
  return row.words.filter((id, i) => stationFamiliarity(book, id, terms[row.id]?.[i])?.light === 'blue').length;
}

function outstanding(record) {
  return !record || (record.previewOnly && record.light !== 'blue');
}

function stationOutstanding(book, row, terms) {
  return row.words.some((id, i) => outstanding(stationFamiliarity(book, id, terms[row.id]?.[i])));
}

function nextUnstudied(book, stations, terms) {
  return stations.find(row => stationOutstanding(book, row, terms));
}

export function stationFinished(book, row, terms) {
  return Boolean(row?.count) && !stationOutstanding(book, row, terms);
}

export function stationStudyWords(words, book) {
  const unstudied = words.filter(word => outstanding(familiarity(word, book)));
  return unstudied.length ? unstudied : words.filter(word => familiarity(word, book)?.light !== 'blue');
}

export function collectTickets(book, stations, terms, receipt) {
  const awards = [];
  const date = new Date();
  const pictureWord = book === 'custom' ? receipt?.receiptPicture?.customID : receipt?.receiptPicture?.id;
  const recoveredKeys = recoveredWordKeys(receipt);
  for (const row of stations) {
    const key = stageKey(book, row.id);
    const mastered = row.count > 0 && masteredCount(book, row, terms) === row.count;
    const finished = receipt?.station === row.id && stationFinished(book, row, terms);
    const hasStamp = Boolean(state.stations[key] || state.tickets[key]);
    const stamp = Boolean(finished && receipt.earnedStamp) || (!hasStamp && (finished || mastered));
    const ticket = mastered && !state.tickets[key];
    if (!ticket && !stamp) continue;
    const issued = receipt?.finishedOn || dateKey(date);
    state.stations[key] ||= new Date(`${issued}T00:00:00`).getTime();
    if (receipt?.book === book && receipt.station === row.id && !receipt.dailyReview &&
      ['G', 'P', 'S'].includes(receipt.stampActor)) {
      state.stampActors[key] = receipt.stampActor;
    }
    if (ticket) {
      state.tickets[key] = { book, id: row.id, title: row.title, name: row.ticket, art: row.art, date: date.toISOString() };
      if (pictureWord && row.words.includes(pictureWord)) state.tickets[key].pictureWord = pictureWord;
      const byKey = new Map(row.words.map(id => [wordKey(book, id), id]));
      const recovered = [...recoveredKeys].map(key => byKey.get(key)).filter(Boolean);
      if (recovered.length) state.tickets[key].recovered = recovered;
    }
    awards.push({ book, row, ticket, stamp });
  }
  return awards;
}

export function setupMap(book, stations, target) {
  onSearch(query => {
    const listing = main.querySelector('#trail');
    if (listing) listing.innerHTML = stationRows(book, stations, query, target);
  });
  const stopMarkers = drawStationMarkers(main);
  const glass = setupMapGlass(main.querySelector('.atlas'));
  const route = main.querySelector('.atlas-scroll');
  const sheet = route?.querySelector('[data-current]');
  if (!sheet) return () => {
    stopMarkers?.();
    glass.stop();
  };
  let image = main.querySelector('.atlas-art');
  const sections = Array.from(route.children);
  let selected = sheet.dataset.art;
  image.dataset.plate = selected;
  let pending;
  let finishTransition;
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

  function discardPending() {
    pending?.removeAttribute('src');
    pending = undefined;
  }

  async function showTerrain(plate) {
    discardPending();
    if (plate === image.dataset.plate) return;
    const next = new Image();
    pending = next;
    next.className = 'atlas-art';
    next.alt = '';
    next.dataset.plate = plate;
    next.src = artPath(plate);
    try {
      await next.decode();
    } catch {
      if (pending === next) discardPending();
      return;
    }
    if (pending !== next) return;
    pending = undefined;

    finishTransition?.();
    const previous = image;
    image = next;
    glass.terrain(next);
    if (!previous.naturalWidth || state.settings.reduceMotion || reducedMotion.matches || !next.animate) {
      previous.replaceWith(next);
      return;
    }
    previous.after(next);
    const fade = next.animate([{ opacity: 0 }, { opacity: 1 }], 300);
    finishTransition = () => {
      finishTransition = undefined;
      fade.onfinish = null;
      fade.cancel();
      previous.remove();
    };
    fade.onfinish = finishTransition;
  }

  route.scrollTop = Math.max(sheet.offsetTop + sheet.offsetHeight - route.clientHeight, 0);
  const updateTerrain = () => {
    const center = route.scrollTop + route.clientHeight / 2;
    const current = sections.find(section => section.offsetTop + section.offsetHeight > center);
    if (current && current.dataset.art !== selected) {
      selected = current.dataset.art;
      showTerrain(selected);
    }
  };
  route.addEventListener('scroll', updateTerrain, { passive: true });
  updateTerrain();
  return () => {
    stopMarkers?.();
    glass.stop();
    route.removeEventListener('scroll', updateTerrain);
    discardPending();
    finishTransition?.();
  };
}

export function mapStudyTarget(book, stations, terms) {
  const draft = mapStationDraft(book);
  const active = !state.resume?.dailyReview && Boolean(draft);
  const outstanding = nextUnstudied(book, stations, terms);
  const station = stations.find(row => row.id === draftChapter(draft)) || outstanding ||
    stations.find(row => masteredCount(book, row, terms) < row.count);
  const focusChapter = state.resume?.book === book ? draftChapter(state.resume) : null;
  const focus = stations.find(row => row.id === focusChapter) || outstanding || stations.at(-1);
  return { station, focus, active, label: active && draft.finishedOn ? '查看结算' : '继续学习' };
}

function stationMarker(row, known, focused, stamped) {
  const mastered = row.count > 0 && known === row.count;
  const kind = mastered ? 'mastered' : stamped ? 'stamped' : focused ? 'active' : 'normal';
  const [baseWidth, height] = mastered ? [79, 78] : focused ? [73, 64] : [64, 55];
  const width = baseWidth + (String(row.id).length - 1) * 7;
  return `<canvas class="stop-number" aria-hidden="true" data-marker="${kind}" data-number="${row.id}"
    width="${width}" height="${height}" style="--marker-width:${width}px;--marker-height:${height}px">${row.id}</canvas>`;
}

export function mapView(book, stations, page, terms, catalog, target) {
  if (!stations.length) return `<section class="atlas-empty" aria-label="旅行地图">
    <h1>这本词书还没有站点</h1>
    ${link('去书架选词书', 'books')}
  </section>`;
  const today = studyDayCount(dateKey());
  const completed = stations.filter(row => state.stations[stageKey(book.id, row.id)]).length;
  const portrait = portraitMap.matches;
  const due = portrait ? 0 : reviewWords(catalog).length;
  const { station: next, focus, active, label } = target;
  const continueClasses = 'btn primary atlas-continue';
  const continueAction = active ? link(label, 'study', 'travel-plane', continueClasses)
    : next ? button(label, `start/${book.id}/${next.id}`, 'travel-plane', continueClasses) : '';
  const sheetCount = Math.ceil(stations.length / 5);
  const requested = /^\d+$/.test(page || '') ? Number(page) : Math.floor(stations.indexOf(focus) / 5);
  const sheet = Math.max(0, Math.min(requested, sheetCount - 1));
  const board = index => {
    const stops = stations.slice(index * 5, index * 5 + 5);
    const xs = [.34, .61, .39, .64, .4];
    const points = stops.map((_, i) => ({
      x: (index % 2 ? 1 - xs[i] : xs[i]) * 100,
      y: 100 - (i + .5) / stops.length * 100
    }));
    const road = [...points];
    if (portrait && index > 0) road.unshift({ x: 50, y: 100 });
    if (portrait && index + 1 < sheetCount) road.push({ x: 50, y: 0 });
    const path = road.slice(1).reduce((commands, point, i) => {
      const previous = road[i];
      const middle = (previous.y + point.y) / 2;
      return `${commands} C ${previous.x},${middle} ${point.x},${middle} ${point.x},${point.y}`;
    }, `M ${road[0].x},${road[0].y}`);
    return `<div class="atlas-board" style="--stops:${stops.length}" data-art="${terrain(book.id, index)}" ${index === sheet ? 'data-current' : ''}>
      <div class="atlas-track">
        <svg class="atlas-line" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <path class="atlas-path" d="${path}" vector-effect="non-scaling-stroke"/>
          <path class="atlas-dashes" d="${path}" vector-effect="non-scaling-stroke"/>
        </svg>
        ${stops.map((row, index) => {
          const { x, y } = points[index];
          const key = stageKey(book.id, row.id);
          const stamped = Boolean(state.stations[key] || state.tickets[key]);
          const known = masteredCount(book.id, row, terms);
          const focused = focus === row;
          return `<a class="atlas-stop ${x > 50 ? 'facing-left' : ''}" ${focused ? 'aria-current="step"' : ''}
            href="#station/${book.id}/${row.id}" style="--x:${x}%;--y:${y}%" aria-label="第 ${esc(row.id)} 站，${esc(row.title)}，已掌握 ${known}/${row.count}">
            ${stationMarker(row, known, focused, stamped)}<span class="stop-caption"><strong${book.id === '01' ? '' : ' class="wide-caption"'}>${esc(row.title)}</strong>
            <small>${known}/${row.count}</small></span></a>`;
        }).join('')}
      </div>
    </div>`;
  };
  return `<div class="atlas-layout">
    <section class="atlas" aria-label="旅行地图">
      ${art(terrain(book.id, sheet), 'atlas-art')}
      <header class="atlas-header"><h1 class="atlas-title">
        <button type="button" class="atlas-book" data-action="map-today/${book.id}">
          <strong>${esc(book.label)}</strong><small>${icon('travel-sun')} ${today ? `今日学习 ${today} 词` : '今日还未学习'}</small>
        </button>
      </h1></header>
      <div class="${portrait ? 'atlas-scroll' : 'atlas-route'}" ${portrait ? 'tabindex="0" aria-label="滚动旅行路线"' : ''}>
        ${portrait ? Array.from({ length: sheetCount }, (_, i) => board(sheetCount - 1 - i)).join('') : board(sheet)}
      </div>
      ${portrait ? '' : `<div class="atlas-pages">
        <a href="#map/${Math.max(sheet - 1, 0)}" class="icon-btn" aria-label="上一张地图" ${sheet === 0 ? 'aria-disabled="true" tabindex="-1"' : ''}>${icon('chevron-left')}</a>
        <span>${sheet + 1} / ${sheetCount}</span>
        <a href="#map/${Math.min(sheet + 1, sheetCount - 1)}" class="icon-btn" aria-label="下一张地图" ${sheet + 1 === sheetCount ? 'aria-disabled="true" tabindex="-1"' : ''}>${icon('chevron-right')}</a>
      </div>`}
      <footer class="atlas-actions">
        ${link('复习模式', 'review', 'travel-review')}
        ${continueAction}
      </footer>
    </section>
    ${portrait ? '' : `<section class="atlas-directory">
      <div class="date-line">${icon('calendar-days')} ${dateFormat.format(new Date())}</div>
      ${title('站点目录', `已盖章 ${completed} / ${stations.length} 站`, link('切换词书', 'books', 'repeat-2'))}
      <div class="atlas-stats"><a href="#journal">${icon('flame')} 连续学习 ${streak()} 天</a><a href="#review">${icon('rotate-ccw')} 待复习 ${due} 词</a></div>
      ${search('搜索站名、站号或单词')}
      <div class="trail" id="trail">${stationRows(book, stations, '', target)}</div>
    </section>`}
  </div>`;
}

function stationRows(book, stations, query, target) {
  const all = query ? stations.filter(row =>
    `${row.id} 第${row.id}站 ${row.title} ${row.terms}`.toLowerCase().includes(query.toLowerCase())) : stations;
  const firstOpen = target ? target.station : stations.find(row => !state.stations[stageKey(book.id, row.id)]);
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

export function shelfView(books, atlas) {
  const collected = new Map();
  for (const key of new Set([...Object.keys(state.stations), ...Object.keys(state.tickets)])) {
    const [id] = key.split('/');
    collected.set(id, (collected.get(id) || 0) + 1);
  }
  const jackets = books.map(book => {
    const current = book.id === state.book;
    // The special edition has no counts in the Android shelf manifest.
    const wordCount = book.id === '01' ? 25 : book.wordCount;
    const chapterCount = book.id === '01' ? 5 : book.chapterCount;
    return `<a class="book" href="#book/${book.id}" aria-label="${esc(book.label)}"${current ? ' aria-describedby="current-shelf-book"' : ''}>
      ${bookJacket(book, atlas.books[book.id], current)}
      <span class="book-info">${wordCount} 词 · ${collected.get(book.id) || 0} / ${chapterCount} 站</span>
    </a>`;
  });
  return `<div class="book-shelf-view">${title('我的书架', '', link('总词录', 'catalog', 'list'))}
    <div class="shelf">${jackets.join('')}</div></div>`;
}

function bookJacket(book, design, current = false) {
  return `<span class="book-art" style="--jacket-cloth:#${esc(design?.color || '2A6159')}">${art(cover(book.id))}
    <span class="jacket-label"><small>${esc(design?.code)}</small><strong>${esc(book.label)}</strong><span>${esc(book.title)}</span></span>
    <canvas class="jacket-spine" data-journal-stock="jacket-spine" aria-hidden="true"></canvas>
    ${current ? `<span class="book-ribbon" id="current-shelf-book" title="当前词书" aria-label="当前词书">${icon('bookmark')}<canvas data-journal-stock="jacket-ribbon" aria-hidden="true"></canvas></span>` : ''}
    <canvas class="jacket-edge" data-journal-stock="edges" aria-hidden="true"></canvas>
  </span>`;
}

export function bookView(book, stations, atlas) {
  const design = atlas.books[book.id];
  const progress = new Set([...Object.keys(state.stations), ...Object.keys(state.tickets)]
    .filter(key => key.startsWith(`${book.id}/`))).size;
  const wordCount = new Set(stations.flatMap(station => station.words)).size;
  const hasDirectory = stations.length > 0;
  return `<section class="book-leaf" style="--book-color:#${esc(design.color)};--book-night:#${esc(design.accent)}">
    <header class="check-in-header book-leaf-header">
      ${glassBack('books', '返回书架')}<span>${esc(book.label)}</span>
    </header>
    ${hasDirectory ? `<form class="book-lookup">
      <input type="search" aria-label="本书速查" placeholder="速查单词、中文或站点" autocomplete="off" enterkeyhint="search">
      <button type="button" class="icon-btn book-lookup-clear" aria-label="清除搜索" hidden>${icon('x')}</button>
    </form><p class="book-lookup-count" role="status" hidden></p>` : ''}
    <div class="book-leaf-scroll">
      <div class="book-leaf-directory">
        <div class="book-leaf-summary">${bookJacket(book, design)}<div>
          <span class="book-leaf-code">${esc(design.code)}</span><h1>${esc(book.title)}</h1><p>${esc(book.subtitle)}</p>
          <p class="book-leaf-count">${wordCount} 词 · 已盖章 ${progress}/${stations.length} 站</p>
          ${book.id !== 'custom' ? button('下载离线词书', `offline/${book.id}`, 'download', 'btn secondary book-leaf-download') : ''}
        </div></div>
        ${hasDirectory ? `<div class="book-leaf-stations"><h2>站点目录</h2>${stations.map(station =>
          `<div class="book-leaf-station">
            <button type="button" class="book-leaf-toggle" data-book-station="${esc(station.id)}" aria-expanded="false">
              <span>${String(station.id).padStart(2, '0')}</span><strong>${esc(station.title)}</strong>${icon('chevron-down')}
            </button>
            <div class="book-leaf-words" hidden></div>
          </div>`).join('')}</div>` : `<div class="book-leaf-empty">${art('bookmark-guide-G')}<div>
          <h2>点书签，收藏单词</h2><p>学习时轻点单词旁的书签，它就会出现在这本词书里。</p>
        </div></div>`}
      </div>
      <div class="book-lookup-results" hidden></div>
    </div>
    ${hasDirectory ? `<footer class="book-leaf-footer">
      ${button('切换到这本词书的地图', `switch/${book.id}`, 'arrow-right', 'btn primary book-leaf-switch')}
    </footer>` : ''}
  </section>`;
}

export function wordRows(words, book, { remove = false } = {}) {
  if (!words.length) return empty('book-open', '没有找到符合条件的单词');
  const bookmarks = remove ? null : bookmarkedTerms();
  return `<div class="word-list">${words.map(word => {
    const id = `${book || word.book}/${enc(word.id)}`;
    const saved = bookmarks?.has(familiarityKey(word));
    return `<article class="word-row">
      <button class="word-open" type="button" data-action="word/${id}"><strong lang="en">${esc(word.term)}</strong><span>${esc(word.pos)} ${esc(word.meaning)}</span></button>
      ${lightPicker(word, book || word.book)}
      ${iconButton('听单词', `speak/${id}/term`, 'volume-2')}
      ${remove ? iconButton('从个人词书移除', `remove/${id}`, 'trash-2') : iconButton(bookmarkLabel(saved), `save/${id}`, 'bookmark',
        `aria-pressed="${saved}"`)}
    </article>`;
  }).join('')}</div>`;
}

export function lightPicker(word, book, light = familiarity(word, book)?.light, station = false) {
  const id = `${book}/${enc(word.id)}`;
  const states = [['red', '不会'], ['yellow', '模糊'], ['blue', '已会']];
  const index = Math.max(0, states.findIndex(([color]) => color === light));
  const [color, label] = states[index];
  const [next] = states[(index + 1) % states.length];
  return `<button type="button" class="word-light${station ? ' station-light' : ''}" data-light="${color}" data-action="light/${id}/${next}"
    title="${label} · 切换熟悉度" aria-label="${esc(word.term)}：${label}，切换熟悉度">${lampFace(color)}</button>`;
}

export function stationProgress(book, { group, words, collection }, terms) {
  const key = stageKey(book, group.id);
  const next = nextUnstudied(book, collection, terms);
  const drafts = book === state.book ? state : state.bookDrafts[book];
  const drafted = draftChapter(drafts?.resume) === group.id ||
    drafts?.parkedStations.some(item => draftChapter(item) === group.id);
  const open = Boolean(drafted || !next || group.id <= next.id);
  const known = words.filter(word => familiarity(word, book)?.light === 'blue').length;
  const mastered = words.length > 0 && known === words.length;
  let label = drafted ? '继续当前进度' : state.stations[key] || state.tickets[key] ? '重温本站' : '从这站开始';
  if (mastered) label = '本站已通关';
  else if (!open) label = '完成前一站后开放';
  else if (!words.length) label = '本站暂无单词';
  return { known, label, open, mastered, disabled: !open || mastered || !words.length, collected: Boolean(state.tickets[key]) };
}

export function stationView(book, details, terms, phonetics) {
  const { group, words, index, bannerArt } = details;
  const bookmarks = bookmarkedTerms();
  const { known, label, open, mastered, disabled, collected } = stationProgress(book.id, details, terms);
  const fallback = book.id === '01' ? `01-${String(Math.min(index * 5 + 1, 25)).padStart(2, '0')}` : maps[book.id];
  const back = book.id === state.book ? 'map' : `book/${book.id}`;
  return `<div class="station-paper" data-locked="${!open}">
    <header class="station-paper-header">
      ${glassBack(back)}
      <span>${esc(book.label)}</span>
    </header>
    <section class="station-paper-banner">
      ${art(bannerArt || group.art || fallback, '', '', true)}
      <div><strong>第 ${esc(group.id)} 站</strong><h1>${esc(group.title)}</h1></div>
    </section>
    <section class="station-paper-list">
      <div class="station-paper-heading"><h2>本站单词</h2><output id="station-known">已记住 ${known}/${words.length}</output></div>
      <div class="station-paper-words">${words.map(word => {
        const id = `${book.id}/${enc(word.id)}`;
        const ipa = wordPhonetic(phonetics, word);
        const saved = bookmarks.has(familiarityKey(word));
        return `<article class="station-paper-word">
          ${lightPicker(word, book.id, undefined, true)}
          <button type="button" class="station-paper-term" data-action="word/${esc(id)}" aria-label="${esc(`查看 ${word.term}`)}">
            <span><strong lang="en">${esc(word.term)}</strong>${ipa ? `<small lang="en">/${esc(ipa)}/</small>` : ''}</span>
            <span>${esc(word.meaning)}</span>
          </button>
          ${paperBookmark(`save/${id}`, saved)}
        </article>`;
      }).join('')}</div>
    </section>
    <p id="station-ticket" class="station-paper-ticket">${collected ? '已收藏' : '通关票根'} · ${esc(group.ticket)}</p>
    <footer class="station-paper-dock"><button id="station-start" type="button" data-action="start/${book.id}/${group.id}"
      data-mastered="${mastered}" ${disabled ? 'disabled' : ''}>${label}</button></footer>
  </div>`;
}

export async function stationLookup(book, id) {
  const [visible, original] = await Promise.all([
    groups(book.id), groups(book.id, { includeRemoved: true })
  ]);
  const details = await wordsAt(book.id, id, visible);
  const originalGroup = original.find(group => group.id === details.group.id);
  const first = details.byId.get(originalGroup?.words[0]);
  return { ...details, bannerArt: first?.art };
}
