import { state } from './store.js';
import { speak } from './sound.js';
import { terrain } from './travel.js';
import { decorateImages } from './data.js';
import { drawStamp, stampGlyph } from './album-mark.js';
import { drawTicketMark, setupTicketPocket, ticketFace } from './tickets.js';
import { captureTicketScene, flyTickets } from './ticket-flight.js';
import { art, button, esc, icon, lampFace } from './ui.js';

const steps = [
  ['欢迎来到果糖单词', '选好词书，从第一站出发。'],
  ['选一本词书', '选择你的英语水平'],
  ['标记熟悉度', '熟悉度会影响单词是否还会再次出现。'],
  ['收藏单词', '点书签，单词就收进「自定义词书」。'],
  ['复习单词', '从地图打开「复习模式」，复习学过的词。'],
  ['收集印章和票根', '首次学完一关就盖章。全关变蓝就能收票，复习或手动点蓝都算。'],
  ['备份学习进度', '在设置里备份，换手机时从文件恢复。'],
  ['开始你的英语单词之旅吧', '']
];

const heading = (text, glyph) =>
  `<div class="guide-demo-title">${icon(glyph)}<strong>${text}</strong><small>演示</small></div>`;
const face = (book, spec, selected) => `<span class="book-art">${art(`jacket-${book.id}`)}
  <span class="jacket-label"><small>${esc(spec?.code)}</small><strong>${esc(book.label)}</strong><span>${esc(book.title)}</span></span>
  <span class="book-ribbon" aria-hidden="true"${selected ? '' : ' hidden'}></span></span>`;
const lights = [['red', '不会'], ['yellow', '模糊'], ['blue', '已会']];

function backupRow(title, glyph, beat, note = '', disabled = false) {
  return `<button type="button" class="guide-backup-row" data-guide-beat="${beat}" ${disabled ? 'disabled' : ''}>
    ${icon(glyph)}<span><strong>${title}</strong>${note ? `<small>${note}</small>` : ''}</span>${icon('chevron-right')}</button>`;
}

