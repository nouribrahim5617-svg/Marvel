import * as THREE from 'three';
import { SpriteAvatar } from './SpriteAvatar.js';

// Avatar factory. Characters render as directional sprite billboards cut
// from the AI asset sheets (the real rendered characters); the primitive
// block model remains only as a fallback for builds where the sprite assets
// haven't been produced yet.
const spriteSets = new Map(); // characterId -> {front,side,back} | null

export async function initAvatars(assets, characters) {
  await Promise.all(
    characters.map(async (c) => {
      spriteSets.set(c.id, await assets.loadSpriteSet(c.id));
    })
  );
}

export function hasSprites(characterId) {
  return !!spriteSets.get(characterId);
}

export function buildAvatar(character) {
  const set = spriteSets.get(character.id);
  if (set) {
    return new SpriteAvatar(set, { height: character.spriteHeight || 2.4 });
  }
  return buildBlockAvatar(character);
}

// Simple procedural run/idle animation driven by horizontal speed.
export function animateAvatar(avatar, speed, dt, time) {
  if (avatar.userData.isSprite) {
    avatar.animate(speed, dt, time);
    return;
  }
  const limbs = avatar.userData.limbs;
  if (!limbs) return;
  const swing = Math.min(speed / 8, 1.4) * Math.sin(time * 10);
  limbs.armL.rotation.x = swing;
  limbs.armR.rotation.x = -swing;
  limbs.legL.rotation.x = -swing;
  limbs.legR.rotation.x = swing;
}

// Per-frame view selection for sprite avatars (front/side/back toward camera).
export function faceAvatar(avatar, camera, heading) {
  if (avatar.userData.isSprite) avatar.faceCamera(camera, heading);
}

export function buildBlockAvatar(character) {
  const g = new THREE.Group();
  const { primary, secondary, accent } = character.colors;
  const matP = new THREE.MeshLambertMaterial({ color: primary });
  const matS = new THREE.MeshLambertMaterial({ color: secondary });
  const matA = new THREE.MeshLambertMaterial({ color: accent });

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.1, 0.5), matP);
  torso.position.y = 1.15;
  g.add(torso);

  const chest = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 0.1), matA);
  chest.position.set(0, 1.3, 0.28);
  g.add(chest);

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.45, 0.45), matS);
  head.position.y = 2.0;
  g.add(head);

  const mkLimb = (w, h, mat) => new THREE.Mesh(new THREE.BoxGeometry(w, h, w), mat);
  const armL = mkLimb(0.25, 0.95, matS);
  armL.position.set(-0.62, 1.15, 0);
  const armR = armL.clone();
  armR.position.x = 0.62;
  g.add(armL, armR);

  const legL = mkLimb(0.3, 0.95, matP);
  legL.position.set(-0.25, 0.48, 0);
  const legR = legL.clone();
  legR.position.x = 0.25;
  g.add(legL, legR);

  g.userData.limbs = { armL, armR, legL, legR };
  return g;
}
