import * as THREE from 'three';

// Unified input: floating left joystick (move) + right-half drag (camera
// orbit) + on-screen action buttons on touch devices; WASD/mouse/keys on
// desktop. Produces one normalized input object per frame.
export class Controls {
  constructor(canvas, hudRoot) {
    this.canvas = canvas;
    this.yaw = 0;
    this.pitch = 0.35;
    this.zoom = 9;
    this.move = { x: 0, y: 0 };
    this.buttons = { jump: false, mobility: false, core: false, ultimate: false, descend: false };
    this.mouse = { fire: false };
    this._pressedEdge = {};
    this._prev = {};
    this.isTouch = 'ontouchstart' in window;

    this.keys = {};
    window.addEventListener('keydown', (e) => {
      this.keys[e.code] = true;
    });
    window.addEventListener('keyup', (e) => {
      this.keys[e.code] = false;
    });

    if (this.isTouch) {
      this._setupTouch(hudRoot);
    } else {
      this._setupMouse();
    }
  }

  _setupMouse() {
    let dragging = false;
    this.canvas.addEventListener('mousedown', (e) => {
      if (document.pointerLockElement === this.canvas) {
        // in pointer lock the left button fires the core ability
        if (e.button === 0) this.mouse.fire = true;
      } else {
        dragging = true;
      }
    });
    window.addEventListener('mouseup', (e) => {
      dragging = false;
      if (e.button === 0) this.mouse.fire = false;
    });
    window.addEventListener('mousemove', (e) => {
      if (!dragging && document.pointerLockElement !== this.canvas) return;
      this.yaw -= e.movementX * 0.004;
      this.pitch = Math.max(-0.4, Math.min(1.2, this.pitch + e.movementY * 0.004));
    });
    window.addEventListener('wheel', (e) => {
      this.zoom = Math.max(5, Math.min(18, this.zoom + Math.sign(e.deltaY) * 0.8));
    }, { passive: true });
    this.canvas.addEventListener('click', () => {
      if (!this.isTouch) this.canvas.requestPointerLock?.();
    });
  }

  _setupTouch(hudRoot) {
    // left floating joystick
    const stickZone = document.createElement('div');
    stickZone.className = 'stick-zone';
    const stickBase = document.createElement('div');
    stickBase.className = 'stick-base hidden';
    const stickKnob = document.createElement('div');
    stickKnob.className = 'stick-knob';
    stickBase.appendChild(stickKnob);
    stickZone.appendChild(stickBase);
    hudRoot.appendChild(stickZone);

    let stickTouchId = null;
    let origin = { x: 0, y: 0 };
    const R = 55;

    stickZone.addEventListener('touchstart', (e) => {
      const t = e.changedTouches[0];
      stickTouchId = t.identifier;
      origin = { x: t.clientX, y: t.clientY };
      stickBase.classList.remove('hidden');
      stickBase.style.left = origin.x - 60 + 'px';
      stickBase.style.top = origin.y - 60 + 'px';
      e.preventDefault();
    }, { passive: false });

    stickZone.addEventListener('touchmove', (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier !== stickTouchId) continue;
        let dx = t.clientX - origin.x;
        let dy = t.clientY - origin.y;
        const len = Math.hypot(dx, dy);
        if (len > R) {
          dx = (dx / len) * R;
          dy = (dy / len) * R;
        }
        stickKnob.style.transform = `translate(${dx}px, ${dy}px)`;
        this.move.x = dx / R;
        this.move.y = -dy / R;
      }
      e.preventDefault();
    }, { passive: false });

    const endStick = (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier !== stickTouchId) continue;
        stickTouchId = null;
        this.move.x = 0;
        this.move.y = 0;
        stickKnob.style.transform = '';
        stickBase.classList.add('hidden');
      }
    };
    stickZone.addEventListener('touchend', endStick);
    stickZone.addEventListener('touchcancel', endStick);

    // right-half camera drag
    const camZone = document.createElement('div');
    camZone.className = 'cam-zone';
    hudRoot.appendChild(camZone);
    let camTouchId = null;
    let camLast = { x: 0, y: 0 };
    camZone.addEventListener('touchstart', (e) => {
      const t = e.changedTouches[0];
      camTouchId = t.identifier;
      camLast = { x: t.clientX, y: t.clientY };
      e.preventDefault();
    }, { passive: false });
    camZone.addEventListener('touchmove', (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier !== camTouchId) continue;
        this.yaw -= (t.clientX - camLast.x) * 0.006;
        this.pitch = Math.max(-0.4, Math.min(1.2, this.pitch + (t.clientY - camLast.y) * 0.006));
        camLast = { x: t.clientX, y: t.clientY };
      }
      e.preventDefault();
    }, { passive: false });
    const endCam = (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === camTouchId) camTouchId = null;
      }
    };
    camZone.addEventListener('touchend', endCam);
    camZone.addEventListener('touchcancel', endCam);
  }

  bindButton(el, name) {
    const on = (e) => {
      this.buttons[name] = true;
      e.preventDefault();
    };
    const off = (e) => {
      this.buttons[name] = false;
      e.preventDefault();
    };
    el.addEventListener('touchstart', on, { passive: false });
    el.addEventListener('touchend', off, { passive: false });
    el.addEventListener('touchcancel', off, { passive: false });
    el.addEventListener('mousedown', on);
    el.addEventListener('mouseup', off);
    el.addEventListener('mouseleave', off);
  }

  // camera-relative input snapshot; edge-detects presses
  sample(camera) {
    const k = this.keys;
    let mx = this.move.x;
    let my = this.move.y;
    if (!this.isTouch) {
      mx = (k.KeyD ? 1 : 0) - (k.KeyA ? 1 : 0);
      my = (k.KeyW ? 1 : 0) - (k.KeyS ? 1 : 0);
    }

    // rotate joystick vector into world space around camera yaw
    const sin = Math.sin(this.yaw);
    const cos = Math.cos(this.yaw);
    const worldX = mx * cos - my * sin;
    const worldZ = -mx * sin - my * cos;

    const aimDir = new THREE.Vector3();
    camera.getWorldDirection(aimDir);
    aimDir.y *= 0.3; // mostly horizontal aim
    aimDir.normalize();

    const held = {
      jump: this.buttons.jump || !!k.Space,
      mobility: this.buttons.mobility || !!k.ShiftLeft || !!k.KeyE,
      core: this.buttons.core || !!k.KeyF || this.mouse.fire,
      ultimate: this.buttons.ultimate || !!k.KeyQ,
      descend: this.buttons.descend || !!k.ControlLeft || !!k.KeyC,
    };
    const pressed = {};
    for (const name of Object.keys(held)) {
      pressed[name] = held[name] && !this._prev[name];
      this._prev[name] = held[name];
    }

    return {
      move: { x: worldX, y: worldZ },
      aimDir,
      jumpPressed: pressed.jump,
      jumpHeld: held.jump,
      mobilityPressed: pressed.mobility,
      mobilityHeld: held.mobility,
      corePressed: held.core, // hold-to-fire for core ability
      ultimatePressed: pressed.ultimate,
      descendHeld: held.descend,
    };
  }
}
