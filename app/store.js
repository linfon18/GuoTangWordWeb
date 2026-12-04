const storageKey = 'fructose-web-1';
const schedule = [1, 3, 7, 14, 30, 60];
const defaults = () => ({
  version: 1,
  book: 'primary',
  guideComplete: false,
  records: {},
  stations: {},
  saved: {},
  custom: {},
  days: {},
  tickets: {},
  resume: null,
  settings: { name: '小旅人', theme: 'system', rate: 1, autoplay: false, reduceMotion: false, goal: 25 }
});

function validObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

export function decodeBackup(text) {
  const value = JSON.parse(text);
  if (!validObject(value) || value.version !== 1 || !validObject(value.records) || !validObject(value.settings)) {
    throw new Error('无法识别这份 Web 旅行存档');
  }
  const result = defaults();
  result.guideComplete = value.guideComplete !== false;
  if (typeof value.book === 'string' && /^(primary|junior|senior|cet4|cet6|ielts|toefl|postgrad|tem8|01|custom)$/.test(value.book)) {
    result.book = value.book;
  }
  for (const key of ['records', 'stations', 'saved', 'custom', 'days', 'tickets']) {
    if (validObject(value[key])) result[key] = value[key];
  }
  result.settings = { ...result.settings, ...value.settings };
  result.resume = value.resume?.type && Array.isArray(value.resume.queue) ? value.resume : null;
  return result;
}

let initial;
try {
  const backup = localStorage.getItem(storageKey);
  initial = backup ? decodeBackup(backup) : defaults();
} catch {
  initial = defaults();
}

export let state = initial;

export function save() {
  try {
    localStorage.setItem(storageKey, JSON.stringify(state));
    return true;
  } catch {
    window.dispatchEvent(new Event('storage-full'));
    return false;
  }
}

export function restore(value) {
  const previous = state;
  state = value;
  if (save()) return;
  state = previous;
  throw new Error('浏览器储存空间不足，进度未替换');
}

export function dateKey(date = new Date()) {
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()].map((part, index) =>
    index === 0 ? part : String(part).padStart(2, '0')).join('-');
}

export function streak() {
  const date = new Date();
  if (!state.days[dateKey(date)]) date.setDate(date.getDate() - 1);
  let count = 0;
  while (state.days[dateKey(date)]?.length) {
    count++;
    date.setDate(date.getDate() - 1);
  }
  return count;
}

export function wordKey(book, id) {
  return `${book}/${id}`;
}

export function wordSnapshot(word, book) {
  const { id, term, meaning, pos, art, example, translation, review, reviewTranslation, context, aliases, sourceBook, sourceId } = word;
  return { id, term, meaning, pos, art, example, translation, review, reviewTranslation, context, aliases, book, sourceBook, sourceId };
}

export function mark(word, book, correct) {
  const key = wordKey(book, word.id);
  const previous = state.records[key];
  const level = correct ? Math.min((previous?.level ?? -1) + 1, schedule.length - 1) : -1;
  const next = new Date();
  if (level >= 0) next.setDate(next.getDate() + schedule[level]);
  state.records[key] = { ...wordSnapshot(word, book), level, due: dateKey(next), updated: Date.now() };
  const today = dateKey();
  state.days[today] ||= [];
  if (!state.days[today].includes(key)) state.days[today].push(key);
  save();
  return state.records[key];
}

export function dueWords() {
  const today = dateKey();
  return Object.values(state.records).filter(record => record.due <= today)
    .sort((a, b) => a.due.localeCompare(b.due) || a.updated - b.updated);
}

export function toggleSaved(word, book) {
  const key = wordKey(book, word.id);
  if (state.saved[key]) delete state.saved[key];
  else state.saved[key] = wordSnapshot(word, book);
  save();
}
