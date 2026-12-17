// Real-time 2–4 Player Serverless P2P Multiplayer (PeerJS Host-Star) + 4-Cat AI Grand Prix Engine

import { LANES } from './config.js';

const PEER_PREFIX = 'chonkdash-cat-';
export const MAX_PLAYERS = 4;

export const RIVAL_HALO_COLORS = [0x38bdf8, 0xc084fc, 0xf43f5e];
export const RIVAL_HALO_HEX = ['#38bdf8', '#c084fc', '#f43f5e'];

export const AI_PRESETS = [
  {
    id: 'party4',
    name: '四貓大亂鬥・輕鬆派對',
    badge: '4人混戰・輕鬆',
    count: 3,
    speedFactor: 0.91,
    mistakeChance: 0.0020,
    attackInterval: 10.5,
    rivals: [
      { name: '壽司小橘 (AI)', skin: 'sushi' },
      { name: '墨鏡暖橘 (AI)', skin: 'cool' },
      { name: '魔法胖橘 (AI)', skin: 'wizard' },
    ],
  },
  {
    id: 'street4',
    name: '四貓大亂鬥・街頭激戰',
    badge: '4人混戰・標準',
    count: 3,
    speedFactor: 1.0,
    mistakeChance: 0.0011,
    attackInterval: 8.5,
    rivals: [
      { name: '街頭大佬橘 (AI)', skin: 'cool' },
      { name: '法師喵星人 (AI)', skin: 'wizard' },
      { name: '太空奶油橘 (AI)', skin: 'astro' },
    ],
  },
  {
    id: 'royal4',
    name: '四貓大亂鬥・橘王爭霸',
    badge: '4人混戰・高手',
    count: 3,
    speedFactor: 1.08,
    mistakeChance: 0.0005,
    attackInterval: 7.0,
    rivals: [
      { name: '傳說橘貓王 (AI)', skin: 'king' },
      { name: '星際太空橘 (AI)', skin: 'astro' },
      { name: '極速壽司橘 (AI)', skin: 'sushi' },
    ],
  },
];

const AI_FILL_POOL = [
  { name: '壽司小橘 (AI)', skin: 'sushi' },
  { name: '墨鏡大佬橘 (AI)', skin: 'cool' },
  { name: '魔法胖橘 (AI)', skin: 'wizard' },
  { name: '太空奶油橘 (AI)', skin: 'astro' },
];

function createPlayerEntry(id, name, skin, isAI = false, isHost = false) {
  return {
    id,
    name: String(name || '橘貓跑者').slice(0, 14),
    skin: skin || 'classic',
    isAI,
    isHost,
    x: 0,
    y: 0,
    distance: 0,
    score: 0,
    fatness: 14,
    isRolling: false,
    isFlying: false,
    alive: true,
    koReason: '',
  };
}

export class MultiplayerManager {
  constructor(callbacks) {
    // callbacks: { onStatus, onRosterUpdate, onMatchStart, onAttackReceived, onMatchEndByLastStanding, onDisconnect }
    this.cb = callbacks;
    this.mode = 'none'; // 'none' | 'p2p' | 'ai'
    this.isHost = false;
    this.roomCode = null;
    this.myId = 'p0';
    this.peer = null;
    this.hostConn = null; // Guest -> Host connection
    this.guestConns = new Map(); // Host: playerId -> DataConnection
    this.nextGuestIdx = 1;

    this.myProfile = { name: '橘貓跑者', skin: 'classic' };
    this.players = []; // Up to 4 player state objects (including me!)
    this.aiControllers = new Map(); // playerId -> AI sim state
    this.aiDifficulty = { speedFactor: 0.98, mistakeChance: 0.0012, attackInterval: 9.0 };
    this.syncAccum = 0;
    this.fillAI = true;
    this.lastMatchArgs = null;
  }

  setMyProfile(name, skin) {
    this.myProfile = { name: String(name || '橘貓跑者').slice(0, 14), skin: skin || 'classic' };
    const me = this.getMe();
    if (me) {
      me.name = this.myProfile.name;
      me.skin = this.myProfile.skin;
      if (this.mode === 'p2p') {
        if (this.isHost) this.broadcastRoster();
        else this.sendToHost({ type: 'hello', profile: this.myProfile });
      }
    }
  }