function demo(step, book, beat, word, wrong = false, collection = []) {
  if (step === 2) return `${heading('本站单词', 'map')}<div class="guide-demo-row">
    <button type="button" class="guide-lamp" data-guide-beat="${(beat + 1) % 3}" aria-label="切换熟悉度">${lampFace(lights[beat][0])}</button>
    <strong lang="en">ticket</strong><span>车票</span></div>
    <div class="guide-lights">${lights.map(([color, label], index) => `<button type="button" data-guide-beat="${index}" data-light="${index}"
      aria-pressed="${beat === index}">${lampFace(color)}${label}</button>`).join('')}</div>
    <p class="guide-demo-status" data-light="${beat}">${['还没学会的单词', '需要复习的单词', '已经学会的单词'][beat]}</p>`;
  if (step === 3) return `${heading('总词录', 'list')}<div class="guide-demo-word">
    ${art('guide-ticket', 'guide-demo-art')}
    <div class="guide-demo-copy"><div class="guide-demo-row"><strong lang="en">ticket</strong>
      <span class="guide-lamp" role="img" aria-label="模糊">${lampFace('yellow')}</span>
      <button type="button" class="icon-btn" data-guide-beat="${beat ? 0 : 1}" aria-label="${beat ? '取消示范书签' : '试着收藏 ticket'}"
        aria-pressed="${Boolean(beat)}">${icon('bookmark')}</button></div>
      <div class="guide-demo-notes"><strong>${esc(word ? `${word.pos} ${word.meaning}` : '车票')}</strong>
        <button type="button" class="btn guide-demo-listen" data-guide-audio="term">${icon('volume-2')}听发音</button></div>
    </div></div>
    <div class="guide-demo-row guide-demo-saved">${icon('library-big')}<strong>自定义词书</strong><span>${beat ? 'ticket · 1 词' : '0 词'}</span></div>`;
  if (step === 4) {
    const title = ['地图', '复习模式'][beat] || '手帐复习';
    let content;
    if (beat === 0) content = `<div class="guide-review-map">${art(terrain(book.id, 0))}
      <svg class="guide-review-route" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <path d="M27 100 Q30 59 56 49 Q77 29 78 0" vector-effect="non-scaling-stroke" />
        <path d="M27 100 Q30 59 56 49 Q77 29 78 0" vector-effect="non-scaling-stroke" />
      </svg><span class="guide-review-stop" aria-hidden="true">1</span>
      <button type="button" class="btn" data-guide-beat="1">${icon('rotate-ccw')}复习模式</button></div>`;
    else if (beat === 1) content = `<div class="guide-review-banner">${art('guide-ticket')}
      <div><strong>今日重逢</strong><small>1 个待复习词</small></div></div>
      <div class="guide-demo-row"><span class="guide-lamp" role="img" aria-label="模糊">${lampFace('yellow')}</span><strong lang="en">ticket</strong><span>车票</span></div>
      <button type="button" class="btn guide-demo-action" data-guide-beat="2">开始复习</button>`;
    else content = `<p class="guide-question-label">看单词，选词义</p><strong class="guide-question-word" lang="en">ticket</strong>
      <div class="guide-demo-options">${['钥匙', '车票'].map((label, index) => {
        const selected = beat >= 3 && wrong === (index === 0);
        return `<button type="button" class="btn" data-guide-beat="3" data-guide-wrong="${index === 0}"
          aria-pressed="${selected}" ${beat === 4 ? 'disabled' : ''}>${label}</button>`;
      }).join('')}</div>
      ${beat === 4 && !wrong ? '<p class="guide-demo-file">✓  答对了！</p>'
        : `<button type="button" class="btn guide-demo-action" data-guide-beat="${beat === 4 ? 2 : 4}" ${beat < 3 ? 'disabled' : ''}>${beat === 4 ? '再试一次' : '检查'}</button>`}`;
    return `${heading(title, beat === 0 ? 'map' : 'rotate-ccw')}${content}`;
  }
  if (step === 5) {
    const entries = collection.slice(0, 3);
    const tickets = entries.map(({ group, word }, index) => ({
      key: String(group.id),
      label: book.label,
      name: group.ticket,
      serial: `№ ${String(group.id).padStart(3, '0')}`,
      mark: `${book.id.toUpperCase()} · ${String(group.id).padStart(2, '0')}`,
      source: word?.art || group.art || `jacket-${book.id}`,
      glyph: stampGlyph(group, word) || '\u2726'
    }));
    const first = tickets[0];
    const beatAction = beat === 3 ? 2 : beat + 1;
    if (!first) return `${heading('章节结算', 'journal')}<p>这本词书还没有站点。</p>`;
    if (beat === 0) return `${heading('章节结算', 'journal')}
      <div class="guide-ticket-settlement">${lampFace('blue')}${lampFace('blue')}${lampFace('yellow')}
        <strong>首次学完 · 已盖章</strong></div>
      <canvas class="guide-stamp" data-stamp="${esc(first.glyph)}" aria-label="站点印章"></canvas>
      <button type="button" class="btn guide-demo-action" data-guide-beat="${beatAction}">学会最后一个词</button>`;
    if (beat === 1) return `${heading('章节结算', 'journal')}
      <div class="guide-ticket-award">${ticketFace({ ...first, full: true, paper: true })}
        <p>${esc(entries[0].group.title)} · 已盖章</p></div>
      <button type="button" class="btn guide-demo-action" data-guide-beat="${beatAction}">收进手帐</button>`;
    const opened = beat === 3;
    const height = Math.max(1, tickets.length) * (Math.round(Math.min(285, Math.max(120, (window.innerWidth - 76) * 0.88)) / 1.97) + 8);
    const width = Math.min(285, Math.max(120, (window.innerWidth - 76) * 0.88));
    const ticketHeight = Math.round(width / 1.97);
    const stride = (ticketHeight + 8);
    const available = Math.max(1, window.innerWidth - 40);
    const spread = Math.min(width * 0.42, Math.max(0, available - width) / Math.max(1, tickets.length - 1));
    const slots = tickets.map((ticket, index) => {
      const left = Math.round((window.innerWidth - width) / 2 + (index - (tickets.length - 1) / 2) * spread);
      return `<div class="journal-ticket-slot guide-ticket-slot" data-ticket-slot="${esc(ticket.key)}"
        data-angle="${[-7, 2, 8][index]}" style="left:${left}px;top:${Math.round(92 - ticketHeight / 2)}px;
          width:${width}px;height:${ticketHeight}px;--ticket-scale:${width / 340}">
        ${ticketFace({ ...ticket, full: true, paper: true })}</div>`;
    }).join('');
    const drawer = tickets.map((ticket, index) => `<div class="guide-ticket-print" data-ticket-print="${esc(ticket.key)}"
      style="top:${index * stride}px;width:${width}px;height:${ticketHeight}px">
      ${ticketFace({ ...ticket, full: true, paper: true })}</div>`).join('');
    return `${heading('旅行手帐', 'books')}
      <p class="guide-ticket-filed">${icon('check')} 已收进手帐${opened ? '　收回票根' : ''}</p>
      <div class="guide-ticket-viewport" data-open="${opened}"
        style="--ticket-stack-height:${height}px;height:${opened ? height : 148}px">
        <div class="journal-pocket guide-ticket-pocket" ${opened ? 'aria-hidden="true"' : ''}>
          <div class="journal-pocket-fan" aria-hidden="true">${slots}</div>
          <div class="journal-pocket-tab">${icon('luggage')}<strong>票根收藏</strong><span>${tickets.length} 张 ${icon('chevron-right')}</span></div>
        </div>
        <div class="ticket-cabinet guide-ticket-drawer" ${opened ? '' : 'aria-hidden="true"'}>${drawer}</div>
        <button type="button" class="guide-ticket-toggle" data-guide-beat="${beatAction}"
          aria-label="${opened ? '收回票根' : '打开票根收藏'}"></button>
      </div>`;
  }
  if (!beat) return `${heading('手帐 · 设置', 'inbox')}${backupRow('存档备份与转移', 'inbox', 1)}`;
  return `${heading('存档备份与转移', 'inbox')}
    ${backupRow('备份到文件', 'upload', 2, '保存到系统文件或云盘。')}
    ${beat >= 2 ? '<p class="guide-demo-file">果糖旅行存档.json</p>' : ''}
    <hr>${backupRow('从文件恢复', 'download', 3, '在新手机上选择同一份文件。', beat < 2)}
    ${beat >= 3 ? '<p class="guide-demo-file">✓  新手机已读档</p>' : ''}`;
}

