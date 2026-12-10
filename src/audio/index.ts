import { type AudioPlayer, createAudioPlayer, setAudioModeAsync } from 'expo-audio';

import { settingsStore } from '../store';
import type { SoundCue } from './cues';

export { cueForEvents, type SoundCue } from './cues';

const SFX_SOURCES: Record<SoundCue, number> = {
  pop: require('../../assets/audio/pop.wav'),
  collect: require('../../assets/audio/collect.wav'),
  coin: require('../../assets/audio/coin.wav'),
  fresh: require('../../assets/audio/fresh.wav'),
  pet: require('../../assets/audio/pet.wav'),
  postcard: require('../../assets/audio/postcard.wav'),
  build: require('../../assets/audio/build.wav'),
  rush: require('../../assets/audio/rush.wav'),
  sparkle: require('../../assets/audio/sparkle.wav'),
  fanfare: require('../../assets/audio/fanfare.wav'),
  cancel: require('../../assets/audio/cancel.wav'),
};

const MUSIC_SOURCE: number = require('../../assets/audio/street_theme.wav');

const SFX_VOLUME = 0.72;
const MUSIC_VOLUME = 0.3;

const sfxPlayers: Partial<Record<SoundCue, AudioPlayer>> = {};
let musicPlayer: AudioPlayer | null = null;
let configured = false;
let foreground = false;
let unsubSettings: (() => void) | null = null;

function ensureAudioMode() {
  if (configured) return;
  configured = true;
  // Respect the device mute switch and mix gently with podcasts/music.
  void setAudioModeAsync({
    playsInSilentMode: false,
    shouldPlayInBackground: false,
    interruptionMode: 'mixWithOthers',
  }).catch(() => {});
}

function getMusicPlayer(): AudioPlayer | null {
  if (musicPlayer) return musicPlayer;
  try {
    const player = createAudioPlayer(MUSIC_SOURCE);
    player.loop = true;
    player.volume = MUSIC_VOLUME;
    musicPlayer = player;
    return player;
  } catch {
    return null;
  }
}

function syncMusic() {
  const shouldPlay = foreground && settingsStore.getState().music;
  const player = shouldPlay ? getMusicPlayer() : musicPlayer;
  if (!player) return;
  try {
    if (shouldPlay) {
      if (!player.playing) player.play();
    } else if (player.playing) {
      player.pause();
    }
  } catch {
    // Ignore native playback errors on background transitions.
  }
}

export const audio = {
  /** Initializes audio mode, subscribes to settings toggles, and starts street music if enabled. */
  start() {
    foreground = true;
    ensureAudioMode();
    if (!unsubSettings) {
      unsubSettings = settingsStore.subscribe(() => syncMusic());
    }
    syncMusic();
  },

  resume() {
    foreground = true;
    syncMusic();
  },

  pause() {
    foreground = false;
    syncMusic();
  },

  /** Plays a short sound effect if the player's Sound effects setting is enabled. */
  play(cue: SoundCue) {
    if (!settingsStore.getState().sound) return;
    ensureAudioMode();
    try {
      let player = sfxPlayers[cue];
      if (!player) {
        player = createAudioPlayer(SFX_SOURCES[cue]);
        player.volume = SFX_VOLUME;
        sfxPlayers[cue] = player;
      }
      void player.seekTo(0).catch(() => {});
      player.play();
    } catch {
      // Never let an audio error interrupt gameplay.
    }
  },
};
