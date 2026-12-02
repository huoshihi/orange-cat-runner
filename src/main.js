// Entry point wiring 3D OrangeCatGame, AudioManager, SaveManager, and interactive DOM UI

import { SKINS, UPGRADES, ITEM_GUIDE } from './config.js';
import { SaveManager } from './storage.js';
import { AudioManager } from './audio.js';
import { OrangeCatGame } from './game.js';

const save = new SaveManager();
const audio = new AudioManager(save.data.muted, save.data.bgmEnabled);

// DOM Elements
const canvas = document.getElementById('game-canvas');
const popupLayer = document.getElementById('popup-layer');
const zoneBanner = document.getElementById('zone-banner');
const zoneBannerName = document.getElementById('zone-banner-name');

const menuOverlay = document.getElementById('menu-overlay');
const hudOverlay = document.getElementById('hud-overlay');
const pauseModal = document.getElementById('pause-modal');
const gameoverModal = document.getElementById('gameover-modal');
const shopModal = document.getElementById('shop-modal');
const missionsModal = document.getElementById('missions-modal');
const guideModal = document.getElementById('guide-modal');

const el = (id) => document.getElementById(id);

// --- Floating 3D-projected popup ---
function showPopup(text, color, x, y) {
  const div = document.createElement('div');
  div.className = 'floating-popup';
  div.textContent = text;
  div.style.color = color;
  div.style.left = `${Math.max(90, Math.min(window.innerWidth - 90, x))}px`;
  div.style.top = `${Math.max(80, Math.min(window.innerHeight - 100, y))}px`;
  popupLayer.appendChild(div);
  setTimeout(() => div.remove(), 1180);
}

// --- Zone transition banner ---
let zoneBannerTimer = null;
function showZoneBanner(zone) {
  zoneBannerName.textContent = zone.name;
  zoneBanner.classList.remove('hidden');
  zoneBanner.style.animation = 'none';
  void zoneBanner.offsetWidth;
  zoneBanner.style.animation = '';
  clearTimeout(zoneBannerTimer);
  zoneBannerTimer = setTimeout(() => zoneBanner.classList.add('hidden'), 2850);
}

// --- Refresh Menu Topbar Stats ---
function refreshMenuStats() {
  el('menu-highscore').textContent = save.data.highScore.toLocaleString();
  el('menu-fishbones').textContent = save.data.fishbones.toLocaleString();
  el('menu-multiplier').textContent = `×${save.data.multiplierLevel}`;
  el('btn-mute').textContent = save.data.muted ? '🔇' : '🔊';
  el('btn-mute').classList.toggle('off', save.data.muted);
  el('btn-bgm').classList.toggle('off', !save.data.bgmEnabled || save.data.muted);
}

