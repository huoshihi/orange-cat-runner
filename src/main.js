// Entry point wiring 3D OrangeCatGame, AudioManager, SaveManager, and interactive DOM UI

import { SKINS, UPGRADES, ITEM_GUIDE, PHYSICS, getRunRank } from './config.js';
import { SaveManager } from './storage.js';
import { AudioManager } from './audio.js';
import { OrangeCatGame } from './game.js';
import { MultiplayerManager, AI_PRESETS, MAX_PLAYERS } from './multiplayer.js';

const save = new SaveManager();
const audio = new AudioManager(save.data.muted, save.data.bgmEnabled);

// DOM Elements
const canvas = document.getElementById('game-canvas');
const screenFlash = document.getElementById('screen-flash');
const speedLines = document.getElementById('speed-lines');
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
const versusModal = document.getElementById('versus-modal');
const versusHud = document.getElementById('versus-hud');

const el = (id) => document.getElementById(id);

// --- Screen Flash FX ---
let flashTimer = null;
function triggerScreenFlash(color) {
  screenFlash.style.background = color;
  screenFlash.style.opacity = '1';
  clearTimeout(flashTimer);
  flashTimer = setTimeout(() => {
    screenFlash.style.opacity = '0';
  }, 110);
}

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
  el('btn-touchpad').classList.toggle('off', !save.data.showTouchPad);
  el('touch-pad').classList.toggle('hidden', !save.data.showTouchPad);
  el('hud-controls-hint').classList.toggle('hidden', !!save.data.showTouchPad);
  const wins = save.data.versusWins || 0;
  el('menu-vs-sub').textContent = wins > 0 ? `已奪 ${wins} 冠・最多 4 人` : '最多 4 人大亂鬥！';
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

  // Speed lines FX during boost / Fever / Catnip / Jetpack
  speedLines.classList.toggle('active', !!h.isBoosting);

  // Fever energy bar
  const feverCard = el('fever-card');
  const inFever = h.timers.fever > 0;
  feverCard.classList.toggle('active', inFever);
  if (inFever) {
    el('hud-fever-label').textContent = '🔥 橘貓狂熱 3x！';
    el('hud-fever-pct').textContent = `${h.timers.fever.toFixed(1)}s`;
    el('hud-fever-fill').style.width = `${Math.min(100, (h.timers.fever / PHYSICS.feverDuration) * 100)}%`;
  } else {
    el('hud-fever-label').textContent = '🔥 狂熱能量';
    el('hud-fever-pct').textContent = `${Math.floor(h.feverCharge)}%`;
    el('hud-fever-fill').style.width = `${Math.min(100, h.feverCharge)}%`;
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
  if (h.timers.fever > 0) activeChips.push({ icon: '🔥', label: `狂熱 ${h.timers.fever.toFixed(1)}s`, color: '#fde047' });
  if (h.timers.headstart > 0) activeChips.push({ icon: '🚀', label: `衝刺 ${h.timers.headstart.toFixed(1)}s`, color: '#93c5fd' });
  if (h.timers.catnip > 0) activeChips.push({ icon: '🌿', label: `暴走 ${h.timers.catnip.toFixed(1)}s`, color: '#4ade80' });
  if (h.timers.magnet > 0) activeChips.push({ icon: '🧲', label: `磁鐵 ${h.timers.magnet.toFixed(1)}s`, color: '#f87171' });
  if (h.timers.spring > 0) activeChips.push({ icon: '🐾', label: `彈簧 ${h.timers.spring.toFixed(1)}s`, color: '#38bdf8' });
  if (h.timers.jetpack > 0 && h.timers.headstart <= 0) activeChips.push({ icon: '🎈', label: `飛船 ${h.timers.jetpack.toFixed(1)}s`, color: '#fde047' });

  for (const c of activeChips) {
    const chip = document.createElement('div');
    chip.className = 'powerup-chip';
    chip.style.borderColor = c.color;
    chip.textContent = `${c.icon} ${c.label}`;
    list.appendChild(chip);
  }

  // Reserve box shield & Headstart Rocket buttons
  el('hud-box-charges').textContent = h.boxCharges;
  el('btn-reserve-shield').disabled = h.boxCharges <= 0 || h.hasShield || h.timers.jetpack > 0;
  el('hud-headstart-charges').textContent = h.headstartCharges;
  el('btn-headstart').classList.toggle('hidden', !h.canHeadstart);

  // Live 2–4 Player Versus Leaderboard HUD
  if (h.versus) {
    versusHud.classList.remove('hidden');
    el('vs-hud-rank').textContent = `第 ${h.versus.myRank} / ${h.versus.totalPlayers} 名`;
    el('vs-hud-timer').textContent = `⏱ ${h.versus.timeLeft}s`;
    const board = el('vs-hud-board');
    board.textContent = '';
    for (const row of h.versus.standings) {
      const div = document.createElement('div');
      div.className = `vs-board-row${row.isMe ? ' me' : ''}${row.alive ? '' : ' ko'}`;

      const left = document.createElement('div');
      left.className = 'vs-row-left';
      const dot = document.createElement('span');
      dot.className = 'vs-dot';
      dot.style.background = row.color;
      const name = document.createElement('span');
      name.className = 'vs-row-name';
      name.textContent = `#${row.rank} ${row.name}`;
      left.append(dot, name);

      const right = document.createElement('div');
      right.className = 'vs-row-right';
      const kg = document.createElement('span');
      kg.className = 'vs-row-kg';
      kg.textContent = row.alive ? `${row.weightKg}kg` : 'KO';
      const sc = document.createElement('strong');
      sc.textContent = row.score.toLocaleString();
      right.append(kg, sc);

      div.append(left, right);
      board.appendChild(div);
    }
  } else {
    versusHud.classList.add('hidden');
  }
}

