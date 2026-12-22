/**
 * Exports real browser `espeak-core-v1.js` IPA for structural lyric data augmentation
 * (English/German consonant clusters, French nasals & silent final letters, pop lyric
 * contractions, and common loanwords) into `/tmp/dugong-ml-v21/aug_v21_ipa.jsonl`.
 *
 * Strictly zero-leakage: filters out every (lang, word) appearing in Gold 216,
 * Lyric 136, or Sterile 386 before writing.
 *
 * Usage:
 *   node ml-training/export_aug_v21_ipa.mjs
 */

import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = process.cwd();
const OUT_DIR = '/tmp/dugong-ml-v21';
const OUT_PATH = path.join(OUT_DIR, 'aug_v21_ipa.jsonl');

const GOLD_PATH = path.join(ROOT, 'ml-training', 'datasets', 'eval_multilang_gold.json');
const LYRIC136_PATH = path.join(ROOT, 'ml-training', 'datasets', 'eval_16lang_lines.json');
const STERILE_PATH = path.join(ROOT, 'ml-training', 'datasets', 'eval_heldout_v2_sterile.json');

const VOICE_MAP = {
  'en-us': 'en-us',
  'en-gb': 'en-gb-x-rp',
  'fr-fr': 'fr',
  de: 'de',
  es: 'es',
  it: 'it',
};

function normNfc(w) {
  return String(w).normalize('NFC').trim().toLowerCase().replace(/[’‘]/g, "'");
}

