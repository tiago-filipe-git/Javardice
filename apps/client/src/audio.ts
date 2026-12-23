// ============================================================
// JAVARDICE - Motor de Audio Procedural (Web Audio API)
// Zero ficheiros externos. Desbloqueia no primeiro clique/tecla.
// ============================================================

export class SoundEngine {
  private ctx: AudioContext | null = null;
  muted = localStorage.getItem('javardice_muted') === '1';

  unlock(): void {
    try {
      if (!this.ctx) {
        const AC = window.AudioContext || (window as any).webkitAudioContext;
        if (AC) this.ctx = new AC();
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
    } catch {
      // ignora em browsers restritivos
    }
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    localStorage.setItem('javardice_muted', this.muted ? '1' : '0');
    return this.muted;
  }

  private tone(
    freq: number,
    dur: number,
    type: OscillatorType = 'triangle',
    gain = 0.08,
    endFreq?: number,
    delay = 0
  ): void {
    if (this.muted) return;
    if (!this.ctx) this.unlock();
    if (!this.ctx || this.ctx.state !== 'running') return;

    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + dur);
    }
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(gain, now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(g).connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  private noise(dur: number, gain = 0.06, delay = 0): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const sampleCount = Math.floor(this.ctx.sampleRate * dur);
    const buffer = this.ctx.createBuffer(1, sampleCount, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / sampleCount);
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const g = this.ctx.createGain();
    g.gain.value = gain;
    src.connect(g).connect(this.ctx.destination);
    src.start(this.ctx.currentTime + delay);
  }

  play(name: string): void {
    switch (name) {
      case 'coin':
        this.tone(880, 0.07, 'sine', 0.07, 1320);
        this.tone(1320, 0.11, 'sine', 0.06, 1760, 0.05);
        break;
      case 'star':
        this.tone(523, 0.12, 'triangle', 0.09, 523, 0);
        this.tone(659, 0.12, 'triangle', 0.09, 659, 0.09);
        this.tone(784, 0.12, 'triangle', 0.09, 784, 0.18);
        this.tone(1046, 0.35, 'triangle', 0.11, 1046, 0.27);
        break;
      case 'shove_swing':
        this.noise(0.08, 0.04);
        this.tone(240, 0.09, 'sine', 0.05, 110);
        break;
      case 'shove':
        // Frigideira metalica!
        this.tone(420, 0.09, 'square', 0.08, 180);
        this.tone(940, 0.06, 'triangle', 0.06, 300);
        this.noise(0.07, 0.07);
        break;
      case 'dash':
        this.tone(280, 0.12, 'sawtooth', 0.045, 720);
        this.noise(0.09, 0.03);
        break;
      case 'jump':
        this.tone(220, 0.13, 'sine', 0.06, 520);
        break;
      case 'slip':
        this.tone(900, 0.09, 'sine', 0.06, 300);
        this.tone(300, 0.15, 'sine', 0.05, 650, 0.08);
        break;
      case 'bounce':
        this.tone(180, 0.12, 'sine', 0.08, 360);
        break;
      case 'ko':
        this.tone(360, 0.18, 'sawtooth', 0.08, 90);
        this.noise(0.18, 0.08);
        break;
      case 'explosion':
        this.tone(140, 0.35, 'sawtooth', 0.12, 32);
        this.noise(0.32, 0.14);
        break;
      case 'pickup':
        this.tone(520, 0.08, 'triangle', 0.07, 780);
        break;
      case 'steal':
        this.tone(600, 0.08, 'square', 0.05, 920);
        this.tone(920, 0.09, 'square', 0.05, 1180, 0.06);
        break;
      case 'sabotage':
        this.tone(300, 0.12, 'sawtooth', 0.07, 150);
        this.tone(480, 0.18, 'square', 0.06, 120, 0.08);
        break;
      case 'dice':
        this.tone(620 + Math.random() * 200, 0.04, 'triangle', 0.05);
        break;
      case 'dice_land':
        this.tone(380, 0.12, 'triangle', 0.09, 520);
        this.tone(760, 0.14, 'sine', 0.07, 760, 0.07);
        break;
      case 'countdown':
        this.tone(440, 0.14, 'triangle', 0.08);
        break;
      case 'go':
        this.tone(587, 0.12, 'square', 0.06);
        this.tone(880, 0.32, 'triangle', 0.1, 880, 0.08);
        break;
      case 'goal':
      case 'finish':
        this.tone(523, 0.1, 'triangle', 0.08, 523, 0);
        this.tone(659, 0.1, 'triangle', 0.08, 659, 0.08);
        this.tone(784, 0.25, 'triangle', 0.1, 784, 0.16);
        break;
      case 'victory':
        this.tone(523, 0.14, 'triangle', 0.09, 523, 0);
        this.tone(659, 0.14, 'triangle', 0.09, 659, 0.12);
        this.tone(784, 0.14, 'triangle', 0.09, 784, 0.24);
        this.tone(1046, 0.45, 'triangle', 0.11, 1046, 0.36);
        break;
      case 'click':
        this.tone(700, 0.04, 'sine', 0.04, 500);
        break;
    }
  }
}
