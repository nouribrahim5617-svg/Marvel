import * as THREE from 'three';

// Directional billboard avatar built from the AI-rendered character sheets:
// a yaw-only quad that swaps between Front / Side / Back cutouts based on
// where the camera is relative to the character's heading, so you always see
// the real rendered character rather than an abstract model.
const _toCam = new THREE.Vector3();

export class SpriteAvatar extends THREE.Group {
  constructor(textures, { height = 2.4 } = {}) {
    super();
    this.textures = textures; // { front, side, back } THREE.Texture
    this.charHeight = height;

    const mat = new THREE.MeshBasicMaterial({
      map: textures.front,
      transparent: true,
      alphaTest: 0.25, // real depth edges: sprites occlude and cast shadows
      side: THREE.DoubleSide,
    });
    // customDepthMaterial so shadow maps respect the cutout silhouette
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
    this.quad.customDepthMaterial = new THREE.MeshDepthMaterial({
      depthPacking: THREE.RGBADepthPacking,
      map: textures.front,
      alphaTest: 0.25,
    });
    this.quad.castShadow = true;
    this.add(this.quad);
    this._fitTo(textures.front);

    // soft blob shadow for non-RT mode
    const blobTex = SpriteAvatar.blobTexture();
    this.blob = new THREE.Mesh(
      new THREE.PlaneGeometry(1.6, 1.6),
      new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false })
    );
    this.blob.rotation.x = -Math.PI / 2;
    this.blob.position.y = 0.03;
    this.add(this.blob);

    this.userData.isSprite = true;
    this._view = 'front';
    this._runPhase = 0;
  }

  static _blobTex = null;
  static blobTexture() {
    if (SpriteAvatar._blobTex) return SpriteAvatar._blobTex;
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
    g.addColorStop(0, 'rgba(0,0,0,0.45)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    SpriteAvatar._blobTex = new THREE.CanvasTexture(c);
    return SpriteAvatar._blobTex;
  }

  _fitTo(tex) {
    const img = tex.image;
    const aspect = img && img.height ? img.width / img.height : 0.5;
    this.quad.scale.set(this.charHeight * aspect, this.charHeight, 1);
    this.quad.position.y = this.charHeight / 2;
  }

  setRT(on) {
    this.blob.visible = !on;
  }

  // heading: world yaw the character faces; camera: active camera
  faceCamera(camera, heading) {
    _toCam.copy(camera.position).sub(this.getWorldPosition(new THREE.Vector3()));
    const camYaw = Math.atan2(_toCam.x, _toCam.z);
    // billboard the quad toward the camera around Y only
    this.quad.rotation.y = camYaw;

    // pick view from the angle between facing dir and camera dir
    let rel = camYaw - heading;
    rel = Math.atan2(Math.sin(rel), Math.cos(rel));
    const a = Math.abs(rel);
    let view;
    let mirror = false;
    if (a < Math.PI * 0.3) view = 'front';        // camera in front of character
    else if (a > Math.PI * 0.7) view = 'back';    // camera behind
    else {
      view = 'side';
      mirror = rel > 0; // camera on character's left → mirror the side art
    }
    if (view !== this._view) {
      this._view = view;
      const tex = this.textures[view];
      this.quad.material.map = tex;
      if (this.quad.customDepthMaterial) this.quad.customDepthMaterial.map = tex;
      this.quad.material.needsUpdate = true;
      this._fitTo(tex);
    }
    const sx = Math.abs(this.quad.scale.x);
    this.quad.scale.x = mirror ? -sx : sx;
  }

  // speed-driven bob & lean, called from animateAvatar
  animate(speed, dt, time) {
    this._runPhase += dt * Math.min(speed, 12);
    const bob = Math.min(speed / 8, 1) * Math.abs(Math.sin(this._runPhase * 1.6)) * 0.12;
    this.quad.position.y = this.charHeight / 2 + bob;
    this.quad.rotation.z = Math.min(speed / 10, 1) * Math.sin(this._runPhase * 1.6) * 0.05;
    const blobScale = 1 - bob * 0.8;
    this.blob.scale.set(blobScale, blobScale, 1);
  }
}
