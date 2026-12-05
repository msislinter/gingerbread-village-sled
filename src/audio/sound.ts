import type { GameEvent } from '../types';

const COIN_PENTATONIC_HZ = [
  523.25, // C5
  587.33, // D5
  659.25, // E5
  783.99, // G5
  880.0,  // A5
  1046.5, // C6
  1174.66,// D6
  1318.51,// E6
  1567.98,// G6
];

// Cheerful original holiday village music-box melody (MIDI-like note Hz, 0 = rest)
const MELODY_NOTES_HZ = [
  659.25, 659.25, 659.25, 0,
  783.99, 659.25, 587.33, 523.25,
  587.33, 659.25, 783.99, 880.0,
  783.99, 0, 659.25, 0,
  880.0,  783.99, 659.25, 587.33,
  523.25, 587.33, 659.25, 783.99,
  659.25, 587.33, 523.25, 587.33,
  523.25, 0, 0, 0,
];

const BASS_NOTES_HZ = [
  261.63, 0, 196.0, 0,
  261.63, 0, 196.0, 0,
  220.0,  0, 174.61, 0,
  196.0,  0, 196.0, 0,
  174.61, 0, 261.63, 0,
  261.63, 0, 196.0, 0,
  174.61, 0, 196.0, 0,
  261.63, 0, 196.0, 0,
];

type AudioContextCtor = typeof AudioContext;

function getAudioContextCtor(): AudioContextCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    AudioContext?: AudioContextCtor;
    webkitAudioContext?: AudioContextCtor;
  };
  return w.AudioContext ?? w.webkitAudioContext ?? null;
}

/**
 * Zero-dependency Web Audio synthesizer for festive SFX and holiday music-box loop.
 */
export class SoundManager {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private muted = false;
  private musicActive = false;
  private musicTimerId: number | null = null;
  private musicStep = 0;

  private coinStreak = 0;
  private lastCoinTimeMs = 0;

