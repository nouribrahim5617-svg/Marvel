import * as THREE from 'three';
import { VILLAINS } from './villains.js';
import { buildAvatar, animateAvatar, faceAvatar } from './avatars.js';

// Street villains: roaming single spawns plus periodic crime-wave events.
// Villains duck-type the ability-target interface (position / applyDamage /
// stunned / velocity) so every hero ability already works against them.
const DETECT_RADIUS = 32;
const DESPAWN_RADIUS = 90;

class Villain {
  constructor(spec, scene, pos) {
    this.spec = spec;
    this.scene = scene;
    this.avatar = buildAvatar(spec);
    scene.add(this.avatar);
    this.position = this.avatar.position;
    this.position.copy(pos);
    this.velocity = new THREE.Vector3();
    this.heading = 0;
    this.maxHealth = spec.hp;
    this.health = spec.hp;
    this.stunned = 0;
    this.attackTimer = 1 + Math.random();
    this.state = 'patrol'; // patrol | engage | windup | special | recover
    this.stateTime = 0;
    this.patrolDir = Math.random() * Math.PI * 2;
    this.teleportCd = 0;
    this.isDecoy = false;
    this._time = Math.random() * 10;
    this._chargeDir = new THREE.Vector3();

    // floating health bar
    const c = document.createElement('canvas');
    c.width = 96;
    c.height = 12;
    this._barCanvas = c;
    this._barTex = new THREE.CanvasTexture(c);
    this.bar = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: this._barTex, depthTest: false })
    );
    this.bar.scale.set(2.2, 0.28, 1);
    this.bar.position.y = (spec.spriteHeight || 2.6) + 0.5;
    this.avatar.add(this.bar);
    this._drawBar();
  }

  _drawBar() {
    const ctx = this._barCanvas.getContext('2d');
    ctx.clearRect(0, 0, 96, 12);
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(0, 0, 96, 12);
    ctx.fillStyle = '#e23636';
    ctx.fillRect(2, 2, 92 * Math.max(0, this.health / this.maxHealth), 8);
    this._barTex.needsUpdate = true;
  }

  applyDamage(amount) {
    this.health -= amount;
    this._drawBar();
    // Loki blinks away when hurt
    const tp = this.spec.teleport;
    if (tp && this.health > 0 && this.health < this.maxHealth * 0.5 && this.teleportCd <= 0) {
      this.teleportCd = tp.cooldown;
      const a = Math.random() * Math.PI * 2;
      this.position.x += Math.cos(a) * tp.distance;
      this.position.z += Math.sin(a) * tp.distance;
    }
  }

  dispose() {
    this.scene.remove(this.avatar);
  }
}

export class VillainManager {
  constructor(scene, city, abilities) {
    this.scene = scene;
    this.city = city;
    this.abilities = abilities;
    this.villains = [];
    this.bombs = []; // goblin pumpkin bombs (arcing projectiles)
    this.roamTimer = 4;
    this.waveTimer = 35; // first crime wave arrives quickly
    this.wave = null; // { members:Set, banner shown }
    this.waveCount = 0;
    this.onWaveStart = () => {};
    this.onWaveCleared = () => {};
    this.maxRoaming = 2;
  }

  spawn(spec, playerPos, dist = 30) {
    const a = Math.random() * Math.PI * 2;
    const pos = new THREE.Vector3(
      playerPos.x + Math.cos(a) * dist,
      spec.behavior === 'glider' ? spec.flyHeight : 0,
      playerPos.z + Math.sin(a) * dist
    );
    const v = new Villain(spec, this.scene, pos);
    if (spec.behavior !== 'glider') {
      // keep ground villains out of buildings
      this.city.collide(v.position, 1);
      v.position.y = 0;
    }
    this.villains.push(v);
    return v;
  }

  spawnWave(playerPos) {
    this.waveCount++;
    const size = Math.min(2 + Math.floor(this.waveCount / 2), 4);
    const pool = [...VILLAINS].sort(() => Math.random() - 0.5).slice(0, size);
    const members = new Set();
    for (const spec of pool) members.add(this.spawn(spec, playerPos, 24 + Math.random() * 10));
    this.wave = { members };
    this.onWaveStart(this.waveCount, [...members].map((m) => m.spec.name));
  }

