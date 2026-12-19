'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  clearCustomDict,
  exportCustomDictJson,
  loadCustomDict,
  removeCustomDictEntry,
  saveCustomDictEntry,
  type CustomDictMap,
} from '@/lib/custom-dict';
import { triggerTextDownload } from '@/lib/export/subtitles';
import {
  clearHistoryEntries,
  loadHistory,
  removeHistoryEntry,
  saveHistoryEntry,
  type HistoryItem,
} from '@/lib/history';
import {
  DEFAULT_TARGET_SCRIPT,
  TARGET_SCRIPT_STORAGE_KEY,
  isValidTargetScript,
} from '@/lib/languages';
import type {
  ReadingStyle,
  SourceLanguageSelection,
  TargetScript,
  TranslateTargetLang,
} from '@/lib/types';

const THEME_STORAGE_KEY = 'dugongin-theme';
const PARTICLES_STORAGE_KEY = 'dugongin-particles-enabled';
const SHOW_TRANSLATION_STORAGE_KEY = 'dugongin-show-translation';
const TRANSLATION_LANG_STORAGE_KEY = 'dugongin-translation-lang';

type Theme = 'light' | 'dark';
type HistoryEntryInput = Parameters<typeof saveHistoryEntry>[0];

export interface PreferencesContextValue {
  theme: Theme;
  toggleTheme: () => void;

  targetScript: TargetScript;
  changeTargetScript: (next: TargetScript) => void;
  readingStyle: ReadingStyle;
  setReadingStyle: (next: ReadingStyle) => void;
  toggleReadingStyle: () => void;
  protectEntities: boolean;
  setProtectEntities: (next: boolean) => void;
  toggleProtectEntities: () => void;
  convertEnglishInMixed: boolean;
  setConvertEnglishInMixed: (next: boolean) => void;
  toggleConvertEnglishInMixed: () => void;
  showTranslation: boolean;
  setShowTranslation: (next: boolean) => void;
  toggleShowTranslation: () => void;
  translationTargetLang: TranslateTargetLang;
  setTranslationTargetLang: (next: TranslateTargetLang) => void;
  selectedLang: SourceLanguageSelection;
  setSelectedLang: (next: SourceLanguageSelection) => void;

  customDict: CustomDictMap;
  saveCustomWord: (sourceText: string, customReading: string) => void;
  resetCustomWord: (sourceText: string) => void;
  clearAllCustomDict: () => void;
  exportCustomDict: () => void;

  particlesEnabled: boolean;
  toggleParticles: () => void;

  historyItems: HistoryItem[];
  historyOpen: boolean;
  setHistoryOpen: (open: boolean) => void;
  recordHistory: (entry: HistoryEntryInput) => void;
  deleteHistory: (id: string) => void;
  clearHistory: () => void;
}

const PreferencesContext = createContext<PreferencesContextValue | null>(null);

/**
 * SSR note: every first render uses deterministic defaults. window / localStorage /
 * documentElement are only touched inside useEffect or event handlers, so server HTML and
 * the first client render always match.
 */
