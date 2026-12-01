export {};

declare global {
  interface Window {
    onSpotifyWebPlaybackSDKReady?: () => void;
    Spotify?: {
      Player: new (options: {
        name: string;
        getOAuthToken: (cb: (token: string) => void) => void;
        volume?: number;
      }) => SpotifyWebPlaybackPlayer;
    };
  }
}

export interface SpotifyWebPlaybackState {
  paused: boolean;
  position: number;
  duration: number;
  track_window?: {
    current_track?: {
      id: string | null;
      uri: string;
      name: string;
      artists?: { name: string }[];
      album?: { name?: string; images?: { url: string }[] };
    };
  };
}

export interface SpotifyWebPlaybackPlayer {
  connect(): Promise<boolean>;
  disconnect(): void;
  addListener(event: 'ready', cb: (arg: { device_id: string }) => void): boolean;
  addListener(event: 'not_ready', cb: (arg: { device_id: string }) => void): boolean;
  addListener(
    event: 'player_state_changed',
    cb: (state: SpotifyWebPlaybackState | null) => void
  ): boolean;
  addListener(
    event:
      | 'initialization_error'
      | 'authentication_error'
      | 'account_error'
      | 'playback_error',
    cb: (arg: { message: string }) => void
  ): boolean;
  togglePlay(): Promise<void>;
  pause(): Promise<void>;
  resume(): Promise<void>;
  seek(positionMs: number): Promise<void>;
  setVolume(volume: number): Promise<void>;
  getCurrentState(): Promise<SpotifyWebPlaybackState | null>;
}