// --- Render Game Over ---
function renderGameOver(stats, meta) {
  speedLines.classList.remove('active');
  versusHud.classList.add('hidden');
  const vsBanner = el('go-versus-banner');
  const vsStandings = el('go-versus-standings');
  const restartBtn = el('btn-go-restart');
  if (stats.versus) {
    const v = stats.versus;
    const medals = ['🥇', '🥈', '🥉', '🐾'];
    vsBanner.className = `go-versus-banner ${v.won ? 'win' : 'lose'}`;
    vsBanner.textContent = `${medals[Math.min(3, v.rank - 1)]} ${v.totalPlayers} 貓大亂鬥獲得第 ${v.rank} 名！獎勵 +${v.bonusFish} 🐟`;
    vsStandings.textContent = '';
    v.standings.forEach((p, idx) => {
      const row = document.createElement('div');
      row.className = `go-podium-row${p.isMe ? ' me' : ''}`;
      const left = document.createElement('span');
      left.textContent = `${medals[Math.min(3, idx)]} ${p.name}${p.isMe ? ' (你)' : ''}`;
      const right = document.createElement('span');
      right.textContent = `${p.score.toLocaleString()} 分・${p.distance}m${p.alive ? '' : ' (KO)'}`;
      row.append(left, right);
      vsStandings.appendChild(row);
    });
    vsStandings.classList.remove('hidden');
    restartBtn.textContent = '⚔️ 再戰一局';
  } else {
    vsBanner.className = 'go-versus-banner hidden';
    vsStandings.classList.add('hidden');
    restartBtn.textContent = '▶ 再跑一局 (Space)';
  }
  const rank = getRunRank(stats);
  el('go-rank-grade').textContent = rank.grade;
  el('go-rank-grade').style.background = rank.color;
  el('go-rank-title').textContent = rank.title;
  el('go-reason-title').textContent = stats.reasonTitle;
  el('go-reason-detail').textContent = stats.reasonDetail;
  el('go-score').textContent = stats.score.toLocaleString();
  el('go-dist').textContent = `${stats.distance.toLocaleString()} m`;
  el('go-fish').textContent = `+${stats.fish.toLocaleString()}`;
  el('go-cans').textContent = `${stats.cans} 個`;
  el('go-weight').textContent = `${stats.maxWeightKg.toFixed(1)} kg`;
  el('go-nearmiss').textContent = `${stats.nearMisses || 0} 次`;
  el('go-smashes').textContent = `${stats.smashes || 0} 個`;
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
  el('shop-headstart-count').textContent = save.data.headstartCharges || 0;
  el('btn-buy-headstart').disabled = save.data.fishbones < 60;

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

// --- Instantiate 3D Game & Online Multiplayer ---
const game = new OrangeCatGame(canvas, audio, save, {
  onHudUpdate: updateHud,
  onPopup: showPopup,
  onScreenFlash: triggerScreenFlash,
  onZoneChange: showZoneBanner,
  onGameOver: renderGameOver,
  onStateChange: (state) => {
    menuOverlay.classList.toggle('hidden', state !== 'MENU');
    hudOverlay.classList.toggle('hidden', state !== 'PLAYING');
    pauseModal.classList.toggle('hidden', state !== 'PAUSED');
    gameoverModal.classList.toggle('hidden', state !== 'GAMEOVER');
    if (state !== 'PLAYING') {
      speedLines.classList.remove('active');
      versusHud.classList.add('hidden');
    }
    if (state === 'MENU') refreshMenuStats();
  },
});

let lastPresetId = 'party4';
const mp = new MultiplayerManager({
  onStatus: (type, text, code) => {
    const bar = el('vs-status-bar');
    bar.textContent = text;
    bar.className = `vs-status-bar${type === 'connected' ? ' ok' : type === 'error' ? ' err' : ''}`;
    if (code && mp.isHost) {
      el('vs-room-code-display').textContent = code;
      el('vs-room-box').classList.remove('hidden');
    }
  },
  onRosterUpdate: (players, myId, isHost) => {
    const slotsEl = el('vs-lobby-slots');
    slotsEl.textContent = '';
    for (let i = 0; i < MAX_PLAYERS; i++) {
      const p = players[i];
      const slot = document.createElement('div');
      if (p) {
        const skin = SKINS.find((s) => s.id === p.skin) || SKINS[0];
        slot.className = `vs-slot${p.id === myId ? ' me' : ''}`;
        const ico = document.createElement('span');
        ico.className = 'vs-slot-ico';
        ico.textContent = skin.icon;
        const nm = document.createElement('span');
        nm.className = 'vs-slot-name';
        nm.textContent = p.name;
        const tag = document.createElement('span');
        tag.className = 'vs-slot-tag';
        tag.textContent = p.isHost ? '👑 房主' : p.id === myId ? '⭐ 你' : '✓ 就緒';
        slot.append(ico, nm, tag);
      } else {
        slot.className = 'vs-slot empty';
        const ico = document.createElement('span');
        ico.className = 'vs-slot-ico';
        ico.textContent = '🐾';
        const nm = document.createElement('span');
        nm.className = 'vs-slot-name';
        nm.textContent = `位置 P${i + 1}`;
        const tag = document.createElement('span');
        tag.className = 'vs-slot-tag';
        tag.textContent = '等待加入...';
        slot.append(ico, nm, tag);
      }
      slotsEl.appendChild(slot);
    }

    el('vs-lobby-ready').classList.remove('hidden');
    el('vs-fill-ai-wrap').classList.toggle('hidden', !isHost);
    const startBtn = el('btn-start-p2p');
    startBtn.disabled = !isHost;
    startBtn.textContent = isHost
      ? `🚀 開始大亂鬥！(目前 ${players.length}/${MAX_PLAYERS} 位真人)`
      : '⏳ 等待房主按下開始...';
    audio.playBuySuccess();
  },
  onMatchStart: (cfg) => {
    versusModal.classList.add('hidden');
    gameoverModal.classList.add('hidden');
    game.startVersusMatch(cfg);
  },
  onAttackReceived: (kind, fromName) => {
    game.receiveVersusAttack(kind, fromName);
  },
  onMatchEndByLastStanding: () => {
    game.handleLastCatStanding();
  },
  onDisconnect: (msg) => {
    el('vs-lobby-ready').classList.add('hidden');
    const bar = el('vs-status-bar');
    bar.textContent = msg;
    bar.className = 'vs-status-bar err';
    if (game.state === 'PLAYING' && game.versus.active && game.versus.mode === 'p2p') {
      game.finishVersusMatch(null, '房主已關閉房間', '連線中斷，已依目前名次結算獎勵！');
    }
  },
});
game.setMultiplayer(mp);

function renderVersusModal() {
  el('vs-nickname').value = save.getPlayerName();
  el('vs-wins-count').textContent = save.data.versusWins || 0;
  mp.setMyProfile(save.getPlayerName(), save.data.equippedSkin);

  const grid = el('ai-rivals-grid');
  grid.textContent = '';
  for (const preset of AI_PRESETS) {
    const card = document.createElement('div');
    card.className = 'ai-rival-card';

    const top = document.createElement('div');
    const icons = document.createElement('div');
    icons.className = 'skin-icon';
    icons.textContent = preset.rivals.map((r) => (SKINS.find((s) => s.id === r.skin) || SKINS[0]).icon).join(' ');
    const badge = document.createElement('span');
    badge.className = 'ai-rival-badge';
    badge.textContent = `${preset.badge} ・ 冠軍 +150 🐟`;
    const h4 = document.createElement('h4');
    h4.textContent = preset.name;
    const desc = document.createElement('p');
    desc.style.fontSize = '12px';
    desc.style.color = '#6b5344';
    desc.textContent = `對手：${preset.rivals.map((r) => r.name.replace(' (AI)', '')).join('、')}`;
    top.append(icons, badge, h4, desc);

    const btn = document.createElement('button');
    btn.className = 'btn-primary';
    btn.textContent = '⚔️ 4 貓開戰！';
    btn.addEventListener('click', () => {
      audio.playUiClick();
      lastPresetId = preset.id;
      mp.setMyProfile(save.getPlayerName(), save.data.equippedSkin);
      mp.startAIGrandPrix(preset.id);
    });
    card.append(top, btn);
    grid.appendChild(card);
  }
}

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
  if (game.versus.active) {
    if (game.versus.mode === 'ai') {
      mp.startAIGrandPrix(lastPresetId);
    } else if (game.versus.mode === 'p2p') {
      mp.rematch();
    }
    return;
  }
  game.startGame();
});

