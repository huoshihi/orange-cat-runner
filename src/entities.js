// 3D Obstacles, Collectibles, Power-ups, Fair Pattern Spawner, and Particle Effects

import * as THREE from '../vendor/three.module.min.js';
import { LANES, PHYSICS } from './config.js';

// Shared materials to keep draw calls & memory crisp
const MAT = {
  gold: new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.6, roughness: 0.25, emissive: 0xca8a04, emissiveIntensity: 0.25 }),
  canRed: new THREE.MeshStandardMaterial({ color: 0xef4444, metalness: 0.35, roughness: 0.35, emissive: 0x991b1b, emissiveIntensity: 0.2 }),
  canMetal: new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.8, roughness: 0.2 }),
  churuPink: new THREE.MeshStandardMaterial({ color: 0xf472b6, roughness: 0.4, emissive: 0xbe185d, emissiveIntensity: 0.2 }),
  catnipGreen: new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.35, emissive: 0x15803d, emissiveIntensity: 0.55 }),
  featherCyan: new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.35, emissive: 0x0369a1, emissiveIntensity: 0.45 }),
  magnetRed: new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.35, emissive: 0x7f1d1d, emissiveIntensity: 0.35 }),
  boxCardboard: new THREE.MeshStandardMaterial({ color: 0xd9a066, roughness: 0.85, emissive: 0x92400e, emissiveIntensity: 0.18 }),
  springBlue: new THREE.MeshStandardMaterial({ color: 0x0ea5e9, metalness: 0.5, roughness: 0.25, emissive: 0x0284c7, emissiveIntensity: 0.5 }),
  barrierYellow: new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.55 }),
  barrierDark: new THREE.MeshStandardMaterial({ color: 0x1c1917, roughness: 0.6 }),
  wood: new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.85 }),
  signBlue: new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.5 }),
  signWhite: new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 }),
  rampStripe: new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.6 }),
  puddleBlue: new THREE.MeshStandardMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.72, roughness: 0.15, emissive: 0x0284c7, emissiveIntensity: 0.2 }),
  bubble: new THREE.MeshStandardMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.85, roughness: 0.1 }),
  roombaBody: new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.5, roughness: 0.3 }),
  roombaLed: new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 1.0 }),
  wheel: new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.8 }),
  glass: new THREE.MeshStandardMaterial({ color: 0xbae6fd, metalness: 0.3, roughness: 0.15 }),
};

const VAN_COLORS = [0x38bdf8, 0xfb923c, 0x34d399, 0xa78bfa, 0xf43f5e, 0xfbbf24];

// --- OBSTACLE FACTORIES ---

function createBarrierMesh() {
  const g = new THREE.Group();
  const legGeo = new THREE.BoxGeometry(0.16, 1.05, 0.24);
  const legL = new THREE.Mesh(legGeo, MAT.barrierDark);
  legL.position.set(-0.92, 0.52, 0);
  const legR = new THREE.Mesh(legGeo, MAT.barrierDark);
  legR.position.set(0.92, 0.52, 0);

  const bar = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.42, 0.24), MAT.barrierYellow);
  bar.position.set(0, 0.82, 0);
  bar.castShadow = true;

  // Black hazard stripes
  for (let i = -2; i <= 2; i++) {
    const s = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.44, 0.26), MAT.barrierDark);
    s.position.set(i * 0.42, 0.82, 0);
    s.rotation.z = 0.28;
    g.add(s);
  }
  g.add(legL, legR, bar);
  return g;
}

