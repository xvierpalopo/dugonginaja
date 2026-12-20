export type SpotifyPlaybackMode =
  | 'spotify-premium-desktop'
  | 'spotify-free'
  | 'spotify-mobile'
  | 'guest-youtube';

export type SpotifyAuthErrorKind =
  | 'dev-mode-forbidden'
  | 'unauthorized'
  | 'cancelled'
  | 'missing-code'
  | 'invalid-state'
  | 'token-exchange'
  | 'network'
  | 'unknown';

export interface SpotifyDeviceSignals {
  userAgent?: string;
  platform?: string;
  maxTouchPoints?: number;
  hasMediaKeySystemAccess?: boolean;
}

export interface SpotifyCapabilityInput {
  isConnected: boolean;
  product?: string | null;
  isPremium?: boolean;
  isDesktop: boolean;
  emeSupported?: boolean;
  sdkFailed?: boolean;
  devModeBlocked?: boolean;
}

export interface SpotifyPlaybackCapability {
  mode: SpotifyPlaybackMode;
  audioEngine: 'spotify-sdk' | 'youtube';
  canUseSpotifySdk: boolean;
  libraryEnabled: boolean;
  badgeLabel: string;
  shortNote: string;
}

export interface ClassifiedSpotifyAuthError {
  kind: SpotifyAuthErrorKind;
  title: string;
  message: string;
  isDevMode403: boolean;
}

/** Shared pre-login transparency notes rendered across Welcome, TopBar, and Spotify panels. */
export const SPOTIFY_PRE_LOGIN_NOTES: readonly string[] = [
  'Tanpa login pun semua fitur karaoke, lirik, dan cara baca tetap jalan penuh lewat YouTube.',
  'Login Spotify menyinkronkan playlist, lagu favorit, dan rekomendasi personal di semua perangkat.',
  'Audio Spotify langsung aktif khusus akun Premium di browser desktop. Untuk akun Free atau saat buka di HP, audio otomatis diputar lewat YouTube.',
];

const MOBILE_UA_RE =
  /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|Mobile/i;

/** Returns true on desktop browsers (excludes phones, tablets, and iPadOS Safari desktop UA). */
export function detectIsDesktopBrowser(signals?: SpotifyDeviceSignals): boolean {
  if (signals) {
    const ua = signals.userAgent ?? '';
    const isMobileUa = MOBILE_UA_RE.test(ua);
    const isIpadOs =
      signals.platform === 'MacIntel' && (signals.maxTouchPoints ?? 0) > 1;
    return !isMobileUa && !isIpadOs;
  }

  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return false;
  }

  return detectIsDesktopBrowser({
    userAgent: navigator.userAgent || '',
    platform: navigator.platform || '',
    maxTouchPoints:
      typeof navigator.maxTouchPoints === 'number' ? navigator.maxTouchPoints : 0,
  });
}

/** Checks whether Encrypted Media Extensions (EME) required by Spotify Web Playback SDK exists. */
export function detectEmeSupport(signals?: Pick<SpotifyDeviceSignals, 'hasMediaKeySystemAccess'>): boolean {
  if (signals && typeof signals.hasMediaKeySystemAccess === 'boolean') {
    return signals.hasMediaKeySystemAccess;
  }
  if (typeof navigator === 'undefined') return false;
  return typeof navigator.requestMediaKeySystemAccess === 'function';
}

/**
 * Pure capability state machine deciding whether audio plays via Spotify Web Playback SDK
 * or automatically routes through YouTube while keeping personal Spotify libraries active.
 */
export function resolveSpotifyCapability(
  input: SpotifyCapabilityInput
): SpotifyPlaybackCapability {
  if (input.devModeBlocked || !input.isConnected) {
    return {
      mode: 'guest-youtube',
      audioEngine: 'youtube',
      canUseSpotifySdk: false,
      libraryEnabled: false,
      badgeLabel: 'Mode YouTube',
      shortNote: input.devModeBlocked
        ? 'Akun Spotify belum terdaftar di akses beta. Semua fitur karaoke tetap jalan penuh lewat YouTube.'
        : 'Semua fitur karaoke, lirik, dan cara baca aktif penuh lewat YouTube tanpa perlu login.',
    };
  }

  const premium =
    Boolean(input.isPremium) || (input.product ?? '').trim().toLowerCase() === 'premium';

  if (!input.isDesktop) {
    return {
      mode: 'spotify-mobile',
      audioEngine: 'youtube',
      canUseSpotifySdk: false,
      libraryEnabled: true,
      badgeLabel: 'Spotify + Audio YouTube (Browser HP)',
      shortNote:
        'Playlist, lagu favorit, dan rekomendasi tetap tersinkron. Audio diputar lewat YouTube karena browser HP tidak mendukung pemutar web Spotify.',
    };
  }

  if (!premium) {
    return {
      mode: 'spotify-free',
      audioEngine: 'youtube',
      canUseSpotifySdk: false,
      libraryEnabled: true,
      badgeLabel: 'Spotify + Audio YouTube (Akun Free)',
      shortNote:
        'Playlist, lagu favorit, dan rekomendasi tetap aktif penuh. Audio otomatis diputar lewat YouTube untuk akun Spotify Free.',
    };
  }

  if (input.emeSupported === false || input.sdkFailed) {
    return {
      mode: 'spotify-premium-desktop',
      audioEngine: 'youtube',
      canUseSpotifySdk: false,
      libraryEnabled: true,
      badgeLabel: 'Spotify + Audio YouTube',
      shortNote:
        'Pemutar web Spotify tidak aktif di browser ini, jadi audio otomatis beralih ke YouTube agar karaoke tetap jalan.',
    };
  }

  return {
    mode: 'spotify-premium-desktop',
    audioEngine: 'spotify-sdk',
    canUseSpotifySdk: true,
    libraryEnabled: true,
    badgeLabel: 'Spotify Premium',
    shortNote:
      'Audio Spotify langsung aktif di browser desktop ini. Jika kendala muncul, pemutaran otomatis beralih ke YouTube.',
  };
}

