// Persistent local storage for high scores, fishbones, skins, upgrades, and missions

import { MISSION_POOL, UPGRADES } from './config.js';

const STORAGE_KEY = 'chonk_dash_orange_cat_v1';

const DEFAULT_SAVE = {
  fishbones: 60, // Friendly starter gift
  highScore: 0,
  bestDistance: 0,
  maxWeightKg: 3.5,
  totalRuns: 0,
  totalFish: 0,
  totalCans: 0,
  totalSmashes: 0,
  totalNearMisses: 0,
  totalFevers: 0,
  versusWins: 0,
  versusGames: 0,
  playerName: '',
  ownedSkins: ['classic'],
  equippedSkin: 'classic',
  upgrades: {
    magnet: 0,
    catnip: 0,
    spring: 0,
    jetpack: 0,
    metabolism: 0,
  },
  boxCharges: 2, // Subway Surfers Hoverboard equivalent: press E / double-tap!
  headstartCharges: 1, // Free gift rocket headstart: press Q at run start!
  multiplierLevel: 1,
  completedMissionIds: [],
  activeMissionIds: ['fish_60', 'cans_4', 'nearmiss_3'],
  muted: false,
  bgmEnabled: true,
  showTouchPad: false,
};

export class SaveManager {
  constructor() {
    this.data = this.load();
  }

