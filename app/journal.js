import { dateKey, playerAvatar, readingRates, state, streak } from './store.js';
import { coverGlyph, drawStamp } from './album-mark.js';
import { art, button, empty, esc, icon, iconButton, link, title } from './ui.js';
import { portraitMap, wordRows } from './travel.js';

export function journalHome(catalog, atlas, pocket) {
  const now = new Date();
  const today = dateKey(now);
  const days = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6 + index);
    const key = dateKey(date);
    const count = state.days[key]?.length || 0;
    const className = `${key === today ? 'today' : ''}${count ? ' studied' : ''}`;
    return `<button type="button" data-action="check-in/${key}/journal" class="${className}" style="--day-index:${index}" aria-label="${key}，${count} 个词">
      <span class="week-star" aria-hidden="true">${count ? '★' : '✦'}</span>
      <small>${'日一二三四五六'[date.getDay()]}</small><strong>${date.getDate()}</strong><small>${count ? `${count}词` : '·'}</small></button>`;
  }).join('');
  const count = state.days[today]?.length || 0;
  const checkIn = count ? `<button type="button" class="journal-week-check-in" data-action="check-in/${today}/journal" aria-label="生成今日签到卡">
    <span class="journal-check-in-print" aria-hidden="true"><span>${art('journal-counter')}${icon('check')}</span></span>
    <span><strong>生成今日签到卡</strong><small>${now.getMonth() + 1}月${now.getDate()}日 星期${'日一二三四五六'[now.getDay()]} · ${count} 词</small></span>
    ${icon('chevron-right')}</button>` : '今天背了 0 个词';
  const stampKeys = new Set([...Object.keys(state.stations),
    ...Object.entries(state.tickets).filter(([key, ticket]) => key === `${ticket.book}/${ticket.id}`).map(([key]) => key)]);
  const albums = catalog.map(book => {
    const details = atlas.books[book.id];
    const color = /^[a-f\d]{6}$/i.test(details?.color) ? `#${details.color}` : '#214d68';
    const collected = [...stampKeys].filter(key => key.startsWith(`${book.id}/`)).length;
    return `<a class="journal-album" data-cover-book="${esc(book.id)}" href="#journal/album/${book.id}" style="--album:${color}" aria-label="${esc(book.label)}集章册">
      <canvas class="journal-album-stock" aria-hidden="true"></canvas>
      <span class="journal-album-label"><small>${esc(details?.code)}</small><canvas class="journal-album-mark" aria-hidden="true"></canvas>
      <strong>旅行集章册</strong><span>${esc(book.label)}</span><small>已收集 ${collected} 枚</small></span></a>`;
  }).join('');
  return `<div class="journal-home">
    <header class="journal-heading"><h1>旅行手帐</h1>
      <a href="#settings" class="icon-btn" aria-label="设置" title="设置">${icon('settings')}</a></header>
    <button type="button" class="journal-shop" data-action="journal-shop">${art('01-07')}
      <strong>果糖杂货铺</strong>${icon('arrow-right')}</button>
    <button type="button" class="journal-thanks" data-action="journal-thanks"><strong>赞助果糖单词</strong><span>选一张感谢票 ${icon('arrow-right')}</span></button>
    <section class="journal-week">
      <a href="#journal/days" class="journal-week-head" aria-label="学习周历，打开日历"><div><small>${now.getFullYear()} 年 ${now.getMonth() + 1} 月</small>
      <h2>${icon('moon')} 学习周历</h2></div><span>日历 ${icon('chevron-right')}</span></a>
      <div class="journal-week-days">${days}</div>
      <div class="journal-week-foot">${checkIn}</div>
    </section>
    <div class="journal-albums" aria-label="旅行集章册">${albums}</div>
    ${pocket}
  </div>`;
}

export function drawJournalCovers(root) {
  const ratio = Math.min(devicePixelRatio || 1, 3);
  for (const cover of root.querySelectorAll('[data-cover-book]')) {
    drawStamp(cover.querySelector('.journal-album-mark'), coverGlyph(cover.dataset.coverBook), {
      size: Math.round(36 * ratio), ink: [247, 214, 155]
    });
    const stock = cover.querySelector('.journal-album-stock');
    stock.width = Math.round(116 * ratio);
    stock.height = Math.round(164 * ratio);
    const context = stock.getContext('2d');
    if (!context) continue;
    context.scale(ratio, ratio);
    context.lineWidth = .55;
    context.strokeStyle = '#ffffff26';
    for (let index = 0; index < 5; index++) {
      const radius = (.39 + index * .085) * 116;
      context.beginPath();
      context.arc(116 * 1.12, -164 * .08, radius, 0, Math.PI * 2);
      context.stroke();
      context.beginPath();
      context.arc(-116 * .12, 164 * 1.1, radius, 0, Math.PI * 2);
      context.stroke();
    }
  }
}

