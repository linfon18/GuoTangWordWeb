const storageKey = 'fructose-web-1';
export const currentStationLayout = 'ios-25-v1';
export const undatedStamp = -1;
export const personalStationLabels = { title: '我的采词簿', ticket: '手写词签' };
export const readingRates = ['0.85', '1.0', '1.15'];
const legacyReadingRates = { 0.65: 0.85, 0.8: 0.85, 1.2: 1.15, 1.4: 1.15 };
const bookID = /^(primary|junior|senior|cet4|cet6|ielts|toefl|postgrad|tem8|01|custom)$/;
const draftFields = ['resume', 'pausedReview', 'pausedStation'];
const emptyDrafts = () => ({ resume: null, pausedReview: null, pausedStation: null, parkedStations: [] });
const defaults = () => ({
  version: 1,
  stationLayout: currentStationLayout,
  book: 'primary',
  guideComplete: false,
  records: {},
  lights: {},
  stations: {},
  albumPictures: {},
  stampActors: {},
  saved: {},
  custom: {},
  bookChanges: {},
  pictures: {},
  checkInPictures: {},
  checkInWords: {},
  firstStudyWords: {},
  hasSettled: false,
  festivalRemainder: 0,
  days: {},
  earlierCounts: {},
  reviewed: {},
  tickets: {},
  ...emptyDrafts(),
  bookDrafts: {},
  settings: { name: '小旅人', theme: 'system', rate: 1, autoplay: true, sentences: true, effects: true,
    haptics: true, reduceMotion: false, goal: 10 }
});

function validObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

export function normalizeReadingRate(value) {
  const rate = Number(value);
  if (readingRates.some(choice => Number(choice) === rate)) return rate;
  return legacyReadingRates[rate] ?? 1;
}

function readDraft(value) {
  if (!value?.type || !Array.isArray(value.queue)) return null;
  if (Object.hasOwn(value, 'festivalPending')) {
    if (value.festivalPending === true) {
      value.earnedFestival = true;
      value.festivalPlayed = false;
    }
    delete value.festivalPending;
  }
  const shelfRoute = /^words\/(?:primary|junior|senior|cet4|cet6|ielts|toefl|postgrad|tem8|01|custom)(?:\/(?:catalog|tools|map))?$/;
  if (value.type === 'review' && shelfRoute.test(value.returnTo)) {
    value.dailyReview = true;
    delete value.returnTo;
  } else if (!shelfRoute.test(value.returnTo)) {
    delete value.returnTo;
  }
  if (value.type === 'review' && !value.dailyReview) {
    value.dailyReview = true;
    value.applyDailyReviewLimit = false;
  }
  return value;
}

function mapBookDrafts(data, update) {
  const drafts = emptyDrafts();
  for (const field of draftFields) drafts[field] = update(data[field]);
  if (Array.isArray(data.parkedStations)) {
    for (const item of data.parkedStations) {
      const draft = update(item);
      if (!draftChapter(draft)) continue;
      const interrupted = draft.dailyReview && update(draft.interruptedDraft);
      const { interruptedDraft, ...rest } = draft;
      drafts.parkedStations.push(interrupted ? { ...rest, interruptedDraft: interrupted } : rest);
    }
  }
  if (data.resume?.dailyReview && !drafts.resume) {
    drafts.resume = drafts.pausedStation;
    drafts.pausedStation = null;
  }
  return drafts;
}

export function mapStudyDrafts(data, update) {
  const bookDrafts = {};
  for (const [book, stored] of Object.entries(data.bookDrafts || {})) {
    if (book !== data.book && bookID.test(book) && validObject(stored)) {
      bookDrafts[book] = mapBookDrafts(stored, update);
    }
  }
  return { ...mapBookDrafts(data, update), bookDrafts };
}

