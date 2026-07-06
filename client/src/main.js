import * as THREE from 'three';
import { Engine, AssetLoader } from './engine/Engine.js';
import { City } from './world/City.js';
import { AbilitySystem } from './game/Abilities.js';
import { PlayerController, RemotePlayer } from './game/CharacterController.js';
import { DroneManager } from './game/Drones.js';
import { Upgrades } from './game/Upgrades.js';
import { byId } from './game/characters.js';
import { Controls } from './ui/TouchControls.js';
import { HUD } from './ui/HUD.js';
import { Screens } from './ui/Screens.js';
import { NetworkManager, LocalTransport, SocketTransport } from './net/NetworkManager.js';

const STATE_HZ = 10;

async function boot() {
  const canvas = document.getElementById('game');
  const uiRoot = document.getElementById('ui');
  const engine = new Engine(canvas);
  const assets = new AssetLoader();
  const upgrades = new Upgrades();
  const screens = new Screens(uiRoot, assets, upgrades);

  engine.start(); // render the sky even behind menus

  const session = await screens.mainMenu();
  const character = await screens.characterSelect();

  // ----- world -------------------------------------------------------------
  const city = new City(engine.scene);
  const abilities = new AbilitySystem(engine.scene, city);
  const drones = new DroneManager(engine.scene);
  const controls = new Controls(canvas, uiRoot);
  const player = new PlayerController(character, engine.scene, city, abilities, upgrades);
  const hud = new HUD(uiRoot, character, controls);

  let paused = false;
  hud.onUpgradesClick(() => {
    if (paused) return;
    paused = true;
    screens.upgradesPanel(character, () => (paused = false));
  });

  // ----- networking ----------------------------------------------------------
  const transport =
    session.mode === 'online'
      ? new SocketTransport(session.url, { onStatus: (s) => hud.setNetStatus(s === 'connected' ? `online` : s) })
      : new LocalTransport();
  const net = new NetworkManager(transport);
  const remotes = new Map(); // id -> RemotePlayer

  net.on('snapshot', (msg) => {
    const seen = new Set();
    for (const s of msg.players) {
      if (s.id === net.id) continue;
      seen.add(s.id);
      let rp = remotes.get(s.id);
      if (!rp || rp.character.id !== s.char) {
        rp?.dispose();
        rp = new RemotePlayer(byId[s.char] || character, engine.scene, s.name);
        remotes.set(s.id, rp);
      }
      rp.applySnapshot(s);
    }
    for (const [id, rp] of remotes) {
      if (!seen.has(id)) {
        rp.dispose();
        remotes.delete(id);
      }
    }
  });
  net.on('ability', (msg) => {
    const rp = remotes.get(msg.id);
    if (!rp) return;
    // replicated cosmetic effect at the remote player's position
    const spec = rp.character[msg.kind === 'ultimate' ? 'ultimate' : 'core'];
    const origin = rp.position.clone();
    origin.y += 1.4;
    if (msg.dir && (spec.type === 'projectile')) {
      abilities.fireProjectile(rp, spec, origin, new THREE.Vector3(...msg.dir), 0);
    } else {
      abilities.flash(origin, spec.color ?? 0xffffff, 0.5);
    }
  });
  net.on('leave', (msg) => {
    remotes.get(msg.id)?.dispose();
    remotes.delete(msg.id);
  });
  net.join(session.name || 'Hero', character.id);

  // ----- camera --------------------------------------------------------------
  const camTarget = new THREE.Vector3();
  function updateCamera(dt) {
    const dist = 9;
    const cx = player.position.x - Math.sin(controls.yaw) * Math.cos(controls.pitch) * dist;
    const cz = player.position.z - Math.cos(controls.yaw) * Math.cos(controls.pitch) * dist;
    const cy = player.position.y + 2 + Math.sin(controls.pitch) * dist;
    camTarget.set(cx, cy, cz);
    engine.camera.position.lerp(camTarget, Math.min(1, dt * 8));
    engine.camera.lookAt(player.position.x, player.position.y + 2, player.position.z);
  }

  // ----- main loop -----------------------------------------------------------
  let stateTimer = 0;
  engine.onUpdate((dt) => {
    if (paused) return;
    const input = controls.sample(engine.camera);
    const targets = [...drones.targets, ...remotes.values()];

    player.update(dt, input, targets);
    city.update(player.position, dt);
    drones.update(
      dt,
      player,
      (dmg) => player.applyDamage(dmg),
      () => upgrades.addPoints(character.id, 2)
    );
    abilities.update(dt, targets, (hit) => {
      hit.target.applyDamage(hit.damage);
      if (hit.stun) hit.target.stunned = Math.max(hit.target.stunned ?? 0, hit.stun);
      if (hit.knockback && hit.from && hit.target.velocity) {
        const push = hit.target.position.clone().sub(hit.from).setY(0).normalize();
        hit.target.velocity.addScaledVector(push, hit.knockback);
        hit.target.velocity.y += hit.knockback * 0.3;
      }
    });
    for (const rp of remotes.values()) rp.update(dt);
    updateCamera(dt);
    hud.update(player, upgrades.points(character.id));

    // state replication + ability event relay
    stateTimer -= dt;
    if (stateTimer <= 0) {
      stateTimer = 1 / STATE_HZ;
      net.sendState(player);
    }
    for (const ev of player.drainEvents()) net.sendAbility(ev);
  });
}

boot().catch((err) => {
  const el = document.createElement('pre');
  el.className = 'boot-error';
  el.textContent = 'Failed to start: ' + (err?.stack || err);
  document.body.appendChild(el);
});
