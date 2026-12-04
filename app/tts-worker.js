import { WASI, File, OpenFile, ConsoleStdout, PreopenDirectory } from '../assets/tts/wasi/index.js';
import { kittenVoice } from './kitten-voice.js';

let flite;
let latest;

async function backupVoice(text, voice) {
  flite ||= fetch(new URL('../assets/tts/flite.wasm', import.meta.url))
    .then(result => result.arrayBuffer()).then(bytes => WebAssembly.compile(bytes)).catch(error => {
      flite = null;
      throw error;
    });
  const destination = new File(new Uint8Array());
  const root = new PreopenDirectory('/', [['output.wav', destination]]);
  const quiet = new ConsoleStdout(() => {});
  const fd = [new OpenFile(new File(new Uint8Array())), quiet, quiet, root];
  const line = text.normalize('NFKD').replace(/[\u2018\u2019]/g, "'").replace(/\p{M}+/gu, '');
  const wasi = new WASI(['flite', '-voice', voice, '-t', line, '/output.wav'], [], fd);
  const instance = await WebAssembly.instantiate(await flite, { wasi_snapshot_preview1: wasi.wasiImport });
  wasi.start(instance);
  return destination.data;
}

self.onmessage = async ({ data: { text, voice, id, sourceID, term } }) => {
  latest = id;
  if (!text) return;
  try {
    let bytes = voice === 'slt' ? await kittenVoice(text, sourceID, term, () => latest === id).catch(() => null) : null;
    if (latest !== id) return;
    bytes ||= await backupVoice(text, voice);
    if (latest === id && bytes.length > 44) {
      self.postMessage({ id, bytes }, [bytes.buffer]);
    } else if (latest === id) self.postMessage({ id });
  } catch {
    self.postMessage({ id });
  }
};
