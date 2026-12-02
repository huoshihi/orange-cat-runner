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

    this.chaser = new GroomerChaserModel();
    this.scene.add(this.chaser.root);

    this.entities = new EntityManager(this.scene);
    this.particles = new ParticleSystem(this.scene);

    // Ground shadow blob under the cat so jumping height is always crystal clear!
    this.shadowBlob = new THREE.Mesh(
      new THREE.CircleGeometry(0.75, 18),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.32 })
    );
    this.shadowBlob.rotation.x = -Math.PI / 2;
    this.shadowBlob.position.y = 0.03;
    this.scene.add(this.shadowBlob);

    // Camera state
    this.cameraShake = 0;
    this.menuOrbitAngle = 0;

    // Input & Swipe tracking
    this.lastSpaceTime = 0;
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
      this.camera.fov = w < h ? 68 : 58;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h, false);
    };
    window.addEventListener('resize', onResize);
    onResize();
  }

  setupControls() {
    window.addEventListener('keydown', (e) => {
      if (this.state === 'GAMEOVER') {
        if (e.code === 'Space' || e.code === 'Enter') {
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
      }
    });

    // Mobile & trackpad swipe controls on canvas
    this.canvas.addEventListener('pointerdown', (e) => {
      this.audio.unlock();
      if (this.state === 'MENU') {
        // Pet the cat on the menu!
        this.cat.triggerPet();
        this.audio.playMeow(1.05 + Math.random() * 0.15);
        this.particles.burst(new THREE.Vector3(0, 1.5, 0), 0xfb7185, 8, 5, true);
        return;
      }
      this.touchStart = { x: e.clientX, y: e.clientY, time: performance.now() };
    });

    this.canvas.addEventListener('pointermove', (e) => {
      if (!this.touchStart || this.state !== 'PLAYING') return;
      const dx = e.clientX - this.touchStart.x;
      const dy = e.clientY - this.touchStart.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 34) {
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
    this.catX = 0;
    this.catY = 0;
    this.velY = 0;
    this.groundY = 0;
    this.wasOnRoof = false;
    this.laneTilt = 0;

    this.rollTimer = 0;
    this.coyoteTimer = 0;
    this.jumpBufferTimer = 0;

    this.fatness = 12; // Starts cute & nimble (4.5kg)
    this.maxWeightKg = Number(fatnessToKg(this.fatness));
    this.grandmaTime = 0;
    this.grandmaSurvived = false;

    this.baseSpeed = PHYSICS.baseSpeed;
    this.currentSpeed = PHYSICS.baseSpeed;
    this.slowDebuffTimer = 0;
    this.speedBoostTimer = 0;

    // Chaser proximity: 0 (safe) -> 1 (caught by Groomer!)
    this.chaserProximity = 0.52; // Dramatic start!
    this.stumbleCooldown = 0;

    // Power-up timers
    this.timers = {
      magnet: 0,
      catnip: 0,
      spring: 0,
      jetpack: 0,
    };
    this.hasShield = false;

    // Score & run stats
    this.score = 0;
    this.distance = 0;
    this.runFish = 0;
    this.runCans = 0;
    this.runSmashes = 0;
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
    this.cat.hasShield = false;
    this.cat.hasMagnet = false;
    this.cat.hasSpring = false;
    this.cat.stumbleFlash = 0;

    this.world.reset();
    this.entities.reset();
    this.particles.clear();
  }

  startGame() {
    this.audio.unlock();
    this.resetRunState();
    this.camera.position.set(0, 5.2, 8.6);
    this.camera.lookAt(0, 1.5, -10);
    this.state = 'PLAYING';
    this.audio.playMeow(1.0);
    this.audio.startBgm();
    this.emitPopup('快逃！別被抓去洗澡！', '#fde047');
    this.cb.onStateChange?.('PLAYING');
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
    this.audio.stopBgm();
    this.resetRunState();
    this.cb.onStateChange?.('MENU');
  }

  applyEquippedSkin() {
    this.cat.applySkin(this.save.data.equippedSkin);
  }

  moveLane(dir) {
    const next = Math.max(0, Math.min(2, this.laneIdx + dir));
    if (next === this.laneIdx) return;
    this.prevLaneIdx = this.laneIdx;
    this.laneIdx = next;
    this.laneTilt = -dir * 0.36;
    this.audio.playLaneSwitch();
  }

  jump() {
    if (this.timers.jetpack > 0) return;
    if (this.catY <= this.groundY + 0.14 || this.coyoteTimer > 0) {
      this.performJump();
    } else {
      // Generous jump input buffer so landing + jump feels ultra-crisp!
      this.jumpBufferTimer = 0.14;
    }
  }

  performJump() {
    const tier = getFatnessTier(this.fatness);
    const isSpring = this.timers.spring > 0;
    const baseVel = isSpring ? PHYSICS.springJumpVelocity : PHYSICS.baseJumpVelocity;
    this.velY = baseVel * (isSpring ? 1.0 : tier.jumpMult);
    this.rollTimer = 0;
    this.coyoteTimer = 0;
    this.jumpBufferTimer = 0;
    this.audio.playJump(isSpring, this.fatness);
    this.particles.burst(new THREE.Vector3(this.catX, this.catY + 0.1, 0), isSpring ? 0x38bdf8 : 0xfef3c7, 7, 5, true);
  }

  rollOrFastDrop() {
    if (this.timers.jetpack > 0) return;
    const tier = getFatnessTier(this.fatness);
    if (this.catY > this.groundY + 0.15) {
      // Subway Surfers fast-drop slam!
      this.velY = PHYSICS.fastDropVelocity;
    }
    this.rollTimer = PHYSICS.rollDuration;
    this.audio.playRoll(tier.chonkSmash);
    if (tier.chonkSmash) {
      this.particles.burst(new THREE.Vector3(this.catX, this.catY + 0.5, 0), 0xf97316, 10, 7, true);
    }
  }

  activateReserveShield() {
    if (this.state !== 'PLAYING' || this.hasShield || this.timers.jetpack > 0) return;
    if (this.save.consumeBoxCharge()) {
      this.hasShield = true;
      this.audio.playPowerup();
      this.particles.burst(new THREE.Vector3(this.catX, this.catY + 0.8, 0), 0xd9a066, 14, 7, false);
      this.emitPopup('📦 紙箱護盾啟動！', '#fcd34d');
      this.cb.onReserveUsed?.();
    } else {
      this.emitPopup('沒有備用紙箱囉！(可到商店補貨)', '#f87171');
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
    return this.timers.catnip > 0 ? base * 2 : base;
  }

  triggerGameOver(reasonTitle, reasonDetail) {
    this.state = 'GAMEOVER';
    this.audio.stopBgm();
    this.audio.playCrash();
    this.cameraShake = 0.55;
    this.particles.burst(new THREE.Vector3(this.catX, this.catY + 0.8, 0), 0xef4444, 22, 11, false);

    const runStats = {
      score: Math.floor(this.score),
      distance: Math.floor(this.distance),
      fish: this.runFish,
      cans: this.runCans,
      smashes: this.runSmashes,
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
    if (this.timers.catnip > 0) {
      // Catnip Zoomies smashes right through anything!
      this.smashObstacle(obs, '🌿 暴走撞飛！+120', '#4ade80');
      return;
    }
    if (this.hasShield) {
      this.hasShield = false;
      this.audio.playShieldBreak();
      this.cameraShake = 0.35;
      this.smashObstacle(obs, '📦 紙箱護盾擋下撞擊！', '#fde047');
      // Clear any immediate nearby obstacle so the player isn't double-hit
      for (const other of this.entities.obstacles) {
        if (!other.smashed && Math.abs(other.mesh.position.z) < 9) {
          other.smashed = true;
          other.smashVel = new THREE.Vector3((Math.random() - 0.5) * 14, 12, -16);
        }
      }
      return;
    }
    this.triggerGameOver(reasonTitle, reasonDetail);
  }

  smashObstacle(obs, label, color) {
    obs.smashed = true;
    obs.smashVel = new THREE.Vector3((Math.random() - 0.5) * 16, 13 + Math.random() * 5, -24);
    this.runSmashes += 1;
    this.score += 120 * this.getScoreMultiplier();
    this.cameraShake = 0.24;
    this.audio.playSmash();
    this.particles.burst(obs.mesh.position.clone().add(new THREE.Vector3(0, 0.8, 0)), 0xf97316, 16, 10, false);
    this.emitPopup(label, color);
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
    for (const k of Object.keys(this.timers)) {
      if (this.timers[k] > 0) this.timers[k] = Math.max(0, this.timers[k] - dt);
    }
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
    const burnRate = this.save.getUpgradeValue('metabolism') + (this.timers.jetpack > 0 ? 3.6 : 0);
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
    if (this.timers.jetpack > 0) speedMult = 1.32;
    if (this.speedBoostTimer > 0) speedMult *= 1.18;
    if (this.slowDebuffTimer > 0) speedMult *= 0.68;

    const targetSpeed = this.baseSpeed * speedMult;
    this.currentSpeed += (targetSpeed - this.currentSpeed) * Math.min(1, dt * 6);
    this.audio.setBgmTempo(this.currentSpeed / 22);

    // 4. Chaser Proximity: Gets closer if you are very fat/slow, retreats when nimble or boosting!
    if (this.timers.jetpack > 0 || this.timers.catnip > 0 || this.speedBoostTimer > 0) {
      this.chaserProximity = Math.max(0, this.chaserProximity - dt * 0.35);
    } else if (this.fatness >= 95) {
      // Megachonk warning! Bath-time Groomer steadily closes in!
      this.chaserProximity += dt * 0.14;
    } else if (this.fatness >= 70) {
      this.chaserProximity += dt * 0.055;
    } else if (this.slowDebuffTimer > 0) {
      this.chaserProximity += dt * 0.16;
    } else {
      this.chaserProximity = Math.max(0, this.chaserProximity - dt * 0.085);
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

    // 6. Horizontal lane movement
    const targetX = LANES[this.laneIdx];
    const prevX = this.catX;
    this.catX += (targetX - this.catX) * Math.min(1, dt * PHYSICS.laneSwitchSpeed);
    this.laneTilt += (0 - this.laneTilt) * Math.min(1, dt * 9);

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
      this.emitPopup('🚛 飛簷走壁！+50', '#38bdf8');
      this.score += 50 * this.getScoreMultiplier();
    }
    this.wasOnRoof = onRoofNow;
    this.groundY = supportY;

    // 8. Vertical physics (Jetpack flight vs Gravity + Coyote + Buffer)
    if (this.timers.jetpack > 0) {
      this.catY += (PHYSICS.jetpackHeight - this.catY) * Math.min(1, dt * 6);
      this.velY = 0;
      this.rollTimer = 0;
    } else {
      const wasGrounded = this.catY <= this.groundY + 0.08;
      this.velY += PHYSICS.gravity * dt;
      this.catY += this.velY * dt;

      if (this.catY <= this.groundY) {
        if (!wasGrounded && this.velY < -14) {
          this.particles.burst(new THREE.Vector3(this.catX, this.groundY + 0.05, 0), 0xfef3c7, 6, 4, true);
        }
        this.catY = this.groundY;
        this.velY = 0;
        this.coyoteTimer = 0.1;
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

    // 10. Check Item Collisions
    const catHitRadius = 1.05 + (this.fatness / 100) * 0.25;
    for (const it of this.entities.items) {
      if (it.collected) continue;
      const dx = Math.abs(this.catX - it.mesh.position.x);
      const dy = Math.abs(this.catY + 0.8 - it.mesh.position.y);
      const dzItem = Math.abs(0 - it.mesh.position.z);
      if (dx < catHitRadius && dy < 1.25 && dzItem < 1.25) {
        this.collectItem(it);
      }
    }

    // 11. Check Obstacle Collisions (skip while flying on Jetpack!)
    if (this.timers.jetpack <= 0) {
      const catHeight = this.rollTimer > 0 ? 0.82 : 1.48;
      const catBottom = this.catY;
      const catTop = this.catY + catHeight;

      for (const o of this.entities.obstacles) {
        if (o.smashed) continue;
        const dx = Math.abs(this.catX - o.mesh.position.x);
        const dzObs = Math.abs(0 - o.mesh.position.z);

        // Skip if player is running safely on top of this van
        if (o.isRoofable && catBottom >= o.height - 0.55) continue;

        // Skip if player is climbing this van's ramp from the front
        if (o.hasRamp && o.mesh.position.z < -o.halfD + 0.8 && catBottom > 0.25) continue;

        if (dx < o.halfW + 0.35 && dzObs < o.halfD + 0.48) {
          // Check vertical overlap
          if (catTop > o.minY + 0.12 && catBottom < o.height - 0.14) {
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

    // 12. Update Cat Visuals, Shadow Blob & Chaser
    this.cat.fatness = this.fatness;
    this.cat.isRolling = this.rollTimer > 0;
    this.cat.isGrounded = this.catY <= this.groundY + 0.1;
    this.cat.isFlying = this.timers.jetpack > 0;
    this.cat.isCatnip = this.timers.catnip > 0;
    this.cat.hasShield = this.hasShield;
    this.cat.hasMagnet = this.timers.magnet > 0;
    this.cat.hasSpring = this.timers.spring > 0;

    this.cat.root.position.set(this.catX, this.catY, 0);
    this.cat.update(dt, this.currentSpeed, this.laneTilt, 'PLAYING');

    const heightAboveGround = Math.max(0, this.catY - this.groundY);
    const shadowScale = Math.max(0.35, 1.0 - heightAboveGround * 0.11) * (1 + (this.fatness / 100) * 0.55);
    this.shadowBlob.position.set(this.catX, this.groundY + 0.035, 0);
    this.shadowBlob.scale.set(shadowScale, shadowScale * 1.2, 1);
    this.shadowBlob.visible = true;

    this.chaser.update(dt, this.catX, this.chaserProximity);

    // 13. Smooth Subway Surfers follow camera
    this.cameraShake = Math.max(0, this.cameraShake - dt * 1.8);
    const shakeX = (Math.random() - 0.5) * this.cameraShake * 0.7;
    const shakeY = (Math.random() - 0.5) * this.cameraShake * 0.7;

    const camTargetX = this.catX * 0.62;
    const camTargetY = 4.6 + this.catY * 0.72 + (this.timers.jetpack > 0 ? 1.4 : 0);
    const camTargetZ = 7.4 + (this.fatness / 100) * 0.8;
    this.camera.position.x += (camTargetX - this.camera.position.x) * Math.min(1, dt * 8) + shakeX;
    this.camera.position.y += (camTargetY - this.camera.position.y) * Math.min(1, dt * 7) + shakeY;
    this.camera.position.z += (camTargetZ - this.camera.position.z) * Math.min(1, dt * 6);
    this.camera.lookAt(this.catX * 0.45, this.catY + 1.5, -10);

    // 14. Push HUD update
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
      timers: { ...this.timers },
      hasShield: this.hasShield,
      boxCharges: this.save.data.boxCharges || 0,
    });
  }

  collectItem(it) {
    it.collected = true;
    const pos = it.mesh.position.clone();
    const mult = this.getScoreMultiplier();

    if (it.type === 'fish') {
      this.runFish += 1;
      this.combo += 1;
      this.comboTimer = 2.4;
      this.score += (15 + Math.min(25, this.combo)) * mult;
      this.audio.playFish(this.combo);
      this.particles.burst(pos, 0xfacc15, 6, 5, true);
    } else if (it.type === 'can') {
      // SIGNATURE MECHANIC: Gourmet Tuna Can -> Huge score, BIG fatness gain, slower speed!
      this.runCans += 1;
      const pts = 180 * mult;
      this.score += pts;
      const prevTier = getFatnessTier(this.fatness).id;
      this.fatness = Math.min(100, this.fatness + 22);
      const nextTier = getFatnessTier(this.fatness);
      this.cat.triggerFatPop();
      this.audio.playCanEat(this.fatness);
      this.particles.burst(pos, 0xf97316, 15, 8, true);
      if (nextTier.id !== prevTier) {
        this.emitPopup(`🥫 變胖成「${nextTier.name}」！+${pts}`, '#fb923c');
      } else {
        this.emitPopup(`🥫 罐罐真香！體重 UP +${pts}`, '#fde047');
      }
    } else if (it.type === 'churu') {
      const pts = 90 * mult;
      this.score += pts;
      this.fatness = Math.min(100, this.fatness + 12);
      this.cat.triggerFatPop();
      this.audio.playCanEat(this.fatness);
      this.particles.burst(pos, 0xf472b6, 12, 7, true);
      this.emitPopup(`🍖 肉泥好讚！微變胖 +${pts}`, '#f9a8d4');
    } else if (it.type === 'catnip') {
      this.runDiet += 1;
      this.fatness = Math.max(5, this.fatness - 35);
      this.timers.catnip = this.save.getUpgradeValue('catnip');
      this.chaserProximity = Math.max(0, this.chaserProximity - 0.35);
      this.audio.playDiet();
      this.audio.playPowerup();
      this.particles.burst(pos, 0x4ade80, 18, 9, true);
      this.emitPopup('🌿 貓薄荷暴走！激瘦 + 2x 無敵！', '#4ade80');
    } else if (it.type === 'feather') {
      this.runDiet += 1;
      this.fatness = Math.max(5, this.fatness - 24);
      this.speedBoostTimer = 3.2;
      this.chaserProximity = Math.max(0, this.chaserProximity - 0.45);
      this.score += 75 * mult;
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
    }
  }

  updateMenu(dt) {
    this.world.update(dt, 4.5);
    this.cat.fatness = 26; // Adorably plump preview pose
    this.cat.root.position.set(0, 0, 0);
    this.cat.update(dt, 0, 0, 'MENU');
    this.chaser.root.visible = false;
    this.shadowBlob.position.set(0, 0.035, 0);
    this.shadowBlob.scale.set(1.15, 1.35, 1);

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