const DEV_MODE_MESSAGE_RE =
  /not\s*registered|allowlist|developer\.spotify\.com|development\s*mode|akses\s*beta|belum\s*terdaftar/i;

/** Detects Spotify Development Mode HTTP 403 allowlist blocks cleanly across API responses and thrown errors. */
export function isSpotifyDevModeError(status?: number | null, message?: string | null): boolean {
  if (status === 403 && (!message || DEV_MODE_MESSAGE_RE.test(message) || /forbidden/i.test(message))) {
    return true;
  }
  return Boolean(message && DEV_MODE_MESSAGE_RE.test(message));
}

/** Converts raw Spotify auth/callback errors into friendly Indonesian guidance. */
export function classifySpotifyAuthError(err: unknown): ClassifiedSpotifyAuthError {
  const status =
    typeof err === 'object' && err !== null && 'status' in err
      ? Number((err as { status?: unknown }).status)
      : null;
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code ?? '')
      : '';
  const rawMessage =
    err instanceof Error
      ? err.message
      : typeof err === 'string'
        ? err
        : '';

  if (
    code === 'dev-mode-forbidden' ||
    (status === 403 && rawMessage !== 'missing-playlist-scope') ||
    DEV_MODE_MESSAGE_RE.test(rawMessage)
  ) {
    return {
      kind: 'dev-mode-forbidden',
      title: 'Akun Belum Terdaftar di Akses Beta',
      message:
        'Akun Spotify ini belum terdaftar di daftar akses beta DugonginAja. Tenang, kamu tetap bisa langsung karaoke penuh lewat YouTube tanpa perlu login.',
      isDevMode403: true,
    };
  }

  if (status === 401 || code === 'unauthorized') {
    return {
      kind: 'unauthorized',
      title: 'Sesi Spotify Berakhir',
      message: 'Sesi Spotify sudah habis. Hubungkan ulang akunmu atau lanjut lewat YouTube.',
      isDevMode403: false,
    };
  }

  if (code === 'cancelled' || /dibatalkan|access_denied/i.test(rawMessage)) {
    return {
      kind: 'cancelled',
      title: 'Koneksi Spotify Dibatalkan',
      message: 'Kamu membatalkan koneksi Spotify. Semua lagu tetap bisa diputar lewat YouTube.',
      isDevMode403: false,
    };
  }

  if (code === 'missing-code') {
    return {
      kind: 'missing-code',
      title: 'Kode Konfirmasi Tidak Ditemukan',
      message: 'Proses masuk Spotify tidak lengkap. Coba hubungkan lagi atau lanjut lewat YouTube.',
      isDevMode403: false,
    };
  }

  if (code === 'invalid-state' || /tidak valid atau kedaluwarsa/i.test(rawMessage)) {
    return {
      kind: 'invalid-state',
      title: 'Sesi Masuk Kedaluwarsa',
      message:
        'Sesi login Spotify habis atau terbuka di tab berbeda. Coba hubungkan lagi dari halaman utama.',
      isDevMode403: false,
    };
  }

  if (/failed to fetch|networkerror|offline|jaringan/i.test(rawMessage)) {
    return {
      kind: 'network',
      title: 'Koneksi Terputus',
      message:
        'Tidak bisa menghubungi server Spotify. Periksa koneksi internetmu atau lanjut lewat YouTube.',
      isDevMode403: false,
    };
  }

  if (code === 'token-exchange') {
    return {
      kind: 'token-exchange',
      title: 'Belum Berhasil Terhubung',
      message:
        'Tidak bisa menyelesaikan login Spotify saat ini. Coba beberapa saat lagi atau lanjut lewat YouTube.',
      isDevMode403: false,
    };
  }

  return {
    kind: 'unknown',
    title: 'Belum Berhasil Terhubung',
    message: rawMessage || 'Gagal menghubungkan akun Spotify. Coba lagi nanti atau lanjut lewat YouTube.',
    isDevMode403: false,
  };
}
