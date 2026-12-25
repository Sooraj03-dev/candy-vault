const MUTE_KEY = 'candy_vault_muted';
const VOLUME_KEY = 'candy_vault_volume';
const VOLUME_MUSIC = 0.3;
const VOLUME_MUSIC_LOWERED = 0.08;
const VOLUME_GROWING = 0.5;
const VOLUME_STEPS = 0.6;
const VOLUME_FALLING = 0.8;
const VOLUME_LAUGH = 0.8;
const STOP_FADE_SEC = 0.03;
const MUSIC_FADE_IN_SEC = 1.0;

const EFFECT_KEYS = ['growing', 'snowstep', 'falling', 'laugh'];

const AUDIO_FILES = {
  music: 'bgmusicandyvault.mp3',
  growing: 'growing_candyvault.mp3',
  snowstep: 'snowstep_candyvault.mp3',
  falling: 'fallingcandyvault.mp3',
  laugh: 'laughingsantacandyvault.mp3',
};

function getAudioBaseUrl() {
  const rawBase = import.meta.env?.BASE_URL ?? '/';
  return rawBase.endsWith('/') ? rawBase : `${rawBase}/`;
}

function getAudioUrl(key) {
  return `${getAudioBaseUrl()}audio/${AUDIO_FILES[key]}`;
}

const AUDIO_URLS = {
  music: getAudioUrl('music'),
  growing: getAudioUrl('growing'),
  snowstep: getAudioUrl('snowstep'),
  falling: getAudioUrl('falling'),
  laugh: getAudioUrl('laugh'),
};

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function loadMuted() {
  try {
    return window.localStorage.getItem(MUTE_KEY) === 'true';
  } catch {
    return false;
  }
}

function saveMuted(muted) {
  try {
    window.localStorage.setItem(MUTE_KEY, muted ? 'true' : 'false');
  } catch {
    // Ignore storage errors
  }
}

function loadVolume() {
  try {
    const raw = window.localStorage.getItem(VOLUME_KEY);
    if (raw === null) return 1.0;
    const n = Number(raw);
    return Number.isFinite(n) ? clamp(n, 0, 1) : 1.0;
  } catch {
    return 1.0;
  }
}

function saveVolume(vol) {
  try {
    window.localStorage.setItem(VOLUME_KEY, String(clamp(vol, 0, 1)));
  } catch {
    // Ignore storage errors
  }
}

function describeMediaError(mediaError) {
  if (!mediaError) return 'unknown media error';
  const codes = {
    1: 'MEDIA_ERR_ABORTED',
    2: 'MEDIA_ERR_NETWORK',
    3: 'MEDIA_ERR_DECODE',
    4: 'MEDIA_ERR_SRC_NOT_SUPPORTED',
  };
  const label = codes[mediaError.code] || `code ${mediaError.code}`;
  return mediaError.message ? `${label}: ${mediaError.message}` : label;
}

/**
 * Finds the first non-silent sample offset (with a tiny pre-roll) so MP3
 * encoder delay and leading silence do not delay Web Audio playback.
 */
function findStartOffsetSeconds(buffer, threshold = 0.005) {
  if (!buffer || typeof buffer.getChannelData !== 'function' || !buffer.length) {
    return 0;
  }
  const channels = buffer.numberOfChannels || 1;
  const len = buffer.length;
  const sampleRate = buffer.sampleRate || 44100;
  const preRollSamples = Math.floor(sampleRate * 0.002);

  for (let i = 0; i < len; i++) {
    for (let c = 0; c < channels; c++) {
      if (Math.abs(buffer.getChannelData(c)[i]) >= threshold) {
        const offset = Math.max(0, i - preRollSamples) / sampleRate;
        if (Number.isFinite(buffer.duration) && offset >= buffer.duration - 0.02) {
          return 0;
        }
        return offset;
      }
    }
  }
  return 0;
}

/**
 * AudioController manages all game music and SFX with frame-driven fades,
 * leading-silence trimming, 30ms click-free stops, and strict non-overlap.
 */
