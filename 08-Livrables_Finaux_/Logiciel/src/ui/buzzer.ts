const BEEPS = 3;

/** Three short beeps at the end of cooking, in real time at any speed. */
export class Buzzer {
  private context: AudioContext | null = null;

  play(): void {
    this.context ??= new AudioContext();
    const { context } = this;
    void context.resume();
    for (let i = 0; i < BEEPS; i += 1) {
      const start = context.currentTime + 0.05 + i * 0.45;
      const tone = context.createOscillator();
      const gain = context.createGain();
      tone.type = 'square';
      tone.frequency.value = 2000;
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(0.06, start + 0.01);
      gain.gain.setValueAtTime(0.06, start + 0.24);
      gain.gain.linearRampToValueAtTime(0, start + 0.25);
      tone.connect(gain).connect(context.destination);
      tone.start(start);
      tone.stop(start + 0.3);
    }
  }
}
