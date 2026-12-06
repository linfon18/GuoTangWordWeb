import { state } from './store.js';
import { playCue, speak } from './sound.js';
import { terrain } from './travel.js';
import { drawStationMarker } from './station-marker.js';
import { catalogMeaning, decorateImages, groups, json, wordPhonetic, wordsAt } from './data.js';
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
const lightHelp = ['还没学会的单词', '需要复习的单词', '已经学会的单词'];

function backupRow(title, glyph, beat, note = '', disabled = false) {
  return `<button type="button" class="guide-backup-row" data-guide-beat="${beat}" ${disabled ? 'disabled' : ''}>
    ${icon(glyph)}<span><strong>${title}</strong>${note ? `<small>${note}</small>` : ''}</span>${icon('chevron-right')}</button>`;
}

export async function loadGuideWord(details) {
  const [words, meanings, phonetics] = await Promise.all([
    json('data/books/junior/14.json').catch(() => []),
    details ? json('data/meanings.json').catch(() => ({})) : {},
    details && state.settings.phonetics !== false ? json('data/widget-phonetics.json').catch(() => ({})) : {}
  ]);
  const word = words.find(item => item.id === 'school-14069429150a');
  if (!word) return null;
  return { ...word, catalogMeaning: catalogMeaning(word, meanings), phonetic: wordPhonetic(phonetics, word) };
}

export async function loadGuideCollection(book) {
  const [rows, previews] = await Promise.all([
    groups(book), json('data/guide-tickets.json').catch(() => ({}))
  ]);
  return Promise.all(rows.slice(0, 3).map(async group => {
    const first = group.words[0];
    const preview = previews[book]?.[first];
    const word = preview || (first && await wordsAt(book, group.id, rows)
      .then(result => result.words[0]).catch(() => null));
    return { group, word };
  }));
}

const guideTicketGlyph = group => group?.stamp || '\u2726';

