/**
 * Centralized relative paths for all phonetic engine static assets.
 * Keep these root-relative so `assetBaseUrl` can be changed at runtime without
 * rebuilding profile definitions.
 */
export const ENGINE_ASSET_PATHS = {
  ipaToIndo: '/models/ipa_to_indo.onnx',
  phonemeMeta: '/models/phoneme_meta.json',
  ipaToEn: '/models/ipa_to_en.onnx',
  phonemeMetaEn: '/models/phoneme_meta_en.json',
  ipaToMs: '/models/ipa_to_ms.onnx',
  phonemeMetaMs: '/models/phoneme_meta_ms.json',
  acronymClassifier: '/models/acronym_clf.onnx',
  entityNer: '/models/entity_ner.onnx',
  jaKanjiLexicon: '/models/ja_kanji_lexicon.json',
  zhPinyinBin: '/models/zh_pinyin_v1.bin',
  soramimiDir: '/models/soramimi',
  ortDir: '/ort/',
  ortWasm: '/ort/ort-wasm-simd-threaded.wasm',
  // Trimmed package built by scripts/build-espeak-core.mjs (same file names there).
  espeakJs: '/espeak/espeak-core-v1.js',
  espeakData: '/espeak/espeak-core-v1.data',
  kuromojiDictDir: '/dict/',
} as const;

/** Assets no release requests any more; dropped from the asset cache so phones get the space back. */
export const RETIRED_ASSET_PATHS: readonly string[] = [
  '/espeak/espeak-ng.js',
  '/espeak/espeak-ng.data',
  '/espeak/espeak-cmn-v1.dict',
  '/ort/ort-wasm-simd-threaded.wasm',
  '/ort/ort-wasm-simd-threaded.mjs',
];

export function soramimiLexiconPath(lang: string): string {
  return `${ENGINE_ASSET_PATHS.soramimiDir}/${lang}.json`;
}

export interface AssetUrlConfig {
  /** Base URL or path prefix for engine static assets. Default '' (current origin root). */
  assetBaseUrl?: string;
}

let assetUrlConfig: Required<AssetUrlConfig> = {
  assetBaseUrl: '',
};

function normalizeAssetBaseUrl(base?: string): string {
  const trimmed = (base ?? '').trim();
  if (!trimmed || trimmed === '/') return '';
  const noTrailing = trimmed.replace(/\/+$/, '');
  if (/^https?:\/\//i.test(noTrailing)) return noTrailing;
  return noTrailing.startsWith('/') ? noTrailing : `/${noTrailing}`;
}

export function configureAssetUrls(config: AssetUrlConfig): void {
  if (config.assetBaseUrl !== undefined) {
    assetUrlConfig = {
      assetBaseUrl: normalizeAssetBaseUrl(config.assetBaseUrl),
    };
  }
}

export function getAssetUrlConfig(): Readonly<Required<AssetUrlConfig>> {
  return assetUrlConfig;
}

export function resetAssetUrlConfig(): void {
  assetUrlConfig = { assetBaseUrl: '' };
}

export function getRuntimeOrigin(): string {
  if (
    typeof self !== 'undefined' &&
    typeof self.location !== 'undefined' &&
    self.location.origin &&
    self.location.origin !== 'null'
  ) {
    return self.location.origin;
  }
  return '';
}

/**
 * Resolves an engine asset path against the configured `assetBaseUrl` without
 * prepending `self.location.origin` for relative results.
 */
export function resolveAssetPath(path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  const normalized = path.startsWith('/') ? path : `/${path}`;
  const base = assetUrlConfig.assetBaseUrl;
  return base ? `${base}${normalized}` : normalized;
}

export function resolveRuntimeUrl(path: string): string {
  const resolved = resolveAssetPath(path);
  if (/^https?:\/\//i.test(resolved)) return resolved;
  const origin = getRuntimeOrigin();
  return origin ? `${origin}${resolved}` : resolved;
}

/**
 * Repairs URLs mangled by Kuromoji's DictionaryLoader regex
 * (`.replace(/\/{1,}/g, '/')`), which collapses `http://` -> `http:/` and `https://` -> `https:/`.
 */
export function repairKuromojiUrl(url: string): string {
  return url.replace(/^(https?:)\/(?!\/)/i, '$1//');
}

/**
 * Returns a Kuromoji-safe `dicPath` (always ending in `/`).
 * Keeps same-origin paths root-relative so Kuromoji's internal regex never touches the scheme;
 * cross-origin absolute URLs are restored in `observeDictionaryFetch` via `repairKuromojiUrl`.
 */
export function resolveKuromojiDicPath(
  dictPath: string = ENGINE_ASSET_PATHS.kuromojiDictDir
): string {
  const withSlash = dictPath.endsWith('/') ? dictPath : `${dictPath}/`;
  const resolved = resolveAssetPath(withSlash);
  if (/^https?:\/\//i.test(resolved)) {
    const origin = getRuntimeOrigin();
    if (origin && resolved.startsWith(`${origin}/`)) {
      return resolved.slice(origin.length);
    }
  }
  return resolved;
}