function normLoose(w) {
  return String(w)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/[^a-z0-9']/g, '');
}

function buildBlockedSets() {
  const nfc = new Set();
  const loose = new Set();
  const add = (lang, word) => {
    const l = String(lang).toLowerCase();
    nfc.add(`${l}|${normNfc(word)}`);
    loose.add(`${l}|${normLoose(word)}`);
  };

  for (const r of JSON.parse(fs.readFileSync(GOLD_PATH, 'utf8'))) {
    add(r.lang, r.word);
  }
  const wordRe = /[\p{L}\p{N}'’\-]+/gu;
  for (const p of [LYRIC136_PATH, STERILE_PATH]) {
    for (const r of JSON.parse(fs.readFileSync(p, 'utf8'))) {
      for (const tok of String(r.text || '').match(wordRe) ?? []) {
        add(r.lang, tok);
      }
    }
  }
  return { nfc, loose };
}

// Structural lyric augmentation pools (grouped by linguistic weakness category)
const AUG_SPECS = [
  // 1. Pop lyric contractions (en-us & en-gb, explicit clean Indonesian reading where eSpeak differs)
  ...([
    ['gonna', 'gona'], ['wanna', 'wona'], ["ain't", 'eint'], ["'cause", 'kaz'], ["'em", 'em'],
    ['kinda', 'kainda'], ['sorta', 'sorta'], ['gotta', 'gota'], ['dunno', 'dono'], ['lemme', 'lemi'],
    ['gimme', 'gimi'], ['outta', 'auta'], ['tryna', 'traina'], ['shoulda', 'syuda'], ['coulda', 'kuda'],
    ['woulda', 'wuda'], ['musta', 'masta'], ['lotta', 'lota'], ["y'all", 'yol'],
    ["runnin'", 'ranin'], ["lovin'", 'lavin'], ["fallin'", 'folin'], ["cryin'", 'krayin'],
    ["tryin'", 'trayin'], ["nothin'", 'natin'], ["somethin'", 'samtin'], ["doin'", 'duin'],
    ["goin'", 'goin'], ["comin'", 'kamin'], ["walkin'", 'wokin'], ["talkin'", 'tokin'],
    ["lookin'", 'lukin'], ["waitin'", 'weitin'], ["singin'", 'singin'], ["dancin'", 'densin'],
    ["dreamin'", 'drimin'], ["holdin'", 'holdin'], ["thinkin'", 'tingkin'], ["livin'", 'livin'],
    ["chasin'", 'ceisin'], ["breathin'", 'bridin'], ["breakin'", 'breikin'], ["shakin'", 'syeikin'],
    ["makin'", 'meikin'], ["takin'", 'teikin'], ["playin'", 'pleyin'], ["stayin'", 'steyin'],
    ["sayin'", 'seyin'], ["prayin'", 'preyin'], ["payin'", 'peyin'],
  ].flatMap(([word, target]) => [
    { lang: 'en-us', word, category: 'contraction', target },
    { lang: 'en-gb', word, category: 'contraction', target: null },
  ])),

  // 2. English consonant clusters, -ying glides, word-final /aʊ/, and loanwords
  ...([
    // Consonant clusters
    'strength', 'sprint', 'splash', 'strand', 'scratch', 'stretch', 'thrash', 'thrift',
    'shrine', 'shred', 'script', 'scrub', 'crunch', 'trench', 'wrench', 'glimpse',
    'prompts', 'twelfth', 'twilight', 'whisper', 'crystal', 'phantom', 'thunder', 'blossom',
    'crimson', 'shimmer', 'glitter', 'flutter', 'shatter', 'scatter', 'shelter', 'splinter',
    'struggle', 'stumble', 'tremble', 'crumble', 'grumble', 'sparkle', 'startle', 'whistle',
    // -ying / vowel glides
    'flying', 'trying', 'dying', 'lying', 'sighing', 'tying', 'drying', 'frying',
    'prying', 'spying', 'defying', 'denying', 'relying', 'replying', 'applying', 'supplying',
    'enjoying', 'destroying', 'annoying', 'employing',
    // Word-final /aʊ/
    'wow', 'pow', 'cow', 'bow', 'vow', 'brow', 'plow', 'allow', 'somehow', 'anyhow',
    // Common loanwords in English lyrics
    'ballet', 'buffet', 'gourmet', 'bouquet', 'chalet', 'cabaret', 'beret', 'debut',
    'genre', 'cliche', 'soiree', 'resume', 'latte', 'espresso', 'cappuccino', 'tiramisu',
    'gelato', 'soprano', 'crescendo', 'tempo', 'finale', 'karaoke', 'origami', 'tsunami',
    'bonsai', 'sushi', 'kimono', 'ramen', 'manga', 'anime', 'chakra', 'mantra',
    'karma', 'yoga', 'safari', 'bazaar', 'fiesta', 'siesta', 'patio', 'rodeo',
    'tango', 'salsa', 'samba', 'maestro', 'graffiti', 'confetti', 'croissant', 'champagne',
    'cologne', 'limousine', 'boutique', 'antique', 'critique', 'mystique', 'technique', 'unique',
    'silhouette', 'roulette', 'cassette', 'palette', 'rendezvous', 'camouflage', 'sabotage', 'montage',
    'collage', 'mirage', 'garage', 'massage', 'entourage', 'prestige', 'intrigue', 'fatigue',
    'vogue', 'dialogue', 'monologue', 'kindergarten', 'wanderlust', 'zeitgeist', 'waltz', 'pretzel',
  ].flatMap((word) => [
    { lang: 'en-us', word, category: 'cluster_or_loan', target: null },
    { lang: 'en-gb', word, category: 'cluster_or_loan', target: null },
  ])),

  // 3. British RP non-rhotic & to- words (excluded from any gold/lyric/sterile)
  ...([
    'toward', 'towards', 'tobacco', 'tomato', 'tonight', 'today', 'together', 'tomorrow',
    'forgive', 'forgot', 'forgotten', 'forbid', 'forbidden', 'forgiveness',
  ].map((word) => ({ lang: 'en-gb', word, category: 'en_gb_pattern', target: null }))),

  // 4. German consonant clusters, diminutives (d + ç), /aʊ/ before nasals, sch + ü, loanwords
  ...([
    // Diminutives & d + ç devoicing
    'brötchen', 'städchen', 'pfädchen', 'blättchen', 'hütchen', 'liedchen', 'rätchen',
    'bildchen', 'kindchen', 'händchen', 'bändchen', 'ländchen', 'wändchen', 'ständchen',
    'pferdchen', 'kleidchen', 'waldchen', 'feldchen', 'goldchen', 'mondchen',
    // German /aʊ/ before m/n/ŋ (must stay 'au', never 'aw')
    'traum', 'raum', 'schaum', 'saum', 'zaun', 'braun', 'laune', 'staunen',
    'glauben', 'erlauben', 'vertrauen', 'schauen', 'bauen', 'frauen', 'tauen', 'raunen',
    'träumen', 'räumen', 'bäumen', 'säumen', 'gaumen', 'daumen', 'pflaume', 'kaum',
    // German consonant clusters (spr, str, sch, pf, kn, kr, tz, zt)
    'springen', 'streben', 'strömen', 'schrift', 'schrank', 'schritt', 'schutz', 'schützen',
    'schüler', 'schüssel', 'schlüssel', 'schmücken', 'pflanze', 'pferd', 'pflicht', 'pflegen',
    'knopf', 'knecht', 'krampf', 'stumpf', 'kampf', 'dampf', 'sumpf', 'trumpf',
    'glänzen', 'tanzen', 'grenze', 'flamme', 'stimmung', 'hoffnung', 'sehnsucht', 'dunkelheit',
    'freiheit', 'wahrheit', 'schönheit', 'ewigkeit', 'einsamkeit', 'zärtlichkeit', 'wirklichkeit',
    // Loanwords in German
    'balkon', 'saison', 'chanson', 'parfum', 'salon', 'beton', 'karton', 'bonbon',
    'atelier', 'premier', 'klavier', 'papier', 'quartier', 'revier', 'turnier', 'souvenir',
  ].map((word) => ({ lang: 'de', word, category: 'de_cluster', target: null }))),

  // 5. French nasals, silent final letters, ʃ+y, -ière/-ier, loanwords
  ...([
    'chanson', 'printemps', 'longtemps', 'enfant', 'silence', 'danse', 'chance', 'romance',
    'ambiance', 'nuance', 'vengeance', 'absence', 'présence', 'patience', 'conscience', 'confiance',
    'espérance', 'souffrance', 'tendresse', 'tristesse', 'promesse', 'jeunesse', 'sagesse', 'richesse',
    'chute', 'chuter', 'parachute', 'bûche', 'ruche', 'touche', 'bouche', 'douche',
    'mouche', 'gauche', 'chemin', 'jardin', 'destin', 'festin', 'refrain', 'soudain',
    'lointain', 'certain', 'humain', 'parfum', 'aucun', 'chacun', 'commun', 'emprunt',
    'maison', 'saison', 'raison', 'horizon', 'frisson', 'poison', 'prison', 'boisson',
    'garçon', 'leçon', 'façon', 'soupçon', 'balcon', 'flocon', 'dragon', 'wagon',
    'crayon', 'rayon', 'brouillard', 'regard', 'hasard', 'retard', 'départ', 'rempart',
    'bouclier', 'quartier', 'sentier', 'métier', 'chantier', 'papier', 'cahier', 'panier',
    'clavier', 'janvier', 'février', 'ouvrier', 'guerrier', 'courrier', 'sorcier', 'glacier',
    'dossier', 'escalier', 'chevalier', 'aventurier', 'rivière', 'prière', 'frontière', 'bannière',
    'clairière', 'poussière', 'paupière', 'sorcière', 'chaumière', 'verrière', 'barrière', 'carrière',
    'temps', 'corps', 'poids', 'doigt', 'vingt', 'nuit', 'bruit', 'fruit',
    'pont', 'front', 'mont', 'fond', 'rond', 'blond', 'grand', 'vent',
    'cent', 'dent', 'lent', 'sang', 'rang', 'banc', 'champ', 'camp',
    'loup', 'coup', 'trop', 'galop', 'sirop', 'drap', 'bas', 'pas',
    'bras', 'gras', 'tas', 'cas', 'las', 'dos', 'gros', 'clos',
    'flots', 'mots', 'héros', 'repos', 'propos', 'chaos', 'velours', 'secours',
  ].map((word) => ({ lang: 'fr-fr', word, category: 'fr_nasal_silent', target: null }))),

  // 6. Italian palatal glides (f/p/k/ts/n + j), intervocalic i -> y, geminates
  ...([
    'fiore', 'fiume', 'fianco', 'fiato', 'fiaba', 'fiasco', 'fiamme', 'fiammata',
    'pioggia-free-piazza-free', 'pieno', 'pietra', 'pianto', 'pianta', 'piatto', 'piombo', 'piuma',
    'chiaro', 'chiesa', 'chiave', 'chiamare', 'chiuso', 'chiunque', 'chiodo', 'chioma',
    'bianco', 'biondo', 'biglietto', 'biasimo', 'noia', 'baia', 'paia', 'buio',
    'cuoio', 'gioioso', 'gioiello', 'gaio', 'saio', 'maiale', 'operaio', 'notaio',
    'febbraio', 'gennaio', 'maggio', 'raggio', 'viaggio', 'coraggio', 'messaggio', 'paesaggio',
    'passaggio', 'villaggio', 'formaggio', 'assaggio', 'vantaggio', 'ostaggio', 'pomeriggio', 'parcheggio',
    'spiaggia', 'saggia', 'loggia', 'foggia', 'scheggia', 'gregge', 'regge', 'legge',
    'dubbio', 'sabbia', 'rabbia', 'gabbia', 'nebbia', 'fibbia', 'labbro', 'fabbro',
    'terra', 'guerra', 'ferro', 'carro', 'torre', 'correre', 'errore', 'terrore',
  ].filter((w) => !w.includes('free')).map((word) => ({ lang: 'it', word, category: 'it_palatal_gem', target: null }))),

  // 7. Spanish clusters & diphthongs
  ...([
    'estrella', 'sombra', 'brisa', 'primavera', 'mariposa', 'esperanza', 'melodía', 'armonía',
    'alegría', 'fantasía', 'travesía', 'compañía', 'lejanía', 'cercanía', 'nochebuena', 'amanecer',
    'atardecer', 'anochecer', 'renacer', 'florecer', 'despertar', 'soñar', 'llorar', 'brillar',
    'abrazar', 'besarte', 'olvidar', 'recordar', 'escapar', 'volar', 'cruzar', 'alcanzar',
  ].map((word) => ({ lang: 'es', word, category: 'es_lyric', target: null }))),
];

async function main() {
  const blocked = buildBlockedSets();
  const espeakMod = await import(
    pathToFileURL(path.join(ROOT, 'apps/dugonginaja/public/espeak/espeak-core-v1.js')).href
  );
  const dataBuf = fs.readFileSync(
    path.join(ROOT, 'apps/dugonginaja/public/espeak/espeak-core-v1.data')
  ).buffer;
  const emMod = await espeakMod.default({
    getPreloadedPackage: () => dataBuf,
    print: () => {},
    printErr: () => {},
  });
  const espeak = new emMod.eSpeakNGWorker();

  const byLang = {};
  for (const item of AUG_SPECS) {
    (byLang[item.lang] ??= []).push(item);
  }

  fs.mkdirSync(OUT_DIR, { recursive: true });
  const rows = [];
  const seen = new Set();
  let droppedBlocked = 0;

  for (const [lang, items] of Object.entries(byLang)) {
    const voice = VOICE_MAP[lang];
    const rc = espeak.set_voice(voice, 0);
    if (rc !== 0) throw new Error(`eSpeak set_voice(${voice}) failed with ${rc}`);
    for (const item of items) {
      const kNfc = `${lang}|${normNfc(item.word)}`;
      const kLoose = `${lang}|${normLoose(item.word)}`;
      if (blocked.nfc.has(kNfc) || blocked.loose.has(kLoose)) {
        droppedBlocked += 1;
        continue;
      }
      if (seen.has(kNfc)) continue;
      seen.add(kNfc);

      const res = espeak.synthesize_ipa(item.word);
      const ipa = String(res?.ipa || '')
        .replace(/\([a-zA-Z0-9_-]{1,12}\)/g, '')
        .trim()
        .replace(/\s+/g, '_');
      if (!ipa) continue;
      rows.push({
        lang,
        word: item.word,
        ipa,
        category: item.category,
        target: item.target,
      });
    }
  }

  fs.writeFileSync(OUT_PATH, rows.map((r) => JSON.stringify(r)).join('\n') + '\n', 'utf8');
  console.log(
    `[export_aug_v21_ipa] Exported ${rows.length} clean augmentation rows -> ${OUT_PATH} ` +
      `(dropped ${droppedBlocked} blocked eval overlaps)`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
