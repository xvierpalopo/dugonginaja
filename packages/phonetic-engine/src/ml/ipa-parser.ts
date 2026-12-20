export interface ParsedPhonemeToken {
  phoneme: string;
  primaryStress: boolean;
  secondaryStress: boolean;
  boundaryPos: -1 | 0 | 1;
}

const TIE_BARS_RE = /[\u0361\u035C]/g;
const VOICE_TAG_RE = /\([a-zA-Z0-9_-]{1,12}\)/g;

function normalizeIpaChunk(raw: string): string {
  return raw
    .replace(VOICE_TAG_RE, '')
    .replace(TIE_BARS_RE, '')
    .replace(/g/g, 'ɡ')
    .replace(/:/g, 'ː')
    .replace(/e̞/g, 'e')
    .replace(/o̞/g, 'o')
    .replace(/ä/g, 'a')
    .replace(/l\u0329/g, 'əl')
    .replace(/n\u0329/g, 'ən')
    .replace(/m\u0329/g, 'əm')
    .replace(/ᵝ/g, '')
    .replace(/ʰ/g, 'ʰ')
    .trim();
}

/**
 * Parses an IPA word (with optional eSpeak '_' phoneme separators and stress marks)
 * into an ordered sequence of known phoneme IDs with stress & boundary flags.
 */
export function parseIpaWord(
  rawIpa: string,
  phonemeToId: Record<string, number>,
  sortedKeysDesc: string[]
): ParsedPhonemeToken[] {
  if (!rawIpa) return [];

  const collapsedIpa = rawIpa
    .replace(VOICE_TAG_RE, '')
    .replace(/r_ɾ/g, 'rː')
    .replace(/rɾ/g, 'rː');
  const chunks = collapsedIpa.split(/[_-]+/).filter((c) => c.length > 0);
  const parsed: Omit<ParsedPhonemeToken, 'boundaryPos'>[] = [];

  for (const chunk of chunks) {
    const clean = normalizeIpaChunk(chunk);
    if (!clean) continue;

    let i = 0;
    let pendingPrimary = false;
    let pendingSecondary = false;

    while (i < clean.length) {
      const ch = clean[i];
      if (ch === 'ˈ') {
        pendingPrimary = true;
        i += 1;
        continue;
      }
      if (ch === 'ˌ') {
        pendingSecondary = true;
        i += 1;
        continue;
      }
      if (ch === '.' || ch === '|') {
        i += 1;
        continue;
      }

      // Greedy longest-match against phoneme vocabulary
      let matched: string | null = null;
      for (const key of sortedKeysDesc) {
        if (clean.startsWith(key, i)) {
          matched = key;
          break;
        }
      }

      if (matched) {
        parsed.push({
          phoneme: matched,
          primaryStress: pendingPrimary,
          secondaryStress: pendingSecondary,
        });
        pendingPrimary = false;
        pendingSecondary = false;
        i += matched.length;
      } else {
        // Skip unrecognized combining mark or fallback to <UNK> for base symbol
        const code = clean.charCodeAt(i);
        const isCombining = code >= 0x0300 && code <= 0x036f;
        if (!isCombining && phonemeToId['<UNK>'] !== undefined) {
          parsed.push({
            phoneme: '<UNK>',
            primaryStress: pendingPrimary,
            secondaryStress: pendingSecondary,
          });
          pendingPrimary = false;
          pendingSecondary = false;
        }
        i += 1;
      }
    }
  }

  const n = parsed.length;
  return parsed.map((item, idx) => ({
    ...item,
    boundaryPos: idx === 0 ? -1 : idx === n - 1 ? 1 : 0,
  }));
}