export class AudioController {
  constructor() {
    this.muted = loadMuted();
    this.volume = loadVolume();
    this.lastNonZeroVolume = this.volume > 0 ? this.volume : 1.0;
    if (this.volume <= 0) {
      this.muted = true;
    }
    this.tabHidden = false;
    this.paused = false;
    this.musicStarted = false;
    this.musicFade = 0;
    this.musicLowered = false;
    this.currentMusicVolume = 0;

    this.ctx = null;
    this.masterGain = null;
    this.noiseBuffer = null;

    this.rawBuffers = {};
    this.rawPromises = {};
    this.buffers = {
      growing: null,
      snowstep: null,
      falling: null,
      laugh: null,
    };
    this.startOffsets = {
      growing: 0,
      snowstep: 0,
      falling: 0,
      laugh: 0,
    };
    this.bufferErrors = {};
    this.bufferPromises = {};
    this.loadingPromise = null;

    this.growSource = null;
    this.growGain = null;
    this.stepSource = null;
    this.stepGain = null;
    this.fallingSource = null;
    this.fallingGain = null;
    this.laughSource = null;
    this.laughGain = null;
    this.activeSynthNodes = new Set();

    this.bgMusic = null;
    this.musicAvailable = false;
    this.initMusicElement();
    this.prefetchEffectBytes();
  }

  initMusicElement() {
    if (typeof Audio === 'undefined') return;
    try {
      const audio = new Audio(AUDIO_URLS.music);
      audio.loop = true;
      audio.preload = 'auto';
      audio.volume = 0;
      audio.muted = this.muted;
      audio.addEventListener('canplay', () => {
        this.musicAvailable = true;
      });
      audio.addEventListener('error', () => {
        this.musicAvailable = false;
        const reason = describeMediaError(audio.error);
        console.error(
          `[Audio] Failed to load "${AUDIO_FILES.music}" (${AUDIO_URLS.music}): ${reason}`
        );
      });
      this.bgMusic = audio;
    } catch (err) {
      this.bgMusic = null;
      console.error(
        `[Audio] Failed to initialize "${AUDIO_FILES.music}" (${AUDIO_URLS.music}):`,
        err?.message || err
      );
    }
  }

  ensureContext() {
    if (this.ctx) return this.ctx;
    const AudioCtx =
      typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
    if (!AudioCtx) return null;

    this.ctx = new AudioCtx();
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = this.getEffectiveMasterGain();
    this.masterGain.connect(this.ctx.destination);

    const sampleRate = this.ctx.sampleRate || 44100;
    const length = Math.floor(sampleRate * 0.5);
    this.noiseBuffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = this.noiseBuffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    return this.ctx;
  }

  async fetchEffectBytes(key, quietOnMissing = false) {
    if (this.rawBuffers[key]) return this.rawBuffers[key];
    if (this.rawPromises[key]) return this.rawPromises[key];
    if (typeof fetch !== 'function') {
      const reason = 'fetch API unavailable';
      this.bufferErrors[key] = reason;
      if (!quietOnMissing) {
        console.error(`[Audio] Failed to load "${AUDIO_FILES[key]}" (${AUDIO_URLS[key]}): ${reason}`);
      }
      return null;
    }

    const url = AUDIO_URLS[key];
    const filename = AUDIO_FILES[key];
    this.rawPromises[key] = (async () => {
      try {
        const res = await fetch(url);
        if (!res.ok) {
          const reason = `HTTP ${res.status}${res.statusText ? ` ${res.statusText}` : ''}`;
          this.bufferErrors[key] = reason;
          console.error(`[Audio] Failed to load "${filename}" (${url}): ${reason}`);
          return null;
        }
        const contentType = res.headers?.get?.('content-type') || '';
        if (contentType.includes('text/html')) {
          const reason = `Unexpected content-type "${contentType}"`;
          this.bufferErrors[key] = reason;
          console.error(`[Audio] Failed to load "${filename}" (${url}): ${reason}`);
          return null;
        }
        const arr = await res.arrayBuffer();
        this.rawBuffers[key] = arr;
        delete this.bufferErrors[key];
        return arr;
      } catch (err) {
        const reason = err?.message || String(err);
        this.bufferErrors[key] = reason;
        console.error(`[Audio] Failed to load "${filename}" (${url}): ${reason}`);
        return null;
      } finally {
        delete this.rawPromises[key];
      }
    })();

    return this.rawPromises[key];
  }

