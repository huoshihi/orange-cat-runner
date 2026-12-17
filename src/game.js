// Core 3D Game Engine: Physics, Controls, Fatness Mechanics, Chaser Logic, Camera, Popups

import * as THREE from '../vendor/three.module.min.js';
import {
  LANES,
  PHYSICS,
  getFatnessTier,
  fatnessToKg,
} from './config.js';
import { OrangeCatModel, GroomerChaserModel } from './catModel.js';
import { WorldManager } from './world.js';
import { EntityManager, ParticleSystem } from './entities.js';

export class OrangeCatGame {
  constructor(canvas, audio, save, callbacks) {
    this.canvas = canvas;
    this.audio = audio;
    this.save = save;
    this.cb = callbacks; // { onHudUpdate, onPopup, onZoneChange, onGameOver, onPowerupUse }

    this.state = 'MENU'; // MENU | PLAYING | PAUSED | GAMEOVER
    this.clockLast = performance.now();

    // Setup Three.js Renderer, Scene, Camera
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(60, 1, 0.1, 220);

    // Core 3D subsystems
    this.world = new WorldManager(this.scene);
    this.cat = new OrangeCatModel();
    this.cat.applySkin(this.save.data.equippedSkin);
    this.scene.add(this.cat.root);

    // Up to 3 simultaneous 3D Rival Cats for 2–4 Player Online / AI Grand Prix!
    const haloColors = [0x38bdf8, 0xc084fc, 0xf43f5e];
    this.rivalCats = haloColors.map((hex) => {
      const model = new OrangeCatModel();
      const halo = new THREE.Mesh(
        new THREE.TorusGeometry(0.95, 0.06, 8, 24),
        new THREE.MeshBasicMaterial({ color: hex, transparent: true, opacity: 0.88 })
      );
      halo.rotation.x = Math.PI / 2;
      halo.position.y = 0.14;
      model.root.add(halo);
      model.root.visible = false;
      this.scene.add(model.root);
      return { model, halo, colorHex: hex };
    });

    this.chaser = new GroomerChaserModel();
    this.scene.add(this.chaser.root);

    this.entities = new EntityManager(this.scene);
    this.particles = new ParticleSystem(this.scene);

    // Versus mode state (supports 2 to 4 players!)
    this.mp = null;
    this.versus = {
      active: false,
      mode: 'none',
      timeLeft: 75,
      playerCount: 2,
      attacksSent: 0,
      attacksReceived: 0,
      lastConfig: null,
    };

    // Ground shadow blob under the cat so jumping height is always crystal clear!
    this.shadowBlob = new THREE.Mesh(
      new THREE.CircleGeometry(0.75, 18),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.32 })
    );
    this.shadowBlob.rotation.x = -Math.PI / 2;
    this.shadowBlob.position.y = 0.03;
    this.scene.add(this.shadowBlob);

    // Camera & feel state
    this.baseFov = 58;
    this.cameraShake = 0;
    this.hitStopTimer = 0;
    this.menuOrbitAngle = 0;
    this.menuChonkPreview = false;

    // Input & Swipe tracking
    this.lastSpaceTime = 0;
    this.lastTapTime = 0;
    this.touchStart = null;
    this.setupResize();
    this.setupControls();
    this.resetRunState();
    this.loop = this.loop.bind(this);
    requestAnimationFrame(this.loop);
  }

  setupResize() {
    const onResize = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      this.camera.aspect = w / h;
      // Slightly wider FOV on tall mobile portrait screens so all 3 lanes stay visible!
      this.baseFov = w < h ? 68 : 58;
      this.camera.fov = this.baseFov;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h, false);
    };
    window.addEventListener('resize', onResize);
    onResize();
  }

  setupControls() {
    window.addEventListener('keydown', (e) => {
      if (this.state === 'GAMEOVER') {
        if ((e.code === 'Space' || e.code === 'Enter') && !this.versus.active) {
          e.preventDefault();
          this.startGame();
        }
        return;
      }
      if (e.code === 'Escape' || e.code === 'KeyP') {
        if (this.state === 'PLAYING') this.pauseGame();
        else if (this.state === 'PAUSED') this.resumeGame();
        return;
      }
      if (this.state !== 'PLAYING') return;

      if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
        e.preventDefault();
        this.moveLane(-1);
      } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
        e.preventDefault();
        this.moveLane(1);
      } else if (e.code === 'ArrowUp' || e.code === 'KeyW') {
        e.preventDefault();
        this.jump();
      } else if (e.code === 'Space') {
        e.preventDefault();
        const now = performance.now();
        if (now - this.lastSpaceTime < 290) {
          this.activateReserveShield();
          this.lastSpaceTime = 0;
        } else {
          this.jump();
          this.lastSpaceTime = now;
        }
      } else if (e.code === 'ArrowDown' || e.code === 'KeyS') {
        e.preventDefault();
        this.rollOrFastDrop();
      } else if (e.code === 'KeyE' || e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
        e.preventDefault();
        this.activateReserveShield();
      } else if (e.code === 'KeyQ') {
        e.preventDefault();
        this.activateHeadstart();
      }
    });

    // Mobile & trackpad swipe controls + double-tap shield on canvas
    this.canvas.addEventListener('pointerdown', (e) => {
      this.audio.unlock();
      if (this.state === 'MENU') {
        // Pet the cat on the menu!
        this.cat.triggerPet();
        this.audio.playMeow(1.05 + Math.random() * 0.15);
        this.particles.burst(new THREE.Vector3(0, 1.5, 0), 0xfb7185, 8, 5, true);
        return;
      }
      if (this.state === 'PLAYING') {
        const now = performance.now();
        if (now - this.lastTapTime < 270) {
          this.activateReserveShield();
          this.lastTapTime = 0;
        } else {
          this.lastTapTime = now;
        }
      }
      this.touchStart = { x: e.clientX, y: e.clientY, time: performance.now() };
    });

    this.canvas.addEventListener('pointermove', (e) => {
      if (!this.touchStart || this.state !== 'PLAYING') return;
      const dx = e.clientX - this.touchStart.x;
      const dy = e.clientY - this.touchStart.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 28) {
        this.lastTapTime = 0; // Swipe cancels double-tap
        if (Math.abs(dx) > Math.abs(dy)) {
          this.moveLane(dx > 0 ? 1 : -1);
        } else {
          if (dy < 0) this.jump();
          else this.rollOrFastDrop();
        }
        this.touchStart = null;
      }
    });

    this.canvas.addEventListener('pointerup', () => {
      this.touchStart = null;
    });
  }

  resetRunState() {
    this.laneIdx = 1;
    this.prevLaneIdx = 1;
    this.queuedLaneDir = 0;
    this.catX = 0;
    this.catY = 0;
    this.velY = 0;
    this.groundY = 0;
    this.wasOnRoof = false;
    this.isFastDropping = false;
    this.laneTilt = 0;

    this.rollTimer = 0;
    this.coyoteTimer = 0;
    this.jumpBufferTimer = 0;
    this.hitStopTimer = 0;
    this.trailTimer = 0;

    this.fatness = 12; // Starts cute & nimble (4.5kg)
    this.maxWeightKg = Number(fatnessToKg(this.fatness));
    this.grandmaTime = 0;
    this.grandmaSurvived = false;

    this.baseSpeed = PHYSICS.baseSpeed;
    this.currentSpeed = PHYSICS.baseSpeed;
    this.slowDebuffTimer = 0;
    this.speedBoostTimer = 0;

    // Chaser proximity: 0 (safe) -> 1 (caught by Groomer!)
    this.chaserProximity = 0.34; // Friendlier start!
    this.stumbleCooldown = 0;

    // Power-up timers & Fever meter
    this.timers = {
      magnet: 0,
      catnip: 0,
      spring: 0,
      jetpack: 0,
      fever: 0,
      headstart: 0,
    };
    this.feverCharge = 0; // 0..100
    this.hasShield = false;
    this.headstartWindow = 5.0; // Can trigger Headstart Rocket during first 5s!

    // Score & run stats
    this.score = 0;
    this.distance = 0;
    this.runFish = 0;
    this.runCans = 0;
    this.runSmashes = 0;
    this.runNearMisses = 0;
    this.runFevers = 0;
    this.runMysteryBoxes = 0;
    this.runDiet = 0;
    this.runRoofVisits = 0;
    this.combo = 0;
    this.comboTimer = 0;
    this.elapsed = 0;

    this.cat.fatness = this.fatness;
    this.cat.visualFatness = this.fatness;
    this.cat.root.position.set(0, 0, 0);
    this.cat.isRolling = false;
    this.cat.isFlying = false;
    this.cat.isCatnip = false;
    this.cat.isFever = false;
    this.cat.hasShield = false;
    this.cat.hasMagnet = false;
    this.cat.hasSpring = false;
    this.cat.stumbleFlash = 0;

    this.world.reset();
    this.entities.reset();
    this.particles.clear();
  }

  setMultiplayer(mp) {
    this.mp = mp;
  }

  hideAllRivals() {
    for (const r of this.rivalCats) r.model.root.visible = false;
  }

  startGame() {
    this.audio.unlock();
    this.versus.active = false;
    this.versus.mode = 'none';
    this.hideAllRivals();
    this.entities.setSeed(null);
    this.resetRunState();
    this.camera.position.set(0, 5.2, 8.6);
    this.camera.lookAt(0, 1.5, -10);
    this.state = 'PLAYING';
    this.audio.playMeow(1.0);
    this.audio.startBgm();
    this.emitPopup('快逃！別被抓去洗澡！', '#fde047');
    this.cb.onStateChange?.('PLAYING');
  }

  startVersusMatch(cfg) {
    this.audio.unlock();
    this.versus.active = true;
    this.versus.mode = cfg.mode;
    this.versus.timeLeft = cfg.duration || 75;
    this.versus.playerCount = (cfg.players || []).length || 2;
    this.versus.attacksSent = 0;
    this.versus.attacksReceived = 0;
    this.versus.lastConfig = cfg;

    this.entities.setSeed(cfg.seed);
    this.resetRunState();

    // Configure up to 3 simultaneous 3D Rival Cats!
    const opps = this.mp ? this.mp.getOpponents() : [];
    this.rivalCats.forEach((slot, idx) => {
      const opp = opps[idx];
      if (opp) {
        slot.model.applySkin(opp.skin || 'cool');
        slot.model.fatness = 14;
        slot.model.visualFatness = 14;
        slot.model.root.position.set(LANES[idx % 3], 0, -1.8 - idx * 0.9);
        slot.model.root.visible = true;
      } else {
        slot.model.root.visible = false;
      }
    });

    this.camera.position.set(0, 5.2, 8.6);
    this.camera.lookAt(0, 1.5, -10);
    this.state = 'PLAYING';
    this.audio.playCountdown(true);
    this.audio.startBgm();
    this.emitPopup(`⚔️ ${this.versus.playerCount} 貓大亂鬥開始！衝啊！`, '#38bdf8');
    this.cb.onStateChange?.('PLAYING');
  }

  receiveVersusAttack(kind, fromName) {
    if (this.state !== 'PLAYING' || !this.versus.active) return;
    this.versus.attacksReceived += 1;
    // Shield or Fever blocks opponent attacks!
    if (this.hasShield || this.timers.fever > 0 || this.timers.jetpack > 0 || this.timers.headstart > 0) {
      this.audio.playPowerup();
      this.emitPopup(`🛡️ 完美擋下 ${fromName} 的干擾！`, '#4ade80');
      return;
    }
    this.audio.playAttackHit();
    if (kind === 'can') {
      this.fatness = Math.min(100, this.fatness + 14);
      this.cat.triggerFatPop();
      this.cb.onScreenFlash?.('rgba(249, 115, 22, 0.34)');
      this.particles.burst(new THREE.Vector3(this.catX, this.catY + 1.1, 0), 0xf97316, 14, 7, true);
      this.emitPopup(`😈 ${fromName} 空投罐頭給你！體重 +14%！`, '#fb923c');
    } else {
      this.slowDebuffTimer = Math.max(this.slowDebuffTimer, 1.8);
      this.cb.onScreenFlash?.('rgba(56, 189, 248, 0.3)');
      this.particles.burst(new THREE.Vector3(this.catX, this.catY + 0.5, 0), 0x7dd3fc, 14, 7, true);
      this.emitPopup(`😈 ${fromName} 丟來肥皂水！打滑減速！`, '#7dd3fc');
    }
  }

  handleLastCatStanding() {
    if (this.state !== 'PLAYING' || !this.versus.active) return;
    this.finishVersusMatch(true, '🏆 最後生存橘貓！奪得第 1 名！', '所有對手都已出局，你是這條街最強的橘貓！');
  }

  finishVersusMatch(wonOverride, reasonTitle, reasonDetail) {
    this.state = 'GAMEOVER';
    this.audio.stopBgm();
    const standings = this.mp ? this.mp.getSortedStandings() : [];
    const myId = this.mp?.myId || 'p0';
    const myRank = Math.max(1, standings.findIndex((p) => p.id === myId) + 1);
    const won = wonOverride !== null ? wonOverride : myRank === 1;

    if (won) {
      this.audio.playVictory();
      this.cb.onScreenFlash?.('rgba(250, 204, 21, 0.36)');
    } else {
      this.audio.playCrash();
      this.cameraShake = 0.5;
      this.cb.onScreenFlash?.('rgba(239, 68, 68, 0.38)');
    }

    const rewardTable = [150, 90, 55, 35];
    const bonusFish = rewardTable[Math.min(3, myRank - 1)] || 35;
    this.save.recordVersusResult(myRank === 1, bonusFish);

    const runStats = {
      score: Math.floor(this.score),
      distance: Math.floor(this.distance),
      fish: this.runFish + bonusFish,
      cans: this.runCans,
      smashes: this.runSmashes,
      nearMisses: this.runNearMisses,
      fevers: this.runFevers,
      mysteryBoxes: this.runMysteryBoxes,
      dietItems: this.runDiet,
      roofVisits: this.runRoofVisits,
      grandmaSurvived: this.grandmaSurvived,
      maxWeightKg: this.maxWeightKg,
      finalTier: getFatnessTier(this.fatness),
      reasonTitle,
      reasonDetail,
      versus: {
        won: myRank === 1,
        rank: myRank,
        totalPlayers: standings.length || 2,
        mode: this.versus.mode,
        bonusFish,
        attacksSent: this.versus.attacksSent,
        standings: standings.map((p) => ({
          id: p.id,
          isMe: p.id === myId,
          name: p.name,
          score: Math.floor(p.score),
          distance: Math.floor(p.distance),
          alive: p.alive,
          weightKg: fatnessToKg(p.fatness),
        })),
      },
    };
    const meta = this.save.recordRun({ ...runStats, fish: this.runFish });
    this.cb.onGameOver?.(runStats, meta);
    this.cb.onStateChange?.('GAMEOVER');
  }

  pauseGame() {
    if (this.state !== 'PLAYING') return;
    this.state = 'PAUSED';
    this.audio.stopBgm();
    this.cb.onStateChange?.('PAUSED');
  }

  resumeGame() {
    if (this.state !== 'PAUSED') return;
    this.state = 'PLAYING';
    this.clockLast = performance.now();
    this.audio.startBgm();
    this.cb.onStateChange?.('PLAYING');
  }

  returnToMenu() {
    this.state = 'MENU';
    this.versus.active = false;
    this.hideAllRivals();
    this.audio.stopBgm();
    this.camera.fov = this.baseFov;
    this.camera.position.set(1.1, 2.05, -3.8);
    this.camera.rotation.set(0, 0, 0);
    this.camera.lookAt(0, 0.95, -0.1);
    this.camera.updateProjectionMatrix();
    this.menuOrbitAngle = 0;
    this.resetRunState();
    this.cb.onStateChange?.('MENU');
  }

  applyEquippedSkin() {
    this.cat.applySkin(this.save.data.equippedSkin);
  }

  setMenuChonkPreview(enabled) {
    this.menuChonkPreview = enabled;
    this.cat.triggerFatPop();
    this.audio.playMeow(enabled ? 0.82 : 1.12);
  }

  moveLane(dir) {
    // Opposite direction reverses IMMEDIATELY for ultra-snappy feel!
    const targetX = LANES[this.laneIdx];
    const movingDir = Math.sign(targetX - this.catX);
    const distToTarget = Math.abs(this.catX - targetX);
    if (distToTarget > 1.05 && movingDir === dir) {
      this.queuedLaneDir = dir;
      return;
    }
    this.queuedLaneDir = 0;
    const next = Math.max(0, Math.min(2, this.laneIdx + dir));
    if (next === this.laneIdx) return;

    // Near-Miss Detection! Check if we just dodged a close oncoming obstacle in our old lane!
    this.checkNearMiss(this.laneIdx);

    this.prevLaneIdx = this.laneIdx;
    this.laneIdx = next;
    this.laneTilt = -dir * 0.42;
    this.audio.playLaneSwitch();
  }

  checkNearMiss(oldLane) {
    if (this.timers.jetpack > 0 || this.timers.headstart > 0) return;
    for (const o of this.entities.obstacles) {
      if (o.smashed || o.nearMissed || o.type === 'puddle' || o.laneIdx !== oldLane) continue;
      const frontEdge = o.mesh.position.z + o.halfD;
      // Obstacle is right in front of the cat when dodging!
      if (frontEdge > -5.5 && frontEdge < 1.2 && this.catY < o.height - 0.1) {
        o.nearMissed = true;
        this.runNearMisses += 1;
        this.combo += 2;
        this.comboTimer = 2.8;
        const pts = 100 * this.getScoreMultiplier();
        this.score += pts;
        this.addFever(15);
        this.audio.playNearMiss();
        this.particles.burst(new THREE.Vector3(this.catX, this.catY + 0.9, 0), 0x38bdf8, 10, 7, true);
        this.emitPopup(`⚡ 驚險閃避！+${pts}`, '#38bdf8');
        break;
      }
    }
  }

  jump() {
    if (this.timers.jetpack > 0 || this.timers.headstart > 0) return;
    if (this.catY <= this.groundY + 0.18 || this.coyoteTimer > 0) {
      this.performJump();
    } else {
      // Generous jump input buffer so landing + jump feels ultra-crisp!
      this.jumpBufferTimer = 0.22;
    }
  }

  performJump() {
    const tier = getFatnessTier(this.fatness);
    const isSpring = this.timers.spring > 0;
    const baseVel = isSpring ? PHYSICS.springJumpVelocity : PHYSICS.baseJumpVelocity;
    this.velY = baseVel * (isSpring ? 1.0 : tier.jumpMult);
    this.rollTimer = 0;
    this.isFastDropping = false;
    this.coyoteTimer = 0;
    this.jumpBufferTimer = 0;
    this.cat.triggerSquash(0.75);
    this.audio.playJump(isSpring, this.fatness);
    this.particles.burst(new THREE.Vector3(this.catX, this.catY + 0.1, 0), isSpring ? 0x38bdf8 : 0xfef3c7, 8, 5, true);
  }

  rollOrFastDrop() {
    if (this.timers.jetpack > 0 || this.timers.headstart > 0) return;
    const tier = getFatnessTier(this.fatness);
    if (this.catY > this.groundY + 0.15) {
      // Subway Surfers snappy fast-drop slam!
      this.velY = PHYSICS.fastDropVelocity;
      this.isFastDropping = true;
    }
    this.rollTimer = PHYSICS.rollDuration;
    this.audio.playRoll(tier.chonkSmash);
    if (tier.chonkSmash) {
      this.particles.burst(new THREE.Vector3(this.catX, this.catY + 0.5, 0), 0xf97316, 10, 7, true);
    }
  }

  activateReserveShield() {
    if (this.state !== 'PLAYING' || this.hasShield || this.timers.jetpack > 0 || this.timers.headstart > 0) return;
    if (this.save.consumeBoxCharge()) {
      this.hasShield = true;
      this.audio.playPowerup();
      this.particles.spawnShockwave(new THREE.Vector3(this.catX, this.catY, 0), 0xfbbf24, 3.4);
      this.particles.burst(new THREE.Vector3(this.catX, this.catY + 0.8, 0), 0xd9a066, 14, 7, false);
      this.emitPopup('📦 紙箱護盾啟動！', '#fcd34d');
      this.cb.onReserveUsed?.();
    } else {
      this.emitPopup('沒有備用紙箱囉！(可到商店補貨)', '#f87171');
    }
  }

  activateHeadstart() {
    if (this.state !== 'PLAYING' || this.headstartWindow <= 0 || this.timers.headstart > 0) return;
    if (this.save.consumeHeadstartCharge()) {
      this.timers.headstart = PHYSICS.headstartDuration;
      this.timers.jetpack = Math.max(this.timers.jetpack, PHYSICS.headstartDuration);
      this.headstartWindow = 0;
      this.chaserProximity = 0;
      this.audio.playHeadstart();
      this.cameraShake = 0.25;
      this.cb.onScreenFlash?.('rgba(250, 204, 21, 0.35)');
      this.particles.spawnShockwave(new THREE.Vector3(this.catX, this.catY, 0), 0xfacc15, 5.5);
      this.emitPopup('🚀 開局噴射衝刺！高速起飛！', '#fde047');
    }
  }

  addFever(amount) {
    if (this.timers.fever > 0) return;
    this.feverCharge = Math.min(100, this.feverCharge + amount);
    if (this.feverCharge >= 100) {
      this.feverCharge = 0;
      this.timers.fever = PHYSICS.feverDuration;
      this.runFevers += 1;
      this.chaserProximity = Math.max(0, this.chaserProximity - 0.55);
      this.hitStopTimer = 0.04;
      this.cameraShake = 0.3;
      this.audio.playFeverStart();
      this.cb.onScreenFlash?.('rgba(251, 191, 36, 0.38)');
      this.particles.spawnShockwave(new THREE.Vector3(this.catX, this.catY, 0), 0xfde047, 6.2);
      this.particles.burst(new THREE.Vector3(this.catX, this.catY + 1.0, 0), 0xfde047, 24, 11, true);
      this.emitPopup('🔥 橘貓狂熱時間！3x 分數無敵衝刺！', '#fde047');
      if (this.versus.active && this.mp) {
        this.versus.attacksSent += 1;
        this.mp.sendAttack('can');
        this.audio.playAttackSend();
      }
    }
  }

  emitPopup(text, color = '#ffffff') {
    // Project cat's 3D head to screen coordinates for crisp floating feedback
    const v = new THREE.Vector3(this.catX, this.catY + 2.1, 0);
    v.project(this.camera);
    const x = (v.x * 0.5 + 0.5) * window.innerWidth;
    const y = (-v.y * 0.5 + 0.5) * window.innerHeight;
    this.cb.onPopup?.(text, color, x, y);
  }

  getScoreMultiplier() {
    const base = this.save.data.multiplierLevel || 1;
    let mult = base;
    if (this.timers.fever > 0) mult *= 3;
    else if (this.timers.catnip > 0) mult *= 2;
    return mult;
  }

  triggerGameOver(reasonTitle, reasonDetail) {
    if (this.versus.active && this.mp) {
      this.mp.sendKO(this.score, this.distance, reasonTitle);
      this.finishVersusMatch(false, `對戰落敗：${reasonTitle}`, reasonDetail);
      return;
    }
    this.state = 'GAMEOVER';
    this.audio.stopBgm();
    this.audio.playCrash();
    this.cameraShake = 0.55;
    this.cb.onScreenFlash?.('rgba(239, 68, 68, 0.38)');
    this.particles.burst(new THREE.Vector3(this.catX, this.catY + 0.8, 0), 0xef4444, 24, 12, false);

    const runStats = {
      score: Math.floor(this.score),
      distance: Math.floor(this.distance),
      fish: this.runFish,
      cans: this.runCans,
      smashes: this.runSmashes,
      nearMisses: this.runNearMisses,
      fevers: this.runFevers,
      mysteryBoxes: this.runMysteryBoxes,
      dietItems: this.runDiet,
      roofVisits: this.runRoofVisits,
      grandmaSurvived: this.grandmaSurvived,
      maxWeightKg: this.maxWeightKg,
      finalTier: getFatnessTier(this.fatness),
      reasonTitle,
      reasonDetail,
    };
    const meta = this.save.recordRun(runStats);
    this.cb.onGameOver?.(runStats, meta);
    this.cb.onStateChange?.('GAMEOVER');
  }

  handleFatalOrShieldHit(obs, reasonTitle, reasonDetail) {
    if (this.timers.fever > 0) {
      this.smashObstacle(obs, '🔥 狂熱撞飛！+150', '#fde047', 150);
      return;
    }
    if (this.timers.catnip > 0) {
      // Catnip Zoomies smashes right through anything!
      this.smashObstacle(obs, '🌿 暴走撞飛！+120', '#4ade80', 120);
      return;
    }
    if (this.hasShield) {
      this.hasShield = false;
      this.audio.playShieldBreak();
      this.cameraShake = 0.36;
      this.hitStopTimer = 0.04;
      this.cb.onScreenFlash?.('rgba(251, 191, 36, 0.3)');
      this.particles.spawnShockwave(new THREE.Vector3(this.catX, this.catY, 0), 0xfbbf24, 5.0);
      this.smashObstacle(obs, '📦 紙箱護盾擋下撞擊！', '#fde047', 100);
      // Clear any immediate nearby obstacle so the player isn't double-hit
      for (const other of this.entities.obstacles) {
        if (!other.smashed && Math.abs(other.mesh.position.z) < 10) {
          other.smashed = true;
          other.smashVel = new THREE.Vector3((Math.random() - 0.5) * 14, 12, -16);
        }
      }
      return;
    }
    // Subway Surfers-style Mercy Stumble!
    // Clipping a barrier/overhead/roomba while the Groomer is far behind gives a forgiving stumble instead of instant death!
    const isNonSolidHit = obs.type === 'barrier' || obs.type === 'overhead' || obs.type === 'roomba';
    if (isNonSolidHit && this.chaserProximity < 0.58 && this.stumbleCooldown <= 0) {
      obs.smashed = true;
      obs.smashVel = new THREE.Vector3((Math.random() - 0.5) * 12, 10, -18);
      this.stumbleCooldown = 1.65;
      this.cat.stumbleFlash = 1.45;
      this.cameraShake = 0.25;
      this.audio.playStumble();
      this.chaserProximity = Math.min(0.82, this.chaserProximity + 0.42);
      this.emitPopup('😵 絆倒了一下！洗澡哥追上來了！', '#fca5a5');
      return;
    }
    if (this.stumbleCooldown > 0 && isNonSolidHit) {
      // Brief grace period right after stumbling so you never get double-punished
      obs.smashed = true;
      obs.smashVel = new THREE.Vector3((Math.random() - 0.5) * 10, 9, -14);
      return;
    }
    this.triggerGameOver(reasonTitle, reasonDetail);
  }

  smashObstacle(obs, label, color, basePts = 120) {
    obs.smashed = true;
    obs.smashVel = new THREE.Vector3((Math.random() - 0.5) * 16, 13 + Math.random() * 5, -24);
    this.runSmashes += 1;
    this.score += basePts * this.getScoreMultiplier();
    this.addFever(14);
    this.cameraShake = 0.25;
    this.hitStopTimer = 0.032;
    this.audio.playSmash();
    this.particles.burst(obs.mesh.position.clone().add(new THREE.Vector3(0, 0.8, 0)), 0xf97316, 16, 10, false);
    this.emitPopup(label, color);
    if (this.versus.active && this.mp) {
      this.versus.attacksSent += 1;
      this.mp.sendAttack('soap');
      this.audio.playAttackSend();
    }
  }

  handleStumble(label) {
    if (this.stumbleCooldown > 0) return;
    this.stumbleCooldown = 1.0;
    this.cat.stumbleFlash = 0.9;
    this.cameraShake = 0.22;
    this.audio.playStumble();
    this.emitPopup(label, '#fca5a5');
    this.chaserProximity += 0.42;
    if (this.chaserProximity >= 1.0) {
      this.triggerGameOver('被洗澡哥追上啦！', '失誤擦撞又跑太慢，直接被塞進泡泡浴盆 🛁');
    }
  }

  updatePlaying(dt) {
    this.elapsed += dt;
    const difficulty = Math.min(1, this.distance / 1400);

    // 1. Update timers
    if (this.hitStopTimer > 0) {
      this.hitStopTimer = Math.max(0, this.hitStopTimer - dt);
      return;
    }
    for (const k of Object.keys(this.timers)) {
      if (this.timers[k] > 0) this.timers[k] = Math.max(0, this.timers[k] - dt);
    }
    if (this.headstartWindow > 0) this.headstartWindow = Math.max(0, this.headstartWindow - dt);
    if (this.rollTimer > 0) this.rollTimer = Math.max(0, this.rollTimer - dt);
    if (this.coyoteTimer > 0) this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
    if (this.jumpBufferTimer > 0) this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);
    if (this.slowDebuffTimer > 0) this.slowDebuffTimer = Math.max(0, this.slowDebuffTimer - dt);
    if (this.speedBoostTimer > 0) this.speedBoostTimer = Math.max(0, this.speedBoostTimer - dt);
    if (this.stumbleCooldown > 0) this.stumbleCooldown = Math.max(0, this.stumbleCooldown - dt);
    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) this.combo = 0;
    }

    // 2. Natural calorie burn while running (boosted by metabolism upgrade & jetpack!)
    const burnRate = this.save.getUpgradeValue('metabolism') + (this.timers.jetpack > 0 ? 3.8 : 0) + (this.timers.fever > 0 ? 2.5 : 0);
    if (this.fatness > 5) {
      this.fatness = Math.max(5, this.fatness - burnRate * dt);
    }
    const tier = getFatnessTier(this.fatness);
    const weightKg = Number(fatnessToKg(this.fatness));
    if (weightKg > this.maxWeightKg) this.maxWeightKg = weightKg;

    if (this.fatness >= 70) {
      this.grandmaTime += dt;
      if (this.grandmaTime >= 5) this.grandmaSurvived = true;
    } else {
      this.grandmaTime = 0;
    }

    // 3. Calculate running speed (Fatness reduces speed — core signature mechanic!)
    this.baseSpeed = Math.min(PHYSICS.maxBaseSpeed, PHYSICS.baseSpeed + this.elapsed * PHYSICS.speedRampPerSec);
    let speedMult = tier.speedMult;
    if (this.timers.catnip > 0) speedMult = Math.max(speedMult, 1.24);
    if (this.timers.fever > 0) speedMult = Math.max(speedMult, 1.32);
    if (this.timers.jetpack > 0) speedMult = 1.35;
    if (this.timers.headstart > 0) speedMult = 1.95;
    if (this.speedBoostTimer > 0) speedMult *= 1.18;
    if (this.slowDebuffTimer > 0) speedMult *= 0.68;

    const targetSpeed = this.baseSpeed * speedMult;
    this.currentSpeed += (targetSpeed - this.currentSpeed) * Math.min(1, dt * 6.5);
    this.audio.setBgmTempo(this.currentSpeed / 22);

    // 4. Chaser Proximity: Gentler curve — creeps closer when very fat, retreats smoothly when slim!
    if (this.timers.jetpack > 0 || this.timers.headstart > 0 || this.timers.catnip > 0 || this.timers.fever > 0 || this.speedBoostTimer > 0) {
      this.chaserProximity = Math.max(0, this.chaserProximity - dt * 0.42);
    } else if (this.fatness >= 95) {
      this.chaserProximity += dt * 0.09;
    } else if (this.fatness >= 70) {
      this.chaserProximity += dt * 0.032;
    } else if (this.slowDebuffTimer > 0) {
      this.chaserProximity += dt * 0.11;
    } else {
      this.chaserProximity = Math.max(0, this.chaserProximity - dt * 0.11);
    }

    if (this.chaserProximity >= 1.0) {
      this.triggerGameOver('太胖跑不動被抓去洗澡啦！', '罐頭吃太多變「大橘為重」，洗澡哥輕鬆一把抱住 🛁');
      return;
    }

    // 5. Advance distance & score
    const dz = this.currentSpeed * dt;
    this.distance += dz * 0.45;
    this.score += dz * 0.72 * this.getScoreMultiplier();

    const newZone = this.world.setZoneByDistance(this.distance);
    if (newZone) {
      this.cb.onZoneChange?.(newZone);
    }

    // 6. Horizontal lane movement (snappy spring lerp + clean snap + queued rapid double-lane switch!)
    const targetX = LANES[this.laneIdx];
    const prevX = this.catX;
    this.catX += (targetX - this.catX) * Math.min(1, dt * PHYSICS.laneSwitchSpeed);
    if (Math.abs(this.catX - targetX) < 0.02) this.catX = targetX;
    if (this.queuedLaneDir !== 0 && Math.abs(this.catX - targetX) < 0.72) {
      const qDir = this.queuedLaneDir;
      this.queuedLaneDir = 0;
      const next = Math.max(0, Math.min(2, this.laneIdx + qDir));
      if (next !== this.laneIdx) {
        this.checkNearMiss(this.laneIdx);
        this.prevLaneIdx = this.laneIdx;
        this.laneIdx = next;
        this.laneTilt = -qDir * 0.42;
        this.audio.playLaneSwitch();
      }
    }
    this.laneTilt += (0 - this.laneTilt) * Math.min(1, dt * 11);

    // 7. Determine dynamic ground height (street y=0, ramp slope, or van roof y=2.35!)
    let supportY = 0;
    let onRoofNow = false;
    for (const o of this.entities.obstacles) {
      if (o.smashed || !o.isRoofable) continue;
      if (Math.abs(this.catX - o.mesh.position.x) > o.halfW + 0.32) continue;

      const oz = o.mesh.position.z;
      // Check ramp surface (+Z side of ramp_van: z in [oz + 3.7, oz + 8.3])
      if (o.hasRamp) {
        const rampStart = oz + o.halfD + 4.6;
        const rampEnd = oz + o.halfD;
        if (0 <= rampStart && 0 >= rampEnd - 0.25) {
          const t = Math.max(0, Math.min(1, (rampStart - 0) / 4.6));
          const rampY = t * o.height;
          if (this.catY >= rampY - 0.9) {
            supportY = Math.max(supportY, rampY);
          }
        }
      }
      // Check flat roof surface
      if (Math.abs(0 - oz) <= o.halfD + 0.35 && this.catY >= o.height - 0.65) {
        supportY = Math.max(supportY, o.height);
        onRoofNow = true;
      }
    }

    if (onRoofNow && !this.wasOnRoof) {
      this.runRoofVisits += 1;
      this.addFever(10);
      this.emitPopup('🚛 飛簷走壁！+50', '#38bdf8');
      this.score += 50 * this.getScoreMultiplier();
    }
    this.wasOnRoof = onRoofNow;
    this.groundY = supportY;

    // 8. Vertical physics (Jetpack flight vs Gravity with Apex Hang Time + Coyote + Buffer + Belly Slam!)
    if (this.timers.jetpack > 0 || this.timers.headstart > 0) {
      this.catY += (PHYSICS.jetpackHeight - this.catY) * Math.min(1, dt * 6);
      this.velY = 0;
      this.rollTimer = 0;
      this.isFastDropping = false;
    } else {
      const wasGrounded = this.catY <= this.groundY + 0.08;
      // Subtle apex hang time near jump peak makes clearing barriers & landing on vans feel buttery smooth!
      const gravScale = !this.isFastDropping && Math.abs(this.velY) < 4.8 ? 0.62 : 1.0;
      this.velY += PHYSICS.gravity * gravScale * dt;
      this.catY += this.velY * dt;

      if (this.catY <= this.groundY) {
        if (!wasGrounded && this.velY < -14) {
          this.cat.triggerSquash(this.isFastDropping ? -0.92 : -0.45);
          this.particles.burst(new THREE.Vector3(this.catX, this.groundY + 0.05, 0), 0xfef3c7, this.isFastDropping ? 12 : 6, this.isFastDropping ? 7 : 4, true);
          if (this.isFastDropping) {
            this.audio.playSlam(tier.chonkSmash);
            this.particles.spawnShockwave(new THREE.Vector3(this.catX, this.groundY, 0), tier.chonkSmash ? 0xf97316 : 0xfef3c7, tier.chonkSmash ? 4.4 : 2.6);
            if (tier.chonkSmash) {
              this.cameraShake = 0.22;
              // Chonk Belly Slam clears low obstacles directly in front!
              for (const o of this.entities.obstacles) {
                if (!o.smashed && (o.type === 'barrier' || o.type === 'roomba') && Math.abs(o.mesh.position.x - this.catX) < 1.8 && o.mesh.position.z < 1.8 && o.mesh.position.z > -8.5) {
                  this.smashObstacle(o, '💥 泰山壓頂震飛！+140', '#fb923c', 140);
                }
              }
            }
          }
        }
        this.isFastDropping = false;
        this.catY = this.groundY;
        this.velY = 0;
        this.coyoteTimer = 0.18;
        if (this.jumpBufferTimer > 0) {
          this.performJump();
        }
      }
    }

    // 9. Update World & Entities
    this.world.update(dt, this.currentSpeed);
    this.entities.update(
      dt,
      this.currentSpeed,
      difficulty,
      this.fatness,
      this.timers.jetpack > 0,
      new THREE.Vector3(this.catX, this.catY, 0),
      this.timers.magnet > 0
    );

    // 10. Check Item Collisions (generous pickup radius for silky-smooth feel!)
    const catHitRadius = 1.22 + (this.fatness / 100) * 0.25;
    for (const it of this.entities.items) {
      if (it.collected) continue;
      const dx = Math.abs(this.catX - it.mesh.position.x);
      const dy = Math.abs(this.catY + 0.8 - it.mesh.position.y);
      const dzItem = Math.abs(0 - it.mesh.position.z);
      if (dx < catHitRadius && dy < 1.38 && dzItem < 1.38) {
        this.collectItem(it);
      }
    }

    // 11. Check Obstacle Collisions (generous player-favoring hitboxes! skip while flying!)
    if (this.timers.jetpack <= 0 && this.timers.headstart <= 0) {
      const catHeight = this.rollTimer > 0 ? 0.76 : 1.42;
      const catBottom = this.catY;
      const catTop = this.catY + catHeight;

      for (const o of this.entities.obstacles) {
        if (o.smashed) continue;
        const dx = Math.abs(this.catX - o.mesh.position.x);
        const dzObs = Math.abs(0 - o.mesh.position.z);

        // Skip if player is running safely on top of this van
        if (o.isRoofable && catBottom >= o.height - 0.65) continue;

        // Skip if player is climbing this van's ramp from the front
        if (o.hasRamp && o.mesh.position.z < -o.halfD + 0.9 && catBottom > 0.2) continue;

        if (dx < o.halfW + 0.18 && dzObs < o.halfD + 0.3) {
          // Generous vertical clearance so close jumps & rolls always feel fair!
          if (catTop > o.minY + 0.24 && catBottom < o.height - 0.25) {
            // Puddle: non-fatal soap slow!
            if (o.type === 'puddle') {
              if (!o.hitPuddle) {
                o.hitPuddle = true;
                this.slowDebuffTimer = 2.1;
                this.audio.playBubbleSplash();
                this.particles.burst(new THREE.Vector3(this.catX, 0.3, 0), 0x7dd3fc, 16, 7, true);
                this.emitPopup('💧 踩到肥皂水！打滑減速！', '#7dd3fc');
              }
              continue;
            }

            // Chonk Roll Smash! Grandma/Megachonk rolling breaks barriers & roombas!
            if (
              this.rollTimer > 0 &&
              tier.chonkSmash &&
              (o.type === 'barrier' || o.type === 'roomba')
            ) {
              this.smashObstacle(o, '🎳 肉球保齡球撞飛！+120', '#fb923c');
              continue;
            }

            // Glancing side-bump into a van while changing lanes -> Stumble instead of instant death!
            const wasSwitching = Math.abs(this.catX - prevX) > 0.06 && o.isRoofable && dzObs < o.halfD - 0.6;
            if (wasSwitching && !this.hasShield && this.timers.catnip <= 0) {
              this.laneIdx = this.prevLaneIdx;
              this.handleStumble('💥 擦撞貨車！洗澡哥逼近！');
              continue;
            }

            // Otherwise fatal (or absorbed by shield / catnip)
            const msgMap = {
              barrier: ['撞上施工路障！', '下次記得跳起來，或吃成阿嬤橘直接滾過去撞飛它！'],
              overhead: ['頭撞到高空招牌啦！', '遇到高架招牌要按 ↓ / S 翻滾滑行過去喔！'],
              van: ['一頭撞上宅急便貨車！', '左右換道閃避，或踩著斜坡衝上車頂！'],
              ramp_van: ['沒對準斜坡撞到車側！', '對準橘色斜坡就能衝上車頂奔跑！'],
              roomba: ['被暴走掃地機器人撞飛！', '這台掃地機專剋貓咪，快跳過去或閃開！'],
            };
            const [t, d] = msgMap[o.type] || ['撞上障礙物！', '再試一次，橘貓永不言敗！'];
            this.handleFatalOrShieldHit(o, t, d);
            if (this.state !== 'PLAYING') return;
          }
        }
      }
    }

    // 12. Update Cat Visuals, Trail Particles, Shadow Blob & Chaser
    this.cat.fatness = this.fatness;
    this.cat.isRolling = this.rollTimer > 0;
    this.cat.isGrounded = this.catY <= this.groundY + 0.1;
    this.cat.isFlying = this.timers.jetpack > 0 || this.timers.headstart > 0;
    this.cat.isCatnip = this.timers.catnip > 0;
    this.cat.isFever = this.timers.fever > 0;
    this.cat.hasShield = this.hasShield;
    this.cat.hasMagnet = this.timers.magnet > 0;
    this.cat.hasSpring = this.timers.spring > 0;

    this.cat.root.position.set(this.catX, this.catY, 0);
    this.cat.update(dt, this.currentSpeed, this.laneTilt, 'PLAYING');

    // Subtle sprint dust / rainbow Fever / Catnip sparkle trail!
    this.trailTimer -= dt;
    if (this.trailTimer <= 0) {
      if (this.timers.fever > 0 || this.timers.headstart > 0) {
        this.trailTimer = 0.05;
        const rainbow = [0xfef08a, 0xfb923c, 0xf472b6, 0x38bdf8, 0x4ade80];
        this.particles.burst(new THREE.Vector3(this.catX, this.catY + 0.6, 0.7), rainbow[Math.floor(Math.random() * rainbow.length)], 2, 3.5, true);
      } else if (this.timers.catnip > 0) {
        this.trailTimer = 0.07;
        this.particles.burst(new THREE.Vector3(this.catX, this.catY + 0.5, 0.6), 0x4ade80, 2, 3, true);
      } else if (this.cat.isGrounded && this.currentSpeed > 25) {
        this.trailTimer = 0.16;
        this.particles.burst(new THREE.Vector3(this.catX, this.groundY + 0.06, 0.55), 0xe7d3b7, 1, 2.2, true);
      }
    }

    const heightAboveGround = Math.max(0, this.catY - this.groundY);
    const shadowScale = Math.max(0.35, 1.0 - heightAboveGround * 0.11) * (1 + (this.fatness / 100) * 0.55);
    this.shadowBlob.position.set(this.catX, this.groundY + 0.035, 0);
    this.shadowBlob.scale.set(shadowScale, shadowScale * 1.2, 1);
    // Glow cyan when hovering over a climbable van roof so landings feel super accurate!
    this.shadowBlob.material.color.setHex(this.groundY >= 1.8 && heightAboveGround > 0.2 ? 0x38bdf8 : 0x000000);
    this.shadowBlob.material.opacity = this.groundY >= 1.8 && heightAboveGround > 0.2 ? 0.55 : 0.32;
    this.shadowBlob.visible = true;

    this.chaser.update(dt, this.catX, this.chaserProximity);

    // 13. Smooth Subway Surfers follow camera + Dynamic Speed FOV!
    this.cameraShake = Math.max(0, this.cameraShake - dt * 1.8);
    const shakeX = (Math.random() - 0.5) * this.cameraShake * 0.7;
    const shakeY = (Math.random() - 0.5) * this.cameraShake * 0.7;

    let fovBoost = Math.max(-3.5, (this.currentSpeed - 22) * 0.38);
    if (this.timers.fever > 0 || this.timers.headstart > 0) fovBoost = Math.max(fovBoost, 10);
    else if (this.timers.catnip > 0 || this.timers.jetpack > 0) fovBoost = Math.max(fovBoost, 7);
    const targetFov = this.baseFov + fovBoost;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 5.5);
      this.camera.updateProjectionMatrix();
    }

    const camTargetX = this.catX * 0.62;
    const camTargetY = 4.6 + this.catY * 0.72 + (this.timers.jetpack > 0 ? 1.4 : 0);
    const camTargetZ = 7.4 + (this.fatness / 100) * 0.8;
    this.camera.position.x += (camTargetX - this.camera.position.x) * Math.min(1, dt * 8) + shakeX;
    this.camera.position.y += (camTargetY - this.camera.position.y) * Math.min(1, dt * 7) + shakeY;
    this.camera.position.z += (camTargetZ - this.camera.position.z) * Math.min(1, dt * 6);
    this.camera.lookAt(this.catX * 0.45, this.catY + 1.5, -10);
    // Subtle cinematic banking tilt into lane turns!
    this.camera.rotation.z = this.laneTilt * 0.08;

    // 13.5 Versus Mode: Live Multi-Opponent Sync (up to 4 cats!), 3D Rival Rendering, & Countdown!
    let versusHud = null;
    if (this.versus.active && this.mp) {
      this.versus.timeLeft = Math.max(0, this.versus.timeLeft - dt);
      this.mp.sendMyState(dt, {
        x: this.catX,
        y: this.catY,
        distance: this.distance,
        score: this.score,
        fatness: this.fatness,
        isRolling: this.rollTimer > 0,
        isFlying: this.timers.jetpack > 0 || this.timers.headstart > 0,
        baseSpeed: this.baseSpeed,
        baseMult: this.save.data.multiplierLevel || 1,
        elapsed: this.elapsed,
      });

      const opps = this.mp.getOpponents();
      const rivalColorHexMap = new Map();
      const hexList = ['#38bdf8', '#c084fc', '#f43f5e'];

      this.rivalCats.forEach((slot, idx) => {
        const opp = opps[idx];
        if (!opp) {
          slot.model.root.visible = false;
          return;
        }
        rivalColorHexMap.set(opp.id, hexList[idx]);
        const relZ = (this.distance - opp.distance) * 1.9; // Negative = ahead of player!
        slot.model.root.visible = opp.alive && relZ > -56 && relZ < 14;
        if (slot.model.root.visible) {
          slot.model.root.position.x += (opp.x - slot.model.root.position.x) * Math.min(1, dt * 12);
          slot.model.root.position.y += (opp.y - slot.model.root.position.y) * Math.min(1, dt * 12);
          slot.model.root.position.z += (relZ - slot.model.root.position.z) * Math.min(1, dt * 8);
          slot.model.fatness = opp.fatness;
          slot.model.isRolling = !!opp.isRolling;
          slot.model.isFlying = !!opp.isFlying;
          slot.model.isGrounded = opp.y <= 0.1;
          slot.model.update(dt, this.currentSpeed, 0, 'PLAYING');
          slot.halo.rotation.z += dt * 4;
        }
      });

      const sorted = this.mp.getSortedStandings();
      const myId = this.mp.myId;
      const myRank = Math.max(1, sorted.findIndex((p) => p.id === myId) + 1);
      versusHud = {
        timeLeft: Math.ceil(this.versus.timeLeft),
        myRank,
        totalPlayers: sorted.length,
        standings: sorted.map((p, i) => ({
          rank: i + 1,
          isMe: p.id === myId,
          name: p.name,
          score: Math.floor(p.score),
          weightKg: fatnessToKg(p.fatness),
          alive: p.alive,
          color: p.id === myId ? '#facc15' : rivalColorHexMap.get(p.id) || '#38bdf8',
        })),
      };

      // Time up -> Ranked #1 to #4 by score!
      if (this.versus.timeLeft <= 0) {
        const won = myRank === 1;
        this.finishVersusMatch(
          won,
          won ? `🏆 75秒大亂鬥冠軍！第 1 / ${sorted.length} 名` : `🏁 75秒大亂鬥結束！獲得第 ${myRank} / ${sorted.length} 名`,
          won
            ? `你以 ${Math.floor(this.score).toLocaleString()} 分稱霸全場！`
            : `差一點就能搶下第一名，再來一局復仇！`
        );
        return;
      }
    }

    // 14. Push HUD update
    const isBoosting = this.timers.fever > 0 || this.timers.catnip > 0 || this.timers.headstart > 0 || this.timers.jetpack > 0 || this.speedBoostTimer > 0;
    this.cb.onHudUpdate?.({
      score: Math.floor(this.score),
      distance: Math.floor(this.distance),
      fish: this.runFish,
      multiplier: this.getScoreMultiplier(),
      combo: this.combo,
      fatness: this.fatness,
      weightKg: fatnessToKg(this.fatness),
      tier,
      speedKmh: Math.round(this.currentSpeed * 1.35),
      chaserProximity: this.chaserProximity,
      feverCharge: this.feverCharge,
      timers: { ...this.timers },
      hasShield: this.hasShield,
      boxCharges: this.save.data.boxCharges || 0,
      headstartCharges: this.save.data.headstartCharges || 0,
      canHeadstart: this.headstartWindow > 0 && (this.save.data.headstartCharges || 0) > 0 && this.timers.headstart <= 0,
      isBoosting,
      versus: versusHud,
    });
  }

  collectItem(it) {
    it.collected = true;
    const pos = it.mesh.position.clone();
    const mult = this.getScoreMultiplier();

    if (it.type === 'fish') {
      const fishGain = this.timers.fever > 0 ? 2 : 1;
      this.runFish += fishGain;
      this.combo += 1;
      this.comboTimer = 2.6;
      this.score += (15 + Math.min(25, this.combo)) * mult;
      this.addFever(2.8);
      this.audio.playFish(this.combo);
      this.particles.burst(pos, this.timers.fever > 0 ? 0x38bdf8 : 0xfacc15, 6, 5, true);
    } else if (it.type === 'can') {
      // SIGNATURE MECHANIC: Gourmet Tuna Can -> Huge score, BIG fatness gain, slower speed!
      this.runCans += 1;
      const pts = 180 * mult;
      this.score += pts;
      this.addFever(9);
      const prevTier = getFatnessTier(this.fatness).id;
      this.fatness = Math.min(100, this.fatness + 18);
      const nextTier = getFatnessTier(this.fatness);
      this.cat.triggerFatPop();
      this.audio.playCanEat(this.fatness);
      this.particles.burst(pos, 0xf97316, 15, 8, true);
      if (nextTier.id !== prevTier) {
        this.emitPopup(`🥫 變胖成「${nextTier.name}」！+${pts}`, '#fb923c');
      } else {
        this.emitPopup(`🥫 罐罐真香！體重 UP +${pts}`, '#fde047');
      }
      if (this.versus.active && this.mp) {
        this.versus.attacksSent += 1;
        const target = this.mp.sendAttack('can');
        this.audio.playAttackSend();
        this.emitPopup(target ? `😈 空投罐頭攻擊 ${target.name}！` : '😈 空投罐頭攻擊對手！', '#c084fc');
      }
    } else if (it.type === 'churu') {
      const pts = 90 * mult;
      this.score += pts;
      this.addFever(6);
      this.fatness = Math.min(100, this.fatness + 10);
      this.cat.triggerFatPop();
      this.audio.playCanEat(this.fatness);
      this.particles.burst(pos, 0xf472b6, 12, 7, true);
      this.emitPopup(`🍖 肉泥好讚！微變胖 +${pts}`, '#f9a8d4');
    } else if (it.type === 'catnip') {
      this.runDiet += 1;
      this.fatness = Math.max(5, this.fatness - 35);
      this.timers.catnip = this.save.getUpgradeValue('catnip');
      this.chaserProximity = Math.max(0, this.chaserProximity - 0.35);
      this.addFever(12);
      this.audio.playDiet();
      this.audio.playPowerup();
      this.cb.onScreenFlash?.('rgba(74, 222, 128, 0.25)');
      this.particles.burst(pos, 0x4ade80, 18, 9, true);
      this.emitPopup('🌿 貓薄荷暴走！激瘦 + 2x 無敵！', '#4ade80');
    } else if (it.type === 'feather') {
      this.runDiet += 1;
      this.fatness = Math.max(5, this.fatness - 24);
      this.speedBoostTimer = 3.2;
      this.chaserProximity = Math.max(0, this.chaserProximity - 0.45);
      this.score += 75 * mult;
      this.addFever(10);
      this.audio.playDiet();
      this.particles.burst(pos, 0x38bdf8, 15, 8, true);
      this.emitPopup('🎀 追逗貓棒燃脂成功！速度恢復！', '#38bdf8');
    } else if (it.type === 'magnet') {
      this.timers.magnet = this.save.getUpgradeValue('magnet');
      this.audio.playPowerup();
      this.particles.burst(pos, 0xef4444, 14, 7, true);
      this.emitPopup('🧲 魚乾磁鐵啟動！', '#f87171');
    } else if (it.type === 'shield') {
      this.hasShield = true;
      this.audio.playPowerup();
      this.particles.burst(pos, 0xd9a066, 14, 7, false);
      this.emitPopup('📦 獲得紙箱護盾！', '#fcd34d');
    } else if (it.type === 'spring') {
      this.timers.spring = this.save.getUpgradeValue('spring');
      this.audio.playPowerup();
      this.particles.burst(pos, 0x38bdf8, 14, 7, true);
      this.emitPopup('🐾 彈簧貓抓板！超級高跳！', '#38bdf8');
    } else if (it.type === 'jetpack') {
      this.timers.jetpack = this.save.getUpgradeValue('jetpack');
      this.chaserProximity = Math.max(0, this.chaserProximity - 0.5);
      this.audio.playPowerup();
      this.particles.burst(pos, 0xfacc15, 18, 9, true);
      this.emitPopup('🎈 氣球飛船起飛！空中燃脂！', '#fde047');
    } else if (it.type === 'mystery') {
      this.runMysteryBoxes += 1;
      this.audio.playMysteryBox();
      this.particles.spawnShockwave(pos, 0xa78bfa, 4.8);
      this.particles.burst(pos, 0xc084fc, 22, 10, true);
      this.cb.onScreenFlash?.('rgba(168, 85, 247, 0.28)');
      const roll = Math.floor(Math.random() * 5);
      if (roll === 0) {
        this.runFish += 50;
        this.emitPopup('🎁 盲盒大獎：+50 黃金小魚乾！', '#fde047');
      } else if (roll === 1) {
        this.save.grantBoxCharge(1);
        this.emitPopup('🎁 盲盒大獎：備用紙箱護盾 +1！', '#fcd34d');
      } else if (roll === 2) {
        this.timers.catnip = this.save.getUpgradeValue('catnip');
        this.fatness = Math.max(5, this.fatness - 25);
        this.emitPopup('🎁 盲盒大獎：免費貓薄荷暴走！', '#4ade80');
      } else if (roll === 3) {
        this.timers.jetpack = this.save.getUpgradeValue('jetpack');
        this.emitPopup('🎁 盲盒大獎：氣球飛船瞬間升空！', '#38bdf8');
      } else {
        this.fatness = Math.max(5, this.fatness - 40);
        this.score += 300 * mult;
        this.emitPopup(`🎁 盲盒大獎：奇蹟甩肉 +${300 * mult}！`, '#f472b6');
      }
    }
  }

  updateMenu(dt) {
    this.world.update(dt, 4.5);
    this.cat.fatness = this.menuChonkPreview ? 86 : 22;
    this.cat.root.position.set(0, 0, 0);
    this.cat.update(dt, 0, 0, 'MENU');
    this.chaser.root.visible = false;
    this.shadowBlob.position.set(0, 0.035, 0);
    this.shadowBlob.material.color.setHex(0x000000);
    this.shadowBlob.material.opacity = 0.32;
    this.shadowBlob.scale.set(this.menuChonkPreview ? 1.65 : 1.15, this.menuChonkPreview ? 1.85 : 1.35, 1);

    // Gentle front-three-quarter orbit so player sees the cat's cute face & equipped skin!
    this.menuOrbitAngle += dt * 0.32;
    const camX = Math.sin(this.menuOrbitAngle) * 2.1 + 1.1;
    const camZ = -3.8; // Front of cat (-Z is cat forward!)
    this.camera.position.lerp(new THREE.Vector3(camX, 2.05, camZ), Math.min(1, dt * 4));
    this.camera.lookAt(0, 0.95, -0.1);
  }

  loop(now) {
    requestAnimationFrame(this.loop);
    const dt = Math.min(0.05, Math.max(0.001, (now - this.clockLast) / 1000));
    this.clockLast = now;

    if (this.state === 'MENU') {
      this.updateMenu(dt);
      this.particles.update(dt);
    } else if (this.state === 'PLAYING') {
      this.updatePlaying(dt);
      this.particles.update(dt);
    } else if (this.state === 'GAMEOVER') {
      this.particles.update(dt);
      this.cameraShake = Math.max(0, this.cameraShake - dt * 1.8);
    }

    this.renderer.render(this.scene, this.camera);
  }
}