  setFillAI(enabled) {
    this.fillAI = !!enabled;
  }

  getMe() {
    return this.players.find((p) => p.id === this.myId) || null;
  }

  getOpponents() {
    return this.players.filter((p) => p.id !== this.myId);
  }

  getSortedStandings() {
    return [...this.players].sort((a, b) => {
      if (a.alive !== b.alive) return a.alive ? -1 : 1;
      if (b.score !== a.score) return b.score - a.score;
      return b.distance - a.distance;
    });
  }

  getMyRank() {
    const sorted = this.getSortedStandings();
    const idx = sorted.findIndex((p) => p.id === this.myId);
    return idx >= 0 ? idx + 1 : 1;
  }

  // --- P2P HOST (UP TO 4 PLAYERS) ---
  createRoom() {
    this.disconnect();
    if (typeof window.Peer === 'undefined') {
      this.cb.onStatus?.('error', '連線模組載入失敗，請重新整理頁面。');
      return;
    }
    this.mode = 'p2p';
    this.isHost = true;
    this.myId = 'p0';
    this.nextGuestIdx = 1;
    const code = String(Math.floor(1000 + Math.random() * 9000));
    this.roomCode = code;
    this.players = [createPlayerEntry('p0', this.myProfile.name, this.myProfile.skin, false, true)];
    this.cb.onStatus?.('connecting', '正在建立 4 人線上對戰房間...');

    try {
      this.peer = new window.Peer(PEER_PREFIX + code, {
        debug: 0,
        config: {
          iceServers: [
            { urls: 'stun:stun.l.google.com:19302' },
            { urls: 'stun:stun1.l.google.com:19302' },
          ],
        },
      });
    } catch {
      this.cb.onStatus?.('error', '無法初始化連線，請改用 AI 4 人大亂鬥。');
      return;
    }

    this.peer.on('open', () => {
      this.cb.onStatus?.('waiting', `房間已建立！房號：${code}（目前 1/${MAX_PLAYERS} 人，等待好友加入...）`, code);
      this.cb.onRosterUpdate?.(this.players, this.myId, true);
    });

    this.peer.on('connection', (conn) => {
      const humanCount = this.players.filter((p) => !p.isAI).length;
      if (humanCount >= MAX_PLAYERS) {
        conn.on('open', () => {
          conn.send({ type: 'full' });
          setTimeout(() => conn.close(), 150);
        });
        return;
      }
      const pid = `p${this.nextGuestIdx++}`;
      this.guestConns.set(pid, conn);
      const guest = createPlayerEntry(pid, `橘貓好友#${this.guestConns.size}`, 'cool', false, false);
      this.players.push(guest);

      conn.on('open', () => {
        conn.send({ type: 'welcome', yourId: pid, roomCode: this.roomCode });
        this.broadcastRoster();
      });

      conn.on('data', (msg) => this.handleHostReceive(pid, msg));

      conn.on('close', () => {
        this.guestConns.delete(pid);
        const target = this.players.find((p) => p.id === pid);
        if (target) {
          target.alive = false;
          target.koReason = '斷線離開';
        }
        // Remove disconnected guests cleanly if still in lobby
        this.players = this.players.filter((p) => p.id !== pid);
        this.broadcastRoster();
      });
    });

    this.peer.on('error', (err) => {
      const msg =
        err.type === 'unavailable-id'
          ? '房號剛好重複，請再點一次建立房間！'
          : '無法連上 P2P 信令伺服器（可能受網路防火牆限制），建議試試 AI 4 人大亂鬥！';
      this.cb.onStatus?.('error', msg);
    });
  }

