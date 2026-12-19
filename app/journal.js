import { bookmarkedTerms, dateKey, familiarityKey, playerAvatar, state, streak, studyDayCount } from './store.js';
import { json, wordPhonetic } from './data.js';
import { art, button, empty, enc, esc, glassBack, glassSettings, icon, iconButton, link, paperBookmark, title } from './ui.js';
import { lightPicker, portraitMap, wordRows } from './travel.js';

let calendarSelection;
const monthNames = ['一月', '二月', '三月', '四月', '五月', '六月', '七月', '八月', '九月', '十月', '十一月', '十二月'];

function journalCheckIn(label, day, count, origin) {
  const date = new Date(`${day}T12:00:00`);
  return `<button type="button" class="journal-week-check-in" data-action="check-in/${day}/${origin}" aria-label="${label}">
    <span class="journal-check-in-print" aria-hidden="true"><span>${art('journal-counter')}<span class="journal-check-in-caption"><i></i><b>✓</b></span></span></span>
    <span><strong>${label}</strong><small>${date.getMonth() + 1}月${date.getDate()}日 星期${'日一二三四五六'[date.getDay()]} · ${count} 词</small></span>
    <span class="journal-check-in-next" aria-hidden="true">›</span></button>`;
}

export function journalHome(catalog, atlas, pocket) {
  const now = new Date();
  const today = dateKey(now);
  const days = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6 + index);
    const key = dateKey(date);
    const count = studyDayCount(key);
    const className = `${key === today ? 'today' : ''}${count ? ' studied' : ''}`;
    return `<button type="button" data-action="check-in/${key}/journal" class="${className}" style="--day-index:${index}" aria-label="${key}，${count} 个词">
      <span class="week-star" aria-hidden="true">${count ? '★' : '✦'}</span>
      <small>${'日一二三四五六'[date.getDay()]}</small><strong>${date.getDate()}</strong><small>${count ? `${count}词` : '·'}</small></button>`;
  }).join('');
  const count = studyDayCount(today);
  const checkIn = count ? journalCheckIn('生成今日签到卡', today, count, 'journal') : '今天背了 0 个词';
  const stampKeys = new Set([...Object.keys(state.stations),
    ...Object.entries(state.tickets).filter(([key, ticket]) => key === `${ticket.book}/${ticket.id}`).map(([key]) => key)]);
  const albums = catalog.map(book => {
    const details = atlas.books[book.id];
    const color = /^[a-f\d]{6}$/i.test(details?.color) ? `#${details.color}` : '#214d68';
    const collected = [...stampKeys].filter(key => key.startsWith(`${book.id}/`)).length;
    return `<a class="journal-album" data-cover-book="${esc(book.id)}" href="#journal/album/${book.id}" style="--album:${color}" aria-label="${esc(book.label)}集章册">
      <canvas class="journal-album-stock" data-journal-stock="cover" aria-hidden="true"></canvas>
      <span class="journal-album-label"><small>${esc(details?.code)}</small><canvas class="journal-album-mark" aria-hidden="true"></canvas>
      <strong>旅行集章册</strong><span>${esc(book.label)}</span><small>已收集 ${collected} 枚</small></span>
      <canvas class="journal-album-edges" data-journal-stock="edges" aria-hidden="true"></canvas></a>`;
  }).join('');
  return `<div class="journal-home">
    <header class="journal-heading"><h1>旅行手帐</h1>
      ${glassSettings()}</header>
    <button type="button" class="journal-shop" data-action="journal-shop">${art('01-07')}
      <strong>果糖杂货铺</strong><span class="journal-shop-arrow" aria-hidden="true">↗</span></button>
    <button type="button" class="journal-thanks" data-action="journal-thanks">
      <canvas class="journal-stock" data-journal-stock="envelope" aria-hidden="true"></canvas>
      <strong>赞助果糖单词</strong><span>选一张感谢票  →</span></button>
    <section class="journal-week">
      <canvas class="journal-stock" data-journal-stock="week" aria-hidden="true"></canvas>
      <a href="#journal/days" class="journal-week-head" aria-label="学习周历，打开日历"><div><small>${now.getFullYear()} 年 ${now.getMonth() + 1} 月</small>
      <h2>${icon('travel-moon')}<span>学习周历</span></h2></div><span>日历  ›</span></a>
      <div class="journal-week-days"><canvas class="journal-stock" data-journal-stock="route" aria-hidden="true"></canvas>${days}</div>
      <div class="journal-week-foot">${checkIn}</div>
    </section>
    <div class="journal-albums" role="group" aria-label="旅行集章册">${albums}</div>
    ${pocket}
  </div>`;
}

