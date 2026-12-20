import { bookmarkedTerms, state, dateKey, encounter, familiarity, familiarityKey, mark, markMissedAnswer, restore, reviewedToday, save, wordKey } from './store.js';
import { allWords, json, reviewArtKey, wordCardArt, wordIllustrations, wordPhonetic, wordsAt } from './data.js';
import { art, button, empty, enc, esc, glassBack, icon, link, paperBookmark } from './ui.js';
import { lightPicker } from './travel.js';

export function newLesson(book, group, words, mode = 'learn', returnTo, dailyReview = false, reviewGroup) {
  const terms = new Set();
  let unique = words.filter(word => {
    const term = familiarityKey(word);
    if (terms.has(term)) return false;
    terms.add(term);
    return true;
  }).map(word => ({ ...word, book: word.book || book }));
  if (group) unique = unique.slice(0, 25);
  const resume = {
    type: mode, book, station: group?.id || null, title: (group || reviewGroup)?.title || '今日重逢',
    reviewChapter: reviewGroup?.id,
    stationPractice: Boolean(group),
    ticket: group?.ticket || '', art: group?.art, position: 0, phase: mode === 'learn' ? 'card' : 'quiz',
    queue: mode === 'learn' ? unique : recallQueue(unique), wordCount: unique.length,
    results: {}, attempts: {}, returnTo, dailyReview
  };
  const previous = state.resume;
  const parkPrevious = !dailyReview && previous?.station && (previous.book !== book || previous.station !== resume.station);
  const parkedStations = parkPrevious ? [...state.parkedStations, previous] : state.parkedStations;
  restore({ ...state, resume, parkedStations });
}

export function recallQueue(words) {
  return words.flatMap((word, index) => {
    const { exercise, context } = word;
    const kind = exercise === 'context' && context ? 'context'
      : ['listen', 'meaning'].includes(exercise) ? exercise : index % 2 === 0 ? 'listen' : 'meaning';
    return [{ ...word, questionKind: kind }, { ...word, questionKind: 'spell' }];
  });
}

export function answerMode(lesson, word) {
  if (lesson.wordCount != null) return word.questionKind;
  if (lesson.type === 'review') return ['flip', 'spell', 'context'][lesson.position % 3];
  return { listen: 'listen', spell: 'spell', spelling: 'spell', context: 'context', dictation: 'dictation' }[word.exercise] || 'meaning';
}

function hash(value) {
  return [...value].reduce((acc, char) => (acc * 31 + char.charCodeAt(0)) | 0, 7) >>> 0;
}

export async function lessonOptions(lesson, word, mode) {
  let candidates = lesson.queue;
  if (lesson.station && lesson.book !== 'custom') {
    const { byId } = await wordsAt(lesson.book, lesson.station);
    const preferred = (word.distractors || []).map(id => byId.get(id)).filter(Boolean);
    candidates = [...preferred, ...candidates, ...byId.values()];
  }
  const value = item => (mode === 'context' ? item.term : item.meaning)?.trim() || '';
  const correct = value(word);
  const values = [...new Set(candidates.map(value).filter(item => item && item !== correct))].slice(0, 3);
  values.push(correct);
  return values.sort((a, b) => hash(word.id + a) - hash(word.id + b));
}

const questionPools = new WeakMap();
const choiceKinds = new Set(['meaning', 'listen', 'context']);

function questionPool(lesson, book) {
  if (book === 'custom') return allWords(book).catch(() => []);
  if (!questionPools.has(lesson)) questionPools.set(lesson, new Map());
  const pools = questionPools.get(lesson);
  const changes = state.bookChanges[book];
  if (!pools.has(book) || pools.get(book).changes !== changes) {
    const pool = { changes };
    pool.words = allWords(book).catch(() => {
      if (pools.get(book) === pool) pools.delete(book);
      return [];
    });
    pools.set(book, pool);
  }
  return pools.get(book).words;
}

