// ============================================
// DASH — Input Manager
// Unified touch, keyboard & gamepad input
// ============================================

export class InputManager {
  constructor() {
    this.keys = {};
    this._actions = {
      left: false,
      right: false,
      jump: false,
      slide: false,
      pause: false,
    };
    this._actionQueue = [];
    this._touchStartX = 0;
    this._touchStartY = 0;
    this._touchStartTime = 0;
    this._swipeThreshold = 40;
    this._swipeTimeLimit = 300;
    this._enabled = false;

    this._onKeyDown = this._onKeyDown.bind(this);
    this._onKeyUp = this._onKeyUp.bind(this);
    this._onTouchStart = this._onTouchStart.bind(this);
    this._onTouchEnd = this._onTouchEnd.bind(this);
    this._onTouchMove = this._onTouchMove.bind(this);
  }

  enable() {
    if (this._enabled) return;
    this._enabled = true;

    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
    window.addEventListener('touchstart', this._onTouchStart, { passive: false });
    window.addEventListener('touchend', this._onTouchEnd, { passive: false });
    window.addEventListener('touchmove', this._onTouchMove, { passive: false });
  }

  disable() {
    this._enabled = false;
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('keyup', this._onKeyUp);
    window.removeEventListener('touchstart', this._onTouchStart);
    window.removeEventListener('touchend', this._onTouchEnd);
    window.removeEventListener('touchmove', this._onTouchMove);
    this.keys = {};
    this._actionQueue = [];
  }

  // Returns queued actions and clears the queue
  consumeActions() {
    const actions = [...this._actionQueue];
    this._actionQueue = [];
    return actions;
  }

  _queueAction(action) {
    this._actionQueue.push(action);
  }

  // --- Keyboard ---
  _onKeyDown(e) {
    if (this.keys[e.code]) return; // No repeat
    this.keys[e.code] = true;

    switch (e.code) {
      case 'ArrowLeft':
      case 'KeyA':
        this._queueAction('left');
        break;
      case 'ArrowRight':
      case 'KeyD':
        this._queueAction('right');
        break;
      case 'ArrowUp':
      case 'KeyW':
      case 'Space':
        e.preventDefault();
        this._queueAction('jump');
        break;
      case 'ArrowDown':
      case 'KeyS':
        this._queueAction('slide');
        break;
      case 'Escape':
      case 'KeyP':
        this._queueAction('pause');
        break;
    }
  }

  _onKeyUp(e) {
    this.keys[e.code] = false;
  }

  // --- Touch ---
  _onTouchStart(e) {
    e.preventDefault();
    const touch = e.touches[0];
    this._touchStartX = touch.clientX;
    this._touchStartY = touch.clientY;
    this._touchStartTime = performance.now();
    this._touchMoved = false;
  }

  _onTouchMove(e) {
    e.preventDefault();
    this._touchMoved = true;
  }

  _onTouchEnd(e) {
    e.preventDefault();
    if (e.changedTouches.length === 0) return;

    const touch = e.changedTouches[0];
    const dx = touch.clientX - this._touchStartX;
    const dy = touch.clientY - this._touchStartY;
    const dt = performance.now() - this._touchStartTime;

    if (dt > this._swipeTimeLimit) return;

    const absDx = Math.abs(dx);
    const absDy = Math.abs(dy);

    if (absDx > this._swipeThreshold || absDy > this._swipeThreshold) {
      if (absDx > absDy) {
        // Horizontal swipe
        this._queueAction(dx > 0 ? 'right' : 'left');
      } else {
        // Vertical swipe
        this._queueAction(dy > 0 ? 'slide' : 'jump');
      }
    } else if (!this._touchMoved) {
      // Tap — treat as jump
      this._queueAction('jump');
    }
  }

  isKeyDown(code) {
    return !!this.keys[code];
  }
}
