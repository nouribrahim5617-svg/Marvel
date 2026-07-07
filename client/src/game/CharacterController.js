import * as THREE from 'three';
import { buildAvatar, animateAvatar } from './avatars.js';

const GRAVITY = -24;
const PLAYER_RADIUS = 0.8;

// Abstract base: health/energy/cooldown bookkeeping shared by the local
// player, remote replicas, and AI drones.
export class CharacterBase {
  constructor(character, scene) {
    this.character = character;
    this.scene = scene;
    this.avatar = buildAvatar(character);
    scene.add(this.avatar);
    this.position = this.avatar.position;
    this.velocity = new THREE.Vector3();
    this.heading = 0;
    this.maxHealth = character.stats.health;
    this.health = this.maxHealth;
    this.maxEnergy = character.stats.energy;
    this.energy = this.maxEnergy;
    this.cooldowns = { core: 0, mobility: 0, ultimate: 0 };
    this.stunned = 0;
    this.shield = 0;
    this.buff = null; // { mult, until }
    this.dead = false;
  }

  get damageMult() {
    return this.buff && performance.now() / 1000 < this.buff.until ? this.buff.mult : 1;
  }

  applyDamage(amount) {
    if (this.dead) return;
    if (this.shield > 0) {
      const absorbed = Math.min(this.shield, amount);
      this.shield -= absorbed;
      amount -= absorbed;
    }
    this.health -= amount;
    if (this.health <= 0) {
      this.health = 0;
      this.dead = true;
      this.respawnAt = performance.now() / 1000 + 4;
    }
  }

  tickCommon(dt) {
    for (const k of Object.keys(this.cooldowns)) {
      this.cooldowns[k] = Math.max(0, this.cooldowns[k] - dt);
    }
    if (this.stunned > 0) this.stunned -= dt;
    if (this.dead && performance.now() / 1000 > this.respawnAt) {
      this.dead = false;
      this.health = this.maxHealth;
      this.energy = this.maxEnergy;
      this.position.set(this.position.x, 30, this.position.z);
    }
    this.avatar.visible = !this.dead;
  }

  dispose() {
    this.scene.remove(this.avatar);
  }
}

// Local player: input-driven physics, mobility modes, ability activation,
// upgrade-modified stats. Server (or local loopback) remains authoritative
// over replication; the controller predicts locally.
export class PlayerController extends CharacterBase {
  constructor(character, scene, world, abilities, upgrades) {
    super(character, scene);
    this.world = world;
    this.abilities = abilities;
    this.upgrades = upgrades;
    this.onGround = false;
    this.flying = false;
    this.leapCharge = 0;
    this.swingUntil = 0;
    this.position.set(8, 2, 8);
    this.events = []; // ability events for network replication
  }

  rank(id) {
    return this.upgrades ? this.upgrades.rank(this.character.id, id) : 0;
  }

  upgradeValue(id) {
    const spec = this.character.upgrades.find((u) => u.id === id);
    return spec ? this.rank(id) * spec.per : 0;
  }