  // --- P2P GUEST JOIN ---
  joinRoom(rawCode) {
    const code = String(rawCode || '').replace(/\D/g, '').slice(0, 6);
    if (code.length < 4) {
      this.cb.onStatus?.('error', '請輸入 4 位數房號！');
      return;
    }
    this.disconnect();
    if (typeof window.Peer === 'undefined') {
      this.cb.onStatus?.('error', '連線模組載入失敗，請重新整理頁面。');
      return;
    }
    this.mode = 'p2p';
    this.isHost = false;
    this.roomCode = code;
    this.cb.onStatus?.('connecting', `正在連線至房間 ${code}...`);

    try {
      this.peer = new window.Peer({
        debug: 0,
        config: {
          iceServers: [
            { urls: 'stun:stun.l.google.com:19302' },
            { urls: 'stun:stun1.l.google.com:19302' },
          ],
        },
      });
    } catch {
      this.cb.onStatus?.('error', '無法初始化連線，請檢查網路。');
      return;
    }

    this.peer.on('open', () => {
      const conn = this.peer.connect(PEER_PREFIX + code, { reliable: true });
      this.hostConn = conn;

      conn.on('open', () => {
        this.sendToHost({ type: 'hello', profile: this.myProfile });
        this.cb.onStatus?.('connected', `已加入房間 ${code}！等待房主開始對戰...`, code);
      });

      conn.on('data', (msg) => this.handleGuestReceive(msg));

      conn.on('close', () => {
        if (this.mode === 'p2p') {
          this.cb.onDisconnect?.('與房主斷開連線');
        }
      });
    });

    this.peer.on('error', (err) => {
      const msg =
        err.type === 'peer-unavailable'
          ? `找不到房間 ${code}，請確認房主已開啟房間！`
          : '連線逾時或失敗，請確認房號並重試。';
      this.cb.onStatus?.('error', msg);
    });
  }

  handleHostReceive(fromId, msg) {
    if (!msg || typeof msg !== 'object') return;
    const p = this.players.find((x) => x.id === fromId);
    if (msg.type === 'hello' && p) {
      p.name = String(msg.profile?.name || p.name).slice(0, 14);
      p.skin = msg.profile?.skin || p.skin;
      this.broadcastRoster();
    } else if (msg.type === 'state' && p) {
      p.x = msg.x ?? p.x;
      p.y = msg.y ?? p.y;
      p.distance = msg.dist ?? p.distance;
      p.score = msg.score ?? p.score;
      p.fatness = msg.fatness ?? p.fatness;
      p.isRolling = !!msg.rolling;
      p.isFlying = !!msg.flying;
    } else if (msg.type === 'attack' && p) {
      this.routeAttackFrom(fromId, p.name, msg.kind);
    } else if (msg.type === 'ko' && p) {
      p.alive = false;
      p.score = msg.score ?? p.score;
      p.distance = msg.dist ?? p.distance;
      p.koReason = msg.reason || '出局';
      this.broadcastSnapshot();
      this.checkLastCatStanding();
    }
  }

  handleGuestReceive(msg) {
    if (!msg || typeof msg !== 'object') return;
    if (msg.type === 'full') {
      this.cb.onStatus?.('error', '房間已滿（最多 4 人）！');
      this.disconnect();
    } else if (msg.type === 'welcome') {
      this.myId = msg.yourId;
      this.sendToHost({ type: 'hello', profile: this.myProfile });
    } else if (msg.type === 'roster') {
      this.players = msg.players || [];
      this.cb.onRosterUpdate?.(this.players, this.myId, false);
      const count = this.players.filter((p) => !p.isAI).length;
      this.cb.onStatus?.('connected', `已連線！房間人數 ${count}/${MAX_PLAYERS}，等待房主開戰！`, this.roomCode);
    } else if (msg.type === 'start') {
      this.players = msg.players || this.players;
      this.cb.onMatchStart?.({
        mode: 'p2p',
        seed: msg.seed,
        duration: msg.duration || 75,
        players: this.players,
        myId: this.myId,
      });
    } else if (msg.type === 'snapshot') {
      const incoming = msg.players || [];
      for (const inc of incoming) {
        if (inc.id === this.myId) continue;
        const local = this.players.find((p) => p.id === inc.id);
        if (local) {
          Object.assign(local, inc);
        }
      }
      this.checkLastCatStanding();
    } else if (msg.type === 'attack') {
      this.cb.onAttackReceived?.(msg.kind, msg.fromName || '對手');
    }
  }

