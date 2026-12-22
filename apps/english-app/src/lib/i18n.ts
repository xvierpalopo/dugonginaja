import messages from '@/messages/id.json';
import { createStore } from './store';

/** The language of the app itself. What somebody learns is `courseId`, which is never the same one. */
export type UiLocale = 'id' | 'en' | 'ja' | 'ko';
export type MessageKey = keyof typeof messages;
type Messages = Record<MessageKey, string>;
/** Translations of lesson texts, keyed by the Indonesian original. */
type Content = Record<string, string>;

export const DEFAULT_UI_LOCALE: UiLocale = 'id';
export const UI_LOCALES: readonly { id: UiLocale; name: string }[] = [
  { id: 'id', name: 'Bahasa Indonesia' },
  { id: 'en', name: 'English' },
  { id: 'ja', name: '日本語' },
  { id: 'ko', name: '한국어' },
];
const INTL: Readonly<Record<UiLocale, string>> = { id: 'id-ID', en: 'en-US', ja: 'ja-JP', ko: 'ko-KR' };

export const isUiLocale = (value: unknown): value is UiLocale => UI_LOCALES.some(({ id }) => id === value);

/** Everybody downloads Indonesian; the other languages come when somebody picks them. */
const FILES: Readonly<Record<Exclude<UiLocale, 'id'>, () => Promise<[{ default: unknown }, { default: unknown }]>>> = {
  en: () => Promise.all([import('@/messages/en.json'), import('@/messages/content.en.json')]),
  ja: () => Promise.all([import('@/messages/ja.json'), import('@/messages/content.ja.json')]),
  ko: () => Promise.all([import('@/messages/ko.json'), import('@/messages/content.ko.json')]),
};
const loaded: Partial<Record<UiLocale, { messages: Messages; content: Content }>> = { id: { messages, content: {} } };
const store = createStore<UiLocale>(DEFAULT_UI_LOCALE);
let wanted: UiLocale = DEFAULT_UI_LOCALE;

/** Resolves once the texts are there. A failed download keeps the language that is on screen. */
export async function setUiLocale(next: UiLocale): Promise<UiLocale> {
  wanted = next;
  if (!loaded[next] && next !== 'id') {
    try {
      const [ui, content] = await FILES[next]();
      loaded[next] = { messages: ui.default as Messages, content: content.default as Content };
    } catch {
      return store.get();
    }
  }
  if (wanted === next && store.get() !== next) store.set(next);
  return store.get();
}
export const uiLocale = (): UiLocale => store.get();
/** For the hook; server pages read this file too, so it lives in hooks/useUiLocale.ts. */
export const onUiLocale = store.subscribe;

const texts = () => loaded[store.get()] ?? loaded.id!;

/** A text of the app; `{name}` is filled in from `vars`. */
export function t(key: MessageKey, vars?: Readonly<Record<string, string | number>>): string {
  const text = texts().messages[key] ?? messages[key];
  return vars ? text.replace(/\{(\w+)\}/g, (whole, name: string) => String(vars[name] ?? whole)) : text;
}
/** A lesson text in the language of the app. */
export const tr = (original: string): string => texts().content[original] ?? original;
export const hasTranslation = (original: string): boolean => Object.hasOwn(texts().content, original);

export const formatNumber = (n: number): string => new Intl.NumberFormat(INTL[store.get()]).format(n);
/** Speech and number formats share these tags. */
export const intlLocale = (): string => INTL[store.get()];
