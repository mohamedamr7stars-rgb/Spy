/**
 * Procedural Web Audio API thriller soundscape engine.
 * Zero external audio files required — runs cleanly in browsers once user interacts.
 */

class ThrillerSoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private droneOscA: OscillatorNode | null = null;
  private droneOscB: OscillatorNode | null = null;
  private droneFilter: BiquadFilterNode | null = null;
  private windSource: AudioBufferSourceNode | null = null;
  private windGain: GainNode | null = null;
  private heartbeatTimer: number | null = null;

  private enabled = true;
  private musicVol = 0.45;
  private sfxVol = 0.7;
  private tensionLevel = 0;
  private isNight = false;
  private unlocked = false;

  public unlock() {
    if (this.unlocked) {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.musicGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();

      this.musicGain.connect(this.masterGain);
      this.sfxGain.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      this.applyVolumes();
      this.startAmbienceBed();
      this.unlocked = true;
    } catch {
      // Ignore Web Audio errors on restricted browsers
    }
  }

  public configure(enabled: boolean, musicVolume: number, sfxVolume: number) {
    this.enabled = enabled;
    this.musicVol = Math.max(0, Math.min(1, musicVolume));
    this.sfxVol = Math.max(0, Math.min(1, sfxVolume));
    this.applyVolumes();
  }

  public setAtmosphere(tensionLevel: number, isNight: boolean) {
    this.tensionLevel = Math.max(0, Math.min(4, tensionLevel));
    this.isNight = isNight;
    if (!this.ctx || !this.droneFilter || !this.droneOscB || !this.windGain) return;

    const now = this.ctx.currentTime;
    // Escalate dissonance and filter brightness slightly as citizens fall
    const cutoff = isNight ? 180 + this.tensionLevel * 45 : 140 + this.tensionLevel * 30;
    this.droneFilter.frequency.setTargetAtTime(cutoff, now, 1.2);

    // Shifts from calm fifth (82.4 Hz / 110 Hz) toward eerie minor/tritone
    const baseFreq = 55; // A1
    const secondFreqs = [82.41, 77.78, 73.42, 65.41, 61.74]; // E2 -> Eb2 -> D2 -> C2 -> B1
    this.droneOscB.frequency.setTargetAtTime(secondFreqs[this.tensionLevel] || 65.41, now, 1.5);
    if (this.droneOscA) {
      this.droneOscA.frequency.setTargetAtTime(isNight ? baseFreq * 0.94 : baseFreq, now, 1.2);
    }

    this.windGain.gain.setTargetAtTime(isNight ? 0.08 + this.tensionLevel * 0.025 : 0.03, now, 1.0);
    this.updateHeartbeatLoop();
  }

  private applyVolumes() {
    if (!this.ctx || !this.masterGain || !this.musicGain || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(this.enabled ? 1 : 0, now, 0.08);
    this.musicGain.gain.setTargetAtTime(this.musicVol * 0.35, now, 0.12);
    this.sfxGain.gain.setTargetAtTime(this.sfxVol * 0.75, now, 0.08);
  }

  private startAmbienceBed() {
    if (!this.ctx || !this.musicGain) return;

    // Low dark harmonic drone
    this.droneFilter = this.ctx.createBiquadFilter();
    this.droneFilter.type = 'lowpass';
    this.droneFilter.frequency.value = 160;
    this.droneFilter.Q.value = 2.2;

    const droneGain = this.ctx.createGain();
    droneGain.gain.value = 0.28;

    this.droneOscA = this.ctx.createOscillator();
    this.droneOscA.type = 'sawtooth';
    this.droneOscA.frequency.value = 55;

    this.droneOscB = this.ctx.createOscillator();
    this.droneOscB.type = 'triangle';
    this.droneOscB.frequency.value = 82.41;

    this.droneOscA.connect(this.droneFilter);
    this.droneOscB.connect(this.droneFilter);
    this.droneFilter.connect(droneGain);
    droneGain.connect(this.musicGain);

    this.droneOscA.start();
    this.droneOscB.start();

    // Filtered noise wind ambience
    const bufferSize = this.ctx.sampleRate * 3;
    const noiseBuffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      data[i] = (lastOut + 0.02 * white) / 1.02;
      lastOut = data[i];
      data[i] *= 3.0;
    }

    this.windSource = this.ctx.createBufferSource();
    this.windSource.buffer = noiseBuffer;
    this.windSource.loop = true;

    const windFilter = this.ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 340;
    windFilter.Q.value = 0.7;

    this.windGain = this.ctx.createGain();
    this.windGain.gain.value = 0.04;

    this.windSource.connect(windFilter);
    windFilter.connect(this.windGain);
    this.windGain.connect(this.musicGain);
    this.windSource.start();
  }

  private updateHeartbeatLoop() {
    if (this.heartbeatTimer !== null) {
      window.clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    if (!this.isNight && this.tensionLevel < 2) return;
    const intervalMs = Math.max(920, 1850 - this.tensionLevel * 220);
    this.heartbeatTimer = window.setInterval(() => {
      if (this.enabled && this.unlocked && this.ctx?.state === 'running') {
        this.playHeartbeatBeat();
      }
    }, intervalMs);
  }

  private playHeartbeatBeat() {
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const volume = 0.14 + this.tensionLevel * 0.045;
    this.thump(now, 58, volume);
    this.thump(now + 0.22, 48, volume * 0.65);
  }

  private thump(startTime: number, freq: number, volume: number) {
    if (!this.ctx || !this.sfxGain) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, startTime);
    osc.frequency.exponentialRampToValueAtTime(28, startTime + 0.18);

    gain.gain.setValueAtTime(0.001, startTime);
    gain.gain.linearRampToValueAtTime(volume, startTime + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.22);

    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(startTime);
    osc.stop(startTime + 0.24);
  }

  public playCue(cue: 'phase' | 'vote' | 'death' | 'reveal' | 'win_citizens' | 'win_spies' | 'start') {
    if (!this.enabled || !this.unlocked || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;

    switch (cue) {
      case 'start': {
        this.playTone(196, now, 0.9, 'triangle', 0.22);
        this.playTone(233.08, now + 0.25, 1.1, 'triangle', 0.2);
        this.playTone(130.81, now, 1.4, 'sine', 0.26);
        break;
      }
      case 'phase': {
        this.playTone(220, now, 0.45, 'sine', 0.18);
        this.playTone(164.81, now + 0.18, 0.7, 'sine', 0.16);
        break;
      }
      case 'vote': {
        this.playTone(520, now, 0.08, 'triangle', 0.12);
        break;
      }
      case 'reveal': {
        this.playTone(146.83, now, 0.85, 'triangle', 0.22);
        this.playTone(293.66, now + 0.12, 0.65, 'sine', 0.14);
        break;
      }
      case 'death': {
        this.thump(now, 95, 0.55);
        this.playTone(110, now, 1.8, 'sawtooth', 0.11);
        this.playTone(116.54, now + 0.08, 1.7, 'sawtooth', 0.09); // tense minor second
        break;
      }
      case 'win_citizens': {
        this.playTone(261.63, now, 0.9, 'triangle', 0.2);
        this.playTone(329.63, now + 0.18, 1.0, 'triangle', 0.18);
        this.playTone(392.0, now + 0.36, 1.3, 'triangle', 0.2);
        break;
      }
      case 'win_spies': {
        this.thump(now, 88, 0.5);
        this.playTone(130.81, now, 1.4, 'sawtooth', 0.14);
        this.playTone(185.0, now + 0.22, 1.4, 'sawtooth', 0.12); // tritone
        break;
      }
    }
  }

  public playMiniTap(kind: 'tap' | 'good' | 'bad' | 'done') {
    if (!this.enabled || !this.unlocked || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    if (kind === 'tap') this.playTone(440, now, 0.06, 'sine', 0.08);
    if (kind === 'good') this.playTone(587.33, now, 0.12, 'triangle', 0.12);
    if (kind === 'bad') this.playTone(196, now, 0.18, 'sawtooth', 0.09);
    if (kind === 'done') {
      this.playTone(523.25, now, 0.15, 'triangle', 0.13);
      this.playTone(659.25, now + 0.1, 0.25, 'triangle', 0.13);
    }
  }

  private playTone(freq: number, start: number, dur: number, type: OscillatorType, vol: number) {
    if (!this.ctx || !this.sfxGain) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = type === 'sawtooth' ? 900 : 2200;

    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    gain.gain.setValueAtTime(0.001, start);
    gain.gain.linearRampToValueAtTime(vol, start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, start + dur);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(start);
    osc.stop(start + dur + 0.02);
  }
}

export const soundEngine = new ThrillerSoundEngine();
