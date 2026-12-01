import type { OutputToken, ParagraphResult } from './types';

export const CUSTOM_DICT_STORAGE_KEY = 'dugongin-custom-dict';

export type CustomDictMap = Record<string, string>;

export function normalizeCustomDictKey(sourceText: string): string {
  return sourceText
    .trim()
    .toLowerCase()
    .replace(/[’‘]/g, "'");
}

export function loadCustomDict(): CustomDictMap {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(CUSTOM_DICT_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const clean: CustomDictMap = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (typeof v === 'string' && v.trim()) {
        clean[normalizeCustomDictKey(k)] = v.trim();
      }
    }
    return clean;
  } catch {
    return {};
  }
}

function persistCustomDict(dict: CustomDictMap): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(CUSTOM_DICT_STORAGE_KEY, JSON.stringify(dict));
  } catch {
    // Ignore storage quota issues
  }
}

export function saveCustomDictEntry(
  sourceText: string,
  customReading: string
): CustomDictMap {
  const key = normalizeCustomDictKey(sourceText);
  const val = customReading.trim();
  const current = loadCustomDict();
  if (!key) return current;
  if (!val) {
    delete current[key];
  } else {
    current[key] = val;
  }
  persistCustomDict(current);
  return current;
}

export function removeCustomDictEntry(sourceText: string): CustomDictMap {
  const key = normalizeCustomDictKey(sourceText);
  const current = loadCustomDict();
  if (key in current) {
    delete current[key];
    persistCustomDict(current);
  }
  return current;
}

export function clearCustomDict(): CustomDictMap {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(CUSTOM_DICT_STORAGE_KEY);
    } catch {
      // Ignore
    }
  }
  return {};
}

export function exportCustomDictJson(dict: CustomDictMap): string {
  return JSON.stringify(
    {
      app: 'DugonginAja',
      exportedAt: new Date().toISOString(),
      entries: dict,
    },
    null,
    2
  );
}

function matchInitialCase(override: string, sourceText: string): string {
  if (!override) return override;
  if (/^[A-Z]/.test(sourceText) && /^[a-z]/.test(override)) {
    return override[0].toUpperCase() + override.slice(1);
  }
  return override;
}

export function applyCustomDictToTokens(
  tokens: OutputToken[],
  dict: CustomDictMap
): OutputToken[] {
  const keys = Object.keys(dict);
  if (keys.length === 0) return tokens;

  return tokens.map((tok) => {
    if (tok.kind !== 'word') return tok;
    const key = normalizeCustomDictKey(tok.word.sourceText);
    const custom = dict[key];
    if (!custom) {
      if (!tok.word.isCustomOverride) return tok;
      return { kind: 'word', word: { ...tok.word, isCustomOverride: false } };
    }
    const readingText = matchInitialCase(custom, tok.word.sourceText);
    return {
      kind: 'word',
      word: {
        ...tok.word,
        readingText,
        isCustomOverride: true,
        syllables: [
          {
            text: readingText,
            stressed: false,
            spans: [{ text: readingText, ipa: '', foreignScore: 0, hint: null }],
          },
        ],
      },
    };
  });
}

export function applyCustomDictToParagraphs(
  paragraphs: ParagraphResult[],
  dict: CustomDictMap
): ParagraphResult[] {
  if (Object.keys(dict).length === 0) return paragraphs;
  return paragraphs.map((p) => ({
    ...p,
    tokens: applyCustomDictToTokens(p.tokens, dict),
  }));
}
