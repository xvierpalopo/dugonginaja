import type { DetectedLanguageId } from '../types';

export type LatinLangCode = 'id' | 'en-us' | 'es' | 'fr-fr' | 'de' | 'it' | 'tl';

const LATIN_LANGS: LatinLangCode[] = ['id', 'en-us', 'es', 'fr-fr', 'de', 'it', 'tl'];

// Strong Indonesian lexical anchors (strictly unambiguous vs English/Spanish/French/German/Italian)
const ID_STRONG_WORDS = new Set([
  'gue', 'gua', 'aku', 'saya', 'kamu', 'kalian', 'kita', 'mereka', 'lo', 'lu',
  'kau', 'engkau', 'ku', 'mu', 'nya', 'tak', 'takkan', 'tiada', 'tanpa',
  'di', 'ke', 'dalam', 'atas', 'bawah', 'luar', 'antara', 'tentang', 'oleh', 'demi',
  'mau', 'ingin', 'pengen', 'bilang', 'ngomong', 'banget', 'sangat', 'sekali',
  'gak', 'nggak', 'ga', 'tidak', 'ngga', 'bukan', 'belum', 'sudah', 'udah', 'telah',
  'lagi', 'sedang', 'akan', 'pernah', 'sama', 'dengan', 'yang', 'dan', 'atau',
  'tapi', 'tetapi', 'namun', 'kalau', 'kalo', 'jika', 'bila', 'saat', 'ketika',
  'untuk', 'buat', 'dari', 'kepada', 'hingga', 'sampai', 'agar', 'supaya',
  'ini', 'itu', 'bisa', 'dapat', 'harus', 'wajib', 'perlu', 'aja', 'saja', 'hanya',
  'dong', 'sih', 'kok', 'deh', 'nih', 'tuh', 'kan', 'ya', 'yah', 'yuk',
  'cinta', 'cintaku', 'sayang', 'sayangku', 'rindu', 'rinduku', 'kangen', 'kasih',
  'terima', 'makasih', 'maaf', 'maafkan', 'tolong', 'halo', 'selamat', 'semua',
  'semuanya', 'segalanya', 'orang', 'para', 'sebuah', 'sebab', 'terlalu', 'indah',
  'malam', 'pagi', 'siang', 'sore', 'hari', 'waktu', 'senja', 'fajar', 'esok',
  'kemarin', 'nanti', 'kini', 'sekarang', 'dulu', 'selamanya', 'akhir', 'awal',
  'hati', 'hatiku', 'hatimu', 'jiwa', 'jiwaku', 'raga', 'diri', 'diriku', 'dirimu',
  'hidup', 'mati', 'dunia', 'langit', 'bumi', 'bintang', 'bulan', 'matahari',
  'hujan', 'angin', 'awan', 'laut', 'ombak', 'pelangi', 'cahaya', 'gelap', 'terang',
  'dengar', 'dengerin', 'lihat', 'liat', 'tahu', 'tau', 'rasa', 'rasakan',
  'gitu', 'gini', 'kayak', 'seperti', 'bagai', 'bagaikan', 'emang', 'memang',
  'bener', 'benar', 'salah', 'suka', 'benci', 'jalan', 'berjalan', 'pulang',
  'pergi', 'datang', 'kembali', 'hilang', 'tinggal', 'bertahan', 'tunggu',
  'menunggu', 'selalu', 'tetap', 'bersama', 'sendiri', 'sepi', 'sunyi', 'tenang',
  'jangan', 'kenapa', 'mengapa', 'siapa', 'dimana', 'kapan', 'bagaimana', 'gimana',
  'pun', 'juga', 'masih', 'punya', 'ada', 'jadi', 'karena', 'karna', 'biar',
  'walau', 'walaupun', 'meski', 'meskipun', 'semoga', 'andaikan', 'padahal',
  'kenangan', 'mimpi', 'nyata', 'luka', 'duka', 'bahagia', 'sedih', 'senyum',
  'tawa', 'tangis', 'air', 'mata', 'peluk', 'genggam', 'doa', 'harap', 'harapan',
  'percaya', 'setia', 'janji', 'suara', 'lagu', 'kata', 'bertemu', 'berpisah',
  'hangat', 'dingin', 'satu', 'dua', 'tiga', 'empat', 'lima', 'seribu', 'sejuta',
]);