// --- Render HUD ---
function updateHud(h) {
  el('hud-score').textContent = h.score.toLocaleString();
  el('hud-dist').textContent = h.distance.toLocaleString();
  el('hud-fish').textContent = h.fish.toLocaleString();
  el('hud-mult').textContent = `×${h.multiplier}`;

  const comboEl = el('hud-combo');
  if (h.combo >= 3) {
    comboEl.textContent = `連擊 ${h.combo}!`;
    comboEl.classList.remove('hidden');
  } else {
    comboEl.classList.add('hidden');
  }

  // Fatness gauge
  el('hud-fat-fill').style.width = `${Math.min(100, Math.max(4, h.fatness))}%`;
  el('hud-weight').textContent = `${h.weightKg} kg`;
  el('hud-speed').textContent = `${h.speedKmh} km/h`;
  const badge = el('hud-tier-badge');
  badge.textContent = h.tier.name;
  badge.style.background = h.tier.badgeColor;

  const fatCard = el('fatness-card');
  const fatTip = el('hud-fat-tip');
  fatCard.classList.toggle('danger', h.fatness >= 70);
  if (h.fatness >= 95) {
    fatTip.textContent = '⚠️ 極慢警告！快吃薄荷/逗貓棒！';
    fatTip.classList.remove('hidden');
  } else if (h.fatness >= 70) {
    fatTip.textContent = '🎳 翻滾 ↓ 可撞飛路障與掃地機！';
    fatTip.classList.remove('hidden');
  } else {
    fatTip.classList.add('hidden');
  }

  // Chaser warning
  const chaserWrap = el('chaser-warning');
  if (h.chaserProximity > 0.34) {
    chaserWrap.classList.remove('hidden');
    el('hud-chaser-fill').style.width = `${Math.min(100, Math.round(h.chaserProximity * 100))}%`;
  } else {
    chaserWrap.classList.add('hidden');
  }

  // Active Power-up Chips
  const list = el('powerup-list');
  list.textContent = '';
  const activeChips = [];
  if (h.hasShield) activeChips.push({ icon: '📦', label: '紙箱護盾', color: '#fbbf24' });
  if (h.timers.catnip > 0) activeChips.push({ icon: '🌿', label: `暴走 ${h.timers.catnip.toFixed(1)}s`, color: '#4ade80' });
  if (h.timers.magnet > 0) activeChips.push({ icon: '🧲', label: `磁鐵 ${h.timers.magnet.toFixed(1)}s`, color: '#f87171' });
  if (h.timers.spring > 0) activeChips.push({ icon: '🐾', label: `彈簧 ${h.timers.spring.toFixed(1)}s`, color: '#38bdf8' });
  if (h.timers.jetpack > 0) activeChips.push({ icon: '🎈', label: `飛船 ${h.timers.jetpack.toFixed(1)}s`, color: '#fde047' });

  for (const c of activeChips) {
    const chip = document.createElement('div');
    chip.className = 'powerup-chip';
    chip.style.borderColor = c.color;
    chip.textContent = `${c.icon} ${c.label}`;
    list.appendChild(chip);
  }

  // Reserve box shield button
  el('hud-box-charges').textContent = h.boxCharges;
  el('btn-reserve-shield').disabled = h.boxCharges <= 0 || h.hasShield || h.timers.jetpack > 0;
}

// --- Render Game Over ---
function renderGameOver(stats, meta) {
  el('go-reason-title').textContent = stats.reasonTitle;
  el('go-reason-detail').textContent = stats.reasonDetail;
  el('go-score').textContent = stats.score.toLocaleString();
  el('go-dist').textContent = `${stats.distance.toLocaleString()} m`;
  el('go-fish').textContent = `+${stats.fish.toLocaleString()}`;
  el('go-cans').textContent = `${stats.cans} 個`;
  el('go-weight').textContent = `${stats.maxWeightKg.toFixed(1)} kg`;
  el('go-new-record').classList.toggle('hidden', !meta.isNewHigh);

  const mBox = el('go-missions-cleared');
  if (meta.newlyCompleted.length > 0) {
    mBox.textContent = '';
    const title = document.createElement('strong');
    title.textContent = `🎯 任務達成！(分數倍率升至 ×${save.data.multiplierLevel})`;
    mBox.appendChild(title);
    for (const m of meta.newlyCompleted) {
      const p = document.createElement('div');
      p.textContent = `✓ ${m.text} (+${m.reward} 🐟)`;
      mBox.appendChild(p);
    }
    mBox.classList.remove('hidden');
  } else {
    mBox.classList.add('hidden');
  }
  refreshMenuStats();
}

