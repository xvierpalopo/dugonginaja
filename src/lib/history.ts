import type { AppMode, ReadingStyle, SourceLanguageSelection } from './types';

export const HISTORY_STORAGE_KEY = 'dugongin-history';
export const MAX_HISTORY_ITEMS = 8;

export interface HistoryItem {
  id: string;
  mode: AppMode;
  title: string;
  sourceText: string;
  sourceLang: SourceLanguageSelection;
  readingStyle: ReadingStyle;
  protectEntities: boolean;
  youtubeUrl?: string;
  syncOffsetSec?: number;
  updatedAt: number;
}

export function loadHistory(): HistoryItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (x): x is HistoryItem =>
        Boolean(x) &&
        typeof x === 'object' &&
        typeof (x as HistoryItem).id === 'string' &&
        typeof (x as HistoryItem).sourceText === 'string'
    );
  } catch {
    return [];
  }
}

function persistHistory(items: HistoryItem[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      HISTORY_STORAGE_KEY,
      JSON.stringify(items.slice(0, MAX_HISTORY_ITEMS))
    );
  } catch {
    // Ignore quota errors
  }
}

export function deriveHistoryTitle(
  sourceText: string,
  explicitTitle?: string
): string {
  if (explicitTitle && explicitTitle.trim()) {
    return explicitTitle.trim().slice(0, 64);
  }
  const firstLine = sourceText
    .replace(/\[\d{1,3}:\d{2}(?:[.:]\d{1,3})?\]/g, '')
    .split('\n')
    .map((l) => l.trim())
    .find((l) => l.length > 0 && !/^\[(ti|ar|al|by):/i.test(l));
  if (!firstLine) return 'Catatan Tanpa Judul';
  return firstLine.length > 52 ? `${firstLine.slice(0, 52)}...` : firstLine;
}

export function saveHistoryEntry(
  entry: Omit<HistoryItem, 'id' | 'updatedAt' | 'title'> & { title?: string }
): HistoryItem[] {
  const trimmed = entry.sourceText.trim();
  if (trimmed.length < 4) return loadHistory();

  const title = deriveHistoryTitle(trimmed, entry.title);
  const current = loadHistory();
  const normalizedKey = `${entry.mode}:${trimmed.slice(0, 120)}:${entry.youtubeUrl ?? ''}`;

  const deduped = current.filter((item) => {
    const itemKey = `${item.mode}:${item.sourceText.trim().slice(0, 120)}:${item.youtubeUrl ?? ''}`;
    return itemKey !== normalizedKey;
  });

  const next: HistoryItem[] = [
    {
      ...entry,
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      title,
      sourceText: entry.sourceText,
      updatedAt: Date.now(),
    },
    ...deduped,
  ].slice(0, MAX_HISTORY_ITEMS);

  persistHistory(next);
  return next;
}

export function removeHistoryEntry(id: string): HistoryItem[] {
  const next = loadHistory().filter((item) => item.id !== id);
  persistHistory(next);
  return next;
}

export function clearHistoryEntries(): HistoryItem[] {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(HISTORY_STORAGE_KEY);
    } catch {
      // Ignore
    }
  }
  return [];
}