export function decodeBackup(text) {
  const value = JSON.parse(text);
  if (!validObject(value) || value.version !== 1 || !validObject(value.records) || !validObject(value.settings)) {
    throw new Error('无法识别这份 Web 旅行存档');
  }
  const result = defaults();
  result.stationLayout = value.stationLayout === currentStationLayout ? currentStationLayout : 'web-raw-v1';
  result.guideComplete = value.guideComplete !== false;
  if (typeof value.book === 'string' && bookID.test(value.book)) {
    result.book = value.book;
  }
  for (const key of ['records', 'stations', 'saved', 'custom', 'days', 'reviewed', 'tickets']) {
    if (validObject(value[key])) result[key] = value[key];
  }
  for (const [key, ticket] of Object.entries(result.tickets)) {
    if (ticket?.book === 'custom' && Number.isSafeInteger(ticket.id) && ticket.id > 0 &&
        key === wordKey('custom', ticket.id)) {
      ticket.title = personalStationLabels.title;
      ticket.name = personalStationLabels.ticket;
    }
  }
  for (const [book, changes] of Object.entries(value.bookChanges || {})) {
    if (!/^(primary|junior|senior|cet4|cet6|ielts|toefl|postgrad|tem8|01|custom)$/.test(book) || !validObject(changes)) continue;
    result.bookChanges[book] = {
      removed: Array.isArray(changes.removed) ? changes.removed.filter(id => typeof id === 'string') : [],
      extras: Array.isArray(changes.extras) ? changes.extras.filter(word => /^user-[\w-]+$/.test(word?.id) &&
        typeof word.term === 'string' && word.term.trim()) : []
    };
  }
  if (Array.isArray(value.androidCustom?.order) && Array.isArray(value.androidCustom.retired)) {
    result.androidCustom = {
      order: value.androidCustom.order.filter(id => typeof id === 'string' && id),
      retired: value.androidCustom.retired.filter(word => typeof word?.id === 'string' && word.id &&
        typeof word.term === 'string' && word.term.trim()).map(word => wordSnapshot(word, 'custom'))
    };
  }
  for (const [key, src] of Object.entries(value.pictures || {})) {
    if (/^drawing-[\w-]+$/.test(key) && isPicture(src)) result.pictures[key] = src;
  }
  for (const field of ['stampActors', 'albumPictures']) {
    if (!validObject(value[field])) continue;
    for (const [key, choice] of Object.entries(value[field])) {
      const [book, station, extra] = key.split('/');
      if (extra !== undefined || !bookID.test(book) || !/^[1-9]\d*$/.test(station)) continue;
      if (field === 'stampActors' ? ['G', 'P', 'S'].includes(choice) : typeof choice === 'string' && choice) {
        result[field][key] = choice;
      }
    }
  }
  for (const field of ['checkInPictures', 'firstStudyWords']) {
    if (!validObject(value[field])) continue;
    for (const [day, id] of Object.entries(value[field])) {
      if (/^\d{4}-\d{2}-\d{2}$/.test(day) && typeof id === 'string') result[field][day] = id;
    }
  }
  for (const [day, keys] of Object.entries(value.checkInWords || {})) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !Array.isArray(keys)) continue;
    const pictures = keys.filter(key => typeof key === 'string' && Object.hasOwn(result.records, key) && result.records[key]?.art);
    if (pictures.length) result.checkInWords[day] = pictures;
  }
  if (validObject(value.earlierCounts)) {
    for (const [day, count] of Object.entries(value.earlierCounts)) {
      if (/^\d{4}-\d{2}-\d{2}$/.test(day) && dateKey(new Date(`${day}T12:00:00`)) === day &&
          Number.isSafeInteger(count) && count > 0) result.earlierCounts[day] = count;
    }
  }
  result.hasSettled = typeof value.hasSettled === 'boolean' ? value.hasSettled
    : Object.keys(result.earlierCounts).length > 0 || Object.values(result.days).some(ids => Array.isArray(ids) && ids.length > 0);
  if (Number.isInteger(value.festivalRemainder) && value.festivalRemainder >= 0 && value.festivalRemainder < 25) {
    result.festivalRemainder = value.festivalRemainder;
  }
  if (validObject(value.lights)) result.lights = value.lights;
  else {
    for (const [key, record] of Object.entries(result.records)) {
      if (typeof record?.term !== 'string') continue;
      if ((record.encountered || record.legacyCard) && !record.light && record.level == null) continue;
      const term = familiarityKey(record);
      const previous = result.records[result.lights[term]];
      if ((previous?.updated ?? -1) > (record.updated ?? 0)) continue;
      record.light = record.level < 0 ? 'red' : 'blue';
      Object.defineProperty(result.lights, term, { value: key, enumerable: true, writable: true, configurable: true });
    }
  }
  result.settings = { ...result.settings, ...value.settings };
  result.settings.rate = normalizeReadingRate(result.settings.rate);
  return { ...result, ...mapStudyDrafts({ ...value, book: result.book }, readDraft) };
}

