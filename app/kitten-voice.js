const assets = new URL('../assets/tts/kitten/', import.meta.url);
export const kittenVoiceFiles = [
  'lines.bin', 'bella.bin', 'model-0.bin', 'model-1.bin', 'model-2.bin', 'model-3.bin',
  'runtime/ort.wasm.min.js', 'runtime/ort-wasm-simd-threaded.js', 'runtime/ort-wasm-simd-threaded.wasm'
].map(name => `assets/tts/kitten/${name}`);

let pronunciations;
let engine;
const clips = new Map();
let clipBytes = 0;
const maxClipBytes = 4 * 1024 * 1024;

async function read(name) {
  const response = await fetch(new URL(name, assets));
  if (!response.ok) throw new Error(`Missing voice asset ${name}`);
  return response.arrayBuffer();
}

async function loadPronunciations() {
  const bytes = await read('lines.bin');
  const view = new DataView(bytes);
  const text = new TextDecoder();
  const count = view.getUint32(0);
  const lines = new Map();
  let offset = 8;
  const field = () => {
    const length = view.getUint16(offset);
    offset += 2;
    const result = new Uint8Array(bytes, offset, length);
    offset += length;
    return result;
  };
  for (let index = 0; index < count; index++) lines.set(text.decode(field()), field());
  return lines;
}

async function loadEngine() {
  const ort = await import('../assets/tts/kitten/runtime/ort.wasm.min.js');
  ort.env.wasm.numThreads = 1;
  ort.env.wasm.wasmPaths = {
    mjs: new URL('runtime/ort-wasm-simd-threaded.js', assets),
    wasm: new URL('runtime/ort-wasm-simd-threaded.wasm', assets)
  };
  const model = new Uint8Array(78_268_016);
  const styles = new Float32Array(await read('bella.bin'));
  for (let part = 0; part < 4; part++) {
    const offset = part * 20_000_000;
    const bytes = await read(`model-${part}.bin`);
    if (bytes.byteLength !== Math.min(20_000_000, model.length - offset)) throw new Error('Incomplete Kitten model');
    model.set(new Uint8Array(bytes), offset);
  }
  const session = await ort.InferenceSession.create(model, { executionProviders: ['wasm'] });
  return { ort, session, styles };
}

function wav(samples) {
  let peak = 0;
  let last = 0;
  for (let index = 0; index < samples.length; index++) {
    const amplitude = Math.abs(samples[index]);
    peak = Math.max(peak, amplitude);
    if (amplitude > Math.fround(0.001)) last = index + 1;
  }
  if (peak <= Math.fround(0.001)) throw new Error('Empty Kitten audio');
  const count = Math.min(samples.length, last + 1800);
  const bytes = new Uint8Array(44 + count * 2);
  const view = new DataView(bytes.buffer);
  view.setUint32(0, 0x52494646);
  view.setUint32(4, bytes.length - 8, true);
  view.setUint32(8, 0x57415645);
  view.setUint32(12, 0x666d7420);
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, 24000, true);
  view.setUint32(28, 48000, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  view.setUint32(36, 0x64617461);
  view.setUint32(40, bytes.length - 44, true);
  const gain = Math.fround(29500 / Math.max(peak, Math.fround(0.15)));
  for (let index = 0; index < count; index++) {
    view.setInt16(44 + index * 2, Math.fround(samples[index] * gain), true);
  }
  return bytes;
}

export async function kittenVoice(text, sourceID, term, isCurrent) {
  pronunciations ||= loadPronunciations().catch(error => {
    pronunciations = null;
    throw error;
  });
  const lines = await pronunciations;
  const termKey = `${sourceID}|${text}`;
  const key = term && lines.has(termKey) ? termKey : text;
  const tokens = lines.get(key);
  if (!tokens || !isCurrent()) return null;
  const cached = clips.get(key);
  if (cached) {
    clips.delete(key);
    clips.set(key, cached);
    return cached.slice();
  }
  engine ||= loadEngine().catch(error => {
    engine = null;
    throw error;
  });
  const { ort, session, styles } = await engine;
  if (!isCurrent()) return null;
  const ids = new BigInt64Array(tokens.length + 2);
  for (let index = 0; index < tokens.length; index++) ids[index + 1] = BigInt(tokens[index]);
  const offset = Math.min(text.length, 399) * 256;
  const inputs = {
    input_ids: new ort.Tensor('int64', ids, [1, ids.length]),
    style: new ort.Tensor('float32', styles.subarray(offset, offset + 256), [1, 256]),
    speed: new ort.Tensor('float32', [term ? 0.9 : 1], [1])
  };
  const output = await session.run(inputs);
  const audio = output[session.outputNames[0]];
  try {
    const bytes = wav(audio.data);
    if (bytes.byteLength > maxClipBytes || clips.has(key)) return bytes;
    while (clipBytes + bytes.byteLength > maxClipBytes) {
      const oldest = clips.keys().next().value;
      clipBytes -= clips.get(oldest).byteLength;
      clips.delete(oldest);
    }
    clips.set(key, bytes);
    clipBytes += bytes.byteLength;
    return bytes.slice();
  } finally {
    audio.dispose();
  }
}