function createOverheadMesh() {
  const g = new THREE.Group();
  const postGeo = new THREE.CylinderGeometry(0.1, 0.11, 3.3, 8);
  const postL = new THREE.Mesh(postGeo, MAT.wood);
  postL.position.set(-1.12, 1.65, 0);
  const postR = new THREE.Mesh(postGeo, MAT.wood);
  postR.position.set(1.12, 1.65, 0);

  const board = new THREE.Mesh(new THREE.BoxGeometry(2.45, 1.35, 0.32), MAT.signBlue);
  board.position.set(0, 2.38, 0);
  board.castShadow = true;

  // White accent stripe + downward arrow hint so players immediately know to duck/roll!
  const accent = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.82, 0.36), MAT.signWhite);
  accent.position.set(0, 2.38, 0);

  const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.22, 0.38), MAT.rampStripe);
  stripe.position.set(0, 1.72, 0);

  // Clear downward chevron arrow (▼) facing player so "ROLL!" is readable from afar!
  const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.44, 3), MAT.rampStripe);
  arrow.position.set(0, 2.34, 0.22);
  arrow.rotation.z = Math.PI;
  arrow.rotation.y = Math.PI / 6;

  g.add(postL, postR, board, accent, stripe, arrow);
  return g;
}

function createVanMesh(withRamp = false) {
  const g = new THREE.Group();
  const bodyColor = VAN_COLORS[Math.floor(Math.random() * VAN_COLORS.length)];
  const bodyMat = new THREE.MeshStandardMaterial({ color: bodyColor, roughness: 0.45, metalness: 0.1 });

  const vanLen = 7.4;
  const vanH = PHYSICS.vanRoofHeight;
  const vanW = 2.15;

  // Main cargo box
  const body = new THREE.Mesh(new THREE.BoxGeometry(vanW, vanH - 0.38, vanLen), bodyMat);
  body.position.set(0, (vanH - 0.38) / 2 + 0.38, 0);
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  // Roof deck highlight (clearly shows you can run on top!)
  const roof = new THREE.Mesh(
    new THREE.BoxGeometry(vanW - 0.14, 0.08, vanLen - 0.2),
    MAT.signWhite
  );
  roof.position.set(0, vanH + 0.02, 0);
  roof.receiveShadow = true;
  g.add(roof);

  // Windshield facing player (+Z face)
  const wind = new THREE.Mesh(new THREE.BoxGeometry(vanW - 0.32, 0.78, 0.12), MAT.glass);
  wind.position.set(0, 1.62, vanLen / 2 + 0.02);
  g.add(wind);

  // Headlights facing player
  const lightGeo = new THREE.BoxGeometry(0.36, 0.22, 0.12);
  const hlL = new THREE.Mesh(lightGeo, MAT.gold);
  hlL.position.set(-0.68, 0.82, vanLen / 2 + 0.03);
  const hlR = hlL.clone();
  hlR.position.x = 0.68;
  g.add(hlL, hlR);

  // 4 Wheels
  const wheelGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.26, 12);
  wheelGeo.rotateZ(Math.PI / 2);
  for (const sx of [-1.02, 1.02]) {
    for (const sz of [-2.2, 2.2]) {
      const w = new THREE.Mesh(wheelGeo, MAT.wheel);
      w.position.set(sx, 0.42, sz);
      g.add(w);
    }
  }

  // Optional climbable Ramp at the front (+Z side, approaching player)
  if (withRamp) {
    const rampLen = 4.6;
    const rampSlope = Math.atan2(vanH, rampLen);
    const hyp = Math.hypot(vanH, rampLen);
    const rampBoard = new THREE.Mesh(new THREE.BoxGeometry(vanW - 0.15, 0.16, hyp), MAT.rampStripe);
    rampBoard.position.set(0, vanH / 2, vanLen / 2 + rampLen / 2);
    rampBoard.rotation.x = rampSlope;
    rampBoard.receiveShadow = true;
    g.add(rampBoard);

    // Side rails + bright yellow step markers on ramp so climbable ramps pop visually!
    for (const sx of [-0.95, 0.95]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.3, hyp), MAT.barrierYellow);
      rail.position.set(sx, vanH / 2 + 0.16, vanLen / 2 + rampLen / 2);
      rail.rotation.x = rampSlope;
      g.add(rail);
    }
    for (let s = 0; s < 3; s++) {
      const t = 0.22 + s * 0.28;
      const step = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.08, 0.24), MAT.barrierYellow);
      step.position.set(0, t * vanH + 0.09, vanLen / 2 + (1 - t) * rampLen);
      step.rotation.x = rampSlope;
      g.add(step);
    }
  }

  return g;
}

