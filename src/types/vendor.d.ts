declare module '@echogarden/espeak-ng-emscripten' {
  export interface ESpeakVoiceInfo {
    name: string;
    identifier: string;
    languages: { name: string; priority: number }[];
  }

  export interface ESpeakWorkerInstance {
    set_voice(voice: string, gender?: number): void;
    synthesize_ipa(text: string): { code: number; ipa: string };
    list_voices(): ESpeakVoiceInfo[];
    __destroy__?(): void;
  }

  export interface ESpeakModule {
    eSpeakNGWorker: new () => ESpeakWorkerInstance;
  }

  export interface ESpeakInitOptions {
    getPreloadedPackage?: (name: string, size: number) => ArrayBuffer | null;
    print?: (text: string) => void;
    printErr?: (text: string) => void;
  }

  export default function ESpeakNg(options?: ESpeakInitOptions): Promise<ESpeakModule>;
}

declare module '/espeak/espeak-ng.js' {
  import type ESpeakNg from '@echogarden/espeak-ng-emscripten';
  export default ESpeakNg;
}

declare namespace YT {
  export enum PlayerState {
    UNSTARTED = -1,
    ENDED = 0,
    PLAYING = 1,
    PAUSED = 2,
    BUFFERING = 3,
    CUED = 5,
  }

  export interface PlayerOptions {
    height?: string | number;
    width?: string | number;
    videoId?: string;
    playerVars?: Record<string, string | number | undefined>;
    events?: {
      onReady?: (event: PlayerEvent) => void;
      onStateChange?: (event: OnStateChangeEvent) => void;
      onError?: (event: { target: Player; data: number }) => void;
    };
  }

  export interface PlayerEvent {
    target: Player;
  }

  export interface OnStateChangeEvent {
    target: Player;
    data: PlayerState;
  }

  export class Player {
    constructor(elementId: string | HTMLElement, options: PlayerOptions);
    playVideo(): void;
    pauseVideo(): void;
    stopVideo(): void;
    seekTo(seconds: number, allowSeekAhead: boolean): void;
    loadVideoById(videoId: string, startSeconds?: number): void;
    cueVideoById(videoId: string, startSeconds?: number): void;
    getCurrentTime(): number;
    getDuration(): number;
    getPlayerState(): PlayerState;
    setVolume(volume: number): void;
    getVolume(): number;
    mute(): void;
    unMute(): void;
    isMuted(): boolean;
    destroy(): void;
  }
}

interface Window {
  YT?: typeof YT;
  onYouTubeIframeAPIReady?: () => void;
}


