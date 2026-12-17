// Real-time Serverless P2P Multiplayer (PeerJS WebRTC) + Smart AI Rival Versus Engine

import { LANES, SKINS } from './config.js';

const PEER_PREFIX = 'chonkdash-cat-';

export const AI_RIVALS = [
  {
    id: 'easy',
    name: '貪吃小橘 (AI)',
    badge: '輕鬆',
    skin: 'sushi',
    speedFactor: 0.90,
    mistakeChance: 0.0022,
    attackInterval: 11,
    reward: 65,
  },
  {
    id: 'normal',
    name: '街頭大佬橘 (AI)',
    badge: '標準',
    skin: 'cool',
    speedFactor: 1.0,
    mistakeChance: 0.0011,
    attackInterval: 8.5,
    reward: 100,
  },
  {
    id: 'hard',
    name: '傳說橘貓王 (AI)',
    badge: '高手',
    skin: 'king',
    speedFactor: 1.09,
    mistakeChance: 0.00045,
    attackInterval: 6.8,
    reward: 150,
  },
];

export class MultiplayerManager {
  constructor(callbacks) {
    // callbacks: { onStatus, onConnected, onMatchStart, onOpponentState, onAttackReceived, onOpponentKO, onDisconnect }
    this.cb = callbacks;
    this.mode = 'none'; // 'none' | 'p2p' | 'ai'
    this.isHost = false;
    this.roomCode = null;
    this.peer = null;
    this.conn = null;
    this.myProfile = { name: '橘貓跑者', skin: 'classic' };
    this.opponent = {
      name: '神秘對手',
      skin: 'cool',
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

    // AI Rival simulation state
    this.aiConfig = null;
    this.aiState = null;
    this.syncAccum = 0;
  }

  setMyProfile(name, skin) {
    this.myProfile = { name: name || '橘貓跑者', skin: skin || 'classic' };
    if (this.conn && this.conn.open) {
      this.send({ type: 'hello', profile: this.myProfile });
    }
  }

  isActive() {
    return this.mode === 'p2p' || this.mode === 'ai';
  }

  // --- P2P ROOM HOSTING ---
  createRoom() {
    this.disconnect();
    if (typeof window.Peer === 'undefined') {
      this.cb.onStatus?.('error', '連線模組載入失敗，請重新整理頁面。');
      return;
    }
    this.mode = 'p2p';
    this.isHost = true;
    const code = String(Math.floor(1000 + Math.random() * 9000));
    this.roomCode = code;
    this.cb.onStatus?.('connecting', '正在建立線上對戰房間...');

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
    } catch (err) {
      this.cb.onStatus?.('error', '無法初始化連線，請改用 AI 急速配對。');
      return;
    }

    this.peer.on('open', () => {
      this.cb.onStatus?.('waiting', `房間已建立！房號：${code}（等待對手加入...）`, code);
    });

    this.peer.on('connection', (conn) => {
      if (this.conn && this.conn.open) {
        conn.close();
        return;
      }
      this.attachConnection(conn);
    });

    this.peer.on('error', (err) => {
      const msg =
        err.type === 'unavailable-id'
          ? '房號剛好重複，請再點一次建立房間！'
          : '無法連上 P2P 信令伺服器（可能受網路防火牆限制），建議試試 AI 急速配對！';
      this.cb.onStatus?.('error', msg);
    });
  }

