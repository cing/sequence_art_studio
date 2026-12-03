import { DrumEngine } from './drumEngine';
import type { DrumVoice } from './drumPatterns';

export type SynthTimbre =
  | 'rhodes'
  | 'glass'
  | 'pluck'
  | 'synth_lead'
  | 'marimba'
  | 'harp'
  | 'kalimba'
  | 'analog_arp'
  | 'organ_stab';
export type BassStyle = 'warm' | 'synth_saw' | 'deep_sub';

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
  private djFilter: BiquadFilterNode | null = null;
  private musicBus: GainNode | null = null;
  private trackBus: GainNode | null = null;
  private reverbSend: GainNode | null = null;
  private delaySend: GainNode | null = null;
  private delayNode: DelayNode | null = null;
  private drumGain: GainNode | null = null;
  private drumEngine: DrumEngine | null = null;
  private swellBuffer: AudioBuffer | null = null;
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

    // Master DJ transition filter (wide open at 18kHz normally, sweeps gently during style/track bridges)
    this.djFilter = this.ctx.createBiquadFilter();
    this.djFilter.type = 'lowpass';
    this.djFilter.frequency.value = 18000;
    this.djFilter.Q.value = 0.85;
    this.djFilter.connect(this.masterGain);

    // Dry music bus -> DJ filter
    this.musicBus = this.ctx.createGain();
    this.musicBus.gain.value = 0.85;
    this.musicBus.connect(this.djFilter);

    // Algorithmic stereo reverb send (bypasses DJ filter so reverb tails remain airy & lush during breakdowns)
    const convolver = this.ctx.createConvolver();
    convolver.buffer = buildReverbImpulse(this.ctx, 2.5, 2.6);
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

    // Percussion bus -> DJ filter so drums tuck smoothly underneath filter sweeps
    this.drumGain = this.ctx.createGain();
    this.drumGain.gain.value = 0.5;
    this.drumGain.connect(this.djFilter);
    this.drumEngine = new DrumEngine(this.ctx, this.drumGain);

    // Precompute soft noise buffer for subtle DJ transition breath swells
    const swellLen = Math.floor(this.ctx.sampleRate * 2.5);
    this.swellBuffer = this.ctx.createBuffer(1, swellLen, this.ctx.sampleRate);
    const swellData = this.swellBuffer.getChannelData(0);
    let seed = 0x2468ace1;
    let lp = 0;
    for (let i = 0; i < swellLen; i += 1) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const w = (seed / 0xffffffff) * 2 - 1;
      lp = lp * 0.8 + w * 0.2;
      swellData[i] = lp;
    }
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

  /**
   * Triggers a smooth DJ-style filter-sweep interlude & reverb wash across a transition bar:
   * sweeps the low-pass filter down into a spacious breakdown, plays a warm suspended bridge chord
   * and whisper-soft air swell, then opens cleanly back up into the incoming style's downbeat drop.
   */
  triggerDjBridge(durationSec: number, startTime: number, bridgeChordHz?: number[]): void {
    if (!this.ctx || !this.djFilter || !this.reverbSend) return;
    const safeDur = Math.max(0.8, Math.min(4.5, durationSec));
    const midTime = startTime + safeDur * 0.48;
    const endTime = startTime + safeDur;

    // 1. Low-pass filter sweep: warm dip down into breakdown, smooth sweep open into the drop
    const freq = this.djFilter.frequency;
    freq.cancelScheduledValues(startTime);
    freq.setValueAtTime(Math.max(1200, freq.value), startTime);
    freq.exponentialRampToValueAtTime(920, midTime);
    freq.exponentialRampToValueAtTime(18000, endTime);

    // 2. Reverb wash bloom during breakdown, settling cleanly on beat 1
    const rev = this.reverbSend.gain;
    rev.cancelScheduledValues(startTime);
    rev.setValueAtTime(rev.value, startTime);
    rev.linearRampToValueAtTime(0.62, midTime);
    rev.linearRampToValueAtTime(0.36, endTime + 0.15);

    // 3. Soft open atmospheric bridge chord (root + 5th + octave) gluing keys & moods together
    if (bridgeChordHz && bridgeChordHz.length > 0) {
      this.playPadChord(bridgeChordHz, 0.58, safeDur * 1.12, startTime);
    }

    // 4. Whisper-soft bandpass air swell lifting into the downbeat
    if (this.swellBuffer && this.masterGain) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.swellBuffer;
      src.loop = true;

      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.value = 1.6;
      bp.frequency.setValueAtTime(380, startTime);
      bp.frequency.exponentialRampToValueAtTime(2200, endTime);

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, startTime);
      g.gain.linearRampToValueAtTime(0.045, startTime + safeDur * 0.84);
      g.gain.exponentialRampToValueAtTime(0.0005, endTime + 0.08);

      src.connect(bp);
      bp.connect(g);
      g.connect(this.reverbSend);
      g.connect(this.masterGain);

      src.start(startTime);
      src.stop(endTime + 0.12);
    }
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
    // Dotted-eighth echo synced to BPM with slow time constant so gradual tempo ramps never warble
    const dottedEighth = (60 / Math.max(55, bpm)) * 0.75;
    this.delayNode.delayTime.setTargetAtTime(Math.min(1.0, dottedEighth), this.ctx.currentTime, 0.28);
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
    const peakGainByTimbre: Record<SynthTimbre, number> = {
      rhodes: 0.48,
      glass: 0.44,
      pluck: 0.56,
      synth_lead: 0.36,
      marimba: 0.58,
      harp: 0.46,
      kalimba: 0.54,
      analog_arp: 0.42,
      organ_stab: 0.46,
    };
    const peak = velocity * peakGainByTimbre[timbre];

    const attack =
      timbre === 'pluck' || timbre === 'marimba' || timbre === 'harp' || timbre === 'kalimba'
        ? 0.004
        : timbre === 'synth_lead' || timbre === 'analog_arp' || timbre === 'organ_stab'
          ? 0.008
          : 0.012;
    const decay =
      timbre === 'marimba' || timbre === 'kalimba'
        ? Math.min(duration * 0.44, 0.13)
        : timbre === 'harp'
          ? Math.min(duration * 0.55, 0.22)
          : timbre === 'analog_arp'
            ? Math.min(duration * 0.48, 0.14)
            : timbre === 'pluck' || timbre === 'organ_stab'
              ? Math.min(duration * 0.45, 0.12)
              : Math.min(duration * 0.4, 0.09);
    const sustainRatio =
      timbre === 'marimba'
        ? 0.14
        : timbre === 'kalimba'
          ? 0.2
          : timbre === 'pluck' || timbre === 'analog_arp'
            ? 0.24
            : timbre === 'harp'
              ? 0.28
              : timbre === 'organ_stab'
                ? 0.44
                : timbre === 'synth_lead'
                  ? 0.62
                  : 0.5;
    const sustainLevel = Math.max(0.003, peak * sustainRatio);
    const tailMult =
      timbre === 'harp'
        ? 2.4
        : timbre === 'kalimba'
          ? 1.9
          : timbre === 'marimba' || timbre === 'analog_arp'
            ? 1.35
            : 1.6;
    const releaseEnd = Math.max(startTime + attack + decay + 0.06, startTime + duration * tailMult);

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
    } else if (timbre === 'synth_lead') {
      // Lush detuned retro dual-saw synthwave lead
      osc1.type = 'sawtooth';
      osc2.type = 'sawtooth';
      osc1.frequency.value = freq * 0.996;
      osc2.frequency.value = freq * 1.004;
      blend.gain.value = 0.72;
    } else if (timbre === 'marimba') {
      // Resonant wooden marimba bar (fundamental sine + quick-decaying 4x mallet knock)
      osc1.type = 'sine';
      osc2.type = 'sine';
      osc2.frequency.value = freq * 4.0;
      blend.gain.setValueAtTime(0.32, startTime);
      blend.gain.exponentialRampToValueAtTime(0.005, startTime + 0.045);
    } else if (timbre === 'harp') {
      // Shimmering crystalline concert harp / celesta overtone bloom
      osc1.type = 'triangle';
      osc2.type = 'sine';
      osc2.frequency.value = freq * 2.0;
      blend.gain.setValueAtTime(0.34, startTime);
      blend.gain.exponentialRampToValueAtTime(0.06, releaseEnd);
    } else if (timbre === 'kalimba') {
      // Warm metallic thumb-piano tine (pure sine + quick 2.76x metallic tine ping)
      osc1.type = 'sine';
      osc2.type = 'sine';
      osc2.frequency.value = freq * 2.76;
      blend.gain.setValueAtTime(0.28, startTime);
      blend.gain.exponentialRampToValueAtTime(0.004, startTime + 0.065);
    } else if (timbre === 'analog_arp') {
      // Berlin-school analog arpeggio pluck (warm triangle + slight detuned sawtooth)
      osc1.type = 'triangle';
      osc2.type = 'sawtooth';
      osc2.frequency.value = freq * 1.003;
      blend.gain.setValueAtTime(0.55, startTime);
      blend.gain.exponentialRampToValueAtTime(0.14, releaseEnd);
    } else if (timbre === 'organ_stab') {
      // Classic deep-house warm Rhodes/M1 organ harmonic stab (fundamental + 2x drawbar)
      osc1.type = 'sine';
      osc2.type = 'triangle';
      osc2.frequency.value = freq * 2.0;
      blend.gain.value = 0.36;
    } else {
      // Warm Rhodes electric piano tone
      osc1.type = 'sine';
      osc2.type = 'triangle';
      osc2.frequency.value = freq * 1.0015;
      blend.gain.value = 0.22;
    }

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    if (timbre === 'synth_lead') {
      filter.Q.value = 2.6;
      filter.frequency.setValueAtTime(4800, startTime);
      filter.frequency.exponentialRampToValueAtTime(1150, releaseEnd);
    } else if (timbre === 'analog_arp') {
      filter.Q.value = 3.4;
      filter.frequency.setValueAtTime(3900, startTime);
      filter.frequency.exponentialRampToValueAtTime(760, releaseEnd);
    } else if (timbre === 'organ_stab') {
      filter.Q.value = 1.4;
      filter.frequency.setValueAtTime(2900, startTime);
      filter.frequency.exponentialRampToValueAtTime(840, releaseEnd);
    } else if (timbre === 'harp') {
      filter.frequency.setValueAtTime(6200, startTime);
      filter.frequency.exponentialRampToValueAtTime(1800, releaseEnd);
    } else if (timbre === 'marimba' || timbre === 'kalimba') {
      filter.frequency.setValueAtTime(3600, startTime);
      filter.frequency.exponentialRampToValueAtTime(980, releaseEnd);
    } else {
      filter.frequency.setValueAtTime(timbre === 'pluck' ? 5400 : 3200, startTime);
      filter.frequency.exponentialRampToValueAtTime(timbre === 'pluck' ? 1200 : 1050, releaseEnd);
    }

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

  playBass(
    freq: number,
    velocity: number,
    duration: number,
    startTime: number,
    style: BassStyle = 'warm',
  ): void {
    if (!this.ctx || !this.musicBus) return;
    const oscSub = this.ctx.createOscillator();
    oscSub.type = style === 'synth_saw' ? 'sawtooth' : 'sine';
    oscSub.frequency.value = freq;

    const oscWarm = this.ctx.createOscillator();
    oscWarm.type = style === 'synth_saw' ? 'sawtooth' : style === 'deep_sub' ? 'sine' : 'triangle';
    oscWarm.frequency.value = style === 'synth_saw' ? freq * 1.005 : freq * 2;

    const warmGain = this.ctx.createGain();
    warmGain.gain.value = style === 'synth_saw' ? 0.55 : style === 'deep_sub' ? 0.1 : 0.18;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = style === 'synth_saw' ? 3.2 : style === 'deep_sub' ? 1.2 : 0.8;
    filter.frequency.setValueAtTime(style === 'synth_saw' ? 980 : style === 'deep_sub' ? 290 : 420, startTime);
    filter.frequency.exponentialRampToValueAtTime(
      style === 'synth_saw' ? 210 : style === 'deep_sub' ? 120 : 170,
      startTime + duration,
    );

    const gain = this.ctx.createGain();
    const peak = velocity * (style === 'synth_saw' ? 0.3 : style === 'deep_sub' ? 0.42 : 0.36);
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(peak, startTime + (style === 'synth_saw' ? 0.008 : 0.018));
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
      this.djFilter = null;
      this.musicBus = null;
      this.trackBus = null;
      this.reverbSend = null;
      this.delaySend = null;
      this.delayNode = null;
      this.drumGain = null;
      this.drumEngine = null;
      this.swellBuffer = null;
    }
  }
}
