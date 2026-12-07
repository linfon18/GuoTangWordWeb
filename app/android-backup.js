import { baseGroups, baseWords, books, customGroups, editedGroups, groupPath, json, personalWordID, wordIllustrations } from './data.js';
import { currentStationLayout, dateKey, draftChapter, familiarityKey, normalizeReadingRate, undatedStamp, wordKey, wordNotes, wordSnapshot } from './store.js';
import { thanksDesign } from './thanks.js';
import { upgradeStationLayout } from './station-layout.js';

export const androidArchiveFormat = 'studio.guotang.words.travel-save';

const entries = object => isObject(object) ? Object.entries(object) : [];
const list = value => Array.isArray(value) ? value : [];
const isObject = value => value && typeof value === 'object' && !Array.isArray(value);
const lights = new Set(['red', 'yellow', 'blue']);

function day(value) {
  if (typeof value === 'number' && Number.isFinite(new Date(value).valueOf())) return dateKey(new Date(value));
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return '';
  const date = new Date(`${value}T12:00:00`);
  return Number.isFinite(date.valueOf()) && dateKey(date) === value ? value : '';
}

function timestamp(value) {
  if (typeof value === 'number' && Number.isFinite(new Date(value).valueOf())) return value;
  const date = day(value);
  return date ? new Date(`${date}T00:00:00`).valueOf() : 0;
}

export async function androidArchiveChecksum(payload) {
  const bytes = new TextEncoder().encode(payload);
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  return Array.from(digest, byte => byte.toString(16).padStart(2, '0')).join('');
}

async function unpack(archive) {
  if (archive.format !== androidArchiveFormat) {
    throw new Error('请选择果糖单词导出的 JSON 旅行存档。词表 CSV 不能恢复进度。');
  }
  if (archive.version !== 1 || typeof archive.payload !== 'string' ||
      typeof archive.sha256 !== 'string') {
    throw new Error('存档版本不兼容，请更新果糖单词。');
  }
  if (!globalThis.crypto?.subtle) throw new Error('请通过 HTTPS 或本机预览验证安卓旅行存档');
  const actual = await androidArchiveChecksum(archive.payload);
  if (actual !== archive.sha256) throw new Error('文件校验失败');
  let payload;
  try {
    payload = JSON.parse(archive.payload);
  } catch (error) {
    throw new Error('请选择果糖单词导出的 JSON 旅行存档。', { cause: error });
  }
  const library = payload?.library;
  if (!isObject(library)) throw new Error('请选择果糖单词导出的 JSON 旅行存档。');
  if (library.format !== 6) throw new Error('词库版本不兼容，请更新果糖单词。');
  if (!['progress', 'journals', 'changes'].every(key => isObject(library[key])) ||
      !isObject(payload.preferences) || !isObject(payload.pictures) ||
      !Number.isSafeInteger(payload.created) || typeof payload.edition !== 'string') {
    throw new Error('请选择果糖单词导出的 JSON 旅行存档。');
  }
  return payload;
}

function nativeLayout(payload, archive) {
  if (payload.stationLayout === currentStationLayout) return currentStationLayout;
  if (payload.stationLayout === 'android-small-stations') return 'android-small-stations';
  if (Object.hasOwn(payload, 'stationLayout')) {
    if (payload.stationLayout === null) return currentStationLayout;
    throw new Error('站点版本不兼容，请更新果糖单词。');
  }
  // Match the older Android envelope detection used by TravelArchive.decode().
  const outerKeys = Object.keys(archive);
  const libraryKeys = Object.keys(payload.library);
  if (outerKeys.indexOf('version') < outerKeys.indexOf('payload') &&
      (Object.keys(payload)[0] === 'edition' ||
      (libraryKeys.includes('souvenirLetters') && libraryKeys.indexOf('reviewLimit') > libraryKeys.indexOf('souvenirLetters')))) {
    return 'android-small-stations';
  }
  return currentStationLayout;
}

function preferences(library, settings, pictures) {
  if (!['system', 'light', 'dark'].includes(settings.appearance) ||
      ![0.85, 1, 1.15].includes(settings.rate)) {
    throw new Error('外观或语速设置无效');
  }
  for (const key of ['autoread', 'sentences', 'effects', 'haptics', 'reduce']) {
    if (typeof settings[key] !== 'boolean') throw new Error('安卓存档偏好设置无效');
  }
  if (settings.phonetics != null && typeof settings.phonetics !== 'boolean') {
    throw new Error('音标设置无效');
  }
  const result = {
    theme: settings.appearance,
    rate: normalizeReadingRate(settings.rate),
    autoplay: settings.autoread !== false,
    sentences: settings.sentences !== false,
    effects: settings.effects !== false,
    haptics: settings.haptics !== false,
    reduceMotion: settings.reduce === true,
    auditBlue: library.auditBlue === true
  };
  if (typeof settings.phonetics === 'boolean') result.phonetics = settings.phonetics;
  if (Number.isInteger(library.reviewLimit) && library.reviewLimit > 0 && library.reviewLimit <= 100) result.goal = library.reviewLimit;
  if (typeof library.playerName === 'string' && library.playerName.trim()) result.name = library.playerName.trim();
  const avatar = library.avatar === 'player' ? 'portrait-G' : library.avatar;
  if (/^portrait-[GPS]$/.test(avatar) || Object.hasOwn(pictures, avatar)) result.avatar = avatar;
  return result;
}

