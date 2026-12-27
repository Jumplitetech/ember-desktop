export const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

// Loudness as people hear it: 0 for silence (-60 dB), 1 for a loud voice (-14 dB).
export const loudness = (rms: number) => clamp((20 * Math.log10(Math.max(rms, 1e-6)) + 60) / 46, 0, 1);

// A level that jumps up at once and falls slowly, so short sounds stay visible.
export class Level {
  private value = 0;
  private at = 0;
  private latest = { loud: 0, pitch: 0 };
  set(rms: number, pitch = 0) {
    this.latest = { loud: loudness(rms), pitch };
    this.value = Math.max(loudness(rms), this.get());
    this.at = performance.now();
  }
  // The last sound itself, without the slow fall. A mouth has to close between words.
  now() {
    return performance.now() - this.at < 130 ? this.latest : { loud: 0, pitch: 0 };
  }
  get() {
    return this.value * Math.exp(-(performance.now() - this.at) / 180);
  }
}
