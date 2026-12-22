import { t, tr, type MessageKey } from './i18n';

/**
 * The weekly league. It runs on this device only: the other names are practice partners whose XP follows
 * a fixed plan for the week, and the screens say so. Real XP decides the rank of the learner.
 */
export const LEAGUES = [
  { id: 'perunggu' },
  { id: 'perak' },
  { id: 'emas' },
  { id: 'safir' },
  { id: 'rubi' },
  { id: 'zamrud' },
  { id: 'berlian' },
] as const;
export type LeagueZone = 'promotion' | 'safe' | 'demotion';

export interface LeagueResult {
  from: number;
  to: number;
  rank: number;
}
export interface LeagueState {
  /** Monday of the week `xp` belongs to. */
  week: string;
  /** Index in LEAGUES. */
  tier: number;
  /** XP this week, in every language together. 0: not taking part yet. */
  xp: number;
  /** Rank the learner last saw, so the page can show the climb. */
  seenRank: number | null;
  /** How the previous week ended, until the learner has seen it. */
  result: LeagueResult | null;
}
export interface Standing {
  id: string;
  name: string;
  xp: number;
  you: boolean;
  rank: number;
  zone: LeagueZone;
}

export const GROUP_SIZE = 15;
export const PROMOTED = 5;
export const DEMOTED = 4;
export const leagueName = (tier: number): string => t(`league.name${tier}` as MessageKey);
const TOP_TIER = LEAGUES.length - 1;
const DAY_MS = 86_400_000;

export const PARTNERS = [
  'Penyu Rajin', 'Cumi Lincah', 'Bintang Laut', 'Kuda Laut', 'Pari Tenang', 'Udang Pagi', 'Gurita Sibuk', 'Kerang Hijau',
  'Lumba Ceria', 'Kepiting Malam', 'Ikan Badut', 'Paus Santai', 'Ubur-ubur', 'Teri Kecil', 'Belut Kilat', 'Camar Senja',
  'Kakap Merah', 'Anemon', 'Hiu Ramah', 'Buntal Gembul',
] as const;
/** XP of the busiest partner by the end of the week, per league. */
const PACE = [420, 560, 730, 920, 1140, 1400, 1700] as const;

const pad = (n: number) => String(n).padStart(2, '0');
const isoOf = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const dateOf = (iso: string) => new Date(`${iso}T00:00:00`);

/** Monday of the week, in local time. */
export function weekOf(now: Date = new Date()): string {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return isoOf(d);
}
function endOfWeek(week: string): Date {
  const d = dateOf(week);
  d.setDate(d.getDate() + 7);
  return d;
}
export function daysLeft(now: Date = new Date()): number {
  return Math.max(1, Math.ceil((endOfWeek(weekOf(now)).getTime() - now.getTime()) / DAY_MS));
}

export const emptyLeague = (now: Date = new Date()): LeagueState => ({ week: weekOf(now), tier: 0, xp: 0, seenRank: null, result: null });

/** Same week, league and partner: same number, on every visit. */
function random(seed: string): () => number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i += 1) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  };
}

/** Partners study a few times a week, at hours of their own; their XP only ever grows. */
function partnerXp(week: string, tier: number, place: number, now: Date): number {
  const rand = random(`${week}:${tier}:${place}`);
  const strength = 0.08 + 0.92 * ((place + 0.5) / (GROUP_SIZE - 1)) ** 1.5;
  const total = PACE[tier] * strength * (0.9 + 0.2 * rand());
  const sessions = 4 + Math.floor(rand() * 5);
  const share = (now.getTime() - dateOf(week).getTime()) / (7 * DAY_MS);
  let done = 0;
  for (let i = 0; i < sessions; i += 1) if ((i + rand()) / sessions <= share) done += 1;
  return Math.round((total * done) / sessions / 5) * 5;
}

