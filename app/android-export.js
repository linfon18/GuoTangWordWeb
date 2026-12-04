import { androidArchiveChecksum, androidArchiveFormat } from './android-backup.js';
import { personalWordID } from './data.js';
import { currentStationLayout, dateKey, familiarityKey, isPicture, wordKey } from './store.js';

function timestamp(value) {
  const date = /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T00:00:00`) : new Date(value);
  return date.getTime() || undefined;
}

function portableReceipt(draft, state, idFor, supported) {
  if (!draft?.finishedOn || draft.legacyStation || draft.returnTo) return null;
  const { book, station, dailyReview, attempts } = draft;
  if (!supported.has(book) || (!dailyReview && (!Number.isSafeInteger(station) || station < 1))) return null;
  const issued = timestamp(draft.finishedOn);
  if (!issued) return null;
  const wordIDs = new Set();
  const recovered = new Set();
  const reviewEditions = Object.create(null);
  for (const word of draft.receiptWords || draft.queue) {
    if (!word.id || !supported.has(word.book) || (!dailyReview && word.book !== book)) return null;
    const id = idFor(word.book, word.id);
    if (wordIDs.has(id) && reviewEditions[id] !== word.book) return null;
    wordIDs.add(id);
    reviewEditions[id] = word.book;
    if (word.recovered || attempts?.[wordKey(word.book, word.id)]) recovered.add(id);
  }
  const count = draft.wordCount ?? wordIDs.size;
  if (!wordIDs.size || !Number.isSafeInteger(count) || count < 1) return null;
  return {
    issued, chapter: station || 1, reviewing: Boolean(dailyReview), count,
    wordIDs: [...wordIDs], recovered: [...recovered], reviewEditions,
    earnedStamp: draft.earnedStamp === true, impressed: Boolean(station && state.stations[wordKey(book, station)]),
    earnedFestival: draft.festivalPending === true, festivalPlayed: draft.festivalPending !== true
  };
}

function makeArchive(state, editions) {
  const { settings } = state;
  const pictures = {};
  const pictureNames = new Map();
  const changes = Object.create(null);
  const journals = Object.create(null);
  const progress = Object.create(null);
  const pins = [];
  const supported = new Set(editions);
  const ok = book => supported.has(book);
  const journal = book => journals[book] ||= { cards: Object.create(null), stickers: [], saved: [], difficult: [] };
  const seenCustom = new Map();
  const idFor = (book, id) => book === 'custom' ? seenCustom.get(id)?.id || id : id;
  const mapPicture = key => {
    if (!key?.startsWith('drawing-')) return key;
    if (!isPicture(state.pictures[key])) return undefined;
    if (!pictureNames.has(key)) {
      const name = /^drawing-[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(key)
        ? key : `drawing-${crypto.randomUUID()}`;
      pictureNames.set(key, name);
      pictures[name] = state.pictures[key].split(',', 2)[1];
    }
    return pictureNames.get(key);
  };
  const extra = (word, id = word.id) => ({
    id, term: word.term, pos: word.pos || '', meaning: word.meaning || '',
    cue: word.cue || word.meaning || '', symbol: word.symbol || 'bookmark',
    actor: word.actor || 'G', example: word.example || '', translation: word.translation || '',
    review: word.review || word.example || '', reviewTranslation: word.reviewTranslation || word.translation || '',
    context: word.context, art: mapPicture(word.art), caseSensitiveSpelling: word.caseSensitiveSpelling
  });

  for (const [book, edit] of Object.entries(state.bookChanges)) {
    if (ok(book) && book !== 'custom') changes[book] = { extras: edit.extras.map(word => extra(word)), removed: edit.removed };
  }
  for (const word of [...Object.values(state.saved), ...Object.values(state.custom)]) {
    if (!word.term || !word.id) continue;
    const id = word.sourceId || word.id;
    seenCustom.set(personalWordID(word), { word, id });
  }
  if (seenCustom.size) {
    changes.custom = { extras: [...seenCustom.values()].map(({ word, id }) => extra(word, id)), removed: [] };
  }
  for (const word of Object.values(state.saved)) {
    if (ok(word.book) && word.id) journal(word.book).saved.push(idFor(word.book, word.id));
  }
  for (const [term, key] of Object.entries(state.lights)) {
    const word = state.records[key];
    if (!ok(word?.book) || !['red', 'yellow', 'blue'].includes(word.light)) continue;
    const level = { red: 0, yellow: 1, blue: 2 }[word.light];
    const due = timestamp(word.due);
    const id = idFor(word.book, word.id);
    progress[term] = { origin: word.book, light: word.light, level, due: due || null,
      updatedAt: timestamp(word.updated), previewOnly: Boolean(word.previewOnly), lastPassDay: word.lastPassDay };
    if (due) journal(word.book).cards[id] = { level, due };
    if (word.light === 'red') journal(word.book).difficult.push(id);
  }

  for (const [key, value] of Object.entries(state.stations)) {
    const [book, station] = key.split('/');
    const date = timestamp(value);
    if (!ok(book) || !/^[1-9]\d*$/.test(station) || !date) continue;
    (journal(book).ticketDates ||= {})[station] = date;
  }
  for (const [key, ticket] of Object.entries(state.tickets)) {
    const { book, id } = ticket;
    if (!ok(book) || !Number.isSafeInteger(id) || id <= 0) continue;
    const log = journal(book);
    const filed = timestamp(ticket.date);
    const picture = idFor(book, ticket.pictureWord);
    const recovered = (ticket.recovered || []).map(word => idFor(book, word));
    let pin;
    if (key === wordKey(book, id)) {
      log.stickers.push(id);
      if (filed) {
        (log.ticketDates ||= {})[id] ||= filed;
        (log.filingDates ||= {})[id] = filed;
      }
      if (picture) (log.ticketPictures ||= {})[id] = picture;
      if (recovered.length) (log.ticketWords ||= {})[id] = recovered;
      pin = `${book}/stop-${id}`;
    } else {
      const oldTickets = log.oldTickets ||= [];
      pin = `${book}/archive-${oldTickets.length}`;
      oldTickets.push({ chapter: id, legacyTitle: ticket.name || ticket.title || '旅行票根',
        wordIDs: (ticket.wordIDs || []).map(word => idFor(book, word)),
        pictureWordID: picture, recovered, reviewing: false, issued: filed || Date.now(), filed });
    }
    if (ticket.pinned) pins.push([pin, ticket.pinned]);
  }

  const days = {};
  const visits = {};
  const lastDay = dateKey();
  for (const [day, keys] of Object.entries(state.days)) {
    const byEdition = new Map();
    for (const key of keys) {
      const word = state.records[key];
      if (!ok(word?.book) || !word.term) continue;
      const term = familiarityKey(word);
      if (!byEdition.has(word.book)) byEdition.set(word.book, new Set());
      byEdition.get(word.book).add(term);
      if (day === lastDay) {
        const log = journal(word.book);
        log.studyDay = timestamp(day);
        (log.today ||= []).push(idFor(word.book, word.id));
      }
    }
    visits[day] = [...byEdition].map(([bookID, terms]) => ({ bookID, terms: [...terms] }));
    days[day] = [...new Set(visits[day].flatMap(visit => visit.terms))];
  }
  const checkInPictures = Object.fromEntries(Object.entries(state.checkInPictures).map(([day, id]) => [day, idFor('custom', id)]));
  const firstStudyWords = Object.fromEntries(Object.entries(state.firstStudyWords).map(([day, id]) => [day, idFor('custom', id)]));
  const edition = state.book;
  let omittedDrafts = 0;
  for (const [book, drafts] of [[edition, state], ...Object.entries(state.bookDrafts)]) {
    const convert = draft => {
      if (!draft) return null;
      const receipt = ok(book) && draft.book === book && (book !== 'custom' || seenCustom.size)
        ? portableReceipt(draft, state, idFor, supported) : null;
      if (!receipt) omittedDrafts++;
      return receipt;
    };
    const current = convert(drafts.resume);
    const pausedReview = convert(drafts.pausedReview);
    const pausedStation = convert(drafts.pausedStation);
    const parked = (drafts.parkedStations || []).map(convert).filter(Boolean).sort((a, b) => a.chapter - b.chapter);
    const receipt = current || pausedStation || parked.shift();
    if (receipt) journal(book).receipt = receipt;
    if (current?.reviewing && pausedStation) journal(book).savedReceiptBeforeReview = pausedStation;
    if (pausedReview) journal(book).pausedReview = { receipt: pausedReview };
    if (parked.length) journal(book).parked = Object.fromEntries(parked.map(receipt => [receipt.chapter, { receipt }]));
  }
  const archive = {
    edition, created: Date.now(), stationLayout: currentStationLayout, pictures,
    library: {
      format: 6, activeBook: edition, completedGuide: state.guideComplete, journals, changes, progress, days, visits,
      reviewed: state.reviewed, checkInPictures, firstStudyWords, hasSettled: state.hasSettled,
      homeTicketIDs: pins.sort((a, b) => a[1] - b[1]).slice(0, 3).map(([pin]) => pin),
      festivalRemainder: state.festivalRemainder, reviewLimit: settings.goal, playerName: settings.name,
      avatar: mapPicture(settings.avatar) || 'portrait-G'
    },
    preferences: {
      appearance: settings.theme, rate: settings.rate, autoread: settings.autoplay !== false,
      reduce: settings.reduceMotion === true, sentences: settings.sentences !== false,
      effects: settings.effects !== false, haptics: settings.haptics !== false, phonetics: settings.phonetics !== false
    }
  };
  return { archive, omittedDrafts };
}

export async function androidArchiveFile(state, editions) {
  if (!globalThis.crypto?.subtle) throw new Error('请通过 HTTPS 或本机预览导出安卓旅行存档');
  if (state.stationLayout !== currentStationLayout || !editions.includes(state.book)) throw new Error('无法识别当前词书使用的站点版本');
  const { archive, omittedDrafts } = makeArchive(state, editions);
  const payload = JSON.stringify(archive);
  const sha256 = await androidArchiveChecksum(payload);
  const file = new File([JSON.stringify({ format: androidArchiveFormat, version: 1, payload, sha256 })],
    `果糖安卓旅行存档-${dateKey()}.json`, { type: 'application/json' });
  if (file.size > 25000000) throw new Error('存档超过 25 MB');
  return { file, omittedDrafts };
}
