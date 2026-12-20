import { cachedFetchArrayBuffer } from '../asset-cache';
import { ENGINE_ASSET_PATHS, resolveRuntimeUrl } from '../asset-url';

/** Same API surface as `onnxruntime-web`; the `/wasm` entry is just the CPU-only build of it. */
export type Ort = typeof import('onnxruntime-web');

/**
 * The only variant we ship: plain CPU WebAssembly (single thread, no SIMD-threads headers needed).
 * The default `onnxruntime-web` entry would pull the 29 MB `jsep` (WebGPU) binary even though we only use `wasm`.
 * scripts/copy-wasm-assets.mjs copies exactly these two files into public/ort/.
 */
export const ORT_WASM_PATH = ENGINE_ASSET_PATHS.ortWasm;

let ortPromise: Promise<Ort> | null = null;

/**
 * Loads and configures onnxruntime-web once per realm. Every ONNX consumer must go through here so they
 * share a single module instance (tensors from different bundles are not interchangeable).
 *
 * The .wasm is fetched through the shared asset cache and handed over as `wasmBinary`: one cache bucket,
 * and the (largest) download shows up in the progress tracker instead of being invisible inside ORT.
 */
export function loadOrt(): Promise<Ort> {
  if (!ortPromise) {
    ortPromise = (async () => {
      const [ort, wasmBinary] = await Promise.all([
        import('onnxruntime-web/wasm'),
        cachedFetchArrayBuffer(ORT_WASM_PATH),
      ]);
      // Single-threaded WASM so Vercel deploys need no COOP/COEP headers.
      ort.env.wasm.wasmPaths = resolveRuntimeUrl(ENGINE_ASSET_PATHS.ortDir);
      ort.env.wasm.wasmBinary = new Uint8Array(wasmBinary);
      ort.env.wasm.numThreads = 1;
      ort.env.wasm.proxy = false;
      return ort;
    })().catch((err) => {
      ortPromise = null; // let a retry download again instead of caching the failure
      throw err;
    });
  }
  return ortPromise;
}