  // input: { move: Vector2 (already camera-relative), jump, mobility, core, ultimate, aimDir: Vector3 }
  update(dt, input, targets) {
    this.tickCommon(dt);
    if (this.dead) return;

    const stats = this.character.stats;
    const now = performance.now() / 1000;

    // regen (Hulk health regen / healing factor upgrades)
    const regen = this.upgradeValue('healthRegen') + this.upgradeValue('healingFactor');
    if (regen && this.health < this.maxHealth) {
      this.health = Math.min(this.maxHealth, this.health + regen * dt);
    }
    const energyRegen = 8 * (1 + this.upgradeValue('rageGen'));
    this.energy = Math.min(this.maxEnergy * (1 + this.upgradeValue('chaosShield')), this.energy + energyRegen * dt);

    if (this.stunned > 0) input = { move: { x: 0, y: 0 }, aimDir: input.aimDir };

    // ----- mobility ---------------------------------------------------------
    const mob = this.character.mobility;
    let speed = stats.speed * (1 + this.upgradeValue('thrusterSpeed'));

    if (mob.type === 'flight') {
      if (input.mobilityPressed && this.cooldowns.mobility === 0) {
        this.flying = !this.flying;
        this.cooldowns.mobility = 0.4;
      }
      if (this.flying) {
        if (this.energy < mob.cost * dt * 4) this.flying = false;
        else this.energy -= mob.cost * dt;
      }
    } else if (mob.type === 'swing' && input.mobilityPressed && this.cooldowns.mobility === 0 && this.energy >= mob.cost) {
      // stylized physics swing: strong forward+up arc in the aim direction
      const boost = 14 * (1 + this.upgradeValue('swingVel'));
      this.velocity.x += input.aimDir.x * boost;
      this.velocity.z += input.aimDir.z * boost;
      this.velocity.y = Math.max(this.velocity.y, 7.5);
      this.swingUntil = now + 0.9;
      this.energy -= mob.cost;
      this.cooldowns.mobility = mob.cooldown;
      this.events.push({ kind: 'mobility' });
    } else if (mob.type === 'dash' && input.mobilityPressed && this.cooldowns.mobility === 0 && this.energy >= mob.cost) {
      const d = 16;
      this.velocity.x += input.aimDir.x * d;
      this.velocity.z += input.aimDir.z * d;
      this.energy -= mob.cost;
      this.cooldowns.mobility = mob.cooldown;
      this.events.push({ kind: 'mobility' });
    } else if (mob.type === 'leap') {
      if (input.mobilityHeld && this.onGround) {
        this.leapCharge = Math.min(1, this.leapCharge + dt * 1.2);
      } else if (this.leapCharge > 0 && this.energy >= mob.cost) {
        this.velocity.y = 12 + this.leapCharge * 14;
        this.velocity.x += input.aimDir.x * this.leapCharge * 18;
        this.velocity.z += input.aimDir.z * this.leapCharge * 18;
        this.energy -= mob.cost;
        this.leapCharge = 0;
        this.events.push({ kind: 'mobility' });
      }
    } else if (mob.type === 'grapple' && input.mobilityPressed && this.cooldowns.mobility === 0 && this.energy >= mob.cost) {
      this.velocity.y = Math.max(this.velocity.y, 11);
      this.velocity.x += input.aimDir.x * 10;
      this.velocity.z += input.aimDir.z * 10;
      this.energy -= mob.cost;
      this.cooldowns.mobility = mob.cooldown;
      this.events.push({ kind: 'mobility' });
    } else if (mob.type === 'portal' && input.mobilityPressed && this.cooldowns.mobility === 0 && this.energy >= mob.cost) {
      const range = mob.range * (1 + this.upgradeValue('portalRange'));
      this.abilities.flash(this.position.clone(), 0xffb43c, 0.5);
      this.position.addScaledVector(input.aimDir, range);
      this.position.y = Math.max(this.position.y, 1.5);
      this.abilities.flash(this.position.clone(), 0xffb43c, 0.5);
      this.energy -= mob.cost;
      this.cooldowns.mobility = mob.cooldown;
      this.events.push({ kind: 'mobility' });
    }

    // ----- movement ---------------------------------------------------------
    const airborne = !this.onGround && !this.flying;
    const control = airborne ? 0.25 : 1;
    const accel = 40 * control;
    const targetVx = input.move.x * speed * (this.flying ? 2.2 : 1);
    const targetVz = input.move.y * speed * (this.flying ? 2.2 : 1);
    this.velocity.x += (targetVx - this.velocity.x) * Math.min(1, accel * dt / speed);
    this.velocity.z += (targetVz - this.velocity.z) * Math.min(1, accel * dt / speed);

    if (this.flying) {
      const targetVy = (input.jumpHeld ? 8 : 0) + (input.descendHeld ? -8 : 0);
      this.velocity.y += (targetVy - this.velocity.y) * Math.min(1, 6 * dt);
    } else {
      if (input.jumpPressed && this.onGround) {
        this.velocity.y = stats.jump;
      }
      const g = now < this.swingUntil ? GRAVITY * 0.45 : GRAVITY;
      this.velocity.y += g * dt;
    }

    this.position.addScaledVector(this.velocity, dt);

    // ground + building collision
    this.onGround = false;
    if (this.position.y <= PLAYER_RADIUS) {
      this.position.y = PLAYER_RADIUS;
      this.velocity.y = Math.max(0, this.velocity.y);
      this.onGround = true;
    }
    if (this.world.collide(this.position, PLAYER_RADIUS)) {
      this.velocity.y = Math.max(0, this.velocity.y);
      this.onGround = true;
    }

    // face movement/aim direction (sprites billboard themselves per-frame)
    const hSpeed = Math.hypot(this.velocity.x, this.velocity.z);
    if (hSpeed > 0.5) this.heading = Math.atan2(this.velocity.x, this.velocity.z);
    if (!this.avatar.userData.isSprite) this.avatar.rotation.y = this.heading;
    animateAvatar(this.avatar, this.flying ? 2 : hSpeed, dt, now);

    // ----- abilities ---------------------------------------------------------
    if (input.corePressed) this.useCore(input.aimDir, targets);
    if (input.ultimatePressed) this.useUltimate(input.aimDir, targets);

    // pickups
    this.world.collectPickups(this.position, 2, () => {
      this.upgrades.addPoints(this.character.id, 1);
    });
  }