export function drawCalendarRings(root) {
  const ratio = Math.min(devicePixelRatio || 1, 3);
  for (const ring of root.querySelectorAll('.calendar-rings canvas')) {
    ring.width = Math.round(14 * ratio);
    ring.height = Math.round(18 * ratio);
    const context = ring.getContext('2d');
    if (!context) continue;
    context.scale(ring.width / 14, ring.height / 18);
    context.fillStyle = '#662323';
    context.beginPath();
    context.ellipse(10, 13.5, 4, 3.5, 0, 0, Math.PI * 2);
    context.fill();
    const metal = context.createLinearGradient(2, 1, 11, 16);
    metal.addColorStop(0, '#fff3cf');
    metal.addColorStop(.5, '#f5c168');
    metal.addColorStop(1, '#bb7432');
    context.strokeStyle = metal;
    context.lineWidth = 4;
    context.lineCap = 'round';
    context.beginPath();
    context.ellipse(7, 11, 5, 9, 0, 188 * Math.PI / 180, 334 * Math.PI / 180);
    context.stroke();
    context.beginPath();
    context.moveTo(11.5, 7);
    context.lineTo(11.5, 13);
    context.stroke();
  }
}

async function calendarView(selection) {
  const today = dateKey();
  const input = selection || calendarSelection || today;
  const day = /^\d{4}-\d{2}$/.test(input) ? (today.startsWith(input) ? today : `${input}-01`) : input;
  const selected = new Date(`${day}T12:00:00`);
  const date = /^\d{4}-\d{2}-\d{2}$/.test(day) && selected.getFullYear() > 0 && dateKey(selected) === day
    ? selected : new Date(`${today}T12:00:00`);
  const key = dateKey(date);
  calendarSelection = key;
  const year = date.getFullYear();
  const month = date.getMonth();
  const monthDay = value => {
    const result = new Date(date);
    result.setMonth(value, 1);
    return result;
  };
  const lastDay = value => {
    const result = monthDay(value + 1);
    result.setDate(0);
    return result.getDate();
  };
  const turn = (delta, label, glyph) => {
    const target = monthDay(month + delta);
    target.setDate(Math.min(date.getDate(), lastDay(month + delta)));
    if (target.getFullYear() < 1 || target.getFullYear() > Math.max(year, new Date().getFullYear() + 10)) {
      return `<button class="icon-btn" type="button" aria-label="${label}" disabled><span aria-hidden="true">${glyph}</span></button>`;
    }
    return `<a class="icon-btn" href="#journal/days/${dateKey(target)}" data-month-turn="${delta}"
      aria-label="${label}" title="${label}"><span aria-hidden="true">${glyph}</span></a>`;
  };
  const offset = (monthDay(month).getDay() + 6) % 7;
  const length = lastDay(month);
  const weekdays = [...'一二三四五六日'].map(name => `<span class="weekday">${name}</span>`).join('');
  const cells = Array.from({ length: 42 }, (_, index) => {
    const number = index - offset + 1;
    if (number < 1 || number > length) return '<span aria-hidden="true"></span>';
    const dateInMonth = monthDay(month);
    dateInMonth.setDate(number);
    const cell = dateKey(dateInMonth);
    const count = studyDayCount(cell);
    return `<a class="day${count ? ' studied' : ''}" href="#journal/days/${cell}"
      ${cell === key ? 'aria-current="date"' : ''} aria-label="${cell}，${count} 词">
      <span>${number}</span>${count ? `<small>${count}词</small>` : ''}</a>`;
  }).join('');
  const count = studyDayCount(key);
  const records = state.days[key] || [];
  const words = records.map(id => state.records[id]).filter(word => typeof word?.term === 'string' && !word.id?.startsWith('imported-'))
    .map(word => ({ word, sortKey: familiarityKey(word).toLowerCase() }))
    .sort((first, second) => {
      if (first.sortKey === second.sortKey) return 0;
      return first.sortKey < second.sortKey ? -1 : 1;
    })
    .map(({ word }) => word);
  const missing = records.map(id => {
    const word = state.records[id];
    if (!word) return `<p class="calendar-unknown-word">${esc(id)}</p>`;
    return word.id?.startsWith('imported-') ? `<p class="calendar-unknown-word">${esc(word.term)}</p>` : '';
  }).join('');
  const phonetics = words.length && state.settings.phonetics !== false
    ? await json('data/widget-phonetics.json').catch(() => ({})) : {};
  const bookmarks = bookmarkedTerms();
  const rows = words.map(word => {
    const target = `${word.book}/${enc(word.id)}`;
    const ipa = wordPhonetic(phonetics, word);
    const saved = bookmarks.has(familiarityKey(word));
    return `<article class="station-paper-word calendar-word">
      ${lightPicker(word, word.book)}
      <button type="button" class="station-paper-term" data-action="word/${esc(target)}" aria-label="${esc(`查看 ${word.term}`)}">
        <span><strong lang="en">${esc(word.term)}</strong>${ipa ? `<small lang="en">/${esc(ipa)}/</small>` : ''}</span>
        <span>${esc(word.meaning)}</span>
      </button>
      ${paperBookmark(`save/${target}`, saved)}
    </article>`;
  }).join('');
  const recordList = records.length
    ? `${rows}${missing}`
    : '<p>这一天的旧手帐只记录了数量。</p>';
  return `<div class="journal-calendar">
    <header class="check-in-header">
      ${glassBack('journal', '旅行手帐')}<h1>学习日历</h1>
    </header>
    <section class="calendar">
      <div class="calendar-head"><div class="calendar-rings" aria-hidden="true">${'<canvas></canvas>'.repeat(8)}</div>
        <div class="calendar-heading">
          <button type="button" class="calendar-pick" data-action="calendar-pick/${key.slice(0, 7)}-01" aria-label="选择日期">
            <small>${year} 年 ﹀</small><strong>${monthNames[month]}</strong>
          </button>
          ${art('reaction-good', 'calendar-reaction')}
          <div class="calendar-arrows">${turn(-1, '上个月', '&lsaquo;')}${turn(1, '下个月', '&rsaquo;')}</div>
        </div>
      </div>
      <div class="month-pages"><div class="month-grid">${weekdays}${cells}</div></div>
    </section>
    <section class="calendar-records">${count ? `${journalCheckIn('查看签到卡', key, count, 'calendar')}
      <h2>这天遇见的词</h2>${recordList}`
      : '<p>这一天还没有学习记录</p>'}</section>
  </div>`;
}