export function journalView(tab, month, records) {
  const links = `<nav class="tabs" aria-label="学习手帐">${[['days', '学习日历'], ['tickets', '票根收藏'], ['saved', '最近收藏']]
    .map(([key, label]) => `<a href="#journal/${key}" ${tab === key ? 'aria-current="page"' : ''}>${label}</a>`).join('')}</nav>`;
  let content;
  if (tab === 'saved') {
    const words = Object.values(state.saved).reverse();
    content = words.length ? wordRows(words) : empty('bookmark', '还没有收藏的单词', link('去学单词', 'map', 'arrow-right'));
  } else {
    const now = new Date();
    const selected = /^\d{4}-\d{2}$/.test(month || '') ? new Date(`${month}-01T12:00:00`) : now;
    const date = isNaN(selected.getTime()) ? now : selected;
    const year = date.getFullYear();
    const monthIndex = date.getMonth();
    const week = (new Date(year, monthIndex, 1).getDay() + 6) % 7;
    const count = new Date(year, monthIndex + 1, 0).getDate();
    const offset = delta => dateKey(new Date(year, monthIndex + delta, 1)).slice(0, 7);
    const cells = [...'一二三四五六日'].map(day => `<span class="weekday">${day}</span>`);
    for (let i = 0; i < week; i++) cells.push('<span></span>');
    for (let day = 1; day <= count; day++) {
      const key = dateKey(new Date(year, monthIndex, day));
      const total = state.days[key]?.length || 0;
      cells.push(`<button class="day ${total ? 'studied' : ''} ${key === dateKey() ? 'today' : ''}" data-action="day/${key}" aria-label="${key}，${total} 词">
        <span>${day}</span>${total ? `<small>${total} 词</small>` : ''}</button>`);
    }
    content = `<section class="calendar"><div class="section-head"><h2>${year} 年 ${monthIndex + 1} 月</h2>
       <div class="actions">${link('上个月', `journal/days/${offset(-1)}`, 'chevron-left', 'text-btn')}
       ${link('下个月', `journal/days/${offset(1)}`, 'chevron-right', 'text-btn')}</div></div>
       <div class="month-grid">${cells.join('')}</div></section>
       ${records.length ? `<div class="section-head"><h2>今天遇见的词</h2>
       ${button('保存签到卡', 'check-in', 'image')}</div>${wordRows(records)}` : ''}`;
  }
  return `${link('旅行手帐', 'journal', 'arrow-left', 'back-link')}
    ${title(tab === 'saved' ? '最近收藏' : '学习日历', `连续学习 ${streak()} 天`)}${links}${content}`;
}

export function settingsView(offline, book, needsVoice) {
  if (portraitMap.matches) return portraitSettings(offline, book, needsVoice);
  const { name, theme, rate, autoplay, sentences, effects, haptics, reduceMotion, goal, voice } = state.settings;
  const options = (list, selected) => list.map(([key, label]) => `
    <option value="${key}" ${String(selected) === String(key) ? 'selected' : ''}>${label}</option>`).join('');
  return `${link('旅行手帐', 'journal', 'arrow-left', 'back-link')}${title('设置', '')}
    <form id="settings" class="settings-form">
      <section><h2>旅人证</h2><label>旅人名称<input name="name" value="${esc(name)}"></label>
        ${button('更换头像', 'settings-avatar', 'image')}</section>
      <section><h2>声音与外观</h2>
        <label>外观<select name="theme">${options([['system', '跟随系统'], ['light', '浅色'], ['dark', '深色']], theme)}</select></label>
        <label>单词发音<select name="voice">${options([['us', '美音女声 · 课程用声'], ['male', '美音男声'], ['uk', '英音朗读']], voice || 'us')}</select></label>
        ${button('试听当前声线', 'preview-voice', 'headphones', 'text-btn')}
        <label>朗读速度<select name="rate">${options(readingRates.map(value => [Number(value), `${value}×`]), rate)}</select></label>
        <label>认词时自动朗读<input type="checkbox" name="autoplay" ${autoplay ? 'checked' : ''}></label>
        <label>自动播放例句<input type="checkbox" name="sentences" ${sentences !== false ? 'checked' : ''}></label>
        <label>交互与答题音效<input type="checkbox" name="effects" ${effects !== false ? 'checked' : ''}></label>
        <label>轻触反馈<input type="checkbox" name="haptics" ${haptics !== false ? 'checked' : ''}></label>
        <label>减弱动画<input type="checkbox" name="reduceMotion" ${reduceMotion ? 'checked' : ''}></label>
        <label>每日复习目标<input type="number" name="goal" min="1" max="100" value="${esc(goal)}" required></label>
      </section><button class="btn primary">${icon('check')}保存设置</button>
    </form>
    <section class="settings-section"><h2>当前词书</h2>${link('编辑当前词书', 'word-editor', 'book-open')}</section>
    <section class="settings-section"><h2>存档</h2>${link('存档备份与转移', 'transfer', 'download')}</section>
    <section class="settings-section"><h2>离线词书</h2>
      <p>${offline.includes('all') ? '完整词库已下载' : offline.length ? `已下载 ${offline.length} 本词书` : '还没有下载离线词书'}</p>
      <div class="actions">${link('前往书架', 'books', 'library-big')}
      ${offline.includes('all') ? '' : button('下载完整词库', 'offline/all', 'download')}
      ${needsVoice ? button('更新离线朗读', 'offline/voice', 'download') : ''}
      ${offline.length ? button('清除下载', 'clear-offline', 'trash-2') : ''}</div></section>
    <section class="settings-section"><h2>帮助</h2>${button('新手引导', 'guide-open', 'circle-help')}</section>`;
}

