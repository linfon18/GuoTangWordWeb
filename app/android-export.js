import { androidArchiveChecksum, androidArchiveFormat } from './android-backup.js';
import { allWords, baseGroups, completeWordNotes, groups, personalWordID, reviewStation, wordsAt } from './data.js';
import { answerSelection, prepareLessonOptions, recallQueue } from './lesson.js';
import { currentStationLayout, dateKey, familiarityKey, isPicture, normalizeReadingRate, recoveredWordKeys, undatedStamp, wordKey, wordNotes } from './store.js';

function timestamp(value) {
  const date = /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T00:00:00`) : new Date(value);
  return date.getTime() || undefined;
}

function portableArchivedTicket(ticket, idFor) {
  const { book, androidArchive } = ticket;
  return {
    chapter: ticket.id, legacyTitle: ticket.name || ticket.title || '旅行票根',
    wordIDs: androidArchive?.wordIDs || (ticket.wordIDs || []).map(id => idFor(book, id)),
    recovered: androidArchive?.recovered || (ticket.recovered || []).map(id => idFor(book, id)),
    pictureWordID: idFor(book, ticket.pictureWord) || androidArchive?.pictureWordID,
    reviewing: false, issued: androidArchive?.issued || timestamp(ticket.date)
  };
}

function portableMisses(draft, nativeIDs) {
  const missed = new Set();
  for (const key of recoveredWordKeys(draft)) {
    const id = nativeIDs.get(key);
    if (id) missed.add(id);
  }
  return [...missed];
}

async function portableReceipt(draft, state, idFor, supported, readGroups) {
  if (!draft?.finishedOn || draft.returnTo || !supported.has(draft.book)) return null;
  if (draft.legacyTicket) {
    return {
      ...portableArchivedTicket(draft.legacyTicket, idFor), count: draft.wordCount,
      ...receiptFestival(draft)
    };
  }
  if (draft.legacyStation) return null;
  const { book, station, dailyReview } = draft;
  if (!dailyReview && (!Number.isSafeInteger(station) || station < 1)) return null;
  const issued = timestamp(draft.issuedAt) || timestamp(draft.finishedOn);
  if (!issued) return null;
  const wordIDs = new Set();
  const nativeIDs = new Map();
  const reviewEditions = Object.create(null);
  for (const word of draft.receiptWords || draft.queue) {
    if (!word.id || !supported.has(word.book) || (!dailyReview && word.book !== book)) return null;
    const id = idFor(word.book, word.id);
    if (wordIDs.has(id) && reviewEditions[id] !== word.book) return null;
    wordIDs.add(id);
    reviewEditions[id] = word.book;
    nativeIDs.set(wordKey(word.book, word.id), id);
  }
  const count = draft.wordCount ?? wordIDs.size;
  if (!wordIDs.size || !Number.isSafeInteger(count) || count < 1) return null;
  const chapter = dailyReview ? reviewStation(await readGroups(book), draft)?.id : station;
  if (!chapter) return null;
  const recovered = portableMisses(draft, nativeIDs);
  return {
    issued, chapter, reviewing: Boolean(dailyReview), count,
    wordIDs: [...wordIDs], recovered, reviewEditions, pictureWordID: draft.receiptPicture?.id,
    stampActor: !dailyReview && ['G', 'P', 'S'].includes(draft.stampActor) ? draft.stampActor : undefined,
    earnedStamp: draft.earnedStamp === true,
    impressed: !dailyReview && (draft.impressed ?? Boolean(station && state.stations[wordKey(book, station)])),
    ...receiptFestival(draft)
  };
}

function receiptFestival(draft) {
  return {
    earnedFestival: draft.earnedFestival === true,
    festivalPlayed: draft.festivalPlayed === true,
    celebrated: draft.celebrated === true ? true : undefined
  };
}

const choiceKinds = new Set(['context', 'meaning', 'listen']);

async function portableRound(draft, progress, idFor, readGroups, readVocabulary, readWordIDs) {
  if (!Number.isSafeInteger(draft?.wordCount) || draft.wordCount < 1 || draft.finishedOn ||
    draft.legacyStation || draft.returnTo) return null;
  const { book, station, dailyReview, position, phase } = draft;
  const ownerRows = await readGroups(book);
  const isStation = Number.isSafeInteger(station) && station > 0;
  if (!ownerRows.length || (!dailyReview && !isStation) ||
    (isStation && !ownerRows.some(row => row.id === station))) return null;

  const original = draft.queue;
  const pending = original.slice(position);
  let steps = pending;
  if (phase === 'card' && pending[0]?.questionKind !== 'learn') {
    const cards = pending.map(word => ({ ...word, questionKind: 'learn' }));
    steps = [...cards, ...recallQueue(original)];
  }
  if (!steps.length) return null;
  const exportDraft = { ...draft, queue: steps, position: 0 };
  await prepareLessonOptions(exportDraft, { materialize: true, progress, readVocabulary });
  const reviewing = Boolean(dailyReview);
  const reviewEditions = Object.create(null);
  const wordIDs = new Set();
  const nativeIDs = new Map();
  const auditIDs = new Set();
  const auditKeys = new Set(draft.auditKeys);
  for (const word of draft.receiptWords || original) {
    const id = idFor(word.book, word.id);
    if (!id || !word.book || (!reviewing && word.book !== book)) return null;
    if (wordIDs.has(id) && reviewEditions[id] !== word.book) return null;
    wordIDs.add(id);
    reviewEditions[id] = word.book;
    const key = wordKey(word.book, word.id);
    nativeIDs.set(key, id);
    if (auditKeys.has(key)) auditIDs.add(id);
  }
  const resolved = (draft.priorResolved || 0) + Object.keys(draft.results || {}).length;
  if (new Set(steps.map(word => wordKey(word.book, word.id))).size !== draft.wordCount - resolved) return null;

  const queue = [];
  let selectedID;
  const selection = exportDraft.answer ? answerSelection(exportDraft.answer) : exportDraft.selection;
  const selectionID = (exportDraft.answer || exportDraft).selectionID;
  for (const word of steps) {
    const id = idFor(word.book, word.id);
    const kind = word.questionKind;
    const knownIDs = await readWordIDs(word.book);
    if (!knownIDs.has(id) || !wordIDs.has(id) || reviewEditions[id] !== word.book) return null;
    if (!choiceKinds.has(kind)) {
      if (!['learn', 'dictation', 'spell'].includes(kind)) return null;
      queue.push({ id, kind });
      continue;
    }
    const count = word.questionOptions?.length;
    const answered = queue.length === 0 && exportDraft.answer;
    if (count > 0 && count <= 4 && (count === 4 || answered) && word.questionOptionRefs?.length === count) {
      const options = word.questionOptionRefs.map(ref => ref?.id && idFor(word.book, ref.id));
      const validOptions = options.filter(option => knownIDs.has(option));
      if ((answered || validOptions.length === count) && validOptions.includes(id) &&
          new Set(validOptions).size === validOptions.length) {
        if (!queue.length) {
          const index = selectionID != null ? word.questionOptionRefs.findIndex(ref => ref?.id === selectionID)
            : word.questionOptions.indexOf(selection);
          if (knownIDs.has(options[index])) selectedID = options[index];
        }
        queue.push({ id, kind, options: validOptions });
        continue;
      }
    }
    const field = kind === 'context' ? 'term' : 'meaning';
    const labelOf = candidate => candidate[field]?.trim();
    const vocabulary = await readVocabulary(word.book, word.id);
    const byLabel = new Map();
    for (const candidate of vocabulary) {
      const label = labelOf(candidate);
      if (label && !byLabel.has(label)) byLabel.set(label, idFor(word.book, candidate.id));
    }
    const correct = labelOf(word);
    if (correct) byLabel.set(correct, id);
    const labels = word.questionOptions || [];
    const options = labels.map(label => typeof label === 'string' && byLabel.get(label.trim()));
    if (options.length !== 4 || !options.every(Boolean) || !options.includes(id) || new Set(options).size !== 4) return null;
    if (!queue.length && selection != null) selectedID = options[labels.indexOf(selection)];
    queue.push({ id, kind, options });
  }
  const chapter = reviewing ? reviewStation(ownerRows, draft).id : station;
  const missed = portableMisses(draft, nativeIDs);
  return {
    chapter, reviewing, modern: draft.modern !== false,
    dailyReview: reviewing && draft.applyDailyReviewLimit !== false, stationPractice: draft.stationPractice ?? isStation,
    total: draft.wordCount, resolved, wordIDs: [...wordIDs], missed, reviewEditions, queue,
    auditIDs: auditIDs.size ? [...auditIDs] : undefined,
    selectedID, spelling: ['spell', 'dictation'].includes(queue[0].kind) ? draft.spelling : undefined,
    answer: draft.answer ? { correct: draft.answer.correct, typed: String(draft.answer.value ?? '') } : undefined,
    consecutive: draft.streakBeforeAnswer ?? Math.max(0, (draft.streak || 0) - Number(draft.answer?.correct === true)),
    earnedFestival: draft.earnedFestival, festivalPlayed: draft.festivalPlayed
  };
}

async function makeArchive(state, editions) {
  const { settings } = state;
  const pictures = {};
  const pictureNames = new Map();
  const changes = Object.create(null);
  const journals = Object.create(null);
  const progress = Object.create(null);
  const pins = [];
  const souvenirLetters = [];
  const supported = new Set(editions);
  const ok = book => supported.has(book);
  const journal = book => journals[book] ||= { cards: Object.create(null), stickers: [], saved: [], difficult: [] };
  const seenCustom = new Map();
  const retiredCustomIDs = new Map();
  const idFor = (book, id) => book === 'custom' ? seenCustom.get(id)?.id || retiredCustomIDs.get(id) || id : id;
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
    context: word.context, art: mapPicture(word.art), caseSensitiveSpelling: word.caseSensitiveSpelling,
    exercise: word.exercise, spellings: word.spellings, distractors: word.distractors,
    ...wordNotes(word)
  });

  for (const [book, edit] of Object.entries(state.bookChanges)) {
    if (ok(book) && book !== 'custom') changes[book] = { extras: edit.extras.map(word => extra(word)), removed: edit.removed };
  }
  for (const word of [...Object.values(state.saved), ...Object.values(state.custom)]) {
    if (!word.term || !word.id) continue;
    const id = word.sourceId || word.id;
    seenCustom.set(personalWordID(word), { word, id });
  }
  const customByID = new Map([...seenCustom.values()].map(({ word, id }) => [id, word]));
  const retired = new Set();
  for (const word of state.androidCustom?.retired || []) {
    if (customByID.has(word.id)) continue;
    customByID.set(word.id, word);
    retiredCustomIDs.set(personalWordID(word), word.id);
    retired.add(word.id);
  }
  for (const id of state.bookChanges.custom?.removed || []) retired.add(idFor('custom', id));
  if (customByID.size) {
    const order = new Set([...(state.androidCustom?.order || []), ...customByID.keys()]);
    const ids = [...order].filter(id => customByID.has(id));
    const extras = await Promise.all(ids.map(async id => {
      const word = customByID.get(id);
      return { ...extra(word, id), ...await completeWordNotes(word) };
    }));
    changes.custom = { extras, removed: [...retired].filter(id => customByID.has(id)) };
  }
  for (const word of Object.values(state.saved)) {
    if (ok(word.book) && word.id) journal(word.book).saved.push(idFor(word.book, word.id));
  }
  for (const word of Object.values(state.records)) {
    if (!ok(word?.book) || (!word.encountered && word.legacyCard === undefined)) continue;
    const log = journal(word.book);
    const id = idFor(word.book, word.id);
    if (word.encountered) (log.encountered ||= []).push(id);
    if (word.legacyCard) {
      const { level, due } = word.legacyCard;
      log.cards[id] = { level, due };
    }
    if (word.legacyCard === null || word.legacyCard?.difficult) log.difficult.push(id);
  }

  for (const [term, key] of Object.entries(state.lights)) {
    const word = state.records[key];
    if (!ok(word?.book) || !['red', 'yellow', 'blue'].includes(word.light)) continue;
    const level = word.androidLevel ?? (word.light === 'blue' ? 2 : word.light === 'yellow' && word.lastPassDay ? 1 : 0);
    const due = word.androidDue ?? timestamp(word.due);
    const id = idFor(word.book, word.id);
    progress[term] = { origin: ok(word.origin) ? word.origin : word.book, light: word.light, level, due: due ?? null,
      updatedAt: timestamp(word.updated), previewOnly: Boolean(word.previewOnly),
      manuallyMastered: word.manuallyMastered, lastPassDay: word.lastPassDay };
    const log = journal(word.book);
    if (word.legacyCard === undefined && !Object.hasOwn(log.cards, id)) {
      if (due) log.cards[id] = { level, due };
      if (word.light === 'red') log.difficult.push(id);
    }
  }

  for (const [key, value] of Object.entries(state.stations)) {
    const [book, station] = key.split('/');
    const date = timestamp(value);
    if (!ok(book) || !/^[1-9]\d*$/.test(station) || !date || value === undatedStamp) continue;
    (journal(book).ticketDates ||= {})[station] = date;
  }
  for (const [key, wordID] of Object.entries(state.albumPictures || {})) {
    const [book, station] = key.split('/');
    const picture = idFor(book, wordID);
    if (ok(book) && /^[1-9]\d*$/.test(station) && picture) {
      (journal(book).albumPictures ||= {})[station] = picture;
    }
  }
  for (const [key, actor] of Object.entries(state.stampActors || {})) {
    const [book, station] = key.split('/');
    if (ok(book) && /^[1-9]\d*$/.test(station) && ['G', 'P', 'S'].includes(actor)) {
      (journal(book).stampActors ||= {})[station] = actor;
    }
  }
  for (const [key, ticket] of Object.entries(state.tickets)) {
    const { book, id } = ticket;
    if (book === 'thanks' && ticket.souvenir) {
      souvenirLetters.push(ticket.souvenir);
      if (ticket.pinned) pins.push([key, ticket.pinned]);
      continue;
    }
    const isStationTicket = key === wordKey(book, id);
    if (!ok(book) || !Number.isSafeInteger(id) || id < (isStationTicket ? 1 : 0)) continue;
    const log = journal(book);
    const filed = ticket.androidFiled === null ? undefined : timestamp(ticket.androidFiled ?? ticket.date);
    let pin;
    if (isStationTicket) {
      const picture = idFor(book, ticket.pictureWord);
      const recovered = (ticket.recovered || []).map(word => idFor(book, word));
      log.stickers.push(id);
      if (filed) (log.filingDates ||= {})[id] = filed;
      if (picture) (log.ticketPictures ||= {})[id] = picture;
      if (recovered.length) (log.ticketWords ||= {})[id] = recovered;
      pin = `${book}/stop-${id}`;
    } else {
      const oldTickets = log.oldTickets ||= [];
      pin = `${book}/archive-${oldTickets.length}`;
      const archived = portableArchivedTicket(ticket, idFor);
      oldTickets.push({ ...archived, issued: archived.issued || Date.now(), filed });
    }
    if (ticket.pinned) pins.push([pin, ticket.pinned]);
  }

  const rowCache = new Map();
  const readGroups = book => {
    if (!ok(book)) return [];
    if (!rowCache.has(book)) rowCache.set(book, groups(book).catch(() => []));
    return rowCache.get(book);
  };
  const wordIDCache = new Map();
  const readWordIDs = book => {
    if (!ok(book)) return Promise.resolve(new Set());
    if (!wordIDCache.has(book)) {
      const rows = book === 'custom' ? Promise.resolve([]) : baseGroups(book).catch(() => []);
      wordIDCache.set(book, rows.then(groups => new Set([
        ...groups.flatMap(row => row.words),
        ...(changes[book]?.extras || []).map(word => word.id)
      ])));
    }
    return wordIDCache.get(book);
  };
  const historyChapters = new Map();
  const chapterFor = async (book, id) => {
    if (!historyChapters.has(book)) {
      const chapters = new Map();
      for (const row of await groups(book, { includeRemoved: true }).catch(() => [])) {
        for (const id of row.words) {
          const nativeID = idFor(book, id);
          if (!chapters.has(nativeID)) chapters.set(nativeID, row.id);
        }
      }
      historyChapters.set(book, chapters);
    }
    return historyChapters.get(book).get(id) ?? 0;
  };
  const days = {};
  const visits = {};
  const lastDay = dateKey();
  for (const [day, keys] of Object.entries(state.days)) {
    const byStation = new Map();
    const textOnly = new Set();
    for (const key of keys) {
      const word = state.records[key];
      if (!ok(word?.book) || !word.term) continue;
      if (word.id?.startsWith('imported-')) {
        textOnly.add(word.term);
        continue;
      }
      const { book } = word;
      const id = idFor(book, word.id);
      const chapter = await chapterFor(book, id);
      const term = familiarityKey(word);
      const visitKey = wordKey(book, chapter);
      if (!byStation.has(visitKey)) byStation.set(visitKey, { bookID: book, chapter, terms: new Set() });
      byStation.get(visitKey).terms.add(term);
      if (day === lastDay) {
        const log = journal(book);
        log.studyDay = timestamp(day);
        (log.today ||= []).push(id);
      }
    }
    visits[day] = [...byStation.values()].map(visit => ({ ...visit, terms: [...visit.terms] }));
    days[day] = [...new Set([...visits[day].flatMap(visit => visit.terms), ...textOnly])];
    for (const key of state.checkInWords?.[day] || []) {
      const word = state.records[key];
      if (!word?.art || !ok(word.book)) continue;
      const term = familiarityKey(word);
      if (!days[day].includes(term)) continue;
      const chapter = await chapterFor(word.book, idFor(word.book, word.id));
      visits[day].push({ bookID: word.book, chapter, terms: [term] });
    }
  }
  const portableDayPictures = selections => Object.fromEntries(Object.entries(selections).map(([day, id]) => {
    if (!id.startsWith('personal-')) return [day, id];
    const word = [...(state.days[day] || []), ...(state.checkInWords?.[day] || [])].map(key => state.records[key])
      .find(word => word?.book === 'custom' && personalWordID(word) === id);
    return [day, idFor('custom', word?.sourceId || word?.id || id)];
  }));
  const checkInPictures = portableDayPictures(state.checkInPictures);
  const firstStudyWords = portableDayPictures(state.firstStudyWords);
  const edition = state.book;
  const vocabularyCache = new Map();
  const readVocabulary = async (book, id) => {
    if (!vocabularyCache.has(book)) vocabularyCache.set(book, allWords(book).catch(() => null));
    const vocabulary = await vocabularyCache.get(book);
    if (vocabulary) return vocabulary;
    const chapter = (await readGroups(book)).find(row => row.words.includes(id))?.id;
    return chapter == null ? [] : wordsAt(book, chapter).then(({ byId }) => [...byId.values()]).catch(() => []);
  };
  let omittedDrafts = 0;
  for (const [book, drafts] of [[edition, state], ...Object.entries(state.bookDrafts)]) {
    const convert = async draft => {
      if (!draft) return null;
      if (ok(book) && draft.book === book && (book !== 'custom' || customByID.size)) {
        const key = draft.finishedOn ? 'receipt' : 'round';
        const portable = draft.finishedOn ? await portableReceipt(draft, state, idFor, supported, readGroups)
          : await portableRound(draft, state, idFor, readGroups, readVocabulary, readWordIDs);
        if (portable) return { key, portable };
      }
      omittedDrafts++;
      return null;
    };
    const current = await convert(drafts.resume);
    const pausedReview = await convert(drafts.pausedReview);
    const pausedStation = await convert(drafts.pausedStation);
    const parked = [];
    for (const draft of drafts.parkedStations || []) {
      const item = await convert(draft);
      const interrupted = await convert(draft.interruptedDraft);
      if (item) parked.push({ ...item, interrupted });
      else if (interrupted) omittedDrafts++;
    }
    parked.sort((a, b) => a.portable.chapter - b.portable.chapter);
    const active = current || pausedStation || parked.shift();
    if (active) journal(book)[active.key] = active.portable;
    const beforeReview = current ? pausedStation : active?.interrupted;
    if (active?.portable.reviewing && beforeReview) {
      const key = beforeReview.key === 'round' ? 'savedRoundBeforeReview' : 'savedReceiptBeforeReview';
      journal(book)[key] = beforeReview.portable;
    }
    if (pausedReview) journal(book).pausedReview = { [pausedReview.key]: pausedReview.portable };
    if (parked.length) journal(book).parked = Object.fromEntries(parked.map(({ key, portable, interrupted }) => {
      const draft = { [key]: portable };
      if (interrupted) {
        const field = interrupted.key === 'round' ? 'interruptedRound' : 'interruptedReceipt';
        draft[field] = interrupted.portable;
      }
      return [portable.chapter, draft];
    }));
  }
  const archive = {
    edition, created: Date.now(), stationLayout: currentStationLayout, pictures,
    library: {
      format: 6, activeBook: edition, completedGuide: state.guideComplete, journals, changes, progress, days, visits,
      earlierCounts: state.earlierCounts,
      reviewed: state.reviewed, checkInPictures, firstStudyWords, hasSettled: state.hasSettled,
      souvenirLetters,
      homeTicketIDs: pins.sort((a, b) => a[1] - b[1]).map(([pin]) => pin),
      festivalRemainder: state.festivalRemainder, reviewLimit: settings.goal, playerName: settings.name,
      auditBlue: settings.auditBlue === true,
      avatar: mapPicture(settings.avatar) || 'portrait-G'
    },
    preferences: {
      appearance: settings.theme, rate: normalizeReadingRate(settings.rate), autoread: settings.autoplay !== false,
      reduce: settings.reduceMotion === true, sentences: settings.sentences !== false,
      effects: settings.effects !== false, haptics: settings.haptics !== false, phonetics: settings.phonetics !== false
    }
  };
  return { archive, omittedDrafts };
}

export async function androidArchiveFile(state, editions) {
  if (!globalThis.crypto?.subtle) throw new Error('请通过 HTTPS 或本机预览导出安卓旅行存档');
  if (state.stationLayout !== currentStationLayout || !editions.includes(state.book)) throw new Error('无法识别当前词书使用的站点版本');
  const { archive, omittedDrafts } = await makeArchive(state, editions);
  const payload = JSON.stringify(archive);
  const sha256 = await androidArchiveChecksum(payload);
  const file = new File([JSON.stringify({ format: androidArchiveFormat, version: 1, payload, sha256 })],
    `果糖安卓旅行存档-${dateKey()}.json`, { type: 'application/json' });
  if (file.size > 25000000) throw new Error('存档超过 25 MB');
  return { file, omittedDrafts };
}