export function captureCalendarPage(grid) {
  if (!grid) return null;
  const origin = grid.getBoundingClientRect();
  if (!origin.width || !origin.height) return null;
  const unit = devicePixelRatio || 1;
  const width = Math.max(1, Math.round(origin.width * unit));
  const height = Math.max(1, Math.round(origin.height * unit));
  const scale = Math.min(1, Math.fround(770 / Math.max(width, height)));
  const canvas = document.createElement('canvas');
  canvas.className = 'month-page-bitmap';
  canvas.setAttribute('aria-hidden', 'true');
  try {
    canvas.width = Math.max(1, Math.round(Math.fround(width * scale)));
    canvas.height = Math.max(1, Math.round(Math.fround(height * scale)));
    const context = canvas.getContext('2d');
    if (!context) return null;
    context.scale(unit * scale, unit * scale);
    context.fillStyle = getComputedStyle(grid).backgroundColor;
    context.fillRect(0, 0, origin.width, origin.height);
    for (const cell of grid.querySelectorAll('.weekday, .day')) {
      const bounds = cell.getBoundingClientRect(), style = getComputedStyle(cell);
      context.fillStyle = style.backgroundColor;
      context.beginPath();
      context.roundRect(bounds.left - origin.left, bounds.top - origin.top, bounds.width, bounds.height,
        parseFloat(style.borderTopLeftRadius) || 0);
      context.fill();
      for (const label of cell.children.length ? cell.children : [cell]) {
        const text = label.firstChild;
        if (text?.nodeType !== Node.TEXT_NODE) continue;
        const range = document.createRange();
        const lines = [];
        let offset = 0;
        for (const char of text.data) {
          range.setStart(text, offset);
          offset += char.length;
          range.setEnd(text, offset);
          const rect = range.getBoundingClientRect(), last = lines.at(-1);
          if (last && Math.abs(last.rect.top - rect.top) < 1) last.text += char;
          else lines.push({ text: char, rect });
        }
        const font = getComputedStyle(label);
        context.font = `${font.fontWeight} ${font.fontSize} ${font.fontFamily}`;
        context.fillStyle = font.color;
        for (const { text, rect } of lines) {
          const metrics = context.measureText(text);
          const baseline = Number.isFinite(metrics.fontBoundingBoxAscent + metrics.fontBoundingBoxDescent)
            ? (rect.height + metrics.fontBoundingBoxAscent - metrics.fontBoundingBoxDescent) / 2 : parseFloat(font.fontSize) * .85;
          context.fillText(text, rect.left - origin.left, rect.top - origin.top + baseline);
        }
      }
    }
    const copy = grid.cloneNode(true);
    copy.append(canvas);
    return copy;
  } finally {
    if (!canvas.parentElement) canvas.width = canvas.height = 0;
  }
}

