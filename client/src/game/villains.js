// The street-villain roster. Same sprite pipeline as the heroes (Nano Banana 2
// sheets → background removal → directional cutouts); codenames are what the
// generated sheets print. Behavior types are implemented in VillainManager.
export const VILLAINS = [
  {
    id: 'greengoblin', name: 'Green Goblin', codename: 'GLIDER FIEND',
    behavior: 'glider', spriteHeight: 2.6,
    colors: { primary: 0x3f9b3f, secondary: 0x6a3fa0, accent: 0xffa03c },
    hp: 120, speed: 9, damage: 14, attackRange: 26, attackCooldown: 2.6,
    reward: 4,
    // lobs arcing pumpkin bombs that burst in an AOE
    bomb: { radius: 5, speed: 18, color: 0xffa03c },
    flyHeight: 9,
  },
  {
    id: 'docock', name: 'Doctor Octopus', codename: 'IRON TENTACLE',
    behavior: 'brawler', spriteHeight: 2.9,
    colors: { primary: 0x3a5a2a, secondary: 0x8a8f98, accent: 0xc0c8d0 },
    hp: 240, speed: 5.5, damage: 18, attackRange: 5.5, attackCooldown: 1.6,
    reward: 5,
  },
  {
    id: 'venom', name: 'Venom', codename: 'SYMBIOTE BRUTE',
    behavior: 'lunger', spriteHeight: 2.9,
    colors: { primary: 0x14141c, secondary: 0x2a2a3a, accent: 0xe8e8f0 },
    hp: 180, speed: 7.5, damage: 22, attackRange: 3.2, attackCooldown: 2.2,
    reward: 5,
    lunge: { range: 14, speed: 26, windup: 0.7, stun: 0.8 },
  },
  {
    id: 'rhino', name: 'Rhino', codename: 'RAM RAIDER',
    behavior: 'charger', spriteHeight: 3.2,
    colors: { primary: 0x6a6a72, secondary: 0x4a4a52, accent: 0xd0d0d8 },
    hp: 300, speed: 4.5, damage: 30, attackRange: 3.5, attackCooldown: 1.8,
    reward: 6,
    charge: { range: 30, speed: 22, windup: 0.9, knockback: 16, selfStun: 2.0 },
  },
  {
    id: 'loki', name: 'Loki', codename: 'TRICKSTER GOD',
    behavior: 'caster', spriteHeight: 2.5,
    colors: { primary: 0x2a6a3a, secondary: 0xe4b33c, accent: 0x8dff8d },
    hp: 140, speed: 6.5, damage: 15, attackRange: 24, attackCooldown: 1.4,
    reward: 6,
    bolt: { speed: 32, color: 0x8dff8d },
    teleport: { cooldown: 5, distance: 14 }, // blinks away when hurt below 50%
    decoys: 2,
  },
];

export const villainById = Object.fromEntries(VILLAINS.map((v) => [v.id, v]));
