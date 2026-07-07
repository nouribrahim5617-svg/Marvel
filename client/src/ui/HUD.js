// DOM overlay HUD: health/energy bars, ability buttons with radial cooldown
// sweeps, upgrade points badge, and the pause/upgrades toggle.
export class HUD {
  constructor(root, character, controls) {
    this.root = root;
    this.character = character;

    this.el = document.createElement('div');
    this.el.className = 'hud';
    this.el.innerHTML = `
      <div class="bars">
        <div class="bar health"><div class="fill"></div><span></span></div>
        <div class="bar energy"><div class="fill"></div><span></span></div>
      </div>
      <div class="points-badge">◆ <b class="pts">0</b></div>
      <div class="action-cluster">
        <button class="act jump" aria-label="Jump">⭱</button>
        <button class="act mobility" aria-label="${character.mobility.name}">${iconFor(character.mobility.type)}</button>
        <button class="act core" aria-label="${character.core.name}">✦</button>
        <button class="act ultimate" aria-label="${character.ultimate.name}">★</button>
      </div>
      <button class="upgrades-btn">UPGRADES</button>
      <button class="rt-btn">RT: <b>OFF</b></button>
      <div class="net-status"></div>
      <div class="wave-banner hidden"><div class="wave-title"></div><div class="wave-sub"></div></div>
      <div class="toasts"></div>
      <div class="key-hints">WASD move · mouse aim · L-click fire · Shift/E mobility · Q ultimate · Space jump · C descend</div>
    `;
    root.appendChild(this.el);
    if (controls.isTouch) this.el.querySelector('.key-hints').classList.add('hidden');

    this.healthFill = this.el.querySelector('.health .fill');
    this.healthLabel = this.el.querySelector('.health span');
    this.energyFill = this.el.querySelector('.energy .fill');
    this.energyLabel = this.el.querySelector('.energy span');
    this.pts = this.el.querySelector('.pts');
    this.netStatus = this.el.querySelector('.net-status');
    this.coreBtn = this.el.querySelector('.core');
    this.ultBtn = this.el.querySelector('.ultimate');
    this.mobBtn = this.el.querySelector('.mobility');

    controls.bindButton(this.el.querySelector('.jump'), 'jump');
    controls.bindButton(this.mobBtn, 'mobility');
    controls.bindButton(this.coreBtn, 'core');
    controls.bindButton(this.ultBtn, 'ultimate');
  }

  onUpgradesClick(fn) {
    this.el.querySelector('.upgrades-btn').addEventListener('click', fn);
  }

  onRTClick(fn) {
    this.el.querySelector('.rt-btn').addEventListener('click', fn);
  }

  setRTState(on) {
    this.el.querySelector('.rt-btn b').textContent = on ? 'ON' : 'OFF';
  }

  banner(title, sub = '') {
    const b = this.el.querySelector('.wave-banner');
    b.querySelector('.wave-title').textContent = title;
    b.querySelector('.wave-sub').textContent = sub;
    b.classList.remove('hidden');
    clearTimeout(this._bannerT);
    this._bannerT = setTimeout(() => b.classList.add('hidden'), 4000);
  }

  toast(text) {
    const t = document.createElement('div');
    t.className = 'toast';
    t.textContent = text;
    this.el.querySelector('.toasts').appendChild(t);
    setTimeout(() => t.remove(), 3000);
  }

  setNetStatus(text) {
    this.netStatus.textContent = text;
  }

  update(player, points) {
    const hp = Math.max(0, player.health) / player.maxHealth;
    this.healthFill.style.width = hp * 100 + '%';
    this.healthLabel.textContent = `${Math.ceil(player.health)} HP`;
    const en = Math.max(0, player.energy) / player.maxEnergy;
    this.energyFill.style.width = Math.min(1, en) * 100 + '%';
    this.energyLabel.textContent = `${Math.ceil(player.energy)} EN`;
    this.pts.textContent = points;

    setCooldown(this.coreBtn, player.cooldowns.core, player.character.core.cooldown);
    setCooldown(this.ultBtn, player.cooldowns.ultimate, player.character.ultimate.cooldown);
    setCooldown(this.mobBtn, player.cooldowns.mobility, player.character.mobility.cooldown || 1);
  }

  dispose() {
    this.el.remove();
  }
}

function setCooldown(btn, remaining, total) {
  if (remaining > 0 && total > 0) {
    const frac = remaining / total;
    btn.style.setProperty('--cd', frac);
    btn.classList.add('cooling');
  } else {
    btn.classList.remove('cooling');
  }
}

function iconFor(type) {
  return { swing: '🕸', flight: '⇪', leap: '⤒', dash: '»', grapple: '⚓', portal: '◎' }[type] || '⇪';
}
