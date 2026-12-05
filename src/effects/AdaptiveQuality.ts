export class AdaptiveQuality {
  private frames = 0;
  private total = 0;
  private windowStart = 0;
  private goodWindows = 0;
  private needGood = 6;
  private probeUntil = 0;
  private settle = 1;
  level = 0;
  fps = 60;
  frameMs = 16.7;

  constructor(
    private readonly maxLevel: number,
    private readonly apply: (level: number) => void,
    private readonly slowMs = 21,
    private readonly fastMs = 17.6,
    startLevel = 0,
  ) {
    this.level = Math.max(0, Math.min(maxLevel, startLevel));
  }

  sample(frameMs: number, now: number): void {
    if (frameMs > 2000) return;
    this.frames++;
    this.total += Math.min(frameMs, 500);
    if (this.windowStart === 0) this.windowStart = now;
    if (now - this.windowStart < 1000) return;
    const average = this.total / this.frames;
    this.frameMs = average;
    this.fps = 1000 / average;
    this.frames = 0;
    this.total = 0;
    this.windowStart = now;
    if (this.settle > 0) {
      this.settle--;
      return;
    }
    if (average > this.slowMs) {
      this.goodWindows = 0;
      if (now < this.probeUntil) this.needGood = Math.min(60, this.needGood * 2);
      this.change(this.level + (average > 90 ? 3 : average > 45 ? 2 : 1));
    } else if (average < this.fastMs) {
      if (++this.goodWindows >= this.needGood && this.level > 0) {
        this.goodWindows = 0;
        this.probeUntil = now + 4500;
        this.change(this.level - 1);
      }
    } else this.goodWindows = 0;
  }

  reset(): void {
    this.goodWindows = 0;
    this.settle = 1;
    this.windowStart = 0;
    this.frames = 0;
    this.total = 0;
  }

  private change(level: number): void {
    level = Math.max(0, Math.min(this.maxLevel, level));
    if (level === this.level) return;
    this.level = level;
    this.settle = 2;
    this.apply(level);
  }
}
