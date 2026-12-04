import { dateKey, state, streak } from './store.js';
import { button, drawArt, esc, icon, loadArt, main } from './ui.js';

export function checkInView(day, settlement = false, origin = 'journal') {
  const records = (state.days[day] || []).map(key => state.records[key]).filter(Boolean);
  const sources = [...new Set(records.map(word => word.art).filter(Boolean))];
  const finishLabel = { words: '返回随身词册', review: '返回复习模式' }[origin] || '返回地图';
  const back = settlement
    ? `<button class="icon-btn" type="button" data-action="finish" title="${finishLabel}" aria-label="${finishLabel}">${icon('arrow-left')}</button>`
    : `<a class="icon-btn" href="#${origin === 'map' ? 'map' : `journal/days/${esc(day.slice(0, 7))}`}" title="返回" aria-label="返回">${icon('arrow-left')}</a>`;
  return {
    day, sources, count: records.length,
    markup: `<section class="check-in-view">
      <header class="check-in-header">${back}<h1>学习签到卡</h1></header>
      ${records.length ? `<div class="check-in-print">
        <canvas width="1080" height="1350" aria-label="旅行签到，${esc(day)}，${records.length} 词"></canvas>
        ${sources.length ? `<label class="check-in-art">
          <span>换插画</span><select aria-label="换插画">
            <option value="">手帐柜台</option>
            ${sources.map((source, index) => `<option value="${index}" ${index === 0 ? 'selected' : ''}>${esc(records.find(word => word.art === source).term)}</option>`).join('')}
          </select></label>` : ''}
      </div>
      <button class="check-in-share" type="button" data-action="share-check-in" disabled>分享签到卡 ${icon('upload')}</button>
      <button class="check-in-save" type="button" data-action="save-check-in" disabled>保存图片</button>`
      : '<div class="check-in-empty"><h2>这天还没有签到卡</h2><p>完成一个词的练习后即可生成。</p></div>'}
      ${settlement ? `<footer class="station-paper-dock">${button(finishLabel, 'finish', '', 'check-in-return')}</footer>` : ''}
    </section>`
  };
}

function print(canvas, { day, count }, illustration, avatar) {
  const context = canvas.getContext('2d');
  context.setTransform(3, 0, 0, 3, 0, 0);
  context.fillStyle = '#fff';
  context.fillRect(0, 0, 360, 450);
  context.fillStyle = '#224537';
  context.fillRect(0, 0, 360, 268);
  drawArt(context, illustration, 0, 0, 360, 268);
  const shade = context.createLinearGradient(0, 0, 0, 268);
  shade.addColorStop(0, '#00000085');
  shade.addColorStop(.34, '#0000');
  shade.addColorStop(.65, '#0000');
  shade.addColorStop(1, '#0000008c');
  context.fillStyle = shade;
  context.fillRect(0, 0, 360, 268);
  const text = (value, x, y, size, color, align = 'left') => {
    context.fillStyle = color;
    context.font = `700 ${size}px system-ui, sans-serif`;
    context.textAlign = align;
    context.fillText(value, x, y);
    return context.measureText(value).width;
  };
  const date = new Date(`${day}T12:00:00`);
  const fullDate = `${date.getFullYear()}年${date.getMonth() + 1}月${date.getDate()}日`;
  context.fillStyle = '#fff';
  context.fillRect(20, 21, 12, 15);
  context.fillStyle = '#516458';
  context.fillRect(23, 24, 1, 9);
  text('果糖单词', 37, 34, 14, '#fff');
  text(fullDate, 340, 34, 15, '#fff', 'right');
  text('旅行签到', 20, 248, 36, '#fff');
  text(new Intl.DateTimeFormat('zh-CN', { weekday: 'long' }).format(date), 21, 301, 14, '#5f6265');
  const digits = text(String(count), 20, 363, 60, '#19191b');
  text('词', 27 + digits, 363, 20, '#19191b');
  text(`连续学习第 ${streak(date)} 天`, 21, 389, 12, '#19191b');
  context.fillStyle = '#d6d6d8';
  context.fillRect(21, 408, 318, .7);
  text('再难的词，我也能一个个学会。', 21, 431, 13, '#19191b');
  text('学习手记', 339, 431, 13, '#5f6265', 'right');
  context.save();
  context.beginPath();
  context.arc(308, 338, 24, 0, Math.PI * 2);
  context.clip();
  drawArt(context, avatar, 284, 314, 48, 48);
  context.restore();
  context.strokeStyle = '#ba4e17';
  context.lineWidth = 2;
  context.beginPath();
  context.arc(308, 338, 29.5, 0, Math.PI * 2);
  context.stroke();
}

export function setupCheckIn(data) {
  const canvas = main.querySelector('.check-in-print canvas');
  if (!canvas) return;
  const select = main.querySelector('.check-in-art select');
  const controls = [...main.querySelectorAll('.check-in-share, .check-in-save')];
  const counter = loadArt('journal-counter');
  const chosenAvatar = /^portrait-[GPS]$/.test(state.settings.avatar) ? state.settings.avatar : 'portrait-G';
  const avatar = loadArt(chosenAvatar);
  let version = 0;
  async function render() {
    const current = ++version;
    const value = select?.value;
    const key = value ? data.sources[Number(value)] : null;
    controls.forEach(control => { control.disabled = true; });
    const illustration = key ? await loadArt(key).catch(() => null) : null;
    const [background, portrait] = await Promise.all([illustration || counter, avatar]);
    if (current !== version || !canvas.isConnected) return;
    print(canvas, data, background, portrait);
    const blob = await new Promise(resolve => canvas.toBlob(resolve));
    if (current !== version || !canvas.isConnected || !blob) return;
    canvas.printFile = new File([blob], `果糖签到卡-${data.day}.png`, { type: 'image/png' });
    controls.forEach(control => { control.disabled = false; });
  }
  select?.addEventListener('change', render);
  return render();
}

export function checkInDay(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || '')) return dateKey();
  const date = new Date(`${value}T12:00:00`);
  return Number.isNaN(date.valueOf()) || dateKey(date) !== value ? dateKey() : value;
}