  load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return structuredClone(DEFAULT_SAVE);
      const parsed = JSON.parse(raw);
      return {
        ...structuredClone(DEFAULT_SAVE),
        ...parsed,
        upgrades: {
          ...DEFAULT_SAVE.upgrades,
          ...(parsed.upgrades || {}),
        },
      };
    } catch {
      return structuredClone(DEFAULT_SAVE);
    }
  }

  save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.data));
    } catch {
      // Ignore storage quota / private mode errors
    }
  }

  getUpgradeValue(id) {
    const def = UPGRADES.find((u) => u.id === id);
    if (!def) return 6;
    const lvl = this.data.upgrades[id] || 0;
    return def.baseDuration + lvl * def.perLevel;
  }

  getUpgradeCost(id) {
    const def = UPGRADES.find((u) => u.id === id);
    if (!def) return 9999;
    const lvl = this.data.upgrades[id] || 0;
    if (lvl >= def.maxLevel) return null;
    return def.baseCost + lvl * def.costStep;
  }

  buyUpgrade(id) {
    const cost = this.getUpgradeCost(id);
    if (cost === null || this.data.fishbones < cost) return false;
    this.data.fishbones -= cost;
    this.data.upgrades[id] = (this.data.upgrades[id] || 0) + 1;
    this.save();
    return true;
  }

  buyOrEquipSkin(skin) {
    if (this.data.ownedSkins.includes(skin.id)) {
      this.data.equippedSkin = skin.id;
      this.save();
      return 'equipped';
    }
    if (this.data.fishbones < skin.price) return 'insufficient';
    this.data.fishbones -= skin.price;
    this.data.ownedSkins.push(skin.id);
    this.data.equippedSkin = skin.id;
    this.save();
    return 'bought';
  }

  buyBoxCharge(cost = 45) {
    if (this.data.fishbones < cost) return false;
    this.data.fishbones -= cost;
    this.data.boxCharges = (this.data.boxCharges || 0) + 1;
    this.save();
    return true;
  }

  consumeBoxCharge() {
    if ((this.data.boxCharges || 0) <= 0) return false;
    this.data.boxCharges -= 1;
    this.save();
    return true;
  }

  buyHeadstartCharge(cost = 60) {
    if (this.data.fishbones < cost) return false;
    this.data.fishbones -= cost;
    this.data.headstartCharges = (this.data.headstartCharges || 0) + 1;
    this.save();
    return true;
  }

  consumeHeadstartCharge() {
    if ((this.data.headstartCharges || 0) <= 0) return false;
    this.data.headstartCharges -= 1;
    this.save();
    return true;
  }

  grantBoxCharge(count = 1) {
    this.data.boxCharges = (this.data.boxCharges || 0) + count;
    this.save();
  }

  getPlayerName() {
    if (!this.data.playerName) {
      this.data.playerName = `橘貓#${Math.floor(100 + Math.random() * 899)}`;
      this.save();
    }
    return this.data.playerName;
  }

  setPlayerName(name) {
    const clean = String(name || '').trim().slice(0, 14);
    if (clean) {
      this.data.playerName = clean;
      this.save();
    }
  }

  recordVersusResult(won, bonusFish) {
    this.data.versusGames = (this.data.versusGames || 0) + 1;
    if (won) this.data.versusWins = (this.data.versusWins || 0) + 1;
    this.data.fishbones += bonusFish;
    this.save();
  }

  getActiveMissions() {
    return this.data.activeMissionIds
      .map((id) => MISSION_POOL.find((m) => m.id === id))
      .filter(Boolean);
  }

  evaluateMissions(runStats) {
    const newlyCompleted = [];
    for (const id of [...this.data.activeMissionIds]) {
      const m = MISSION_POOL.find((x) => x.id === id);
      if (!m) continue;
      let val = 0;
      if (m.type === 'run_fish') val = runStats.fish;
      else if (m.type === 'run_cans') val = runStats.cans;
      else if (m.type === 'run_dist') val = runStats.distance;
      else if (m.type === 'run_smash') val = runStats.smashes;
      else if (m.type === 'run_nearmiss') val = runStats.nearMisses || 0;
      else if (m.type === 'run_fever') val = runStats.fevers || 0;
      else if (m.type === 'run_mystery') val = runStats.mysteryBoxes || 0;
      else if (m.type === 'run_diet') val = runStats.dietItems;
      else if (m.type === 'run_roof') val = runStats.roofVisits;
      else if (m.type === 'run_grandma') val = runStats.grandmaSurvived ? 1 : 0;
      else if (m.type === 'total_fish') val = this.data.totalFish;

      if (val >= m.target) {
        newlyCompleted.push(m);
        this.data.fishbones += m.reward;
        if (!this.data.completedMissionIds.includes(m.id)) {
          this.data.completedMissionIds.push(m.id);
        }
        this.data.multiplierLevel = Math.min(15, this.data.multiplierLevel + 1);
      }
    }

    if (newlyCompleted.length > 0) {
      const completedSet = new Set(newlyCompleted.map((m) => m.id));
      const remaining = this.data.activeMissionIds.filter((id) => !completedSet.has(id));
      const available = MISSION_POOL.filter(
        (m) => !this.data.completedMissionIds.includes(m.id) && !remaining.includes(m.id)
      );
      while (remaining.length < 3 && available.length > 0) {
        remaining.push(available.shift().id);
      }
      // If all missions cleared, recycle harder ones for infinite fun
      if (remaining.length < 3) {
        const pool = MISSION_POOL.filter((m) => !remaining.includes(m.id));
        while (remaining.length < 3 && pool.length > 0) {
          const pick = pool.splice(Math.floor(Math.random() * pool.length), 1)[0];
          remaining.push(pick.id);
        }
      }
      this.data.activeMissionIds = remaining;
      this.save();
    }
    return newlyCompleted;
  }

  recordRun(runStats) {
    this.data.totalRuns += 1;
    this.data.fishbones += runStats.fish;
    this.data.totalFish += runStats.fish;
    this.data.totalCans += runStats.cans;
    this.data.totalSmashes += runStats.smashes;
    this.data.totalNearMisses = (this.data.totalNearMisses || 0) + (runStats.nearMisses || 0);
    this.data.totalFevers = (this.data.totalFevers || 0) + (runStats.fevers || 0);
    const isNewHigh = runStats.score > this.data.highScore;
    if (isNewHigh) this.data.highScore = Math.floor(runStats.score);
    if (runStats.distance > this.data.bestDistance) {
      this.data.bestDistance = Math.floor(runStats.distance);
    }
    if (runStats.maxWeightKg > this.data.maxWeightKg) {
      this.data.maxWeightKg = Number(runStats.maxWeightKg.toFixed(1));
    }
    const newlyCompleted = this.evaluateMissions(runStats);
    this.save();
    return { isNewHigh, newlyCompleted };
  }
}
