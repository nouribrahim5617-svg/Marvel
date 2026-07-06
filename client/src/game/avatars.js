import * as THREE from 'three';

// Low-poly humanoid built from primitives, tinted with each character's
// palette. Cheap enough that a dozen remote players cost nothing on mobile.
export function buildAvatar(character) {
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

// Simple procedural run/idle animation driven by horizontal speed.
export function animateAvatar(avatar, speed, dt, time) {
  const limbs = avatar.userData.limbs;
  if (!limbs) return;
  const swing = Math.min(speed / 8, 1.4) * Math.sin(time * 10);
  limbs.armL.rotation.x = swing;
  limbs.armR.rotation.x = -swing;
  limbs.legL.rotation.x = -swing;
  limbs.legR.rotation.x = swing;
}
