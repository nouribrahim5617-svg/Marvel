// The 10-Character Manifest & Data Matrix.
// `sheet` points to the Nano Banana 2 generated turnaround sheet.
// `codename` is the trademark-safe name printed on generated asset sheets.
export const CHARACTERS = [
  {
    id: 'spiderman', name: 'Spider-Man', codename: 'WEB-SLINGER',
    colors: { primary: 0xd22b2b, secondary: 0x2b4bd2, accent: 0xffffff },
    stats: { health: 100, energy: 100, speed: 8.5, jump: 9 },
    core: { name: 'Web Shooter', type: 'projectile', damage: 12, stun: 1.2, cost: 10, cooldown: 0.6, speed: 40, color: 0xf0f0f0 },
    mobility: { name: 'Web-Slinging', type: 'swing', cost: 6, cooldown: 0.4 },
    ultimate: { name: 'Wrecking Ball Web', type: 'aoe', damage: 60, radius: 10, cost: 60, cooldown: 25, color: 0xe8e8ff },
    upgrades: [
      { id: 'swingVel', name: 'Swing Velocity', per: 0.08, desc: '+8% swing speed per rank' },
      { id: 'webTensile', name: 'Web Tensile Strength', per: 0.10, desc: '+10% web stun duration per rank' },
    ],
    sheet: 'assets/characters/spiderman.jpg',
  },
  {
    id: 'ironman', name: 'Iron Man', codename: 'IRONCLAD',
    colors: { primary: 0xb3111c, secondary: 0xe4b33c, accent: 0x69d7ff },
    stats: { health: 120, energy: 120, speed: 7.5, jump: 7 },
    core: { name: 'Repulsor Blast', type: 'projectile', damage: 16, stun: 0, cost: 8, cooldown: 0.35, speed: 55, color: 0x7fdcff },
    mobility: { name: 'Supersonic Flight', type: 'flight', cost: 4, cooldown: 0 },
    ultimate: { name: 'Unibeam', type: 'beam', damage: 90, range: 40, cost: 70, cooldown: 30, color: 0xbfefff },
    upgrades: [
      { id: 'heatDissipation', name: 'Heat Dissipation', per: 0.08, desc: '-8% ability cooldowns per rank' },
      { id: 'thrusterSpeed', name: 'Thruster Speed', per: 0.10, desc: '+10% flight speed per rank' },
    ],
    sheet: 'assets/characters/ironman.jpg',
  },
  {
    id: 'thor', name: 'Thor', codename: 'THUNDER GOD',
    colors: { primary: 0x8a8f98, secondary: 0xd22b2b, accent: 0x9fd0ff },
    stats: { health: 150, energy: 110, speed: 7, jump: 8 },
    core: { name: 'Mjolnir Strike', type: 'aoe', damage: 26, radius: 6, cost: 14, cooldown: 1.1, color: 0xaad4ff },
    mobility: { name: 'Lightning Flight', type: 'flight', cost: 5, cooldown: 0 },
    ultimate: { name: 'God of Thunder Storm', type: 'storm', damage: 18, radius: 14, duration: 6, cost: 70, cooldown: 32, color: 0x9fd0ff },
    upgrades: [
      { id: 'chainJumps', name: 'Chain Lightning Jumps', per: 1, integer: true, desc: '+1 chain target per rank' },
      { id: 'strikeRadius', name: 'Strike Radius', per: 0.10, desc: '+10% AOE radius per rank' },
    ],
    sheet: 'assets/characters/thor.jpg',
  },
  {
    id: 'hulk', name: 'Hulk', codename: 'GAMMA BRUTE', spriteHeight: 3.1,
    colors: { primary: 0x3f9b3f, secondary: 0x5a3fa0, accent: 0xc7ff9e },
    stats: { health: 220, energy: 90, speed: 6.5, jump: 11 },
    core: { name: 'Gamma Smash', type: 'aoe', damage: 30, radius: 5, stun: 1.0, cost: 15, cooldown: 1.3, color: 0x8dff6a },
    mobility: { name: 'Bound Leap', type: 'leap', cost: 10, cooldown: 1.5 },
    ultimate: { name: 'Worldbreaker Quake', type: 'aoe', damage: 110, radius: 16, cost: 70, cooldown: 35, color: 0x64e03c },
    upgrades: [
      { id: 'rageGen', name: 'Rage Meter Generation', per: 0.10, desc: '+10% energy regen per rank' },
      { id: 'healthRegen', name: 'Health Regen', per: 0.5, desc: '+0.5 HP/s per rank' },
    ],
    sheet: 'assets/characters/hulk.jpg',
  },
  {
    id: 'blackwidow', name: 'Black Widow', codename: 'CRIMSON SPY',
    colors: { primary: 0x1c1c22, secondary: 0xc03030, accent: 0xffd23c },
    stats: { health: 90, energy: 110, speed: 9.5, jump: 8.5 },
    core: { name: "Widow's Bite", type: 'projectile', damage: 14, stun: 1.5, cost: 9, cooldown: 0.5, speed: 48, color: 0x7fb8ff },
    mobility: { name: 'Grapple Hook', type: 'grapple', cost: 8, cooldown: 1.0 },
    ultimate: { name: 'Infiltration Overdrive', type: 'buff', mult: 2.0, duration: 8, cost: 55, cooldown: 26, color: 0xffd23c },
    upgrades: [
      { id: 'critMult', name: 'Critical Multipliers', per: 0.10, desc: '+10% damage per rank' },
      { id: 'stealthWindow', name: 'Stealth Window', per: 0.5, desc: '+0.5s overdrive duration per rank' },
    ],
    sheet: 'assets/characters/blackwidow.jpg',
  },
  {
    id: 'drstrange', name: 'Doctor Strange', codename: 'MYSTIC SORCERER',
    colors: { primary: 0x1f3fa8, secondary: 0xc03030, accent: 0xffb43c },
    stats: { health: 105, energy: 140, speed: 7, jump: 7.5 },
    core: { name: 'Eldritch Shield', type: 'shield', absorb: 40, duration: 3, cost: 16, cooldown: 4, color: 0xffb43c },
    mobility: { name: 'Sling Ring Portal', type: 'portal', range: 24, cost: 14, cooldown: 2.5 },
    ultimate: { name: 'Images of Ikonn', type: 'clone', count: 4, duration: 8, cost: 65, cooldown: 30, color: 0xffb43c },
    upgrades: [
      { id: 'portalRange', name: 'Portal Range', per: 0.12, desc: '+12% portal range per rank' },
      { id: 'shieldAbsorb', name: 'Shield Absorption', per: 0.12, desc: '+12% shield absorb per rank' },
    ],
    sheet: 'assets/characters/drstrange.jpg',
  },
  {
    id: 'captainamerica', name: 'Captain America', codename: 'STAR CAPTAIN',
    colors: { primary: 0x2b4bd2, secondary: 0xd22b2b, accent: 0xffffff },
    stats: { health: 140, energy: 100, speed: 8, jump: 8 },
    core: { name: 'Shield Throw', type: 'projectile', damage: 20, ricochet: 2, cost: 12, cooldown: 0.9, speed: 35, color: 0xd0d8ff },
    mobility: { name: 'Tactical Sprint', type: 'dash', cost: 7, cooldown: 0.8 },
    ultimate: { name: 'Freedom Charge', type: 'buff', mult: 1.6, duration: 10, teamwide: true, cost: 60, cooldown: 28, color: 0xffffff },
    upgrades: [
      { id: 'maxTargets', name: 'Max Targets Hit', per: 1, integer: true, desc: '+1 ricochet target per rank' },
      { id: 'parryWindow', name: 'Parry Window', per: 0.08, desc: '+8% damage reduction per rank' },
    ],
    sheet: 'assets/characters/captainamerica.jpg',
  },
  {
    id: 'scarletwitch', name: 'Scarlet Witch', codename: 'CHAOS WITCH',
    colors: { primary: 0xb01f3f, secondary: 0x37121c, accent: 0xff5f7a },
    stats: { health: 95, energy: 150, speed: 7.5, jump: 7.5 },
    core: { name: 'Hex Bolt', type: 'projectile', damage: 15, homing: true, cost: 10, cooldown: 0.55, speed: 30, color: 0xff5f7a },
    mobility: { name: 'Chaos Levitation', type: 'flight', cost: 4, cooldown: 0 },
    ultimate: { name: 'Reality Warp', type: 'aoe', damage: 100, radius: 18, cost: 80, cooldown: 34, color: 0xff2f5a },
    upgrades: [
      { id: 'trackingSpeed', name: 'Tracking Speed', per: 0.10, desc: '+10% homing strength per rank' },
      { id: 'chaosShield', name: 'Chaos Shield Health', per: 0.12, desc: '+12% max energy per rank' },
    ],
    sheet: 'assets/characters/scarletwitch.jpg',
  },
  {
    id: 'wolverine', name: 'Wolverine', codename: 'FERAL CLAWS',
    colors: { primary: 0xe4b33c, secondary: 0x2b4bd2, accent: 0xc0c8d0 },
    stats: { health: 170, energy: 100, speed: 8.5, jump: 8.5 },
    core: { name: 'Berserker Slash', type: 'melee', damage: 22, range: 3.2, cost: 8, cooldown: 0.45, color: 0xd8e0e8 },
    mobility: { name: 'Feral Dash', type: 'dash', cost: 8, cooldown: 0.9 },
    ultimate: { name: 'Weapon X Fury', type: 'buff', mult: 2.2, duration: 7, selfheal: 6, cost: 60, cooldown: 28, color: 0xe4b33c },
    upgrades: [
      { id: 'healingFactor', name: 'Healing Factor Rate', per: 1.0, desc: '+1 HP/s regen per rank' },
      { id: 'armorPierce', name: 'Armor Pierce', per: 0.10, desc: '+10% melee damage per rank' },
    ],
    sheet: 'assets/characters/wolverine.jpg',
  },
  {
    id: 'storm', name: 'Storm', codename: 'TEMPEST',
    colors: { primary: 0x1c1c22, secondary: 0xe8e8f0, accent: 0xbfe4ff },
    stats: { health: 100, energy: 130, speed: 8, jump: 8 },
    core: { name: 'Lightning Bolt', type: 'projectile', damage: 17, chain: 2, cost: 11, cooldown: 0.6, speed: 60, color: 0xbfe4ff },
    mobility: { name: 'Wind Glide', type: 'flight', cost: 4, cooldown: 0 },
    ultimate: { name: 'Category 5 Hurricane', type: 'storm', damage: 16, radius: 16, duration: 7, knockback: 14, cost: 75, cooldown: 32, color: 0x9fc8e8 },
    upgrades: [
      { id: 'cycloneRadius', name: 'Cyclone Radius', per: 0.10, desc: '+10% hurricane radius per rank' },
      { id: 'windKnockback', name: 'Wind Knockback', per: 0.12, desc: '+12% knockback force per rank' },
    ],
    sheet: 'assets/characters/storm.jpg',
  },
];

export const byId = Object.fromEntries(CHARACTERS.map((c) => [c.id, c]));