  prefetchEffectBytes() {
    if (typeof fetch !== 'function') return;
    for (const key of EFFECT_KEYS) {
      this.fetchEffectBytes(key, true);
    }
  }

  async loadBuffer(key, url = AUDIO_URLS[key]) {
    const filename = AUDIO_FILES[key] || url;
    const ctx = this.ctx;
    if (!ctx) {
      this.bufferErrors[key] = 'AudioContext unavailable';
      console.error(`[Audio] Failed to load "${filename}" (${url}): AudioContext unavailable`);
      return;
    }
    try {
      const arr = this.rawBuffers[key] || (await this.fetchEffectBytes(key));
      if (!arr) return;
      const copy = typeof arr.slice === 'function' ? arr.slice(0) : arr;
      const decoded = await ctx.decodeAudioData(copy);
      this.buffers[key] = decoded;
      this.startOffsets[key] = findStartOffsetSeconds(decoded);
      delete this.bufferErrors[key];
    } catch (err) {
      const reason = err?.message || String(err);
      this.bufferErrors[key] = reason;
      this.buffers[key] = null;
      this.startOffsets[key] = 0;
      console.error(`[Audio] Failed to load "${filename}" (${url}): ${reason}`);
    } finally {
      delete this.bufferPromises[key];
    }
  }

  preloadBuffers() {
    if (!this.ctx) return this.loadingPromise;
    const pending = [];
    for (const key of EFFECT_KEYS) {
      if (this.buffers[key]) continue;
      if (!this.bufferPromises[key]) {
        this.bufferPromises[key] = this.loadBuffer(key, AUDIO_URLS[key]);
      }
      pending.push(this.bufferPromises[key]);
    }
    if (pending.length > 0) {
      this.loadingPromise = Promise.all(pending).catch(() => {});
    }
    return this.loadingPromise;
  }

  isAudioBlocked() {
    return this.muted || this.tabHidden || this.paused;
  }

  isFallingPlaying() {
    return Boolean(this.fallingSource);
  }

  resumeContext(soundName = null) {
    const ctx = this.ensureContext();
    if (!ctx) {
      if (soundName) {
        console.error(`[Audio] Failed to play "${soundName}": Web Audio API is unavailable.`);
      }
      return null;
    }
    if (ctx.state === 'suspended' && !this.isAudioBlocked()) {
      ctx.resume().catch((err) => {
        console.error(
          `[Audio] Failed to resume AudioContext${soundName ? ` for "${soundName}"` : ''}:`,
          err?.message || err
        );
      });
    }
    return ctx;
  }

  getBufferOrLog(key) {
    const buffer = this.buffers[key];
    if (buffer) return buffer;
    const filename = AUDIO_FILES[key];
    const reason =
      this.bufferErrors[key] ||
      (this.bufferPromises[key] || this.rawPromises[key]
        ? 'audio buffer is still loading'
        : 'audio buffer not loaded');
    console.warn(`[Audio] Failed to play "${filename}": ${reason}`);
    return null;
  }

  getEffectiveMasterGain() {
    return this.muted ? 0 : clamp(this.volume, 0, 1);
  }

  getTargetMusicVolume() {
    const lowered = this.musicLowered || Boolean(this.fallingSource || this.laughSource);
    const ceiling = lowered ? VOLUME_MUSIC_LOWERED : VOLUME_MUSIC;
    return ceiling * clamp(this.volume, 0, 1) * clamp(this.musicFade, 0, 1);
  }

  updateMusicVolume(dt = 0) {
    if (!this.bgMusic) return;
    const target = this.getTargetMusicVolume();
    if (dt > 0 && this.musicFade >= 1) {
      const rate = Math.min(1, dt * 8);
      this.currentMusicVolume += (target - this.currentMusicVolume) * rate;
    } else {
      this.currentMusicVolume = target;
    }
    this.bgMusic.volume = clamp(this.currentMusicVolume, 0, 1);
    this.bgMusic.muted = this.muted;
  }

