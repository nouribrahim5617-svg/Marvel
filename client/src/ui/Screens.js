import { CHARACTERS } from '../game/characters.js';
import { MAX_RANK } from '../game/Upgrades.js';

// Full-screen DOM flows: main menu (solo / online / ray tracing toggle),
// character select grid showing the real rendered characters (front-view
// cutouts from the AI sheets), and the in-game upgrades panel.
export class Screens {
  constructor(root, assets, upgrades) {
    this.root = root;
    this.assets = assets;
    this.upgrades = upgrades;
  }

  mainMenu({ rtOn = false, onRT = () => {} } = {}) {
    return new Promise((resolve) => {
      const el = document.createElement('div');
      el.className = 'screen menu';
      el.innerHTML = `
        <h1>MARVEL<br>OPEN WORLD</h1>
        <p class="sub">Unofficial fan project — 10 heroes, 5 villains, one city</p>
        <div class="menu-buttons">
          <button class="primary solo">PLAY SOLO</button>
          <button class="online">PLAY ONLINE</button>
        </div>
        <button class="rt-toggle">RAY TRACING: <b>${rtOn ? 'ON' : 'OFF'}</b></button>
        <div class="online-form hidden">
          <input class="name" maxlength="20" placeholder="Hero name" value="Hero">
          <input class="server" placeholder="ws://server:8080" value="">
          <button class="primary connect">CONNECT</button>
        </div>
      `;
      this.root.appendChild(el);
      const form = el.querySelector('.online-form');
      try {
        el.querySelector('.server').value =
          localStorage.getItem('marvel-server') || 'ws://192.168.1.100:8080';
        el.querySelector('.name').value = localStorage.getItem('marvel-name') || 'Hero';
      } catch { /* no storage */ }

      let rt = rtOn;
      el.querySelector('.rt-toggle').addEventListener('click', () => {
        rt = !rt;
        onRT(rt);
        el.querySelector('.rt-toggle b').textContent = rt ? 'ON' : 'OFF';
      });

      el.querySelector('.solo').addEventListener('click', () => {
        el.remove();
        resolve({ mode: 'solo' });
      });
      el.querySelector('.online').addEventListener('click', () => {
        form.classList.toggle('hidden');
      });
      el.querySelector('.connect').addEventListener('click', () => {
        const url = el.querySelector('.server').value.trim();
        const name = el.querySelector('.name').value.trim() || 'Hero';
        if (!/^wss?:\/\//.test(url)) {
          el.querySelector('.server').classList.add('invalid');
          return;
        }
        try {
          localStorage.setItem('marvel-server', url);
          localStorage.setItem('marvel-name', name);
        } catch { /* no storage */ }
        el.remove();
        resolve({ mode: 'online', url, name });
      });
    });
  }

  async characterSelect() {
    return new Promise((resolve) => {
      const el = document.createElement('div');
      el.className = 'screen select';
      el.innerHTML = `<h2>CHOOSE YOUR HERO</h2><div class="char-grid"></div>`;
      const grid = el.querySelector('.char-grid');
      this.root.appendChild(el);

      const hex = (n) => '#' + n.toString(16).padStart(6, '0');
      for (const c of CHARACTERS) {
        const card = document.createElement('button');
        card.className = 'char-card';
        card.innerHTML = `
          <div class="portrait" style="background:linear-gradient(160deg,${hex(c.colors.primary)}cc,${hex(c.colors.secondary)}cc)">
            <div class="spinner"></div>
          </div>
          <div class="char-name">${c.name}</div>
          <div class="char-abilities">
            <span>✦ ${c.core.name}</span>
            <span>${c.mobility.name}</span>
            <span>★ ${c.ultimate.name}</span>
          </div>`;
        grid.appendChild(card);
        card.addEventListener('click', () => {
          el.remove();
          resolve(c);
        });
        this.assets.loadPortrait(c).then(({ url, kind }) => {
          const p = card.querySelector('.portrait');
          p.innerHTML = '';
          if (kind === 'sprite') {
            // real character cutout standing on the palette gradient
            const img = document.createElement('img');
            img.src = url;
            img.className = 'portrait-figure';
            p.appendChild(img);
          } else {
            p.style.background = `url('${url}') center/cover no-repeat`;
          }
        });
      }
    });
  }

  upgradesPanel(character, onClose) {
    const el = document.createElement('div');
    el.className = 'screen upgrades-panel';
    const render = () => {
      const pts = this.upgrades.points(character.id);
      el.innerHTML = `
        <h2>${character.name} — UPGRADES</h2>
        <p class="sub">◆ ${pts} points — collect orbs, destroy drones, defeat villains</p>
        <div class="upgrade-list"></div>
        <button class="primary close">RESUME</button>
      `;
      const list = el.querySelector('.upgrade-list');
      for (const u of character.upgrades) {
        const rank = this.upgrades.rank(character.id, u.id);
        const cost = rank + 1;
        const row = document.createElement('div');
        row.className = 'upgrade-row';
        row.innerHTML = `
          <div>
            <b>${u.name}</b> <span class="rank">${'●'.repeat(rank)}${'○'.repeat(MAX_RANK - rank)}</span>
            <div class="desc">${u.desc}</div>
          </div>
          <button class="buy" ${rank >= MAX_RANK || pts < cost ? 'disabled' : ''}>
            ${rank >= MAX_RANK ? 'MAX' : `+1 (◆${cost})`}
          </button>`;
        row.querySelector('.buy').addEventListener('click', () => {
          this.upgrades.buy(character.id, u.id);
          render();
        });
        list.appendChild(row);
      }
      el.querySelector('.close').addEventListener('click', () => {
        el.remove();
        onClose();
      });
    };
    render();
    this.root.appendChild(el);
  }
}
