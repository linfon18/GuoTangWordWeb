import { WASI, File, OpenFile, ConsoleStdout, PreopenDirectory } from '../assets/tts/wasi/index.js';

const module = fetch(new URL('../assets/tts/flite.wasm', import.meta.url))
  .then(result => result.arrayBuffer()).then(bytes => WebAssembly.compile(bytes));

self.onmessage = async ({ data: { text, voice, id } }) => {
  try {
    const destination = new File(new Uint8Array());
    const root = new PreopenDirectory('/', [['output.wav', destination]]);
    const quiet = new ConsoleStdout(() => {});
    const fd = [new OpenFile(new File(new Uint8Array())), quiet, quiet, root];
    const wasi = new WASI(['flite', '-voice', voice, '-t', text, '/output.wav'], [], fd);
    const instance = await WebAssembly.instantiate(await module, { wasi_snapshot_preview1: wasi.wasiImport });
    wasi.start(instance);
    const bytes = destination.data;
    if (bytes.length < 44) throw new Error('Empty audio');
    self.postMessage({ id, bytes }, [bytes.buffer]);
  } catch {
    self.postMessage({ id });
  }
};