function createRoombaMesh() {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.02, 0.42, 18), MAT.roombaBody);
  base.position.y = 0.24;
  base.castShadow = true;
  const topRing = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.72, 0.1, 16), MAT.canMetal);
  topRing.position.y = 0.47;
  const led = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 10), MAT.roombaLed);
  led.position.set(0, 0.56, 0.35);
  // Angry eyes on front!
  const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.1, 0.1), MAT.gold);
  eyeL.position.set(-0.34, 0.32, 0.94);
  eyeL.rotation.z = -0.25;
  const eyeR = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.1, 0.1), MAT.gold);
  eyeR.position.set(0.34, 0.32, 0.94);
  eyeR.rotation.z = 0.25;
  // Glowing red danger halo on road so incoming Roombas are super readable!
  const dangerRing = new THREE.Mesh(
    new THREE.RingGeometry(1.06, 1.24, 20),
    new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.65, side: THREE.DoubleSide })
  );
  dangerRing.rotation.x = -Math.PI / 2;
  dangerRing.position.y = 0.04;
  g.add(base, topRing, led, eyeL, eyeR, dangerRing);
  return g;
}

function createPuddleMesh() {
  const g = new THREE.Group();
  const pool = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.12, 0.05, 16), MAT.puddleBlue);
  pool.position.y = 0.03;
  pool.scale.set(1.0, 1, 1.45);
  g.add(pool);

  for (let i = 0; i < 6; i++) {
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.14 + (i % 3) * 0.05, 8, 8), MAT.bubble);
    b.position.set((Math.random() - 0.5) * 1.3, 0.15 + Math.random() * 0.22, (Math.random() - 0.5) * 1.6);
    g.add(b);
  }
  return g;
}

// --- ITEM FACTORIES ---

function createFishMesh() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 10), MAT.gold);
  body.scale.set(1.3, 0.72, 0.45);
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.34, 4), MAT.gold);
  tail.rotation.z = Math.PI / 2;
  tail.position.x = -0.42;
  g.add(body, tail);
  return g;
}

function createCanMesh() {
  const g = new THREE.Group();
  const can = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.56, 16), MAT.canRed);
  const lidTop = new THREE.Mesh(new THREE.CylinderGeometry(0.47, 0.47, 0.08, 16), MAT.canMetal);
  lidTop.position.y = 0.28;
  const lidBot = lidTop.clone();
  lidBot.position.y = -0.28;
  const label = new THREE.Mesh(new THREE.CylinderGeometry(0.475, 0.475, 0.28, 16), MAT.gold);
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.68, 0.045, 8, 20),
    new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.78 })
  );
  ring.rotation.x = Math.PI / 2;
  g.add(can, lidTop, lidBot, label, ring);
  return g;
}

function createChuruMesh() {
  const g = new THREE.Group();
  const stick = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.92, 0.18), MAT.churuPink);
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.24, 0.2), MAT.gold);
  stick.rotation.z = 0.25;
  stripe.rotation.z = 0.25;
  g.add(stick, stripe);
  return g;
}

function createCatnipMesh() {
  const g = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.62, 6), MAT.catnipGreen);
    const ang = (i / 3) * Math.PI * 2;
    leaf.position.set(Math.cos(ang) * 0.2, 0.12, Math.sin(ang) * 0.2);
    leaf.rotation.z = -Math.cos(ang) * 0.65;
    leaf.rotation.x = Math.sin(ang) * 0.65;
    g.add(leaf);
  }
  const aura = new THREE.Mesh(
    new THREE.TorusGeometry(0.62, 0.05, 8, 20),
    new THREE.MeshBasicMaterial({ color: 0x4ade80 })
  );
  aura.rotation.x = Math.PI / 2;
  g.add(aura);
  return g;
}

