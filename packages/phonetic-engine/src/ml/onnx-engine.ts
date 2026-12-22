import { cachedFetchArrayBuffer, cachedFetchJson } from '../asset-cache';
import { ACTIVE_TARGET_PROFILE } from '../language-profiles';
import type {
  DetectedLanguageId,
  ForeignHint,
  PhonemePrediction,
  TargetReaderEngineProfile,
} from '../types';
import { parseIpaWord, type ParsedPhonemeToken } from './ipa-parser';
import { loadOrt, type OrtSession } from './ort-runtime';

export interface PhonemeMeta {
  version: string;
  target_reader: string;
  window_size: number;
  feature_dim: number;
  languages: string[];
  phoneme_to_id: Record<string, number>;
  id_to_grapheme: string[];
  articulatory_features: Record<string, number[]>;
  vowel_phonemes: string[];
  foreign_threshold: number;
  foreign_tips: Record<string, { distance: number; tip: string }>;
}

interface LoadedOnnxModel {
  meta: PhonemeMeta;
  session: OrtSession;
  sortedPhonemeKeys: string[];
  vowelSet: Set<string>;
  langToId: Record<string, number>;
}

let modelCache: Map<string, Promise<LoadedOnnxModel>> = new Map();

export async function loadOnnxModel(
  profile: TargetReaderEngineProfile = ACTIVE_TARGET_PROFILE
): Promise<LoadedOnnxModel> {
  const cached = modelCache.get(profile.id);
  if (cached) return cached;

  const promise = (async () => {
    const [meta, modelBuffer, ort] = await Promise.all([
      cachedFetchJson<PhonemeMeta>(profile.metaUrl),
      cachedFetchArrayBuffer(profile.modelUrl),
      loadOrt(),
    ]);

    const session = await ort.InferenceSession.create(new Uint8Array(modelBuffer), {
      executionProviders: ['wasm'],
    });

    const sortedPhonemeKeys = Object.keys(meta.phoneme_to_id)
      .filter((k) => !k.startsWith('<'))
      .sort((a, b) => b.length - a.length);

    const langToId: Record<string, number> = {};
    meta.languages.forEach((code, idx) => {
      langToId[code] = idx;
    });

    return {
      meta,
      session,
      sortedPhonemeKeys,
      vowelSet: new Set(meta.vowel_phonemes),
      langToId,
    };
  })();

  modelCache.set(profile.id, promise);
  return promise;
}

export interface BatchIpaInput {
  ipa: string;
  lang: DetectedLanguageId;
}

/**
 * Runs batched ONNX inference across all parsed IPA words in a document,
 * supporting per-word language IDs for mixed-language inputs.
 */
