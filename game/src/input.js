// Unified keyboard & mouse input controller for Copperwind Grand Prix.

export class InputController {
  constructor(canvas, callbacks = {}) {
    this.canvas = canvas;
    this.callbacks = callbacks;
    this.keys = new Set();
    this.mouseActive = false;
    this.mouseSteer = 0;
    this.mouseThrottle = false;
    this.itemQueued = false;
    this.driftHeldPrev = false;
    this.hopQueued = false;
    this._bind();
  }

  _bind() {
    this._onKeyDown = (e) => {
      const code = e.code;
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
        e.preventDefault();
      }
      const fresh = !this.keys.has(code);
      this.keys.add(code);
      if (!fresh) return;
      if (code === 'KeyE' || code === 'Enter') this.itemQueued = true;
      if (code === 'Space' || code === 'ShiftLeft' || code === 'ShiftRight') this.hopQueued = true;
      if (code === 'KeyP' && this.callbacks.onPause) this.callbacks.onPause();
      if (code === 'KeyR' && this.callbacks.onRestart) this.callbacks.onRestart();
      if (code === 'KeyM' && this.callbacks.onMute) this.callbacks.onMute();
    };
    this._onKeyUp = (e) => {
      this.keys.delete(e.code);
    };
    this._onBlur = () => {
      this.keys.clear();
      this.mouseActive = false;
      this.mouseThrottle = false;
      this.mouseSteer = 0;
    };
    this._onMouseDown = (e) => {
      if (e.target !== this.canvas) return;
      if (e.button === 2) {
        this.itemQueued = true;
        return;
      }
      if (e.button === 0) {
        this.mouseActive = true;
        this.mouseThrottle = true;
        this._updateMouseSteer(e);
      }
    };
    this._onMouseMove = (e) => {
      if (!this.mouseActive) return;
      this._updateMouseSteer(e);
    };
    this._onMouseUp = () => {
      this.mouseActive = false;
      this.mouseThrottle = false;
      this.mouseSteer = 0;
    };
    this._onContext = (e) => {
      if (e.target === this.canvas) e.preventDefault();
    };

    window.addEventListener('keydown', this._onKeyDown, { passive: false });
    window.addEventListener('keyup', this._onKeyUp);
    window.addEventListener('blur', this._onBlur);
    window.addEventListener('mousedown', this._onMouseDown);
    window.addEventListener('mousemove', this._onMouseMove);
    window.addEventListener('mouseup', this._onMouseUp);
    window.addEventListener('contextmenu', this._onContext);
  }

  _updateMouseSteer(e) {
    const w = window.innerWidth || 1280;
    const norm = (e.clientX / w - 0.5) * 2.4;
    this.mouseSteer = Math.max(-1, Math.min(1, norm));
  }

  sample() {
    const k = this.keys;
    let throttle = (k.has('KeyW') || k.has('ArrowUp') || this.mouseThrottle) ? 1 : 0;
    const brake = (k.has('KeyS') || k.has('ArrowDown')) ? 1 : 0;
    let steer = 0;
    if (k.has('KeyA') || k.has('ArrowLeft')) steer -= 1;
    if (k.has('KeyD') || k.has('ArrowRight')) steer += 1;
    if (steer === 0 && this.mouseActive) steer = this.mouseSteer;

    const drift = k.has('Space') || k.has('ShiftLeft') || k.has('ShiftRight');
    const hop = this.hopQueued || (drift && !this.driftHeldPrev);
    const useItem = this.itemQueued;

    this.driftHeldPrev = drift;
    this.hopQueued = false;
    this.itemQueued = false;

    return { throttle, brake, steer, drift, hop, useItem };
  }

  dispose() {
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('keyup', this._onKeyUp);
    window.removeEventListener('blur', this._onBlur);
    window.removeEventListener('mousedown', this._onMouseDown);
    window.removeEventListener('mousemove', this._onMouseMove);
    window.removeEventListener('mouseup', this._onMouseUp);
    window.removeEventListener('contextmenu', this._onContext);
  }
}