  useCore(aimDir, targets) {
    const spec = this.character.core;
    const cdMult = 1 - Math.min(0.6, this.upgradeValue('heatDissipation'));
    if (this.cooldowns.core > 0 || this.energy < spec.cost || this.stunned > 0 || this.dead) return;
    this.energy -= spec.cost;
    this.cooldowns.core = spec.cooldown * cdMult;
    const origin = this.position.clone();
    origin.y += 1.4;
    const dmgMult = this.damageMult * (1 + this.upgradeValue('critMult') + this.upgradeValue('armorPierce'));
    const stunBonus = 1 + this.upgradeValue('webTensile');

    let hits = [];
    if (spec.type === 'projectile') {
      const s = { ...spec, stun: (spec.stun ?? 0) * stunBonus, homingStrength: 3 * (1 + this.upgradeValue('trackingSpeed')) };
      this.abilities.fireProjectile(this, s, origin, aimDir.clone());
    } else if (spec.type === 'melee') {
      hits = this.abilities.meleeSweep(this, spec, origin, aimDir, dmgMult, targets);
    } else if (spec.type === 'aoe') {
      hits = this.abilities.aoeSlam(this, spec, this.position, dmgMult, 1 + this.upgradeValue('strikeRadius'), targets);
    } else if (spec.type === 'shield') {
      this.shield = spec.absorb * (1 + this.upgradeValue('shieldAbsorb'));
      this.abilities.flash(origin, spec.color, 0.5);
    }
    this.resolveHits(hits);
    this.events.push({ kind: 'core', dir: [aimDir.x, aimDir.y, aimDir.z] });
  }

  useUltimate(aimDir, targets) {
    const spec = this.character.ultimate;
    if (this.cooldowns.ultimate > 0 || this.energy < spec.cost || this.stunned > 0 || this.dead) return;
    this.energy -= spec.cost;
    const cdMult = 1 - Math.min(0.6, this.upgradeValue('heatDissipation'));
    this.cooldowns.ultimate = spec.cooldown * cdMult;
    const origin = this.position.clone();
    origin.y += 1.4;
    const dmgMult = this.damageMult * (1 + this.upgradeValue('critMult') + this.upgradeValue('armorPierce'));
    const radiusMult = 1 + this.upgradeValue('strikeRadius') + this.upgradeValue('cycloneRadius');

    let hits = [];
    if (spec.type === 'aoe') {
      hits = this.abilities.aoeSlam(this, spec, this.position, dmgMult, radiusMult, targets);
    } else if (spec.type === 'beam') {
      hits = this.abilities.beam(this, spec, origin, aimDir.clone(), dmgMult, targets);
    } else if (spec.type === 'storm') {
      const s = { ...spec, knockback: (spec.knockback ?? 0) * (1 + this.upgradeValue('windKnockback')) };
      this.abilities.stormZone(this, s, this.position.clone(), dmgMult, radiusMult);
    } else if (spec.type === 'buff') {
      const dur = spec.duration + this.upgradeValue('stealthWindow');
      this.buff = { mult: spec.mult, until: performance.now() / 1000 + dur };
      if (spec.selfheal) this.health = Math.min(this.maxHealth, this.health + spec.selfheal * dur);
      this.abilities.flash(origin, spec.color, 0.8);
    } else if (spec.type === 'clone') {
      this.abilities.spawnClones(this, spec, () => buildAvatar(this.character));
    }
    this.resolveHits(hits);
    this.events.push({ kind: 'ultimate', dir: [aimDir.x, aimDir.y, aimDir.z] });
  }

  resolveHits(hits) {
    for (const h of hits) {
      h.target.applyDamage(h.damage);
      if (h.stun) h.target.stunned = Math.max(h.target.stunned ?? 0, h.stun);
    }
  }

  drainEvents() {
    const e = this.events;
    this.events = [];
    return e;
  }
}

// Remote player replica: interpolates toward snapshots from the server.
export class RemotePlayer extends CharacterBase {
  constructor(character, scene, name) {
    super(character, scene);
    this.name = name;
    this.target = { pos: new THREE.Vector3(), heading: 0 };
    this._time = 0;
  }

  applySnapshot(s) {
    this.target.pos.set(s.p[0], s.p[1], s.p[2]);
    this.target.heading = s.h;
    this.health = s.hp;
    this.dead = !!s.d;
  }

  update(dt) {
    this.tickCommon(dt);
    this._time += dt;
    const prev = this.position.clone();
    this.position.lerp(this.target.pos, Math.min(1, dt * 10));
    const speed = prev.distanceTo(this.position) / Math.max(dt, 1e-4);
    if (this.avatar.userData.isSprite) {
      let dh = this.target.heading - this.heading;
      dh = Math.atan2(Math.sin(dh), Math.cos(dh));
      this.heading += dh * Math.min(1, dt * 10);
    } else {
      let dh = this.target.heading - this.avatar.rotation.y;
      dh = Math.atan2(Math.sin(dh), Math.cos(dh));
      this.avatar.rotation.y += dh * Math.min(1, dt * 10);
      this.heading = this.avatar.rotation.y;
    }
    animateAvatar(this.avatar, speed, dt, this._time);
  }
}
