import { useSyncExternalStore } from 'react';
import { DEFAULT_UI_LOCALE, onUiLocale, uiLocale, type UiLocale } from '@/lib/i18n';

export const useUiLocale = (): UiLocale => useSyncExternalStore(onUiLocale, uiLocale, () => DEFAULT_UI_LOCALE);
