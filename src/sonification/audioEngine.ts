import { DrumEngine } from './drumEngine';
import type { DrumVoice } from './drumPatterns';

export type SynthTimbre = 'rhodes' | 'glass' | 'pluck';

function buildReverbImpulse(ctx: AudioContext, seconds = 2.4, decay = 2.8): AudioBuffer {
  const rate = ctx.sampleRate;
  const length = Math.floor(rate * seconds);
  const buffer = ctx.createBuffer(2, length, rate);
  let seed = 0x13579bdf;
  for (let ch = 0; ch < 2; ch += 1) {
    const channel = buffer.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < length; i += 1) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const white = (seed / 0xffffffff) * 2 - 1;
      // Gentle low-pass tail so reverb stays lush and warm
      lp = lp * 0.72 + white * 0.28;
      const env = Math.pow(1 - i / length, decay);
      channel[i] = lp * env;
    }
  }
  return buffer;
}

export class SequenceAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private trackBus: GainNode | null = null;
  private reverbSend: GainNode | null = null;
  private delaySend: GainNode | null = null;
  private delayNode: DelayNode | null = null;
  private drumGain: GainNode | null = null;
  private drumEngine: DrumEngine | null = null;
  private targetVolume = 0.55;

  init(): void {
    if (this.ctx) return;
    this.ctx = new AudioContext();

    // Soft mastering compressor to glue pad, bass, plucks, and drums
    const compressor = this.ctx.createDynamicsCompressor();
    compressor.threshold.value = -16;
    compressor.knee.value = 18;
    compressor.ratio.value = 3.5;
    compressor.attack.value = 0.01;
    compressor.release.value = 0.18;

    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = this.targetVolume * 0.55;
    this.masterGain.connect(compressor);
    compressor.connect(this.ctx.destination);

    // Dry music bus
    this.musicBus = this.ctx.createGain();
    this.musicBus.gain.value = 0.85;
    this.musicBus.connect(this.masterGain);

    // Algorithmic stereo reverb send
    const convolver = this.ctx.createConvolver();
    convolver.buffer = buildReverbImpulse(this.ctx, 2.3, 2.7);
    this.reverbSend = this.ctx.createGain();
    this.reverbSend.gain.value = 0.36;
    this.reverbSend.connect(convolver);
    convolver.connect(this.masterGain);

    // Warm filtered feedback echo
    this.delayNode = this.ctx.createDelay(1.2);
    this.delayNode.delayTime.value = 0.375;
    const delayFilter = this.ctx.createBiquadFilter();
    delayFilter.type = 'lowpass';
    delayFilter.frequency.value = 2100;
    const delayFeedback = this.ctx.createGain();
    delayFeedback.gain.value = 0.34;
    this.delaySend = this.ctx.createGain();
    this.delaySend.gain.value = 0.24;

    this.delaySend.connect(this.delayNode);
    this.delayNode.connect(delayFilter);
    delayFilter.connect(delayFeedback);
    delayFeedback.connect(this.delayNode);
    delayFilter.connect(this.masterGain);

    // Per-track sub-bus so switching proteins fades out sustained chords cleanly with zero key clash
    this.trackBus = this.createTrackBus();

    // Percussion bus
    this.drumGain = this.ctx.createGain();
    this.drumGain.gain.value = 0.5;
    this.drumGain.connect(this.masterGain);
    this.drumEngine = new DrumEngine(this.ctx, this.drumGain);
  }

  private createTrackBus(): GainNode | null {
    if (!this.ctx || !this.musicBus || !this.reverbSend) return null;
    const bus = this.ctx.createGain();
    bus.gain.value = 1;
    bus.connect(this.musicBus);
    bus.connect(this.reverbSend);
    return bus;
  }

  /**
   * Smoothly fades out all sustained voices from the outgoing protein track
   * and mounts a clean fresh voice bus for the incoming protein.
   */
  crossfadeTrack(fadeSeconds = 0.22): void {
    if (!this.ctx || !this.musicBus) return;
    const oldBus = this.trackBus;
    const now = this.ctx.currentTime;
    if (oldBus) {
      oldBus.gain.cancelScheduledValues(now);
      oldBus.gain.setValueAtTime(oldBus.gain.value, now);
      oldBus.gain.linearRampToValueAtTime(0.0001, now + fadeSeconds);
      window.setTimeout(() => {
        try {
          oldBus.disconnect();
        } catch {
          /* already disconnected */
        }
      }, Math.ceil((fadeSeconds + 0.1) * 1000));
    }
    this.trackBus = this.createTrackBus();
  }

  setVolume(volume: number): void {
    this.targetVolume = Math.max(0, Math.min(1, volume));
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setTargetAtTime(this.targetVolume * 0.55, now, 0.04);
  }

  setTempo(bpm: number): void {
    if (!this.ctx || !this.delayNode) return;
    // Dotted-eighth echo synced to BPM
    const dottedEighth = (60 / Math.max(60, bpm)) * 0.75;
    this.delayNode.delayTime.setTargetAtTime(Math.min(1.0, dottedEighth), this.ctx.currentTime, 0.08);
  }

  playNote(
    freq: number,
    velocity: number,
    duration: number,
    startTime: number,
    timbre: SynthTimbre = 'rhodes',
    pan = 0,
  ): void {
    if (!this.ctx || !this.musicBus || !this.reverbSend || !this.delaySend) return;

    const noteGain = this.ctx.createGain();
    const g = noteGain.gain;
    const peak = velocity * (timbre === 'glass' ? 0.44 : timbre === 'pluck' ? 0.56 : 0.48);

    const attack = timbre === 'pluck' ? 0.004 : 0.012;
    const decay = timbre === 'pluck' ? Math.min(duration * 0.45, 0.12) : Math.min(duration * 0.4, 0.09);
    const sustainLevel = Math.max(0.003, peak * (timbre === 'pluck' ? 0.22 : 0.5));
    const releaseEnd = Math.max(startTime + attack + decay + 0.06, startTime + duration * 1.6);

    g.setValueAtTime(0.0001, startTime);
    g.linearRampToValueAtTime(peak, startTime + attack);
    g.exponentialRampToValueAtTime(sustainLevel, startTime + attack + decay);
    g.exponentialRampToValueAtTime(0.0008, releaseEnd);

    // Optional stereo panner (safe fallback if StereoPannerNode unavailable in test env)
    let outputTarget: AudioNode = noteGain;
    if (typeof this.ctx.createStereoPanner === 'function') {
      const panner = this.ctx.createStereoPanner();
      panner.pan.value = Math.max(-0.65, Math.min(0.65, pan));
      noteGain.connect(panner);
      outputTarget = panner;
    }

    outputTarget.connect(this.trackBus ?? this.musicBus);
    outputTarget.connect(this.delaySend);

    const osc1 = this.ctx.createOscillator();
    osc1.frequency.value = freq;

    const osc2 = this.ctx.createOscillator();
    const blend = this.ctx.createGain();

    if (timbre === 'glass') {
      // Crisp bell-like 2x overtone shimmer
      osc1.type = 'sine';
      osc2.type = 'sine';
      osc2.frequency.value = freq * 2.002;
      blend.gain.value = 0.2;
    } else if (timbre === 'pluck') {
      // Crisp woody kalimba / plucked harp attack
      osc1.type = 'triangle';
      osc2.type = 'sine';
      osc2.frequency.value = freq * 3;
      blend.gain.setValueAtTime(0.24, startTime);
      blend.gain.exponentialRampToValueAtTime(0.01, startTime + Math.min(0.09, duration * 0.4));
    } else {
      // Warm Rhodes electric piano tone
      osc1.type = 'sine';
      osc2.type = 'triangle';
      osc2.frequency.value = freq * 1.0015;
      blend.gain.value = 0.22;
    }

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(timbre === 'pluck' ? 5400 : 3200, startTime);
    filter.frequency.exponentialRampToValueAtTime(timbre === 'pluck' ? 1200 : 1050, releaseEnd);

    osc1.connect(filter);
    osc2.connect(blend);
    blend.connect(filter);
    filter.connect(noteGain);

    const stopTime = releaseEnd + 0.03;
    osc1.start(startTime);
    osc2.start(startTime);
    osc1.stop(stopTime);
    osc2.stop(stopTime);
  }

  playPadChord(freqs: number[], velocity: number, duration: number, startTime: number): void {
    if (!this.ctx || !this.musicBus || !this.reverbSend || freqs.length === 0) return;

    const chordGain = this.ctx.createGain();
    const peak = (velocity * 0.16) / Math.sqrt(freqs.length);
    const attack = Math.min(0.85, duration * 0.32);
    const releaseStart = startTime + duration * 0.65;
    const endTime = startTime + duration * 1.15;

    chordGain.gain.setValueAtTime(0.0001, startTime);
    chordGain.gain.linearRampToValueAtTime(peak, startTime + attack);
    chordGain.gain.setValueAtTime(peak * 0.9, releaseStart);
    chordGain.gain.exponentialRampToValueAtTime(0.0005, endTime);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(580, startTime);
    filter.frequency.linearRampToValueAtTime(1280, startTime + duration * 0.5);
    filter.frequency.linearRampToValueAtTime(520, endTime);
    filter.Q.value = 0.8;

    filter.connect(chordGain);
    chordGain.connect(this.trackBus ?? this.musicBus);

    freqs.forEach((f, idx) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      osc.type = idx % 2 === 0 ? 'triangle' : 'sawtooth';
      osc.frequency.value = f * (idx % 2 === 0 ? 0.9985 : 1.0018);
      osc.connect(filter);
      osc.start(startTime);
      osc.stop(endTime + 0.04);
    });
  }

  playBass(freq: number, velocity: number, duration: number, startTime: number): void {
    if (!this.ctx || !this.musicBus) return;
    const oscSub = this.ctx.createOscillator();
    oscSub.type = 'sine';
    oscSub.frequency.value = freq;

    const oscWarm = this.ctx.createOscillator();
    oscWarm.type = 'triangle';
    oscWarm.frequency.value = freq * 2;

    const warmGain = this.ctx.createGain();
    warmGain.gain.value = 0.18;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(420, startTime);
    filter.frequency.exponentialRampToValueAtTime(170, startTime + duration);

    const gain = this.ctx.createGain();
    const peak = velocity * 0.36;
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(peak, startTime + 0.018);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

    oscSub.connect(filter);
    oscWarm.connect(warmGain);
    warmGain.connect(filter);
    filter.connect(gain);
    gain.connect(this.trackBus ?? this.musicBus);

    oscSub.start(startTime);
    oscWarm.start(startTime);
    oscSub.stop(startTime + duration + 0.03);
    oscWarm.stop(startTime + duration + 0.03);
  }

  playDrumHit(voice: DrumVoice, velocity: number, startTime: number): void {
    this.drumEngine?.playVoice(voice, velocity, startTime);
  }

  get currentTime(): number {
    return this.ctx?.currentTime ?? 0;
  }

  stop(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setValueAtTime(this.masterGain.gain.value, now);
    this.masterGain.gain.linearRampToValueAtTime(0, now + 0.12);
  }

  resume(): void {
    if (!this.ctx || !this.masterGain) return;
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    const now = this.ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setValueAtTime(this.masterGain.gain.value, now);
    this.masterGain.gain.linearRampToValueAtTime(this.targetVolume * 0.55, now + 0.08);
  }

  dispose(): void {
    this.stop();
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
      this.masterGain = null;
      this.musicBus = null;
      this.trackBus = null;
      this.reverbSend = null;
      this.delaySend = null;
      this.delayNode = null;
      this.drumGain = null;
      this.drumEngine = null;
    }
  }
}