async function resolveQuestion(lesson, word, progress, readVocabulary) {
  const { book, questionKind, questionOptions, questionOptionRefs } = word;
  const saved = Array.isArray(questionOptions) ? questionOptions : undefined;
  const refs = Array.isArray(questionOptionRefs) ? questionOptionRefs : undefined;
  const context = questionKind === 'context';
  const value = candidate => context ? candidate.term : candidate.meaning;
  const labelKey = label => label?.trim().toLowerCase();
  const correct = value(word);
  const ref = candidate => ({ id: candidate.id, key: familiarityKey(candidate) });
  const correctRef = ref(word);
  const available = option => option && !progress.bookChanges[book]?.removed.includes(option.id) &&
    (!Object.hasOwn(progress.lights, option.key) || progress.records[progress.lights[option.key]]?.light !== 'blue');
  const valid = options => saved?.length === 4 && options?.length === 4 &&
    saved.every(label => typeof label === 'string' && label.trim()) &&
    new Set(saved.map(labelKey)).size === 4 &&
    options.every((option, index) => option?.id === word.id
      ? saved[index].trim() === correct?.trim() && option.key === correctRef.key : available(option)) &&
    options.some(option => option.id === word.id) &&
    new Set(options.map(option => option.id)).size === 4 &&
    new Set(options.map(option => option.key)).size === 4;
  if (book !== 'custom' && valid(refs)) return;

  let candidates = await (readVocabulary ? readVocabulary(book, word.id) : questionPool(lesson, book));
  if (!candidates.length && lesson.station && book === lesson.book && book !== 'custom') {
    const { byId } = await wordsAt(book, lesson.station).catch(() => ({ byId: new Map() }));
    candidates = [...byId.values()];
  }
  if (!candidates.length) candidates = lesson.queue.filter(candidate => candidate.book === word.book);
  if (book === 'custom') {
    const retired = new Set(progress.androidCustom?.retired.map(candidate => candidate.id));
    candidates = [...candidates, ...lesson.queue.filter(candidate => candidate.book === 'custom')]
      .filter(candidate => !retired.has(candidate.sourceId || candidate.id));
  }

  const byId = new Map(candidates.map(candidate => [candidate.id, candidate]));
  byId.set(word.id, word);
  const bySourceId = book === 'custom' ? new Map(candidates.map(candidate => [candidate.sourceId, candidate])) : null;
  const previous = refs ? refs.map(option => byId.get(option?.id)) : saved?.map(label => {
    if (typeof label !== 'string') return;
    const trimmed = label.trim();
    if (trimmed === correct?.trim()) return word;
    return candidates.find(candidate => value(candidate)?.trim() === trimmed && available(ref(candidate)));
  });
  const previousRefs = previous?.map(candidate => candidate && ref(candidate));
  if (valid(previousRefs) && previous.every((candidate, index) => value(candidate) === saved[index])) {
    if (!refs) return { ...word, questionOptionRefs: previousRefs };
    return;
  }

  const options = [{ label: correct, ref: correctRef }];
  const labels = new Set([labelKey(correct)]);
  const terms = new Set([correctRef.key]);
  const add = candidate => {
    if (!candidate || options.length >= 4) return;
    const label = value(candidate);
    const key = labelKey(label);
    const source = ref(candidate);
    if (!key || labels.has(key) || terms.has(source.key) || !available(source)) return;
    labels.add(key);
    terms.add(source.key);
    options.push({ label, ref: source });
  };
  previous?.forEach(add);
  for (const id of word.distractors || []) add(byId.get(id) ?? bySourceId?.get(id));
  const start = Math.floor(Math.random() * candidates.length);
  for (let index = 0; index < candidates.length && options.length < 4; index++) {
    add(candidates[(start + index) % candidates.length]);
  }
  if (options.length === 4 && correct?.trim()) {
    for (let index = options.length - 1; index > 0; index--) {
      const swap = Math.floor(Math.random() * (index + 1));
      [options[index], options[swap]] = [options[swap], options[index]];
    }
    return { ...word, questionOptions: options.map(option => option.label), questionOptionRefs: options.map(option => option.ref) };
  }
  const { questionOptions: oldOptions, questionOptionRefs: oldRefs, ...written } = word;
  return { ...written, questionKind: saved || word.questionRetry ? 'spell' : 'dictation' };
}

export async function prepareLessonOptions(lesson, {
  start = lesson?.position, end, materialize = false, progress = state, readVocabulary, isCurrent = () => true
} = {}) {
  if (!lesson || lesson.finishedOn || lesson.wordCount == null) return false;
  const { queue, position, answer } = lesson;
  const updates = await Promise.all(queue.slice(start, end).map(async (word, offset) => {
    const index = start + offset;
    if (!choiceKinds.has(word.questionKind) || (index === position && answer) ||
      (!materialize && !Array.isArray(word.questionOptions))) return null;
    const updated = await resolveQuestion(lesson, word, progress, readVocabulary);
    return updated && { index, word, updated };
  }));
  if (!isCurrent() || lesson.queue !== queue || lesson.position !== position || lesson.answer !== answer) return false;
  let changed = false;
  for (const entry of updates) {
    if (!entry || queue[entry.index] !== entry.word) continue;
    const { index, word, updated } = entry;
    queue[index] = updated;
    if (index === position && word.questionOptions !== updated.questionOptions) {
      delete lesson.selection;
      delete lesson.selectionID;
    }
    changed = true;
  }
  return changed;
}

function lessonArt(key) {
  return key ? `<div class="lesson-media">${art(key, 'lesson-art', '', true)}</div>` : '';
}

const voiceWave = '<span class="study-voice-wave" aria-hidden="true"><canvas></canvas></span>';

export async function lessonSentence(lesson) {
  const word = lesson?.queue[lesson.position];
  if (!word || (lesson.phase === 'quiz' && !lesson.answer)) return null;
  const picture = lesson.phase === 'quiz' && lesson.type === 'review' && word.review && word.review !== word.example
    ? reviewArtKey(word, await json('data/review-art.json').catch(() => [])) : '';
  if (picture) return { type: 'review', text: word.review, translation: word.reviewTranslation, art: picture };
  if (!word.example) return null;
  return { type: 'example', text: word.example, translation: word.translation, art: wordCardArt(word) };
}