// --- Render Shop ---
function renderShop() {
  el('shop-fishbones').textContent = save.data.fishbones.toLocaleString();
  el('shop-box-count').textContent = save.data.boxCharges || 0;
  el('btn-buy-box').disabled = save.data.fishbones < 45;

  // Skins
  const skinsGrid = el('skins-grid');
  skinsGrid.textContent = '';
  for (const skin of SKINS) {
    const owned = save.data.ownedSkins.includes(skin.id);
    const equipped = save.data.equippedSkin === skin.id;

    const card = document.createElement('div');
    card.className = `skin-card${equipped ? ' equipped' : ''}`;

    const top = document.createElement('div');
    const icon = document.createElement('div');
    icon.className = 'skin-icon';
    icon.textContent = skin.icon;
    const h4 = document.createElement('h4');
    h4.textContent = skin.name;
    const desc = document.createElement('p');
    desc.textContent = skin.desc;
    top.append(icon, h4, desc);

    const btn = document.createElement('button');
    btn.className = 'btn-buy';
    if (equipped) {
      btn.textContent = '✓ 已穿戴';
      btn.disabled = true;
    } else if (owned) {
      btn.textContent = '換上造型';
    } else {
      btn.textContent = `🐟 ${skin.price} 解鎖`;
      btn.disabled = save.data.fishbones < skin.price;
    }

    btn.addEventListener('click', () => {
      const res = save.buyOrEquipSkin(skin);
      if (res === 'bought' || res === 'equipped') {
        audio.playBuySuccess();
        audio.playMeow(1.08);
        game.applyEquippedSkin();
        renderShop();
        refreshMenuStats();
      }
    });

    card.append(top, btn);
    skinsGrid.appendChild(card);
  }

  // Upgrades
  const upList = el('upgrades-list');
  upList.textContent = '';
  for (const u of UPGRADES) {
    const lvl = save.data.upgrades[u.id] || 0;
    const cost = save.getUpgradeCost(u.id);

    const row = document.createElement('div');
    row.className = 'upgrade-row';

    const info = document.createElement('div');
    info.className = 'upgrade-info';
    const h4 = document.createElement('h4');
    h4.textContent = `${u.icon} ${u.name} (Lv.${lvl}/${u.maxLevel})`;
    const p = document.createElement('p');
    p.textContent = u.desc;
    const pips = document.createElement('div');
    pips.className = 'level-pips';
    for (let i = 0; i < u.maxLevel; i++) {
      const pip = document.createElement('span');
      pip.className = `pip${i < lvl ? ' filled' : ''}`;
      pips.appendChild(pip);
    }
    info.append(h4, p, pips);

    const btn = document.createElement('button');
    btn.className = 'btn-buy';
    if (cost === null) {
      btn.textContent = 'MAX 滿級';
      btn.disabled = true;
    } else {
      btn.textContent = `🐟 ${cost} 升級`;
      btn.disabled = save.data.fishbones < cost;
      btn.addEventListener('click', () => {
        if (save.buyUpgrade(u.id)) {
          audio.playBuySuccess();
          renderShop();
          refreshMenuStats();
        }
      });
    }

    row.append(info, btn);
    upList.appendChild(row);
  }
}

// --- Render Missions ---
function renderMissions() {
  el('missions-mult-val').textContent = `×${save.data.multiplierLevel}`;
  el('career-runs').textContent = save.data.totalRuns;
  el('career-weight').textContent = `${save.data.maxWeightKg.toFixed(1)} kg`;
  el('career-cans').textContent = save.data.totalCans;

  const list = el('missions-list');
  list.textContent = '';
  for (const m of save.getActiveMissions()) {
    const item = document.createElement('div');
    item.className = 'mission-item';
    const text = document.createElement('span');
    text.textContent = `🔸 ${m.text}`;
    const reward = document.createElement('span');
    reward.className = 'mission-reward';
    reward.textContent = `+${m.reward} 🐟 / 倍率 +1`;
    item.append(text, reward);
    list.appendChild(item);
  }
}

// --- Render Item Guide ---
function renderGuide() {
  const grid = el('guide-items-grid');
  grid.textContent = '';
  for (const it of ITEM_GUIDE) {
    const card = document.createElement('div');
    card.className = 'guide-card';
    const head = document.createElement('div');
    head.className = 'guide-card-head';
    const ico = document.createElement('span');
    ico.textContent = it.icon;
    const h4 = document.createElement('strong');
    h4.textContent = it.name;
    head.append(ico, h4);

    const tag = document.createElement('div');
    tag.className = `guide-tag ${it.tagType}`;
    tag.textContent = it.tag;

    const p = document.createElement('p');
    p.textContent = it.desc;

    card.append(head, tag, p);
    grid.appendChild(card);
  }
}

