import * as THREE from 'three';

// Chunk-streamed low-poly city. The map is an infinite grid of CHUNK_SIZE
// sectors; each chunk deterministically seeds its own buildings, props,
// pickups and collision AABBs from its grid coordinates, and is built or
// disposed based on the player's coordinate distance (array-based ring scan,
// no allocations in the hot path).
export const CHUNK_SIZE = 48;
const LOAD_RADIUS = 2; // chunks
const UNLOAD_RADIUS = 3;
const ROAD_W = 8;

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function windowTexture() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#2c3440';
  ctx.fillRect(0, 0, 64, 128);
  for (let y = 4; y < 124; y += 12) {
    for (let x = 4; x < 60; x += 12) {
      ctx.fillStyle = Math.random() < 0.35 ? '#ffd97a' : '#141a22';
      ctx.fillRect(x, y, 8, 8);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.NearestFilter;
  return tex;
}

const PALETTE = [0x8f9aa8, 0xb0a493, 0x7f8c9b, 0xa39191, 0x91a394, 0x9898b0];

export class City {
  constructor(scene) {
    this.scene = scene;
    this.chunks = new Map(); // "cx,cz" -> chunk record
    this.colliders = []; // flat AABB array refreshed on chunk changes
    this.pickups = []; // upgrade orbs
    this.windowTex = windowTexture();
    this.buildingGeo = new THREE.BoxGeometry(1, 1, 1);
    this.buildingMats = PALETTE.map(
      (color) => new THREE.MeshLambertMaterial({ color, map: this.windowTex })
    );
    this.groundMat = new THREE.MeshLambertMaterial({ color: 0x3f4a54 });
    this.parkMat = new THREE.MeshLambertMaterial({ color: 0x4d7a45 });
    this.orbGeo = new THREE.IcosahedronGeometry(0.5, 0);
    this.orbMat = new THREE.MeshBasicMaterial({ color: 0x6ff0c0 });
    this._lastCx = Infinity;
    this._lastCz = Infinity;
  }

  key(cx, cz) {
    return cx + ',' + cz;
  }

  update(playerPos, dt) {
    const cx = Math.floor(playerPos.x / CHUNK_SIZE);
    const cz = Math.floor(playerPos.z / CHUNK_SIZE);
    if (cx !== this._lastCx || cz !== this._lastCz) {
      this._lastCx = cx;
      this._lastCz = cz;
      this.stream(cx, cz);
    }
    // animate pickups
    const t = performance.now() / 1000;
    for (const orb of this.pickups) {
      if (!orb.taken) {
        orb.mesh.position.y = orb.baseY + Math.sin(t * 2 + orb.phase) * 0.3;
        orb.mesh.rotation.y += dt * 1.5;
      }
    }
  }

  stream(cx, cz) {
    let dirty = false;
    for (let dz = -LOAD_RADIUS; dz <= LOAD_RADIUS; dz++) {
      for (let dx = -LOAD_RADIUS; dx <= LOAD_RADIUS; dx++) {
        const k = this.key(cx + dx, cz + dz);
        if (!this.chunks.has(k)) {
          this.buildChunk(cx + dx, cz + dz);
          dirty = true;
        }
      }
    }
    for (const [k, chunk] of this.chunks) {
      if (
        Math.abs(chunk.cx - cx) > UNLOAD_RADIUS ||
        Math.abs(chunk.cz - cz) > UNLOAD_RADIUS
      ) {
        this.disposeChunk(k);
        dirty = true;
      }
    }
    if (dirty) this.rebuildColliders();
  }

  buildChunk(cx, cz) {
    const rng = mulberry32(cx * 73856093 ^ cz * 19349663 ^ 0x5bd1e995);
    const group = new THREE.Group();
    const ox = cx * CHUNK_SIZE;
    const oz = cz * CHUNK_SIZE;
    const aabbs = [];
    const chunkPickups = [];

    const isPark = rng() < 0.12;
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(CHUNK_SIZE, CHUNK_SIZE),
      isPark ? this.parkMat : this.groundMat
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(ox + CHUNK_SIZE / 2, 0, oz + CHUNK_SIZE / 2);
    group.add(ground);

    if (!isPark) {
      // 2x2 building lots inside the road margins
      const lot = (CHUNK_SIZE - ROAD_W * 2) / 2;
      for (let lz = 0; lz < 2; lz++) {
        for (let lx = 0; lx < 2; lx++) {
          if (rng() < 0.15) continue; // empty plaza lot
          const bw = lot * (0.45 + rng() * 0.4);
          const bd = lot * (0.45 + rng() * 0.4);
          const bh = 6 + Math.floor(rng() * rng() * 34);
          const bx = ox + ROAD_W + lx * lot + lot / 2 + (rng() - 0.5) * 3;
          const bz = oz + ROAD_W + lz * lot + lot / 2 + (rng() - 0.5) * 3;
          const mesh = new THREE.Mesh(
            this.buildingGeo,
            this.buildingMats[(rng() * this.buildingMats.length) | 0]
          );
          mesh.scale.set(bw, bh, bd);
          mesh.position.set(bx, bh / 2, bz);
          group.add(mesh);
          aabbs.push({
            minX: bx - bw / 2, maxX: bx + bw / 2,
            minY: 0, maxY: bh,
            minZ: bz - bd / 2, maxZ: bz + bd / 2,
          });
        }
      }
    }

    // upgrade orbs
    const orbCount = isPark ? 4 : 2;
    for (let i = 0; i < orbCount; i++) {
      const mesh = new THREE.Mesh(this.orbGeo, this.orbMat);
      const px = ox + 4 + rng() * (CHUNK_SIZE - 8);
      const pz = oz + 4 + rng() * (CHUNK_SIZE - 8);
      const baseY = 1.2;
      mesh.position.set(px, baseY, pz);
      group.add(mesh);
      const orb = { mesh, baseY, phase: rng() * Math.PI * 2, taken: false };
      chunkPickups.push(orb);
      this.pickups.push(orb);
    }

    this.scene.add(group);
    this.chunks.set(this.key(cx, cz), { cx, cz, group, aabbs, pickups: chunkPickups });
  }

  disposeChunk(k) {
    const chunk = this.chunks.get(k);
    if (!chunk) return;
    this.scene.remove(chunk.group);
    chunk.group.traverse((o) => {
      if (o.isMesh && o.geometry !== this.buildingGeo && o.geometry !== this.orbGeo) {
        o.geometry.dispose();
      }
    });
    for (const orb of chunk.pickups) {
      const i = this.pickups.indexOf(orb);
      if (i >= 0) this.pickups.splice(i, 1);
    }
    this.chunks.delete(k);
  }

  rebuildColliders() {
    this.colliders.length = 0;
    for (const chunk of this.chunks.values()) {
      for (const box of chunk.aabbs) this.colliders.push(box);
    }
  }

  // Resolve a moving sphere (radius r at pos) against building AABBs.
  // Returns true if standing on top of a building.
  collide(pos, r) {
    let onRoof = false;
    for (const b of this.colliders) {
      if (
        pos.x + r < b.minX || pos.x - r > b.maxX ||
        pos.z + r < b.minZ || pos.z - r > b.maxZ ||
        pos.y - r > b.maxY || pos.y + r < b.minY
      ) continue;
      // smallest push-out axis
      const pushRight = b.maxX - (pos.x - r);
      const pushLeft = (pos.x + r) - b.minX;
      const pushUp = b.maxY - (pos.y - r);
      const pushBack = b.maxZ - (pos.z - r);
      const pushFront = (pos.z + r) - b.minZ;
      const minPush = Math.min(pushRight, pushLeft, pushUp, pushBack, pushFront);
      if (minPush === pushUp) {
        pos.y = b.maxY + r;
        onRoof = true;
      } else if (minPush === pushRight) pos.x = b.maxX + r;
      else if (minPush === pushLeft) pos.x = b.minX - r;
      else if (minPush === pushBack) pos.z = b.maxZ + r;
      else pos.z = b.minZ - r;
    }
    return onRoof;
  }

  collectPickups(pos, radius, onCollect) {
    for (const orb of this.pickups) {
      if (orb.taken) continue;
      const dx = orb.mesh.position.x - pos.x;
      const dy = orb.mesh.position.y - pos.y;
      const dz = orb.mesh.position.z - pos.z;
      if (dx * dx + dy * dy + dz * dz < radius * radius) {
        orb.taken = true;
        orb.mesh.visible = false;
        onCollect(orb);
      }
    }
  }
}