function personalWord(word, book, pictures) {
  const fields = ['id', 'term', 'pos', 'meaning', 'cue', 'symbol', 'actor', 'example', 'translation',
    'review', 'reviewTranslation'];
  if (!isObject(word) || fields.some(key => typeof word[key] !== 'string') || !word.id || !word.term.trim()) {
    throw new Error('安卓存档含有无效的个人词条');
  }
  const value = { id: word.id, term: word.term.trim(), book, ...wordNotes(word) };
  for (const key of ['pos', 'meaning', 'example', 'translation', 'review', 'reviewTranslation', 'context', 'cue', 'symbol', 'exercise']) {
    if (typeof word[key] === 'string') value[key] = word[key];
  }
  for (const key of ['spellings', 'distractors']) {
    if (Array.isArray(word[key])) value[key] = word[key].filter(item => typeof item === 'string');
  }
  if (typeof word.art === 'string' && (Object.hasOwn(pictures, word.art) ||
      (/^[a-z0-9_/-]+$/i.test(word.art) && !word.art.startsWith('drawing-')))) value.art = word.art;
  if (['G', 'P', 'S'].includes(word.actor)) value.actor = word.actor;
  if (word.caseSensitiveSpelling === true) value.caseSensitiveSpelling = true;
  return value;
}