  playMusicElement() {
    if (!this.bgMusic || this.isAudioBlocked()) return;
    if (this.bgMusic.error) {
      this.bgMusic.src = AUDIO_URLS.music;
      this.bgMusic.load();
    }
    this.updateMusicVolume(0);
    try {
      const p = this.bgMusic.play();
      if (p && typeof p.catch === 'function') {
        p.catch((err) => {
          if (this.isAudioBlocked() && err?.name === 'AbortError') return;
          console.error(
            `[Audio] Failed to play "${AUDIO_FILES.music}" (${AUDIO_URLS.music}): ${err?.name || 'PlaybackError'}${err?.message ? ` - ${err.message}` : ''}`
          );
        });
      }
    } catch (err) {
      console.error(
        `[Audio] Failed to play "${AUDIO_FILES.music}" (${AUDIO_URLS.music}):`,
        err?.message || err
      );
    }
  }

  unlock() {
    const ctx = this.resumeContext();
    if (!ctx) return;
    if (this.masterGain) {
      this.masterGain.gain.value = this.getEffectiveMasterGain();
    }
    this.preloadBuffers();
    if (this.musicStarted && this.bgMusic && this.bgMusic.paused && !this.isAudioBlocked()) {
      this.playMusicElement();
    }
  }

  startMusic() {
    const firstStart = !this.musicStarted;
    this.musicStarted = true;
    if (firstStart) {
      this.musicFade = 0;
      this.currentMusicVolume = 0;
    }
    const ctx = this.resumeContext(AUDIO_FILES.music);
    if (ctx) {
      this.preloadBuffers();
    }
    if (!this.bgMusic) {
      console.error(`[Audio] Failed to play "${AUDIO_FILES.music}": HTMLAudioElement unavailable.`);
      return;
    }
    if (this.isAudioBlocked()) return;
    this.playMusicElement();
  }

  setMusicLowered(lowered) {
    this.musicLowered = Boolean(lowered);
    this.updateMusicVolume(0);
  }

  update(dt) {
    if (this.isAudioBlocked() || !this.musicStarted) return;
    if (this.musicFade < 1) {
      this.musicFade = Math.min(1, this.musicFade + dt / MUSIC_FADE_IN_SEC);
    }
    this.updateMusicVolume(dt);
  }

  fadeOutSource(src, gain, fadeSec = STOP_FADE_SEC) {
    if (!src) return;
    src.onended = null;
    if (!this.ctx) {
      try {
        src.stop();
      } catch {
        // Already stopped
      }
      return;
    }
    const now = this.ctx.currentTime;
    try {
      if (gain && gain.gain) {
        if (typeof gain.gain.cancelScheduledValues === 'function') {
          gain.gain.cancelScheduledValues(now);
        }
        const current = Number.isFinite(gain.gain.value) ? Math.max(0, gain.gain.value) : 0;
        gain.gain.setValueAtTime(current, now);
        gain.gain.linearRampToValueAtTime(0, now + fadeSec);
      }
      src.stop(now + fadeSec + 0.004);
    } catch {
      // Source already stopped
    }
  }

  stopTracked(sourceField, gainField, fadeSec = STOP_FADE_SEC) {
    const src = this[sourceField];
    const gain = this[gainField];
    this[sourceField] = null;
    this[gainField] = null;
    this.fadeOutSource(src, gain, fadeSec);
  }

