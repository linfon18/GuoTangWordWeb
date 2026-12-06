import { decorateImages, json, personalWordID, wordIllustrations, wordPhonetic } from './data.js';
import { dateKey, familiarityKey, playerAvatar, restore, state, streak, studyDayCount } from './store.js';
import { art, button, dialog, drawArt, esc, icon, loadArt, main, showDialog, toast } from './ui.js';

export function checkInView(day, settlement = false, origin = 'calendar') {
  const entries = state.days[day] || [];
  const count = studyDayCount(day);
  const consecutive = streak(new Date(`${day}T12:00:00`));
  const records = entries.map(key => state.records[key]).filter(Boolean);
  const pictured = new Map(records.filter(word => word.id).map(word => [familiarityKey(word), word]));
  for (const key of state.checkInWords?.[day] || []) {
    const word = state.records[key];
    if (word?.art && word.id) pictured.set(familiarityKey(word), word);
  }
  const choices = [...pictured.values()].sort((a, b) => {
    const first = a.term.toLowerCase();
    const second = b.term.toLowerCase();
    return first < second ? -1 : first > second ? 1 : 0;
  });
  const returnRoute = { map: 'map', journal: 'journal' }[origin] || `journal/days/${day}`;
  const back = settlement
    ? `<button class="icon-btn" type="button" data-action="finish" title="返回" aria-label="返回">${icon('arrow-left')}</button>`
    : `<a class="icon-btn" href="#${esc(returnRoute)}" title="返回" aria-label="返回">${icon('arrow-left')}</a>`;
  return {
    day, choices, count, consecutive,
    markup: `<section class="check-in-view">
      <header class="check-in-header">${back}<h1>学习签到卡</h1></header>
      ${count ? `<div class="check-in-print">
        <canvas width="1080" height="1350" aria-label="旅行签到，${esc(day)}，${count} 词，连续学习第 ${consecutive} 天"></canvas>
        ${choices.length ? '<button type="button" class="check-in-art" aria-haspopup="dialog" hidden>换插画</button>' : ''}
      </div>
      <div class="check-in-actions">
        <button class="check-in-share" type="button" data-action="share-check-in" disabled>分享签到卡 ${icon('upload')}</button>
        <button class="check-in-save" type="button" data-action="save-check-in" disabled>保存图片</button>
        <p class="check-in-note">也可以保存图片，在朋友圈或 QQ 空间发布。</p>
      </div>`
      : '<div class="check-in-empty"><h2>这天还没有签到卡</h2><p>完成一个词的练习后即可生成。</p></div>'}
      ${settlement ? `<footer class="station-paper-dock">${button('返回地图', 'finish', '', 'check-in-return')}</footer>` : ''}
    </section>`
  };
}

function print(canvas, { day, count, consecutive }, illustration, { image, actor }) {
  const context = canvas.getContext('2d');
  context.setTransform(3, 0, 0, 3, 0, 0);
  context.fillStyle = '#fff';
  context.fillRect(0, 0, 360, 450);
  drawArt(context, illustration, 0, 0, 360, 268);
  const shade = context.createLinearGradient(0, 0, 0, 268);
  shade.addColorStop(0, '#00000085');
  shade.addColorStop(.34, '#0000');
  shade.addColorStop(.65, '#0000');
  shade.addColorStop(1, '#0000008c');
  context.fillStyle = shade;
  context.fillRect(0, 0, 360, 268);
  const text = (value, x, y, size, color, align = 'left', bold = true) => {
    context.fillStyle = color;
    context.font = `${bold ? 700 : 400} ${size}px ${bold ? 'ui-rounded, ' : ''}system-ui, sans-serif`;
    context.textAlign = align;
    context.fillText(value, x, y);
    return context.measureText(value).width;
  };
  const date = new Date(`${day}T12:00:00`);
  const fullDate = `${day.slice(0, 4)}年${date.getMonth() + 1}月${date.getDate()}日`;
  context.fillStyle = '#fff';
  if (context.roundRect) {
    context.beginPath();
    context.roundRect(20, 21, 12, 15, 2);
    context.fill();
  } else context.fillRect(20, 21, 12, 15);
  context.strokeStyle = '#515658';
  context.beginPath();
  context.moveTo(23, 24);
  context.lineTo(23, 33);
  context.stroke();
  text('果糖单词', 37, 34, 14, '#fff');
  text(fullDate, 340, 34, 15, '#fff', 'right');
  text('旅行签到', 20, 248, 36, '#fff');
  text(new Intl.DateTimeFormat('zh-CN', { weekday: 'long' }).format(date), 21, 301, 14, '#5f6265');
  const digits = text(String(count), 20, 363, 60, '#19191b');
  text('词', 27 + digits, 363, 20, '#19191b');
  text(`连续学习第 ${consecutive} 天`, 21, 389, 12, '#19191b');
  context.fillStyle = '#d6d6d8';
  context.fillRect(21, 408, 318, .7);
  text('再难的词，我也能一个个学会。', 21, 431, 13, '#19191b');
  text('学习手记', 339, 431, 13, '#5f6265', 'right', false);
  context.save();
  context.translate(308, 338);
  context.rotate(-Math.PI / 20);
  context.fillStyle = '#fff';
  context.beginPath();
  context.arc(0, 0, 30, 0, Math.PI * 2);
  context.fill();
  context.save();
  context.beginPath();
  context.arc(0, 0, 24, 0, Math.PI * 2);
  context.clip();
  drawArt(context, image, -24, -24, 48, 48);
  context.restore();
  context.strokeStyle = actor.endsWith('-G') ? '#ba4a17' : actor.includes('-P') ? '#19191b' : '#00619f';
  for (const [radius, weight, dash] of [[29.5, 2, []], [26.5, 1, [2, 2]]]) {
    context.lineWidth = weight;
    context.setLineDash(dash);
    context.beginPath();
    context.arc(0, 0, radius, 0, Math.PI * 2);
    context.stroke();
  }
  context.restore();
}