  broadcastRoster() {
    // Strip transient AI placeholders while waiting in lobby
    const humans = this.players.filter((p) => !p.isAI);
    this.players = humans;
    const payload = { type: 'roster', players: humans };
    for (const conn of this.guestConns.values()) {
      if (conn.open) conn.send(payload);
    }
    this.cb.onRosterUpdate?.(this.players, this.myId, true);
    this.cb.onStatus?.(
      humans.length >= 2 ? 'connected' : 'waiting',
      `房間 ${this.roomCode}：目前 ${humans.length}/${MAX_PLAYERS} 位玩家連線中！`,
      this.roomCode
    );
  }

  broadcastSnapshot() {
    if (!this.isHost || this.mode !== 'p2p') return;
    const payload = {
      type: 'snapshot',
      players: this.players.map((p) => ({
        id: p.id,
        x: Number(p.x.toFixed(2)),
        y: Number(p.y.toFixed(2)),
        distance: Math.floor(p.distance),
        score: Math.floor(p.score),
        fatness: Math.round(p.fatness),
        isRolling: p.isRolling,
        isFlying: p.isFlying,
        alive: p.alive,
        koReason: p.koReason,
      })),
    };
    for (const conn of this.guestConns.values()) {
      if (conn.open) {
        try { conn.send(payload); } catch {}
      }
    }
  }

  sendToHost(payload) {
    if (this.hostConn && this.hostConn.open) {
      try { this.hostConn.send(payload); } catch {}
    }
  }

  // --- START P2P MATCH (2–4 PLAYERS, OPTIONALLY BACKFILLED WITH AI TO 4) ---
  startP2PMatch() {
    if (this.mode !== 'p2p' || !this.isHost) return;
    // Keep only humans first, reset everyone
    const humans = this.players.filter((p) => !p.isAI);
    if (humans.length < 2 && !this.fillAI) {
      this.cb.onStatus?.('error', '至少需要 2 位玩家（或勾選「空位自動補滿 AI」）才能開戰！');
      return;
    }

    this.players = humans.map((p) => createPlayerEntry(p.id, p.name, p.skin, false, p.isHost));
    this.aiControllers.clear();

    // Optionally fill empty slots up to 4 cats with AI!
    if (this.fillAI) {
      let aiIdx = 0;
      while (this.players.length < MAX_PLAYERS) {
        const pick = AI_FILL_POOL[aiIdx % AI_FILL_POOL.length];
        const aiId = `ai_${aiIdx++}`;
        const aiPlayer = createPlayerEntry(aiId, pick.name, pick.skin, true, false);
        aiPlayer.x = LANES[aiIdx % 3];
        this.players.push(aiPlayer);
        this.aiControllers.set(aiId, this.createAISimState(aiIdx % 3, 9.0));
      }
    }

    this.aiDifficulty = { speedFactor: 0.98, mistakeChance: 0.0011, attackInterval: 9.0 };
    const seed = Math.floor(Math.random() * 2147483640) + 1;
    const duration = 75;
    const startMsg = { type: 'start', seed, duration, players: this.players };
    for (const conn of this.guestConns.values()) {
      if (conn.open) conn.send(startMsg);
    }

    this.lastMatchArgs = { type: 'p2p' };
    this.cb.onMatchStart?.({
      mode: 'p2p',
      seed,
      duration,
      players: this.players,
      myId: this.myId,
    });
  }

  // --- INSTANT 4-PLAYER AI GRAND PRIX ---
  startAIGrandPrix(presetId = 'party4') {
    this.disconnect();
    this.mode = 'ai';
    this.isHost = true;
    this.myId = 'p0';
    const preset = AI_PRESETS.find((p) => p.id === presetId) || AI_PRESETS[0];
    this.aiDifficulty = {
      speedFactor: preset.speedFactor,
      mistakeChance: preset.mistakeChance,
      attackInterval: preset.attackInterval,
    };

    this.players = [createPlayerEntry('p0', this.myProfile.name, this.myProfile.skin, false, true)];
    this.aiControllers.clear();

    preset.rivals.forEach((r, idx) => {
      const id = `ai_${idx}`;
      const lane = idx % 3;
      const aiP = createPlayerEntry(id, r.name, r.skin, true, false);
      aiP.x = LANES[lane];
      this.players.push(aiP);
      this.aiControllers.set(id, this.createAISimState(lane, preset.attackInterval + idx * 2.2));
    });

    const seed = Math.floor(Math.random() * 2147483640) + 1;
    this.lastMatchArgs = { type: 'ai', presetId: preset.id };
    this.cb.onMatchStart?.({
      mode: 'ai',
      presetId: preset.id,
      seed,
      duration: 75,
      players: this.players,
      myId: this.myId,
    });
  }