el('chk-fill-ai').addEventListener('change', (e) => {
  mp.setFillAI(e.target.checked);
});

el('btn-open-versus').addEventListener('click', () => {
  audio.playUiClick();
  renderVersusModal();
  versusModal.classList.remove('hidden');
});

el('vs-nickname').addEventListener('input', (e) => {
  save.setPlayerName(e.target.value);
  mp.setMyProfile(save.getPlayerName(), save.data.equippedSkin);
});

el('btn-create-room').addEventListener('click', () => {
  audio.playUiClick();
  mp.setMyProfile(save.getPlayerName(), save.data.equippedSkin);
  mp.createRoom();
});

el('btn-join-room').addEventListener('click', () => {
  audio.playUiClick();
  mp.setMyProfile(save.getPlayerName(), save.data.equippedSkin);
  mp.joinRoom(el('vs-join-input').value);
});

el('btn-copy-invite').addEventListener('click', async () => {
  const code = mp.roomCode;
  if (!code) return;
  const url = `${location.origin}${location.pathname}?room=${code}`;
  try {
    await navigator.clipboard.writeText(url);
    el('btn-copy-invite').textContent = '✅ 已複製連結！';
    setTimeout(() => { el('btn-copy-invite').textContent = '🔗 複製邀請連結'; }, 2000);
  } catch {
    el('vs-status-bar').textContent = `邀請連結：${url}`;
  }
  audio.playUiClick();
});