let initial;
try {
  const backup = localStorage.getItem(storageKey);
  initial = backup ? decodeBackup(backup) : defaults();
} catch {
  initial = defaults();
}

export let state = initial;

export function isPicture(src) {
  return typeof src === 'string' && /^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]*={0,2}$/.test(src);
}

export function playerAvatar() {
  const { avatar } = state.settings;
  return /^portrait-[GPS]$/.test(avatar) || Object.hasOwn(state.pictures, avatar) ? avatar : 'portrait-G';
}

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

export function selectBook(book) {
  if (book === state.book || !bookID.test(book)) return;
  const bookDrafts = { ...state.bookDrafts };
  const next = bookDrafts[book] || emptyDrafts();
  delete bookDrafts[book];
  const current = mapBookDrafts(state, draft => draft ?? null);
  if (draftFields.some(field => current[field]) || current.parkedStations.length) bookDrafts[state.book] = current;
  restore({ ...state, ...next, book, bookDrafts });
}

export function stationDraft(book, station) {
  const drafts = book === state.book ? state : state.bookDrafts[book];
  return [drafts?.resume, drafts?.pausedStation, ...(drafts?.parkedStations || [])]
    .find(draft => draft?.book === book && !draft.dailyReview && draft.station === station);
}

export function draftChapter(draft) {
  return draft?.dailyReview ? draft.reviewChapter : draft?.station;
}

export function mapStationDraft(book) {
  if (book !== state.book) return null;
  const draft = state.resume?.dailyReview ? state.pausedStation : state.resume;
  return draft?.book === book && (draftChapter(draft) || draft.finishedOn) ? draft : null;
}

export function switchStationDraft(chapter) {
  const previous = state.resume;
  if (previous && !previous.dailyReview && previous.station === chapter) return;

  const target = state.parkedStations.find(item => draftChapter(item) === chapter);
  const previousChapter = draftChapter(previous);
  const parkedStations = state.parkedStations.filter(item => {
    const id = draftChapter(item);
    return id !== chapter && id !== previousChapter;
  });
  if (previousChapter && previousChapter !== chapter) {
    parkedStations.push(previous.dailyReview && state.pausedStation
      ? { ...previous, interruptedDraft: state.pausedStation } : previous);
  }
  const { interruptedDraft, ...draft } = target || {};
  restore({ ...state, parkedStations, resume: target ? draft : null, pausedStation: interruptedDraft || null });
}

export function takeNextStationDraft() {
  const order = draft => draft.legacyStation ?? draftChapter(draft);
  state.parkedStations.sort((a, b) => order(a) - order(b));
  const next = state.parkedStations.shift();
  if (!next?.interruptedDraft) return next || null;
  const { interruptedDraft, ...draft } = next;
  state.pausedStation = interruptedDraft;
  return draft;
}

export function dateKey(date = new Date()) {
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()].map((part, index) =>
    String(part).padStart(index === 0 ? 4 : 2, '0')).join('-');
}

export function studyDayCount(day) {
  return (state.days[day]?.length || 0) + (state.earlierCounts[day] || 0);
}

export function streak(end) {
  const date = end ? new Date(end) : new Date();
  if (!end && !studyDayCount(dateKey(date))) date.setDate(date.getDate() - 1);
  let count = 0;
  while (studyDayCount(dateKey(date))) {
    count++;
    date.setDate(date.getDate() - 1);
  }
  return count;
}

export function wordKey(book, id) {
  return `${book}/${id}`;
}