  rematch() {
    if (this.lastMatchArgs?.type === 'ai') {
      this.startAIGrandPrix(this.lastMatchArgs.presetId);
    } else if (this.mode === 'p2p' && this.isHost) {
      this.startP2PMatch();
    }
  }

  createAISimState(startLane, firstAttackDelay) {
    return {
      laneIdx: startLane,
      laneTimer: 1.0 + Math.random() * 1.4,
      jumpTimer: 1.8 + Math.random() * 2.4,
      rollTimer: 0,
      velY: 0,
      attackTimer: firstAttackDelay + Math.random() * 3.5,
      canTimer: 4.5 + Math.random() * 5,
      dietTimer: 9.0 + Math.random() * 6,
      skillJitter: 0.94 + Math.random() * 0.12, // Each AI cat has unique pace!
    };
  }

  // Target the current #1 leader (or #2 if the attacker IS #1!) — Mario Kart excitement!
  pickAttackTarget(fromId) {
    const aliveOthers = this.getSortedStandings().filter((p) => p.alive && p.id !== fromId);
    return aliveOthers.length > 0 ? aliveOthers[0] : null;
  }

  routeAttackFrom(fromId, fromName, kind) {
    const target = this.pickAttackTarget(fromId);
    if (!target) return null;

    if (target.id === this.myId) {
      this.cb.onAttackReceived?.(kind, fromName);
    } else if (target.isAI) {
      if (kind === 'can') target.fatness = Math.min(98, target.fatness + 15);
      else target.distance = Math.max(0, target.distance - 2.6);
    } else if (this.isHost) {
      const conn = this.guestConns.get(target.id);
      if (conn && conn.open) {
        conn.send({ type: 'attack', kind, fromName });
      }
    }
    return target;
  }

  sendAttack(kind) {
    const me = this.getMe();
    if (!me) return null;
    if (this.isHost) {
      return this.routeAttackFrom(this.myId, me.name, kind);
    }
    this.sendToHost({ type: 'attack', kind });
    return this.pickAttackTarget(this.myId);
  }

  sendKO(score, distance, reason) {
    const me = this.getMe();
    if (me) {
      me.alive = false;
      me.score = Math.floor(score);
      me.distance = Math.floor(distance);
      me.koReason = reason;
    }
    if (this.mode === 'p2p') {
      if (this.isHost) this.broadcastSnapshot();
      else this.sendToHost({ type: 'ko', score: Math.floor(score), dist: Math.floor(distance), reason });
    }
  }

  checkLastCatStanding() {
    const alive = this.players.filter((p) => p.alive);
    const me = this.getMe();
    if (alive.length <= 1 && me && me.alive && this.players.length >= 2) {
      this.cb.onMatchEndByLastStanding?.(this.getSortedStandings());
    }
  }

  sendMyState(dt, myState) {
    const me = this.getMe();
    if (me && me.alive) {
      me.x = myState.x;
      me.y = myState.y;
      me.distance = myState.distance;
      me.score = myState.score;
      me.fatness = myState.fatness;
      me.isRolling = myState.isRolling;
      me.isFlying = myState.isFlying;
    }

    // Host simulates any AI cats in the room (works for both 4P AI Grand Prix & P2P Fill-AI!)
    if (this.isHost && this.aiControllers.size > 0) {
      this.updateAllAIs(dt, myState);
    }

    if (this.mode === 'p2p') {
      this.syncAccum += dt;
      if (this.syncAccum >= 0.05) {
        this.syncAccum = 0;
        if (this.isHost) {
          this.broadcastSnapshot();
        } else {
          this.sendToHost({
            type: 'state',
            x: Number(myState.x.toFixed(2)),
            y: Number(myState.y.toFixed(2)),
            dist: Math.floor(myState.distance),
            score: Math.floor(myState.score),
            fatness: Math.round(myState.fatness),
            rolling: myState.isRolling,
            flying: myState.isFlying,
          });
        }
      }
    }
  }

