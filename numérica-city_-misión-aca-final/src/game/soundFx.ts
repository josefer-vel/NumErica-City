interface MusicStep {
  bass: number | null;
  chord: number[] | null;
  melody: number | null;
  melodyDur?: number;
}

// Warm 4-bar retro-modern synth loop (Fmaj7 -> G6 -> Em7 -> Am7) at 96 BPM (8th-note steps = 32 steps)
const BPM = 96;
const STEP_SEC = 60 / BPM / 2; // 8th note = 0.3125s

const MUSIC_PATTERN: MusicStep[] = [
  // Bar 1: Fmaj7
  { bass: 174.61, chord: [261.63, 329.63, 440.0], melody: 659.25, melodyDur: 0.45 },
  { bass: null, chord: null, melody: null },
  { bass: null, chord: null, melody: 523.25, melodyDur: 0.28 },
  { bass: 174.61, chord: null, melody: 587.33, melodyDur: 0.28 },
  { bass: null, chord: [261.63, 329.63, 440.0], melody: 659.25, melodyDur: 0.42 },
  { bass: null, chord: null, melody: null },
  { bass: 196.0, chord: null, melody: 523.25, melodyDur: 0.26 },
  { bass: null, chord: null, melody: 440.0, melodyDur: 0.26 },

  // Bar 2: G6
  { bass: 196.0, chord: [293.66, 329.63, 493.88], melody: 587.33, melodyDur: 0.48 },
  { bass: null, chord: null, melody: null },
  { bass: null, chord: null, melody: 493.88, melodyDur: 0.28 },
  { bass: 196.0, chord: null, melody: 523.25, melodyDur: 0.28 },
  { bass: null, chord: [293.66, 329.63, 493.88], melody: 587.33, melodyDur: 0.42 },
  { bass: null, chord: null, melody: 659.25, melodyDur: 0.28 },
  { bass: 220.0, chord: null, melody: 587.33, melodyDur: 0.28 },
  { bass: null, chord: null, melody: null },

  // Bar 3: Em7
  { bass: 164.81, chord: [246.94, 293.66, 392.0], melody: 783.99, melodyDur: 0.48 },
  { bass: null, chord: null, melody: null },
  { bass: null, chord: null, melody: 659.25, melodyDur: 0.28 },
  { bass: 164.81, chord: null, melody: 587.33, melodyDur: 0.28 },
  { bass: null, chord: [246.94, 293.66, 392.0], melody: 659.25, melodyDur: 0.42 },
  { bass: null, chord: null, melody: null },
  { bass: 196.0, chord: null, melody: 523.25, melodyDur: 0.26 },
  { bass: null, chord: null, melody: 493.88, melodyDur: 0.26 },

  // Bar 4: Am7
  { bass: 220.0, chord: [261.63, 329.63, 392.0], melody: 523.25, melodyDur: 0.5 },
  { bass: null, chord: null, melody: null },
  { bass: null, chord: null, melody: 440.0, melodyDur: 0.28 },
  { bass: 220.0, chord: null, melody: 523.25, melodyDur: 0.28 },
  { bass: null, chord: [261.63, 329.63, 392.0], melody: 659.25, melodyDur: 0.36 },
  { bass: null, chord: null, melody: 587.33, melodyDur: 0.26 },
  { bass: 196.0, chord: null, melody: 523.25, melodyDur: 0.26 },
  { bass: null, chord: null, melody: 440.0, melodyDur: 0.28 },
];

class SoundFX {
  private ctx: AudioContext | null = null;
  private sfxGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private musicFilter: BiquadFilterNode | null = null;

  private muted = false;
  private musicEnabled = true;
  private musicPlaying = false;
  private musicTimerId: number | null = null;
  private nextStepTime = 0;
  private stepIndex = 0;

  public isMuted(): boolean {
    return this.muted;
  }

  public isMusicEnabled(): boolean {
    return this.musicEnabled;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    this.syncMasterVolumes();
  }

  public setMusicEnabled(enabled: boolean): void {
    this.musicEnabled = enabled;
    if (enabled && !this.muted) {
      this.startMusic();
    } else if (!enabled) {
      this.stopMusic();
    }
    this.syncMasterVolumes();
  }

  public toggleMusic(): boolean {
    this.setMusicEnabled(!this.musicEnabled);
    return this.musicEnabled;
  }