function portraitSettings(offline, book, needsVoice) {
  const { name, theme, rate, autoplay, sentences, effects, haptics, reduceMotion, goal, phonetics } = state.settings;
  const action = (label, name, value = '') => `<button class="settings-row" type="button" data-action="${name}">
    <span>${label}</span><span>${esc(value)} ${icon('chevron-right')}</span></button>`;
  const toggle = (label, name, checked) => `<label class="settings-row">
    <span>${label}</span><input name="${name}" type="checkbox" role="switch" ${checked ? 'checked' : ''}></label>`;
  const section = (label, glyph, markup) =>
    `<section><h2>${icon(glyph)} ${label}</h2>${markup}</section>`;
  const mode = { system: 'S', light: 'G', dark: 'P' }[theme] || 'S';
  return `<div class="settings-paper">
    <header class="check-in-header"><a href="#journal" class="icon-btn" aria-label="返回" title="返回">${icon('arrow-left')}</a><h1>设置</h1></header>
    <div class="settings-passport">
      <button class="passport-avatar" type="button" data-action="settings-avatar" title="更换头像" aria-label="更换头像">${art(playerAvatar())}</button>
      <div class="passport-name"><span>旅人证</span><strong>${esc(name)}</strong></div>
      ${iconButton('编辑旅人名称', 'settings-name', 'pencil')}
    </div>
    <div class="settings-sheet">
      ${section('外观', 'sun', `<div class="settings-harbor" data-theme-choice="${esc(theme)}">${art('route-primary')}${art(`puppet-${mode}`)}</div>
      <div class="settings-modes" role="group" aria-label="外观">
        ${[['system', '跟随系统', ''], ['light', '浅色', 'sun'], ['dark', '深色', 'moon']].map(([key, label, glyph]) =>
          `<button type="button" data-action="settings-theme/${key}" aria-pressed="${theme === key}">${glyph ? icon(glyph) : '<span aria-hidden="true">◐</span>'} ${label}</button>`).join('')}</div>`)}
      ${section('学习', 'book-open', `
        <a class="settings-row" href="#widgets"><span>桌面小组件</span><span>8 款 ${icon('chevron-right')}</span></a>
        ${action('当前词书', 'settings-books', book.label)}
        <a class="settings-row" href="#word-editor"><span>编辑当前词书</span>${icon('chevron-right')}</a>
        ${action('每日复习目标', 'review-goal', `${goal} 个词`)}
        ${toggle('显示音标', 'phonetics', phonetics !== false)}`)}
      ${section('声音与动效', 'volume-2', `
        ${toggle('认词时自动朗读', 'autoplay', autoplay)}
        ${toggle('自动播放例句', 'sentences', sentences !== false)}
        ${toggle('交互与答题音效', 'effects', effects !== false)}
        ${toggle('轻触反馈', 'haptics', haptics !== false)}
        ${action('朗读速度', 'settings-rate', `${Number(rate) === 1 ? '1.0' : rate}×`)}
        ${action('声线试听', 'voice-samples')}
        ${toggle('减弱动画', 'reduceMotion', reduceMotion)}`)}
      ${section('旅行手册', 'compass', `
        ${action('使用帮助', 'guide-open')}
        <a class="settings-row" href="#transfer"><span>存档备份与转移</span>${icon('chevron-right')}</a>`)}
      ${section('离线词书', 'download', `
        <a class="settings-row" href="#books"><span>前往书架</span><span>${icon('chevron-right')}</span></a>
        ${offline.includes('all') ? '<p>完整词库已下载</p>' : action('下载完整词库', 'offline/all', offline.length ? `已下载 ${offline.length} 本` : '')}
        ${needsVoice ? action('更新离线朗读', 'offline/voice') : ''}
        ${offline.length ? action('清除下载', 'clear-offline') : ''}`)}
      ${section('问题反馈', 'circle-help', `<a class="settings-row" href="mailto:fructose@shouzhixing.cn"><span>发送反馈邮件</span>${icon('chevron-right')}</a>`)}
    </div>
  </div>`;
}
