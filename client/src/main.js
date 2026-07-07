import * as THREE from 'three';
import { Engine, AssetLoader } from './engine/Engine.js';
import { City } from './world/City.js';
import { AbilitySystem } from './game/Abilities.js';
import { PlayerController, RemotePlayer } from './game/CharacterController.js';
import { DroneManager } from './game/Drones.js';
import { VillainManager } from './game/VillainManager.js';
import { Upgrades } from './game/Upgrades.js';
import { CHARACTERS, byId } from './game/characters.js';
import { VILLAINS } from './game/villains.js';
import { initAvatars, faceAvatar } from './game/avatars.js';
import { Controls } from './ui/TouchControls.js';
import { HUD } from './ui/HUD.js';
import { Screens } from './ui/Screens.js';
import { NetworkManager, LocalTransport, SocketTransport } from './net/NetworkManager.js';

const STATE_HZ = 10;
const RT_KEY = 'marvel-rt-enabled';

function rtDefault() {
  // desktops with a fine pointer default to ray tracing on; touch devices off
  try {
    const stored = localStorage.getItem(RT_KEY);
    if (stored !== null) return stored === '1';
  } catch { /* no storage */ }
  return window.matchMedia?.('(pointer: fine)').matches && !('ontouchstart' in window);
}

async function boot() {
  const canvas = document.getElementById('game');
  const uiRoot = document.getElementById('ui');
  const engine = new Engine(canvas);
  const assets = new AssetLoader();
  const upgrades = new Upgrades();
  const screens = new Screens(uiRoot, assets, upgrades);

  engine.start(); // render the sky even behind menus

  let rtOn = rtDefault();
  const setRT = (on) => {
    rtOn = on;
    engine.setRT(on);
    engine.scene.traverse((o) => o.userData?.isSprite && o.setRT?.(on));
    try {
      localStorage.setItem(RT_KEY, on ? '1' : '0');
    } catch { /* no storage */ }
  };

  const session = await screens.mainMenu({ rtOn, onRT: (on) => setRT(on) });
  // preload the real-character sprite cutouts for everyone (heroes + villains)
  await initAvatars(assets, [...CHARACTERS, ...VILLAINS]);
  const character = await screens.characterSelect();

  // ----- world -------------------------------------------------------------
  const city = new City(engine.scene);
  const abilities = new AbilitySystem(engine.scene, city);
  const drones = new DroneManager(engine.scene);
  drones.maxDrones = 4; // villains are the main threat now
  const villains = new VillainManager(engine.scene, city, abilities);
  const controls = new Controls(canvas, uiRoot);
  const player = new PlayerController(character, engine.scene, city, abilities, upgrades);
  const hud = new HUD(uiRoot, character, controls);
  setRT(rtOn);

  villains.onWaveStart = (n, names) =>
    hud.banner(`CRIME WAVE ${n}`, names.join(' • '));
  villains.onWaveCleared = (n) => {
    hud.banner('WAVE CLEARED', '+10 ◆  health restored');
    upgrades.addPoints(character.id, 10);
    player.health = player.maxHealth;
  };

  let paused = false;
  hud.onUpgradesClick(() => {
    if (paused) return;
    paused = true;
    screens.upgradesPanel(character, () => (paused = false));
  });
  hud.onRTClick(() => {
    setRT(!rtOn);
    hud.setRTState(rtOn);
  });
  hud.setRTState(rtOn);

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
    const dist = controls.zoom;
    const cx = player.position.x - Math.sin(controls.yaw) * Math.cos(controls.pitch) * dist;
    const cz = player.position.z - Math.cos(controls.yaw) * Math.cos(controls.pitch) * dist;
    const cy = player.position.y + 2 + Math.sin(controls.pitch) * dist;
    camTarget.set(cx, cy, cz);
    engine.camera.position.lerp(camTarget, Math.min(1, dt * 8));
    engine.camera.lookAt(player.position.x, player.position.y + 2, player.position.z);
  }

  // hit handler shared by hero abilities
  const onAbilityHit = (hit) => {
    hit.target.applyDamage(hit.damage);
    if (hit.stun) hit.target.stunned = Math.max(hit.target.stunned ?? 0, hit.stun);
    if (hit.knockback && hit.from && hit.target.velocity) {
      const push = hit.target.position.clone().sub(hit.from).setY(0).normalize();
      hit.target.velocity.addScaledVector(push, hit.knockback);
      hit.target.velocity.y += hit.knockback * 0.3;
    }
  };

  const onPlayerHit = (dmg, knockback = null, stun = 0) => {
    player.applyDamage(dmg);
    if (knockback) player.velocity.add(knockback);
    if (stun) player.stunned = Math.max(player.stunned, stun);
  };

  // ----- main loop -----------------------------------------------------------
  let stateTimer = 0;
  engine.onUpdate((dt) => {
    if (paused) return;
    const input = controls.sample(engine.camera);
    const targets = [...villains.targets, ...drones.targets, ...remotes.values()];

    player.update(dt, input, targets);
    city.update(player.position, dt);
    drones.update(dt, player, (d) => onPlayerHit(d), () => upgrades.addPoints(character.id, 2));
    villains.update(dt, player, engine.camera, onPlayerHit, (spec) => {
      upgrades.addPoints(character.id, spec.reward);
      hud.toast(`${spec.name} defeated  +${spec.reward} ◆`);
    });
    abilities.update(dt, targets, onAbilityHit);
    for (const rp of remotes.values()) {
      rp.update(dt);
      faceAvatar(rp.avatar, engine.camera, rp.heading);
    }
    faceAvatar(player.avatar, engine.camera, player.heading);
    engine.trackTarget(player.position);
    updateCamera(dt);
    hud.update(player, upgrades.points(character.id));

    stateTimer -= dt;
    if (stateTimer <= 0) {
      stateTimer = 1 / STATE_HZ;
      net.sendState(player);
    }
    for (const ev of player.drainEvents()) net.sendAbility(ev);
  });

  // debug/testing hooks (used by the automated E2E run)
  window.__game = {
    engine, player, villains, upgrades,
    spawnWave: () => villains.spawnWave(player.position),
    setRT,
  };
}

boot().catch((err) => {
  const el = document.createElement('pre');
  el.className = 'boot-error';
  el.textContent = 'Failed to start: ' + (err?.stack || err);
  document.body.appendChild(el);
});