export function recoveredWordKeys(draft) {
  const keys = new Set();
  for (const [key, missed] of Object.entries(draft?.attempts || {})) {
    if (missed) keys.add(key);
  }
  for (const word of draft?.receiptWords || []) {
    if (word.recovered) keys.add(wordKey(word.book, word.id));
  }
  return keys;
}

export function wordNotes(word) {
  const notes = {};
  if (Array.isArray(word.aliases)) notes.aliases = word.aliases.filter(alias => typeof alias === 'string');
  for (const key of ['caption', 'usage', 'sourceLabel']) {
    if (typeof word[key] === 'string') notes[key] = word[key];
  }
  for (const key of ['juniorPage', 'page']) {
    if (Number.isSafeInteger(word[key])) notes[key] = word[key];
  }
  if (typeof word.foundation === 'boolean') notes.foundation = word.foundation;
  return notes;
}

export function wordSnapshot(word, book) {
  const { id, term, meaning, pos, art, example, translation, review, reviewTranslation, context,
    sourceBook, sourceId, caseSensitiveSpelling, exercise, distractors, spellings, actor, cue, symbol } = word;
  return { id, term, meaning, pos, art, example, translation, review, reviewTranslation, context, ...wordNotes(word),
    book, sourceBook, sourceId, caseSensitiveSpelling, exercise, distractors, spellings, actor, cue, symbol };
}

export function familiarityKey(word) {
  const term = word.term.normalize('NFC').replace(/\u2019/g, "'").trim().replace(/\s+/g, ' ');
  return word.caseSensitiveSpelling ? term : term.toLowerCase();
}

export function familiarityForKey(term) {
  return Object.hasOwn(state.lights, term) ? state.records[state.lights[term]] : undefined;
}

export function legacyFamiliarity(book, id) {
  const card = state.records[wordKey(book, id)]?.legacyCard;
  if (card) return { light: card.difficult ? 'red' : 'yellow', due: dateKey(new Date(card.due)) };
}

export function familiarity(word, book = word.book || state.book) {
  return familiarityForKey(familiarityKey(word)) || legacyFamiliarity(book, word.id);
}

export function encounter(word, book) {
  const key = wordKey(book, word.id);
  state.records[key] ||= wordSnapshot(word, book);
  state.records[key].encountered = true;
}

export function mark(word, book, light, {
  studied = false, preview = false, reviewPass = false,
  dueInDays = light === 'blue' && studied ? 30 : reviewPass ? 3 : 1
} = {}) {
  const key = wordKey(book, word.id);
  const term = familiarityKey(word);
  const previous = familiarityForKey(term);
  const next = new Date();
  next.setDate(next.getDate() + dueInDays);
  const previewOnly = preview && (!previous || previous.previewOnly);
  const due = light === 'blue' && !studied ? null : dateKey(next);
  const encountered = state.records[key]?.encountered;
  state.records[key] = { ...wordSnapshot(word, book), light, previewOnly, due, updated: Date.now() };
  if (encountered) state.records[key].encountered = true;
  if (reviewPass) state.records[key].lastPassDay = dateKey();
  Object.defineProperty(state.lights, term, { value: key, enumerable: true, writable: true, configurable: true });
  if (studied) {
    const level = light === 'blue' ? 2 : reviewPass ? 1 : 0;
    next.setHours(0, 0, 0, 0);
    state.records[key].legacyCard = { level, due: next.getTime(), difficult: light === 'red' };
    const today = dateKey();
    state.days[today] ||= [];
    if (!state.days[today].some(id => state.records[id] && familiarityKey(state.records[id]) === term)) state.days[today].push(key);
  }
  return state.records[key];
}

export function markMissedAnswer(word, book, { advanced = false, light = 'red' } = {}) {
  const previous = state.records[wordKey(book, word.id)];
  let card = previous?.legacyCard;
  if (card === undefined && previous?.due && !previous.previewOnly) {
    const level = previous.light === 'blue' ? 2 : previous.light === 'yellow' && previous.lastPassDay ? 1 : 0;
    card = { level, due: new Date(`${previous.due}T00:00:00`).getTime() };
  }
  const record = mark(word, book, light);
  if (advanced) card = { level: 0, due: new Date(`${record.due}T00:00:00`).getTime() };
  // A wrong answer can set the shared light before the journal has a card.
  record.legacyCard = card ? { ...card, difficult: true } : null;
}