  updateAllAIs(dt, playerState) {
    const cfg = this.aiDifficulty;
    let anyKO = false;

    for (const [id, ai] of this.aiControllers.entries()) {
      const opp = this.players.find((p) => p.id === id);
      if (!opp || !opp.alive) continue;

      const distDiff = playerState.distance - opp.distance;
      const rubberBand = Math.max(0.84, Math.min(1.18, 1 + distDiff * 0.0075));
      const fatPenalty = 1 - (opp.fatness / 100) * 0.26;
      const aiSpeed = Math.max(11, playerState.baseSpeed * cfg.speedFactor * ai.skillJitter * fatPenalty * rubberBand);

      opp.distance += aiSpeed * 0.45 * dt;
      opp.score += aiSpeed * (0.74 + (cfg.speedFactor - 0.9) * 0.55) * ai.skillJitter * dt * (playerState.baseMult || 1);

      opp.fatness = Math.max(8, opp.fatness - 1.8 * dt);
      ai.canTimer -= dt;
      if (ai.canTimer <= 0) {
        ai.canTimer = 5 + Math.random() * 5.5;
        opp.fatness = Math.min(94, opp.fatness + 16);
        opp.score += 150;
      }
      ai.dietTimer -= dt;
      if (ai.dietTimer <= 0) {
        ai.dietTimer = 9 + Math.random() * 6;
        opp.fatness = Math.max(10, opp.fatness - 25);
      }

      ai.laneTimer -= dt;
      if (ai.laneTimer <= 0) {
        ai.laneTimer = 1.0 + Math.random() * 1.7;
        ai.laneIdx = Math.floor(Math.random() * 3);
      }
      opp.x += (LANES[ai.laneIdx] - opp.x) * Math.min(1, dt * 10);

      ai.jumpTimer -= dt;
      if (ai.jumpTimer <= 0 && opp.y <= 0.05) {
        ai.jumpTimer = 1.9 + Math.random() * 2.5;
        if (Math.random() < 0.68) ai.velY = 18.5;
        else ai.rollTimer = 0.65;
      }
      if (ai.rollTimer > 0) ai.rollTimer = Math.max(0, ai.rollTimer - dt);
      opp.isRolling = ai.rollTimer > 0;

      ai.velY += -54 * dt;
      opp.y += ai.velY * dt;
      if (opp.y <= 0) {
        opp.y = 0;
        ai.velY = 0;
      }

      ai.attackTimer -= dt;
      if (ai.attackTimer <= 0) {
        ai.attackTimer = cfg.attackInterval + Math.random() * 5.5;
        const kind = Math.random() < 0.72 ? 'can' : 'soap';
        this.routeAttackFrom(opp.id, opp.name, kind);
      }

      // Chance AI trips after 22s so Last-Cat-Standing climaxes happen naturally!
      if (playerState.elapsed > 22 && Math.random() < cfg.mistakeChance * (1 + opp.fatness / 85) * (dt * 60)) {
        opp.alive = false;
        opp.koReason = opp.fatness >= 70 ? '吃太胖被洗澡哥抓走' : '撞上貨車出局';
        anyKO = true;
      }
    }

    if (anyKO) {
      this.checkLastCatStanding();
    }
  }

  disconnect() {
    this.mode = 'none';
    this.roomCode = null;
    this.aiControllers.clear();
    this.players = [];
    if (this.hostConn) {
      try { this.hostConn.close(); } catch {}
      this.hostConn = null;
    }
    for (const c of this.guestConns.values()) {
      try { c.close(); } catch {}
    }
    this.guestConns.clear();
    if (this.peer) {
      try { this.peer.destroy(); } catch {}
      this.peer = null;
    }
  }
}