export function releaseCalendarPage(page) {
  if (!page) return;
  for (const canvas of page.querySelectorAll('.month-page-bitmap')) canvas.width = canvas.height = 0;
  page.remove();
}

export function tearCalendarPage(pages, previous, direction, onFinish) {
  const current = pages?.querySelector('.month-grid');
  if (!current || !previous) {
    releaseCalendarPage(previous);
    return;
  }
  const { width, height } = current.getBoundingClientRect();
  if (!width || !height) {
    releaseCalendarPage(previous);
    return;
  }
  const forwards = direction > 0;
  const page = forwards ? previous : captureCalendarPage(current);
  if (!page) {
    releaseCalendarPage(previous);
    return;
  }
  for (const copy of forwards ? [page] : [previous, page]) {
    copy.classList.add('month-page-copy');
    copy.setAttribute('aria-hidden', 'true');
    copy.inert = true;
    pages.append(copy);
  }
  page.classList.add('month-page-tear');
  const float = Math.fround;
  const unit = devicePixelRatio || 1;
  const physicalWidth = Math.round(width * unit), physicalHeight = Math.round(height * unit);
  // Android converts camera distance from pixels to inches, then Skia uses 72pt.
  const camera = float(float(physicalWidth * 4 / Math.round(160 * unit)) * 72) / unit;
  const shift = float(-physicalWidth * float(.19));
  const drop = float(physicalHeight + float(physicalWidth * float(.23)));
  const dp = value => Math.round(float(float(value) * float(unit)));
  const sheenX = dp(7) / unit, sheenY = dp(35) / unit;
  const sheenLength = Math.hypot(sheenX, sheenY);
  page.style.setProperty('--tear-sheen-angle', `${180 - Math.atan2(sheenX, sheenY) * 180 / Math.PI}deg`);
  page.style.setProperty('--tear-sheen-mid', `${sheenLength * Math.fround(.28)}px`);
  page.style.setProperty('--tear-sheen-end', `${sheenLength}px`);
  page.style.setProperty('--tear-sheen-height', `${dp(38) / unit}px`);

  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let frame;
  let stopped = false;
  const stop = () => {
    if (stopped) return;
    stopped = true;
    cancelAnimationFrame(frame);
    motion.removeEventListener('change', stop);
    window.removeEventListener('resize', stop);
    resize.disconnect();
    releaseCalendarPage(previous);
    if (page !== previous) releaseCalendarPage(page);
    onFinish();
  };
  const resize = new ResizeObserver(() => {
    const bounds = current.getBoundingClientRect();
    if (bounds.width !== width || bounds.height !== height) stop();
  });
  resize.observe(current);
  motion.addEventListener('change', stop);
  window.addEventListener('resize', stop);
  const paint = progress => {
    progress = float(progress);
    const lift = float(Math.sin(Math.PI * progress));
    const edge = Array.from({ length: 85 }, (_, index) => {
      const across = float(index / 84);
      const depth = Math.max(0, Math.min(1, float(float(progress * float(2.15)) - float(float(1 - across) * float(1.1)))));
      const tooth = float(float(8 + (index % 2 ? float(2.8) : 0)) + float(7 * across));
      const y = float(float(depth * float(unit)) * tooth);
      return `${float(across * physicalWidth) / unit}px ${y / unit}px`;
    });
    page.style.clipPath = `polygon(${edge.join(',')},${physicalWidth / unit}px ${physicalHeight / unit}px,0px ${physicalHeight / unit}px)`;
    const x = float(shift * progress) / unit;
    const y = float(float(drop * progress) * progress) / unit;
    page.style.transform = `translate(${x}px, ${y}px) perspective(${camera}px)
      rotateX(${float(-25 * lift)}deg) rotateY(${float(5.5 * lift)}deg) rotateZ(${float(9 * progress)}deg)`;
    page.style.setProperty('--tear-sheen', Math.round(float(lift * 255)) / 255);
  };
  paint(forwards ? 0 : 1);
  const start = performance.now();
  const update = now => {
    const elapsed = Math.min(1, (now - start) / 460);
    if (elapsed === 1) return stop();
    const eased = float(float(Math.cos(float(float(elapsed) + 1) * Math.PI) / 2) + .5);
    paint(forwards ? eased : float(1 - eased));
    frame = requestAnimationFrame(update);
  };
  frame = requestAnimationFrame(update);
  return stop;
}