function zoneOf(rank: number, tier: number): LeagueZone {
  if (tier < TOP_TIER && rank <= PROMOTED) return 'promotion';
  if (tier > 0 && rank > GROUP_SIZE - DEMOTED) return 'demotion';
  return 'safe';
}

export function standings(league: Pick<LeagueState, 'week' | 'tier' | 'xp'>, name: string, now: Date = new Date()): Standing[] {
  const order = random(`${league.week}:${league.tier}:nama`);
  const names = [...PARTNERS].map((n) => [order(), n] as const).sort((a, b) => a[0] - b[0]).slice(0, GROUP_SIZE - 1);
  const at = new Date(Math.min(now.getTime(), endOfWeek(league.week).getTime() - 1));
  return [
    ...names.map(([, partner], place) => ({ id: partner, name: tr(partner), xp: partnerXp(league.week, league.tier, place, at), you: false })),
    { id: 'you', name, xp: league.xp, you: true },
  ]
    // Equal XP: the learner goes first.
    .sort((a, b) => b.xp - a.xp || Number(b.you) - Number(a.you) || a.name.localeCompare(b.name))
    .map((row, i) => ({ ...row, rank: i + 1, zone: zoneOf(i + 1, league.tier) }));
}

/** Null until the first XP of the week. */
export function placeOf(league: Pick<LeagueState, 'week' | 'tier' | 'xp'>, now: Date = new Date()): { rank: number; zone: LeagueZone } | null {
  if (league.xp <= 0) return null;
  const { rank, zone } = standings(league, '', now).find((row) => row.you)!;
  return { rank, zone };
}

/** Closes the week that is over. Weeks without any XP cost nothing. */
export function settleLeague(league: LeagueState, now: Date = new Date()): LeagueState {
  const week = weekOf(now);
  // A clock that was set back must not open the same week twice.
  if (league.week >= week) return league;
  const place = placeOf(league, endOfWeek(league.week));
  if (!place) return { ...league, week, xp: 0, seenRank: null };
  const to = league.tier + (place.zone === 'promotion' ? 1 : place.zone === 'demotion' ? -1 : 0);
  return { week, tier: to, xp: 0, seenRank: null, result: { from: league.tier, to, rank: place.rank } };
}

export function sanitizeLeague(raw: unknown, now: Date = new Date()): LeagueState {
  const l = (raw && typeof raw === 'object' ? raw : {}) as Partial<LeagueState>;
  const whole = (v: unknown, max: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(0, Math.floor(v))) : null);
  if (typeof l.week !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(l.week) || Number.isNaN(dateOf(l.week).getTime())) return emptyLeague(now);
  const r = l.result;
  const [from, to, rank] = [whole(r?.from, TOP_TIER), whole(r?.to, TOP_TIER), whole(r?.rank, GROUP_SIZE)];
  return settleLeague(
    {
      week: l.week,
      tier: whole(l.tier, TOP_TIER) ?? 0,
      xp: whole(l.xp, 1_000_000) ?? 0,
      seenRank: whole(l.seenRank, GROUP_SIZE) || null,
      result: from !== null && to !== null && rank ? { from, to, rank } : null,
    },
    now
  );
}

export interface LessonGain {
  base: number;
  accuracy: number;
  combo: number;
  streak: number;
  total: number;
}
/** XP of a lesson: the lesson itself, a clean run, right answers in a row and the days in a row. */
export function lessonGain(base: number, { accuracy, bestRow, streakDays }: { accuracy: number; bestRow: number; streakDays: number }): LessonGain {
  const parts = {
    base,
    accuracy: accuracy >= 100 ? 5 : accuracy >= 90 ? 3 : 0,
    combo: bestRow >= 5 ? 5 : bestRow >= 3 ? 2 : 0,
    streak: Math.min(5, Math.max(0, streakDays - 1)),
  };
  return { ...parts, total: parts.base + parts.accuracy + parts.combo + parts.streak };
}
