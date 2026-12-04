import { state } from './store.js';
import { media, url } from './data.js';
import { toast } from './ui.js';

const player = new Audio();
let generation = 0;
let objectURL;
let worker;
let pending = new Map();

export function stopAudio() {
  generation++;
  player.pause();
  if (objectURL) URL.revokeObjectURL(objectURL);
  objectURL = null;
  speechSynthesis?.cancel();
}

async function synthesis(text, id) {
  if (!('Worker' in window) || !('WebAssembly' in window)) return null;
  if (!worker) {
    worker = new Worker(new URL('./tts-worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }) => pending.get(data.id)?.(data.bytes);
    worker.onerror = () => {
      worker.terminate();
      worker = null;
      [...pending.values()].forEach(resolve => resolve());
    };
  }
  const voice = { us: 'slt', uk: 'awb', male: 'rms' }[state.settings.voice || 'us'];
  return new Promise(resolve => {
    const timeout = setTimeout(() => end(), 30000);
    function end(bytes) {
      clearTimeout(timeout);
      pending.delete(id);
      resolve(bytes ? new Blob([bytes], { type: 'audio/wav' }) : null);
    }
    pending.set(id, end);
    worker.postMessage({ text, voice, id });
  });
}

async function playBlob(blob) {
  objectURL = URL.createObjectURL(blob);
  player.src = objectURL;
  player.playbackRate = Number(state.settings.rate) || 1;
  await player.play();
}

export async function speak(word, type = 'term', automatic = false) {
  stopAudio();
  const id = generation;
  const text = word[type] || word.term;
  if (!text) return;
  let blob;
  if (!state.settings.voice || state.settings.voice === 'us') {
    blob = await media('Audio', `${word.sourceId || word.id}-${type}`).catch(() => null);
  }
  if (id !== generation) return;
  if (!blob) blob = await synthesis(text, id).catch(() => null);
  if (id !== generation) return;
  if (blob) {
    try {
      await playBlob(blob);
      return;
    } catch {
      if (id !== generation) return;
    }
  }
  const synth = window.speechSynthesis;
  const voices = synth?.getVoices().filter(voice => voice.localService && /^en\b/i.test(voice.lang)) || [];
  if (voices.length) {
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.voice = voices.find(voice => voice.lang === (state.settings.voice === 'uk' ? 'en-GB' : 'en-US')) || voices[0];
    utterance.rate = Number(state.settings.rate) || 1;
    synth.speak(utterance);
  } else if (!automatic) {
    toast('这段发音暂时无法播放');
  }
}

export function voiceSample(name) {
  stopAudio();
  player.src = url(`assets/VoiceSamples/${name}.m4a`);
  player.playbackRate = Number(state.settings.rate) || 1;
  player.play().catch(() => toast('这段发音暂时无法播放'));
}
