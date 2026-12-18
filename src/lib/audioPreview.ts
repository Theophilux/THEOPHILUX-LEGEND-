import { resolveSongs } from './music';

export interface AudioPlaybackState {
  activeKey: string | null;
  playing: boolean;
  progress: number; // 0..1 within active clip
  loadingKey: string | null;
}

type StateListener = (state: AudioPlaybackState) => void;
type MuteListener = (muted: boolean) => void;

// Shared global media mute preference: starts muted until user taps unmute once
let globalMuted = true;
const muteListeners = new Set<MuteListener>();

export function getGlobalMediaMuted(): boolean {
  return globalMuted;
}

export function setGlobalMediaMuted(muted: boolean) {
  if (globalMuted === muted) return;
  globalMuted = muted;
  if (sharedAudio) {
    sharedAudio.muted = muted;
  }
  muteListeners.forEach((fn) => fn(globalMuted));
}

export function subscribeGlobalMediaMuted(listener: MuteListener): () => void {
  muteListeners.add(listener);
  return () => {
    muteListeners.delete(listener);
  };
}

let sharedAudio: HTMLAudioElement | null = null;
let currentState: AudioPlaybackState = {
  activeKey: null,
  playing: false,
  progress: 0,
  loadingKey: null,
};

interface ActivePlaybackMeta {
  key: string;
  songId?: string;
  startSec: number;
  clipSec: number;
  loop: boolean;
  retriedExpired: boolean;
  onError?: () => void;
  onEnded?: () => void;
}

let activeMeta: ActivePlaybackMeta | null = null;
let lifecycleBound = false;
const stateListeners = new Set<StateListener>();

function emitState() {
  stateListeners.forEach((fn) => fn({ ...currentState }));
}

function getAudioElement(): HTMLAudioElement {
  if (sharedAudio) return sharedAudio;
  const audio = document.createElement('audio');
  audio.preload = 'none';
  audio.setAttribute('controlsList', 'nodownload');
  audio.setAttribute('playsinline', 'true');
  audio.muted = globalMuted;

  audio.addEventListener('timeupdate', () => {
    if (!activeMeta) return;
    const endSec = activeMeta.startSec + activeMeta.clipSec;
    const elapsed = Math.max(0, audio.currentTime - activeMeta.startSec);
    const pct = Math.min(1, elapsed / Math.max(1, activeMeta.clipSec));
    currentState = {
      ...currentState,
      progress: pct,
    };
    emitState();

    if (audio.currentTime >= endSec - 0.08) {
      if (activeMeta.loop) {
        audio.currentTime = activeMeta.startSec;
        Promise.resolve(audio.play()).catch(() => {});
      } else {
        const endedCb = activeMeta.onEnded;
        stopAllMusic();
        endedCb?.();
      }
    }
  });

  audio.addEventListener('ended', () => {
    if (!activeMeta) return;
    if (activeMeta.loop) {
      audio.currentTime = activeMeta.startSec;
      Promise.resolve(audio.play()).catch(() => {});
    } else {
      const endedCb = activeMeta.onEnded;
      stopAllMusic();
      endedCb?.();
    }
  });

  audio.addEventListener('pause', () => {
    if (activeMeta) {
      currentState = { ...currentState, playing: false };
      emitState();
    }
  });

  audio.addEventListener('play', () => {
    if (activeMeta) {
      currentState = { ...currentState, playing: true, loadingKey: null };
      emitState();
    }
  });

  audio.addEventListener('error', async () => {
    const meta = activeMeta;
    if (!meta) return;

    // If previewUrl expired, refresh once via songs action and retry
    if (meta.songId && !meta.retriedExpired) {
      meta.retriedExpired = true;
      try {
        const { tracksById } = await resolveSongs([meta.songId], true);
        const freshUrl = tracksById[meta.songId]?.previewUrl;
        if (freshUrl && activeMeta?.key === meta.key) {
          audio.src = freshUrl;
          audio.currentTime = meta.startSec;
          await audio.play();
          return;
        }
      } catch {
        // fall through to clean stop
      }
    }

    const errCb = meta.onError;
    stopAllMusic();
    errCb?.();
  });

  if (!lifecycleBound && typeof document !== 'undefined') {
    lifecycleBound = true;
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') {
        stopAllMusic();
      }
    });
    window.addEventListener('pagehide', () => {
      stopAllMusic();
    });
  }

  sharedAudio = audio;
  return audio;
}

