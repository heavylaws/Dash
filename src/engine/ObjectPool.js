// ============================================
// DASH — Object Pool
// Zero-allocation recycling system
// ============================================

export class ObjectPool {
  constructor(factory, reset, initialSize = 20) {
    this._factory = factory;
    this._reset = reset;
    this._pool = [];
    this._active = new Set();

    // Pre-allocate
    for (let i = 0; i < initialSize; i++) {
      this._pool.push(this._factory());
    }
  }

  get() {
    let obj;
    if (this._pool.length > 0) {
      obj = this._pool.pop();
    } else {
      obj = this._factory();
    }
    this._reset(obj);
    this._active.add(obj);
    return obj;
  }

  release(obj) {
    if (this._active.has(obj)) {
      this._active.delete(obj);
      this._pool.push(obj);
    }
  }

  releaseAll() {
    this._active.forEach(obj => {
      this._pool.push(obj);
    });
    this._active.clear();
  }

  get activeCount() {
    return this._active.size;
  }

  get poolSize() {
    return this._pool.length;
  }

  getActiveObjects() {
    return this._active;
  }
}