export function guideView(catalog, covers, step, chosen, replay, word, station, collection = []) {
  const book = catalog.find(item => item.id === chosen) || catalog[0];
  const [title, note] = steps[step];
  const progress = steps.map(([label], index) => {
    const dot = `<span style="--position:${index / (steps.length - 1)}" class="${index < step ? 'reached' : ''}" aria-hidden="true"></span>`;
    return index < step || (replay && index !== step)
      ? `<button type="button" data-action="guide-step/${index}" aria-label="${esc(label)}">${dot}</button>` : `<div>${dot}</div>`;
  }).join('');
  let content;
  if (!step) content = art('guide-travel-walk', 'guide-walker', '果糖拖着红色行李箱向前走');
  else if (step === 1) content = `<section class="guide-demo guide-shelf">
    <div class="guide-demo-title">${icon('library-big')}<strong>我的书架</strong></div>
    <div class="guide-covers">${catalog.filter(item => item.id !== 'custom').map(item =>
      `<button type="button" data-action="guide-book/${item.id}" aria-label="${esc(item.label)}"
        aria-pressed="${book.id === item.id}">${face(item, covers[item.id], book.id === item.id)}</button>`).join('')}</div></section>`;
  else if (step === 7) content = `<div class="guide-departure">${face(book, covers[book.id], false)}<strong>${esc(station || book.first || book.title)}</strong></div>`;
  else content = `<section class="guide-demo" id="guide-demo">${demo(step, book, 0, word, false, collection)}</section>`;
  let next = step === 0 ? '出发吧' : step === 7 ? '出发' : '继续';
  if (step === 7 && replay) next = book.id === state.book ? '回到地图' : `进入${book.label}地图`;
  const nextAction = step === 7 ? 'guide-finish' : `guide-step/${step + 1}`;
  const secondary = replay ? button('关闭帮助', 'guide-close', '', 'text-btn') : step === 0
    ? button('已有存档？从文件恢复', 'restore', '', 'text-btn')
    : step < 7 ? button('直接上地图', 'guide-finish', '', 'text-btn') : '';
  return `<div class="guide-page" data-step="${step}">
    <nav class="guide-trail" style="--step:${step / (steps.length - 1)}" aria-label="第 ${step + 1} 步，共 ${steps.length} 步">
      <div class="guide-trail-track" aria-hidden="true"><i></i><b class="guide-paw"><i></i><i></i><i></i><i></i><i></i></b></div>
      ${progress}</nav>
    <div class="guide-scroll"><div class="guide-content"><header><h1>${title}</h1>${note ? `<p>${note}</p>` : ''}</header>${content}</div></div>
    <footer class="guide-footer">${secondary}
      <button type="button" class="btn guide-next" data-action="${nextAction}"><span>${esc(next)}</span>${icon(step === 7 ? 'plane' : 'arrow-right')}</button>
      ${!replay && step === 0 ? '<input type="file" id="restore-file" accept=".json,application/json" hidden>' : ''}
    </footer></div>`;
}

