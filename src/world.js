// Dynamic 3D Subway Surfers-style Japanese/Taiwanese shopping alley world with cycling zones

import * as THREE from '../vendor/three.module.min.js';
import { LANE_WIDTH, TRACK_WIDTH, ZONES } from './config.js';

const CHUNK_LEN = 24;
const CHUNK_COUNT = 8;

export class WorldManager {
  constructor(scene) {
    this.scene = scene;
    this.chunks = [];
    this.lanternMaterials = [];
    this.windowMaterials = [];
    this.roadMat = new THREE.MeshStandardMaterial({ color: ZONES[0].roadColor, roughness: 0.9 });
    this.sidewalkMat = new THREE.MeshStandardMaterial({ color: ZONES[0].sidewalkColor, roughness: 0.85 });
    this.curbMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.7 });
    this.lineMat = new THREE.MeshBasicMaterial({ color: 0xfef9c3 });

    this.currentZoneIdx = 0;
    this.targetFogColor = new THREE.Color(ZONES[0].fogColor);
    this.targetSkyColor = new THREE.Color(ZONES[0].skyBottom);
    this.targetSunColor = new THREE.Color(ZONES[0].sunColor);
    this.targetRoadColor = new THREE.Color(ZONES[0].roadColor);
    this.targetSidewalkColor = new THREE.Color(ZONES[0].sidewalkColor);

    this.setupLighting();
    this.setupSkyDecor();
    this.buildChunks();
  }

  setupLighting() {
    this.scene.background = new THREE.Color(ZONES[0].skyBottom);
    this.scene.fog = new THREE.FogExp2(ZONES[0].fogColor, 0.0085);

    this.hemiLight = new THREE.HemisphereLight(ZONES[0].hemiSky, ZONES[0].hemiGround, 0.95);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(ZONES[0].sunColor, ZONES[0].sunIntensity);
    this.sunLight.position.set(16, 28, 14);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.width = 1024;
    this.sunLight.shadow.mapSize.height = 1024;
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 90;
    this.sunLight.shadow.camera.left = -22;
    this.sunLight.shadow.camera.right = 22;
    this.sunLight.shadow.camera.top = 26;
    this.sunLight.shadow.camera.bottom = -22;
    this.sunLight.shadow.bias = -0.001;
    this.scene.add(this.sunLight);
  }

  setupSkyDecor() {
    this.clouds = [];
    const cloudMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.72 });
    for (let i = 0; i < 12; i++) {
      const g = new THREE.Group();
      const s1 = new THREE.Mesh(new THREE.SphereGeometry(2.4, 10, 8), cloudMat);
      const s2 = new THREE.Mesh(new THREE.SphereGeometry(1.8, 10, 8), cloudMat);
      s2.position.set(1.9, -0.3, 0);
      const s3 = new THREE.Mesh(new THREE.SphereGeometry(1.7, 10, 8), cloudMat);
      s3.position.set(-1.8, -0.4, 0.3);
      g.add(s1, s2, s3);
      g.position.set((Math.random() - 0.5) * 80, 22 + Math.random() * 14, -20 - Math.random() * 110);
      this.scene.add(g);
      this.clouds.push(g);
    }

    // Distant warm sun/moon orb
    this.celestial = new THREE.Mesh(
      new THREE.SphereGeometry(7, 20, 16),
      new THREE.MeshBasicMaterial({ color: 0xfef08a })
    );
    this.celestial.position.set(22, 34, -125);
    this.scene.add(this.celestial);
  }

  buildChunks() {
    for (let i = 0; i < CHUNK_COUNT; i++) {
      const chunk = this.createChunk(i);
      chunk.position.z = 16 - i * CHUNK_LEN;
      this.scene.add(chunk);
      this.chunks.push(chunk);
    }
  }

  createChunk(seedIdx) {
    const group = new THREE.Group();

    // Main asphalt road
    const road = new THREE.Mesh(new THREE.PlaneGeometry(TRACK_WIDTH, CHUNK_LEN), this.roadMat);
    road.rotation.x = -Math.PI / 2;
    road.receiveShadow = true;
    group.add(road);

    // Sidewalks
    for (const side of [-1, 1]) {
      const sw = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.34, CHUNK_LEN), this.sidewalkMat);
      sw.position.set(side * (TRACK_WIDTH / 2 + 3.2), 0.17, 0);
      sw.receiveShadow = true;
      group.add(sw);

      const curb = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.38, CHUNK_LEN), this.curbMat);
      curb.position.set(side * (TRACK_WIDTH / 2 + 0.14), 0.19, 0);
      group.add(curb);
    }

    // Dashed lane divider lines between 3 lanes
    for (const dividerX of [-LANE_WIDTH / 2, LANE_WIDTH / 2]) {
      for (let z = -CHUNK_LEN / 2 + 3; z < CHUNK_LEN / 2; z += 6) {
        const dash = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 2.8), this.lineMat);
        dash.rotation.x = -Math.PI / 2;
        dash.position.set(dividerX, 0.015, z);
        group.add(dash);
      }
    }

    // Crosswalk every 3rd chunk
    if (seedIdx % 3 === 0) {
      for (let x = -3.8; x <= 3.8; x += 1.05) {
        const stripe = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 2.4), this.lineMat);
        stripe.rotation.x = -Math.PI / 2;
        stripe.position.set(x, 0.018, 0);
        group.add(stripe);
      }
    }

    // Cozy alley buildings + awnings + glowing lanterns + trees on both sides
    const palette = ZONES[0].buildingPalette;
    for (const side of [-1, 1]) {
      for (let b = 0; b < 2; b++) {
        const zPos = b === 0 ? -CHUNK_LEN * 0.25 : CHUNK_LEN * 0.25;
        const w = 5.4 + ((seedIdx + b) % 3) * 0.7;
        const h = 6.5 + ((seedIdx * 3 + b * 2 + (side > 0 ? 1 : 0)) % 5) * 2.1;
        const d = 9.8;
        const colorHex = palette[(seedIdx * 2 + b + (side > 0 ? 2 : 0)) % palette.length];
        const bMat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.85 });

        const building = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), bMat);
        building.position.set(side * (TRACK_WIDTH / 2 + 2.6 + w / 2), h / 2, zPos);
        building.castShadow = true;
        building.receiveShadow = true;
        group.add(building);

        // Striped storefront awning facing the street
        const awningColors = [0xef4444, 0xf97316, 0x0ea5e9, 0x10b981, 0xec4899];
        const awningMat = new THREE.MeshStandardMaterial({
          color: awningColors[(seedIdx + b + (side > 0 ? 1 : 0)) % awningColors.length],
          roughness: 0.7,
        });
        const awning = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.22, 6.2), awningMat);
        awning.position.set(side * (TRACK_WIDTH / 2 + 1.9), 3.3, zPos);
        awning.rotation.z = side * 0.26;
        group.add(awning);

        // Glowing shop windows
        const winMat = new THREE.MeshStandardMaterial({
          color: 0xfef9c3,
          emissive: 0xf59e0b,
          emissiveIntensity: 0.2,
          roughness: 0.2,
        });
        this.windowMaterials.push(winMat);
        for (let row = 0; row < Math.min(3, Math.floor((h - 3.5) / 2.3)); row++) {
          for (let col = -1; col <= 1; col += 2) {
            const win = new THREE.Mesh(new THREE.BoxGeometry(0.15, 1.15, 1.5), winMat);
            win.position.set(side * (TRACK_WIDTH / 2 + 2.55), 4.7 + row * 2.2, zPos + col * 2.1);
            group.add(win);
          }
        }
      }

      // Streetlamp + Hanging Red/Orange Paper Lantern!
      const poleMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.5, roughness: 0.4 });
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.13, 5.4, 8), poleMat);
      pole.position.set(side * (TRACK_WIDTH / 2 + 0.85), 2.7, 0);
      group.add(pole);

      const arm = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.1, 0.1), poleMat);
      arm.position.set(side * (TRACK_WIDTH / 2 + 0.35), 5.2, 0);
      group.add(arm);

      const lanternMat = new THREE.MeshStandardMaterial({
        color: side > 0 ? 0xfb923c : 0xf87171,
        emissive: 0xf97316,
        emissiveIntensity: 0.25,
        roughness: 0.5,
      });
      this.lanternMaterials.push(lanternMat);
      const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.36, 10, 10), lanternMat);
      lantern.scale.set(0.85, 1.2, 0.85);
      lantern.position.set(side * (TRACK_WIDTH / 2 - 0.1), 4.75, 0);
      group.add(lantern);

      // Cute sidewalk tree / vending machine alternating
      if ((seedIdx + (side > 0 ? 1 : 0)) % 2 === 0) {
        const trunk = new THREE.Mesh(
          new THREE.CylinderGeometry(0.18, 0.24, 1.7, 8),
          new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.9 })
        );
        trunk.position.set(side * (TRACK_WIDTH / 2 + 1.2), 1.0, -8);
        const foliage = new THREE.Mesh(
          new THREE.DodecahedronGeometry(1.15, 0),
          new THREE.MeshStandardMaterial({ color: seedIdx % 4 === 3 ? 0xf9a8d4 : 0x4ade80, roughness: 0.8 })
        );
        foliage.position.set(side * (TRACK_WIDTH / 2 + 1.2), 2.45, -8);
        foliage.castShadow = true;
        group.add(trunk, foliage);
      } else {
        // Japanese Vending Machine!
        const vm = new THREE.Mesh(
          new THREE.BoxGeometry(1.1, 2.2, 1.4),
          new THREE.MeshStandardMaterial({ color: side > 0 ? 0xef4444 : 0x3b82f6, roughness: 0.4 })
        );
        vm.position.set(side * (TRACK_WIDTH / 2 + 1.5), 1.35, 8);
        const vmFront = new THREE.Mesh(
          new THREE.BoxGeometry(0.12, 1.15, 1.1),
          new THREE.MeshStandardMaterial({ color: 0xe0f2fe, emissive: 0x7dd3fc, emissiveIntensity: 0.35 })
        );
        vmFront.position.set(side * (TRACK_WIDTH / 2 + 0.94), 1.6, 8);
        group.add(vm, vmFront);
      }
    }

    return group;
  }

  setZoneByDistance(distanceMeters) {
    const idx = Math.floor(distanceMeters / 380) % ZONES.length;
    if (idx !== this.currentZoneIdx) {
      this.currentZoneIdx = idx;
      const z = ZONES[idx];
      this.targetFogColor.setHex(z.fogColor);
      this.targetSkyColor.setHex(z.skyBottom);
      this.targetSunColor.setHex(z.sunColor);
      this.targetRoadColor.setHex(z.roadColor);
      this.targetSidewalkColor.setHex(z.sidewalkColor);
      return z; // Return new zone for UI toast!
    }
    return null;
  }

  reset() {
    this.currentZoneIdx = 0;
    const z = ZONES[0];
    this.targetFogColor.setHex(z.fogColor);
    this.targetSkyColor.setHex(z.skyBottom);
    this.targetSunColor.setHex(z.sunColor);
    this.targetRoadColor.setHex(z.roadColor);
    this.targetSidewalkColor.setHex(z.sidewalkColor);
    this.scene.background.setHex(z.skyBottom);
    this.scene.fog.color.setHex(z.fogColor);
    this.roadMat.color.setHex(z.roadColor);
    this.sidewalkMat.color.setHex(z.sidewalkColor);
  }

  update(dt, speed) {
    // Scroll road chunks seamlessly
    const moveZ = speed * dt;
    let minZ = Infinity;
    for (const c of this.chunks) {
      c.position.z += moveZ;
      if (c.position.z < minZ) minZ = c.position.z;
    }
    for (const c of this.chunks) {
      if (c.position.z > 28) {
        c.position.z = minZ - CHUNK_LEN;
        minZ = c.position.z;
      }
    }

    // Drift clouds gently
    for (const cloud of this.clouds) {
      cloud.position.z += moveZ * 0.12;
      if (cloud.position.z > 20) {
        cloud.position.z = -125 - Math.random() * 20;
        cloud.position.x = (Math.random() - 0.5) * 80;
      }
    }

    // Smooth zone color transitions
    const lerpRate = Math.min(1, dt * 1.4);
    this.scene.background.lerp(this.targetSkyColor, lerpRate);
    this.scene.fog.color.lerp(this.targetFogColor, lerpRate);
    this.sunLight.color.lerp(this.targetSunColor, lerpRate);
    this.roadMat.color.lerp(this.targetRoadColor, lerpRate);
    this.sidewalkMat.color.lerp(this.targetSidewalkColor, lerpRate);

    const z = ZONES[this.currentZoneIdx];
    this.sunLight.intensity += (z.sunIntensity - this.sunLight.intensity) * lerpRate;
    const targetGlow = z.lanternGlow ? 1.15 : 0.22;
    for (const lm of this.lanternMaterials) {
      lm.emissiveIntensity += (targetGlow - lm.emissiveIntensity) * lerpRate;
    }
    const targetWinGlow = z.lanternGlow ? 0.85 : 0.16;
    for (const wm of this.windowMaterials) {
      wm.emissiveIntensity += (targetWinGlow - wm.emissiveIntensity) * lerpRate;
    }
  }
}
