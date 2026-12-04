import { state } from './store.js';
import { art, button, esc, icon, iconButton } from './ui.js';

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

const heading = (text, glyph, label = '演示') =>
  `<div class="guide-demo-title">${icon(glyph)}<strong>${text}</strong><small>${label}</small></div>`;
const face = (book, selected) => `<span class="book-art">${art(`jacket-${book.id}`)}
  <span class="jacket-label"><strong>${esc(book.label)}</strong><span>${esc(book.title)}</span></span>
  ${selected ? `<span class="book-ribbon">${icon('bookmark')}</span>` : ''}</span>`;
const lights = ['不会', '模糊', '已会'];

function demo(step, book, beat) {
  if (step === 2) return `${heading('本站单词', 'map')}<div class="guide-demo-row">
    <button type="button" class="guide-lamp" data-guide-beat="${(beat + 1) % 3}" data-light="${beat}" aria-label="切换熟悉度"></button>
    <strong lang="en">ticket</strong><span>车票</span></div>
    <div class="guide-lights">${lights.map((light, index) => `<button type="button" data-guide-beat="${index}"
      aria-pressed="${beat === index}"><span class="guide-lamp" data-light="${index}"></span>${light}</button>`).join('')}</div>
    <p class="guide-demo-status" data-light="${beat}">${['还没学会的单词', '需要复习的单词', '已经学会的单词'][beat]}</p>`;
  if (step === 3) return `${heading('总词录', 'list')}<div class="guide-demo-row"><strong lang="en">ticket</strong><span>车票</span>
    <button type="button" class="icon-btn" data-guide-beat="${beat ? 0 : 1}" aria-label="${beat ? '取消示范书签' : '试着收藏 ticket'}"
      aria-pressed="${Boolean(beat)}">${icon('bookmark')}</button></div>
    <div class="guide-demo-row">${icon('library-big')}<strong>自定义词书</strong><span>${beat ? 'ticket · 1 词' : '0 词'}</span></div>`;
  if (step === 4) return `${heading(['地图', '复习模式', '手帐复习', '手帐复习'][beat], 'map')}
    ${beat >= 2 ? `<div class="guide-demo-row"><strong lang="en">ticket</strong><span>${beat === 3 ? '答对了' : '看单词，选词义'}</span></div>` : ''}
    <button type="button" class="btn guide-demo-action" data-guide-beat="${(beat + 1) % 4}">${['复习模式', '开始复习', '车票', '继续'][beat]}</button>`;
  if (step === 5) return `${heading('旅行手帐', 'ticket')}<div class="guide-demo-ticket">${icon(beat ? 'award' : 'ticket')}
    <strong>${esc(book.first)}</strong>${beat ? '<span>已盖章</span>' : ''}</div>
    <button type="button" class="btn guide-demo-action" data-guide-beat="${beat === 3 ? 2 : beat + 1}">${['学会最后一个词', '收进手帐', '打开票根收藏', '收回票根'][beat]}</button>
    ${beat > 1 ? `<p>已收进手帐${beat === 3 ? ' · 票根收藏 1 张' : ''}</p>` : ''}`;
  return `${heading('设置', 'settings')}<div class="guide-demo-row"><strong>存档备份与转移</strong></div>
    <div class="actions"><button type="button" class="btn secondary" data-guide-beat="1">${icon('download')}备份</button>
    <button type="button" class="btn secondary" data-guide-beat="2">${icon('upload')}从文件恢复</button></div>
    ${beat ? `<p>${beat === 1 ? '已生成旅行存档' : '已恢复学习进度'}</p>` : ''}`;
}

export function guideView(catalog, step, chosen, replay) {
  const book = catalog.find(item => item.id === chosen) || catalog[0];
  const [title, note] = steps[step];
  const progress = steps.map(([label], index) =>
    `<button type="button" data-action="guide-step/${index}" aria-label="${esc(label)}"
      ${index === step ? 'aria-current="step"' : ''} ${index <= step ? 'class="reached"' : ''}><span></span></button>`).join('');
  let content;
  if (!step) content = art('guide-travel-walk', 'guide-walker', '果糖拖着红色行李箱向前走');
  else if (step === 1) content = `<section class="guide-demo guide-shelf">${heading('我的书架', 'library-big', '')}
    <div class="guide-covers">${catalog.filter(item => item.id !== 'custom').map(item =>
      `<button type="button" data-action="guide-book/${item.id}" aria-label="${esc(item.label)}"
        aria-pressed="${book.id === item.id}">${face(item, book.id === item.id)}</button>`).join('')}</div></section>`;
  else if (step === 7) content = `<div class="guide-departure">${face(book, false)}<strong>${esc(book.first || book.title)}</strong></div>`;
  else content = `<section class="guide-demo" id="guide-demo">${demo(step, book, 0)}</section>`;
  const next = step === 0 ? '出发吧' : step === 7 ? replay ? '回到地图' : '出发' : '继续';
  const nextAction = step === 7 ? 'guide-finish' : `guide-step/${step + 1}`;
  const secondary = replay ? button('关闭帮助', 'guide-close', '', 'text-btn') : step === 0
    ? button('已有存档？从文件恢复', 'restore', '', 'text-btn')
    : step < 7 ? button('直接上地图', 'guide-finish', '', 'text-btn') : '';
  return `<div class="guide-page" data-step="${step}">
    <nav class="guide-trail" aria-label="导览步骤">${progress}</nav>
    <div class="guide-scroll"><div class="guide-content"><header><h1>${title}</h1>${note ? `<p>${note}</p>` : ''}</header>${content}</div></div>
    <footer class="guide-footer">${secondary}
      <button type="button" class="btn guide-next" data-action="${nextAction}"><span>${next}</span>${icon('arrow-right')}</button>
      ${!replay && step === 0 ? '<input type="file" id="restore-file" accept=".json,application/json" hidden>' : ''}
    </footer></div>`;
}

export function setupGuide(root, catalog, step, chosen) {
  const panel = root.querySelector('#guide-demo');
  if (!panel) return;
  const book = catalog.find(item => item.id === chosen) || catalog[0];
  panel.addEventListener('click', event => {
    const control = event.target.closest('[data-guide-beat]');
    if (!control) return;
    panel.innerHTML = demo(step, book, Number(control.dataset.guideBeat));
    panel.querySelector(`[data-guide-beat="${control.dataset.guideBeat}"]`)?.focus();
  });
  if (state.settings.reduceMotion || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const beats = { 2: [1650, 1650], 3: [700], 4: [420, 790, 640], 5: [1800, 1800, 1600], 6: [540, 700] }[step];
  let delay = 380;
  let manual = false;
  panel.addEventListener('click', () => { manual = true; }, { once: true });
  beats.forEach((duration, index) => {
    delay += duration + 260;
    setTimeout(() => {
      if (panel.isConnected && !manual && !panel.contains(document.activeElement)) panel.innerHTML = demo(step, book, index + 1);
    }, delay);
  });
}