  // --- P2P ROOM JOINING ---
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
      this.attachConnection(conn);
    });

    this.peer.on('error', (err) => {
      const msg =
        err.type === 'peer-unavailable'
          ? `找不到房間 ${code}，請確認房主已開啟房間！`
          : '連線逾時或失敗，請確認房號並重試。';
      this.cb.onStatus?.('error', msg);
    });
  }

  attachConnection(conn) {
    this.conn = conn;
    conn.on('open', () => {
      this.send({ type: 'hello', profile: this.myProfile });
      this.cb.onStatus?.('connected', '已成功連線！準備開戰！', this.roomCode);
    });

    conn.on('data', (msg) => {
      if (!msg || typeof msg !== 'object') return;
      if (msg.type === 'hello') {
        this.opponent.name = String(msg.profile?.name || '神秘橘貓').slice(0, 14);
        this.opponent.skin = msg.profile?.skin || 'classic';
        this.cb.onConnected?.(this.opponent, this.isHost);
      } else if (msg.type === 'start') {
        this.resetOpponentRun();
        this.cb.onMatchStart?.({
          mode: 'p2p',
          seed: msg.seed,
          duration: msg.duration || 75,
          opponent: this.opponent,
        });
      } else if (msg.type === 'state') {
        this.opponent.x = msg.x ?? 0;
        this.opponent.y = msg.y ?? 0;
        this.opponent.distance = msg.dist ?? 0;
        this.opponent.score = msg.score ?? 0;
        this.opponent.fatness = msg.fatness ?? 14;
        this.opponent.isRolling = !!msg.rolling;
        this.opponent.isFlying = !!msg.flying;
        this.opponent.alive = msg.alive !== false;
        this.cb.onOpponentState?.(this.opponent);
      } else if (msg.type === 'attack') {
        this.cb.onAttackReceived?.(msg.kind, this.opponent.name);
      } else if (msg.type === 'ko') {
        this.opponent.alive = false;
        this.opponent.score = msg.score ?? this.opponent.score;
        this.opponent.distance = msg.dist ?? this.opponent.distance;
        this.opponent.koReason = msg.reason || '撞上障礙出局';
        this.cb.onOpponentKO?.(this.opponent);
      } else if (msg.type === 'rematch_req') {
        if (this.isHost) {
          this.startP2PMatch();
        }
      }
    });

    conn.on('close', () => {
      if (this.mode === 'p2p') {
        this.cb.onDisconnect?.('對手已離開房間');
      }
    });
  }

  startP2PMatch() {
    if (this.mode !== 'p2p' || !this.conn || !this.conn.open) return;
    if (!this.isHost) {
      this.send({ type: 'rematch_req' });
      return;
    }
    const seed = Math.floor(Math.random() * 2147483640) + 1;
    const duration = 75;
    this.resetOpponentRun();
    this.send({ type: 'start', seed, duration });
    this.cb.onMatchStart?.({
      mode: 'p2p',
      seed,
      duration,
      opponent: this.opponent,
    });
  }

  // --- INSTANT AI RIVAL MATCH ---
  startAIMatch(rivalId = 'normal') {
    this.disconnect();
    this.mode = 'ai';
    this.isHost = true;
    const cfg = AI_RIVALS.find((r) => r.id === rivalId) || AI_RIVALS[1];
    this.aiConfig = cfg;
    const randomSkins = SKINS.map((s) => s.id);
    this.opponent = {
      name: cfg.name,
      skin: cfg.skin || randomSkins[Math.floor(Math.random() * randomSkins.length)],
      x: LANES[2],
      y: 0,
      distance: 0,
      score: 0,
      fatness: 14,
      isRolling: false,
      isFlying: false,
      alive: true,
      koReason: '',
    };
    this.aiState = {
      laneIdx: 2,
      laneTimer: 1.4,
      jumpTimer: 2.2,
      rollTimer: 0,
      velY: 0,
      attackTimer: cfg.attackInterval,
      canTimer: 5.5,
      dietTimer: 10.5,
    };
    const seed = Math.floor(Math.random() * 2147483640) + 1;
    this.cb.onMatchStart?.({
      mode: 'ai',
      rivalId: cfg.id,
      seed,
      duration: 75,
      opponent: this.opponent,
    });
  }

  resetOpponentRun() {
    this.opponent.x = 0;
    this.opponent.y = 0;
    this.opponent.distance = 0;
    this.opponent.score = 0;
    this.opponent.fatness = 14;
    this.opponent.isRolling = false;
    this.opponent.isFlying = false;
    this.opponent.alive = true;
    this.opponent.koReason = '';
  }

  send(payload) {
    if (this.mode === 'p2p' && this.conn && this.conn.open) {
      try {
        this.conn.send(payload);
      } catch {
        // Ignore transient channel errors
      }
    }
  }

  sendMyState(dt, myState) {
    if (this.mode === 'p2p') {
      this.syncAccum += dt;
      if (this.syncAccum >= 0.05) {
        this.syncAccum = 0;
        this.send({
          type: 'state',
          x: Number(myState.x.toFixed(2)),
          y: Number(myState.y.toFixed(2)),
          dist: Math.floor(myState.distance),
          score: Math.floor(myState.score),
          fatness: Math.round(myState.fatness),
          rolling: myState.isRolling,
          flying: myState.isFlying,
          alive: true,
        });
      }
    } else if (this.mode === 'ai' && this.opponent.alive) {
      this.updateAIRival(dt, myState);
    }
  }

  sendAttack(kind) {
    if (this.mode === 'p2p') {
      this.send({ type: 'attack', kind });
    } else if (this.mode === 'ai' && this.opponent.alive) {
      // AI visibly receives your attack (gets fatter and slows slightly!)
      if (kind === 'can') {
        this.opponent.fatness = Math.min(98, this.opponent.fatness + 15);
      } else if (kind === 'soap') {
        this.opponent.distance = Math.max(0, this.opponent.distance - 2.5);
      }
    }
  }

  sendKO(score, distance, reason) {
    if (this.mode === 'p2p') {
      this.send({ type: 'ko', score: Math.floor(score), dist: Math.floor(distance), reason });
    }
  }

  updateAIRival(dt, playerState) {
    const cfg = this.aiConfig;
    const ai = this.aiState;
    const opp = this.opponent;

    // Gentle rubber-banding so the AI stays visibly exciting near the player!
    const distDiff = playerState.distance - opp.distance; // positive = player ahead
    const rubberBand = Math.max(0.86, Math.min(1.16, 1 + distDiff * 0.008));
    const fatPenalty = 1 - (opp.fatness / 100) * 0.28;
    const aiSpeed = Math.max(12, playerState.baseSpeed * cfg.speedFactor * fatPenalty * rubberBand);

    opp.distance += aiSpeed * 0.45 * dt;
    opp.score += aiSpeed * (0.76 + (cfg.speedFactor - 0.9) * 0.6) * dt * (playerState.baseMult || 1);

    // Natural fat burn + occasional can eating & diet items
    opp.fatness = Math.max(8, opp.fatness - 1.7 * dt);
    ai.canTimer -= dt;
    if (ai.canTimer <= 0) {
      ai.canTimer = 5 + Math.random() * 5;
      opp.fatness = Math.min(92, opp.fatness + 16);
      opp.score += 150;
    }
    ai.dietTimer -= dt;
    if (ai.dietTimer <= 0) {
      ai.dietTimer = 9 + Math.random() * 6;
      opp.fatness = Math.max(10, opp.fatness - 26);
    }

    // Lane weaving & jumping/rolling visuals
    ai.laneTimer -= dt;
    if (ai.laneTimer <= 0) {
      ai.laneTimer = 1.1 + Math.random() * 1.6;
      ai.laneIdx = Math.floor(Math.random() * 3);
    }
    opp.x += (LANES[ai.laneIdx] - opp.x) * Math.min(1, dt * 10);

    ai.jumpTimer -= dt;
    if (ai.jumpTimer <= 0 && opp.y <= 0.05) {
      ai.jumpTimer = 2.0 + Math.random() * 2.5;
      if (Math.random() < 0.68) {
        ai.velY = 18.5;
      } else {
        ai.rollTimer = 0.65;
      }
    }
    if (ai.rollTimer > 0) ai.rollTimer = Math.max(0, ai.rollTimer - dt);
    opp.isRolling = ai.rollTimer > 0;

    ai.velY += -54 * dt;
    opp.y += ai.velY * dt;
    if (opp.y <= 0) {
      opp.y = 0;
      ai.velY = 0;
    }

    // Periodic battle attacks sent to player!
    ai.attackTimer -= dt;
    if (ai.attackTimer <= 0) {
      ai.attackTimer = cfg.attackInterval + Math.random() * 4.5;
      const kind = Math.random() < 0.72 ? 'can' : 'soap';
      this.cb.onAttackReceived?.(kind, opp.name);
    }

    // Rare chance AI trips after 22s so survival wins feel possible & exciting!
    if (playerState.elapsed > 22 && Math.random() < cfg.mistakeChance * (1 + opp.fatness / 90) * (dt * 60)) {
      opp.alive = false;
      opp.koReason = opp.fatness >= 70 ? '吃太胖被洗澡哥抓走了！' : '撞上宅急便貨車出局！';
      this.cb.onOpponentKO?.(opp);
    }
  }

  disconnect() {
    this.mode = 'none';
    this.roomCode = null;
    if (this.conn) {
      try { this.conn.close(); } catch {}
      this.conn = null;
    }
    if (this.peer) {
      try { this.peer.destroy(); } catch {}
      this.peer = null;
    }
  }
}
