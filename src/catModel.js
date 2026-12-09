// Expressive 3D Orange Tabby Cat with dynamic fatness morphing, accessories, powerup visuals,
// and the Bath-Time Groomer Chaser!

import * as THREE from '../vendor/three.module.min.js';
import { getFatnessTier, SKINS } from './config.js';

export class OrangeCatModel {
  constructor() {
    this.root = new THREE.Group();
    this.bodyPivot = new THREE.Group();
    this.root.add(this.bodyPivot);

    this.fatness = 12; // 0..100
    this.visualFatness = 12;
    this.popBounce = 0; // Elastic pop when eating a can
    this.petBounce = 0; // Cute hop when petted on menu
    this.squash = 0; // Positive = jump stretch, negative = landing/slam squash
    this.runCycle = 0;
    this.rollSpin = 0;
    this.isRolling = false;
    this.isGrounded = true;
    this.isFlying = false;
    this.isCatnip = false;
    this.isFever = false;
    this.hasShield = false;
    this.hasMagnet = false;
    this.hasSpring = false;
    this.stumbleFlash = 0;

    // Materials (swapped on skin change)
    this.furMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.72, metalness: 0.04 });
    this.stripeMat = new THREE.MeshStandardMaterial({ color: 0xc2410c, roughness: 0.78 });
    this.bellyMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.75 });
    this.pinkMat = new THREE.MeshStandardMaterial({ color: 0xfb7185, roughness: 0.55 });
    this.darkMat = new THREE.MeshStandardMaterial({ color: 0x1c1917, roughness: 0.3 });
    this.whiteMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3 });
    this.eyeHighlightMat = new THREE.MeshBasicMaterial({ color: 0xffffff });

    this.buildCat();
    this.buildAccessories();
    this.buildPowerupVisuals();
    this.applySkin('classic');
  }

  buildCat() {
    // --- TORSO (scales dynamically with fatness!) ---
    this.torsoGroup = new THREE.Group();
    this.torsoGroup.position.set(0, 0.78, 0);
    this.bodyPivot.add(this.torsoGroup);

    const torsoGeo = new THREE.SphereGeometry(0.56, 20, 16);
    torsoGeo.scale(0.95, 0.88, 1.38);
    this.torsoMesh = new THREE.Mesh(torsoGeo, this.furMat);
    this.torsoMesh.castShadow = true;
    this.torsoMesh.receiveShadow = true;
    this.torsoGroup.add(this.torsoMesh);

    // Cream belly patch (bulges downward/outward as fatness rises)
    const bellyGeo = new THREE.SphereGeometry(0.47, 16, 14);
    bellyGeo.scale(0.88, 0.78, 1.18);
    this.bellyMesh = new THREE.Mesh(bellyGeo, this.bellyMat);
    this.bellyMesh.position.set(0, -0.14, 0.04);
    this.torsoGroup.add(this.bellyMesh);

    // Tabby back stripes (3 cute arches across the spine)
    for (let i = -1; i <= 1; i++) {
      const stripeGeo = new THREE.TorusGeometry(0.46, 0.055, 8, 18, Math.PI * 0.9);
      const stripe = new THREE.Mesh(stripeGeo, this.stripeMat);
      stripe.position.set(0, 0.06, i * 0.28);
      stripe.rotation.z = Math.PI * 0.05;
      stripe.scale.set(1.02, 0.96, 1.0);
      this.torsoGroup.add(stripe);
    }

    // Chubby cheeks / haunches for extra cuteness from behind
    const rumpGeo = new THREE.SphereGeometry(0.32, 14, 12);
    const rumpL = new THREE.Mesh(rumpGeo, this.furMat);
    rumpL.position.set(-0.22, -0.05, 0.56);
    const rumpR = new THREE.Mesh(rumpGeo, this.furMat);
    rumpR.position.set(0.22, -0.05, 0.56);
    this.torsoGroup.add(rumpL, rumpR);

    // --- HEAD ---
    this.headGroup = new THREE.Group();
    this.headGroup.position.set(0, 1.12, -0.66);
    this.bodyPivot.add(this.headGroup);

    const headGeo = new THREE.SphereGeometry(0.44, 20, 16);
    headGeo.scale(1.08, 0.96, 0.98);
    const headMesh = new THREE.Mesh(headGeo, this.furMat);
    headMesh.castShadow = true;
    this.headGroup.add(headMesh);

    // Cheeks / muzzle
    const muzzleGeo = new THREE.SphereGeometry(0.16, 12, 10);
    const muzzleL = new THREE.Mesh(muzzleGeo, this.bellyMat);
    muzzleL.position.set(-0.12, -0.1, -0.37);
    const muzzleR = new THREE.Mesh(muzzleGeo, this.bellyMat);
    muzzleR.position.set(0.12, -0.1, -0.37);
    this.headGroup.add(muzzleL, muzzleR);

    // Pink nose
    const noseGeo = new THREE.ConeGeometry(0.065, 0.08, 4);
    const nose = new THREE.Mesh(noseGeo, this.pinkMat);
    nose.position.set(0, -0.02, -0.46);
    nose.rotation.x = Math.PI * 0.5;
    nose.rotation.y = Math.PI * 0.25;
    this.headGroup.add(nose);

    // Forehead tabby stripes
    for (let i = -1; i <= 1; i++) {
      const fStripe = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.14, 0.06), this.stripeMat);
      fStripe.position.set(i * 0.11, 0.25, -0.36);
      fStripe.rotation.x = -0.35;
      fStripe.rotation.z = i * -0.18;
      this.headGroup.add(fStripe);
    }

    // Eyes (front of head: -Z direction is forward!)
    const eyeGeo = new THREE.SphereGeometry(0.085, 12, 10);
    this.eyeL = new THREE.Mesh(eyeGeo, this.darkMat);
    this.eyeL.position.set(-0.18, 0.07, -0.39);
    this.eyeR = new THREE.Mesh(eyeGeo, this.darkMat);
    this.eyeR.position.set(0.18, 0.07, -0.39);

    const sparkleGeo = new THREE.SphereGeometry(0.028, 8, 8);
    const spL = new THREE.Mesh(sparkleGeo, this.eyeHighlightMat);
    spL.position.set(-0.2, 0.1, -0.46);
    const spR = new THREE.Mesh(sparkleGeo, this.eyeHighlightMat);
    spR.position.set(0.16, 0.1, -0.46);
    this.headGroup.add(this.eyeL, this.eyeR, spL, spR);

    // Whiskers
    const whiskerGeo = new THREE.CylinderGeometry(0.009, 0.009, 0.34, 6);
    for (const side of [-1, 1]) {
      for (let k = -1; k <= 1; k++) {
        const w = new THREE.Mesh(whiskerGeo, this.whiteMat);
        w.position.set(side * 0.36, -0.08 + k * 0.055, -0.35);
        w.rotation.z = Math.PI / 2 + side * k * 0.16;
        w.rotation.y = side * -0.25;
        this.headGroup.add(w);
      }
    }

    // Ears (with pink inner triangles)
    const earGeo = new THREE.ConeGeometry(0.17, 0.34, 4);
    const innerEarGeo = new THREE.ConeGeometry(0.1, 0.22, 4);

    this.earL = new THREE.Group();
    this.earL.position.set(-0.28, 0.36, -0.04);
    this.earL.rotation.z = 0.28;
    const earLOuter = new THREE.Mesh(earGeo, this.furMat);
    earLOuter.rotation.y = Math.PI * 0.25;
    earLOuter.castShadow = true;
    const earLInner = new THREE.Mesh(innerEarGeo, this.pinkMat);
    earLInner.position.set(0, -0.02, -0.055);
    earLInner.rotation.y = Math.PI * 0.25;
    this.earL.add(earLOuter, earLInner);

    this.earR = new THREE.Group();
    this.earR.position.set(0.28, 0.36, -0.04);
    this.earR.rotation.z = -0.28;
    const earROuter = new THREE.Mesh(earGeo, this.furMat);
    earROuter.rotation.y = Math.PI * 0.25;
    earROuter.castShadow = true;
    const earRInner = new THREE.Mesh(innerEarGeo, this.pinkMat);
    earRInner.position.set(0, -0.02, -0.055);
    earRInner.rotation.y = Math.PI * 0.25;
    this.earR.add(earROuter, earRInner);

    this.headGroup.add(this.earL, this.earR);

    // Cute red collar with golden bell
    const collarGeo = new THREE.TorusGeometry(0.32, 0.048, 8, 20);
    const collarMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.4 });
    const collar = new THREE.Mesh(collarGeo, collarMat);
    collar.position.set(0, -0.32, 0.08);
    collar.rotation.x = Math.PI * 0.55;
    this.headGroup.add(collar);

    const bellMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.65, roughness: 0.25 });
    const bell = new THREE.Mesh(new THREE.SphereGeometry(0.085, 12, 10), bellMat);
    bell.position.set(0, -0.36, -0.26);
    this.headGroup.add(bell);

    // --- TAIL (articulated, striped, upright & happy!) ---
    this.tailGroup = new THREE.Group();
    this.tailGroup.position.set(0, 0.94, 0.72);
    this.bodyPivot.add(this.tailGroup);

    const tailSeg1 = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 0.48, 10), this.furMat);
    tailSeg1.position.set(0, 0.2, 0.15);
    tailSeg1.rotation.x = 0.58;
    tailSeg1.castShadow = true;

    const tailStripe = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.098, 0.13, 10), this.stripeMat);
    tailStripe.position.set(0, 0.35, 0.25);
    tailStripe.rotation.x = 0.4;

    const tailTip = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 10), this.bellyMat);
    tailTip.position.set(0, 0.52, 0.34);

    this.tailGroup.add(tailSeg1, tailStripe, tailTip);

    // --- 4 PAWS (with white socks & pink toe beans!) ---
    this.paws = [];
    const pawPositions = [
      { x: -0.29, z: -0.45, phase: 0 },      // Front Left
      { x: 0.29, z: -0.45, phase: Math.PI }, // Front Right
      { x: -0.31, z: 0.44, phase: Math.PI }, // Back Left
      { x: 0.31, z: 0.44, phase: 0 },        // Back Right
    ];

    for (const cfg of pawPositions) {
      const pawPivot = new THREE.Group();
      pawPivot.position.set(cfg.x, 0.42, cfg.z);
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.09, 0.36, 10), this.furMat);
      leg.position.y = -0.16;
      leg.castShadow = true;

      const sock = new THREE.Mesh(new THREE.SphereGeometry(0.115, 10, 10), this.bellyMat);
      sock.scale.set(1.0, 0.72, 1.25);
      sock.position.set(0, -0.34, -0.04);

      const springRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.14, 0.032, 8, 14),
        new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.8 })
      );
      springRing.rotation.x = Math.PI / 2;
      springRing.position.set(0, -0.36, -0.02);
      springRing.visible = false;

      pawPivot.add(leg, sock, springRing);
      this.bodyPivot.add(pawPivot);
      this.paws.push({ pivot: pawPivot, baseX: cfg.x, baseZ: cfg.z, phase: cfg.phase, springRing });
    }
  }

  buildAccessories() {
    this.accessoryMap = {};

    // 1. Sushi Headband
    const headband = new THREE.Group();
    const band = new THREE.Mesh(
      new THREE.TorusGeometry(0.41, 0.055, 8, 22),
      new THREE.MeshStandardMaterial({ color: 0xfef2f2, roughness: 0.5 })
    );
    band.position.set(0, 0.16, -0.02);
    band.rotation.x = Math.PI * 0.48;
    const emblem = new THREE.Mesh(
      new THREE.CircleGeometry(0.1, 14),
      new THREE.MeshStandardMaterial({ color: 0xdc2626 })
    );
    emblem.position.set(0, 0.19, -0.45);
    emblem.rotation.y = Math.PI;
    const knotL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.28, 0.04), new THREE.MeshStandardMaterial({ color: 0xfef2f2 }));
    knotL.position.set(-0.08, 0.12, 0.43);
    knotL.rotation.z = 0.35;
    const knotR = knotL.clone();
    knotR.position.x = 0.08;
    knotR.rotation.z = -0.35;
    headband.add(band, emblem, knotL, knotR);
    headband.visible = false;
    this.headGroup.add(headband);
    this.accessoryMap.headband = headband;

    // 2. Cool Sunglasses
    const shades = new THREE.Group();
    const lensMat = new THREE.MeshStandardMaterial({ color: 0x09090b, metalness: 0.7, roughness: 0.15 });
    const frameMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.5, roughness: 0.3 });
    const lensL = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 0.05), lensMat);
    lensL.position.set(-0.18, 0.07, -0.46);
    const lensR = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 0.05), lensMat);
    lensR.position.set(0.18, 0.07, -0.46);
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.04, 0.05), frameMat);
    bridge.position.set(0, 0.1, -0.46);
    shades.add(lensL, lensR, bridge);
    shades.visible = false;
    this.headGroup.add(shades);
    this.accessoryMap.sunglasses = shades;

    // 3. Wizard Hat
    const wizard = new THREE.Group();
    const wizMat = new THREE.MeshStandardMaterial({ color: 0x4f46e5, roughness: 0.6 });
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.5, roughness: 0.3 });
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.48, 0.06, 20), wizMat);
    brim.position.set(0, 0.4, 0);
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.29, 0.68, 16), wizMat);
    cone.position.set(0, 0.72, 0.03);
    cone.rotation.x = 0.12;
    const hatBand = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.04, 8, 18), goldMat);
    hatBand.position.set(0, 0.44, 0);
    hatBand.rotation.x = Math.PI / 2;
    wizard.add(brim, cone, hatBand);
    wizard.visible = false;
    this.headGroup.add(wizard);
    this.accessoryMap.wizard = wizard;

    // 4. Royal Crown + Cape
    const crown = new THREE.Group();
    const crownBase = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.2, 0.2, 8), goldMat);
    crownBase.position.set(0, 0.48, 0);
    const gem = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.07),
      new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0x991b1b, emissiveIntensity: 0.5 })
    );
    gem.position.set(0, 0.5, -0.22);
    crown.add(crownBase, gem);
    crown.visible = false;
    this.headGroup.add(crown);

    const cape = new THREE.Mesh(
      new THREE.BoxGeometry(0.75, 0.06, 0.95),
      new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.65 })
    );
    cape.position.set(0, 0.42, 0.25);
    cape.rotation.x = -0.18;
    cape.visible = false;
    this.torsoGroup.add(cape);
    this.accessoryMap.crown = {
      setVisible(v) {
        crown.visible = v;
        cape.visible = v;
      },
    };

    // 5. Astronaut Helmet
    const astro = new THREE.Group();
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.56, 20, 16),
      new THREE.MeshPhysicalMaterial({
        color: 0xe0f2fe,
        transparent: true,
        opacity: 0.35,
        roughness: 0.1,
        metalness: 0.1,
      })
    );
    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(0.39, 0.055, 8, 20),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.6, roughness: 0.3 })
    );
    rim.position.y = -0.34;
    rim.rotation.x = Math.PI / 2;
    astro.add(dome, rim);
    astro.visible = false;
    this.headGroup.add(astro);
    this.accessoryMap.astro = astro;
  }

  buildPowerupVisuals() {
    // Cardboard Box Shield around cat!
    this.shieldGroup = new THREE.Group();
    const boxMat = new THREE.MeshStandardMaterial({
      color: 0xd9a066,
      roughness: 0.85,
      transparent: true,
      opacity: 0.84,
      side: THREE.DoubleSide,
    });
    const wallFB = new THREE.BoxGeometry(1.5, 0.82, 0.08);
    const wallLR = new THREE.BoxGeometry(0.08, 0.82, 1.85);
    const front = new THREE.Mesh(wallFB, boxMat);
    front.position.set(0, 0.72, -0.92);
    const back = new THREE.Mesh(wallFB, boxMat);
    back.position.set(0, 0.72, 0.92);
    const left = new THREE.Mesh(wallLR, boxMat);
    left.position.set(-0.75, 0.72, 0);
    const right = new THREE.Mesh(wallLR, boxMat);
    right.position.set(0.75, 0.72, 0);
    const glowRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.15, 0.045, 8, 28),
      new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.75 })
    );
    glowRing.rotation.x = Math.PI / 2;
    glowRing.position.y = 0.65;
    this.shieldGroup.add(front, back, left, right, glowRing);
    this.shieldGroup.visible = false;
    this.bodyPivot.add(this.shieldGroup);

    // Balloon Jetpack!
    this.jetpackGroup = new THREE.Group();
    this.jetpackGroup.position.set(0, 1.35, 0.1);
    const colors = [0xef4444, 0x3b82f6, 0xfacc15];
    const offsets = [
      [-0.4, 1.25, 0.08],
      [0.4, 1.2, 0.08],
      [0, 1.48, -0.05],
    ];
    const stringMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
    for (let i = 0; i < 3; i++) {
      const b = new THREE.Mesh(
        new THREE.SphereGeometry(0.36, 14, 12),
        new THREE.MeshStandardMaterial({ color: colors[i], roughness: 0.25, metalness: 0.1 })
      );
      b.scale.set(0.92, 1.15, 0.92);
      b.position.set(offsets[i][0], offsets[i][1], offsets[i][2]);
      const str = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 1.15, 6), stringMat);
      str.position.set(offsets[i][0] * 0.5, offsets[i][1] * 0.5, offsets[i][2] * 0.5);
      str.rotation.z = -offsets[i][0] * 0.35;
      this.jetpackGroup.add(b, str);
    }
    this.jetpackGroup.visible = false;
    this.bodyPivot.add(this.jetpackGroup);

    // Floating Magnet Aura
    this.magnetGroup = new THREE.Group();
    this.magnetGroup.position.set(0, 1.9, 0.15);
    const magArc = new THREE.Mesh(
      new THREE.TorusGeometry(0.28, 0.075, 10, 18, Math.PI),
      new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0x991b1b, emissiveIntensity: 0.45 })
    );
    const tipMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.7, roughness: 0.2 });
    const tipL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.14), tipMat);
    tipL.position.set(-0.28, -0.06, 0);
    const tipR = tipL.clone();
    tipR.position.x = 0.28;
    this.magnetGroup.add(magArc, tipL, tipR);
    this.magnetGroup.visible = false;
    this.bodyPivot.add(this.magnetGroup);

    // Catnip Zoomies Golden Aura Ring
    this.catnipAura = new THREE.Mesh(
      new THREE.TorusGeometry(0.98, 0.055, 8, 28),
      new THREE.MeshBasicMaterial({ color: 0x4ade80, transparent: true, opacity: 0.85 })
    );
    this.catnipAura.position.set(0, 0.82, 0);
    this.catnipAura.visible = false;
    this.bodyPivot.add(this.catnipAura);
  }

  applySkin(skinId) {
    const skin = SKINS.find((s) => s.id === skinId) || SKINS[0];
    this.furMat.color.setHex(skin.furColor);
    this.stripeMat.color.setHex(skin.stripeColor);
    this.bellyMat.color.setHex(skin.bellyColor);

    for (const key of Object.keys(this.accessoryMap)) {
      const acc = this.accessoryMap[key];
      const show = key === skin.accessory;
      if (typeof acc.setVisible === 'function') acc.setVisible(show);
      else acc.visible = show;
    }
  }

  triggerFatPop() {
    this.popBounce = 1.0;
  }

  triggerPet() {
    this.petBounce = 1.0;
  }

  triggerSquash(amount) {
    // +amount stretches vertically (jump takeoff), -amount squashes wide (landing/slam)
    this.squash = amount;
  }

  update(dt, speed, laneTilt, state = 'PLAYING') {
    // Smooth fatness interpolation
    this.visualFatness += (this.fatness - this.visualFatness) * Math.min(1, dt * 6.5);
    this.popBounce = Math.max(0, this.popBounce - dt * 3.2);
    this.petBounce = Math.max(0, this.petBounce - dt * 3.0);
    this.squash += (0 - this.squash) * Math.min(1, dt * 13);
    if (this.stumbleFlash > 0) this.stumbleFlash = Math.max(0, this.stumbleFlash - dt);

    const fNorm = this.visualFatness / 100;
    const tier = getFatnessTier(this.visualFatness);

    // Continuous smooth scaling between sleek (0) and hilarious Megachonk sphere (100)!
    const popElastic = Math.sin(this.popBounce * Math.PI * 2.5) * this.popBounce * 0.24;
    const sx = 0.92 + fNorm * 1.04 + popElastic;
    const sy = 0.95 + fNorm * 0.56 - popElastic * 0.5;
    const sz = 1.0 + fNorm * 0.36 + popElastic * 0.3;

    this.torsoGroup.scale.set(sx, sy, sz);
    // Keep belly resting nicely as it grows rounder
    this.torsoGroup.position.y = 0.78 + fNorm * 0.14;
    this.bellyMesh.scale.set(0.88 + fNorm * 0.24, 0.78 + fNorm * 0.32, 1.18 + fNorm * 0.12);

    // Adjust head & tail offset slightly forward/back so they never sink into the chonky torso
    this.headGroup.position.set(0, 1.12 + fNorm * 0.16, -0.66 - fNorm * 0.22);
    this.tailGroup.position.set(0, 0.96 + fNorm * 0.15, 0.72 + fNorm * 0.26);

    // Spread paws outward as the cat gets wider!
    const pawSpread = 1 + fNorm * 0.62;

    if (state === 'MENU') {
      this.runCycle += dt * 3.2;
      const breath = Math.sin(this.runCycle) * 0.035;
      const hop = Math.sin(this.petBounce * Math.PI) * 0.45;
      this.bodyPivot.position.y = hop;
      this.bodyPivot.rotation.set(0, Math.sin(this.runCycle * 0.5) * 0.18, 0);
      this.torsoGroup.scale.y *= 1 + breath;
      this.headGroup.rotation.set(
        Math.sin(this.runCycle * 0.8) * 0.08,
        Math.sin(this.runCycle * 0.6) * 0.18,
        Math.sin(this.petBounce * Math.PI * 2) * 0.22
      );
      this.tailGroup.rotation.z = Math.sin(this.runCycle * 1.8) * 0.45;
      this.earL.rotation.z = 0.28 + Math.sin(this.runCycle * 2.5) * 0.06;
      this.earR.rotation.z = -0.28 - Math.sin(this.runCycle * 2.5) * 0.06;
      for (const p of this.paws) {
        p.pivot.position.x = p.baseX * pawSpread;
        p.pivot.rotation.x = 0;
        p.springRing.visible = false;
      }
      this.shieldGroup.visible = false;
      this.jetpackGroup.visible = false;
      this.magnetGroup.visible = false;
      this.catnipAura.visible = false;
      return;
    }

    // Running / Rolling / Flying animation
    const gallopFreq = (speed / 20) * (1.15 - fNorm * 0.35);
    this.runCycle += dt * 13 * gallopFreq;

    if (this.isRolling) {
      // Spin forward like an adorable orange cannonball / bowling ball!
      this.rollSpin -= dt * (12 + fNorm * 5);
      this.bodyPivot.rotation.set(this.rollSpin, 0, laneTilt * 0.5);
      this.bodyPivot.position.y = 0.48 + fNorm * 0.12;
      this.bodyPivot.scale.set(1.06, 0.72 + fNorm * 0.22, 0.92);
    } else {
      const sqY = 1 + this.squash * 0.28;
      const sqXZ = 1 - this.squash * 0.16;
      this.bodyPivot.scale.set(sqXZ, sqY, sqXZ);
      // Chonk waddle intensifies with fatness!
      const waddleAmp = 0.05 + fNorm * 0.18;
      const waddle = this.isGrounded && !this.isFlying ? Math.sin(this.runCycle) * waddleAmp : 0;
      const bounce = this.isGrounded && !this.isFlying ? Math.abs(Math.sin(this.runCycle)) * (0.14 - fNorm * 0.05) : 0;
      const pitch = this.isFlying ? -0.22 : this.isGrounded ? Math.cos(this.runCycle) * 0.06 : 0.18;

      this.bodyPivot.position.y = bounce;
      this.bodyPivot.rotation.set(pitch, 0, laneTilt + waddle);
    }

    // Animate head bob & tail wag
    this.headGroup.rotation.set(
      Math.sin(this.runCycle) * 0.06,
      laneTilt * -0.45,
      Math.cos(this.runCycle) * (0.04 + fNorm * 0.08)
    );
    this.tailGroup.rotation.z = Math.sin(this.runCycle * 1.2) * (0.42 + (this.isCatnip ? 0.3 : 0));
    this.tailGroup.rotation.x = this.isFlying ? -0.4 : 0.1;

    // Animate paws
    for (const p of this.paws) {
      p.pivot.position.x = p.baseX * pawSpread;
      p.springRing.visible = this.hasSpring;
      if (this.isFlying) {
        p.pivot.rotation.x = 0.65 + Math.sin(this.runCycle * 0.6 + p.phase) * 0.15;
      } else if (!this.isGrounded) {
        p.pivot.rotation.x = p.baseZ < 0 ? -0.55 : 0.55;
      } else {
        p.pivot.rotation.x = Math.sin(this.runCycle + p.phase) * (0.72 - fNorm * 0.18);
      }
    }

    // Powerup visuals
    this.shieldGroup.visible = this.hasShield;
    if (this.hasShield) {
      this.shieldGroup.scale.set(0.95 + fNorm * 0.42, 1, 0.95 + fNorm * 0.2);
      this.shieldGroup.rotation.y = Math.sin(this.runCycle * 0.3) * 0.08;
    }

    this.jetpackGroup.visible = this.isFlying;
    if (this.isFlying) {
      this.jetpackGroup.position.y = 1.35 + fNorm * 0.2 + Math.sin(this.runCycle * 0.8) * 0.08;
    }

    this.magnetGroup.visible = this.hasMagnet;
    if (this.hasMagnet) {
      this.magnetGroup.rotation.y += dt * 4.5;
      this.magnetGroup.position.y = 1.9 + fNorm * 0.25 + Math.sin(this.runCycle * 0.6) * 0.1;
    }

    this.catnipAura.visible = this.isFever || this.isCatnip || (this.isRolling && tier.chonkSmash);
    if (this.catnipAura.visible) {
      this.catnipAura.rotation.z += dt * (this.isFever ? 11 : 7);
      this.catnipAura.rotation.x = Math.PI * 0.5;
      if (this.isFever) {
        const hue = (performance.now() * 0.0012) % 1;
        this.catnipAura.material.color.setHSL(hue, 0.95, 0.58);
      } else {
        this.catnipAura.material.color.setHex(this.isCatnip ? 0x4ade80 : 0xf97316);
      }
      const pulse = 1 + Math.sin(this.runCycle * 2) * 0.14 + fNorm * 0.35;
      this.catnipAura.scale.set(pulse, pulse, 1);
    }

    // Stumble blink
    this.bodyPivot.visible = this.stumbleFlash <= 0 || Math.floor(this.stumbleFlash * 18) % 2 === 0;
  }
}

