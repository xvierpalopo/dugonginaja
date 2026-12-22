import { miniOrt, type MiniInferenceSession, type MiniTensor } from './mini-ort';

/** Lightweight pure-TypeScript ONNX runtime API matching the subset used by our models. */
export type Ort = typeof miniOrt;
export type OrtSession = MiniInferenceSession;
export type OrtTensor = MiniTensor;

/**
 * Returns the built-in pure-TypeScript ONNX executor (`mini-ort.ts`), eliminating the
 * 14.85 MB `ort-wasm-simd-threaded.wasm` download while running the exact same `.onnx` files.
 */
export function loadOrt(): Promise<Ort> {
  return Promise.resolve(miniOrt);
}
