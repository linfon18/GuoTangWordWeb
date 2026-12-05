import { state } from './store.js';
import { media, url } from './data.js';
import { toast } from './ui.js';

const player = new Audio();
let generation = 0;
let objectURL;
let onPlaybackChange;
let sampleDownload;
let worker;
let workerIdle;
const pending = new Map();
let effectsContext;
let cueGeneration = 0;
const effects = new Map();
const effectLoads = new Map();
const waitingCues = new Map();
const effectSources = new Set();

function releasePlayer() {
  player.onended = null;
  player.onerror = null;
  if (player.hasAttribute('src')) {
    player.pause();
    player.removeAttribute('src');
    player.load();
  }
  if (objectURL) URL.revokeObjectURL(objectURL);
  objectURL = null;
}

export function stopAudio() {
  generation++;
  if (pending.size) {
    worker?.postMessage({ id: generation });
    for (const resolve of pending.values()) resolve();
  }
  sampleDownload?.abort();
  sampleDownload = null;
  releasePlayer();
  onPlaybackChange?.(false);
  onPlaybackChange = null;
  window.speechSynthesis?.cancel();
}

export function stopCues() {
  cueGeneration++;
  waitingCues.clear();
  for (const source of effectSources) {
    source.onended = null;
    source.stop();
    source.disconnect();
  }
  effectSources.clear();
}

export function playCue(name) {
  if (state.settings.effects === false || document.hidden) return;
  const Context = window.AudioContext || window.webkitAudioContext;
  if (!Context) return;
  const context = effectsContext ||= new Context();
  const request = {};
  const activeGeneration = cueGeneration;
  const started = performance.now();
  const ready = context.state === 'running' ? Promise.resolve() : context.resume();
  let sample = effects.get(name);
  const loading = !sample;
  if (loading) {
    if (!effectLoads.has(name)) {
      const load = fetch(url(`assets/Audio/${name}.wav`))
        .then(response => {
          if (!response.ok) throw new Error('Missing sound');
          return response.arrayBuffer();
        })
        .then(bytes => context.decodeAudioData(bytes))
        .then(buffer => {
          effects.set(name, buffer);
          return buffer;
        })
        .catch(() => null)
        .finally(() => effectLoads.delete(name));
      effectLoads.set(name, load);
    }
    waitingCues.set(name, request);
    sample = effectLoads.get(name);
  }
  Promise.all([ready, sample]).then(([, buffer]) => {
    if (loading && waitingCues.get(name) !== request) return;
    if (loading) waitingCues.delete(name);
    if (!buffer || activeGeneration !== cueGeneration || document.hidden ||
      state.settings.effects === false || performance.now() - started >= 250) return;
    if (effectSources.size >= 6) {
      const oldest = effectSources.values().next().value;
      oldest.stop();
      effectSources.delete(oldest);
    }
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.connect(context.destination);
    source.onended = () => {
      effectSources.delete(source);
      source.disconnect();
    };
    effectSources.add(source);
    source.start();
  }).catch(() => {
    if (waitingCues.get(name) === request) waitingCues.delete(name);
  });
}

export function tapFeedback() {
  if (state.settings.haptics !== false) navigator.vibrate?.(10);
}

function releaseWorker() {
  clearTimeout(workerIdle);
  worker?.terminate();
  worker = null;
  for (const resolve of pending.values()) resolve();
}

async function synthesis(text, id, sourceID, term) {
  if (!('Worker' in window) || !('WebAssembly' in window)) return null;
  if (!worker) {
    worker = new Worker(new URL('./tts-worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }) => pending.get(data.id)?.(data.bytes);
    worker.onerror = releaseWorker;
  }
  clearTimeout(workerIdle);
  workerIdle = setTimeout(releaseWorker, 120_000);
  const voice = { us: 'slt', uk: 'awb', male: 'rms' }[state.settings.voice || 'us'];
  return new Promise(resolve => {
    const timeout = setTimeout(() => end(), 30000);
    function end(bytes) {
      clearTimeout(timeout);
      pending.delete(id);
      resolve(bytes ? new Blob([bytes], { type: 'audio/wav' }) : null);
    }
    pending.set(id, end);
    worker.postMessage({ text, voice, id, sourceID, term });
  });
}

async function playBlob(blob) {
  objectURL = URL.createObjectURL(blob);
  player.src = objectURL;
  player.playbackRate = Number(state.settings.rate) || 1;
  await player.play();
}

export async function speak(word, type = 'term', automatic = false, onEnd, playbackChange) {
  stopAudio();
  const id = generation;
  onPlaybackChange = playbackChange;
  const complete = () => {
    if (id !== generation) return;
    releasePlayer();
    onPlaybackChange?.(false);
    onPlaybackChange = null;
    onEnd?.();
  };
  const text = word[type]?.trim();
  const sourceID = word.sourceId || word.id;
  const recordingType = type === 'review' && word.review === word.example ? 'example' : type;
  let blob;
  if (!state.settings.voice || state.settings.voice === 'us') {
    blob = await media('Audio', `${sourceID}-${recordingType}`).catch(() => null);
  }
  if (id !== generation) return;
  if (!blob && !text) return complete();
  if (!blob) blob = await synthesis(text, id, sourceID, type === 'term').catch(() => null);
  if (id !== generation) return;
  if (blob) {
    try {
      player.onended = complete;
      await playBlob(blob);
      if (id === generation) {
        player.onerror = complete;
        onPlaybackChange?.(true);
      }
      return;
    } catch {
      if (id !== generation) return;
      releasePlayer();
    }
  }
  if (!text) return complete();
  const synth = window.speechSynthesis;
  const voices = synth?.getVoices().filter(voice => voice.localService && /^en\b/i.test(voice.lang)) || [];
  if (voices.length) {
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.voice = voices.find(voice => voice.lang === (state.settings.voice === 'uk' ? 'en-GB' : 'en-US')) || voices[0];
    utterance.rate = Number(state.settings.rate) || 1;
    if (playbackChange) utterance.onstart = () => { if (id === generation) onPlaybackChange?.(true); };
    utterance.onend = complete;
    utterance.onerror = complete;
    synth.speak(utterance);
  } else {
    if (!automatic) toast('这段发音暂时无法播放');
    complete();
  }
}

export async function voiceSample(name, playbackChange) {
  stopAudio();
  const id = generation;
  const controller = new AbortController();
  sampleDownload = controller;
  onPlaybackChange = playbackChange;
  const complete = () => {
    if (id === generation) stopAudio();
  };
  playbackChange?.(true);
  try {
    const response = await fetch(url(`assets/VoiceSamples/${name}.m4a`), { signal: controller.signal });
    if (!response.ok) throw new Error('Missing voice sample');
    const blob = await response.blob();
    if (id !== generation) return;
    player.onended = complete;
    await playBlob(blob);
    if (id === generation) player.onerror = complete;
  } catch {
    if (id !== generation) return;
    complete();
    toast('这段发音暂时无法播放');
  } finally {
    if (sampleDownload === controller) sampleDownload = null;
  }
}