function addDrawing(reference, drawings) {
  if (typeof reference !== 'string' || !reference.startsWith('drawing-')) return;
  if (!/^drawing-[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(reference)) {
    throw new Error('配图名称无效');
  }
  drawings.add(reference);
}

function readPictureDirectory(source, drawings) {
  if (drawings.size !== Object.keys(source).length) throw new Error('个人配图目录不完整');
  const pictures = Object.create(null);
  for (const reference of drawings) {
    const value = source[reference];
    let binary;
    try {
      binary = atob(value);
    } catch (error) {
      throw new Error('个人配图无法读取', { cause: error });
    }
    const size = jpegSize(Uint8Array.from(binary, character => character.charCodeAt(0)));
    if (!size || size.width > 4096 || size.height > 4096) throw new Error('个人配图无法读取');
    pictures[reference] = 'data:image/jpeg;base64,' + btoa(binary);
  }
  return pictures;
}

function jpegSize(bytes) {
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
  const frames = new Set([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf]);
  for (let offset = 2; offset < bytes.length;) {
    if (bytes[offset++] !== 0xff) return null;
    while (bytes[offset] === 0xff) offset++;
    const marker = bytes[offset++];
    if (marker === 0xd9 || marker === 0xda || marker === 0x00) return null;
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue;
    if (offset + 2 > bytes.length) return null;
    const length = bytes[offset] * 256 + bytes[offset + 1];
    if (length < 2 || offset + length > bytes.length) return null;
    if (frames.has(marker)) {
      if (length < 7) return null;
      const height = bytes[offset + 3] * 256 + bytes[offset + 4];
      const width = bytes[offset + 5] * 256 + bytes[offset + 6];
      return width && height ? { width, height } : null;
    }
    offset += length;
  }
  return null;
}

function draftSources(journal) {
  return [journal, journal?.pausedReview, ...entries(journal?.parked).map(([, draft]) => draft)].filter(isObject);
}

const draftFields = ['round', 'savedRoundBeforeReview', 'interruptedRound',
  'receipt', 'savedReceiptBeforeReview', 'interruptedReceipt'];

function mergeLegacyDrafts(target, source) {
  for (const field of draftFields) {
    const incoming = source[field];
    if (!isObject(incoming)) continue;
    const current = target[field];
    if (!isObject(current)) {
      target[field] = incoming;
      continue;
    }
    if (JSON.stringify(current) === JSON.stringify(incoming)) continue;
    for (const key of ['wordIDs', 'missed', 'recovered', 'auditIDs']) {
      if (Array.isArray(incoming[key])) current[key] = [...new Set([...list(current[key]), ...incoming[key]])];
    }
    if (isObject(incoming.reviewEditions)) {
      current.reviewEditions = { ...current.reviewEditions, ...incoming.reviewEditions };
    }
    if (Array.isArray(current.queue) && Array.isArray(incoming.queue)) {
      current.queue = current.queue.concat(incoming.queue);
      current.total = (current.total ?? current.count ?? 0) + (incoming.total ?? incoming.count ?? 0);
      current.resolved = (current.resolved ?? current.done ?? 0) + (incoming.resolved ?? incoming.done ?? 0);
    } else if (!field.toLowerCase().includes('round')) {
      current.count = Math.max(current.count, list(current.wordIDs).length);
    }
  }
}

function migrateLegacyDrafts(journal, stations, historic) {
  const destinations = new Map();
  for (const station of stations.values()) {
    for (const id of station.words) {
      if (!destinations.has(id)) destinations.set(id, station.id);
    }
  }
  const remap = drafts => {
    for (const field of draftFields) {
      const draft = drafts?.[field];
      if (!isObject(draft)) continue;
      const firstID = list(draft.wordIDs)[0] || list(draft.queue)[0]?.id;
      draft.chapter = destinations.get(firstID) ?? historic?.legacy[draft.chapter] ?? draft.chapter;
    }
  };
  remap(journal);
  remap(journal.pausedReview);
  if (!isObject(journal.parked)) return;
  const parked = Object.create(null);
  for (const [key, draft] of entries(journal.parked)) {
    if (!isObject(draft)) continue;
    remap(draft);
    const chapter = draftFields.map(field => draft[field]?.chapter).find(value => value > 0) ?? Number(key);
    if (!parked[chapter]) parked[chapter] = draft;
    else mergeLegacyDrafts(parked[chapter], draft);
  }
  const chapter = (journal.round || journal.receipt)?.chapter;
  if (parked[chapter]) {
    const active = { round: journal.round, receipt: journal.receipt,
      interruptedRound: journal.savedRoundBeforeReview, interruptedReceipt: journal.savedReceiptBeforeReview };
    mergeLegacyDrafts(active, parked[chapter]);
    Object.assign(journal, { round: active.round, receipt: active.receipt,
      savedRoundBeforeReview: active.interruptedRound, savedReceiptBeforeReview: active.interruptedReceipt });
    delete parked[chapter];
  }
  journal.parked = parked;
}

const questionKinds = new Set(['learn', 'meaning', 'listen', 'context', 'spell', 'dictation']);
const displayID = (book, word) => word && (book === 'custom' ? personalWordID(word) : word.id);
const volumeWord = (edition, id) => edition?.ids.get(id) || edition?.retired?.get(id);
const ticketWordID = (book, edition, id) => edition.retired?.has(id) ? id : displayID(book, edition.ids.get(id));

function draftWord(draft, book, byBook, id) {
  const source = Object.hasOwn(draft.reviewEditions || {}, id) ? draft.reviewEditions[id] : book;
  const word = volumeWord(byBook.get(source), id);
  if (word) return { book: source, id: displayID(source, word), word };
}

function draftWords(draft, book, byBook, recovered) {
  const words = [];
  for (const id of new Set(list(draft.wordIDs))) {
    const entry = draftWord(draft, book, byBook, id);
    if (entry) words.push({ ...entry, recovered: recovered.has(id) });
  }
  return words;
}

function draftAttempts(draft, book, byBook, missed) {
  const attempts = {};
  for (const id of missed) {
    const entry = draftWord(draft, book, byBook, id);
    if (entry) attempts[wordKey(entry.book, entry.id)] = 1;
  }
  return attempts;
}

function importRound(round, book, byBook, byStation) {
  const steps = list(round.queue);
  const total = round.total ?? round.count;
  const resolved = round.resolved ?? round.done;
  const chapter = round.chapter;
  const review = round.reviewing ?? round.review;
  const station = review ? null : chapter;
  const group = byStation.get(book)?.get(chapter);
  if (!steps.length || !Number.isSafeInteger(total) || !Number.isSafeInteger(resolved) ||
      resolved < 0 || resolved >= total || typeof review !== 'boolean' || (!review && !group)) return null;

  const wordBook = id => Object.hasOwn(round.reviewEditions || {}, id) ? round.reviewEditions[id] : book;
  const displayWord = word => word.book === 'custom' ? { ...word, id: personalWordID(word), sourceId: word.id } : word;
  const auditKeys = new Set();
  for (const id of list(round.auditIDs)) {
    const word = volumeWord(byBook.get(wordBook(id)), id);
    if (word) auditKeys.add(wordKey(word.book, displayID(word.book, word)));
  }
  const queue = [];
  const missed = new Set(list(round.missed));
  const attempts = draftAttempts(round, book, byBook, missed);
  let selection;
  let selectionID;
  for (const step of steps) {
    if (!questionKinds.has(step?.kind)) return null;
    const volume = byBook.get(wordBook(step.id));
    const source = volumeWord(volume, step.id);
    if (!source) return null;
    const word = displayWord(source);
    const question = { ...word, questionKind: step.kind, meaning: word.meaning || '' };
    if (['meaning', 'listen', 'context'].includes(step.kind)) {
      const options = list(step.options);
      if (options.some(id => typeof id !== 'string' || !volumeWord(volume, id))) {
        throw new Error('找不到题目选项');
      }
      const field = step.kind === 'context' ? 'term' : 'meaning';
      const choices = options.map(id => volumeWord(volume, id)).filter(option => option?.[field]?.trim()).map(displayWord);
      question.questionOptions = choices.map(option => option[field]);
      question.questionOptionRefs = choices.map(option => ({ id: option.id, key: familiarityKey(option) }));
      if (!queue.length) {
        const selected = volumeWord(volume, round.selectedID ?? round.selected);
        const option = selected && choices.find(option => option.id === displayWord(selected).id);
        selection = option?.[field];
        selectionID = option?.id;
      }
    }
    queue.push(question);
  }
  if (queue.at(-1)?.questionKind === 'learn') return null;
  const onCard = queue[0].questionKind === 'learn';
  const pending = new Set(steps.map(step => step.id));
  if (pending.size !== total - resolved) return null;
  const wrongBefore = [...missed].filter(id => !pending.has(id)).length;
  const correct = round.answer?.correct ?? round.correct;
  const value = round.answer?.typed ?? round.given;
  const answer = !onCard && typeof correct === 'boolean' && typeof value === 'string' ? { correct, value } : null;
  if (answer && !['spell', 'dictation'].includes(queue[0].questionKind)) {
    answer.selection = selection ?? null;
    if (selectionID != null) answer.selectionID = selectionID;
  }
  const consecutive = Number.isSafeInteger(round.consecutive) && round.consecutive > 0 ? round.consecutive : 0;
  if (answer && !answer.correct) attempts[wordKey(queue[0].book, queue[0].id)] = 1;
  const original = draftWords(round, book, byBook, missed);
  const receiptWords = original.length >= total ? original.map(({ book, id, recovered }) => ({ book, id, recovered })) : undefined;
  return {
    book, station, type: review ? 'review' : onCard ? 'learn' : 'quiz', dailyReview: review,
    applyDailyReviewLimit: review ? round.dailyReview === true : undefined,
    reviewChapter: review ? group?.id : undefined,
    modern: round.modern === true,
    stationPractice: round.stationPractice === true,
    title: group?.title, ticket: review ? '' : group.ticket, art: review ? undefined : group.art,
    phase: onCard ? 'card' : 'quiz', position: 0, queue, wordCount: total, results: {}, attempts,
    priorResolved: resolved, priorCorrect: Math.max(0, resolved - wrongBefore), receiptWords,
    auditKeys: auditKeys.size ? [...auditKeys] : undefined,
    answer, selection: answer ? undefined : selection, selectionID: answer ? undefined : selectionID,
    spelling: ['spell', 'dictation'].includes(queue[0].questionKind) && typeof round.spelling === 'string'
      ? round.spelling : undefined,
    earnedFestival: round.earnedFestival === true,
    festivalPlayed: round.festivalPlayed === true,
    streakBeforeAnswer: answer ? consecutive : undefined,
    streak: answer?.correct === false ? 0 : consecutive + Number(answer?.correct === true)
  };
}

function validateDraft(draft, book, byBook, byStation) {
  if (!isObject(draft)) return;
  for (const field of draftFields) {
    const value = draft[field];
    if (!isObject(value)) continue;
    const chapter = value.chapter;
    if (!Number.isSafeInteger(chapter) || !byStation.get(book)?.has(chapter)) {
      throw new Error('站点不存在');
    }
    const round = field.toLowerCase().includes('round');
    if (round && (!Array.isArray(value.queue) || !Array.isArray(value.missed))) {
      throw new Error('学习队列无效');
    }
    if (!round && !Number.isSafeInteger(value.count)) {
      throw new Error('练习记录无效');
    }
    if (typeof (value.reviewing ?? value.review) !== 'boolean') {
      throw new Error('练习记录无效');
    }
    if (!round) continue;
    const total = value.total ?? value.count;
    const resolved = value.resolved ?? value.done;
    if (!value.queue.length || value.queue.length > 100000 || !Number.isSafeInteger(total) ||
        total < 1 || !Number.isSafeInteger(resolved) || resolved < 0 || resolved > total) {
      throw new Error('学习队列无效');
    }
    for (const step of value.queue) {
      if (!questionKinds.has(step?.kind)) throw new Error('未知的题型');
      if (typeof step.id !== 'string') throw new Error('找不到进行中的单词');
      const sourceBook = value.reviewEditions?.[step.id] ?? book;
      const volume = byBook.get(sourceBook);
      if (!volumeWord(volume, step.id)) throw new Error('找不到进行中的单词');
      for (const id of list(step.options)) {
        if (typeof id !== 'string' || !volumeWord(volume, id)) throw new Error('找不到题目选项');
      }
    }
  }
}

function archivedTicket(book, archive, byBook, byStation) {
  const id = Number(archive.chapter ?? 0);
  if (!Number.isSafeInteger(id) || id < 0) return null;
  const edition = byBook.get(book);
  const wordIDs = list(archive.wordIDs).filter(id => typeof id === 'string');
  const recovered = list(archive.recovered).filter(id => typeof id === 'string');
  const known = wordIDs.filter(id => volumeWord(edition, id));
  const destination = [...byStation.get(book).values()].find(row => row.words.includes(known[0]))?.id;
  const pictureWordID = typeof archive.pictureWordID === 'string' ? archive.pictureWordID : undefined;
  const picture = volumeWord(edition, pictureWordID);
  const first = volumeWord(edition, wordIDs[0]);
  const issued = timestamp(archive.issuedMillis) || timestamp(archive.issued);
  const filed = timestamp(archive.filed) || issued;
  return {
    book, id, destination, name: typeof archive.legacyTitle === 'string' ? archive.legacyTitle : '旅行票根',
    wordIDs: known.map(id => ticketWordID(book, edition, id)),
    recovered: recovered.map(id => ticketWordID(book, edition, id)).filter(Boolean),
    pictureWord: ticketWordID(book, edition, pictureWordID), art: picture?.art || first?.art || `jacket-${book}`,
    date: filed ? new Date(filed).toISOString() : undefined,
    androidArchive: { issued: issued || undefined, wordIDs, recovered, pictureWordID,
      firstWord: ticketWordID(book, edition, wordIDs[0]) || null }
  };
}

function importReceipt(receipt, book, byBook, byStation, study) {
  const issuedAt = timestamp(receipt.issuedMillis) || timestamp(receipt.issued);
  const finishedOn = day(receipt.issued) || day(receipt.issuedMillis);
  const review = receipt.reviewing ?? receipt.review;
  const { chapter, count } = receipt;
  const group = byStation.get(book)?.get(chapter);
  const legacy = !review && Object.hasOwn(receipt, 'legacyTitle');
  const legacyTicket = legacy ? archivedTicket(book, receipt, byBook, byStation) : undefined;
  if (!finishedOn || typeof review !== 'boolean' || !Number.isSafeInteger(count) || count < 1 ||
      (legacy ? !legacyTicket : !review && !group)) return null;

  const recovered = new Set(list(receipt.recovered));
  const wordIDs = new Set(list(receipt.wordIDs));
  const receiptWords = draftWords(receipt, book, byBook, recovered).map(({ word, ...entry }) => {
    if (!legacy) study(finishedOn, familiarityKey(word), word);
    return entry;
  });
  let receiptPicture;
  const pictureID = receipt.pictureWordID;
  if (typeof pictureID === 'string' && pictureID) {
    const customWord = byBook.get('custom')?.ids.get(pictureID);
    receiptPicture = { id: pictureID, customID: displayID('custom', customWord) };
  }
  const missed = [...wordIDs].filter(id => recovered.has(id)).length;
  return {
    book, station: review ? null : legacy ? legacyTicket.id : chapter, type: review ? 'review' : 'quiz', dailyReview: review,
    reviewChapter: review ? group?.id : undefined,
    ticket: group?.ticket, art: group?.art, phase: 'quiz', position: 0, queue: [], results: {},
    attempts: draftAttempts(receipt, book, byBook, recovered),
    wordCount: count, priorResolved: count, priorCorrect: Math.max(0, count - missed),
    finishedOn, issuedAt, receiptWords, receiptPicture,
    legacyTicket,
    earnedStamp: receipt.earnedStamp === true, impressed: !review && receipt.impressed === true,
    stampActor: !review && ['G', 'P', 'S'].includes(receipt.stampActor) ? receipt.stampActor : undefined,
    earnedFestival: receipt.earnedFestival ?? count >= 25,
    festivalPlayed: receipt.festivalPlayed === true,
    celebrated: receipt.celebrated === true
  };
}

export async function decodeAndroidBackup(archive) {
  const payload = await unpack(archive);
  const { library } = payload;
  const layout = nativeLayout(payload, archive);
  const catalog = new Set((await books()).map(book => book.id));
  const edition = payload.edition;
  if (!catalog.has(edition)) throw new Error('找不到存档对应的词书');
  const saved = Object.create(null);
  const custom = Object.create(null);
  const bookChanges = Object.create(null);
  const pictures = Object.create(null);
  const records = Object.create(null);
  const shared = Object.create(null);
  const stations = Object.create(null);
  const albumPictures = Object.create(null);
  const stampActors = Object.create(null);
  const tickets = Object.create(null);
  const days = Object.create(null);
  const byBook = new Map();
  const byTerm = new Map();
  const byStation = new Map();
  const ticketStations = new Map();
  const journals = entries(library.journals);
  const archivePins = new Map();
  for (const [book, journal] of journals) {
    const oldTickets = list(journal?.oldTickets);
    const normalized = [];
    const signatures = new Map();
    let changed = false;
    oldTickets.forEach((ticket, index) => {
      const wordIDs = list(ticket?.wordIDs);
      const canMerge = isObject(ticket) && wordIDs.length > 0 && typeof ticket.legacyTitle === 'string' &&
        wordIDs.every(id => typeof id === 'string');
      const signature = canMerge ? JSON.stringify([ticket.legacyTitle, [...wordIDs].sort()]) : null;
      let target = signature == null ? undefined : signatures.get(signature);
      if (target !== undefined) {
        changed = true;
        const merged = normalized[target];
        for (const [key, value] of Object.entries(ticket)) {
          if (!Object.hasOwn(merged, key)) merged[key] = value;
        }
      } else {
        target = normalized.length;
        normalized.push(isObject(ticket) ? { ...ticket } : ticket);
        if (signature != null) signatures.set(signature, target);
      }
      archivePins.set(`${book}/archive-${index}`, `${book}/archive-${target}`);
    });
    if (changed) journal.oldTickets = normalized;
  }
  const pins = [...new Set(list(library.homeTicketIDs).map(id => archivePins.get(id) || id))];
  for (const letter of list(library.souvenirLetters)) {
    if (!isObject(letter)) continue;
    const id = String(letter.serial ?? letter.id ?? '');
    if (!id) continue;
    const key = `thanks/${id}`;
    if (Object.hasOwn(tickets, key)) continue;
    const face = thanksDesign(letter);
    tickets[key] = {
      book: 'thanks', id, name: face.name, art: face.source, date: timestamp(letter.date) || undefined,
      pinned: pins.indexOf(key) + 1 || undefined, souvenir: letter
    };
  }
  const progress = entries(library.progress);
  const origins = new Set([edition, ...journals.map(([book]) => book)]);

  const drawings = new Set();
  addDrawing(library.avatar || '', drawings);
  for (const [, edit] of entries(library.changes)) {
    if (!isObject(edit) || !Array.isArray(edit.extras) || !Array.isArray(edit.removed)) {
      throw new Error('安卓存档中的词书修改无效');
    }
    for (const word of list(edit?.extras)) addDrawing(word?.art || '', drawings);
  }
  Object.assign(pictures, readPictureDirectory(payload.pictures, drawings));
  for (const [book, changes] of entries(library.changes)) {
    if (!catalog.has(book)) throw new Error('安卓存档含有未知词书');
    if (book === 'custom') continue;
    const extras = list(changes?.extras).map(word => personalWord(word, book, pictures));
    if (extras.some(word => !/^user-[\w-]+$/.test(word.id)) || new Set(extras.map(word => word.id)).size !== extras.length) {
      throw new Error('安卓存档含有无效或重复的自定义单词');
    }
    const removed = [...new Set(list(changes?.removed).filter(id => typeof id === 'string'))];
    if (extras.length || removed.length) bookChanges[book] = { extras, removed };
  }
  for (const [, record] of progress) {
    if (!catalog.has(record?.origin) || !Number.isInteger(record.level) ||
        record.level < 0 || record.level > 100 || !lights.has(record.light)) {
      throw new Error('熟悉度记录无效');
    }
    origins.add(record.origin);
  }
  for (const [, visits] of entries(library.visits)) {
    for (const visit of list(visits)) if (catalog.has(visit?.bookID)) origins.add(visit.bookID);
  }
  for (const [, journal] of journals) {
    for (const source of draftSources(journal)) {
      for (const field of draftFields) {
        for (const [, book] of entries(source[field]?.reviewEditions)) {
          if (catalog.has(book)) origins.add(book);
        }
      }
    }
  }
  const personal = library.changes.custom;
  const removed = new Set(list(personal?.removed));
  const customSource = list(personal?.extras).map(word => personalWord(word, 'custom', pictures));
  const retired = customSource.filter(word => removed.has(word.id));
  const illustration = await wordIllustrations(pictures);
  function indexBook(book, words) {
    const ids = new Map();
    const terms = new Map();
    const picturedTerms = new Map();
    for (const word of words) {
      const term = familiarityKey(word);
      const value = { ...word, book };
      ids.set(word.id, value);
      if (!terms.has(term)) terms.set(term, value);
      if (illustration(word) && !picturedTerms.has(term)) picturedTerms.set(term, value);
      if (!byTerm.has(term)) byTerm.set(term, value);
    }
    byBook.set(book, { ids, terms, picturedTerms });
  }

  for (const book of origins) {
    if (!catalog.has(book)) throw new Error('安卓存档含有未知词书');
    if (book === 'custom') continue;
    try {
      const [words, locations] = await Promise.all([baseWords(book), baseGroups(book)]);
      const changes = bookChanges[book];
      indexBook(book, words.concat(changes?.extras || []));
      byStation.set(book, new Map(editedGroups(locations, changes).map(row => [row.id, row])));
      ticketStations.set(book, new Map(editedGroups(locations, changes, { includeRemoved: true })
        .map(row => [row.id, row])));
    } catch {
      throw new Error(`无法读取 ${book} 词书。请先下载词书，再恢复安卓存档`);
    }
  }
  indexBook('custom', customSource.filter(word => !removed.has(word.id)));
  const customVolume = byBook.get('custom');
  customVolume.retired = new Map(retired.map(word => [word.id, word]));
  const retiredTerms = new Map(retired.map(word => [familiarityKey(word), word]));
  const retiredPictures = new Map(retired.filter(illustration).map(word => [familiarityKey(word), word]));
  for (const word of customSource) {
    if (removed.has(word.id)) continue;
    const term = familiarityKey(word);
    const original = [...byBook.values()].map(({ ids }) => ids.get(word.id))
      .find(value => value && value.book !== 'custom' && familiarityKey(value) === term);
    if (original) saved[wordKey(original.book, original.id)] = wordSnapshot(original, original.book);
    custom[term] = { ...wordSnapshot(word, 'custom'), sourceBook: original?.book };
  }
  const personalStations = customGroups(customSource);
  const visibleStations = editedGroups(personalStations, { extras: [], removed: [...removed] });
  byStation.set('custom', new Map(visibleStations.map(row => [row.id, row])));
  ticketStations.set('custom', new Map(personalStations.map(row => [row.id, row])));

  const findTermInBook = (term, book, pictured = false) => byBook.get(book)?.[pictured ? 'picturedTerms' : 'terms'].get(term) ||
    (book === 'custom' ? (pictured ? retiredPictures : retiredTerms).get(term) : undefined);
  const findTerm = (term, book) => findTermInBook(term, book) || byTerm.get(term);
  const ensureRecord = word => {
    const key = wordKey(word.book, word.id);
    records[key] ||= wordSnapshot(word, word.book);
    return key;
  };
  const reviewed = Object.create(null);
  const addReviewed = (date, terms) => {
    if (!day(date)) return;
    reviewed[date] ||= new Set();
    for (const term of terms) {
      if (typeof term === 'string' && term) reviewed[date].add(term);
    }
  };
  for (const [date, terms] of entries(library.reviewed)) addReviewed(date, list(terms));
  for (const [, journal] of journals) {
    for (const [date, edits] of entries(journal?.reviewEdits)) {
      addReviewed(date, entries(edits).map(([term]) => term));
    }
  }
  for (const [term, record] of progress) {
    const word = findTerm(term, record.origin) || { book: record.origin, id: `imported-${term}`, term };
    if (!term) throw new Error('安卓存档含有空的熟悉度词条');
    const key = ensureRecord(word);
    const due = day(record.due);
    Object.assign(records[key], {
      origin: record.origin,
      light: record.light,
      due: due || null,
      androidDue: due && typeof record.due === 'number' ? record.due : undefined,
      androidLevel: Number.isInteger(record.level) && record.level >= 0 && record.level <= 100 ? record.level : undefined,
      updated: timestamp(record.updatedAt),
      previewOnly: record.previewOnly === true,
      manuallyMastered: typeof record.manuallyMastered === 'boolean' ? record.manuallyMastered : undefined,
      lastPassDay: day(record.lastPassDay) || undefined
    });
    shared[term] = key;
  }

  const historic = layout !== currentStationLayout ? await json('data/station-layout.json') : {};
  for (const [book, journal] of journals) {
    if (layout !== currentStationLayout && isObject(journal)) migrateLegacyDrafts(journal, ticketStations.get(book), historic[book]);
    validateDraft(journal, book, byBook, byStation);
    validateDraft(journal?.pausedReview, book, byBook, byStation);
    for (const [, draft] of entries(journal?.parked)) {
      validateDraft(draft, book, byBook, byStation);
    }
  }
  const visitWord = (term, book, chapter, pictured = false) => {
    const original = Number(chapter);
    const station = historic[book]?.legacy[original] ?? original;
    const row = ticketStations.get(book)?.get(station);
    const volume = byBook.get(book);
    for (const id of row?.words || []) {
      const word = volumeWord(volume, id);
      if (word && familiarityKey(word) === term && (!pictured || illustration(word))) return word;
    }
    return findTermInBook(term, book, pictured);
  };
  const importedHistory = new Map();
  const study = (value, term, word, picture = illustration(word) ? word : undefined) => {
    const date = day(value);
    if (!date || typeof term !== 'string' || !term) return;
    if (!importedHistory.has(date)) importedHistory.set(date, new Map());
    const seen = importedHistory.get(date);
    if (!seen.has(term)) seen.set(term, {});
    const entry = seen.get(term);
    entry.word ||= word;
    entry.picture ||= picture;
  };
  for (const [date, terms] of entries(library.days)) {
    for (const term of list(terms)) study(date, term);
  }
  const journalsByBook = new Map(journals);
  for (const book of catalog) {
    for (const [date, terms] of entries(journalsByBook.get(book)?.dayEdits)) {
      for (const [term] of entries(terms)) study(date, term);
    }
  }
  // Some earlier archives only supplied the visit ledger.
  const hasSharedDays = isObject(library.days);
  for (const [date, visits] of entries(library.visits)) {
    const seen = importedHistory.get(day(date));
    for (const visit of list(visits)) {
      for (const term of list(visit?.terms)) {
        if (hasSharedDays && !seen?.has(term)) continue;
        const word = visitWord(term, visit.bookID, visit.chapter);
        const picture = illustration(word) ? word : visitWord(term, visit.bookID, visit.chapter, true);
        study(date, term, word, picture);
      }
    }
  }
  for (const book of catalog) {
    for (const [date, terms] of entries(journalsByBook.get(book)?.dayEdits)) {
      for (const [term] of entries(terms)) {
        study(date, term, findTermInBook(term, book), findTermInBook(term, book, true));
      }
    }
  }

  for (const [book, journal] of journals) {
    if (!isObject(journal)) throw new Error('安卓存档含有无效的词书记录');
    if (!isObject(journal.cards) || !Array.isArray(journal.stickers)) {
      throw new Error('安卓存档中的词书记录不完整');
    }
    const volume = byBook.get(book);
    const { ids } = volume;
    for (const id of list(journal.encountered)) {
      const word = volumeWord(volume, id);
      if (word) records[ensureRecord({ ...word, id: ticketWordID(book, volume, id) })].encountered = true;
    }
    const difficult = new Set(list(journal.difficult));
    for (const [id, card] of entries(journal.cards)) {
      const word = volumeWord(volume, id);
      if (!word || !Number.isInteger(card?.level) || typeof card.due !== 'number' || !day(card.due)) continue;
      const key = ensureRecord({ ...word, id: ticketWordID(book, volume, id) });
      records[key].legacyCard = { level: card.level, due: card.due, difficult: difficult.has(id) };
    }
    for (const id of difficult) {
      const word = volumeWord(volume, id);
      if (!word) continue;
      const key = ensureRecord({ ...word, id: ticketWordID(book, volume, id) });
      records[key].legacyCard ??= null;
    }
    for (const id of list(journal.saved)) {
      const word = ids.get(id);
      if (word && !retiredTerms.has(familiarityKey(word)) && (book !== 'custom' || !removed.has(id))) {
        saved[wordKey(book, id)] = wordSnapshot(word, book);
      }
    }
    for (const id of list(journal.today)) {
      const word = ids.get(id);
      if (word) study(journal.studyDay, familiarityKey(word), word);
    }
    for (const [id, actor] of entries(journal.stampActors)) {
      if (/^[1-9]\d*$/.test(id) && ['G', 'P', 'S'].includes(actor)) stampActors[wordKey(book, id)] = actor;
    }
    for (const [id, wordID] of entries(journal.albumPictures)) {
      const picture = ticketWordID(book, volume, wordID);
      if (/^[1-9]\d*$/.test(id) && picture) albumPictures[wordKey(book, id)] = picture;
    }
    const stickers = new Set(list(journal.stickers).map(String));
    const stamped = new Set([...stickers, ...entries(journal.ticketDates).map(([id]) => id)]);
    for (const id of stamped) {
      const number = Number(id);
      if (!Number.isSafeInteger(number) || number < 1) continue;
      const stampDate = timestamp(journal.ticketDates?.[id]);
      const filed = timestamp(journal.filingDates?.[id]);
      const visibleDate = filed || stampDate;
      const key = wordKey(book, number);
      stations[key] = stampDate || undatedStamp;
      if (!stickers.has(id)) continue;
      const mapped = historic[book]?.legacy[number] || number;
      const row = (ticketStations.get(book) || byStation.get(book)).get(mapped);
      const pictureID = volumeWord(volume, journal.ticketPictures?.[id]) ? journal.ticketPictures[id] : row?.words[0];
      const word = volumeWord(volume, pictureID);
      const pin = pins.indexOf(`${book}/stop-${number}`);
      tickets[key] = {
        book, id: number, title: row?.title, name: row?.ticket || '旅行票根',
        pictureWord: ticketWordID(book, volume, pictureID), art: word?.art || row?.art || `jacket-${book}`,
        date: visibleDate ? new Date(visibleDate).toISOString() : undefined,
        androidFiled: filed || null, pinned: pin >= 0 ? pin + 1 : undefined,
        recovered: list(journal.ticketWords?.[id]).map(wordID => ticketWordID(book, volume, wordID)).filter(Boolean)
      };
    }
    for (const [index, old] of list(journal.oldTickets).entries()) {
      if (!isObject(old)) continue;
      const ticket = archivedTicket(book, old, byBook, byStation);
      if (!ticket) continue;
      const pin = pins.indexOf(`${book}/archive-${index}`);
      if (pin >= 0) ticket.pinned = pin + 1;
      tickets[`android/${book}/${index}`] = ticket;
    }
  }

  const notices = [];
  const importedDrafts = new Set();
  const convert = (book, round, receipt, valid = () => true) => {
    const source = isObject(round) ? round : receipt;
    if (!isObject(source)) return null;
    const draft = source === round ? importRound(round, book, byBook, byStation)
      : importReceipt(receipt, book, byBook, byStation, study);
    if (!draft || !valid(draft)) return null;
    importedDrafts.add(source);
    return draft;
  };
  const bookDrafts = Object.create(null);
  for (const [book, journal] of journals) {
    let resume = convert(book, journal.round, journal.receipt);
    const pausedReview = convert(book, journal.pausedReview?.round, journal.pausedReview?.receipt, draft => draft.dailyReview);
    let pausedStation = resume?.dailyReview
      ? convert(book, journal.savedRoundBeforeReview ?? journal.interruptedRound,
        journal.savedReceiptBeforeReview ?? journal.interruptedReceipt) : null;
    const parkedStations = entries(journal.parked).sort(([a], [b]) => Number(a) - Number(b))
      .map(([key, draft]) => {
        const chapter = Number(key);
        if (!Number.isSafeInteger(chapter) || chapter <= 0 || String(chapter) !== key) return null;
        const active = convert(book, draft?.round, draft?.receipt, value => draftChapter(value) === chapter);
        if (active?.dailyReview) {
          const interrupted = convert(book, draft.interruptedRound, draft.interruptedReceipt);
          if (interrupted) active.interruptedDraft = interrupted;
        }
        return active;
      })
      .filter(Boolean);
    if (!resume && parkedStations.length) {
      const { interruptedDraft, ...active } = parkedStations.shift();
      resume = active;
      pausedStation = interruptedDraft || null;
    }
    if (resume || pausedReview || pausedStation || parkedStations.length) {
      bookDrafts[book] = { resume, pausedReview, pausedStation, parkedStations };
    }
  }
  const currentDrafts = bookDrafts[edition];
  delete bookDrafts[edition];
  const unresolved = new Set();
  const unpictured = new Set();
  for (const words of importedHistory.values()) {
    for (const [term, { word, picture }] of words) {
      if (!word) unresolved.add(term);
      if (!picture) unpictured.add(term);
    }
  }
  const fallbacks = new Map();
  const pictureFallbacks = new Map();
  for (const book of new Set([edition, ...catalog])) {
    if (!unresolved.size && !unpictured.size) break;
    if (byBook.has(book)) {
      for (const term of unresolved) {
        const word = findTermInBook(term, book);
        if (!word) continue;
        fallbacks.set(term, word);
        unresolved.delete(term);
      }
      for (const term of unpictured) {
        const picture = findTermInBook(term, book, true);
        if (!picture) continue;
        pictureFallbacks.set(term, picture);
        unpictured.delete(term);
      }
      continue;
    }
    const index = (await json('data/mastery-index.json').catch(() => ({})))[book];
    const locations = index ? await baseGroups(book).catch(() => []) : [];
    const files = new Set();
    for (const [position, row] of locations.entries()) {
      if (!index[row.id]?.some(term => unresolved.has(term) || unpictured.has(term))) continue;
      const paths = row.shards ? row.shards.map(shard => `data/books/${book}/${shard}.json`) : [groupPath(book, position)];
      for (const path of paths) files.add(path);
    }
    const pages = await Promise.all([...files].map(path => json(path).catch(() => [])));
    for (const word of pages.flat().concat(bookChanges[book]?.extras || [])) {
      const term = familiarityKey(word);
      if (unresolved.delete(term)) fallbacks.set(term, { ...word, book });
      if (unpictured.has(term) && illustration(word)) {
        pictureFallbacks.set(term, { ...word, book });
        unpictured.delete(term);
      }
    }
  }
  const checkInWords = Object.create(null);
  for (const [date, words] of importedHistory) {
    days[date] = [...words].map(([term, entry]) => {
      const word = entry.word || fallbacks.get(term) || { id: `imported-${term}`, term, book: edition };
      const key = ensureRecord(word);
      const picture = entry.picture || pictureFallbacks.get(term);
      if (picture) {
        const pictureKey = ensureRecord(picture);
        records[pictureKey].art ||= illustration(picture);
        if (pictureKey !== key) (checkInWords[date] ||= []).push(pictureKey);
      }
      return key;
    });
  }
  if (journals.some(([, journal]) => draftSources(journal).some(source =>
    draftFields.some(field => source[field] && !importedDrafts.has(source[field]))))) {
    notices.push('部分练习或结算');
  }
  if (Object.keys(payload.pictures).length !== Object.keys(pictures).length) notices.push('个人配图');
  const data = {
    version: 1, book: edition, stationLayout: layout, guideComplete: true,
    saved, custom, bookChanges, pictures, records, lights: shared, stations, albumPictures, stampActors, tickets, days,
    androidCustom: customSource.length ? { order: customSource.map(word => word.id), retired } : undefined,
    earlierCounts: library.earlierCounts,
    reviewed: Object.fromEntries(Object.entries(reviewed).map(([date, terms]) => [date, [...terms]])),
    checkInWords, checkInPictures: library.checkInPictures, firstStudyWords: library.firstStudyWords, hasSettled: library.hasSettled,
    festivalRemainder: library.festivalRemainder,
    ...currentDrafts, bookDrafts,
    settings: preferences(library, payload.preferences, pictures)
  };
  await upgradeStationLayout(data, { migrateDrafts: false });
  return { data, notices };
}