// The Chaser: Bath-Time Pet Groomer waving a pink bath sponge & bubble bucket!
export class GroomerChaserModel {
  constructor() {
    this.root = new THREE.Group();
    this.cycle = 0;

    const apronMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.65 });
    const shirtMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7 });
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xfed7aa, roughness: 0.6 });
    const pantsMat = new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.7 });
    const hatMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.5 });
    const spongeMat = new THREE.MeshStandardMaterial({ color: 0xf472b6, roughness: 0.85 });

    // Torso
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.95, 0.52), apronMat);
    torso.position.y = 1.35;
    torso.castShadow = true;
    this.root.add(torso);

    // Head + Cap
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.34, 14, 12), skinMat);
    head.position.y = 2.12;
    head.castShadow = true;
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.36, 0.18, 14), hatMat);
    cap.position.set(0, 2.34, 0);
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.06, 0.32), hatMat);
    visor.position.set(0, 2.26, -0.25);
    this.root.add(head, cap, visor);

    // Arms (one waving a giant bath sponge!)
    this.armL = new THREE.Group();
    this.armL.position.set(-0.52, 1.72, 0);
    const armLMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.1, 0.72, 8), shirtMat);
    armLMesh.position.y = -0.32;
    this.armL.add(armLMesh);

    this.armR = new THREE.Group();
    this.armR.position.set(0.52, 1.72, 0);
    const armRMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.1, 0.72, 8), shirtMat);
    armRMesh.position.y = -0.32;
    // Giant pink bath sponge + bubbles
    const sponge = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.28, 0.24), spongeMat);
    sponge.position.set(0, -0.72, -0.18);
    const bubble1 = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 10, 10),
      new THREE.MeshStandardMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.85 })
    );
    bubble1.position.set(0.16, -0.56, -0.22);
    this.armR.add(armRMesh, sponge, bubble1);
    this.root.add(this.armL, this.armR);

    // Legs
    this.legL = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.12, 0.88, 8), pantsMat);
    this.legL.position.set(-0.22, 0.45, 0);
    this.legR = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.12, 0.88, 8), pantsMat);
    this.legR.position.set(0.22, 0.45, 0);
    this.root.add(this.legL, this.legR);
  }

  update(dt, targetX, proximity01) {
    // proximity01: 0 = far behind (invisible), 1 = right behind cat's tail!
    this.cycle += dt * 13;
    this.root.position.x += (targetX - this.root.position.x) * Math.min(1, dt * 6);
    const targetZ = 10.5 - proximity01 * 8.1; // 10.5 (out of view) -> 2.4 (right behind cat!)
    this.root.position.z += (targetZ - this.root.position.z) * Math.min(1, dt * 4.5);
    this.root.visible = this.root.position.z < 9.5;

    this.root.position.y = Math.abs(Math.sin(this.cycle)) * 0.16;
    this.legL.rotation.x = Math.sin(this.cycle) * 0.75;
    this.legR.rotation.x = -Math.sin(this.cycle) * 0.75;
    this.armL.rotation.x = -Math.sin(this.cycle) * 0.65;
    this.armR.rotation.x = -1.7 + Math.sin(this.cycle * 1.4) * 0.45; // Waving sponge threateningly!
  }
}