function createFeatherMesh() {
  const g = new THREE.Group();
  const wand = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1.1, 8), MAT.gold);
  wand.rotation.z = 0.45;
  const f1 = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8), MAT.featherCyan);
  f1.scale.set(0.65, 1.4, 0.35);
  f1.position.set(-0.28, 0.45, 0);
  const f2 = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), MAT.churuPink);
  f2.scale.set(0.65, 1.3, 0.35);
  f2.position.set(-0.08, 0.52, 0.08);
  g.add(wand, f1, f2);
  return g;
}

function createMagnetMesh() {
  const g = new THREE.Group();
  const arc = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.12, 10, 18, Math.PI), MAT.magnetRed);
  const tipL = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.24, 0.22), MAT.canMetal);
  tipL.position.set(-0.38, -0.1, 0);
  const tipR = tipL.clone();
  tipR.position.x = 0.38;
  g.add(arc, tipL, tipR);
  return g;
}

function createShieldItemMesh() {
  const g = new THREE.Group();
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.62, 0.72), MAT.boxCardboard);
  const tape = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.14, 0.18), MAT.gold);
  tape.position.y = 0.28;
  g.add(box, tape);
  return g;
}

function createSpringItemMesh() {
  const g = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const coil = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.075, 8, 16), MAT.springBlue);
    coil.rotation.x = Math.PI / 2;
    coil.position.y = -0.22 + i * 0.22;
    g.add(coil);
  }
  const top = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.1, 14), MAT.gold);
  top.position.y = 0.36;
  g.add(top);
  return g;
}

function createJetpackItemMesh() {
  const g = new THREE.Group();
  const colors = [0xef4444, 0x3b82f6, 0xfacc15];
  const pos = [
    [-0.26, 0.22, 0],
    [0.26, 0.18, 0],
    [0, 0.42, 0.1],
  ];
  for (let i = 0; i < 3; i++) {
    const b = new THREE.Mesh(
      new THREE.SphereGeometry(0.27, 12, 10),
      new THREE.MeshStandardMaterial({ color: colors[i], roughness: 0.25 })
    );
    b.scale.set(0.9, 1.15, 0.9);
    b.position.set(pos[i][0], pos[i][1], pos[i][2]);
    g.add(b);
  }
  return g;
}

function createMysteryBoxMesh() {
  const g = new THREE.Group();
  const boxMat = new THREE.MeshStandardMaterial({
    color: 0x8b5cf6,
    emissive: 0x5b21b6,
    emissiveIntensity: 0.45,
    roughness: 0.3,
    metalness: 0.2,
  });
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.76, 0.76), boxMat);
  const rib1 = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.16, 0.8), MAT.gold);
  const rib2 = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.8, 0.8), MAT.gold);
  const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.22), MAT.gold);
  star.position.y = 0.62;
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.72, 0.05, 8, 20),
    new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.85 })
  );
  ring.rotation.x = Math.PI / 2;
  g.add(box, rib1, rib2, star, ring);
  return g;
}

function createMulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class EntityManager {
  constructor(scene) {
    this.scene = scene;
    this.obstacles = [];
    this.items = [];
    this.nextPatternZ = -42;
    this.skyTrailTimer = 0;
    this.rng = Math.random;
  }

  setSeed(seed) {
    this.rng = seed ? createMulberry32(seed) : Math.random;
  }

  rand() {
    return this.rng();
  }

  reset() {
    for (const o of this.obstacles) this.scene.remove(o.mesh);
    for (const it of this.items) this.scene.remove(it.mesh);
    this.obstacles = [];
    this.items = [];
    this.nextPatternZ = -42; // Friendly warm-up runway before first obstacles!
    this.skyTrailTimer = 0;
    // Welcoming opening fishbone trail in center lane!
    this.spawnFishLine(1, -12, 6, 2.5, 0.95, 0);
  }

  spawnObstacle(type, laneIdx, zPos) {
    let mesh;
    let halfW = 0.95;
    let halfD = 0.45;
    let height = 1.05;
    let minY = 0;
    let speedZ = 0;
    let hasRamp = false;
    let isRoofable = false;

    if (type === 'barrier') {
      mesh = createBarrierMesh();
      halfW = 0.95;
      halfD = 0.42;
      height = 1.08;
    } else if (type === 'overhead') {
      mesh = createOverheadMesh();
      halfW = 1.05;
      halfD = 0.45;
      minY = 1.28; // Player can roll underneath!
      height = 3.2;
    } else if (type === 'van') {
      mesh = createVanMesh(false);
      halfW = 1.05;
      halfD = 3.7;
      height = PHYSICS.vanRoofHeight;
      isRoofable = true;
    } else if (type === 'ramp_van') {
      mesh = createVanMesh(true);
      halfW = 1.05;
      halfD = 3.7;
      height = PHYSICS.vanRoofHeight;
      hasRamp = true;
      isRoofable = true;
    } else if (type === 'roomba') {
      mesh = createRoombaMesh();
      halfW = 0.85;
      halfD = 0.85;
      height = 0.72;
      speedZ = 7.2; // Readable, fun oncoming speed!
    } else if (type === 'puddle') {
      mesh = createPuddleMesh();
      halfW = 0.95;
      halfD = 1.25;
      height = 0.35;
    }

    mesh.position.set(LANES[laneIdx], 0, zPos);
    this.scene.add(mesh);

    const obs = {
      type,
      laneIdx,
      mesh,
      halfW,
      halfD,
      minY,
      height,
      speedZ,
      hasRamp,
      isRoofable,
      smashed: false,
      smashVel: null,
      hitPuddle: false,
      nearMissed: false,
    };
    this.obstacles.push(obs);
    return obs;
  }

  spawnItem(type, laneIdx, zPos, yPos = 0.95) {
    let mesh;
    if (type === 'fish') mesh = createFishMesh();
    else if (type === 'can') mesh = createCanMesh();
    else if (type === 'churu') mesh = createChuruMesh();
    else if (type === 'catnip') mesh = createCatnipMesh();
    else if (type === 'feather') mesh = createFeatherMesh();
    else if (type === 'magnet') mesh = createMagnetMesh();
    else if (type === 'shield') mesh = createShieldItemMesh();
    else if (type === 'spring') mesh = createSpringItemMesh();
    else if (type === 'jetpack') mesh = createJetpackItemMesh();
    else if (type === 'mystery') mesh = createMysteryBoxMesh();

    mesh.position.set(LANES[laneIdx], yPos, zPos);
    this.scene.add(mesh);

    const item = {
      type,
      laneIdx,
      baseY: yPos,
      mesh,
      collected: false,
      phase: Math.random() * Math.PI * 2,
    };
    this.items.push(item);
    return item;
  }

  spawnFishLine(laneIdx, startZ, count, spacing = 2.4, yPos = 0.95, arcPeak = 0) {
    for (let i = 0; i < count; i++) {
      const t = count > 1 ? i / (count - 1) : 0.5;
      const y = yPos + Math.sin(t * Math.PI) * arcPeak;
      this.spawnItem('fish', laneIdx, startZ - i * spacing, y);
    }
  }

  pickRandomPowerup(fatness) {
    // Be helpful: if the player is getting chonky, boost odds of diet items!
    const r = this.rand();
    if (r < 0.13) return 'mystery';
    if (fatness >= 48) {
      if (r < 0.44) return 'catnip';
      if (r < 0.70) return 'feather';
      if (r < 0.80) return 'magnet';
      if (r < 0.89) return 'shield';
      if (r < 0.95) return 'spring';
      return 'jetpack';
    }
    if (r < 0.28) return 'catnip';
    if (r < 0.46) return 'feather';
    if (r < 0.63) return 'magnet';
    if (r < 0.78) return 'shield';
    if (r < 0.90) return 'spring';
    return 'jetpack';
  }

  spawnPattern(zStart, difficulty, fatness) {
    // Friendlier warm-up patterns for the first ~200m so players get into a fun flow!
    const easyPool = [0, 1, 2, 5];
    const patternType =
      difficulty < 0.15
        ? easyPool[Math.floor(this.rand() * easyPool.length)]
        : Math.floor(this.rand() * 7);
    const lanes = [0, 1, 2];
    const shuffle = () => [...lanes].sort(() => this.rand() - 0.5);
    const [L0, L1, L2] = shuffle();

    if (patternType === 0) {
      // Classic Ramp Van + Chained Roof Fishbones + Tempting Can on ground!
      this.spawnObstacle('ramp_van', L0, zStart - 6);
      this.spawnObstacle('van', L0, zStart - 15.5);
      this.spawnFishLine(L0, zStart - 3.5, 6, 2.3, PHYSICS.vanRoofHeight + 0.95, 0);
      // Put a powerup or diet item at the end of the van roof!
      this.spawnItem(this.pickRandomPowerup(fatness), L0, zStart - 18.2, PHYSICS.vanRoofHeight + 1.0);

      // Ground lanes: one blocked by van, one with barrier + tempting tuna can!
      this.spawnObstacle('van', L1, zStart - 8);
      this.spawnObstacle('barrier', L2, zStart - 5);
      this.spawnItem('can', L2, zStart - 11.5, 0.95);
      this.spawnItem('churu', L2, zStart - 15.5, 0.95);
      return 26;
    }

    if (patternType === 1) {
      // Temptation Alley: Greedy Tuna Cans vs Safe Diet Feather!
      this.spawnObstacle('barrier', L0, zStart - 2);
      this.spawnFishLine(L0, zStart + 1, 4, 2.0, 0.95, 1.4); // Jump arc!
      this.spawnItem('can', L0, zStart - 9, 0.95);
      this.spawnItem('can', L0, zStart - 13, 0.95);

      this.spawnObstacle('overhead', L1, zStart - 6);
      this.spawnItem(fatness > 35 ? 'feather' : 'catnip', L1, zStart - 10.5, 0.95);

      this.spawnObstacle('van', L2, zStart - 9);
      return 22;
    }

    if (patternType === 2) {
      // Hurdle & Roll Rhythm (Subway Surfers classic combo)
      this.spawnObstacle('barrier', L0, zStart - 2);
      this.spawnObstacle('overhead', L1, zStart - 2);
      this.spawnObstacle('barrier', L2, zStart - 2);
      this.spawnFishLine(L0, zStart + 0.4, 3, 2.1, 0.95, 1.35);

      this.spawnObstacle('overhead', L0, zStart - 11);
      this.spawnObstacle('barrier', L1, zStart - 11);
      this.spawnItem('churu', L1, zStart - 15, 0.95);
      this.spawnItem('can', L2, zStart - 11, 0.95);
      if (Math.random() < 0.45) {
        this.spawnItem(this.pickRandomPowerup(fatness), L0, zStart - 15.5, 0.95);
      }
      return 23;
    }

    if (patternType === 3) {
      // Moving Roomba Dash!
      this.spawnObstacle('roomba', L0, zStart - 12);
      this.spawnObstacle('van', L1, zStart - 8);
      this.spawnFishLine(L2, zStart - 2, 5, 2.3, 0.95, 0);
      this.spawnItem('can', L2, zStart - 15.5, 0.95);
      if (difficulty > 0.3) {
        this.spawnObstacle('barrier', L2, zStart - 19);
      }
      return 25;
    }

    if (patternType === 4) {
      // Double Vans with Center Gauntlet (Soap Puddle + Rewards)
      this.spawnObstacle('van', L0, zStart - 7);
      this.spawnObstacle('van', L2, zStart - 7);
      this.spawnObstacle('puddle', L1, zStart - 4);
      this.spawnFishLine(L1, zStart - 2, 3, 1.9, 1.0, 1.45);
      this.spawnItem(Math.random() < 0.55 ? 'can' : this.pickRandomPowerup(fatness), L1, zStart - 11, 0.95);
      this.spawnObstacle('overhead', L1, zStart - 16);
      return 24;
    }

    if (patternType === 5) {
      // Gourmet Buffet + Diet Rescue!
      this.spawnItem('can', 0, zStart - 4, 0.95);
      this.spawnItem('churu', 1, zStart - 4, 0.95);
      this.spawnItem('can', 2, zStart - 4, 0.95);
      this.spawnObstacle('barrier', L0, zStart - 11);
      this.spawnObstacle('puddle', L1, zStart - 11);
      this.spawnObstacle('overhead', L2, zStart - 11);
      this.spawnItem(fatness > 30 ? 'feather' : this.pickRandomPowerup(fatness), L2, zStart - 16, 0.95);
      return 23;
    }

    // Pattern 6: Staggered Ramp Climb + Moving Roomba
    this.spawnObstacle('ramp_van', L1, zStart - 6);
    this.spawnFishLine(L1, zStart - 3.5, 5, 2.2, PHYSICS.vanRoofHeight + 0.95, 0);
    this.spawnObstacle('roomba', L0, zStart - 14);
    this.spawnObstacle('puddle', L2, zStart - 7);
    this.spawnItem('can', L2, zStart - 12, 0.95);
    return 24;
  }

  update(dt, speed, difficulty, fatness, isFlying, catPos, hasMagnet) {
    const moveZ = speed * dt;
    this.nextPatternZ += moveZ;

    // Spawn new road patterns far ahead with comfortable breathing room!
    while (this.nextPatternZ > -112) {
      const patternLen = this.spawnPattern(this.nextPatternZ, difficulty, fatness);
      this.nextPatternZ -= patternLen + Math.max(4.5, 9.5 - difficulty * 4.2);
    }

    // Spawn sky-fishbone trails during Balloon Jetpack flight!
    if (isFlying) {
      this.skyTrailTimer -= dt;
      if (this.skyTrailTimer <= 0) {
        this.skyTrailTimer = 0.42;
        const lane = Math.floor(Math.random() * 3);
        this.spawnFishLine(lane, -56, 4, 2.3, PHYSICS.jetpackHeight + 0.45, 0);
      }
    }

    // Move & cleanup obstacles
    for (let i = this.obstacles.length - 1; i >= 0; i--) {
      const o = this.obstacles[i];
      if (o.smashed) {
        o.mesh.position.addScaledVector(o.smashVel, dt);
        o.smashVel.y -= 35 * dt;
        o.mesh.rotation.x += dt * 7;
        o.mesh.rotation.z += dt * 5;
        if (o.mesh.position.y < -5 || o.mesh.position.z > 20) {
          this.scene.remove(o.mesh);
          this.obstacles.splice(i, 1);
        }
        continue;
      }

      o.mesh.position.z += moveZ + o.speedZ * dt;
      if (o.type === 'roomba') {
        o.mesh.rotation.y += dt * 4;
      }
      if (o.mesh.position.z > 16) {
        this.scene.remove(o.mesh);
        this.obstacles.splice(i, 1);
      }
    }

    // Move, spin, magnet-pull, & cleanup items
    const timeNow = performance.now() * 0.004;
    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i];
      if (it.collected) {
        this.scene.remove(it.mesh);
        this.items.splice(i, 1);
        continue;
      }

      it.mesh.position.z += moveZ;
      it.mesh.rotation.y += dt * (it.type === 'fish' ? 3.4 : 2.6);
      it.mesh.position.y = it.baseY + Math.sin(timeNow + it.phase) * 0.14;

      // Magnet pulls ALL fishbones across 3 lanes; plus built-in gentle micro-magnetism for silky pickups!
      if (it.type === 'fish') {
        const dx = catPos.x - it.mesh.position.x;
        const dy = catPos.y + 0.8 - it.mesh.position.y;
        const dz = catPos.z - it.mesh.position.z;
        const distSq = dx * dx + dy * dy + dz * dz;
        if (hasMagnet && distSq < 210 && it.mesh.position.z < 5) {
          const pull = Math.min(1, dt * 15);
          it.mesh.position.x += dx * pull;
          it.baseY += dy * pull;
          it.mesh.position.y = it.baseY;
          it.mesh.position.z += dz * pull * 0.75;
        } else if (distSq < 6.2 && Math.abs(dx) < 1.55) {
          // Subtle natural magnetic snap so collecting coin trails feels effortless!
          const pull = Math.min(1, dt * 14);
          it.mesh.position.x += dx * pull;
          it.baseY += dy * pull;
          it.mesh.position.y = it.baseY;
        }
      }

      if (it.mesh.position.z > 12) {
        this.scene.remove(it.mesh);
        this.items.splice(i, 1);
      }
    }
  }
}

