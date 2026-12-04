import { allWords, json, wordPhonetic } from './data.js';
import { familiarity, restore, state, wordKey } from './store.js';
import { lightPicker } from './travel.js';
import { button, dialog, enc, esc, icon, iconButton, main, onSearch, showDialog } from './ui.js';

export function wordEditorView(book) {
  return `<section class="word-editor">
    <header class="check-in-header"><a class="icon-btn" href="#settings" aria-label="返回">${icon('arrow-left')}</a>
      <h1>编辑${esc(book.label)}</h1></header>
    <input id="search" type="search" placeholder="搜索英文或中文" aria-label="搜索英文或中文">
    <div class="word-editor-filters" role="group" aria-label="熟悉度">
      <button type="button" data-known="false" aria-pressed="true">学习中</button>
      <button type="button" data-known="true" aria-pressed="false">已掌握</button>
    </div>
    <div class="word-editor-list" role="region" aria-label="单词列表" tabindex="0"></div>
    ${book.id !== 'custom' ? button('采一个词', 'editor-add', '', 'btn word-editor-add') : ''}
  </section>`;
}

export async function setupWordEditor(book, rememberWords) {
  const root = main.querySelector('.word-editor');
  const region = root.querySelector('.word-editor-list');
  const filters = [...root.querySelectorAll('[data-known]')];
  const [rows, phonetics] = await Promise.all([allWords(book.id, { includeRemoved: true }),
    state.settings.phonetics !== false ? json('data/widget-phonetics.json').catch(() => ({})) : {}]);
  if (!root.isConnected) return;
  const byId = new Map(rows.map(word => [word.id, word]));
  rememberWords(byId, book.id);
  let query = root.querySelector('#search').value.trim().toLowerCase();
  let known = false;
  let matches = [];
  let offset = 0;

  function appendRows() {
    const batch = matches.slice(offset, offset + 60);
    offset += batch.length;
    region.insertAdjacentHTML('beforeend', batch.map(word => {
      const target = `${book.id}/${enc(word.id)}`;
      const ipa = wordPhonetic(phonetics, word);
      return `<article class="word-editor-row" data-word-id="${esc(word.id)}">
        ${lightPicker(word, book.id, familiarity(word)?.light, true)}
        <button type="button" class="word-editor-term" data-action="word/${target}" title="${esc(word.term)}">
          <strong lang="en">${esc(word.term)}</strong>${ipa ? `<small lang="en">/${esc(ipa)}/</small>` : ''}
          <span>${esc(word.meaning)}</span>
        </button>
        ${iconButton('词条操作', `editor-actions/${target}`, 'menu', 'aria-haspopup="dialog"')}
      </article>`;
    }).join(''));
  }

  function update(reset = false) {
    const removed = new Set(state.bookChanges[book.id]?.removed);
    matches = rows.filter(word => !removed.has(word.id) && known === (familiarity(word)?.light === 'blue') &&
      (!query || word.term.toLowerCase().includes(query) || (word.meaning || '').includes(query)));
    const previous = region.scrollTop;
    const active = document.activeElement;
    const id = active.closest('.word-editor-row')?.dataset.wordId;
    const loaded = reset ? 60 : Math.max(60, offset);
    region.replaceChildren();
    offset = 0;
    while (offset < Math.min(loaded, matches.length)) appendRows();
    region.scrollTop = reset ? 0 : previous;
    if (id) {
      const row = region.querySelector(`[data-word-id="${CSS.escape(id)}"]`);
      (row?.querySelector(active.classList.contains('word-light') ? '.word-light' : '.word-editor-term') || region)
        .focus({ preventScroll: true });
    }
  }

  filters.forEach(control => control.addEventListener('click', () => {
    known = control.dataset.known === 'true';
    filters.forEach(item => item.setAttribute('aria-pressed', String(item === control)));
    update(true);
  }));
  onSearch(value => { query = value.toLowerCase(); update(true); });
  region.addEventListener('scroll', () => {
    if (offset < matches.length && region.scrollHeight - region.scrollTop - region.clientHeight < 220) appendRows();
  }, { passive: true });

  let press;
  let longPressed;
  const rowFor = event => event.target.closest('.word-editor-row');
  const cancelPress = () => {
    clearTimeout(press?.timer);
    press = null;
  };
  const showActions = row => editorActions(book.id, byId.get(row.dataset.wordId));
  region.addEventListener('pointerdown', event => {
    cancelPress();
    longPressed = null;
    const row = rowFor(event);
    if (!event.isPrimary || event.button !== 0 || !row || event.target.closest('.word-light, [aria-haspopup]')) return;
    press = { x: event.clientX, y: event.clientY, timer: setTimeout(() => {
      if (!row.isConnected) return;
      longPressed = row;
      showActions(row);
    }, 500) };
  });
  region.addEventListener('pointermove', event => {
    if (press && Math.hypot(event.clientX - press.x, event.clientY - press.y) > 9) cancelPress();
  });
  for (const event of ['pointerup', 'pointercancel', 'pointerleave']) region.addEventListener(event, cancelPress);
  region.addEventListener('click', event => {
    if (!longPressed || rowFor(event) !== longPressed) return;
    event.preventDefault();
    event.stopPropagation();
    longPressed = null;
  }, true);
  region.addEventListener('contextmenu', event => {
    const row = rowFor(event);
    if (!row) return;
    event.preventDefault();
    cancelPress();
    showActions(row);
  });
  update();
  return update;
}

function changesFor(book) {
  return state.bookChanges[book] || { removed: [], extras: [] };
}

function saveChanges(book, changes, patch = {}) {
  restore({ ...state, ...patch, bookChanges: { ...state.bookChanges, [book]: changes } });
}