const LEXICON: Record<LatinLangCode, Set<string>> = {
  id: ID_STRONG_WORDS,
  'en-us': new Set([
    'the', 'be', 'to', 'of', 'and', 'in', 'that', 'have', 'i', 'it', 'for',
    'not', 'on', 'with', 'he', 'as', 'you', 'do', 'at', 'this', 'but', 'his',
    'by', 'from', 'they', 'we', 'say', 'her', 'she', 'or', 'an', 'will', 'my',
    'one', 'all', 'would', 'there', 'their', 'what', 'so', 'up', 'out', 'if',
    'about', 'who', 'get', 'which', 'go', 'me', 'when', 'make', 'can', 'like',
    'time', 'no', 'just', 'him', 'know', 'take', 'into', 'year', 'your', 'good',
    'some', 'could', 'them', 'see', 'other', 'than', 'then', 'now', 'look',
    'only', 'come', 'its', 'over', 'think', 'also', 'back', 'after', 'use',
    'two', 'how', 'our', 'work', 'first', 'well', 'way', 'even', 'new', 'want',
    'because', 'any', 'these', 'give', 'day', 'most', 'us', 'is', 'are', 'was',
    'were', 'been', 'am', 'did', 'does', 'had', 'has', 'don\'t', 'won\'t',
    'we\'ll', 'i\'m', 'you\'re', 'it\'s', 'can\'t', 'didn\'t', 'let', 'fine',
    'hand', 'sign', 'promise', 'down', 'alone', 'treat', 'better', 'love',
    'baby', 'tonight', 'stop', 'night', 'heart', 'feel', 'need', 'right',
    'never', 'always', 'forever', 'world', 'hold', 'stay', 'away', 'please',
    'going', 'sing', 'song', 'try', 'cool', 'kind', 'something', 'nothing',
    'told', 'check', 'account', 'tell', 'before', 'everything',
    'a', 'life', 'web', 'cell', 'phone', 'call', 'calls', 'knows', 'up',
    'hashtag', 'disconnected', 'tangled', 'troubled', 'handled', 'muddled',
    'twenty', 'called', 'stand', 'turn', 'noise', 'ready', 'hands',
    'everybody', 'hero', 'back', 'count', 'gonna', 'show', 'real', 'proud',
    'fade', 'wait', 'waiting', 'raining', 'manila', 'been', 'yes',
  ]),
  es: new Set([
    'el', 'la', 'los', 'las', 'un', 'una', 'de', 'del', 'y', 'o', 'que',
    'en', 'a', 'por', 'para', 'con', 'sin', 'sobre', 'entre', 'hasta', 'desde',
    'buenos', 'buenas', 'días', 'dias', 'tarde', 'noches', 'señor', 'senor',
    'cómo', 'como', 'está', 'esta', 'estoy', 'estas', 'eres', 'es', 'son',
    'hoy', 'ayer', 'mañana', 'me', 'te', 'se', 'nos', 'mi', 'tu', 'su',
    'gustaría', 'quiero', 'puedo', 'tengo', 'voy', 'vamos', 'caminar',
    'café', 'leche', 'guitarra', 'española', 'español', 'plaza', 'calle',
    'tranquila', 'corazón', 'corazon', 'ciudad', 'amor', 'vida', 'cielo',
    'luna', 'mar', 'sol', 'gracias', 'hola', 'amigo', 'mucho', 'muy',
    'siempre', 'nunca', 'todo', 'nada', 'cada', 'juntos', 'bajo', 'suena',
  ]),
  'fr-fr': new Set([
    'le', 'la', 'les', 'un', 'une', 'des', 'du', 'de', 'et', 'ou', 'mais',
    'donc', 'car', 'ni', 'je', 'tu', 'il', 'elle', 'nous', 'vous', 'ils',
    'elles', 'on', 'me', 'te', 'se', 'mon', 'ma', 'mes', 'ton', 'ta', 'tes',
    'son', 'sa', 'ce', 'cette', 'ces', 'dans', 'sur', 'sous', 'avec', 'sans',
    'pour', 'par', 'chez', 'entre', 'bonjour', 'bonsoir', 'merci', 'beaucoup',
    'suis', 'es', 'est', 'sommes', 'êtes', 'sont', 'ai', 'as', 'a', 'avez',
    'très', 'heureux', 'heureuse', 'voir', 'lune', 'briller', 'montagne',
    'bon', 'vin', 'blanc', 'pain', 'chaud', 'dîner', 'rue', 'paisible',
    'chaque', 'mot', 'résonne', 'douceur', 'rythme', 'coeur', 'cœur', 'soir',
    'regarde', 'nuit', 'vent', 'chante', 't\'aime', 'j\'aime', 'c\'est', 'oui',
  ]),
  de: new Set([
    'der', 'die', 'das', 'den', 'dem', 'des', 'ein', 'eine', 'einen', 'einem',
    'einer', 'und', 'oder', 'aber', 'denn', 'weil', 'dass', 'wenn', 'als',
    'ich', 'du', 'er', 'sie', 'es', 'wir', 'ihr', 'mich', 'dich', 'sich',
    'mein', 'dein', 'sein', 'über', 'unter', 'auf', 'in', 'an', 'mit', 'nach',
    'von', 'zu', 'für', 'durch', 'gegen', 'ohne', 'um', 'bis', 'alte',
    'brücke', 'gehen', 'langsam', 'straße', 'möchte', 'schönes', 'buch',
    'physik', 'kaltes', 'wasser', 'bestellen', 'abend', 'fährt', 'letzte',
    'zug', 'pünktlich', 'stille', 'nacht', 'guten', 'tag', 'morgen', 'danke',
    'bitte', 'nicht', 'ist', 'sind', 'war', 'haben', 'bin', 'bist',
  ]),
  it: new Set([
    'il', 'lo', 'la', 'i', 'gli', 'le', 'un', 'uno', 'una', 'di', 'del',
    'della', 'e', 'ed', 'o', 'ma', 'perché', 'che', 'chi', 'in', 'a', 'da',
    'con', 'su', 'per', 'tra', 'fra', 'buongiorno', 'buonasera', 'ciao',
    'grazie', 'prego', 'famiglia', 'oggi', 'domani', 'sempre', 'mai', 'molto',
    'poco', 'tutto', 'bene', 'male', 'gnocchi', 'freschi', 'funghi', 'poi',
    'facciamo', 'passeggiata', 'piazza', 'sotto', 'cielo', 'azzurro', 'cena',
    'italiana', 'buon', 'cibo', 'musica', 'cuore', 'amore', 'vita', 'sono',
    'siamo', 'sei', 'è', 'ho', 'hai', 'ha', 'abbiamo', 'mio', 'mia', 'tuo',
  ]),
  tl: new Set([
    'ako', 'ikaw', 'ka', 'mo', 'ko', 'siya', 'sya', 'niya', 'nya', 'kami',
    'tayo', 'sila', 'natin', 'namin', 'ninyo', 'nyo', 'kayo', 'kanya', 'kaniya',
    'ang', 'ng', 'mga', 'sa', 'nang', 'hindi', 'oo', 'ba', 'nga', 'na',
    'pa', 'naman', 'din', 'rin', 'kasi', 'kung', 'kahit', 'dahil', 'sana',
    'habang', 'kapag', 'basta', 'mahal', 'puso', 'giliw', 'salamat', 'kumusta',
    'mabuhay', 'araw', 'gabi', 'buhay', 'taon', 'mundo', 'bayan', 'tahanan',
    'alaala', 'kahapon', 'ngayon', 'bukas', 'palagi', 'wala', 'meron', 'may',
    'dito', 'doon', 'diyan', 'saan', 'paano', 'pano', 'ano', 'sino', 'bakit',
    'kailan', 'gusto', 'ayaw', 'alam', 'isip', 'pansin', 'tingin', 'lamang',
    'lang', 'muna', 'tulad', 'parang', 'yung', 'yong', 'iyong', 'aking',
    'ating', 'aming', 'sarili', 'nilalamig', 'maririnig', 'babalik', 'binigay',
    'nakangiti', 'tampuhan', 'nanginginig', 'ito', 'eto', 'iyan', 'iyon',
    'manhid', 'marupok', 'naririnig', 'umuulan', 'humihindi', 'kalakip',
    'tamis', 'ibabaon', 'lilisan', 'lahat', 'pagmamahal', 'mabuting', 'tagalog',
    'filipino', 'pilipino', 'pilipinas',
  ]),
};