// --- Instantiate 3D Game ---
const game = new OrangeCatGame(canvas, audio, save, {
  onHudUpdate: updateHud,
  onPopup: showPopup,
  onZoneChange: showZoneBanner,
  onGameOver: renderGameOver,
  onStateChange: (state) => {
    menuOverlay.classList.toggle('hidden', state !== 'MENU');
    hudOverlay.classList.toggle('hidden', state !== 'PLAYING');
    pauseModal.classList.toggle('hidden', state !== 'PAUSED');
    gameoverModal.classList.toggle('hidden', state !== 'GAMEOVER');
    if (state === 'MENU') refreshMenuStats();
  },
});

// --- Button Event Wiring ---
el('btn-play').addEventListener('click', () => {
  audio.playUiClick();
  game.startGame();
});

el('btn-pause').addEventListener('click', () => {
  audio.playUiClick();
  game.pauseGame();
});

el('btn-resume').addEventListener('click', () => {
  audio.playUiClick();
  game.resumeGame();
});

el('btn-pause-restart').addEventListener('click', () => {
  audio.playUiClick();
  game.startGame();
});

el('btn-pause-menu').addEventListener('click', () => {
  audio.playUiClick();
  game.returnToMenu();
});

el('btn-go-restart').addEventListener('click', () => {
  audio.playUiClick();
  game.startGame();
});

el('btn-go-shop').addEventListener('click', () => {
  audio.playUiClick();
  game.returnToMenu();
  renderShop();
  shopModal.classList.remove('hidden');
});

el('btn-go-menu').addEventListener('click', () => {
  audio.playUiClick();
  game.returnToMenu();
});

el('btn-reserve-shield').addEventListener('click', () => {
  game.activateReserveShield();
});

el('btn-open-shop').addEventListener('click', () => {
  audio.playUiClick();
  renderShop();
  shopModal.classList.remove('hidden');
});

el('btn-open-missions').addEventListener('click', () => {
  audio.playUiClick();
  renderMissions();
  missionsModal.classList.remove('hidden');
});

el('btn-open-guide').addEventListener('click', () => {
  audio.playUiClick();
  guideModal.classList.remove('hidden');
});

el('btn-buy-box').addEventListener('click', () => {
  if (save.buyBoxCharge(45)) {
    audio.playBuySuccess();
    renderShop();
    refreshMenuStats();
  }
});

// Audio buttons
el('btn-mute').addEventListener('click', () => {
  save.data.muted = !save.data.muted;
  audio.setMuted(save.data.muted);
  save.save();
  refreshMenuStats();
  if (!save.data.muted) audio.playUiClick();
});

el('btn-bgm').addEventListener('click', () => {
  save.data.bgmEnabled = !save.data.bgmEnabled;
  audio.setBgmEnabled(save.data.bgmEnabled);
  save.save();
  refreshMenuStats();
  audio.playUiClick();
});

// Close buttons & backdrop clicks
document.querySelectorAll('.modal-close').forEach((btn) => {
  btn.addEventListener('click', () => {
    audio.playUiClick();
    el(btn.dataset.close).classList.add('hidden');
  });
});

[shopModal, missionsModal, guideModal].forEach((m) => {
  m.addEventListener('click', (e) => {
    if (e.target === m) {
      audio.playUiClick();
      m.classList.add('hidden');
    }
  });
});

// Shop tabs
document.querySelectorAll('.tab-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    audio.playUiClick();
    document.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
    document.querySelectorAll('.tab-pane').forEach((p) => p.classList.remove('active'));
    btn.classList.add('active');
    el(`tab-${btn.dataset.tab}`).classList.add('active');
  });
});

// Initial render
refreshMenuStats();
renderGuide();