export function PreferencesProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<Theme>('light');
  const [selectedLang, setSelectedLang] = useState<SourceLanguageSelection>('auto');
  const [readingStyle, setReadingStyle] = useState<ReadingStyle>('santai');
  const [targetScript, setTargetScript] = useState<TargetScript>(DEFAULT_TARGET_SCRIPT);
  const [protectEntities, setProtectEntities] = useState<boolean>(true);
  const [convertEnglishInMixed, setConvertEnglishInMixed] = useState<boolean>(true);
  const [showTranslation, setShowTranslationState] = useState<boolean>(false);
  const [translationTargetLang, setTranslationTargetLangState] =
    useState<TranslateTargetLang>('id');
  const [particlesEnabled, setParticlesEnabled] = useState<boolean>(true);
  const [customDict, setCustomDict] = useState<CustomDictMap>({});
  const [historyItems, setHistoryItems] = useState<HistoryItem[]>([]);
  const [historyOpen, setHistoryOpen] = useState<boolean>(false);

  useEffect(() => {
    const current = document.documentElement.dataset.theme;
    if (current === 'dark' || current === 'light') {
      setTheme(current);
    }
    setCustomDict(loadCustomDict());
    setHistoryItems(loadHistory());

    try {
      if (localStorage.getItem(PARTICLES_STORAGE_KEY) === '0') setParticlesEnabled(false);
    } catch {
      // Ignore storage errors
    }

    try {
      const savedScript =
        localStorage.getItem(TARGET_SCRIPT_STORAGE_KEY) ??
        localStorage.getItem('dugongin-target-script');
      if (isValidTargetScript(savedScript)) {
        setTargetScript(savedScript);
      }
    } catch {
      // Ignore storage errors
    }

    try {
      if (localStorage.getItem(SHOW_TRANSLATION_STORAGE_KEY) === '1') {
        setShowTranslationState(true);
      }
      const savedTransLang = localStorage.getItem(TRANSLATION_LANG_STORAGE_KEY);
      if (savedTransLang === 'id' || savedTransLang === 'en') {
        setTranslationTargetLangState(savedTransLang);
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next: Theme = prev === 'light' ? 'dark' : 'light';
      document.documentElement.dataset.theme = next;
      document.documentElement.style.colorScheme = next;
      try {
        localStorage.setItem(THEME_STORAGE_KEY, next);
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }, []);

  const toggleParticles = useCallback(() => {
    setParticlesEnabled((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(PARTICLES_STORAGE_KEY, next ? '1' : '0');
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }, []);

  const changeTargetScript = useCallback((nextScript: TargetScript) => {
    setTargetScript(nextScript);
    try {
      localStorage.setItem(TARGET_SCRIPT_STORAGE_KEY, nextScript);
    } catch {
      // Ignore storage errors
    }
  }, []);

  const toggleReadingStyle = useCallback(
    () => setReadingStyle((prev) => (prev === 'santai' ? 'rapi' : 'santai')),
    []
  );
  const toggleProtectEntities = useCallback(() => setProtectEntities((v) => !v), []);
  const toggleConvertEnglishInMixed = useCallback(
    () => setConvertEnglishInMixed((v) => !v),
    []
  );

  const setShowTranslation = useCallback((next: boolean) => {
    setShowTranslationState(next);
    try {
      localStorage.setItem(SHOW_TRANSLATION_STORAGE_KEY, next ? '1' : '0');
    } catch {
      // Ignore storage errors
    }
  }, []);

  const toggleShowTranslation = useCallback(() => {
    setShowTranslationState((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(SHOW_TRANSLATION_STORAGE_KEY, next ? '1' : '0');
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }, []);

  const setTranslationTargetLang = useCallback((next: TranslateTargetLang) => {
    setTranslationTargetLangState(next);
    try {
      localStorage.setItem(TRANSLATION_LANG_STORAGE_KEY, next);
    } catch {
      // Ignore storage errors
    }
  }, []);

  const saveCustomWord = useCallback((sourceText: string, customReading: string) => {
    setCustomDict(saveCustomDictEntry(sourceText, customReading));
  }, []);
  const resetCustomWord = useCallback((sourceText: string) => {
    setCustomDict(removeCustomDictEntry(sourceText));
  }, []);
  const clearAllCustomDict = useCallback(() => {
    setCustomDict(clearCustomDict());
  }, []);
  const exportCustomDict = useCallback(() => {
    const json = exportCustomDictJson(customDict);
    triggerTextDownload('dugonginaja-kamus.json', json, 'application/json;charset=utf-8');
  }, [customDict]);

  const recordHistory = useCallback((entry: HistoryEntryInput) => {
    setHistoryItems(saveHistoryEntry(entry));
  }, []);
  const deleteHistory = useCallback((id: string) => {
    setHistoryItems(removeHistoryEntry(id));
  }, []);
  const clearHistory = useCallback(() => {
    setHistoryItems(clearHistoryEntries());
  }, []);

  const value = useMemo<PreferencesContextValue>(
    () => ({
      theme,
      toggleTheme,
      targetScript,
      changeTargetScript,
      readingStyle,
      setReadingStyle,
      toggleReadingStyle,
      protectEntities,
      setProtectEntities,
      toggleProtectEntities,
      convertEnglishInMixed,
      setConvertEnglishInMixed,
      toggleConvertEnglishInMixed,
      showTranslation,
      setShowTranslation,
      toggleShowTranslation,
      translationTargetLang,
      setTranslationTargetLang,
      selectedLang,
      setSelectedLang,
      customDict,
      saveCustomWord,
      resetCustomWord,
      clearAllCustomDict,
      exportCustomDict,
      particlesEnabled,
      toggleParticles,
      historyItems,
      historyOpen,
      setHistoryOpen,
      recordHistory,
      deleteHistory,
      clearHistory,
    }),
    [
      theme,
      toggleTheme,
      targetScript,
      changeTargetScript,
      readingStyle,
      toggleReadingStyle,
      protectEntities,
      toggleProtectEntities,
      convertEnglishInMixed,
      toggleConvertEnglishInMixed,
      showTranslation,
      setShowTranslation,
      toggleShowTranslation,
      translationTargetLang,
      setTranslationTargetLang,
      selectedLang,
      customDict,
      saveCustomWord,
      resetCustomWord,
      clearAllCustomDict,
      exportCustomDict,
      particlesEnabled,
      toggleParticles,
      historyItems,
      historyOpen,
      recordHistory,
      deleteHistory,
      clearHistory,
    ]
  );

  return <PreferencesContext.Provider value={value}>{children}</PreferencesContext.Provider>;
}

export function usePreferences(): PreferencesContextValue {
  const ctx = useContext(PreferencesContext);
  if (!ctx) throw new Error('usePreferences must be used inside <PreferencesProvider>');
  return ctx;
}