export function journalView(tab, selection) {
  if (tab !== 'saved') return calendarView(selection);
  const links = `<nav class="tabs" aria-label="学习手帐">${[['days', '学习日历'], ['tickets', '票根收藏'], ['saved', '最近收藏']]
    .map(([key, label]) => `<a href="#journal/${key}" ${tab === key ? 'aria-current="page"' : ''}>${label}</a>`).join('')}</nav>`;
  const words = Object.values(state.saved).reverse();
  const content = words.length ? wordRows(words) : empty('bookmark', '还没有收藏的单词', link('去学单词', 'map', 'arrow-right'));
  return `${link('旅行手帐', 'journal', 'arrow-left', 'back-link')}
    ${title('最近收藏', `连续学习 ${streak()} 天`)}${links}${content}`;
}

const settingsChevron = '<span class="settings-chevron" aria-hidden="true">  ›</span>';

function reviewGoalRow(goal) {
  return `<button class="settings-row" type="button" data-action="review-goal">
    <span>每日复习目标</span><span><span data-review-goal-value>${esc(goal)} 个词</span>${settingsChevron}</span></button>`;
}

function settingsAction(label, name, value = '') {
  return `<button class="settings-row" type="button" data-action="${name}">
    <span>${label}</span><span><span data-setting-value>${esc(value)}</span>${settingsChevron}</span></button>`;
}

function readingRateRow(rate) {
  return settingsAction('朗读速度', 'settings-rate', `${Number(rate) === 1 ? '1.0' : rate}×`);
}

function settingsPassport() {
  return `<div class="settings-passport">
    <svg class="passport-outline" aria-hidden="true"><rect x="5.5" y="5.5" rx="16"/></svg>
    <button class="passport-avatar" type="button" data-action="settings-avatar" title="更换头像" aria-label="更换头像">${art(playerAvatar())}
      <svg class="passport-avatar-ring" viewBox="0 0 60 60" aria-hidden="true">
        <circle cx="30" cy="30" r="29.5"/><circle cx="30" cy="30" r="26.5" stroke-dasharray="2 2"/>
      </svg>
    </button>
    <div class="passport-name"><span>旅人证</span><strong>${esc(state.settings.name)}</strong></div>
    <button class="passport-edit" type="button" data-action="settings-name" title="编辑旅人名称" aria-label="编辑旅人名称"><span aria-hidden="true">✎</span></button>
    <svg class="passport-mark" viewBox="0 0 14 44" aria-hidden="true">
      <circle cx="7" cy="13" r="2.5" fill="none" stroke="currentColor" stroke-width="1.5"/>
      ${[3, 5, 8, 11, 13].map(offset => `<rect x="3" y="${22 + offset}" width="8" height="1"/>`).join('')}
    </svg>
  </div>`;
}