export function setupGuide(root, catalog, step, chosen, word, previousStep, collection = []) {
  const motion = !state.settings.reduceMotion && !matchMedia('(prefers-reduced-motion: reduce)').matches;
  const page = root.querySelector('.guide-page');
  if (motion && previousStep != null && previousStep !== step) {
    page.querySelector('.guide-scroll').animate([
      { opacity: 0, transform: `translateX(${step > previousStep ? 32 : -32}px)` },
      { opacity: 1, transform: 'none' }
    ], { duration: 345, delay: 55, easing: 'cubic-bezier(.2,.65,.24,1)', fill: 'backwards' });
    const from = `${100 * previousStep / (steps.length - 1)}%`;
    const to = `${100 * step / (steps.length - 1)}%`;
    const timing = { duration: 450, easing: 'cubic-bezier(.22,.78,.21,1)' };
    page.querySelector('.guide-trail-track > i').animate([{ width: from }, { width: to }], timing);
    page.querySelector('.guide-paw').animate([{ left: from }, { left: to }], timing);
  } else if (motion && !step) {
    page.querySelector('.guide-walker').animate([
      { transform: 'translateX(-109%) rotate(-5deg)' }, { transform: 'none' }
    ], { duration: 1450, delay: 160, easing: 'cubic-bezier(.34,.05,.25,1)', fill: 'backwards' });
  }
  const panel = root.querySelector('#guide-demo');
  if (!panel) return;
  const book = catalog.find(item => item.id === chosen) || catalog[0];
  let manual = false;
  let wrong = false;
  let flightCleanup;
  let pocketAnimation;
  let pocketAnimations = [];
  let stopTicketLayout;
  const timers = [];
  const paint = () => {
    for (const canvas of panel.querySelectorAll('.guide-stamp')) {
      const glyph = canvas.dataset.stamp;
      drawStamp(canvas, glyph, {
        size: Math.round(94 * Math.min(devicePixelRatio || 1, 3)),
        ink: [25, 84, 149]
      });
    }
    panel.querySelectorAll('.ticket-face').forEach(face => {
      const faceData = [...panel.querySelectorAll('.guide-ticket-slot, .guide-ticket-print')]
        .find(slot => slot.contains(face));
      if (faceData) {
        const key = faceData.dataset.ticketPrint ?? faceData.dataset.ticketSlot;
        const entry = collection.find(item => String(item.group.id) === key);
        if (entry) drawTicketMark(faceData, stampGlyph(entry.group, entry.word) || '\u2726');
      }
    });
    if (step === 5 && panel.querySelector('.guide-ticket-viewport')) {
      stopTicketLayout?.();
      stopTicketLayout = setupTicketPocket(panel, collection.slice(0, 3).map(({ group, word: firstWord }) => ({
        key: String(group.id), glyph: stampGlyph(group, firstWord) || '\u2726'
      })), { guide: true });
    }
    decorateImages(panel);
  };
  const layoutGuideTickets = () => {
    const viewport = panel.querySelector('.guide-ticket-viewport');
    if (!viewport) return;
    const width = Math.min(285, Math.max(120, (document.documentElement.clientWidth - 76) * 0.88));
    const cardHeight = Math.round(width / 1.97);
    const stride = cardHeight + 8;
    const cards = [...viewport.querySelectorAll('.guide-ticket-print')];
    const height = Math.max(1, cards.length) * stride;
    viewport.style.setProperty('--ticket-stack-height', `${height}px`);
    viewport.style.height = `${viewport.dataset.open === 'true' ? height : 148}px`;
    viewport.querySelector('.guide-ticket-drawer').style.height = `${height}px`;
    cards.forEach((card, index) => {
      card.style.width = `${width}px`;
      card.style.height = `${cardHeight}px`;
      card.style.top = `${index * stride}px`;
    });
  };
  const animatePocket = (from, to, opening) => {
    const viewport = panel.querySelector('.guide-ticket-viewport');
    if (!viewport || !motion) return;
    const pocket = viewport.querySelector('.guide-ticket-pocket');
    const drawer = viewport.querySelector('.guide-ticket-drawer');
    const duration = opening ? 1050 : 860;
    pocketAnimations.forEach(animation => animation.cancel());
    pocketAnimations = [];
    pocketAnimation?.cancel();
    const height = Number.parseFloat(viewport.style.getPropertyValue('--ticket-stack-height')) || 148;
    pocketAnimation = viewport.animate([
      { height: `${from ? height : 148}px` }, { height: `${to ? height : 148}px` }
    ], { duration, easing: 'cubic-bezier(.24,.07,.51,1)', fill: 'both' });
    pocketAnimations.push(pocketAnimation, pocket.animate([{ opacity: from ? 0 : 1 }, { opacity: to ? 0 : 1 }],
      { duration: duration * .53, delay: duration * .1, easing: 'ease-in-out', fill: 'both' }));
    pocketAnimations.push(drawer.animate([{ opacity: from ? 1 : 0 }, { opacity: to ? 1 : 0 }],
      { duration: duration * .4, delay: duration * .2, easing: 'ease-in-out', fill: 'both' }));
  };
  const show = beat => {
    const previousBeat = Number(panel.querySelector('.guide-ticket-viewport')?.dataset.open === 'true');
    const pocketChange = step === 5 && ((beat === 3 && previousBeat === 0) || (beat === 2 && previousBeat === 1));
    const before = pocketChange ? captureTicketScene(panel, !previousBeat, true) : null;
    flightCleanup?.();
    pocketAnimations.forEach(animation => animation.cancel());
    pocketAnimations = [];
    panel.innerHTML = demo(step, book, beat, word, wrong, collection);
    paint();
    if (step === 5 && beat >= 2 && (beat === 2 || beat === 3)) {
      const opening = beat === 3;
      const after = panel.querySelector('.guide-ticket-viewport');
      if (after) {
        const from = opening ? 0 : 1;
        const to = opening ? 1 : 0;
        after.querySelector('.guide-ticket-pocket').style.opacity = String(pocketChange && motion ? 1 - from : 1 - to);
        after.querySelector('.guide-ticket-drawer').style.opacity = String(pocketChange && motion ? from : to);
      }
      if (pocketChange) {
        const finished = () => { flightCleanup = undefined; };
        if (before && motion) {
          flightCleanup = flyTickets(panel, before, opening, finished, { duration: opening ? 1050 : 860 });
        }
        animatePocket(opening ? 0 : 1, opening ? 1 : 0, opening);
      }
    }
    layoutGuideTickets();
  };
  paint();
  panel.addEventListener('click', event => {
    const audio = event.target.closest('[data-guide-audio]');
    if (audio) {
      manual = true;
      if (word) speak(word, 'term');
      return;
    }
    const control = event.target.closest('[data-guide-beat]');
    if (!control) return;
    manual = true;
    if (control.dataset.guideWrong != null) wrong = control.dataset.guideWrong === 'true';
    show(Number(control.dataset.guideBeat));
    panel.querySelector('[data-guide-beat]:not(:disabled)')?.focus({ preventScroll: true });
  });
  const cleanup = () => {
    timers.forEach(clearTimeout);
    flightCleanup?.();
    pocketAnimations.forEach(animation => animation.cancel());
    panel.getAnimations({ subtree: true }).forEach(animation => animation.cancel());
    stopTicketLayout?.();
    window.removeEventListener('resize', onResize);
  };
  const onResize = () => {
    flightCleanup?.();
    flightCleanup = undefined;
    pocketAnimations.forEach(animation => animation.cancel());
    pocketAnimations = [];
    panel.getAnimations({ subtree: true }).forEach(animation => animation.cancel());
    layoutGuideTickets();
    stopTicketLayout?.();
    if (step === 5 && panel.querySelector('.guide-ticket-viewport')) {
      stopTicketLayout = setupTicketPocket(panel, collection.slice(0, 3).map(({ group, word: firstWord }) => ({
        key: String(group.id), glyph: stampGlyph(group, firstWord) || '\u2726'
      })), { guide: true });
    }
  };
  window.addEventListener('resize', onResize);
  layoutGuideTickets();
  if (!motion) return cleanup;
  const beats = { 2: [1650, 1650], 3: [700], 4: [420, 790, 640, 660], 5: [1800, 1800, 1600], 6: [540, 700, 950] }[step];
  let delay = 380;
  beats.forEach((duration, index) => {
    delay += duration + 260;
    timers.push(setTimeout(() => {
      if (panel.isConnected && !manual && !panel.contains(document.activeElement)) show(index + 1);
    }, delay));
  });
  return cleanup;
}