function demo(step, book, beat, word, wrong = false, collection = []) {
  if (step === 2) return `${heading('本站单词', 'map')}<div class="guide-demo-row">
    <button type="button" class="guide-lamp" data-guide-beat="${(beat + 1) % 3}" aria-label="切换熟悉度">${lampFace(lights[beat][0])}</button>
    <strong lang="en">ticket</strong><span>车票</span></div>
    <div class="guide-lights">${lights.map(([color, label], index) => `<button type="button" data-guide-beat="${index}" data-light="${index}"
      aria-pressed="${beat === index}">${lampFace(color)}${label}</button>`).join('')}</div>
    <p class="guide-demo-status" data-light="${beat}">${lightHelp[beat]}</p>`;
  if (step === 3) return `${heading('总词录', 'list')}<div class="guide-demo-word">
    ${art('guide-ticket', 'guide-demo-art')}
    <div class="guide-demo-copy"><div class="guide-demo-row">
      <div class="guide-demo-word-title"><strong lang="en">${esc(word?.term || 'ticket')}</strong>
        ${word?.phonetic ? `<small lang="en">/${esc(word.phonetic)}/</small>` : ''}</div>
      <span class="guide-lamp" role="img" aria-label="模糊">${lampFace('yellow')}</span>
      <button type="button" class="icon-btn" data-guide-beat="${beat ? 0 : 1}" aria-label="${beat ? '取消示范书签' : '试着收藏 ticket'}"
        aria-pressed="${Boolean(beat)}">${icon('bookmark')}</button></div>
      <div class="guide-demo-notes"><strong>${esc(word?.catalogMeaning || '车票')}</strong>
        <button type="button" class="btn guide-demo-listen" data-guide-audio="term">${icon('volume-2')}听发音</button></div>
    </div></div>
    <div class="guide-demo-row guide-demo-saved" data-saved="${Boolean(beat)}">${icon('library-big')}<strong>自定义词书</strong><span>${beat ? 'ticket · 1 词' : '0 词'}</span></div>`;
  if (step === 4) {
    const title = ['地图', '复习模式'][beat] || '手帐复习';
    let content;
    if (beat === 0) content = `<div class="guide-review-map">${art(terrain(book.id, 0))}
      <svg class="guide-review-route" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <path d="M27 100 Q30 59 56 49 Q77 29 78 0" vector-effect="non-scaling-stroke" />
        <path d="M27 100 Q30 59 56 49 Q77 29 78 0" vector-effect="non-scaling-stroke" />
      </svg><canvas class="guide-review-stop" width="54" height="44" data-marker="active" data-number="1" aria-hidden="true"></canvas>
      <button type="button" class="btn" data-guide-beat="1">${icon('rotate-ccw')}复习模式</button></div>`;
    else if (beat === 1) content = `<div class="guide-review-banner">${art('guide-ticket')}
      <div><strong>今日重逢</strong><small>1 个待复习词</small></div></div>
      <div class="guide-demo-row guide-review-word"><span class="guide-lamp" role="img" aria-label="模糊">${lampFace('yellow')}</span>
        <strong lang="en">${esc(word?.term || 'ticket')}</strong><span>${esc(word?.meaning || '车票')}</span></div>
      <button type="button" class="btn guide-demo-action" data-guide-beat="2">开始复习</button>`;
    else content = `<p class="guide-question-label">看单词，选词义</p><strong class="guide-question-word" lang="en">ticket</strong>
      <div class="guide-demo-options" data-checked="${beat === 4}">${['钥匙', '车票'].map((label, index) => {
        const selected = beat >= 3 && wrong === (index === 0);
        return `<button type="button" class="btn" data-guide-beat="3" data-guide-wrong="${index === 0}"
          aria-pressed="${selected}">${label}</button>`;
      }).join('')}</div>
      ${beat === 4 && !wrong ? '<p class="guide-demo-file">✓  答对了！</p>'
        : `<button type="button" class="btn guide-demo-action" data-guide-beat="${beat === 4 ? 2 : 4}" ${beat < 3 ? 'disabled' : ''}>${beat === 4 ? '再试一次' : '检查'}</button>`}`;
    return `${heading(title, beat === 0 ? 'map' : 'rotate-ccw')}${content}`;
  }
  if (step === 5) {
    const entries = collection.slice(0, 3);
    const tickets = entries.map(({ group, word }) => ({
      key: String(group.id),
      label: book.label,
      name: group.ticket,
      serial: `№ ${String(group.id).padStart(3, '0')}`,
      mark: `${book.id.toUpperCase()} · ${String(group.id).padStart(2, '0')}`,
      source: word?.preview || word?.art || word?.id || group.art || `jacket-${book.id}`,
      glyph: guideTicketGlyph(group)
    }));
    const first = tickets[0];
    const beatAction = beat === 3 ? 2 : beat + 1;
    if (!first) return `${heading('章节结算', 'journal')}<p>这本词书还没有站点。</p>`;
    if (beat === 0) return `${heading('章节结算', 'journal')}
      <div class="guide-ticket-settlement">${lampFace('blue')}${lampFace('blue')}${lampFace('yellow')}
        <strong>首次学完 · 已盖章</strong></div>
      <canvas class="guide-stamp" data-stamp="${esc(stampGlyph(entries[0].group, entries[0].word) || '\u2726')}" aria-label="站点印章"></canvas>
      <button type="button" class="btn guide-demo-action" data-guide-beat="${beatAction}">学会最后一个词</button>`;
    if (beat === 1) return `${heading('章节结算', 'journal')}
      <div class="guide-ticket-settlement">${lampFace('blue')}${lampFace('blue')}${lampFace('blue')}
        <strong>全部已会 · 获得票根</strong></div>
      <div class="guide-ticket-award"><div class="guide-ticket-award-print">
        ${ticketFace({ ...first, full: true, paper: true })}
        <span class="guide-ticket-award-check" aria-hidden="true">&#10003;</span></div>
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
  else if (step === 7) content = `<div class="guide-departure">${face(book, covers[book.id], false)}<strong>${esc(station || book.title)}</strong></div>`;
  else {
    const beat = step === 5 && !guideMotion() ? 1 : 0;
    content = `<section class="guide-demo" id="guide-demo">${demo(step, book, beat, word, false, collection)}</section>`;
  }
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

export function captureGuideDeparture(root, flight, onFinish) {
  const page = root.querySelector('.guide-page');
  if (!page?.animate || state.settings.reduceMotion || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const overlay = document.createElement('div');
  overlay.className = 'guide-flight';
  overlay.setAttribute('aria-hidden', 'true');
  const snapshot = document.createElement('div');
  snapshot.className = 'guide-flight-page';
  snapshot.inert = true;
  const copy = page.cloneNode(true);
  for (const node of copy.querySelectorAll('[id]')) node.removeAttribute('id');
  const canvases = page.querySelectorAll('canvas');
  copy.querySelectorAll('canvas').forEach((canvas, index) => {
    const source = canvases[index];
    if (source.width && source.height) canvas.getContext('2d')?.drawImage(source, 0, 0);
  });
  snapshot.append(copy);
  const mist = document.createElement('div');
  mist.className = 'guide-flight-mist';
  const plane = document.createElement('div');
  plane.className = 'guide-flight-plane';
  plane.innerHTML = `<svg viewBox="-1.04 -.82 2.08 1.64">
    <path fill="#0f5d80" stroke="#0f5d80" stroke-width=".06" stroke-linejoin="round"
      d="M-1 .25 .95 -.56 .28 .76 -.16 .4Z"/>
    <path fill="#96e1f1" d="M-.83 .22 .87 -.5 -.12 .34Z"/>
  </svg>`;
  if (flight) overlay.append(mist);
  overlay.append(snapshot);
  if (flight) overlay.append(plane);
  const layout = root.closest('.layout');
  if (layout) layout.inert = true;
  document.body.append(overlay);
  copy.querySelector('.guide-scroll').scrollTop = page.querySelector('.guide-scroll').scrollTop;

  const listeners = new AbortController();
  const animations = [];
  let timer;
  let started = false;
  const stop = () => {
    clearTimeout(timer);
    listeners.abort();
    for (const animation of animations) animation.cancel();
    overlay.remove();
    if (layout) layout.inert = false;
    onFinish();
  };
  function animate() {
    if (started || listeners.signal.aborted) return;
    started = true;
    clearTimeout(timer);
    listeners.abort();
    const timing = { duration: flight ? 1360 : 360, easing: 'cubic-bezier(.25,.12,.25,1)', fill: 'both' };
    if (flight) {
      const smooth = value => {
        const t = Math.max(0, Math.min(1, value));
        return t * t * (3 - 2 * t);
      };
      const pages = [];
      const clouds = [];
      const planes = [];
      for (let frame = 0; frame <= 40; frame++) {
        const progress = frame / 40;
        const fold = smooth(progress / .34);
        const rise = smooth((progress - .19) / .81);
        pages.push({ opacity: 1 - fold, transform: `rotate(${-7 * fold}deg) scale(${1 - .48 * fold})` });
        clouds.push({ transform: `translateY(${2 - 123 * rise}dvh)` });
        planes.push({
          opacity: fold,
          transform: `translate(${23 * rise}vw, ${-70 * rise}dvh) rotate(${-13 - 12 * progress}deg) scale(${1 + fold - .4375 * rise})`
        });
      }
      animations.push(snapshot.animate(pages, timing), mist.animate(clouds, timing), plane.animate(planes, timing));
    } else animations.push(snapshot.animate([{ opacity: 1 }, { opacity: 0 }], timing));
    animations[0].onfinish = stop;
  }
  return {
    play(terrain) {
      if (!terrain || terrain.naturalWidth) animate();
      else {
        terrain.addEventListener('load', animate, { once: true, signal: listeners.signal });
        terrain.addEventListener('error', animate, { once: true, signal: listeners.signal });
        timer = setTimeout(animate, 1800);
      }
    },
    stop
  };
}

function guideMotion() {
  return typeof Element.prototype.animate === 'function' &&
    !state.settings.reduceMotion && !matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function captureGuideStep(root, step) {
  const page = root.querySelector('.guide-page');
  if (!page || Number(page.dataset.step) === step || !guideMotion()) return;
  const scroll = page.querySelector('.guide-scroll');
  const bounds = scroll.getBoundingClientRect();
  if (bounds.width && bounds.height) {
    return { step: Number(page.dataset.step), scroll, bounds, scrollTop: scroll.scrollTop };
  }
}

function slideGuideStep(page, previous, step) {
  const { scroll, bounds, scrollTop } = previous;
  const overlay = document.createElement('div');
  overlay.className = 'guide-page guide-outgoing';
  overlay.dataset.step = previous.step;
  overlay.inert = true;
  overlay.setAttribute('aria-hidden', 'true');
  Object.assign(overlay.style, { left: `${bounds.left}px`, top: `${bounds.top}px`,
    width: `${bounds.width}px`, height: `${bounds.height}px` });
  for (const node of scroll.querySelectorAll('[id]')) node.removeAttribute('id');
  overlay.append(scroll);
  page.after(overlay);
  scroll.scrollTop = scrollTop;

  const delta = step > previous.step ? 32 : -32;
  const incoming = page.querySelector('.guide-scroll');
  const leaving = overlay.animate([
    { opacity: 1, transform: 'none' },
    { opacity: 0, transform: `translateX(${-delta}px)` }
  ], { duration: 205, easing: 'cubic-bezier(.28,0,.4,1)', fill: 'forwards' });
  leaving.onfinish = () => overlay.remove();
  const entering = incoming.animate([
    { opacity: 0, transform: `translateX(${delta}px)` }, { opacity: 1, transform: 'none' }
  ], { duration: 345, delay: 55, easing: 'cubic-bezier(.2,.65,.24,1)', fill: 'backwards' });
  const animations = [leaving, entering];
  for (const label of scroll.querySelectorAll('.guide-content > header > :is(h1, p)')) {
    animations.push(label.animate([{ opacity: 1 }, { opacity: 0 }],
      { duration: 95, easing: 'ease-in-out', fill: 'forwards' }));
  }
  for (const label of incoming.querySelectorAll('.guide-content > header > :is(h1, p)')) {
    animations.push(label.animate([{ opacity: 0 }, { opacity: 1 }],
      { duration: 186, delay: 96, easing: 'cubic-bezier(.19,.8,.22,1)', fill: 'backwards' }));
  }
  const stop = () => {
    for (const animation of animations) animation.cancel();
    overlay.remove();
    window.removeEventListener('resize', stop);
  };
  window.addEventListener('resize', stop, { once: true });
  entering.onfinish = () => window.removeEventListener('resize', stop);
  return stop;
}

function enterGuidePage(page, step, sliding, animations) {
  const listeners = new AbortController();
  const enter = (node, offset, delay) => {
    if (!node) return;
    animations.push(node.animate([
      { opacity: 0, transform: `translateY(${offset}px)` },
      { opacity: 1, transform: 'none' }
    ], { duration: 420, delay, easing: 'cubic-bezier(.2,.82,.22,1)', fill: 'backwards' }));
  };

  if (!sliding) {
    enter(page.querySelector('.guide-content h1'), 15, 0);
    enter(page.querySelector('.guide-content header p'), 12, 105);
    if (step >= 2 && step <= 6) enter(page.querySelector('#guide-demo'), 16, 85);
    if (step === 0) enter(page.querySelector('.guide-next'), 8, 180);
  }
  if (step === 1) {
    page.querySelectorAll('.guide-covers button').forEach((cover, index) => enter(cover, 18, Math.min(180, index * 34)));
  } else if (step === 7) {
    const departure = page.querySelector('.guide-departure');
    enter(departure, 12, 45);
    enter(departure.querySelector(':scope > strong'), 9, 160);
    animations.push(departure.querySelector('.book-art').animate([
      { transform: 'rotate(2deg)' }, { transform: 'rotate(-2deg)' }
    ], { duration: 620, delay: 45, easing: 'cubic-bezier(.2,.78,.21,1)', fill: 'backwards' }));
  } else if (step === 0) {
    const walker = page.querySelector('.guide-walker');
    const start = 'translateX(-109%) rotate(-5deg)';
    const deadline = performance.now() + 160;
    const hold = walker.animate([{ transform: start }, { transform: start }], { duration: 1, fill: 'both' });
    animations.push(hold);
    const walk = () => {
      listeners.abort();
      hold.cancel();
      animations.push(walker.animate([{ transform: start }, { transform: 'none' }], {
        duration: 1450, delay: Math.max(0, deadline - performance.now()),
        easing: 'cubic-bezier(.34,.05,.25,1)', fill: 'backwards'
      }));
    };
    if (walker.naturalWidth) walk();
    else {
      walker.addEventListener('load', walk, { once: true, signal: listeners.signal });
      walker.addEventListener('error', () => hold.cancel(), { once: true, signal: listeners.signal });
    }
  }
  return () => listeners.abort();
}

export function setupGuide(root, catalog, step, chosen, word, previous, collection = []) {
  const motion = guideMotion();
  const page = root.querySelector('.guide-page');
  const stopSlide = previous && motion ? slideGuideStep(page, previous, step) : undefined;
  const animations = [];
  if (stopSlide) {
    const from = `${100 * previous.step / (steps.length - 1)}%`;
    const to = `${100 * step / (steps.length - 1)}%`;
    const timing = { duration: 450, easing: 'cubic-bezier(.22,.78,.21,1)' };
    animations.push(
      page.querySelector('.guide-trail-track > i').animate([{ width: from }, { width: to }], timing),
      page.querySelector('.guide-paw').animate([{ left: from }, { left: to }], timing)
    );
  }
  const stopEnter = motion ? enterGuidePage(page, step, Boolean(stopSlide), animations) : undefined;
  const stopMotion = () => {
    stopSlide?.();
    stopEnter?.();
    for (const animation of animations) animation.cancel();
  };
  const panel = page.querySelector('#guide-demo');
  if (!panel) return stopMotion;
  const book = catalog.find(item => item.id === chosen) || catalog[0];
  let manual = false;
  let wrong = false;
  let currentBeat = 0;
  let pointed;
  let flightCleanup;
  let pocketAnimation;
  let pocketAnimations = [];
  let stopTicketLayout;
  const timers = [];
  const pulses = new WeakMap();
  const pulse = control => {
    if (!motion) return;
    pulses.get(control)?.cancel();
    pulses.set(control, control.animate([
      { scale: '1', easing: 'cubic-bezier(.2,.74,.28,1)' },
      { scale: '.94', offset: 115 / 405, easing: 'cubic-bezier(.333333,1.266667,.666667,1)' },
      { scale: '1' }
    ], { duration: 405 }));
  };
  const clearPoint = () => {
    pointed?.removeAttribute('data-guide-point');
    pointed = undefined;
  };
  const pointAt = beat => {
    const options = [...panel.querySelectorAll(`[data-guide-beat="${beat}"]`)].filter(control => !control.disabled);
    const control = step === 2 ? options.find(item => item.hasAttribute('data-light'))
      : step === 4 && beat === 3 ? options.find(item => item.dataset.guideWrong === 'false') : options[0];
    if (!control) return;
    clearPoint();
    pointed = control;
    control.setAttribute('data-guide-point', '');
    pulse(control);
  };
  const paint = () => {
    const marker = panel.querySelector('.guide-review-stop');
    if (marker) drawStationMarker(marker);
    for (const canvas of panel.querySelectorAll('.guide-stamp')) {
      const glyph = canvas.dataset.stamp;
      drawStamp(canvas, glyph, {
        size: Math.round(94 * Math.min(devicePixelRatio || 1, 3)),
        ink: [25, 84, 149]
      });
    }
    const award = panel.querySelector('.guide-ticket-award-print');
    if (award) drawTicketMark(award, guideTicketGlyph(collection[0]?.group));
    for (const ticket of panel.querySelectorAll('.guide-ticket-slot, .guide-ticket-print')) {
      const key = ticket.dataset.ticketPrint ?? ticket.dataset.ticketSlot;
      const entry = collection.find(item => String(item.group.id) === key);
      if (entry) drawTicketMark(ticket, guideTicketGlyph(entry.group));
    }
    if (step === 5 && panel.querySelector('.guide-ticket-viewport')) {
      stopTicketLayout?.();
      stopTicketLayout = setupTicketPocket(panel, collection.slice(0, 3).map(({ group }) => ({
        key: String(group.id), glyph: guideTicketGlyph(group)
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
    clearPoint();
    currentBeat = beat;
    if (step === 2) {
      const lamp = panel.querySelector('button.guide-lamp');
      lamp.dataset.guideBeat = (beat + 1) % 3;
      lamp.querySelector('.lamp-face').dataset.color = lights[beat][0];
      for (const control of panel.querySelectorAll('.guide-lights button')) {
        control.setAttribute('aria-pressed', String(Number(control.dataset.light) === beat));
      }
      const status = panel.querySelector('.guide-demo-status');
      status.dataset.light = beat;
      status.textContent = lightHelp[beat];
      pulse(lamp);
      return;
    }
    if (step === 3) {
      const bookmark = panel.querySelector('[data-guide-beat]');
      const saved = beat > 0;
      bookmark.dataset.guideBeat = saved ? 0 : 1;
      bookmark.setAttribute('aria-pressed', String(saved));
      bookmark.setAttribute('aria-label', saved ? '取消示范书签' : '试着收藏 ticket');
      const status = panel.querySelector('.guide-demo-saved');
      status.dataset.saved = String(saved);
      status.querySelector('span').textContent = saved ? 'ticket · 1 词' : '0 词';
      pulse(bookmark);
      return;
    }
    const previousBeat = Number(panel.querySelector('.guide-ticket-viewport')?.dataset.open === 'true');
    const pocketChange = step === 5 && ((beat === 3 && previousBeat === 0) || (beat === 2 && previousBeat === 1));
    const before = pocketChange ? captureTicketScene(panel, !previousBeat, true) : null;
    flightCleanup?.();
    pocketAnimations.forEach(animation => animation.cancel());
    pocketAnimations = [];
    panel.innerHTML = demo(step, book, beat, word, wrong, collection);
    paint();
    if (step === 5 && beat === 1 && motion) {
      panel.querySelector('.guide-ticket-award-check')?.animate([{ scale: '1.65' }, { scale: '1' }],
        { duration: 320, easing: 'cubic-bezier(.333333,1.266667,.666667,1)' });
    }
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
      if (word) speak(word, 'term');
      return;
    }
    const control = event.target.closest('[data-guide-beat]');
    if (!control) return;
    manual = true;
    if (control.dataset.guideWrong != null) wrong = control.dataset.guideWrong === 'true';
    const beat = Number(control.dataset.guideBeat);
    let cue = 'choice-tap';
    if (step === 2) cue = `lamp-${lights[beat][0]}`;
    else if (step === 3) cue = beat ? 'bookmark-in' : 'bookmark-out';
    else if (control.closest('.guide-review-map')) cue = 'paper-open';
    playCue(cue);
    show(beat);
    if (step >= 4) panel.querySelector('[data-guide-beat]:not(:disabled)')?.focus({ preventScroll: true });
  });
  const cleanup = () => {
    stopMotion();
    timers.forEach(clearTimeout);
    clearPoint();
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
      stopTicketLayout = setupTicketPocket(panel, collection.slice(0, 3).map(({ group }) => ({
        key: String(group.id), glyph: guideTicketGlyph(group)
      })), { guide: true });
    }
  };
  window.addEventListener('resize', onResize);
  layoutGuideTickets();
  if (!motion) return cleanup;
  const beats = { 2: [1650, 1650], 3: [700], 4: [420, 790, 640, 660], 5: [1800, 1800, 1600], 6: [540, 700, 950] }[step];
  let delay = 380;
  beats.forEach((duration, index) => {
    const next = index + 1;
    delay += duration;
    timers.push(setTimeout(() => {
      if (panel.isConnected && !manual && next === currentBeat + 1) pointAt(next);
    }, delay));
    delay += 260;
    timers.push(setTimeout(() => {
      if (panel.isConnected && !manual) show(next);
    }, delay));
  });
  return cleanup;
}