export async function inferPhonemesBatch(
  ipaItems: BatchIpaInput[],
  profile: TargetReaderEngineProfile = ACTIVE_TARGET_PROFILE
): Promise<PhonemePrediction[][]> {
  const { meta, session, sortedPhonemeKeys, vowelSet, langToId } = await loadOnnxModel(profile);
  const ort = await loadOrt();

  // Deduplicate repeated (lang, ipa) words (songs repeat choruses heavily) for 2x+ faster batch inference.
  const uniqueKeyToIdx = new Map<string, number>();
  const uniqueItems: BatchIpaInput[] = [];
  const itemToUniqueIdx = new Int32Array(ipaItems.length);
  for (let i = 0; i < ipaItems.length; i++) {
    const item = ipaItems[i];
    if (item.lang === 'id' || !item.ipa) {
      itemToUniqueIdx[i] = -1;
      continue;
    }
    const key = `${item.lang}\0${item.ipa}`;
    let uIdx = uniqueKeyToIdx.get(key);
    if (uIdx === undefined) {
      uIdx = uniqueItems.length;
      uniqueKeyToIdx.set(key, uIdx);
      uniqueItems.push(item);
    }
    itemToUniqueIdx[i] = uIdx;
  }

  const parsedPerWord: { tokens: ParsedPhonemeToken[]; langIdx: bigint }[] = uniqueItems.map(
    (item) => ({
      tokens: parseIpaWord(item.ipa, meta.phoneme_to_id, sortedPhonemeKeys),
      langIdx: BigInt(langToId[item.lang] ?? 0),
    })
  );

  const totalPhonemes = parsedPerWord.reduce((acc, w) => acc + w.tokens.length, 0);
  if (totalPhonemes === 0) {
    return ipaItems.map(() => []);
  }

  const featureDim = meta.feature_dim; // 25
  const windowSize = meta.window_size; // 5
  const padId = meta.phoneme_to_id['<PAD>'] ?? 0;
  const bosId = meta.phoneme_to_id['<BOS>'] ?? 1;
  const eosId = meta.phoneme_to_id['<EOS>'] ?? 2;
  const unkId = meta.phoneme_to_id['<UNK>'] ?? 3;
  const padArt = meta.articulatory_features['<PAD>'] ?? new Array(22).fill(0);
  const bosArt = meta.articulatory_features['<BOS>'] ?? new Array(22).fill(0);
  const eosArt = meta.articulatory_features['<EOS>'] ?? new Array(22).fill(0);
  const unkArt = meta.articulatory_features['<UNK>'] ?? new Array(22).fill(0.5);

  const windowIds = new BigInt64Array(totalPhonemes * windowSize);
  const windowFeats = new Float32Array(totalPhonemes * windowSize * featureDim);
  const langIds = new BigInt64Array(totalPhonemes);

  let row = 0;
  for (const { tokens, langIdx } of parsedPerWord) {
    const n = tokens.length;
    for (let idx = 0; idx < n; idx++) {
      langIds[row] = langIdx;

      for (let w = 0; w < windowSize; w++) {
        const offset = w - 2;
        const pos = idx + offset;
        const idOffset = row * windowSize + w;
        const featOffset = (row * windowSize + w) * featureDim;

        let tokId: number;
        let art: number[];
        let ps = 0;
        let ss = 0;
        let bp = 0;

        if (pos < 0) {
          const isBos = pos === -1;
          tokId = isBos ? bosId : padId;
          art = isBos ? bosArt : padArt;
          bp = -1;
        } else if (pos >= n) {
          const isEos = pos === n;
          tokId = isEos ? eosId : padId;
          art = isEos ? eosArt : padArt;
          bp = 1;
        } else {
          const t = tokens[pos];
          tokId = meta.phoneme_to_id[t.phoneme] ?? unkId;
          art = meta.articulatory_features[t.phoneme] ?? unkArt;
          ps = t.primaryStress ? 1 : 0;
          ss = t.secondaryStress ? 1 : 0;
          bp = t.boundaryPos;
        }

        windowIds[idOffset] = BigInt(tokId);
        for (let f = 0; f < 22; f++) {
          windowFeats[featOffset + f] = art[f] ?? 0;
        }
        windowFeats[featOffset + 22] = ps;
        windowFeats[featOffset + 23] = ss;
        windowFeats[featOffset + 24] = bp;
      }
      row += 1;
    }
  }

  const feeds = {
    window_phoneme_ids: new ort.Tensor('int64', windowIds, [totalPhonemes, windowSize]),
    window_features: new ort.Tensor('float32', windowFeats, [totalPhonemes, windowSize, featureDim]),
    lang_id: new ort.Tensor('int64', langIds, [totalPhonemes]),
  };

  const outputs = await session.run(feeds);
  const logitsData = outputs.grapheme_logits.data as Float32Array;
  const foreignData = outputs.foreignness_score.data as Float32Array;
  const numClasses = meta.id_to_grapheme.length;

  const uniqueResults: PhonemePrediction[][] = [];
  let cursor = 0;

  for (const { tokens } of parsedPerWord) {
    const wordPreds: PhonemePrediction[] = [];
    for (const tok of tokens) {
      const base = cursor * numClasses;
      let bestClass = 0;
      let bestVal = -Infinity;
      for (let c = 0; c < numClasses; c++) {
        const val = logitsData[base + c];
        if (val > bestVal) {
          bestVal = val;
          bestClass = c;
        }
      }

      const grapheme = meta.id_to_grapheme[bestClass] ?? '';
      const foreignScore = Math.max(0, Math.min(1, Number(foreignData[cursor] ?? 0)));
      const tipInfo = meta.foreign_tips[tok.phoneme];

      let hint: ForeignHint | null = null;
      if (foreignScore >= meta.foreign_threshold && tipInfo) {
        hint = {
          ipa: tok.phoneme,
          grapheme,
          distance: foreignScore,
          tip: tipInfo.tip,
        };
      }

      wordPreds.push({
        ipa: tok.phoneme,
        grapheme,
        isVowel: vowelSet.has(tok.phoneme),
        primaryStress: tok.primaryStress,
        secondaryStress: tok.secondaryStress,
        foreignScore,
        hint,
      });

      cursor += 1;
    }
    uniqueResults.push(wordPreds);
  }

  return ipaItems.map((_, i) => {
    const uIdx = itemToUniqueIdx[i];
    return uIdx >= 0 ? uniqueResults[uIdx] : [];
  });
}
