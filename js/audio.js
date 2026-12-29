/**
 * Web Audio API sound engine built around the repository's original SFX files.
 * - Uses .ogg (smaller) with automatic .wav fallback for Safari/compatibility.
 * - Trims leading/trailing silence via exact envelope offsets (without altering repo files).
 * - Enforces anti-overlap cooldowns and cleanly stops active sources on state changes.
 * - Respects mute, master volume, and UI click preference.
 */

const SFX_CONFIG = Object.freeze({
  wing: { file: 'wing', offset: 0.0, duration: 0.32, gain: 0.72, cooldownMs: 55, maxConcurrent: 2 },
  point: { file: 'point', offset: 0.1, duration: 0.85, gain: 0.8, cooldownMs: 80, maxConcurrent: 2 },
  hit: { file: 'hit', offset: 0.01, duration: 0.45, gain: 0.9, cooldownMs: 120, maxConcurrent: 1 },
  die: { file: 'die', offset: 0.3, duration: 0.82, gain: 1.35, cooldownMs: 180, maxConcurrent: 1 },
  swoosh: { file: 'swoosh', offset: 0.02, duration: 0.64, gain: 0.65, cooldownMs: 120, maxConcurrent: 1 },
});

function pickAudioExtension() {
  if (typeof document === 'undefined') return 'wav';
  const probe = document.createElement('audio');
  if (probe.canPlayType && probe.canPlayType('audio/ogg; codecs="vorbis"').replace(/no/, '')) {
    return 'ogg';
  }
  return 'wav';
}

export class AudioManager {
  constructor(initialSettings = {}) {
    this.muted = Boolean(initialSettings.muted);
    this.volume = typeof initialSettings.volume === 'number' ? initialSettings.volume : 0.85;
    this.uiSounds = initialSettings.uiSounds !== undefined ? Boolean(initialSettings.uiSounds) : true;

    this.ctx = null;
    this.masterGain = null;
    this.buffers = new Map();
    this.rawBuffers = new Map();
    this.activeSources = new Map(); // name -> Set<AudioBufferSourceNode>
    this.lastPlayed = new Map();
    this.ext = pickAudioExtension();
    this.loadingPromise = null;
    this.unlocked = false;
  }

  ensureContext() {
    if (this.ctx) return this.ctx;
    if (typeof window === 'undefined') return null;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;

    this.ctx = new AudioCtx();
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = this.muted ? 0 : this.volume;
    this.masterGain.connect(this.ctx.destination);
    return this.ctx;
  }

  async preload() {
    if (this.loadingPromise) return this.loadingPromise;
    this.loadingPromise = (async () => {
      const entries = Object.entries(SFX_CONFIG);
      await Promise.all(
        entries.map(async ([name, cfg]) => {
          const urls = [`./audio/${cfg.file}.${this.ext}`];
          if (this.ext !== 'wav') urls.push(`./audio/${cfg.file}.wav`);

          for (const url of urls) {
            try {
              const res = await fetch(url);
              if (!res.ok) continue;
              const arr = await res.arrayBuffer();
              this.rawBuffers.set(name, arr);
              if (this.ctx) {
                const decoded = await this.ctx.decodeAudioData(arr.slice(0));
                this.buffers.set(name, decoded);
              }
              break;
            } catch {
              // Try next extension fallback
            }
          }
        }),
      );
    })();
    return this.loadingPromise;
  }

  async decodePendingBuffers() {
    if (!this.ctx) return;
    const tasks = [];
    for (const [name, raw] of this.rawBuffers.entries()) {
      if (this.buffers.has(name)) continue;
      tasks.push(
        this.ctx
          .decodeAudioData(raw.slice(0))
          .then((decoded) => {
            this.buffers.set(name, decoded);
          })
          .catch(() => {
            // Silently ignore if browser fails to decode an individual sound
          }),
      );
    }
    if (tasks.length > 0) await Promise.all(tasks);
  }

  unlock() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    if (!this.unlocked) {
      this.unlocked = true;
      this.preload().then(() => this.decodePendingBuffers());
    } else if (this.buffers.size < Object.keys(SFX_CONFIG).length) {
      this.decodePendingBuffers();
    }
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setValueAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime);
    }
    if (this.muted) {
      this.stopAll();
    }
  }

  setVolume(volume) {
    this.volume = Math.max(0, Math.min(1, Number(volume) || 0));
    if (this.masterGain && this.ctx && !this.muted) {
      this.masterGain.gain.setValueAtTime(this.volume, this.ctx.currentTime);
    }
  }

  setUiSounds(enabled) {
    this.uiSounds = Boolean(enabled);
  }

  play(name, { pitch = 1.0, gainScale = 1.0 } = {}) {
    if (this.muted || this.volume <= 0) return;
    const cfg = SFX_CONFIG[name];
    if (!cfg) return;

    const nowMs = performance.now();
    const last = this.lastPlayed.get(name) || 0;
    if (nowMs - last < cfg.cooldownMs) return;

    const ctx = this.ensureContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }

    const buffer = this.buffers.get(name);
    if (!buffer) {
      this.unlock();
      return;
    }

    let group = this.activeSources.get(name);
    if (!group) {
      group = new Set();
      this.activeSources.set(name, group);
    }

    while (group.size >= cfg.maxConcurrent) {
      const oldest = group.values().next().value;
      try {
        oldest.stop();
      } catch {
        // Already stopped
      }
      group.delete(oldest);
    }

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = pitch;

    const gainNode = ctx.createGain();
    gainNode.gain.value = Math.min(2.0, cfg.gain * gainScale);

    source.connect(gainNode);
    gainNode.connect(this.masterGain);

    const safeOffset = Math.min(cfg.offset, Math.max(0, buffer.duration - 0.02));
    const safeDuration = Math.min(cfg.duration, Math.max(0.02, buffer.duration - safeOffset));

    group.add(source);
    source.onended = () => {
      group.delete(source);
      source.disconnect();
      gainNode.disconnect();
    };

    try {
      source.start(0, safeOffset, safeDuration);
      this.lastPlayed.set(name, nowMs);
    } catch {
      group.delete(source);
    }
  }

  playUiClick() {
    if (this.muted || !this.uiSounds || this.volume <= 0) return;
    const ctx = this.ensureContext();
    if (!ctx || ctx.state !== 'running') return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(760, now + 0.04);

    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.06);
  }

  playCountdownTick(isGo = false) {
    if (this.muted || this.volume <= 0) return;
    const ctx = this.ensureContext();
    if (!ctx || ctx.state !== 'running') return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(isGo ? 880 : 520, now);
    gain.gain.setValueAtTime(isGo ? 0.14 : 0.1, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (isGo ? 0.18 : 0.1));

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + (isGo ? 0.19 : 0.11));
  }

  stopSound(name) {
    const group = this.activeSources.get(name);
    if (!group) return;
    for (const source of group) {
      try {
        source.stop();
      } catch {
        // Already ended
      }
    }
    group.clear();
  }

  stopGameplaySounds() {
    this.stopSound('wing');
    this.stopSound('point');
    this.stopSound('hit');
    this.stopSound('die');
  }

  stopAll() {
    for (const name of this.activeSources.keys()) {
      this.stopSound(name);
    }
  }
}