export function editorAdd(book) {
  showDialog('采一个词', `<form id="editor-add" class="form" data-book="${esc(book)}">
    <input name="term" lang="en" placeholder="英语单词" aria-label="英语单词" required>
    <input name="meaning" placeholder="中文释义" aria-label="中文释义" required>
    <input name="example" lang="en" placeholder="英文例句" aria-label="英文例句">
    <input name="translation" placeholder="例句翻译" aria-label="例句翻译">
    <div class="actions">${button('取消', 'close', '')}<button class="btn primary">收进词书</button></div></form>`);
}

export async function editorSave(form) {
  const book = form.dataset.book;
  if (book !== state.book || book === 'custom') return false;
  const values = Object.fromEntries([...new FormData(form)].map(([key, value]) => [key, value.trim()]));
  const { term, meaning, example, translation } = values;
  const rows = await allWords(book, { includeRemoved: true });
  if (!form.isConnected || !dialog.open || book !== state.book) return false;
  const invalid = (name, message) => {
    const field = form.elements[name];
    field.setCustomValidity(message);
    field.reportValidity();
    field.addEventListener('input', () => field.setCustomValidity(''), { once: true });
    return false;
  };
  if (!term || !meaning) return invalid(term ? 'meaning' : 'term', '请填写');
  const edit = changesFor(book);
  const match = rows.find(word => word.term.toLowerCase() === term.toLowerCase());
  if (match) {
    if (!edit.removed.includes(match.id)) return invalid('term', '这个词已经在本书中');
    saveChanges(book, { ...edit, removed: edit.removed.filter(id => id !== match.id) });
  } else {
    if (!example) return invalid('example', '请为新词写一句英文例句');
    const id = `user-${crypto.randomUUID()}`;
    const word = { id, ...values, book, review: example, reviewTranslation: translation, pos: '',
      cue: meaning, symbol: 'bookmark', actor: 'G' };
    saveChanges(book, { ...edit, extras: [...edit.extras, word] });
  }
  return true;
}

export function editorActions(book, word) {
  const target = `${book}/${enc(word.id)}`;
  const picture = changesFor(book).extras.some(entry => entry.id === word.id);
  showDialog(word.term, `<div class="word-editor-menu">
    ${button('从本书移除', `editor-confirm/${target}`, '')}
    ${picture ? button('更换配图', `editor-picture/${target}`, '') : ''}
  </div>`);
}

export function editorConfirm(book, word) {
  showDialog(`从这本词书移除 ${word.term}？`, `<div class="actions">
    ${button('取消', 'close', '')}${button('移除', `editor-remove/${book}/${enc(word.id)}`, '', 'btn primary')}</div>`);
}

export function editorRemove(book, word) {
  const edit = changesFor(book);
  if (edit.removed.includes(word.id)) return;
  const patch = {};
  const key = wordKey(book, word.id);
  const matches = entry => entry.book === book && entry.id === word.id;
  for (const name of ['resume', 'pausedReview', 'pausedStation']) {
    const draft = state[name];
    if (!draft?.queue[draft.position] || !draft.queue.slice(draft.position).some(matches)) continue;
    const queue = draft.queue.filter(entry => !matches(entry));
    const position = draft.position - draft.queue.slice(0, draft.position).filter(matches).length;
    if (!queue[position]) {
      patch[name] = null;
      continue;
    }
    patch[name] = { ...draft, queue, position, attempts: { ...draft.attempts }, results: { ...draft.results } };
    if (draft.wordCount != null) patch[name].wordCount = Math.max(1, draft.wordCount - 1);
    if (matches(draft.queue[draft.position])) {
      for (const key of ['answer', 'selection', 'spelling']) delete patch[name][key];
    }
    delete patch[name].attempts[key];
    delete patch[name].results[key];
  }
  if (patch.resume === null && state.resume?.dailyReview) {
    patch.resume = Object.hasOwn(patch, 'pausedStation') ? patch.pausedStation : state.pausedStation;
    patch.pausedStation = null;
  }
  saveChanges(book, { ...edit, removed: [...edit.removed, word.id] }, patch);
}

export async function editorPicture(book, id, file) {
  if (!file || book !== state.book || !changesFor(book).extras.some(word => word.id === id)) return false;
  if (file.size > 25000000) throw new Error('图片超过 25 MB');
  const source = URL.createObjectURL(file);
  const canvas = document.createElement('canvas');
  let src;
  try {
    const image = new Image();
    image.src = source;
    await image.decode();
    const scale = Math.min(1, 1100 / Math.max(image.naturalWidth, image.naturalHeight));
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext('2d', { alpha: false });
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    src = canvas.toDataURL('image/jpeg', .86);
  } catch {
    throw new Error('无法读取这张图片');
  } finally {
    URL.revokeObjectURL(source);
    canvas.width = canvas.height = 0;
  }
  const edit = changesFor(book);
  const word = edit.extras.find(entry => entry.id === id);
  if (!word || book !== state.book) return false;
  const art = word.art?.startsWith('drawing-') ? word.art : `drawing-${crypto.randomUUID()}`;
  const extras = edit.extras.map(entry => entry.id === id ? { ...entry, art } : entry);
  const patch = { pictures: { ...state.pictures, [art]: src } };
  const key = wordKey(book, id);
  for (const collection of ['records', 'saved']) {
    if (state[collection][key]) patch[collection] = { ...state[collection], [key]: { ...state[collection][key], art } };
  }
  for (const name of ['resume', 'pausedReview', 'pausedStation']) {
    const draft = state[name];
    if (draft?.queue.some(entry => entry.book === book && entry.id === id)) {
      patch[name] = { ...draft, queue: draft.queue.map(entry => entry.book === book && entry.id === id ? { ...entry, art } : entry) };
    }
  }
  saveChanges(book, { ...edit, extras }, patch);
  return true;
}
