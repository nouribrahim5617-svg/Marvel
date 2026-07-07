import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { SSRPass } from 'three/examples/jsm/postprocessing/SSRPass.js';
import { ReflectorForSSRPass } from 'three/examples/jsm/objects/ReflectorForSSRPass.js';

// "Ray tracing" graphics mode: screen-space ray-marched reflections on a
// wet-street ground plane (SSRPass marches eye rays through the depth
// buffer — genuine per-pixel ray casting), plus HDR bloom and ACES output.
// Built lazily on first enable so the plain mode pays zero cost.
const REFLECTOR_SIZE = 220;

export class RTPipeline {
  constructor(engine) {
    this.engine = engine;
    this.ready = false;
    this.composer = null;
    this.groundReflector = null;
    this._size = { w: 1, h: 1 };
  }

  _build() {
    const { renderer, scene, camera } = this.engine;
    const w = this._size.w;
    const h = this._size.h;

    this.groundReflector = new ReflectorForSSRPass(
      new THREE.PlaneGeometry(REFLECTOR_SIZE, REFLECTOR_SIZE),
      {
        clipBias: 0.0003,
        textureWidth: Math.floor(w / 2),
        textureHeight: Math.floor(h / 2),
        color: 0x888888,
        useDepthTexture: true,
      }
    );
    this.groundReflector.material.depthWrite = false;
    this.groundReflector.rotation.x = -Math.PI / 2;
    this.groundReflector.position.y = 0.02;
    this.groundReflector.visible = false; // SSRPass toggles it during render
    scene.add(this.groundReflector);

    this.ssrPass = new SSRPass({
      renderer, scene, camera,
      width: w, height: h,
      groundReflector: this.groundReflector,
      selects: null, // reflect the whole visible scene in the streets
    });
    this.ssrPass.maxDistance = 60;
    this.ssrPass.opacity = 0.45;

    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(w, h), 0.35, 0.6, 0.85);

    this.composer = new EffectComposer(renderer);
    this.composer.addPass(this.ssrPass);
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());
    this.composer.setSize(w, h);
    this.ready = true;
  }

  setEnabled(on) {
    if (on && !this.composer) {
      try {
        this._build();
      } catch (err) {
        // SSR unavailable (e.g. no depth texture support) — plain render path
        console.warn('RT pipeline unavailable:', err);
        this.ready = false;
        return;
      }
    }
    if (this.groundReflector) this.groundReflector.visible = false;
  }

  track(pos) {
    if (this.groundReflector) {
      this.groundReflector.position.x = pos.x;
      this.groundReflector.position.z = pos.z;
    }
  }

  resize(w, h) {
    this._size = { w, h };
    if (this.composer) {
      this.composer.setSize(w, h);
      this.ssrPass.setSize(w, h);
      this.groundReflector.getRenderTarget().setSize(Math.floor(w / 2), Math.floor(h / 2));
    }
  }

  render() {
    this.composer.render();
  }
}