async function checkInAvatar() {
  const actor = playerAvatar();
  const image = await loadArt(actor === 'portrait-P' ? 'portrait-P-upright' : actor);
  return image ? { image, actor } : { image: await loadArt('portrait-G'), actor: 'portrait-G' };
}

export async function setupCheckIn(data) {
  const canvas = main.querySelector('.check-in-print canvas');
  if (!canvas) return;
  const pickerButton = main.querySelector('.check-in-art');
  const controls = [...main.querySelectorAll('.check-in-share, .check-in-save')];
  const counter = loadArt('journal-counter');
  const avatar = checkInAvatar();
  const illustrationKey = data.choices.length ? await wordIllustrations(state.pictures) : () => '';
  if (!canvas.isConnected) return;
  const available = data.choices.map(word => ({ ...word, art: illustrationKey(word) })).filter(word => word.art);
  if (pickerButton) pickerButton.hidden = !available.length;
  let version = 0;
  function selected() {
    const id = state.checkInPictures[data.day];
    return available.find(word => (word.sourceId || word.id) === id) ||
      available.find(word => word.book === 'custom' && personalWordID(word) === id);
  }
  async function render() {
    const current = ++version;
    const key = selected()?.art;
    canvas.printFile = null;
    controls.forEach(control => { control.disabled = true; });
    const illustration = key ? await loadArt(key, true).catch(() => null) : null;
    const [background, portrait] = await Promise.all([illustration || counter, avatar]);
    if (current !== version || !canvas.isConnected) return;
    print(canvas, data, background, portrait);
    if (!background || !portrait.image) return;
    const blob = await new Promise(resolve => canvas.toBlob(resolve));
    if (current !== version || !canvas.isConnected || !blob) return;
    canvas.printFile = new File([blob], `果糖签到卡-${data.day}.png`, { type: 'image/png' });
    controls.forEach(control => { control.disabled = false; });
  }
  pickerButton?.addEventListener('click', async () => {
    const phonetics = state.settings.phonetics === false ? {} : await json('data/widget-phonetics.json').catch(() => ({}));
    if (!canvas.isConnected || !pickerButton.isConnected) return;
    const active = selected();
    const choices = [{ term: '原签到图', id: '', art: 'journal-counter' }, ...available];
    showDialog('当天的词图', `<div class="check-in-art-grid">${choices.map((word, index) => {
      const ipa = word.id && wordPhonetic(phonetics, word);
      const checked = active ? word === active : !word.id;
      return `<button type="button" data-picture-index="${index}" aria-pressed="${checked}">
        <span class="check-in-art-preview">${art(word.art)}${checked ? icon('check') : ''}</span>
        <strong>${esc(word.term)}</strong>${ipa ? `<span class="phonetic">${esc(ipa)}</span>` : ''}</button>`;
    }).join('')}</div>`);
    dialog.dataset.view = 'check-in-picker';
    const header = dialog.querySelector('header');
    header.querySelector('h2').id = 'check-in-picker-title';
    dialog.setAttribute('aria-labelledby', 'check-in-picker-title');
    header.querySelector('button').outerHTML = '<button type="button" class="check-in-original">用原图</button>';
    const pick = async id => {
      try {
        restore({ ...state, checkInPictures: { ...state.checkInPictures, [data.day]: id } });
        dialog.close();
        await render();
      } catch (error) {
        toast(error.message);
      }
    };
    header.querySelector('button').addEventListener('click', () => pick(''));
    for (const control of dialog.querySelectorAll('[data-picture-index]')) {
      control.addEventListener('click', () => {
        const word = choices[Number(control.dataset.pictureIndex)];
        pick(word.sourceId || word.id);
      });
    }
    dialog.querySelector('[aria-pressed="true"]')?.focus({ preventScroll: true });
    decorateImages(dialog);
  });
  return render();
}

export function checkInDay(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || '')) return dateKey();
  const date = new Date(`${value}T12:00:00`);
  return Number.isNaN(date.valueOf()) || dateKey(date) !== value ? dateKey() : value;
}