const TL_STRONG_ANCHORS = new Set([
  'ako', 'ikaw', 'ko', 'mo', 'ka', 'ang', 'ng', 'mga', 'nang', 'hindi', 'oo',
  'kahit', 'naman', 'kasi', 'natin', 'namin', 'kayo', 'siya', 'niya', 'lang',
  'lamang', 'nga', 'ba', 'kung', 'dahil', 'habang', 'sana', 'mahal', 'puso',
  'giliw', 'salamat', 'kumusta', 'mabuhay', 'palagi', 'paano', 'pano', 'saan',
  'doon', 'noon', 'dito', 'diyan', 'yung', 'yong', 'iyong', 'aking', 'ating',
  'nilalamig', 'maririnig', 'babalik', 'nanginginig', 'binigay', 'nakangiti',
  'kalakip', 'kahapon', 'alaala', 'umuulan', 'tagalog', 'filipino', 'pilipino',
]);

const ORTHO_MARKERS: { lang: LatinLangCode; regex: RegExp; weight: number }[] = [
  { lang: 'es', regex: /[ñ¿¡áíóú]/i, weight: 3.5 },
  { lang: 'fr-fr', regex: /[àâçèéêëîïôùûüœ]|(?:t'aime|j'ai|c'est|l'|d'|qu')/i, weight: 3.0 },
  { lang: 'de', regex: /[äöüß]|(?:sch|tsch)/i, weight: 3.0 },
  { lang: 'it', regex: /(?:gli|gn|zz|cchi|ggio|è\b|perché|più)/i, weight: 2.5 },
  { lang: 'en-us', regex: /(?:th|wh|sh|oo|ee|ight|tion|ing\b|(?:n't|'s|'ll|'re|'ve|'m|'d)\b)/i, weight: 2.4 },
  { lang: 'id', regex: /(?:\b(?:meng|meny)[a-z]{3,}\b|(?:nya|lah|kah)\b|ngg)/i, weight: 2.2 },
];

export const DETECTED_LANG_LABELS: Record<DetectedLanguageId, string> = {
  id: 'Indonesia',
  'en-us': 'Inggris',
  'en-gb': 'Inggris (UK)',
  es: 'Spanyol',
  'fr-fr': 'Prancis',
  de: 'Jerman',
  it: 'Italia',
  ko: 'Korea',
  ja: 'Jepang',
  zh: 'Mandarin',
  th: 'Thailand',
  tl: 'Filipina',
};

export interface ScriptSegment {
  text: string;
  lang: DetectedLanguageId;
  isWordLike: boolean;
}

const HANGUL_CHAR_RE = /[\uAC00-\uD7AF\u1100-\u11FF\u3130-\u318F]/;
const KANA_CHAR_RE = /[\u3040-\u30FF\u31F0-\u31FF]/;
const JAPANESE_CHAR_RE = /[\u3040-\u30FF\u31F0-\u31FF\u4E00-\u9FFF\u3400-\u4DBF々]/;
const THAI_CHAR_RE = /[\u0E00-\u0E7F]/;

function normalizeWord(w: string): string {
  return w.toLowerCase().replace(/[’‘`]/g, "'").replace(/^'+|'+$/g, '');
}

/**
 * Classifies a Latin-script clause across `id`, `en-us`, `es`, `fr-fr`, `de`, `it`.
 */
export function detectLatinClauseLang(
  clauseText: string,
  docLatinPrior?: LatinLangCode
): LatinLangCode {
  const normClause = clauseText.replace(/[’‘`]/g, "'");
  const words = (normClause.match(/[\p{L}\p{N}']+/gu) ?? []).map(normalizeWord).filter(Boolean);
  if (words.length === 0) return docLatinPrior ?? 'en-us';

  const scores: Record<LatinLangCode, number> = {
    id: 0,
    'en-us': 0.25, // gentle prior for untagged English loan phrases
    es: 0,
    'fr-fr': 0,
    de: 0,
    it: 0,
    tl: 0,
  };
  if (docLatinPrior) {
    scores[docLatinPrior] += 1.2;
  }

  for (const w of words) {
    const root = w.replace(/'s$/, '');
    const stemY = w.replace(/'[yt]$/, '');
    for (const code of LATIN_LANGS) {
      if (
        LEXICON[code].has(w) ||
        (root !== w && LEXICON[code].has(root)) ||
        (code === 'tl' && stemY !== w && LEXICON.tl.has(stemY))
      ) {
        scores[code] += code === 'id' ? 2.6 : 2.2;
      }
    }
  }

  for (const marker of ORTHO_MARKERS) {
    const matches = normClause.match(new RegExp(marker.regex.source, 'gi'));
    if (matches) {
      scores[marker.lang] += matches.length * marker.weight;
    }
  }

  let best: LatinLangCode = 'en-us';
  let bestScore = -1;
  for (const code of LATIN_LANGS) {
    if (scores[code] > bestScore) {
      bestScore = scores[code];
      best = code;
    }
  }
  return best;
}

function splitMixedIndonesianLatin(
  clauseText: string,
  docLatinPrior?: LatinLangCode
): ScriptSegment[] {
  // Check if clause mixes unambiguous Indonesian words with foreign words
  const parts = clauseText.split(/(\s+)/);
  const wordFlags: { raw: string; isSpace: boolean; isId: boolean; isForeign: boolean }[] = [];
  let idHits = 0;
  let foreignHits = 0;

  for (const part of parts) {
    if (!part) continue;
    if (/^\s+$/.test(part)) {
      wordFlags.push({ raw: part, isSpace: true, isId: false, isForeign: false });
      continue;
    }
    const clean = normalizeWord(part.replace(/^[^\p{L}\p{N}’'`]+|[^\p{L}\p{N}’'`]+$/gu, ''));
    const subTokens = clean.split(/[-–—]/).filter(Boolean);
    const isId = ID_STRONG_WORDS.has(clean);
    const matchesLatinLexicon = (tok: string): boolean => {
      const root = tok.replace(/'s$/, '');
      return (
        LEXICON['en-us'].has(tok) ||
        (root !== tok && LEXICON['en-us'].has(root)) ||
        LEXICON['fr-fr'].has(tok) ||
        LEXICON.es.has(tok) ||
        LEXICON.de.has(tok) ||
        LEXICON.it.has(tok)
      );
    };
    const isForeign =
      !isId &&
      clean.length > 0 &&
      (matchesLatinLexicon(clean) ||
        subTokens.some((sub) => matchesLatinLexicon(sub)) ||
        /[àâçèéêëîïôùûüœñäöüß']/i.test(clean));

    if (isId) idHits += 1;
    if (isForeign) foreignHits += 1;
    wordFlags.push({ raw: part, isSpace: false, isId, isForeign });
  }

  // Only split into Indonesian + foreign sub-segments when BOTH strong Indonesian anchors
  // and foreign tokens coexist in the same clause
  if (idHits >= 1 && foreignHits >= 1) {
    const rawRuns: { text: string; isId: boolean }[] = [];
    for (const item of wordFlags) {
      if (item.isSpace) {
        if (rawRuns.length > 0) {
          rawRuns[rawRuns.length - 1].text += item.raw;
        } else {
          rawRuns.push({ text: item.raw, isId: true });
        }
        continue;
      }

      const itemIsId = item.isId || (!item.isForeign && (rawRuns[rawRuns.length - 1]?.isId ?? false));
      if (rawRuns.length > 0 && rawRuns[rawRuns.length - 1].isId === itemIsId) {
        rawRuns[rawRuns.length - 1].text += item.raw;
      } else {
        rawRuns.push({ text: item.raw, isId: itemIsId });
      }
    }

    return rawRuns.map((run) => ({
      text: run.text,
      lang: run.isId ? 'id' : detectLatinClauseLang(run.text, docLatinPrior),
      isWordLike: /[\p{L}\p{N}]/u.test(run.text),
    }));
  }

  // Split mixed Tagalog + English ("Taglish") runs when unambiguous Tagalog and English anchors coexist
  if (idHits === 0) {
    let tlHits = 0;
    let enOnlyHits = 0;
    const tlFlags: { raw: string; isSpace: boolean; isTl: boolean; isEn: boolean }[] = [];

    for (const part of parts) {
      if (!part) continue;
      if (/^\s+$/.test(part)) {
        tlFlags.push({ raw: part, isSpace: true, isTl: false, isEn: false });
        continue;
      }
      const clean = normalizeWord(part.replace(/^[^\p{L}\p{N}’'`]+|[^\p{L}\p{N}’'`]+$/gu, ''));
      const stemY = clean.replace(/'[yt]$/, '');
      const root = clean.replace(/'s$/, '');
      const isTl =
        TL_STRONG_ANCHORS.has(clean) ||
        TL_STRONG_ANCHORS.has(stemY) ||
        part.replace(/[’‘`]/g, "'").toLowerCase() === "'di" ||
        part.replace(/[’‘`]/g, "'").toLowerCase() === "'yong";
      const isEn =
        !isTl &&
        clean.length > 0 &&
        (LEXICON['en-us'].has(clean) ||
          (root !== clean && LEXICON['en-us'].has(root)) ||
          /(?:n't|'s|'ll|'re|'ve|'m|'d)$/i.test(clean));

      if (isTl) tlHits += 1;
      if (isEn) enOnlyHits += 1;
      tlFlags.push({ raw: part, isSpace: false, isTl, isEn });
    }

    if (tlHits >= 1 && enOnlyHits >= 1) {
      const runs: { text: string; lang: 'tl' | 'en-us' }[] = [];
      for (const item of tlFlags) {
        if (item.isSpace) {
          if (runs.length > 0) runs[runs.length - 1].text += item.raw;
          else runs.push({ text: item.raw, lang: 'en-us' });
          continue;
        }
        const runLang: 'tl' | 'en-us' = item.isTl
          ? 'tl'
          : item.isEn
            ? 'en-us'
            : (runs[runs.length - 1]?.lang ?? 'tl');
        if (runs.length > 0 && runs[runs.length - 1].lang === runLang) {
          runs[runs.length - 1].text += item.raw;
        } else {
          runs.push({ text: item.raw, lang: runLang });
        }
      }
      return runs.map((run) => ({
        text: run.text,
        lang: run.lang,
        isWordLike: /[\p{L}\p{N}]/u.test(run.text),
      }));
    }
  }

  return [
    {
      text: clauseText,
      lang: detectLatinClauseLang(clauseText, docLatinPrior),
      isWordLike: /[\p{L}\p{N}]/u.test(clauseText),
    },
  ];
}

/**
 * Segments a single line of text by Unicode script (Hangul, Japanese, Latin)
 * and classifies Latin segments (supporting mixed Indonesian + foreign phrases).
 */
export function segmentLineForAutoDetect(
  line: string,
  overrideLang?: DetectedLanguageId | 'auto',
  docLatinPrior?: LatinLangCode,
  docHasKana?: boolean
): ScriptSegment[] {
  if (!line) return [];

  const lineHasKana = Boolean(docHasKana) || KANA_CHAR_RE.test(line);

  // Split by script runs first: Hangul vs CJK (Japanese/Mandarin) vs Thai vs Other/Latin
  const scriptChunks: { text: string; script: 'ko' | 'cjk' | 'th' | 'latin' }[] = [];
  let i = 0;

  while (i < line.length) {
    const ch = line[i];
    let script: 'ko' | 'cjk' | 'th' | 'latin' = 'latin';
    if (HANGUL_CHAR_RE.test(ch)) script = 'ko';
    else if (JAPANESE_CHAR_RE.test(ch)) script = 'cjk';
    else if (THAI_CHAR_RE.test(ch)) script = 'th';
    else if (
      scriptChunks.length > 0 &&
      scriptChunks[scriptChunks.length - 1].script === 'th' &&
      /[ \t]/.test(ch)
    ) {
      // Keep spaces inside continuous Thai phrases together so Intl.Segmenter & `ๆ` see full context
      let look = i + 1;
      while (look < line.length && /[ \t]/.test(line[look])) look += 1;
      if (look < line.length && THAI_CHAR_RE.test(line[look])) {
        script = 'th';
      }
    }

    if (
      scriptChunks.length > 0 &&
      scriptChunks[scriptChunks.length - 1].script === script
    ) {
      scriptChunks[scriptChunks.length - 1].text += ch;
    } else {
      scriptChunks.push({ text: ch, script });
    }
    i += 1;
  }

  const result: ScriptSegment[] = [];
  for (const chunk of scriptChunks) {
    if (chunk.script === 'ko') {
      result.push({ text: chunk.text, lang: 'ko', isWordLike: true });
      continue;
    }
    if (chunk.script === 'th') {
      result.push({ text: chunk.text, lang: 'th', isWordLike: true });
      continue;
    }
    if (chunk.script === 'cjk') {
      const cjkLang: DetectedLanguageId =
        overrideLang === 'zh'
          ? 'zh'
          : overrideLang === 'ja'
            ? 'ja'
            : lineHasKana || KANA_CHAR_RE.test(chunk.text)
              ? 'ja'
              : 'zh';
      result.push({ text: chunk.text, lang: cjkLang, isWordLike: true });
      continue;
    }

    // Latin/punctuation chunk
    if (overrideLang && overrideLang !== 'auto' && overrideLang !== 'tl' && overrideLang !== 'id') {
      const latinLang: DetectedLanguageId =
        (overrideLang === 'ko' ||
          overrideLang === 'ja' ||
          overrideLang === 'zh' ||
          overrideLang === 'th') &&
        /[A-Za-z]/.test(chunk.text)
          ? 'en-us'
          : overrideLang;
      result.push({
        text: chunk.text,
        lang: latinLang,
        isWordLike: /[\p{L}\p{N}]/u.test(chunk.text),
      });
      continue;
    }

    const effectivePrior: LatinLangCode | undefined =
      overrideLang === 'tl' ? 'tl' : overrideLang === 'id' ? 'id' : docLatinPrior;

    // Split on major clause punctuation while preserving punctuation inside segments
    const subClauses = chunk.text.split(/([,.;!?¿¡\n]+)/);
    let buf = '';
    for (const part of subClauses) {
      if (!part) continue;
      buf += part;
      if (/^[,.;!?¿¡\n]+$/.test(part)) {
        result.push(...splitMixedIndonesianLatin(buf, effectivePrior));
        buf = '';
      }
    }
    if (buf) {
      result.push(...splitMixedIndonesianLatin(buf, effectivePrior));
    }
  }

  return result;
}

export function formatDetectedSummary(langs: DetectedLanguageId[]): {
  label: string;
  speechLocale: string;
} {
  const unique = Array.from(new Set(langs));
  if (unique.length === 0) {
    return { label: '', speechLocale: 'en-US' };
  }

  const nonId = unique.filter((l) => l !== 'id');
  const displayOrder = nonId.length > 0 ? [...unique] : unique;
  const label = displayOrder.map((l) => DETECTED_LANG_LABELS[l] ?? l).join(' + ');

  const primary = nonId[0] ?? unique[0];
  const localeMap: Record<DetectedLanguageId, string> = {
    id: 'id-ID',
    'en-us': 'en-US',
    'en-gb': 'en-GB',
    es: 'es-ES',
    'fr-fr': 'fr-FR',
    de: 'de-DE',
    it: 'it-IT',
    ko: 'ko-KR',
    ja: 'ja-JP',
    zh: 'zh-CN',
    th: 'th-TH',
    tl: 'fil-PH',
  };

  return {
    label,
    speechLocale: localeMap[primary] ?? 'en-US',
  };
}