  playBufferEffect(
    key,
    sourceField,
    gainField,
    { volume, playbackRate = 1.0, loop = false, onEnded = null }
  ) {
    if (this.isAudioBlocked()) return null;
    const filename = AUDIO_FILES[key];
    const ctx = this.resumeContext(filename);
    if (!ctx) return null;

    this.stopTracked(sourceField, gainField);

    const buffer = this.getBufferOrLog(key);
    if (!buffer) return null;

    const now = ctx.currentTime;
    const offset = this.startOffsets[key] || 0;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = loop;
    if (loop && offset > 0 && Number.isFinite(buffer.duration) && buffer.duration > offset) {
      src.loopStart = offset;
      src.loopEnd = buffer.duration;
    }
    src.playbackRate.setValueAtTime(playbackRate, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, now);

    src.connect(gain);
    gain.connect(this.masterGain);
    src.onended = () => {
      if (this[sourceField] === src) {
        this[sourceField] = null;
        this[gainField] = null;
        if (onEnded) onEnded();
      }
    };

    try {
      this[sourceField] = src;
      this[gainField] = gain;
      if (offset > 0) {
        src.start(now, offset);
      } else {
        src.start(now);
      }
      return src;
    } catch (err) {
      if (this[sourceField] === src) {
        this[sourceField] = null;
        this[gainField] = null;
      }
      console.error(`[Audio] Failed to play "${filename}":`, err?.message || err);
      return null;
    }
  }

  setVolume(vol) {
    const clamped = clamp(Number(vol) || 0, 0, 1);
    this.volume = clamped;
    saveVolume(clamped);

    if (clamped > 0) {
      this.lastNonZeroVolume = clamped;
      if (this.muted) {
        this.muted = false;
        saveMuted(false);
        this.unlock();
        this.resumeContext();
        if (this.bgMusic) {
          this.bgMusic.muted = false;
          this.updateMusicVolume(0);
          if (this.musicStarted && !this.tabHidden && !this.paused) {
            this.playMusicElement();
          }
        }
      } else {
        this.updateMusicVolume(0);
      }
    } else {
      this.muted = true;
      saveMuted(true);
      this.stopAllEffects();
      if (this.bgMusic) {
        this.bgMusic.muted = true;
        this.bgMusic.pause();
      }
    }

    if (this.masterGain && this.ctx) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.setTargetAtTime(this.getEffectiveMasterGain(), now, 0.02);
    }