  private ensureContext(allowWhenMuted = false): AudioContext | null {
    if ((!allowWhenMuted && this.muted) || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = this.muted ? 0 : 1;
      this.sfxGain.connect(this.ctx.destination);

      this.musicFilter = this.ctx.createBiquadFilter();
      this.musicFilter.type = 'lowpass';
      this.musicFilter.frequency.value = 1750;
      this.musicFilter.Q.value = 0.7;

      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = !this.muted && this.musicEnabled ? 0.22 : 0;
      this.musicFilter.connect(this.musicGain);
      this.musicGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private syncMasterVolumes(): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (this.sfxGain) {
      this.sfxGain.gain.setTargetAtTime(this.muted ? 0 : 1, now, 0.03);
    }
    if (this.musicGain) {
      const target = !this.muted && this.musicEnabled && this.musicPlaying ? 0.22 : 0;
      this.musicGain.gain.setTargetAtTime(target, now, 0.08);
    }
  }

  public startMusic(): void {
    if (!this.musicEnabled || this.muted) return;
    const ctx = this.ensureContext(true);
    if (!ctx) return;

    this.musicPlaying = true;
    this.syncMasterVolumes();

    if (this.musicTimerId !== null) return;
    this.nextStepTime = ctx.currentTime + 0.06;

    this.musicTimerId = window.setInterval(() => {
      if (!this.ctx || !this.musicPlaying || !this.musicEnabled || this.muted) return;
      if (typeof document !== 'undefined' && document.hidden) {
        this.nextStepTime = this.ctx.currentTime + 0.1;
        return;
      }
      if (this.ctx.state !== 'running') {
        this.nextStepTime = this.ctx.currentTime + 0.08;
        return;
      }
      // Prevent catch-up burst after tab sleep
      if (this.nextStepTime < this.ctx.currentTime - 0.3) {
        this.nextStepTime = this.ctx.currentTime + 0.05;
      }

      while (this.nextStepTime < this.ctx.currentTime + 0.24) {
        this.scheduleMusicStep(this.stepIndex, this.nextStepTime);
        this.stepIndex = (this.stepIndex + 1) % MUSIC_PATTERN.length;
        this.nextStepTime += STEP_SEC;
      }
    }, 75);
  }

  public stopMusic(): void {
    this.musicPlaying = false;
    if (this.musicTimerId !== null) {
      window.clearInterval(this.musicTimerId);
      this.musicTimerId = null;
    }
    this.syncMasterVolumes();
  }

  private scheduleMusicStep(idx: number, time: number): void {
    if (!this.ctx || !this.musicFilter) return;
    const step = MUSIC_PATTERN[idx];

    // Warm triangle bass
    if (step.bass) {
      this.playMusicOsc(step.bass * 0.5, 'triangle', 0.42, 0.16, time);
    }

    // Soft electric-piano chord pad
    if (step.chord) {
      for (const freq of step.chord) {
        this.playMusicOsc(freq, 'sine', 0.95, 0.055, time);
      }
    }

    // Gentle marimba-like lead melody
    if (step.melody) {
      this.playMusicOsc(step.melody, 'triangle', step.melodyDur ?? 0.3, 0.075, time);
    }
  }

  private playMusicOsc(
    freq: number,
    type: OscillatorType,
    duration: number,
    peakGain: number,
    startTime: number
  ): void {
    if (!this.ctx || !this.musicFilter) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(peakGain, startTime + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(gain);
    gain.connect(this.musicFilter);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.03);
  }

  private playTone(freq: number, duration: number, type: OscillatorType, gainVal = 0.06, delay = 0) {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(gainVal, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public playStep() {
    this.playTone(220, 0.05, 'triangle', 0.02);
  }

  public playStationOpen() {
    this.playTone(523.25, 0.12, 'sine', 0.06, 0);
    this.playTone(659.25, 0.15, 'sine', 0.06, 0.07);
  }

  public playMissionSuccess() {
    this.playTone(523.25, 0.16, 'triangle', 0.08, 0);
    this.playTone(659.25, 0.16, 'triangle', 0.08, 0.09);
    this.playTone(783.99, 0.18, 'triangle', 0.08, 0.18);
    this.playTone(1046.5, 0.35, 'sine', 0.09, 0.27);
  }

  public playError() {
    this.playTone(210, 0.14, 'sawtooth', 0.045, 0);
    this.playTone(165, 0.2, 'sawtooth', 0.045, 0.1);
  }
}

export const soundFx = new SoundFX();
