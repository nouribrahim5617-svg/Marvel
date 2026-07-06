import * as THREE from 'three';

// Training drones: simple hovering targets that chase the nearest player and
// zap on contact. Destroying one grants an upgrade point. Spawned around the
// player so every neighborhood has something to fight.
export class DroneManager {
  constructor(scene) {
    this.scene = scene;
    this.drones = [];
    this.geo = new THREE.OctahedronGeometry(0.7, 0);
    this.mat = new THREE.MeshLambertMaterial({ color: 0x84353a, emissive: 0x401015 });
    this.maxDrones = 8;
    this.spawnTimer = 0;
  }

  update(dt, player, onPlayerHit, onDroneKilled) {
    this.spawnTimer -= dt;
    if (this.drones.length < this.maxDrones && this.spawnTimer <= 0) {
      this.spawnTimer = 2.5;
      const a = Math.random() * Math.PI * 2;
      const r = 25 + Math.random() * 20;
      const mesh = new THREE.Mesh(this.geo, this.mat);
      mesh.position.set(
        player.position.x + Math.cos(a) * r,
        3 + Math.random() * 8,
        player.position.z + Math.sin(a) * r
      );
      this.scene.add(mesh);
      this.drones.push({
        mesh,
        position: mesh.position, // duck-types as an ability target
        health: 40,
        maxHealth: 40,
        stunned: 0,
        zapTimer: 0,
        applyDamage(d) { this.health -= d; },
      });
    }

    const t = performance.now() / 1000;
    for (let i = this.drones.length - 1; i >= 0; i--) {
      const d = this.drones[i];
      if (d.health <= 0) {
        this.scene.remove(d.mesh);
        this.drones.splice(i, 1);
        onDroneKilled(d);
        continue;
      }
      if (d.stunned > 0) {
        d.stunned -= dt;
        continue;
      }
      const to = player.position.clone();
      to.y += 1.5;
      to.sub(d.position);
      const dist = to.length();
      if (dist > 60) {
        // despawn far-away drones so they follow the player across the city
        this.scene.remove(d.mesh);
        this.drones.splice(i, 1);
        continue;
      }
      to.normalize();
      const speed = 5;
      d.position.addScaledVector(to, speed * dt);
      d.position.y += Math.sin(t * 3 + i) * 0.02;
      d.mesh.rotation.y += dt * 3;
      d.zapTimer -= dt;
      if (dist < 2.2 && d.zapTimer <= 0) {
        d.zapTimer = 1.2;
        onPlayerHit(6);
      }
    }
  }

  get targets() {
    return this.drones;
  }
}