  unlock(): void {
    const Ctor = getAudioContextCtor();
    if (!Ctor) return;

    if (!this.ctx) {
      try {
        this.ctx = new Ctor();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = this.muted ? 0 : 0.8;
        this.masterGain.connect(this.ctx.destination);

        this.sfxGain = this.ctx.createGain();
        this.sfxGain.gain.value = 0.85;
        this.sfxGain.connect(this.masterGain);

        this.musicGain = this.ctx.createGain();
        this.musicGain.gain.value = 0.24;
        this.musicGain.connect(this.masterGain);

        this.noiseBuffer = this.createNoiseBuffer(this.ctx);
      } catch {
        this.ctx = null;
        return;
      }
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }

    if (this.musicActive && this.musicTimerId === null) {
      this.startMusicLoop();
    }
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * 0.4);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  isMuted(): boolean {
    return this.muted;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.8, this.ctx.currentTime, 0.02);
    }
    if (muted) {
      this.stopMusicLoop();
    } else if (this.musicActive) {
      this.startMusicLoop();
    }
  }

  toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  setMusicPlaying(active: boolean): void {
    this.musicActive = active;
    if (active && !this.muted) {
      this.startMusicLoop();
    } else {
      this.stopMusicLoop();
    }
  }

  private startMusicLoop(): void {
    if (this.musicTimerId !== null || typeof window === 'undefined') return;
    if (!this.ctx) return;

    const stepMs = 190; // Crisp upbeat ~158 BPM eighth notes
    this.musicTimerId = window.setInterval(() => {
      if (!this.ctx || !this.musicGain || this.muted || !this.musicActive) return;
      if (this.ctx.state !== 'running') return;

      const now = this.ctx.currentTime;
      const idx = this.musicStep % MELODY_NOTES_HZ.length;
      const melodyHz = MELODY_NOTES_HZ[idx];
      const bassHz = BASS_NOTES_HZ[idx];

      if (melodyHz > 0) {
        this.scheduleMusicTone(melodyHz, now, 0.17, 'triangle', 0.22);
        // Delicate celesta harmonic shimmer
        this.scheduleMusicTone(melodyHz * 2, now, 0.1, 'sine', 0.07);
      }

      if (bassHz > 0) {
        this.scheduleMusicTone(bassHz, now, 0.24, 'sine', 0.16);
      }

      // Soft sleigh-bell jingle on offbeats
      if (idx % 2 === 1) {
        this.scheduleSleighBell(now, 0.045);
      }

      this.musicStep = (this.musicStep + 1) % MELODY_NOTES_HZ.length;
    }, stepMs);
  }

  private stopMusicLoop(): void {
    if (this.musicTimerId !== null && typeof window !== 'undefined') {
      window.clearInterval(this.musicTimerId);
      this.musicTimerId = null;
    }
  }

  private scheduleMusicTone(
    freq: number,
    startTime: number,
    duration: number,
    type: OscillatorType,
    peakGain: number
  ): void {
    if (!this.ctx || !this.musicGain) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(peakGain, startTime + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(gain);
    gain.connect(this.musicGain);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }

  private scheduleSleighBell(startTime: number, peakGain: number): void {
    if (!this.ctx || !this.musicGain || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(6800, startTime);
    filter.Q.setValueAtTime(6.0, startTime);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(peakGain, startTime + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.07);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.musicGain);
    src.start(startTime);
    src.stop(startTime + 0.08);
  }

  private canPlaySfx(): boolean {
    if (this.muted || !this.ctx || !this.sfxGain) return false;
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx.state === 'running';
  }

  private playTone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType,
    peakGain: number,
    delay: number = 0
  ): void {
    if (!this.ctx || !this.sfxGain) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, t0);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t0 + duration);
    }

    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(peakGain, t0 + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);

    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(t0);
    osc.stop(t0 + duration + 0.02);
  }

  private playNoiseSweep(
    freqStart: number,
    freqEnd: number,
    duration: number,
    peakGain: number,
    q: number = 1.6
  ): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const t0 = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = q;
    filter.frequency.setValueAtTime(freqStart, t0);
    filter.frequency.exponentialRampToValueAtTime(Math.max(80, freqEnd), t0 + duration);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(peakGain, t0 + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    src.start(t0);
    src.stop(t0 + duration + 0.02);
  }

  playCoin(): void {
    if (!this.canPlaySfx()) return;
    const nowMs = performance.now();
    if (nowMs - this.lastCoinTimeMs < 750) {
      this.coinStreak = Math.min(COIN_PENTATONIC_HZ.length - 1, this.coinStreak + 1);
    } else {
      this.coinStreak = 0;
    }
    this.lastCoinTimeMs = nowMs;

    const hz = COIN_PENTATONIC_HZ[this.coinStreak];
    this.playTone(hz, hz * 1.02, 0.13, 'sine', 0.24);
    this.playTone(hz * 1.5, hz * 1.52, 0.11, 'triangle', 0.12, 0.025);
  }

  playSweet(): void {
    if (!this.canPlaySfx()) return;
    const notes = [659.25, 880.0, 1046.5, 1318.51];
    notes.forEach((hz, i) => {
      this.playTone(hz, hz * 1.01, 0.18, 'triangle', 0.2, i * 0.04);
    });
  }

  playJump(): void {
    if (!this.canPlaySfx()) return;
    this.playTone(230, 560, 0.15, 'sine', 0.2);
    this.playNoiseSweep(650, 2200, 0.14, 0.12, 1.4);
  }

  playDuck(): void {
    if (!this.canPlaySfx()) return;
    this.playTone(420, 170, 0.13, 'triangle', 0.16);
    this.playNoiseSweep(1800, 420, 0.16, 0.14, 1.2);
  }

  playLane(): void {
    if (!this.canPlaySfx()) return;
    this.playNoiseSweep(900, 2100, 0.09, 0.11, 2.0);
    this.playTone(300, 410, 0.07, 'sine', 0.09);
  }

  playNearMiss(): void {
    if (!this.canPlaySfx()) return;
    this.playTone(880, 1174.66, 0.11, 'sine', 0.18);
    this.playTone(1318.51, 1567.98, 0.13, 'triangle', 0.14, 0.055);
  }

  playPowerUp(): void {
    if (!this.canPlaySfx()) return;
    const fanfare = [523.25, 659.25, 783.99, 1046.5];
    fanfare.forEach((hz, i) => {
      this.playTone(hz, hz, 0.22, 'triangle', 0.22, i * 0.055);
      this.playTone(hz * 2, hz * 2, 0.14, 'sine', 0.08, i * 0.055);
    });
  }

  playMagnetActivate(): void {
    if (!this.canPlaySfx()) return;
    this.playTone(320, 880, 0.22, 'sawtooth', 0.1);
    this.playTone(659.25, 1318.51, 0.24, 'triangle', 0.18, 0.05);
  }

  playShieldBreak(): void {
    if (!this.canPlaySfx()) return;
    this.playTone(980, 260, 0.26, 'triangle', 0.26);
    this.playTone(1480, 740, 0.18, 'sine', 0.16, 0.03);
    this.playNoiseSweep(3200, 800, 0.2, 0.15, 2.2);
  }

  playCrash(): void {
    if (!this.canPlaySfx()) return;
    this.playTone(210, 62, 0.32, 'sawtooth', 0.25);
    this.playTone(150, 48, 0.36, 'triangle', 0.28, 0.02);
    this.playNoiseSweep(950, 180, 0.28, 0.22, 0.9);
  }

  playZoneChange(): void {
    if (!this.canPlaySfx()) return;
    const chime = [783.99, 987.77, 1174.66];
    chime.forEach((hz, i) => {
      this.playTone(hz, hz, 0.24, 'sine', 0.13, i * 0.07);
    });
  }

  playUiClick(): void {
    if (!this.canPlaySfx()) return;
    this.playTone(580, 820, 0.06, 'sine', 0.16);
  }

  handleEvents(events: readonly GameEvent[]): void {
    for (const ev of events) {
      switch (ev.type) {
        case 'coin':
          this.playCoin();
          break;
        case 'sweet':
          this.playSweet();
          break;
        case 'jump':
          this.playJump();
          break;
        case 'duck':
          this.playDuck();
          break;
        case 'lane':
          this.playLane();
          break;
        case 'near_miss':
          this.playNearMiss();
          break;
        case 'powerup':
          this.playPowerUp();
          break;
        case 'magnet_activate':
          this.playMagnetActivate();
          break;
        case 'shield_break':
          this.playShieldBreak();
          break;
        case 'crash':
          this.playCrash();
          break;
        case 'zone_change':
          this.playZoneChange();
          break;
      }
    }
  }

  destroy(): void {
    this.stopMusicLoop();
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
