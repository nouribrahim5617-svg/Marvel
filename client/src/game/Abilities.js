import * as THREE from 'three';

// Generic ability effect engine. Every character ability in the data matrix
// maps onto one of these effect archetypes: projectile, melee, aoe, beam,
// storm, shield, buff, clone. Visuals are deliberately cheap (unlit meshes,
// additive sprites) so ten players' worth of effects stays smooth on mobile.
export class AbilitySystem {
  constructor(scene, world) {
    this.scene = scene;
    this.world = world;
    this.projectiles = [];
    this.zones = [];
    this.transient = []; // fading one-shot meshes
    this._sphere = new THREE.SphereGeometry(0.25, 6, 6);
    this._ring = new THREE.RingGeometry(0.8, 1, 24);
  }

  // ---- spawning -----------------------------------------------------------

  fireProjectile(owner, spec, origin, dir, damageMult = 1) {
    const mesh = new THREE.Mesh(
      this._sphere,
      new THREE.MeshBasicMaterial({ color: spec.color ?? 0xffffff })
    );
    mesh.position.copy(origin);
    this.scene.add(mesh);
    this.projectiles.push({
      owner, spec, mesh,
      vel: dir.clone().multiplyScalar(spec.speed ?? 40),
      life: 2.5,
      damage: (spec.damage ?? 10) * damageMult,
      homing: !!spec.homing,
    });
  }

  meleeSweep(owner, spec, origin, dir, damageMult = 1, targets = []) {
    const hits = [];
    for (const t of targets) {
      if (t === owner) continue;
      const to = t.position.clone().sub(origin);
      if (to.length() < (spec.range ?? 3) && to.normalize().dot(dir) > 0.3) {
        hits.push({ target: t, damage: (spec.damage ?? 15) * damageMult });
      }
    }
    this.flash(origin.clone().add(dir.clone().multiplyScalar(1.5)), spec.color ?? 0xffffff, 0.5);
    return hits;
  }

  aoeSlam(owner, spec, origin, damageMult = 1, radiusMult = 1, targets = []) {
    const radius = (spec.radius ?? 6) * radiusMult;
    const hits = [];
    for (const t of targets) {
      if (t === owner) continue;
      if (t.position.distanceTo(origin) < radius) {
        hits.push({ target: t, damage: (spec.damage ?? 20) * damageMult, stun: spec.stun ?? 0 });
      }
    }
    this.shockRing(origin, radius, spec.color ?? 0xffffff);
    return hits;
  }

  beam(owner, spec, origin, dir, damageMult = 1, targets = []) {
    const range = spec.range ?? 40;
    const geo = new THREE.CylinderGeometry(0.35, 0.35, range, 8, 1, true);
    const mat = new THREE.MeshBasicMaterial({
      color: spec.color ?? 0xffffff, transparent: true, opacity: 0.85,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(origin).add(dir.clone().multiplyScalar(range / 2));
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    this.scene.add(mesh);
    this.transient.push({ mesh, life: 0.45, fade: true });
    const hits = [];
    for (const t of targets) {
      if (t === owner) continue;
      const to = t.position.clone().sub(origin);
      const along = to.dot(dir);
      if (along > 0 && along < range && to.sub(dir.clone().multiplyScalar(along)).length() < 2.2) {
        hits.push({ target: t, damage: (spec.damage ?? 50) * damageMult });
      }
    }
    return hits;
  }

  stormZone(owner, spec, origin, damageMult = 1, radiusMult = 1) {
    const radius = (spec.radius ?? 14) * radiusMult;
    const mat = new THREE.MeshBasicMaterial({
      color: spec.color ?? 0x9fd0ff, transparent: true, opacity: 0.25, side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, 22, 20, 1, true), mat);
    mesh.position.copy(origin);
    mesh.position.y = 11;
    this.scene.add(mesh);
    this.zones.push({
      owner, spec, mesh, radius,
      center: origin.clone(),
      life: spec.duration ?? 6,
      dps: (spec.damage ?? 15) * damageMult,
      knockback: spec.knockback ?? 0,
      tick: 0,
    });
  }

  spawnClones(owner, spec, buildFn) {
    const clones = [];
    for (let i = 0; i < (spec.count ?? 3); i++) {
      const clone = buildFn();
      clone.traverse((o) => {
        if (o.isMesh) {
          o.material = o.material.clone();
          o.material.transparent = true;
          o.material.opacity = 0.55;
        }
      });
      const a = (i / (spec.count ?? 3)) * Math.PI * 2;
      clone.position.copy(owner.position).add(new THREE.Vector3(Math.cos(a) * 2.5, 0, Math.sin(a) * 2.5));
      this.scene.add(clone);
      clones.push(clone);
      this.transient.push({ mesh: clone, life: spec.duration ?? 8, fade: true });
    }
    return clones;
  }

  // ---- helpers ------------------------------------------------------------

  flash(pos, color, life = 0.4) {
    const mesh = new THREE.Mesh(
      this._sphere,
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9 })
    );
    mesh.scale.setScalar(3);
    mesh.position.copy(pos);
    this.scene.add(mesh);
    this.transient.push({ mesh, life, fade: true });
  }