let studyMeanings;

function studyMeaning(word, meanings) {
  const basic = `${word.pos || ''} ${word.meaning || ''}`.trim();
  const extra = meanings && Object.hasOwn(meanings, word.term) ? meanings[word.term] : '';
  return extra && extra !== basic ? `${basic}\n${extra}` : basic;
}

export async function lessonView(lesson, sentence) {
  let word = lesson?.queue[lesson.position];
  if (!word) return { markup: empty('compass', '当前没有进行中的学习', link('回到地图', 'map', 'map')) };
  const total = (lesson.priorResolved || 0) + Object.keys(lesson.results).length;
  const quiz = lesson.phase === 'quiz';
  if (quiz && lesson.wordCount != null) {
    const position = lesson.position;
    const changed = await prepareLessonOptions(lesson, {
      end: position + 1, materialize: true, isCurrent: () => state.resume === lesson
    });
    if (changed) {
      word = lesson.queue[position];
      save();
    }
  }
  const chosen = lesson.answer;
  const mode = answerMode(lesson, word);
  const heading = { meaning: '看单词，选词义', listen: '听一听，选词义', context: '读语境，选单词',
    spell: '把单词拼回来', dictation: '听声音，把单词拼出来', flip: '翻面猜词' }[mode];
  const fullMeaning = (!quiz || chosen) && !(word.sourceId || word.id).startsWith('user-');
  const pendingMeaning = fullMeaning && !studyMeanings
    ? json('data/meanings.json').then(table => { studyMeanings = table; return table; }).catch(() => null)
    : null;
  const phonetics = state.settings.phonetics !== false ? await json('data/widget-phonetics.json').catch(() => ({})) : {};
  const ipa = wordPhonetic(phonetics, word);
  const pronunciation = ipa ? `<p class="phonetic">/${esc(ipa)}/</p>` : '';
  const meaning = studyMeaning(word, fullMeaning ? studyMeanings : null);
  const reaction = art(`reaction-${chosen ? chosen.correct ? 'good' : 'wrong-matte' : 'ask'}`, 'quiz-reaction');
  let dock = '';
  let content;
  if (!quiz) {
    dock = `<div class="actions">${button('这些词我熟悉，直接测', 'card-quiz')}
      ${button('记好了', 'card-next', 'paper-arrow', 'btn primary')}</div>`;
    content = `${lessonArt(wordCardArt(word))}
      <div class="lesson-card-text"><div class="practice-term"><h1 lang="en">${esc(word.term)}</h1>${pronunciation}</div>
      <div class="lesson-word-notes"><p class="meaning">${esc(meaning)}</p>
        ${button('听发音', 'lesson-audio/term', 'paper-speaker', 'btn practice-listen')}</div>
      ${sentence ? `<blockquote><p lang="en">${esc(sentence.text)}</p><small>${esc(sentence.translation)}</small>
        ${button('听例句', `lesson-audio/${sentence.type}`, 'paper-speaker', 'btn practice-listen')}</blockquote>` : ''}</div>`;
  } else {
    const answered = Boolean(chosen);
    const context = word.context || word.example?.replace(new RegExp(`\\b${word.term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i'), '____');
    const spelling = mode === 'spell' || mode === 'dictation';
    const listening = mode === 'listen' || mode === 'dictation';
    const flip = mode === 'flip' || (mode === 'context' && !context);
    const options = !spelling && !flip ? word.questionOptions || await lessonOptions(lesson, word, mode) : [];
    const selection = chosen || lesson;
    const selectedOption = answered ? answerSelection(chosen) : lesson.selection;
    const optionsView = options.map((option, i) => {
      const optionID = word.questionOptionRefs?.[i]?.id;
      const answer = (mode === 'context' ? word.term : word.meaning)?.trim();
      const selected = selection.selectionID != null ? selection.selectionID === optionID : selectedOption === option;
      const correct = optionID != null ? optionID === word.id : option.trim() === answer;
      const style = !answered ? '' : correct ? 'right' : selected ? 'wrong' : '';
      const letter = String.fromCharCode(65 + i);
      return `<button type="button" data-action="answer/${i}" data-value="${esc(option)}" class="option ${style}"
        aria-pressed="${selected}" ${answered ? 'disabled' : ''}>
        <span class="option-top" aria-hidden="true"><b>${letter}</b><i class="option-mark"></i></span><strong>${esc(option)}</strong></button>`;
    }).join('');
    const prompt = listening ? `<div class="quiz-prompt-copy"><div class="actions">
      <button type="button" data-action="lesson-audio/term" class="btn practice-listen practice-replay">${voiceWave}再听一次</button>
      ${mode === 'listen' ? '<button type="button" data-action="show-listen-term" aria-expanded="false" aria-controls="listen-term" class="btn practice-show-term">显示英文</button>' : ''}
      </div>${mode === 'listen' ? `<div id="listen-term" hidden><strong lang="en">${esc(word.term)}</strong>${pronunciation}</div>` : ''}</div>`
      : `<div class="quiz-prompt-copy"><h1 lang="${spelling ? 'zh-CN' : 'en'}">${esc(mode === 'context' && context ? context
        : mode === 'meaning' || flip ? word.term : word.meaning)}</h1>
        ${mode === 'meaning' ? pronunciation : ''}
        ${mode === 'context' && context && word.translation ? `<p class="quiz-context-translation">${esc(word.translation)}</p>` : ''}</div>`;
    const next = button(answered && !chosen.correct ? '待会儿再试' : '继续', 'quiz-next', 'paper-arrow', 'btn primary');
    const unknown = `<button type="button" data-action="remember/no" aria-label="想不起来，看看答案" class="btn secondary">${icon('paper-bulb')}想不起来</button>`;
    if (answered) dock = `<div class="actions turn-dock">${next}</div>`;
    else if (!flip) dock = `<div class="actions check-dock">${unknown}${spelling
      ? `<button type="submit" form="spell-form" class="btn primary" ${hasSpelling(lesson.spelling) ? '' : 'disabled'}>${icon('paper-check')}检查</button>`
      : `<button type="button" class="btn primary" data-action="check-answer" ${lesson.selection == null ? 'disabled' : ''}>${icon('paper-check')}检查</button>`}</div>`;
    content = `<div class="quiz">
      ${!answered ? `<div class="quiz-question"><div class="quiz-question-copy">
        <h2 class="quiz-heading">${esc(heading)}</h2><div class="quiz-prompt">${reaction}${prompt}</div></div>
        <div class="quiz-answer-area">
          ${optionsView ? `<div class="quiz-reply${lesson.selection ? ' selected' : ''}" role="status">
            ${icon('paper-tray')}<span>${esc(lesson.selection || '选一张回给我')}</span></div>` : ''}
          ${spelling ? `<form id="spell-form" class="actions"><input name="answer" autocomplete="off" autocorrect="off" spellcheck="false"
            inputmode="none" autocapitalize="none" enterkeyhint="done" aria-label="拼写答案" placeholder="点字母拼词" required value="${esc(lesson.spelling)}"></form>
            ${letterTiles(word.term, lesson.spelling || '')}` : ''}
          ${flip ? (lesson.revealed ? `<p class="meaning">${esc(word.meaning)}</p><div class="actions">
            ${button('想不起来', 'remember/no', 'x')}${button('记起来了', 'remember/yes', 'check', 'btn primary')}</div>`
            : button('翻看释义', 'reveal', 'rotate-ccw')) : ''}
          ${optionsView ? `<div class="options">${optionsView}</div>` : ''}
        </div></div>` : ''}
      ${answered ? `<div class="feedback ${chosen.correct ? 'right' : 'wrong'}">
        ${reaction}<div>
        <strong class="feedback-result">${icon(chosen.correct ? 'check' : 'rotate-ccw')}<span>${chosen.correct ? '记起来了！' : '本轮会再练一次'}</span></strong>
        <div class="feedback-term"><h2 lang="en">${esc(word.term)}</h2>${pronunciation}</div>
        <p class="feedback-meaning">${esc(meaning)}</p>
          ${chosen.correct && lesson.streak >= 3 ? `<p class="feedback-streak">连续答对 ${lesson.streak} 道题</p>` : ''}
          ${!chosen.correct ? `<p class="feedback-given">刚才的回答 · ${esc(chosen.value || '想不起来')}</p>` : ''}
          ${button('听单词', 'lesson-audio/term', 'paper-speaker', 'btn practice-listen')}</div></div>
        ${sentence ? `<section class="quiz-example">${lessonArt(sentence.art)}
          <blockquote><p lang="en">${esc(sentence.text)}</p><small>${esc(sentence.translation)}</small>
          ${button('听例句', `lesson-audio/${sentence.type}`, 'paper-speaker', 'btn practice-listen')}</blockquote></section>` : ''}
        ${!chosen.correct && optionsView ? `<details class="quiz-options-review"><summary>查看本题选项${icon('paper-down')}</summary>
          <div class="options">${optionsView}</div></details>` : ''}
        ` : ''}</div>`;
  }
  const count = lesson.wordCount ?? lesson.queue.length - Object.keys(lesson.attempts).length;
  const pendingCards = !quiz && word.questionKind === 'learn'
    ? lesson.queue.slice(lesson.position).filter(step => step.questionKind === 'learn').length
    : 0;
  const progress = quiz ? total : pendingCards ? count - pendingCards : lesson.position;
  const holes = Math.max(1, Math.min(5, count));
  const strip = Array.from({ length: holes }, (_, i) => {
    const fill = Math.min(1, Math.max(0, progress * holes / Math.max(1, count) - i));
    return `<i${fill === 1 ? ' class="punched"' : ''} style="--fill:${fill * 100}%"></i>`;
  }).join('');
  const back = lesson.returnTo || (lesson.station || lesson.dailyReview ? 'map' : 'review');
  const markup = `<div class="portrait-lesson${dock ? ' has-dock' : ''}">
    <header class="practice-header">
      <div class="practice-bar">${glassBack(back, lesson.returnTo ? '返回随身词册' : back === 'map' ? '返回地图' : '返回复习', 'practice-back')}<strong>${esc(lesson.title || '今日重逢')}</strong></div>
      <div class="practice-progress"><span aria-hidden="true">${strip}</span><strong>${quiz ? '回忆' : '认词'} ${quiz ? progress : progress + 1}/${count}</strong></div>
    </header>
    <div class="lesson-body"><article class="${quiz ? 'quiz-frame' : 'lesson-card'}">${content}</article></div>
    ${dock ? `<footer class="practice-dock ${quiz ? '' : 'learn-dock'}">${dock}</footer>` : ''}</div>`;
  return {
    markup,
    setupMeaning: pendingMeaning && (root => {
      const field = root.querySelector('.lesson-body > article:first-child :is(.lesson-word-notes .meaning, .feedback-meaning)');
      if (!field) return;
      pendingMeaning.then(table => {
        if (!table || !field.isConnected) return;
        const expanded = studyMeaning(word, table);
        if (expanded !== meaning) field.textContent = expanded;
      });
    })
  };
}

export function revealListenTerm(term) {
  if (!term || term.hidden || !term.isConnected || document.hidden || state.settings.reduceMotion) return;
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  if (reducedMotion.matches) return;
  let frame;
  let started;
  let stopped = false;

  function stop() {
    if (stopped) return;
    stopped = true;
    cancelAnimationFrame(frame);
    reducedMotion.removeEventListener('change', stop);
    term.style.removeProperty('opacity');
  }

  function draw(now) {
    if (term.hidden || !term.isConnected || document.hidden || state.settings.reduceMotion) return stop();
    const time = Math.trunc(now);
    started ??= time;
    const elapsed = time - started;
    if (elapsed >= 160) return stop();
    // ViewPropertyAnimator uses integer milliseconds and the Android float cosine curve.
    const float = Math.fround;
    const progress = float(elapsed / 160);
    term.style.opacity = String(float(float(Math.cos(float(progress + 1) * Math.PI) / 2) + .5));
    frame = requestAnimationFrame(draw);
  }

  term.style.opacity = '0';
  reducedMotion.addEventListener('change', stop);
  frame = requestAnimationFrame(draw);
  return stop;
}

function letterTiles(term, spelling) {
  // The APK's TreeSet<Character> sorts UTF-16 units, including surrogate halves.
  const letters = new Set(term.split(''));
  const count = letters.size + 2;
  for (const letter of 'etaoinshrdlucmfwypvbgkjqxz') {
    letters.add(letter);
    if (letters.size === count) break;
  }
  return `<div class="letter-header"><strong>${icon('paper-mail')} 字母邮票</strong>
    <button type="button" class="btn practice-show-term" data-action="letter-keyboard" aria-label="使用系统键盘">键盘</button>
    <button type="button" class="btn letter-undo" data-action="letter-delete" aria-label="撤回一个字母" ${spelling ? '' : 'disabled'}>⌫</button></div>
    <div class="letter-tiles">${[...letters].sort().map(letter =>
      `<button type="button" data-action="letter" data-letter-unit="${letter.charCodeAt(0)}" aria-label="${letter === ' ' ? '空格' : `字母 ${esc(letter)}`}">${letter === ' ' ? '␣' : esc(letter)}</button>`).join('')}</div>`;
}

export function layoutLetterStamps(grid) {
  if (!grid) return () => {};
  const buttons = [...grid.querySelectorAll('button')];
  const header = grid.previousElementSibling;
  let signature;
  let stopped = false;

  function layout() {
    if (stopped) return;
    if (!grid.isConnected) return stop();
    const bounds = grid.getBoundingClientRect();
    if (!bounds.width) return;
    const density = devicePixelRatio || 1;
    const columns = getComputedStyle(grid).gridTemplateColumns.split(' ').length;
    const width = Math.round((bounds.width + 6) * density);
    const next = `${width}/${density}/${columns}`;
    if (signature === next) return;
    signature = next;
    const dp = value => Math.round(value * density);
    const margin = dp(3);
    const height = dp(46);
    const focused = grid.contains(document.activeElement) ? document.activeElement : null;
    grid.style.setProperty('--stamp-height', `${height / density}px`);
    grid.style.setProperty('--stamp-border-width', `${dp(1) / density}px`);
    grid.style.setProperty('--stamp-radius', `${dp(12) / density}px`);
    grid.style.setProperty('--stamp-vpad', `${dp(7) / density}px`);
    grid.style.setProperty('--stamp-hpad', `${dp(4) / density}px`);
    header.style.setProperty('--stamp-height', `${height / density}px`);
    header.style.setProperty('--stamp-undo-width', `${dp(50) / density}px`);
    header.style.setProperty('--stamp-control-radius', `${dp(18) / density}px`);
    header.style.setProperty('--stamp-control-hpad', `${dp(14) / density}px`);
    header.style.setProperty('--stamp-control-vpad', `${dp(7) / density}px`);
    const rows = document.createDocumentFragment();
    for (let start = 0; start < buttons.length; start += columns) {
      const count = Math.min(columns, buttons.length - start);
      const row = document.createElement('div');
      row.className = 'letter-row';
      row.style.height = `${(height + 2 * margin) / density}px`;
      let remaining = width - 2 * margin * count;
      let left = 0;
      for (let column = 0; column < columns; column++) {
        // Android distributes integer pixels after subtracting only real button margins.
        const share = Math.trunc(Math.fround(remaining / (columns - column)));
        remaining -= share;
        const real = column < count;
        const cell = real ? buttons[start + column] : document.createElement('span');
        if (!real) {
          cell.className = 'letter-spacer';
          cell.setAttribute('aria-hidden', 'true');
        }
        Object.assign(cell.style, {
          left: `${(left + (real ? margin : 0)) / density}px`,
          top: `${(real ? margin : 0) / density}px`, width: `${share / density}px`
        });
        row.append(cell);
        left += share + (real ? 2 * margin : 0);
      }
      rows.append(row);
    }
    grid.replaceChildren(rows);
    focused?.focus({ preventScroll: true });
  }

  function stop() {
    if (stopped) return;
    stopped = true;
    observer?.disconnect();
    window.removeEventListener('resize', layout);
    buttons.length = 0;
  }

  const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(layout);
  observer?.observe(grid);
  window.addEventListener('resize', layout);
  layout();
  return stop;
}

export function hasSpelling(value) {
  return /[^\x00-\x20]/.test(value ?? '');
}

function acceptsSpelling(value, word) {
  const input = String(value ?? '').replace(/^[\x00-\x20]+|[\x00-\x20]+$/g, '')
    .replace(/\u2019/g, "'").replace(/[ \t\n\v\f\r]+/g, ' ');
  if (word.caseSensitiveSpelling) return input === word.term;
  const spellings = Array.isArray(word.spellings) ? word.spellings : [];
  // Java's case-insensitive comparison also groups the dotted and dotless I.
  const foldedInput = input.replace(/[\u0130\u0131]/g, 'i');
  return [word.term.replace(/\u2019/g, "'"), ...spellings].some(answer => {
    if (answer.length !== input.length) return false;
    const pattern = answer.replace(/[\u0130\u0131]/g, 'i').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`^${pattern}$`, 'iu').test(foldedInput);
  });
}

function missedLight(lesson, key) {
  return lesson.auditKeys?.includes(key) ? 'yellow' : 'red';
}

export function answerSelection(answer) {
  return answer.selection === undefined ? answer.value : answer.selection;
}

export function grade(value, direct) {
  const lesson = state.resume;
  const word = lesson.queue[lesson.position];
  if (lesson.answer || !word) return;
  const mode = answerMode(lesson, word);
  const written = mode === 'spell' || mode === 'dictation';
  const selectedID = lesson.selectionID;
  const correctChoice = selectedID != null ? selectedID === word.id
    : String(value ?? '').trim() === (mode === 'context' ? word.term : word.meaning ?? '').trim();
  const correct = direct ?? (written ? acceptsSpelling(value, word)
    : correctChoice);
  lesson.answer = { value, correct };
  if (!written) {
    lesson.answer.selection = direct == null ? lesson.selection ?? null : null;
    if (direct == null && selectedID != null) lesson.answer.selectionID = selectedID;
  }
  if (!lesson.answer.correct && lesson.wordCount != null) {
    const key = wordKey(word.book, word.id);
    lesson.attempts[key] = 1;
    markMissedAnswer(word, word.book, { light: missedLight(lesson, key) });
  }
  lesson.streakBeforeAnswer = lesson.streak || 0;
  lesson.streak = lesson.answer.correct ? (lesson.streak || 0) + 1 : 0;
  delete lesson.selection;
  delete lesson.selectionID;
  save();
  return lesson.answer;
}

async function studyPicture(lesson, word) {
  const firstResolved = !lesson.priorResolved && !Object.keys(lesson.results).length;
  let candidates = firstResolved ? lesson.queue : [word];
  if (firstResolved && lesson.receiptWords) {
    const queuedWords = new Map(lesson.queue.map(item => [wordKey(item.book, item.id), item]));
    candidates = lesson.receiptWords.map(item => queuedWords.get(wordKey(item.book, item.id)));
  }
  const illustration = await wordIllustrations(state.pictures, { allowUnknown: false });
  const picture = candidates.find(candidate => {
    const key = illustration(candidate);
    return key && key !== 'jacket-custom';
  });
  return picture && (picture.sourceId || picture.id);
}

function finishWord(lesson, word, correct, picture) {
  const key = wordKey(word.book, word.id);
  lesson.results[key] = correct;
  state.festivalRemainder = (state.festivalRemainder + 1) % 25;
  if (state.festivalRemainder === 0) {
    lesson.earnedFestival = true;
    lesson.festivalPlayed = false;
    delete lesson.celebrated;
  }
  const previous = familiarity(word);
  const day = dateKey();
  const term = familiarityKey(word);
  const reviewed = reviewedToday();
  const passedToday = reviewed.has(term) || previous?.lastPassDay === day;
  const needsReviewPass = lesson.wordCount != null
    ? !previous?.lastPassDay || previous.lastPassDay === day
    : previous?.light === 'red' || passedToday;
  const audit = lesson.auditKeys?.includes(key);
  const missed = !correct || (lesson.type !== 'review' && lesson.attempts[key]);
  const legacyStationRound = lesson.modern === false && lesson.type !== 'review';
  const needsReview = legacyStationRound || (lesson.type === 'review' && needsReviewPass);
  const light = missed ? missedLight(lesson, key)
    : needsReview && !audit ? 'yellow' : 'blue';
  const reviewPass = lesson.type === 'review' && correct && light === 'yellow';
  const dueInDays = legacyStationRound && !missed && light === 'yellow' ? 3 : undefined;
  const record = mark(word, word.book, light, { studied: true, reviewPass, dueInDays });
  if (missed) record.legacyCard.difficult = true;
  if (picture && !state.firstStudyWords[day]) state.firstStudyWords[day] = picture;
  if (lesson.type === 'review' && (correct || lesson.wordCount != null)) {
    if (correct && light === 'blue' && lesson.wordCount == null) record.lastPassDay = day;
    reviewed.add(term);
    state.reviewed[day] = [...reviewed];
  }
}

function finishLesson(lesson) {
  const day = dateKey();
  lesson.finishedOn = day;
  if (state.hasSettled && state.firstStudyWords[day] && !Object.hasOwn(state.checkInPictures, day)) {
    state.checkInPictures[day] = state.firstStudyWords[day];
  }
  state.hasSettled = true;
}

export function reconcileLesson(lesson) {
  if (!lesson || lesson.finishedOn || lesson.wordCount == null) return lesson;
  const applyDailyReviewLimit = lesson.dailyReview && lesson.applyDailyReviewLimit !== false;
  const done = applyDailyReviewLimit ? reviewedToday() : new Set();
  const remaining = state.settings.goal - done.size;
  const seen = new Set();
  const dropped = new Set();
  const retired = new Set(state.androidCustom?.retired.map(word => word.id));
  let accepted = 0;
  for (const word of lesson.queue.slice(lesson.position)) {
    const key = wordKey(word.book, word.id);
    if (seen.has(key)) continue;
    seen.add(key);
    const removed = state.bookChanges[word.book]?.removed.includes(word.id) ||
      (word.book === 'custom' && retired.has(word.sourceId || word.id));
    const reviewed = applyDailyReviewLimit && (done.has(familiarityKey(word)) || accepted >= remaining);
    const record = familiarity(word);
    const audit = lesson.type === 'review' && lesson.auditKeys?.includes(key) &&
      state.settings.auditBlue === true && !record?.manuallyMastered;
    const mastered = (lesson.dailyReview || lesson.station) && record?.light === 'blue' && !audit;
    const origin = record?.origin || record?.book;
    const studiedElsewhere = lesson.station && lesson.stationPractice === false &&
      origin && origin !== lesson.book && !record.previewOnly;
    if (removed || reviewed || mastered || studiedElsewhere) dropped.add(key);
    else accepted++;
  }
  const current = lesson.queue[lesson.position];
  if (!dropped.size && current) return lesson;
  const keep = word => !dropped.has(wordKey(word.book, word.id));
  const queue = lesson.queue.filter(keep);
  const position = lesson.queue.slice(0, lesson.position).filter(keep).length;
  const resolved = (lesson.priorResolved || 0) + Object.keys(lesson.results).length;
  const updated = { ...lesson, queue, position, wordCount: Math.max(resolved, lesson.wordCount - dropped.size) };
  if (lesson.receiptWords) updated.receiptWords = lesson.receiptWords.filter(keep);
  if (lesson.auditKeys) updated.auditKeys = lesson.auditKeys.filter(key => !dropped.has(key));
  updated.attempts = Object.fromEntries(Object.entries(lesson.attempts).filter(([key]) => !dropped.has(key)));
  if (current && !keep(current)) {
    if (lesson.streakBeforeAnswer != null) updated.streak = lesson.streakBeforeAnswer;
    for (const field of ['answer', 'selection', 'selectionID', 'spelling', 'revealed', 'streakBeforeAnswer']) delete updated[field];
  }
  if (lesson.queue.some(word => word.questionKind === 'learn')) {
    updated.phase = queue[position]?.questionKind === 'learn' ? 'card' : 'quiz';
  } else if (lesson.phase === 'card') {
    const cards = lesson.recognized ?? lesson.queue.length;
    updated.recognized = lesson.queue.slice(0, cards).filter(keep).length;
    if (position >= updated.recognized) {
      updated.queue = recallQueue(queue);
      updated.phase = 'quiz';
      updated.position = 0;
    }
  }
  if (!updated.queue[updated.position]) {
    if (!lesson.dailyReview || !resolved) return null;
    finishLesson(updated);
  }
  return updated;
}

async function advance(lesson, correct) {
  const { position, answer } = lesson;
  const word = lesson.queue[position];
  const key = wordKey(word.book, word.id);
  const resolves = lesson.wordCount == null || (correct &&
    !lesson.queue.slice(position + 1).some(next => wordKey(next.book, next.id) === key));
  let retry;
  if (lesson.wordCount != null && !correct) {
    const { questionOptions, questionOptionRefs, ...source } = word;
    const written = ['spell', 'dictation'].includes(source.questionKind);
    retry = { ...source, questionKind: written ? 'listen' : 'spell', questionRetry: true };
    if (written) retry = await resolveQuestion(lesson, retry, state) ?? retry;
  }
  let picture;
  if (resolves && !state.firstStudyWords[dateKey()]) {
    picture = await studyPicture(lesson, word);
  }
  if (state.resume !== lesson || lesson.position !== position || lesson.answer !== answer) return;
  if (lesson.wordCount != null) {
    if (retry) {
      markMissedAnswer(word, word.book, { advanced: true, light: missedLight(lesson, key) });
      lesson.queue.push(retry);
    }
    if (resolves) finishWord(lesson, word, !lesson.attempts[key], picture);
  } else {
    finishWord(lesson, word, correct, picture);
    if (!correct && !lesson.attempts[key]) {
      lesson.attempts[key] = 1;
      lesson.queue.push(word);
    }
  }
  lesson.position++;
  lesson.answer = null;
  delete lesson.spelling;
  delete lesson.streakBeforeAnswer;
  lesson.revealed = false;
  lesson.phase = lesson.queue[lesson.position]?.questionKind === 'learn' ? 'card' : 'quiz';
  if (lesson.position === lesson.queue.length) finishLesson(lesson);
  save();
}

export function nextCard() {
  const lesson = state.resume;
  if (lesson?.phase !== 'card') return;
  const word = lesson.queue[lesson.position];
  if (word) encounter(word, word.book || lesson.book);
  lesson.position++;
  if (word?.questionKind === 'learn') {
    lesson.phase = lesson.queue[lesson.position]?.questionKind === 'learn' ? 'card' : 'quiz';
  } else if (lesson.position >= lesson.queue.length) return enterQuiz();
  save();
}

export function enterQuiz() {
  const lesson = state.resume;
  if (lesson?.phase !== 'card') return;
  const word = lesson.queue[lesson.position];
  if (word) encounter(word, word.book || lesson.book);
  if (word?.questionKind === 'learn') {
    while (lesson.queue[lesson.position]?.questionKind === 'learn') lesson.position++;
  } else {
    if (lesson.wordCount != null) lesson.queue = recallQueue(lesson.queue);
    lesson.position = 0;
  }
  lesson.phase = 'quiz';
  save();
}

export function nextQuestion() {
  if (state.resume?.answer) return advance(state.resume, state.resume.answer.correct);
}

export function dailyReviewWords(words, book, { includeReviewed = false } = {}) {
  const done = reviewedToday();
  const remaining = Math.max(0, state.settings.goal - done.size);
  const seen = includeReviewed ? new Set() : done;
  const eligible = [];
  for (const word of words) {
    if (eligible.length >= remaining) break;
    const term = familiarityKey(word);
    if (seen.has(term) || familiarity(word, word.book || book)?.light === 'blue') continue;
    seen.add(term);
    eligible.push(word);
  }
  return eligible;
}

export async function reviewView(words, book) {
  const bookmarks = bookmarkedTerms();
  const done = reviewedToday().size;
  const resume = state.resume?.dailyReview ? state.resume : state.pausedReview;
  const available = resume || dailyReviewWords(words).length > 0;
  const phonetics = words.length && state.settings.phonetics !== false
    ? await json('data/widget-phonetics.json').catch(() => ({})) : {};
  return `<section class="review-paper">
    <header class="check-in-header">${glassBack('map')}<h1>复习模式</h1></header>
    <div class="review-paper-summary">
      <section class="station-paper-banner review-paper-banner">
        ${art(words[0]?.art || `jacket-${book.id}`)}
        <div><h2>今日重逢</h2><p>${words.length} 个待复习词</p></div>
      </section>
      <div class="review-paper-count">${button(`每天 ${state.settings.goal} 词`, 'review-goal', 'chevron-right', 'review-goal')}
        <span>已复习 ${done} 词</span></div>
    </div>
    <div class="review-paper-list">
      <div class="review-paper-words">${words.map(word => {
        const id = `${word.book}/${enc(word.id)}`;
        const ipa = wordPhonetic(phonetics, word);
        const saved = bookmarks.has(familiarityKey(word));
        return `<article class="station-paper-word">
          ${lightPicker(word, word.book, word.light, true)}
          <button type="button" class="station-paper-term" data-action="word/${esc(id)}" aria-label="${esc(`查看 ${word.term}`)}">
            <span><strong lang="en">${esc(word.term)}</strong>${ipa ? `<small lang="en">/${esc(ipa)}/</small>` : ''}</span>
            <span>${esc(word.meaning)}</span>
          </button>
          ${paperBookmark(`save/${id}`, saved)}
        </article>`;
      }).join('')}</div>
      <p class="review-paper-empty"${words.length ? ' hidden' : ''}>今天的复习已收好</p>
    </div>
    <footer class="station-paper-dock"><button type="button" data-action="review-start" ${available ? '' : 'disabled'}>开始复习</button></footer>
  </section>`;
}