el('btn-start-p2p').addEventListener('click', () => {
  audio.playUiClick();
  mp.startP2PMatch();
});

document.querySelectorAll('.vs-tab-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    audio.playUiClick();
    document.querySelectorAll('.vs-tab-btn').forEach((b) => b.classList.remove('active'));
    document.querySelectorAll('.vs-tab-pane').forEach((p) => p.classList.remove('active'));
    btn.classList.add('active');
    el(`vstab-${btn.dataset.vstab}`).classList.add('active');
  });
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

el('btn-headstart').addEventListener('click', () => {
  game.activateHeadstart();
});

// Interactive Menu Chonk Preview toggle
let chonkPreviewOn = false;
el('btn-chonk-preview').addEventListener('click', () => {
  chonkPreviewOn = !chonkPreviewOn;
  game.setMenuChonkPreview(chonkPreviewOn);
  const btn = el('btn-chonk-preview');
  btn.classList.toggle('active', chonkPreviewOn);
  btn.textContent = chonkPreviewOn ? '✨ 變回瘦橘預覽' : '🥫 預覽變胖模式';
});

// Optional on-screen touch pad toggle & button bindings
el('btn-touchpad').addEventListener('click', () => {
  save.data.showTouchPad = !save.data.showTouchPad;
  save.save();
  refreshMenuStats();
  audio.playUiClick();
});

el('tp-left').addEventListener('pointerdown', (e) => { e.preventDefault(); game.moveLane(-1); });
el('tp-right').addEventListener('pointerdown', (e) => { e.preventDefault(); game.moveLane(1); });
el('tp-up').addEventListener('pointerdown', (e) => { e.preventDefault(); game.jump(); });
el('tp-down').addEventListener('pointerdown', (e) => { e.preventDefault(); game.rollOrFastDrop(); });

el('btn-buy-headstart').addEventListener('click', () => {
  if (save.buyHeadstartCharge(60)) {
    audio.playBuySuccess();
    renderShop();
    refreshMenuStats();
  }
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

[shopModal, missionsModal, guideModal, versusModal].forEach((m) => {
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

// Initial render + check ?room=XXXX invite link!
refreshMenuStats();
renderGuide();
const urlRoom = new URLSearchParams(location.search).get('room');
if (urlRoom) {
  renderVersusModal();
  versusModal.classList.remove('hidden');
  document.querySelectorAll('.vs-tab-btn').forEach((b) => b.classList.toggle('active', b.dataset.vstab === 'p2p'));
  document.querySelectorAll('.vs-tab-pane').forEach((p) => p.classList.toggle('active', p.id === 'vstab-p2p'));
  el('vs-join-input').value = urlRoom;
}