  update(dt, player, camera, onPlayerHit, onKilled) {
    // spawn cadence
    this.roamTimer -= dt;
    this.waveTimer -= dt;
    const roaming = this.villains.filter((v) => !this.wave?.members.has(v) && !v.isDecoy);
    if (this.roamTimer <= 0 && roaming.length < this.maxRoaming) {
      this.roamTimer = 12;
      this.spawn(VILLAINS[(Math.random() * VILLAINS.length) | 0], player.position, 45);
    }
    if (this.waveTimer <= 0 && !this.wave) {
      this.waveTimer = 75;
      this.spawnWave(player.position);
    }

    for (let i = this.villains.length - 1; i >= 0; i--) {
      const v = this.villains[i];
      v._time += dt;
      v.teleportCd -= dt;

      if (v.health <= 0) {
        this._kill(v, i, onKilled);
        continue;
      }
      const toPlayer = player.position.clone().sub(v.position);
      const dist = Math.hypot(toPlayer.x, toPlayer.z);
      if (dist > DESPAWN_RADIUS) {
        v.dispose();
        this.villains.splice(i, 1);
        this.wave?.members.delete(v);
        continue;
      }

      if (v.stunned > 0) {
        v.stunned -= dt;
      } else if (!v.isDecoy) {
        this._think(v, dt, player, dist, toPlayer, onPlayerHit);
      } else {
        v.stateTime -= dt;
        if (v.stateTime <= 0) v.health = 0; // decoys evaporate
      }

      // integrate simple ground physics (gliders manage their own height)
      if (v.spec.behavior !== 'glider') {
        v.position.addScaledVector(v.velocity, dt);
        v.velocity.multiplyScalar(Math.max(0, 1 - dt * 6));
        v.position.y = 0;
        this.city.collide(v.position, 1);
        v.position.y = 0;
      }

      const speed = Math.hypot(v.velocity.x, v.velocity.z);
      faceAvatar(v.avatar, camera, v.heading);
      if (!v.avatar.userData.isSprite) v.avatar.rotation.y = v.heading;
      animateAvatar(v.avatar, speed, dt, v._time);
    }

    // pumpkin bombs
    for (let i = this.bombs.length - 1; i >= 0; i--) {
      const b = this.bombs[i];
      b.vel.y -= 22 * dt;
      b.mesh.position.addScaledVector(b.vel, dt);
      if (b.mesh.position.y <= 0.3) {
        const spec = b.spec;
        this.abilities.shockRing(b.mesh.position.clone().setY(0.2), spec.radius, spec.color);
        if (b.mesh.position.distanceTo(player.position) < spec.radius) {
          onPlayerHit(b.damage);
        }
        this.scene.remove(b.mesh);
        this.bombs.splice(i, 1);
      }
    }

    // wave cleared?
    if (this.wave) {
      for (const m of [...this.wave.members]) {
        if (m.health <= 0 || !this.villains.includes(m)) this.wave.members.delete(m);
      }
      if (this.wave.members.size === 0) {
        this.wave = null;
        this.onWaveCleared(this.waveCount);
      }
    }
  }

  _kill(v, index, onKilled) {
    this.abilities.flash(v.position.clone().setY(1.5), 0xffd23c, 0.6);
    v.dispose();
    this.villains.splice(index, 1);
    if (!v.isDecoy) onKilled(v.spec);
  }

