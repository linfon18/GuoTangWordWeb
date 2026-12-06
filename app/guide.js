import { state } from './store.js';
import { speak } from './sound.js';
import { terrain } from './travel.js';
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

function demo(step, book, beat, word, wrong = false) {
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
  if (step === 5) return `${heading('旅行手帐', 'ticket')}
    ${beat < 2 ? `<div class="guide-ticket-lamps">${lampFace('blue')}${lampFace('blue')}${lampFace(beat ? 'blue' : 'yellow')}
      <strong>${beat ? '全部已会 · 获得票根' : '首次学完 · 已盖章'}</strong></div>` : ''}
    <div class="guide-demo-ticket">${icon(beat ? 'award' : 'ticket')}
    <strong>${esc(book.first)}</strong>${beat ? '<span>已盖章</span>' : ''}</div>
    <button type="button" class="btn guide-demo-action" data-guide-beat="${beat === 3 ? 2 : beat + 1}">${['学会最后一个词', '收进手帐', '打开票根收藏', '收回票根'][beat]}</button>
    ${beat > 1 ? `<p>已收进手帐${beat === 3 ? ' · 票根收藏 1 张' : ''}</p>` : ''}`;
  if (!beat) return `${heading('手帐 · 设置', 'inbox')}${backupRow('存档备份与转移', 'inbox', 1)}`;
  return `${heading('存档备份与转移', 'inbox')}
    ${backupRow('备份到文件', 'upload', 2, '保存到系统文件或云盘。')}
    ${beat >= 2 ? '<p class="guide-demo-file">果糖旅行存档.json</p>' : ''}
    <hr>${backupRow('从文件恢复', 'download', 3, '在新手机上选择同一份文件。', beat < 2)}
    ${beat >= 3 ? '<p class="guide-demo-file">✓  新手机已读档</p>' : ''}`;
}

export function guideView(catalog, covers, step, chosen, replay, word, station) {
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
  else content = `<section class="guide-demo" id="guide-demo">${demo(step, book, 0, word)}</section>`;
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

export function setupGuide(root, catalog, step, chosen, word, previousStep) {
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
  const show = beat => {
    panel.innerHTML = demo(step, book, beat, word, wrong);
  };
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
  if (!motion) return;
  const beats = { 2: [1650, 1650], 3: [700], 4: [420, 790, 640, 660], 5: [1800, 1800, 1600], 6: [540, 700, 950] }[step];
  let delay = 380;
  beats.forEach((duration, index) => {
    delay += duration + 260;
    setTimeout(() => {
      if (panel.isConnected && !manual && !panel.contains(document.activeElement)) show(index + 1);
    }, delay);
  });
}