export function markFamiliarity(word, book, light, encountered = false) {
  const previous = familiarityForKey(familiarityKey(word));
  if (encountered) encounter(word, book);
  const record = mark(word, book, light, { preview: !encountered });
  record.origin = previous?.origin || previous?.book || book;
  record.manuallyMastered = light === 'blue';
  const tomorrow = new Date(record.updated);
  tomorrow.setHours(0, 0, 0, 0);
  tomorrow.setDate(tomorrow.getDate() + 1);
  record.legacyCard = { level: light === 'blue' ? 2 : 0, due: tomorrow.getTime(), difficult: light === 'red' };
  return record;
}

export function reviewWords(catalog) {
  const excluded = new Map(Object.entries(state.bookChanges).map(([book, edit]) => [book, new Set(edit.removed)]));
  if (state.androidCustom?.retired.length) {
    excluded.set('custom', new Set([...(excluded.get('custom') || []), ...state.androidCustom.retired.map(word => word.id)]));
  }
  const priority = new Map([...new Set([state.book, ...catalog.map(book => book.id)])].map((book, index) => [book, index]));
  const words = new Map();
  for (const [key, record] of Object.entries(state.records)) {
    if (typeof record?.term !== 'string' || !priority.has(record.book) ||
        excluded.get(record.book)?.has(record.id) || excluded.get(record.book)?.has(record.sourceId)) continue;
    const term = familiarityKey(record);
    const sharedKey = Object.hasOwn(state.lights, term) ? state.lights[term] : undefined;
    const shared = state.records[sharedKey];
    const fromOrigin = shared?.origin ? record.book === shared.origin : sharedKey === key;
    const eligible = record.encountered || (shared ? fromOrigin && !shared.previewOnly : record.legacyCard);
    if (!eligible || shared?.light === 'blue') continue;
    const light = shared?.light || legacyFamiliarity(state.book, record.id)?.light || 'red';
    const previous = words.get(term);
    if (!previous || priority.get(record.book) < priority.get(previous.book)) {
      words.set(term, { ...record, light });
    }
  }
  return [...words.entries()]
    .sort(([a, first], [b, second]) =>
      Number(first.light === 'yellow') - Number(second.light === 'yellow') || (a < b ? -1 : a > b ? 1 : 0))
    .map(([, word]) => word);
}

export function reviewedToday() {
  const terms = state.reviewed[dateKey()];
  return new Set(Array.isArray(terms) ? terms : []);
}

export function bookmarkedTerms() {
  return new Set([...Object.values(state.saved), ...Object.values(state.custom)]
    .filter(word => typeof word?.term === 'string').map(familiarityKey));
}

export function removeBookmark(word) {
  const term = familiarityKey(word);
  const removed = [];
  const order = new Set(state.androidCustom?.order);
  for (const collection of [state.saved, state.custom]) {
    for (const [key, entry] of Object.entries(collection)) {
      if (!entry?.id || typeof entry.term !== 'string') continue;
      const id = entry.sourceId || entry.id;
      order.add(id);
      if (familiarityKey(entry) !== term) continue;
      removed.push({
        ...entry, id, book: 'custom', sourceBook: entry.sourceBook || entry.book
      });
      delete collection[key];
    }
  }
  if (!removed.length) return false;
  const retired = new Map((state.androidCustom?.retired || []).map(entry => [entry.id, entry]));
  for (const entry of removed) retired.set(entry.id, entry);
  state.androidCustom = { order: [...order], retired: [...retired.values()] };
  return true;
}

export function toggleSaved(word, book) {
  const saved = !removeBookmark(word);
  if (saved) {
    const retired = state.androidCustom?.retired;
    const term = familiarityKey(word);
    const index = retired?.findIndex(entry => familiarityKey(entry) === term) ?? -1;
    const [original] = index >= 0 ? retired.splice(index, 1) : [];
    state.saved[wordKey(book, word.id)] = original
      ? { ...original, book, id: word.id, sourceId: original.id }
      : wordSnapshot(word, book);
  }
  save();
  return saved;
}