export function getAudioPlaybackState(): AudioPlaybackState {
  return { ...currentState };
}

export function subscribeAudioPlayback(listener: StateListener): () => void {
  stateListeners.add(listener);
  return () => {
    stateListeners.delete(listener);
  };
}

export function stopAllMusic() {
  activeMeta = null;
  if (sharedAudio) {
    try {
      sharedAudio.pause();
      sharedAudio.removeAttribute('src');
      sharedAudio.load();
    } catch {
      // ignore cleanup failures
    }
  }
  currentState = {
    activeKey: null,
    playing: false,
    progress: 0,
    loadingKey: null,
  };
  emitState();
}

export function pauseCurrentMusic() {
  if (!sharedAudio || !activeMeta) return;
  try {
    sharedAudio.pause();
  } catch {
    // ignore
  }
  currentState = { ...currentState, playing: false };
  emitState();
}

export function setCurrentMusicVolume(volume: number, muted?: boolean) {
  if (!sharedAudio) return;
  sharedAudio.volume = Math.min(1, Math.max(0, volume));
  if (typeof muted === 'boolean') {
    sharedAudio.muted = muted;
  }
}

export async function startAudioSegment(options: {
  key: string;
  previewUrl: string | null;
  songId?: string;
  startSec?: number;
  clipSec?: number;
  volume?: number;
  muted?: boolean;
  loop?: boolean;
  maxPreviewSec?: number;
  onError?: () => void;
  onEnded?: () => void;
}): Promise<boolean> {
  const {
    key,
    previewUrl,
    songId,
    startSec = 0,
    clipSec = 30,
    volume = 1,
    muted,
    loop = false,
    maxPreviewSec = 30,
    onError,
    onEnded,
  } = options;

  const audio = getAudioElement();
  const effectiveClipSec = Math.max(1, Math.min(clipSec, maxPreviewSec));

  let resolvedUrl = previewUrl;
  if (!resolvedUrl && songId) {
    currentState = {
      activeKey: key,
      playing: false,
      progress: 0,
      loadingKey: key,
    };
    emitState();
    try {
      const { tracksById } = await resolveSongs([songId], false);
      resolvedUrl = tracksById[songId]?.previewUrl ?? null;
    } catch {
      resolvedUrl = null;
    }
  }

  if (!resolvedUrl) {
    stopAllMusic();
    onError?.();
    return false;
  }

  // Stop previous track cleanly if switching
  if (activeMeta && activeMeta.key !== key) {
    try {
      audio.pause();
    } catch {
      // ignore
    }
  }

  activeMeta = {
    key,
    songId,
    startSec: Math.max(0, startSec),
    clipSec: effectiveClipSec,
    loop,
    retriedExpired: false,
    onError,
    onEnded,
  };

  currentState = {
    activeKey: key,
    playing: false,
    progress: 0,
    loadingKey: key,
  };
  emitState();

  try {
    if (audio.src !== resolvedUrl) {
      audio.src = resolvedUrl;
    }
    audio.volume = Math.min(1, Math.max(0, volume));
    audio.muted = typeof muted === 'boolean' ? muted : globalMuted;
    audio.currentTime = Math.max(0, startSec);
    await audio.play();
    return true;
  } catch {
    // If browser blocked unmuted autoplay, fallback silently without error toast
    if (activeMeta?.key === key) {
      currentState = { ...currentState, playing: false, loadingKey: null };
      emitState();
    }
    return false;
  }
}