    return { volume: this.volume, muted: this.muted };
  }

  toggleMute() {
    this.muted = !this.muted;
    if (!this.muted && this.volume <= 0) {
      this.volume = this.lastNonZeroVolume > 0 ? this.lastNonZeroVolume : 1.0;
      saveVolume(this.volume);
    }
    saveMuted(this.muted);

    if (this.masterGain && this.ctx) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.setTargetAtTime(this.getEffectiveMasterGain(), now, 0.02);
    }

    if (this.muted) {
      this.stopAllEffects();
      if (this.bgMusic) {
        this.bgMusic.muted = true;
        this.bgMusic.pause();
      }
    } else {
      this.unlock();
      this.resumeContext();
      if (this.bgMusic) {
        this.bgMusic.muted = false;
        this.updateMusicVolume(0);
        if (this.musicStarted && !this.tabHidden && !this.paused) {
          this.playMusicElement();
        }
      }
    }

    return this.muted;
  }

  syncPlaybackFreeze() {
    const freeze = this.tabHidden || this.paused;
    if (freeze) {
      if (this.bgMusic) {
        this.bgMusic.pause();
      }
      if (this.ctx && this.ctx.state === 'running' && typeof this.ctx.suspend === 'function') {
        this.ctx.suspend().catch(() => {});
      }
    } else if (!this.muted) {
      this.resumeContext();
      if (this.bgMusic && this.musicStarted) {
        this.playMusicElement();
      }
    }
  }

  setPaused(paused) {
    this.paused = Boolean(paused);
    this.syncPlaybackFreeze();
  }

  setTabHidden(hidden) {
    this.tabHidden = Boolean(hidden);
    this.syncPlaybackFreeze();
  }

  stopAllEffects() {
    this.stopGrow();
    this.stopSteps();
    this.stopFalling();
    this.stopLaugh();
    for (const entry of Array.from(this.activeSynthNodes)) {
      this.activeSynthNodes.delete(entry);
      this.fadeOutSource(entry.src, entry.gain);
    }
    this.updateMusicVolume(0);
  }

  // --- Covered audio file #1: Cane growing loop ---
  startGrow() {
    this.playBufferEffect('growing', 'growSource', 'growGain', {
      volume: VOLUME_GROWING,
      playbackRate: 0.85,
      loop: true,
    });
  }

  updateGrow(progress) {
    if (!this.growSource || !this.ctx || this.isAudioBlocked()) return;
    const now = this.ctx.currentTime;
    const clamped = clamp(progress, 0, 1);
    const rate = 0.85 + clamped * 0.8;
    this.growSource.playbackRate.setTargetAtTime(rate, now, 0.02);
  }

  stopGrow() {
    this.stopTracked('growSource', 'growGain');
  }

  // --- Covered audio file #2: Snow step (footsteps + landing) ---
  playSnowStep(volume = VOLUME_STEPS) {
    this.playBufferEffect('snowstep', 'stepSource', 'stepGain', {
      volume,
      playbackRate: 0.9 + Math.random() * 0.2,
    });
  }

  stopSteps() {
    this.stopTracked('stepSource', 'stepGain');
  }

  // --- Covered audio file #3: Santa falling ---
  playFall() {
    const src = this.playBufferEffect('falling', 'fallingSource', 'fallingGain', {
      volume: VOLUME_FALLING,
      onEnded: () => this.updateMusicVolume(0),
    });
    if (src) {
      this.updateMusicVolume(0);
    }
  }

  stopFalling() {
    this.stopTracked('fallingSource', 'fallingGain');
    this.updateMusicVolume(0);
  }

  // --- Covered audio file #4: Santa laughing (never overlap two at once) ---
  playLaugh() {
    if (this.laughSource) return;
    const src = this.playBufferEffect('laugh', 'laughSource', 'laughGain', {
      volume: VOLUME_LAUGH,
      onEnded: () => this.updateMusicVolume(0),
    });
    if (src) {
      this.updateMusicVolume(0);
    }
  }

  stopLaugh() {
    this.stopTracked('laughSource', 'laughGain');
    this.updateMusicVolume(0);
  }

  trackSynth(src, gain) {
    const entry = { src, gain };
    this.activeSynthNodes.add(entry);
    src.onended = () => {
      this.activeSynthNodes.delete(entry);
    };
  }

  // --- Remaining synthesized effects (not covered by audio files) ---
  playRelease() {
    if (this.isAudioBlocked()) return;
    const ctx = this.resumeContext();
    if (!ctx || !this.noiseBuffer) return;

    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 1.6;
    filter.frequency.setValueAtTime(420, now);
    filter.frequency.exponentialRampToValueAtTime(1450, now + 0.16);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.085, now + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);

    this.trackSynth(src, gain);
    src.start(now);
    src.stop(now + 0.21);
  }

  playBellNote(freq, startTime, duration = 0.24, volume = 0.12) {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, startTime);

    const overtone = ctx.createOscillator();
    overtone.type = 'triangle';
    overtone.frequency.setValueAtTime(freq * 2.0, startTime);

    const overGain = ctx.createGain();
    overGain.gain.value = 0.22;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, startTime);
    gain.gain.linearRampToValueAtTime(volume, startTime + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0005, startTime + duration);

    osc.connect(gain);
    overtone.connect(overGain);
    overGain.connect(gain);
    gain.connect(this.masterGain);

    this.trackSynth(osc, gain);
    this.trackSynth(overtone, gain);
    osc.start(startTime);
    overtone.start(startTime);
    osc.stop(startTime + duration + 0.02);
    overtone.stop(startTime + duration + 0.02);
  }

  playSleighShake(startTime, volume = 0.07) {
    if (!this.noiseBuffer) return;
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const hp = ctx.createBiquadFilter();
    hp.type = 'bandpass';
    hp.frequency.setValueAtTime(5200, startTime);
    hp.Q.value = 3.2;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, startTime);
    gain.gain.linearRampToValueAtTime(volume, startTime + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0005, startTime + 0.16);

    src.connect(hp);
    hp.connect(gain);
    gain.connect(this.masterGain);

    this.trackSynth(src, gain);
    src.start(startTime);
    src.stop(startTime + 0.17);
  }

  playLand(perfect = false, combo = 0, isMilestone = false) {
    if (this.isAudioBlocked()) return;
    const ctx = this.resumeContext();
    if (!ctx) return;

    this.playSnowStep(VOLUME_STEPS);

    const now = ctx.currentTime;
    this.playSleighShake(now, perfect ? 0.11 : 0.06);

    if (perfect) {
      const semitoneBoost = Math.min(combo - 1, 7);
      const ratio = Math.pow(2, semitoneBoost / 12);
      const notes = [587.33, 739.99, 880.0, 1174.66];
      notes.forEach((f, idx) => {
        this.playBellNote(f * ratio, now + idx * 0.045, 0.28, 0.12);
      });
    } else {
      this.playBellNote(523.25, now, 0.18, 0.1);
      this.playBellNote(659.25, now + 0.045, 0.2, 0.09);
    }

    if (isMilestone) {
      const fanfare = [783.99, 987.77, 1174.66, 1567.98];
      fanfare.forEach((f, idx) => {
        this.playBellNote(f, now + 0.12 + idx * 0.06, 0.34, 0.1);
      });
    }
  }

  playHit() {
    if (this.isAudioBlocked()) return;
    const ctx = this.resumeContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(75, now + 0.16);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(900, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.2, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);

    osc.connect(lp);
    lp.connect(gain);
    gain.connect(this.masterGain);
    this.trackSynth(osc, gain);
    osc.start(now);
    osc.stop(now + 0.2);
  }

  playHeartbeat(intensity = 0.6) {
    if (this.isAudioBlocked()) return;
    const ctx = this.resumeContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const vol = 0.14 + intensity * 0.21;
    const beats = [
      [now, 58, 0.14, vol],
      [now + 0.17, 50, 0.16, vol * 0.78],
    ];
    for (const [t, freq, dur, v] of beats) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.exponentialRampToValueAtTime(32, t + dur);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(v, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0005, t + dur);

      osc.connect(gain);
      gain.connect(this.masterGain);
      this.trackSynth(osc, gain);
      osc.start(t);
      osc.stop(t + dur + 0.02);
    }
  }

  playKingEntrance() {
    if (this.isAudioBlocked()) return;
    const ctx = this.resumeContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(88, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.75);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.24, now + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.0005, now + 0.8);

    osc.connect(gain);
    gain.connect(this.masterGain);
    this.trackSynth(osc, gain);
    osc.start(now);
    osc.stop(now + 0.82);
  }

  playKingRoar() {
    if (this.isAudioBlocked()) return;
    const ctx = this.resumeContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(118, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.42);

    const sub = ctx.createOscillator();
    sub.type = 'triangle';
    sub.frequency.setValueAtTime(64, now);
    sub.frequency.exponentialRampToValueAtTime(36, now + 0.45);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(540, now);
    filter.frequency.exponentialRampToValueAtTime(210, now + 0.42);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.24, now + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.0005, now + 0.48);

    osc.connect(filter);
    sub.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    this.trackSynth(osc, gain);
    this.trackSynth(sub, gain);
    osc.start(now);
    sub.start(now);
    osc.stop(now + 0.5);
    sub.stop(now + 0.5);
  }

  playRoofCrack() {
    if (this.isAudioBlocked()) return;
    const ctx = this.resumeContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    if (this.noiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(720, now);
      bp.Q.value = 1.6;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.001, now);
      ng.gain.linearRampToValueAtTime(0.22, now + 0.01);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      src.connect(bp);
      bp.connect(ng);
      ng.connect(this.masterGain);
      this.trackSynth(src, ng);
      src.start(now);
      src.stop(now + 0.24);
    }

    const thud = ctx.createOscillator();
    thud.type = 'sine';
    thud.frequency.setValueAtTime(92, now);
    thud.frequency.exponentialRampToValueAtTime(34, now + 0.22);
    const tg = ctx.createGain();
    tg.gain.setValueAtTime(0.001, now);
    tg.gain.linearRampToValueAtTime(0.26, now + 0.012);
    tg.gain.exponentialRampToValueAtTime(0.0005, now + 0.24);
    thud.connect(tg);
    tg.connect(this.masterGain);
    this.trackSynth(thud, tg);
    thud.start(now);
    thud.stop(now + 0.26);
  }
}