  _think(v, dt, player, dist, toPlayer, onPlayerHit) {
    const spec = v.spec;
    const dir = toPlayer.clone().setY(0).normalize();
    v.attackTimer -= dt;
    v.stateTime -= dt;

    const engage = dist < DETECT_RADIUS && !player.dead;
    if (!engage && v.state !== 'patrol') v.state = 'patrol';

    switch (v.state) {
      case 'patrol': {
        if (engage) {
          v.state = 'engage';
          break;
        }
        if (Math.random() < dt * 0.3) v.patrolDir += (Math.random() - 0.5) * 2;
        v.heading = v.patrolDir;
        if (spec.behavior === 'glider') {
          v.position.x += Math.sin(v.patrolDir) * spec.speed * 0.4 * dt;
          v.position.z += Math.cos(v.patrolDir) * spec.speed * 0.4 * dt;
          v.position.y = spec.flyHeight + Math.sin(v._time) * 1.2;
        } else {
          v.velocity.x = Math.sin(v.patrolDir) * spec.speed * 0.4;
          v.velocity.z = Math.cos(v.patrolDir) * spec.speed * 0.4;
        }
        break;
      }

      case 'engage': {
        v.heading = Math.atan2(dir.x, dir.z);
        if (spec.behavior === 'glider') {
          // figure-8 strafe around the player at fly height
          const orbit = v._time * 1.4;
          const tx = player.position.x + Math.sin(orbit) * 16;
          const tz = player.position.z + Math.sin(orbit * 2) * 10;
          v.position.x += (tx - v.position.x) * Math.min(1, dt * 1.5);
          v.position.z += (tz - v.position.z) * Math.min(1, dt * 1.5);
          v.position.y = spec.flyHeight + Math.sin(v._time * 2) * 1.5;
          if (v.attackTimer <= 0 && dist < spec.attackRange) {
            v.attackTimer = spec.attackCooldown;
            this._throwBomb(v, player);
          }
        } else if (spec.behavior === 'caster') {
          // keep midrange, fire bolts
          const want = dist < 14 ? -1 : dist > 22 ? 1 : 0;
          v.velocity.x = dir.x * spec.speed * want;
          v.velocity.z = dir.z * spec.speed * want;
          if (v.attackTimer <= 0 && dist < spec.attackRange) {
            v.attackTimer = spec.attackCooldown;
            const origin = v.position.clone();
            origin.y += 1.6;
            const aim = player.position.clone().setY(player.position.y + 1).sub(origin).normalize();
            this.abilities.fireProjectile(v, { ...spec.bolt, damage: spec.damage }, origin, aim);
          }
        } else if (spec.behavior === 'lunger' && dist < spec.lunge.range && v.attackTimer <= 0) {
          v.state = 'windup';
          v.stateTime = spec.lunge.windup;
          v.velocity.set(0, 0, 0);
        } else if (spec.behavior === 'charger' && dist < spec.charge.range && v.attackTimer <= 0) {
          v.state = 'windup';
          v.stateTime = spec.charge.windup;
          v._chargeDir.copy(dir);
          v.velocity.set(0, 0, 0);
        } else {
          // close distance; melee when in range
          v.velocity.x = dir.x * spec.speed;
          v.velocity.z = dir.z * spec.speed;
          if (dist < spec.attackRange && v.attackTimer <= 0) {
            v.attackTimer = spec.attackCooldown;
            this.abilities.flash(
              v.position.clone().add(dir.clone().multiplyScalar(1.8)).setY(1.4),
              0xff6a5a, 0.35
            );
            onPlayerHit(spec.damage);
          }
        }
        break;
      }

      case 'windup': {
        v.heading = Math.atan2(dir.x, dir.z);
        if (v.stateTime <= 0) {
          v.state = 'special';
          v.stateTime = 1.0;
          const burst = spec.lunge ? spec.lunge.speed : spec.charge.speed;
          const d = spec.lunge ? dir : v._chargeDir;
          v.velocity.set(d.x * burst, 0, d.z * burst);
          v.attackTimer = spec.attackCooldown + 1.5;
        }
        break;
      }

      case 'special': {
        // moving fast: check hit on player / walls
        if (dist < 2.6) {
          const s = spec.lunge || spec.charge;
          onPlayerHit(spec.damage, s.knockback ? v.velocity.clone().normalize().multiplyScalar(s.knockback) : null, s.stun || 0);
          v.velocity.multiplyScalar(0.2);
          v.state = 'recover';
          v.stateTime = 0.8;
        } else if (spec.charge) {
          // slammed into a building? collide() pushes him out → speed collapses
          const before = v.position.clone();
          this.city.collide(v.position, 1.2);
          if (before.distanceToSquared(v.position) > 0.01) {
            v.stunned = spec.charge.selfStun;
            v.velocity.set(0, 0, 0);
            v.state = 'engage';
            this.abilities.shockRing(v.position.clone().setY(0.2), 4, 0xaaaaaa);
          }
        }
        if (v.stateTime <= 0) v.state = 'recover';
        break;
      }

      case 'recover': {
        if (v.stateTime <= -0.6) v.state = 'engage';
        break;
      }
    }

    // Loki summons decoys once engaged and hurt
    if (spec.decoys && !v._decoyed && v.health < v.maxHealth * 0.7) {
      v._decoyed = true;
      for (let i = 0; i < spec.decoys; i++) {
        const d = this.spawn(spec, v.position, 4);
        d.isDecoy = true;
        d.health = d.maxHealth = 1;
        d.stateTime = 8;
        d._drawBar();
      }
    }
  }

  _throwBomb(v, player) {
    const spec = v.spec.bomb;
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.35, 8, 8),
      new THREE.MeshBasicMaterial({ color: spec.color })
    );
    mesh.position.copy(v.position);
    this.scene.add(mesh);
    // ballistic lead: aim at the player with an arc
    const to = player.position.clone().sub(v.position);
    const t = Math.max(0.6, to.length() / spec.speed);
    const vel = new THREE.Vector3(to.x / t, to.y / t + 11 * t, to.z / t);
    this.bombs.push({ mesh, vel, spec, damage: v.spec.damage });
  }

  get targets() {
    return this.villains;
  }
}