  shockRing(pos, radius, color) {
    const mesh = new THREE.Mesh(
      this._ring,
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.8, side: THREE.DoubleSide })
    );
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.copy(pos).setY(pos.y + 0.1);
    mesh.scale.setScalar(1);
    this.scene.add(mesh);
    this.transient.push({ mesh, life: 0.6, fade: true, grow: radius });
  }

  // ---- per-frame update ----------------------------------------------------

  update(dt, targets, onHit) {
    // projectiles
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= dt;
      if (p.homing && targets.length) {
        let best = null;
        let bestD = Infinity;
        for (const t of targets) {
          if (t === p.owner) continue;
          const d = t.position.distanceToSquared(p.mesh.position);
          if (d < bestD) { bestD = d; best = t; }
        }
        if (best) {
          const want = best.position.clone().setY(best.position.y + 1).sub(p.mesh.position).normalize();
          p.vel.lerp(want.multiplyScalar(p.vel.length()), Math.min(1, dt * (p.spec.homingStrength ?? 3)));
        }
      }
      p.mesh.position.addScaledVector(p.vel, dt);
      let dead = p.life <= 0 || p.mesh.position.y < 0;
      if (!dead && this.world) {
        for (const b of this.world.colliders) {
          const m = p.mesh.position;
          if (m.x > b.minX && m.x < b.maxX && m.y > b.minY && m.y < b.maxY && m.z > b.minZ && m.z < b.maxZ) {
            dead = true;
            break;
          }
        }
      }
      if (!dead) {
        for (const t of targets) {
          if (t === p.owner) continue;
          const c = t.position.clone();
          c.y += 1;
          if (c.distanceTo(p.mesh.position) < 1.3) {
            onHit({ target: t, damage: p.damage, stun: p.spec.stun ?? 0, owner: p.owner });
            this.flash(p.mesh.position, p.spec.color ?? 0xffffff, 0.3);
            dead = true;
            break;
          }
        }
      }
      if (dead) {
        this.scene.remove(p.mesh);
        this.projectiles.splice(i, 1);
      }
    }

    // persistent zones (storms / hurricanes)
    for (let i = this.zones.length - 1; i >= 0; i--) {
      const z = this.zones[i];
      z.life -= dt;
      z.tick -= dt;
      z.mesh.rotation.y += dt * 2;
      if (z.tick <= 0) {
        z.tick = 0.5;
        for (const t of targets) {
          if (t === z.owner) continue;
          const flat = t.position.clone().setY(z.center.y);
          if (flat.distanceTo(z.center) < z.radius) {
            onHit({ target: t, damage: z.dps * 0.5, knockback: z.knockback, from: z.center, owner: z.owner });
          }
        }
      }
      if (z.life <= 0) {
        this.scene.remove(z.mesh);
        this.zones.splice(i, 1);
      }
    }

    // fading transients
    for (let i = this.transient.length - 1; i >= 0; i--) {
      const t = this.transient[i];
      t.life -= dt;
      if (t.grow) t.mesh.scale.addScalar(dt * t.grow * 2.5);
      if (t.fade && t.mesh.material && 'opacity' in t.mesh.material) {
        t.mesh.material.opacity = Math.max(0, t.mesh.material.opacity - dt * 1.5);
      }
      if (t.life <= 0) {
        this.scene.remove(t.mesh);
        this.transient.splice(i, 1);
      }
    }
  }
}
