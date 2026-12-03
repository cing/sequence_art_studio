import type { DrumVoice } from './drumPatterns';

export class DrumEngine {
  private ctx: AudioContext;
  private output: GainNode;
  private noiseBuffer: AudioBuffer;

  constructor(ctx: AudioContext, output: GainNode) {
    this.ctx = ctx;
    this.output = output;

    const sampleRate = ctx.sampleRate;
    const length = sampleRate * 2;
    this.noiseBuffer = ctx.createBuffer(1, length, sampleRate);
    const data = this.noiseBuffer.getChannelData(0);
    // Deterministic PRNG noise for smooth, warm percussion texture
    let seed = 0x51a7b3c9;
    for (let i = 0; i < length; i += 1) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      data[i] = (seed / 0xffffffff) * 2 - 1;
    }
  }

  playVoice(voice: DrumVoice, velocity: number, startTime: number): void {
    switch (voice) {
      case 'kick':
        this.playKick(velocity, startTime);
        break;
      case 'snare':
        this.playRimSnare(velocity, startTime);
        break;
      case 'closedHH':
        this.playHiHat(velocity, startTime, 0.045, 7600);
        break;
      case 'openHH':
        this.playHiHat(velocity * 0.78, startTime, 0.19, 6400);
        break;
    }
  }

  private playKick(velocity: number, startTime: number): void {
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(132, startTime);
    osc.frequency.exponentialRampToValueAtTime(44, startTime + 0.11);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, startTime);
    gain.gain.linearRampToValueAtTime(velocity * 0.78, startTime + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.16);

    osc.connect(gain);
    gain.connect(this.output);
    osc.start(startTime);
    osc.stop(startTime + 0.18);
  }

  private playRimSnare(velocity: number, startTime: number): void {
    // Warm woody rim/body
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(240, startTime);
    osc.frequency.exponentialRampToValueAtTime(128, startTime + 0.055);

    const oscGain = this.ctx.createGain();
    oscGain.gain.setValueAtTime(velocity * 0.34, startTime);
    oscGain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.07);

    osc.connect(oscGain);
    oscGain.connect(this.output);
    osc.start(startTime);
    osc.stop(startTime + 0.08);

    // Filtered brush/snare air
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;

    const bandpass = this.ctx.createBiquadFilter();
    bandpass.type = 'bandpass';
    bandpass.frequency.value = 2600;
    bandpass.Q.value = 1.1;

    const noiseGain = this.ctx.createGain();
    noiseGain.gain.setValueAtTime(velocity * 0.28, startTime);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.13);

    noise.connect(bandpass);
    bandpass.connect(noiseGain);
    noiseGain.connect(this.output);
    noise.start(startTime);
    noise.stop(startTime + 0.14);
  }

  private playHiHat(velocity: number, startTime: number, decay: number, cutoff: number): void {
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;

    const highpass = this.ctx.createBiquadFilter();
    highpass.type = 'highpass';
    highpass.frequency.value = cutoff;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(velocity * 0.2, startTime);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + decay);

    noise.connect(highpass);
    highpass.connect(gain);
    gain.connect(this.output);
    noise.start(startTime);
    noise.stop(startTime + decay + 0.015);
  }
}