// --- 3D PARTICLE SYSTEM ---

export class ParticleSystem {
  constructor(scene) {
    this.scene = scene;
    this.particles = [];
    this.shockwaves = [];
    this.boxGeo = new THREE.BoxGeometry(0.18, 0.18, 0.18);
    this.sphereGeo = new THREE.SphereGeometry(0.13, 6, 6);
    this.ringGeo = new THREE.RingGeometry(0.45, 0.72, 24);
  }

  spawnShockwave(pos, colorHex = 0xf97316, maxScale = 4.2) {
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(this.ringGeo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(pos.x, pos.y + 0.08, pos.z);
    this.scene.add(mesh);
    this.shockwaves.push({ mesh, life: 0.38, maxLife: 0.38, maxScale });
  }

  burst(pos, colorHex, count = 12, speed = 8, isSphere = true) {
    const mat = new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 1 });
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(isSphere ? this.sphereGeo : this.boxGeo, mat.clone());
      mesh.position.copy(pos);
      const vel = new THREE.Vector3(
        (Math.random() - 0.5) * speed * 1.4,
        Math.random() * speed * 0.9 + 2.5,
        (Math.random() - 0.5) * speed * 1.2
      );
      this.scene.add(mesh);
      this.particles.push({
        mesh,
        vel,
        life: 0.45 + Math.random() * 0.35,
        maxLife: 0.75,
        gravity: isSphere ? -14 : -26,
      });
    }
  }

  update(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        p.mesh.material.dispose();
        this.particles.splice(i, 1);
        continue;
      }
      p.vel.y += p.gravity * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.mesh.rotation.x += dt * 8;
      p.mesh.rotation.y += dt * 6;
      const ratio = Math.max(0, p.life / p.maxLife);
      p.mesh.scale.setScalar(ratio);
      p.mesh.material.opacity = ratio;
    }

    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const s = this.shockwaves[i];
      s.life -= dt;
      if (s.life <= 0) {
        this.scene.remove(s.mesh);
        s.mesh.material.dispose();
        this.shockwaves.splice(i, 1);
        continue;
      }
      const p = 1 - s.life / s.maxLife;
      const sc = 0.6 + p * s.maxScale;
      s.mesh.scale.set(sc, sc, 1);
      s.mesh.material.opacity = (1 - p) * 0.85;
    }
  }

  clear() {
    for (const p of this.particles) {
      this.scene.remove(p.mesh);
      p.mesh.material.dispose();
    }
    for (const s of this.shockwaves) {
      this.scene.remove(s.mesh);
      s.mesh.material.dispose();
    }
    this.particles = [];
    this.shockwaves = [];
  }
}
