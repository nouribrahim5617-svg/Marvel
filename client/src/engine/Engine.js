import * as THREE from 'three';
import { RTPipeline } from './RTPipeline.js';

// Core engine: renderer, scene, camera, fixed-step simulation loop with
// interpolated rendering, optional ray-traced graphics pipeline (screen-space
// reflections + bloom + dynamic shadows), and an async asset loader that
// resolves generated sprites/sheets with procedural fallbacks.
export class Engine {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x87b5e0);
    this.scene.fog = new THREE.Fog(0x87b5e0, 90, 220);

    this.camera = new THREE.PerspectiveCamera(60, 1, 0.1, 500);
    this.camera.position.set(0, 6, 12);

    const hemi = new THREE.HemisphereLight(0xdfefff, 0x506050, 1.0);
    this.scene.add(hemi);
    this.sun = new THREE.DirectionalLight(0xfff2d8, 1.6);
    this.sun.position.set(60, 100, 30);
    this.scene.add(this.sun);
    this.scene.add(this.sun.target);

    this.rt = new RTPipeline(this);
    this.rtEnabled = false;

    this.fixedStep = 1 / 60;
    this.maxSubSteps = 5;
    this._accum = 0;
    this._last = performance.now();
    this.updaters = [];
    this.running = false;

    window.addEventListener('resize', () => this.resize());
    this.resize();
  }

  setRT(on) {
    this.rtEnabled = on;
    this.rt.setEnabled(on);
    this.renderer.shadowMap.enabled = on;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = on ? THREE.ACESFilmicToneMapping : THREE.NoToneMapping;
    this.renderer.toneMappingExposure = on ? 1.35 : 1;
    if (on) {
      const s = this.sun;
      s.castShadow = true;
      s.shadow.mapSize.set(2048, 2048);
      s.shadow.camera.near = 10;
      s.shadow.camera.far = 300;
      const r = 70;
      s.shadow.camera.left = -r;
      s.shadow.camera.right = r;
      s.shadow.camera.top = r;
      s.shadow.camera.bottom = -r;
      s.shadow.bias = -0.0006;
    } else {
      this.sun.castShadow = false;
    }
    // material programs depend on shadow state
    this.scene.traverse((o) => {
      if (o.isMesh && o.material) o.material.needsUpdate = true;
    });
  }

  // keep the shadow camera + reflection plane centered on the player
  trackTarget(pos) {
    this.sun.position.set(pos.x + 60, 100, pos.z + 30);
    this.sun.target.position.set(pos.x, 0, pos.z);
    this.rt.track(pos);
  }

  resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.rt.resize(w, h);
  }

  onUpdate(fn) {
    this.updaters.push(fn);
    return () => {
      const i = this.updaters.indexOf(fn);
      if (i >= 0) this.updaters.splice(i, 1);
    };
  }

  start() {
    if (this.running) return;
    this.running = true;
    this._last = performance.now();
    const loop = () => {
      if (!this.running) return;
      requestAnimationFrame(loop);
      const now = performance.now();
      let dt = (now - this._last) / 1000;
      this._last = now;
      if (dt > 0.25) dt = 0.25; // tab was hidden; don't spiral
      this._accum += dt;
      let steps = 0;
      while (this._accum >= this.fixedStep && steps < this.maxSubSteps) {
        for (const fn of this.updaters) fn(this.fixedStep);
        this._accum -= this.fixedStep;
        steps++;
      }
      if (steps === this.maxSubSteps) this._accum = 0;
      if (this.rtEnabled && this.rt.ready) {
        this.rt.render();
      } else {
        this.renderer.render(this.scene, this.camera);
      }
    };
    requestAnimationFrame(loop);
  }

  stop() {
    this.running = false;
  }
}

// Async asset loading with graceful fallbacks. Paths resolve through
// window.__EMBEDDED_ASSETS__ (the single-file build inlines every sprite as a
// data URI) and otherwise fetch relative to the page. Missing art never
// breaks the game: sprites fall back to block avatars, portraits to a
// procedurally drawn card.
export class AssetLoader {
  constructor() {
    this.cache = new Map();
    this.texLoader = new THREE.TextureLoader();
  }

  resolve(path) {
    const embedded = typeof window !== 'undefined' && window.__EMBEDDED_ASSETS__;
    return (embedded && embedded[path]) || path;
  }

  _reachable(path) {
    // under file:// (single-file build) only embedded data URIs exist;
    // probing the filesystem just produces console noise
    if (typeof location !== 'undefined' && location.protocol === 'file:') {
      return this.resolve(path).startsWith('data:');
    }
    return true;
  }

  loadTexture(path) {
    const key = 'tex:' + path;
    if (this.cache.has(key)) return this.cache.get(key);
    if (!this._reachable(path)) {
      const p = Promise.resolve(null);
      this.cache.set(key, p);
      return p;
    }
    const p = new Promise((resolve) => {
      this.texLoader.load(
        this.resolve(path),
        (tex) => {
          tex.colorSpace = THREE.SRGBColorSpace;
          resolve(tex);
        },
        undefined,
        () => resolve(null)
      );
    });
    this.cache.set(key, p);
    return p;
  }

  // { front, side, back } textures, or null when the cutouts aren't in the
  // build (e.g. before the CI asset pipeline has run)
  async loadSpriteSet(id) {
    const key = 'set:' + id;
    if (this.cache.has(key)) return this.cache.get(key);
    const p = (async () => {
      const [front, side, back] = await Promise.all([
        this.loadTexture(`assets/sprites/${id}-front.png`),
        this.loadTexture(`assets/sprites/${id}-side.png`),
        this.loadTexture(`assets/sprites/${id}-back.png`),
      ]);
      if (!front) return null;
      return { front, side: side || front, back: back || front };
    })();
    this.cache.set(key, p);
    return p;
  }

  // select-screen portrait: front sprite if cut, else the full sheet, else a
  // procedural card
  async loadPortrait(character) {
    const key = 'portrait:' + character.id;
    if (this.cache.has(key)) return this.cache.get(key);
    const p = (async () => {
      const spritePath = `assets/sprites/${character.id}-front.png`;
      if (await this._exists(spritePath)) {
        return { url: this.resolve(spritePath), kind: 'sprite' };
      }
      if (character.sheet && (await this._exists(character.sheet))) {
        return { url: this.resolve(character.sheet), kind: 'sheet' };
      }
      return { url: this.fallbackPortrait(character), kind: 'fallback' };
    })();
    this.cache.set(key, p);
    return p;
  }

  async _exists(path) {
    const resolved = this.resolve(path);
    if (resolved.startsWith('data:')) return true;
    if (!this._reachable(path)) return false;
    try {
      const res = await fetch(resolved, { method: 'GET' });
      return res.ok;
    } catch {
      return false; // file:// or offline: only embedded assets exist
    }
  }

  fallbackPortrait(character) {
    const c = document.createElement('canvas');
    c.width = 320;
    c.height = 180;
    const ctx = c.getContext('2d');
    const hex = (n) => '#' + n.toString(16).padStart(6, '0');
    const g = ctx.createLinearGradient(0, 0, 320, 180);
    g.addColorStop(0, hex(character.colors.primary));
    g.addColorStop(1, hex(character.colors.secondary));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 320, 180);
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.arc(160, 62, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(132, 86, 56, 60);
    ctx.fillRect(112, 90, 18, 44);
    ctx.fillRect(190, 90, 18, 44);
    ctx.fillStyle = hex(character.colors.accent);
    ctx.font = 'bold 20px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(character.codename, 160, 168);
    return c.toDataURL('image/png');
  }
}
