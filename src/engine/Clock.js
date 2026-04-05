// ============================================
// DASH — Clock
// Frame-rate independent timing
// ============================================

export class Clock {
  constructor() {
    this.startTime = performance.now();
    this.lastTime = this.startTime;
    this.deltaTime = 0;
    this.elapsedTime = 0;
    this.timeScale = 1.0;
    this.frameCount = 0;
    this.fps = 60;
    this._fpsAccumulator = 0;
    this._fpsFrames = 0;
    this._fpsUpdateInterval = 0.5; // Update FPS every 0.5s
    this._fpsTimer = 0;
  }

  update() {
    const now = performance.now();
    const rawDelta = (now - this.lastTime) / 1000; // ms → seconds
    this.lastTime = now;

    // Clamp delta to prevent spiral of death (e.g. tab unfocus)
    this.deltaTime = Math.min(rawDelta, 0.1) * this.timeScale;
    this.elapsedTime += this.deltaTime;
    this.frameCount++;

    // FPS calculation
    this._fpsTimer += rawDelta;
    this._fpsFrames++;
    if (this._fpsTimer >= this._fpsUpdateInterval) {
      this.fps = Math.round(this._fpsFrames / this._fpsTimer);
      this._fpsTimer = 0;
      this._fpsFrames = 0;
    }

    return this.deltaTime;
  }

  setTimeScale(scale) {
    this.timeScale = Math.max(0, scale);
  }

  reset() {
    this.startTime = performance.now();
    this.lastTime = this.startTime;
    this.deltaTime = 0;
    this.elapsedTime = 0;
    this.frameCount = 0;
  }
}
