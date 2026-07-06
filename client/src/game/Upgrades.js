// Per-character upgrade state persisted to localStorage. Points come from
// collecting orbs and destroying training drones; each character has the two
// upgrade tracks defined in the data matrix (max rank 5 each).
const KEY = 'marvel-open-world-upgrades-v1';
export const MAX_RANK = 5;

export class Upgrades {
  constructor() {
    try {
      this.state = JSON.parse(localStorage.getItem(KEY)) || {};
    } catch {
      this.state = {};
    }
    this.listeners = [];
  }

  _entry(charId) {
    if (!this.state[charId]) this.state[charId] = { points: 0, ranks: {} };
    return this.state[charId];
  }

  save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(this.state));
    } catch {
      // private browsing / webview without storage: upgrades stay in-memory
    }
    for (const fn of this.listeners) fn();
  }

  onChange(fn) {
    this.listeners.push(fn);
  }

  points(charId) {
    return this._entry(charId).points;
  }

  rank(charId, upgradeId) {
    return this._entry(charId).ranks[upgradeId] || 0;
  }

  addPoints(charId, n) {
    this._entry(charId).points += n;
    this.save();
  }

  buy(charId, upgradeId) {
    const e = this._entry(charId);
    const cur = e.ranks[upgradeId] || 0;
    const cost = cur + 1; // rank N costs N points
    if (cur >= MAX_RANK || e.points < cost) return false;
    e.points -= cost;
    e.ranks[upgradeId] = cur + 1;
    this.save();
    return true;
  }
}