function settingsAppearance() {
  const { theme } = state.settings;
  const puppet = { system: 'S', light: 'G', dark: 'P' }[theme] || 'S';
  const modes = [['system', '跟随系统', '◐'], ['light', '浅色', '☀'], ['dark', '深色', '☾']];
  return `<div class="settings-harbor" data-theme-choice="${esc(theme)}" aria-hidden="true">
    <canvas width="1020" height="450"></canvas>${art(`puppet-${puppet}`)}
  </div>
  <div class="settings-modes" role="group" aria-label="外观">${modes.map(([key, label, symbol]) =>
    `<button type="button" data-action="settings-theme/${key}" aria-pressed="${theme === key}">
      <span aria-hidden="true">${symbol}</span> ${label}
    </button>`).join('')}</div>`;
}

export const feedbackEmail = 'linfon18@loft.games';
const feedbackMailto = `mailto:${feedbackEmail}?subject=${enc('果糖单词 · 问题反馈')}`;

export function settingsView(offline, book, needsVoice, origin) {
  const { rate, autoplay, sentences, effects, haptics, reduceMotion, goal, phonetics } = state.settings;
  const toggle = (label, name, checked) => `<label class="settings-row">
    <span>${label}</span><input name="${name}" type="checkbox" role="switch" ${checked ? 'checked' : ''}></label>`;
  const section = (group, label, glyph, markup) =>
    `<section class="settings-${group}"><h2>${esc(glyph)}  ${label}</h2>${markup}</section>`;
  return `<div class="settings-paper">
    <header class="check-in-header">${glassBack(origin.replace(/^#/, ''))}<h1>设置</h1></header>
    ${settingsPassport()}
    <div class="settings-sheet">
      ${section('appearance', '外观', '☀', settingsAppearance())}
      ${section('learning', '学习', '▣', `
        <a class="settings-row" href="#widgets"><span>桌面小组件</span><span>8 款${settingsChevron}</span></a>
        ${settingsAction('当前词书', 'settings-books', book.label)}
        ${reviewGoalRow(goal)}
        ${toggle('显示音标', 'phonetics', phonetics !== false)}`)}
      ${section('sound', '声音与动效', '♫', `
        ${toggle('认词时自动朗读', 'autoplay', autoplay)}
        ${toggle('自动播放例句', 'sentences', sentences !== false)}
        ${toggle('交互与答题音效', 'effects', effects !== false)}
        ${toggle('轻触反馈', 'haptics', haptics !== false)}
        ${readingRateRow(rate)}
        ${settingsAction('声线试听', 'voice-samples')}
        ${toggle('减弱动画', 'reduceMotion', reduceMotion)}`)}
      ${section('manual', '旅行手册', '▤', `
        ${settingsAction('使用帮助', 'guide-open')}
        <a class="settings-row" href="#transfer"><span>存档备份与转移</span><span>${settingsChevron}</span></a>`)}
      ${section('feedback', '问题反馈', '✉', `
        <a class="settings-row" href="${feedbackMailto}" data-action="settings-feedback"><span>发送反馈邮件</span><span>${settingsChevron}</span></a>`)}
      ${section('offline', '离线词书', '↓', `
        <a class="settings-row" href="#books"><span>前往书架</span><span>${settingsChevron}</span></a>
        ${settingsAction(offline.includes('all') ? '更新完整词库' : '下载完整词库', 'offline/all',
          offline.includes('all') ? '已下载' : offline.length ? `已下载 ${offline.length} 本` : '')}
        ${book.id !== 'custom' ? settingsAction(offline.includes('all') || offline.includes(book.id) ? '更新当前词书' : '下载当前词书', `offline/${book.id}`, book.label) : ''}
        ${needsVoice ? settingsAction('更新离线朗读', 'offline/voice') : ''}
        ${offline.length ? settingsAction('清除下载', 'clear-offline') : ''}`)}
    </div>
  </div>`;
}
