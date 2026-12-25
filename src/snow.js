import * as THREE from 'three';

const SNOW_COUNT_PER_LAYER = 500; // 3 layers * 500 = 1,500 snowflakes

const LANDSCAPE_PALETTES = [
  { name: 'Snowy village', top: 0x09112b, mid: 0x101c3f, bottom: 0x223872 },
  { name: 'Pine forest', top: 0x061718, mid: 0x0f2f2b, bottom: 0x1e5b43 },
  { name: 'Frozen lake', top: 0x060f26, mid: 0x0d254a, bottom: 0x1d4d75 },
  { name: 'North Pole workshop', top: 0x160a28, mid: 0x2d143d, bottom: 0x5c1f38 },
];

const STORM_PALETTE = { top: 0x24071d, mid: 0x3b0c2e, bottom: 0x6b1739 };

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function createSoftCircleTexture(size = 64, innerColor = 'rgba(243,247,255,1)') {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const half = size * 0.5;
  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0, innerColor);
  grad.addColorStop(0.42, 'rgba(243, 247, 255, 0.72)');
  grad.addColorStop(0.75, 'rgba(220, 234, 255, 0.22)');
  grad.addColorStop(1, 'rgba(243, 247, 255, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createMoonTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  const grad = ctx.createRadialGradient(
    size * 0.4,
    size * 0.36,
    10,
    size * 0.5,
    size * 0.5,
    size * 0.5
  );
  grad.addColorStop(0, '#FFFFFF');
  grad.addColorStop(0.65, '#F3F7FF');
  grad.addColorStop(1, '#DCE6FA');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const craters = [
    [0.32, 0.34, 22, 0.07],
    [0.62, 0.28, 15, 0.05],
    [0.54, 0.58, 28, 0.06],
    [0.28, 0.64, 14, 0.05],
    [0.72, 0.62, 16, 0.05],
  ];
  for (const [cx, cy, r, alpha] of craters) {
    ctx.beginPath();
    ctx.arc(cx * size, cy * size, r, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(120, 145, 190, ${alpha})`;
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createMoonGlowTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const half = size * 0.5;
  const grad = ctx.createRadialGradient(half, half, size * 0.16, half, half, half);
  grad.addColorStop(0, 'rgba(243, 247, 255, 0.42)');
  grad.addColorStop(0.42, 'rgba(180, 210, 255, 0.16)');
  grad.addColorStop(1, 'rgba(16, 28, 63, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createAuroraTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createLinearGradient(0, 128, 0, 0);
  grad.addColorStop(0, 'rgba(40, 230, 160, 0)');
  grad.addColorStop(0.28, 'rgba(55, 235, 165, 0.55)');
  grad.addColorStop(0.65, 'rgba(110, 225, 255, 0.35)');
  grad.addColorStop(1, 'rgba(170, 130, 255, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function hillHeightAt(u, amp, phaseShift) {
  return (
    Math.sin(u * Math.PI * 2 + phaseShift) * amp * 0.65 +
    Math.cos(u * Math.PI * 4 + phaseShift * 0.7) * amp * 0.35
  );
}

function createSmoothHillTileGeometry(tileWidth, amp, phaseShift, depthBottom = -26) {
  const shape = new THREE.Shape();
  const samples = 64;
  shape.moveTo(-tileWidth * 0.5, depthBottom);

  for (let i = 0; i <= samples; i++) {
    const u = i / samples;
    const x = (u - 0.5) * tileWidth;
    const y = hillHeightAt(u, amp, phaseShift);
    shape.lineTo(x, y);
  }

  shape.lineTo(tileWidth * 0.5, depthBottom);
  shape.closePath();

  return new THREE.ShapeGeometry(shape);
}

export class SnowEnvironment {
  constructor(scene) {
    this.scene = scene;
    this.elapsed = 0;
    this.currentTier = 0;
    this.landscapeIndex = 0;
    this.colorBlend = 1;
    this.blizzardMode = false;

    this.curTop = new THREE.Color(LANDSCAPE_PALETTES[0].top);
    this.curMid = new THREE.Color(LANDSCAPE_PALETTES[0].mid);
    this.curBottom = new THREE.Color(LANDSCAPE_PALETTES[0].bottom);
    this.targetTop = this.curTop.clone();
    this.targetMid = this.curMid.clone();
    this.targetBottom = this.curBottom.clone();

    this.scene.fog = new THREE.Fog(LANDSCAPE_PALETTES[0].mid, 28, 62);

    this.snowflakeTex = createSoftCircleTexture(64);
    this.initSky();
    this.initStars();
    this.initShootingStars();
    this.initMoon();
    this.initMountainsAndDistantVillage();
    this.initParallaxHills();
    this.initLandscapeProps();
    this.initAmbientMotes();
    this.initGingerbreadRunner();
    this.initFireworks();
    this.initSleigh();
    this.initSnowflakes();
  }

  initSky() {
    const skyGeo = new THREE.PlaneGeometry(240, 140, 1, 2);
    const pos = skyGeo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    skyGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const skyMat = new THREE.MeshBasicMaterial({
      vertexColors: true,
      depthWrite: false,
      fog: false,
    });

    this.skyMesh = new THREE.Mesh(skyGeo, skyMat);
    this.skyMesh.position.set(0, 3, -58);
    this.skyMesh.renderOrder = -12;
    this.scene.add(this.skyMesh);
    this.applySkyVertexColors();
  }

  applySkyVertexColors() {
    const colorAttr = this.skyMesh.geometry.attributes.color;
    colorAttr.setXYZ(0, this.curTop.r, this.curTop.g, this.curTop.b);
    colorAttr.setXYZ(1, this.curTop.r, this.curTop.g, this.curTop.b);
    colorAttr.setXYZ(2, this.curMid.r, this.curMid.g, this.curMid.b);
    colorAttr.setXYZ(3, this.curMid.r, this.curMid.g, this.curMid.b);
    colorAttr.setXYZ(4, this.curBottom.r, this.curBottom.g, this.curBottom.b);
    colorAttr.setXYZ(5, this.curBottom.r, this.curBottom.g, this.curBottom.b);
    colorAttr.needsUpdate = true;

    this.scene.background = this.curMid;
    if (this.scene.fog) {
      this.scene.fog.color.copy(this.curMid);
    }
  }

  setBlizzardMode(enabled) {
    this.blizzardMode = enabled;
    this.setTier(this.currentTier);
  }

  setTier(tier) {
    this.currentTier = tier;
    this.landscapeIndex = tier % LANDSCAPE_PALETTES.length;
    const pal = this.blizzardMode ? STORM_PALETTE : LANDSCAPE_PALETTES[this.landscapeIndex];
    this.targetTop.setHex(pal.top);
    this.targetMid.setHex(pal.mid);
    this.targetBottom.setHex(pal.bottom);
    this.colorBlend = 0;
  }

  initStars() {
    this.starLayers = [];
    const span = 140;
    const configs = [
      { count: 85, size: 0.42, color: 0xf3f7ff, speed: 2.1, phase: 0 },
      { count: 75, size: 0.56, color: 0xffe9b5, speed: 3.1, phase: 1.8 },
    ];
    for (const cfg of configs) {
      const positions = new Float32Array(cfg.count * 3);
      for (let i = 0; i < cfg.count; i++) {
        positions[i * 3] = (Math.random() - 0.5) * span;
        positions[i * 3 + 1] = 2 + Math.random() * 34;
        positions[i * 3 + 2] = -52 - Math.random() * 3;
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      const mat = new THREE.PointsMaterial({
        map: this.snowflakeTex,
        color: cfg.color,
        size: cfg.size,
        transparent: true,
        opacity: 0.8,
        depthWrite: false,
        fog: false,
        blending: THREE.AdditiveBlending,
      });
      const pts = new THREE.Points(geo, mat);
      pts.renderOrder = -11;
      this.scene.add(pts);
      this.starLayers.push({ pts, mat, speed: cfg.speed, phase: cfg.phase });
    }
  }

  initShootingStars() {
    const geo = new THREE.PlaneGeometry(3.2, 0.14);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xfff3d4,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      fog: false,
      blending: THREE.AdditiveBlending,
    });
    this.shootingStar = new THREE.Mesh(geo, mat);
    this.shootingStar.visible = false;
    this.shootingStar.renderOrder = -9;
    this.scene.add(this.shootingStar);

    this.shootTimer = 4.5;
    this.shootActive = false;
    this.shootOffsetX = 0;
    this.shootY = 16;
    this.shootLife = 0;
  }

  initMoon() {
    this.moonGroup = new THREE.Group();
    this.moonGroup.position.set(14, 12.5, -44);

    const glowGeo = new THREE.PlaneGeometry(12.5, 12.5);
    const glowMat = new THREE.MeshBasicMaterial({
      map: createMoonGlowTexture(),
      transparent: true,
      depthWrite: false,
      fog: false,
      blending: THREE.AdditiveBlending,
    });
    const glow = new THREE.Mesh(glowGeo, glowMat);
    glow.position.z = -0.3;
    glow.renderOrder = -8;
    this.moonGroup.add(glow);

    const moonGeo = new THREE.CircleGeometry(2.3, 48);
    const moonMat = new THREE.MeshBasicMaterial({
      map: createMoonTexture(),
      color: 0xffffff,
      depthWrite: false,
      fog: false,
    });
    this.moonMesh = new THREE.Mesh(moonGeo, moonMat);
    this.moonMesh.position.z = 0.2;
    this.moonMesh.renderOrder = -7;
    this.moonGroup.add(this.moonMesh);

    // Larger invisible raycast hit plane so tapping moon on mobile/desktop feels generous
    const hitGeo = new THREE.CircleGeometry(3.2, 24);
    const hitMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false });
    this.moonHitMesh = new THREE.Mesh(hitGeo, hitMat);
    this.moonHitMesh.position.z = 0.3;
    this.moonGroup.add(this.moonHitMesh);

    // Moon Santa Hat Easter egg (revealed after 5 moon taps)
    this.moonHat = new THREE.Group();
    this.moonHat.position.set(0.35, 2.05, 0.35);
    this.moonHat.rotation.z = -0.22;
    const hatRed = new THREE.MeshBasicMaterial({ color: 0xc62336, fog: false });
    const hatWhite = new THREE.MeshBasicMaterial({ color: 0xf3f7ff, fog: false });
    const brim = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.48, 0.35), hatWhite);
    const cone = new THREE.Mesh(new THREE.ConeGeometry(1.18, 2.3, 12), hatRed);
    cone.position.set(0.15, 1.25, 0);
    cone.rotation.z = -0.18;
    const pom = new THREE.Mesh(new THREE.SphereGeometry(0.36, 10, 10), hatWhite);
    pom.position.set(0.4, 2.4, 0);
    this.moonHat.add(brim, cone, pom);
    this.moonHat.visible = false;
    this.moonGroup.add(this.moonHat);

    this.scene.add(this.moonGroup);
  }

  toggleMoonHat() {
    if (!this.moonHat) return false;
    this.moonHat.visible = true;
    return this.moonHat.visible;
  }

  triggerSleighFlyby() {
    this.sleighActive = true;
    this.sleighDir = 1;
    this.sleighOffsetX = -26;
    this.sleighBaseY = 9.2;
    this.sleighGroup.scale.x = 1;
    this.sleighGroup.visible = true;
  }

  /**
   * Distant snow-capped mountains filling the upper-mid background and a
   * distant warm-lit village along the foothills.
   */
  initMountainsAndDistantVillage() {
    this.mountainGroup = new THREE.Group();
    this.mountainSpan = 160;
    const mtnMat = new THREE.MeshBasicMaterial({ color: 0x162856, fog: true });
    const capMat = new THREE.MeshBasicMaterial({ color: 0x4b6ca6, fog: true });

    const peaks = [
      [-65, 11.5, 22],
      [-42, 14.5, 26],
      [-18, 12.0, 21],
      [8, 16.0, 28],
      [34, 13.0, 24],
      [58, 15.2, 26],
    ];

    this.mountainTiles = [];
    for (let t = 0; t < 2; t++) {
      const tile = new THREE.Group();
      const baseX = (t - 0.5) * this.mountainSpan;
      for (const [px, h, w] of peaks) {
        const tri = new THREE.ConeGeometry(w * 0.55, h, 4);
        tri.rotateY(Math.PI * 0.25);
        const body = new THREE.Mesh(tri, mtnMat);
        body.position.set(px, -3.5 + h * 0.5, -47);
        body.scale.z = 0.2;

        const capGeo = new THREE.ConeGeometry(w * 0.21, h * 0.36, 4);
        capGeo.rotateY(Math.PI * 0.25);
        const cap = new THREE.Mesh(capGeo, capMat);
        cap.position.set(px, -3.5 + h * 0.82, -46.8);
        cap.scale.z = 0.22;
        tile.add(body, cap);
      }
      tile.position.x = baseX;
      this.mountainGroup.add(tile);
      this.mountainTiles.push({ mesh: tile, baseX });
    }
    this.scene.add(this.mountainGroup);

    // Distant lit village twinkling gently along the foothills
    this.distantVillageGroup = new THREE.Group();
    const dWallMat = new THREE.MeshBasicMaterial({ color: 0x192a54, fog: true });
    const dRoofMat = new THREE.MeshBasicMaterial({ color: 0x8eaad9, fog: true });
    const dWinMat = new THREE.MeshBasicMaterial({ color: 0xffc857, fog: false });
    const houseGeo = new THREE.BoxGeometry(1.1, 0.7, 0.4);
    const roofGeo = new THREE.ConeGeometry(0.95, 0.55, 4);
    roofGeo.rotateY(Math.PI * 0.25);
    const winGeo = new THREE.BoxGeometry(0.18, 0.2, 0.05);

    for (let i = 0; i < 14; i++) {
      const h = new THREE.Group();
      h.position.set(-42 + i * 6.4, -3.8 + (i % 3) * 0.45, -38);
      const wall = new THREE.Mesh(houseGeo, dWallMat);
      const roof = new THREE.Mesh(roofGeo, dRoofMat);
      roof.position.y = 0.6;
      const winA = new THREE.Mesh(winGeo, dWinMat);
      winA.position.set(-0.22, 0.05, 0.22);
      const winB = new THREE.Mesh(winGeo, dWinMat);
      winB.position.set(0.22, 0.05, 0.22);
      h.add(wall, roof, winA, winB);
      this.distantVillageGroup.add(h);
    }
    this.scene.add(this.distantVillageGroup);
  }

  initParallaxHills() {
    const treeConeGeo = new THREE.ConeGeometry(0.42, 1.15, 8);
    const treeSnowGeo = new THREE.ConeGeometry(0.28, 0.45, 8);
    const trunkGeo = new THREE.CylinderGeometry(0.06, 0.09, 0.34, 6);
    const trunkMat = new THREE.MeshBasicMaterial({ color: 0x3b2316 });

    const layerConfigs = [
      {
        z: -39,
        parallax: 0.09,
        baseY: -7.8,
        amp: 2.6,
        phase: 0.4,
        hillColor: 0x172957,
        treeColor: 0x11362a,
        treeCapColor: 0xaec2e6,
        tileWidth: 26,
        tileCount: 5,
      },
      {
        z: -30,
        parallax: 0.17,
        baseY: -7.0,
        amp: 2.0,
        phase: 1.9,
        hillColor: 0x1d3469,
        treeColor: 0x154434,
        treeCapColor: 0xc2d5f5,
        tileWidth: 22,
        tileCount: 5,
      },
      {
        z: -22,
        parallax: 0.28,
        baseY: -6.3,
        amp: 1.45,
        phase: 3.1,
        hillColor: 0x26447d,
        treeColor: 0x1e5b43,
        treeCapColor: 0xd9e6fc,
        tileWidth: 19,
        tileCount: 6,
      },
    ];

    this.hillLayers = layerConfigs.map((cfg, layerIdx) => {
      const hillGeo = createSmoothHillTileGeometry(cfg.tileWidth, cfg.amp, cfg.phase);
      const hillMat = new THREE.MeshBasicMaterial({ color: cfg.hillColor });
      const treeMat = new THREE.MeshBasicMaterial({ color: cfg.treeColor });
      const treeCapMat = new THREE.MeshBasicMaterial({ color: cfg.treeCapColor });

      const totalSpan = cfg.tileWidth * cfg.tileCount;
      const chunks = [];

      for (let i = 0; i < cfg.tileCount; i++) {
        const chunk = new THREE.Group();
        const localBaseX = -totalSpan * 0.5 + (i + 0.5) * cfg.tileWidth;

        const hillMesh = new THREE.Mesh(hillGeo, hillMat);
        chunk.add(hillMesh);

        const treeCount = 4 + (layerIdx % 2);
        for (let t = 0; t < treeCount; t++) {
          const u = (t + 0.4 + ((i * 7 + t * 3) % 5) * 0.06) / treeCount;
          const clampedU = Math.min(0.92, Math.max(0.08, u));
          const tx = (clampedU - 0.5) * cfg.tileWidth;
          const ty = hillHeightAt(clampedU, cfg.amp, cfg.phase);

          const tree = new THREE.Group();
          const treeScale = 0.72 + ((i + t) % 3) * 0.16;
          tree.position.set(tx, ty - 0.08, 0.15 + t * 0.02);
          tree.scale.setScalar(treeScale);

          const trunk = new THREE.Mesh(trunkGeo, trunkMat);
          trunk.position.y = 0.17;
          const coneA = new THREE.Mesh(treeConeGeo, treeMat);
          coneA.position.y = 0.76;
          const coneB = new THREE.Mesh(treeConeGeo, treeMat);
          coneB.position.y = 1.24;
          coneB.scale.setScalar(0.75);
          const snowTop = new THREE.Mesh(treeSnowGeo, treeCapMat);
          snowTop.position.y = 1.48;

          tree.add(trunk, coneA, coneB, snowTop);
          chunk.add(tree);
        }

        chunk.position.set(localBaseX, cfg.baseY, cfg.z);
        this.scene.add(chunk);
        chunks.push({ mesh: chunk, baseX: localBaseX });
      }

      return {
        parallax: cfg.parallax,
        totalSpan,
        chunks,
      };
    });
  }

  initLandscapeProps() {
    this.landscapeOpacities = [1, 0, 0, 0];

    // 0: Snowy Village cottages
    this.villageMatWall = new THREE.MeshBasicMaterial({
      color: 0x8a4b2a,
      transparent: true,
      opacity: 1,
    });
    this.villageMatRoof = new THREE.MeshBasicMaterial({
      color: 0xf3f7ff,
      transparent: true,
      opacity: 1,
    });
    this.villageMatWin = new THREE.MeshBasicMaterial({
      color: 0xffc857,
      transparent: true,
      opacity: 1,
      fog: false,
    });
    this.villageGroup = new THREE.Group();
    const cottageWallGeo = new THREE.BoxGeometry(1.5, 0.9, 0.5);
    const cottageRoofGeo = new THREE.ConeGeometry(1.25, 0.75, 4);
    cottageRoofGeo.rotateY(Math.PI * 0.25);
    const cottageWinGeo = new THREE.BoxGeometry(0.28, 0.28, 0.05);
    for (let i = 0; i < 6; i++) {
      const c = new THREE.Group();
      const x = -22 + i * 9;
      c.position.set(x, -5.8 + (i % 2) * 0.5, -24);
      const wall = new THREE.Mesh(cottageWallGeo, this.villageMatWall);
      const roof = new THREE.Mesh(cottageRoofGeo, this.villageMatRoof);
      roof.position.y = 0.8;
      const winL = new THREE.Mesh(cottageWinGeo, this.villageMatWin);
      winL.position.set(-0.32, 0.05, 0.27);
      const winR = new THREE.Mesh(cottageWinGeo, this.villageMatWin);
      winR.position.set(0.32, 0.05, 0.27);
      c.add(wall, roof, winL, winR);
      this.villageGroup.add(c);
    }
    this.scene.add(this.villageGroup);

    // 1: Pine Forest silhouettes
    this.forestMat = new THREE.MeshBasicMaterial({
      color: 0x154a36,
      transparent: true,
      opacity: 0,
    });
    this.forestCapMat = new THREE.MeshBasicMaterial({
      color: 0xdbe8fc,
      transparent: true,
      opacity: 0,
    });
    this.forestGroup = new THREE.Group();
    const tallPineGeo = new THREE.ConeGeometry(0.9, 2.9, 7);
    const tallCapGeo = new THREE.ConeGeometry(0.55, 1.0, 7);
    for (let i = 0; i < 12; i++) {
      const p = new THREE.Group();
      p.position.set(-28 + i * 5.2, -5.9 + (i % 3) * 0.35, -25);
      const body = new THREE.Mesh(tallPineGeo, this.forestMat);
      body.position.y = 1.4;
      const cap = new THREE.Mesh(tallCapGeo, this.forestCapMat);
      cap.position.y = 2.4;
      p.add(body, cap);
      this.forestGroup.add(p);
    }
    this.scene.add(this.forestGroup);

    // Soft permanent aurora in upper sky (intensifies in Frozen Lake landscape)
    const auroraTex = createAuroraTexture();
    this.auroraMat = new THREE.MeshBasicMaterial({
      map: auroraTex,
      transparent: true,
      opacity: 0.26,
      depthWrite: false,
      fog: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    this.lakeIceMat = new THREE.MeshBasicMaterial({
      color: 0x6ba6db,
      transparent: true,
      opacity: 0,
    });
    this.auroraGroup = new THREE.Group();
    this.auroraRibbons = [];
    for (let i = 0; i < 2; i++) {
      const geo = new THREE.PlaneGeometry(76, 10, 28, 1);
      const ribbon = new THREE.Mesh(geo, this.auroraMat);
      ribbon.position.set(0, 12.2 + i * 3.4, -48 - i * 2);
      ribbon.renderOrder = -6;
      this.auroraGroup.add(ribbon);
      this.auroraRibbons.push({ mesh: ribbon, basePos: geo.attributes.position.array.slice() });
    }
    this.scene.add(this.auroraGroup);

    this.lakeGroup = new THREE.Group();
    const lakeSheet = new THREE.Mesh(new THREE.PlaneGeometry(140, 12), this.lakeIceMat);
    lakeSheet.position.set(0, -10.5, -24);
    this.lakeGroup.add(lakeSheet);
    this.scene.add(this.lakeGroup);

    // 3: North Pole Workshop skyline
    this.workshopWallMat = new THREE.MeshBasicMaterial({
      color: 0x8a4b2a,
      transparent: true,
      opacity: 0,
    });
    this.workshopRoofMat = new THREE.MeshBasicMaterial({
      color: 0xc62336,
      transparent: true,
      opacity: 0,
    });
    this.workshopGlowMat = new THREE.MeshBasicMaterial({
      color: 0xffc857,
      transparent: true,
      opacity: 0,
      fog: false,
    });
    this.workshopGroup = new THREE.Group();
    const wsBodyGeo = new THREE.BoxGeometry(2.6, 1.5, 0.5);
    const wsRoofGeo = new THREE.ConeGeometry(2.0, 1.0, 4);
    wsRoofGeo.rotateY(Math.PI * 0.25);
    const wsTowerGeo = new THREE.CylinderGeometry(0.38, 0.42, 2.3, 10);
    const wsWinGeo = new THREE.BoxGeometry(0.45, 0.5, 0.06);
    for (let i = 0; i < 5; i++) {
      const ws = new THREE.Group();
      ws.position.set(-22 + i * 11, -5.6, -24);
      const body = new THREE.Mesh(wsBodyGeo, this.workshopWallMat);
      const roof = new THREE.Mesh(wsRoofGeo, this.workshopRoofMat);
      roof.position.y = 1.2;
      const tower = new THREE.Mesh(wsTowerGeo, this.workshopRoofMat);
      tower.position.set(1.1, 0.4, 0);
      const win = new THREE.Mesh(wsWinGeo, this.workshopGlowMat);
      win.position.set(0, 0.1, 0.28);
      const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 8), this.workshopGlowMat);
      beacon.position.set(1.1, 1.6, 0);
      ws.add(body, roof, tower, win, beacon);
      this.workshopGroup.add(ws);
    }
    this.scene.add(this.workshopGroup);
  }

  initAmbientMotes() {
    const count = 48;
    const positions = new Float32Array(count * 3);
    this.moteMeta = new Float32Array(count * 2);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 44;
      positions[i * 3 + 1] = -3 + Math.random() * 14;
      positions[i * 3 + 2] = -12 + Math.random() * 10;
      this.moteMeta[i * 2] = Math.random() * Math.PI * 2;
      this.moteMeta[i * 2 + 1] = 0.4 + Math.random() * 0.7;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.moteMat = new THREE.PointsMaterial({
      map: this.snowflakeTex,
      color: 0xffc857,
      size: 0.34,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.motes = new THREE.Points(geo, this.moteMat);
    this.motePositions = positions;
    this.moteCount = count;
    this.scene.add(this.motes);
  }

  // Score 25 Easter egg: Gingerbread man running across the hills
  initGingerbreadRunner() {
    this.gingerGroup = new THREE.Group();
    const gbMat = new THREE.MeshBasicMaterial({ color: 0x8a4b2a, fog: false });
    const icingMat = new THREE.MeshBasicMaterial({ color: 0xf3f7ff, fog: false });
    const bowMat = new THREE.MeshBasicMaterial({ color: 0xc62336, fog: false });

    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.56, 0.14), gbMat);
    torso.position.y = 0.58;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), gbMat);
    head.position.y = 1.04;
    const btn1 = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 8), icingMat);
    btn1.position.set(0, 0.68, 0.08);
    const btn2 = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 8), bowMat);
    btn2.position.set(0, 0.52, 0.08);
    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.035, 6, 6), icingMat);
    eyeL.position.set(0.09, 1.08, 0.22);
    const eyeR = new THREE.Mesh(new THREE.SphereGeometry(0.035, 6, 6), icingMat);
    eyeR.position.set(-0.09, 1.08, 0.22);

    this.gbLegL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.36, 0.12), gbMat);
    this.gbLegL.position.set(-0.1, 0.18, 0);
    this.gbLegR = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.36, 0.12), gbMat);
    this.gbLegR.position.set(0.1, 0.18, 0);

    this.gbArmL = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.12, 0.12), gbMat);
    this.gbArmL.position.set(-0.34, 0.72, 0);
    this.gbArmR = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.12, 0.12), gbMat);
    this.gbArmR.position.set(0.34, 0.72, 0);

    this.gingerGroup.add(torso, head, btn1, btn2, eyeL, eyeR, this.gbLegL, this.gbLegR, this.gbArmL, this.gbArmR);
    this.gingerGroup.scale.setScalar(1.35);
    this.gingerGroup.visible = false;
    this.scene.add(this.gingerGroup);

    this.gingerActive = false;
    this.gingerOffsetX = -20;
  }

  triggerGingerbreadRun() {
    this.gingerActive = true;
    this.gingerOffsetX = -18;
    this.gingerGroup.visible = true;
  }

  // 25 December Easter egg: festive sky fireworks
  initFireworks() {
    const count = 48;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const palette = [
      new THREE.Color(0xffc857),
      new THREE.Color(0xc62336),
      new THREE.Color(0x2fd684),
      new THREE.Color(0x7ae2ff),
      new THREE.Color(0xf3f7ff),
    ];
    for (let i = 0; i < count; i++) {
      const c = palette[i % palette.length];
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    this.fireworkMat = new THREE.PointsMaterial({
      map: this.snowflakeTex,
      size: 0.65,
      vertexColors: true,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      fog: false,
      blending: THREE.AdditiveBlending,
    });
    this.fireworks = new THREE.Points(geo, this.fireworkMat);
    this.fireworks.visible = false;
    this.scene.add(this.fireworks);

    this.fwPositions = positions;
    this.fwVelocities = new Float32Array(count * 3);
    this.fwCount = count;
    this.fwTimer = 0.8;
    this.fwLife = 0;
    this.fwActive = false;
  }

  spawnFireworkBurst(cameraX) {
    const cx = cameraX + (Math.random() - 0.35) * 18;
    const cy = 9.5 + Math.random() * 5.0;
    const cz = -36;
    for (let i = 0; i < this.fwCount; i++) {
      const a = (i / this.fwCount) * Math.PI * 2 + Math.random() * 0.2;
      const spd = 2.8 + Math.random() * 4.2;
      this.fwPositions[i * 3] = cx;
      this.fwPositions[i * 3 + 1] = cy;
      this.fwPositions[i * 3 + 2] = cz;
      this.fwVelocities[i * 3] = Math.cos(a) * spd;
      this.fwVelocities[i * 3 + 1] = Math.sin(a) * spd;
      this.fwVelocities[i * 3 + 2] = 0;
    }
    this.fireworks.geometry.attributes.position.needsUpdate = true;
    this.fireworkMat.opacity = 1;
    this.fireworks.visible = true;
    this.fwLife = 0;
    this.fwActive = true;
  }

  initSleigh() {
    this.sleighGroup = new THREE.Group();
    const sleighRed = new THREE.MeshBasicMaterial({ color: 0xc62336, fog: false });
    const sleighGold = new THREE.MeshBasicMaterial({ color: 0xffc857, fog: false });
    const deerMat = new THREE.MeshBasicMaterial({ color: 0x8a4b2a, fog: false });
    const noseMat = new THREE.MeshBasicMaterial({ color: 0xc62336, fog: false });

    const body = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.42, 0.45), sleighRed);
    body.position.set(-1.3, 0.22, 0);
    const runner = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.06, 0.08), sleighGold);
    runner.position.set(-1.25, 0, 0);
    const runnerTip = new THREE.Mesh(
      new THREE.TorusGeometry(0.16, 0.03, 6, 10, Math.PI * 0.7),
      sleighGold
    );
    runnerTip.position.set(-0.55, 0.14, 0);
    runnerTip.rotation.z = -0.35;

    const sack = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8), deerMat);
    sack.position.set(-1.55, 0.5, 0);
    const santaHead = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), sleighRed);
    santaHead.position.set(-1.08, 0.58, 0);

    this.sleighGroup.add(body, runner, runnerTip, sack, santaHead);

    const rein = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.025, 0.02), sleighGold);
    rein.position.set(0.3, 0.24, 0);
    this.sleighGroup.add(rein);

    this.reindeer = [];
    const deerBodyGeo = new THREE.BoxGeometry(0.45, 0.2, 0.16);
    const deerHeadGeo = new THREE.BoxGeometry(0.16, 0.14, 0.12);
    const deerNeckGeo = new THREE.BoxGeometry(0.1, 0.22, 0.1);
    const deerLegGeo = new THREE.BoxGeometry(0.055, 0.22, 0.055);

    for (let i = 0; i < 3; i++) {
      const deer = new THREE.Group();
      deer.position.set(0.2 + i * 0.85, 0.18 + (i % 2) * 0.08, 0);

      const dBody = new THREE.Mesh(deerBodyGeo, deerMat);
      const dNeck = new THREE.Mesh(deerNeckGeo, deerMat);
      dNeck.position.set(0.18, 0.14, 0);
      dNeck.rotation.z = -0.35;
      const dHead = new THREE.Mesh(deerHeadGeo, deerMat);
      dHead.position.set(0.26, 0.24, 0);

      const legF = new THREE.Mesh(deerLegGeo, deerMat);
      legF.position.set(0.15, -0.16, 0);
      legF.rotation.z = -0.4;
      const legB = new THREE.Mesh(deerLegGeo, deerMat);
      legB.position.set(-0.15, -0.16, 0);
      legB.rotation.z = 0.45;

      deer.add(dBody, dNeck, dHead, legF, legB);

      if (i === 2) {
        const rudolphNose = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), noseMat);
        rudolphNose.position.set(0.36, 0.24, 0);
        deer.add(rudolphNose);
      }

      this.sleighGroup.add(deer);
      this.reindeer.push(deer);
    }

    this.sleighGroup.position.set(-40, 7.6, -24);
    this.sleighGroup.visible = false;
    this.scene.add(this.sleighGroup);

    this.sleighActive = false;
    this.sleighTimer = 6.5;
    this.sleighOffsetX = -24;
    this.sleighBaseY = 7.6;
    this.sleighDir = 1;
  }

  initSnowflakes() {
    this.snowSpanX = 88;
    this.snowMinY = -24;
    this.snowMaxY = 32;

    const layerDefs = [
      { count: SNOW_COUNT_PER_LAYER, zMin: -14, zMax: -5, size: 0.21, opacity: 0.42, speed: 1.0 },
      { count: SNOW_COUNT_PER_LAYER, zMin: -5, zMax: 1.5, size: 0.3, opacity: 0.68, speed: 1.48 },
      { count: SNOW_COUNT_PER_LAYER, zMin: 1.5, zMax: 6.0, size: 0.4, opacity: 0.86, speed: 2.05 },
    ];

    this.snowLayers = layerDefs.map((def) => {
      const positions = new Float32Array(def.count * 3);
      const speeds = new Float32Array(def.count);
      const phases = new Float32Array(def.count);
      const swayAmps = new Float32Array(def.count);

      for (let i = 0; i < def.count; i++) {
        positions[i * 3] = (Math.random() - 0.5) * this.snowSpanX;
        positions[i * 3 + 1] = lerp(this.snowMinY, this.snowMaxY, Math.random());
        positions[i * 3 + 2] = lerp(def.zMin, def.zMax, Math.random());

        speeds[i] = def.speed * (0.75 + Math.random() * 0.55);
        phases[i] = Math.random() * Math.PI * 2;
        swayAmps[i] = 0.22 + Math.random() * 0.5;
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

      const mat = new THREE.PointsMaterial({
        map: this.snowflakeTex,
        color: 0xf3f7ff,
        size: def.size,
        transparent: true,
        opacity: def.opacity,
        depthWrite: false,
        fog: false,
        sizeAttenuation: true,
      });

      const points = new THREE.Points(geo, mat);
      this.scene.add(points);

      return { points, positions, speeds, phases, swayAmps, count: def.count };
    });
  }

  updateLandscapeCrossFade(dt, cameraX, reducedMotion) {
    const k = 1 - Math.exp(-2.2 * dt);
    for (let i = 0; i < 4; i++) {
      const target = !this.blizzardMode && i === this.landscapeIndex ? 1 : 0;
      this.landscapeOpacities[i] = lerp(this.landscapeOpacities[i], target, k);
    }

    const vOp = this.landscapeOpacities[0];
    this.villageGroup.visible = vOp > 0.01;
    this.villageGroup.position.x = cameraX;
    this.villageMatWall.opacity = vOp;
    this.villageMatRoof.opacity = vOp;
    this.villageMatWin.opacity = vOp;

    const fOp = this.landscapeOpacities[1];
    this.forestGroup.visible = fOp > 0.01;
    this.forestGroup.position.x = cameraX;
    this.forestMat.opacity = fOp;
    this.forestCapMat.opacity = fOp;

    const lOp = this.landscapeOpacities[2];
    this.lakeGroup.visible = lOp > 0.01;
    this.lakeGroup.position.x = cameraX;
    this.lakeIceMat.opacity = lOp * 0.85;

    // Soft aurora always subtly present in upper sky, brightest in Frozen Lake
    this.auroraGroup.position.x = cameraX;
    this.auroraMat.opacity = this.blizzardMode ? 0.12 : lerp(0.26, 0.76, lOp);

    if (!reducedMotion) {
      for (let r = 0; r < this.auroraRibbons.length; r++) {
        const rib = this.auroraRibbons[r];
        const posAttr = rib.mesh.geometry.attributes.position;
        const arr = posAttr.array;
        const base = rib.basePos;
        for (let v = 0; v < posAttr.count; v++) {
          const x = base[v * 3];
          arr[v * 3 + 1] = base[v * 3 + 1] + Math.sin(x * 0.2 + this.elapsed * 1.1 + r) * 1.3;
        }
        posAttr.needsUpdate = true;
      }
    }

    const wOp = this.landscapeOpacities[3];
    this.workshopGroup.visible = wOp > 0.01;
    this.workshopGroup.position.x = cameraX;
    this.workshopWallMat.opacity = wOp;
    this.workshopRoofMat.opacity = wOp;
    this.workshopGlowMat.opacity = wOp;

    const moteTarget = Math.max(fOp, wOp) * 0.7;
    this.moteMat.opacity = moteTarget;
    this.motes.visible = moteTarget > 0.02;
    if (this.motes.visible && !reducedMotion) {
      for (let i = 0; i < this.moteCount; i++) {
        const phase = this.moteMeta[i * 2];
        const spd = this.moteMeta[i * 2 + 1];
        this.motePositions[i * 3] += Math.sin(this.elapsed * spd + phase) * 0.4 * dt;
        this.motePositions[i * 3 + 1] += Math.cos(this.elapsed * spd * 1.2 + phase) * 0.25 * dt;
      }
      this.motes.position.x = cameraX;
      this.motes.geometry.attributes.position.needsUpdate = true;
    }
  }

  update(
    dt,
    cameraX,
    aspect = 1.6,
    reducedMotion = false,
    suppressSleigh = false,
    isChristmasDay = false
  ) {
    this.elapsed += dt;

    if (this.colorBlend < 1) {
      this.colorBlend = Math.min(1, this.colorBlend + dt * 0.85);
      const k = 1 - Math.exp(-3.4 * dt);
      this.curTop.lerp(this.targetTop, k);
      this.curMid.lerp(this.targetMid, k);
      this.curBottom.lerp(this.targetBottom, k);
      this.applySkyVertexColors();
    }

    this.skyMesh.position.x = cameraX;

    // Distant mountains & lit village
    for (let i = 0; i < this.mountainTiles.length; i++) {
      const tile = this.mountainTiles[i];
      let wx = tile.baseX + cameraX * 0.96;
      while (wx - cameraX < -this.mountainSpan) {
        tile.baseX += this.mountainSpan * 2;
        wx += this.mountainSpan * 2;
      }
      while (wx - cameraX > this.mountainSpan) {
        tile.baseX -= this.mountainSpan * 2;
        wx -= this.mountainSpan * 2;
      }
      tile.mesh.position.x = wx;
    }
    this.distantVillageGroup.position.x = cameraX;

    // Twinkling stars
    for (let i = 0; i < this.starLayers.length; i++) {
      const s = this.starLayers[i];
      s.pts.position.x = cameraX;
      s.mat.opacity = reducedMotion
        ? 0.78
        : 0.62 + Math.sin(this.elapsed * s.speed + s.phase) * 0.24;
    }

    // Shooting stars
    if (!reducedMotion) {
      if (!this.shootActive) {
        this.shootTimer -= dt;
        if (this.shootTimer <= 0) {
          this.shootActive = true;
          this.shootLife = 0;
          this.shootOffsetX = -18 + Math.random() * 14;
          this.shootY = 14 + Math.random() * 7;
          this.shootingStar.rotation.z = -0.35;
          this.shootingStar.visible = true;
        }
      } else {
        this.shootLife += dt;
        const u = this.shootLife / 0.65;
        this.shootOffsetX += 34 * dt;
        this.shootY -= 12 * dt;
        this.shootingStar.position.set(cameraX + this.shootOffsetX, this.shootY, -47);
        this.shootingStar.material.opacity = Math.sin(Math.min(1, u) * Math.PI);
        if (u >= 1) {
          this.shootActive = false;
          this.shootingStar.visible = false;
          this.shootTimer = 7 + Math.random() * 7;
        }
      }
    } else {
      this.shootingStar.visible = false;
    }

    // Moon & optional Santa hat
    const moonOffsetX = aspect < 1 ? 9.2 : 21.0;
    const moonY = aspect < 1 ? 15.0 : 12.8;
    this.moonGroup.position.set(cameraX + moonOffsetX, moonY, -44);

    this.updateLandscapeCrossFade(dt, cameraX, reducedMotion);

    // Smooth parallax hill tiles
    for (let l = 0; l < this.hillLayers.length; l++) {
      const layer = this.hillLayers[l];
      const halfSpan = layer.totalSpan * 0.5;
      const offset = cameraX * (1 - layer.parallax);

      for (let i = 0; i < layer.chunks.length; i++) {
        const chunk = layer.chunks[i];
        let worldX = chunk.baseX + offset;
        while (worldX - cameraX < -halfSpan) {
          chunk.baseX += layer.totalSpan;
          worldX += layer.totalSpan;
        }
        while (worldX - cameraX > halfSpan) {
          chunk.baseX -= layer.totalSpan;
          worldX -= layer.totalSpan;
        }
        chunk.mesh.position.x = worldX;
      }
    }

    // Score 25 Easter egg: Gingerbread man running across near hill
    if (this.gingerActive) {
      this.gingerOffsetX += (reducedMotion ? 4.5 : 8.2) * dt;
      const gy = -5.0 + Math.sin((cameraX + this.gingerOffsetX) * 0.35) * 0.85;
      this.gingerGroup.position.set(cameraX + this.gingerOffsetX, gy, -20);
      if (!reducedMotion) {
        this.gbLegL.rotation.z = Math.sin(this.elapsed * 22) * 0.65;
        this.gbLegR.rotation.z = -Math.sin(this.elapsed * 22) * 0.65;
        this.gbArmL.rotation.z = Math.sin(this.elapsed * 22) * 0.5;
        this.gbArmR.rotation.z = -Math.sin(this.elapsed * 22) * 0.5;
      }
      if (this.gingerOffsetX > 22) {
        this.gingerActive = false;
        this.gingerGroup.visible = false;
      }
    }

    // 25 December Easter egg: sky fireworks
    if (isChristmasDay && !reducedMotion) {
      if (!this.fwActive) {
        this.fwTimer -= dt;
        if (this.fwTimer <= 0) {
          this.spawnFireworkBurst(cameraX);
          this.fwTimer = 2.6 + Math.random() * 2.2;
        }
      } else {
        this.fwLife += dt;
        const u = this.fwLife / 1.35;
        for (let i = 0; i < this.fwCount; i++) {
          this.fwVelocities[i * 3 + 1] -= 3.8 * dt;
          this.fwPositions[i * 3] += this.fwVelocities[i * 3] * dt;
          this.fwPositions[i * 3 + 1] += this.fwVelocities[i * 3 + 1] * dt;
        }
        this.fireworks.geometry.attributes.position.needsUpdate = true;
        this.fireworkMat.opacity = Math.max(0, 1 - u);
        if (u >= 1) {
          this.fwActive = false;
          this.fireworks.visible = false;
        }
      }
    } else {
      this.fireworks.visible = false;
    }

    // Occasional Santa's sleigh
    if (suppressSleigh) {
      this.sleighGroup.visible = false;
    } else if (!this.sleighActive) {
      this.sleighTimer -= dt;
      if (this.sleighTimer <= 0) {
        this.sleighActive = true;
        this.sleighDir = Math.random() < 0.75 ? 1 : -1;
        this.sleighOffsetX = this.sleighDir > 0 ? -26 : 26;
        this.sleighBaseY = 6.8 + Math.random() * 2.2;
        this.sleighGroup.scale.x = this.sleighDir;
        this.sleighGroup.visible = true;
      }
    } else {
      this.sleighOffsetX += this.sleighDir * 5.0 * dt;
      const bobY = reducedMotion ? 0 : Math.sin(this.elapsed * 3.0) * 0.3;
      this.sleighGroup.position.set(cameraX + this.sleighOffsetX, this.sleighBaseY + bobY, -24);
      this.sleighGroup.rotation.z = reducedMotion
        ? 0
        : Math.cos(this.elapsed * 3.0) * 0.05 * this.sleighDir;

      for (let i = 0; i < this.reindeer.length; i++) {
        this.reindeer[i].position.y = reducedMotion
          ? 0.18
          : 0.18 + Math.sin(this.elapsed * 8.0 + i * 0.9) * 0.07;
      }

      if (Math.abs(this.sleighOffsetX) > 28) {
        this.sleighActive = false;
        this.sleighGroup.visible = false;
        this.sleighTimer = 15 + Math.random() * 10;
      }
    }

    // 1,500 soft snowflakes
    const halfSnowX = this.snowSpanX * 0.5;
    const motionScale = reducedMotion ? 0.35 : 1.0;
    const windX = this.blizzardMode ? (reducedMotion ? -2.2 : -9.5) : 0;
    const fallMult = this.blizzardMode ? 1.65 : 1.0;

    for (let l = 0; l < this.snowLayers.length; l++) {
      const layer = this.snowLayers[l];
      const pos = layer.positions;
      const speeds = layer.speeds;
      const phases = layer.phases;
      const amps = layer.swayAmps;

      for (let i = 0; i < layer.count; i++) {
        const idx = i * 3;
        let x =
          pos[idx] +
          (windX + Math.sin(this.elapsed * 1.4 + phases[i]) * amps[i]) * motionScale * dt;
        let y = pos[idx + 1] - speeds[i] * fallMult * motionScale * dt;

        if (y < this.snowMinY) {
          y = this.snowMaxY;
          x = cameraX + (Math.random() - 0.5) * this.snowSpanX;
        }

        const relX = x - cameraX;
        if (relX < -halfSnowX) {
          x += this.snowSpanX;
        } else if (relX > halfSnowX) {
          x -= this.snowSpanX;
        }

        pos[idx] = x;
        pos[idx + 1] = y;
      }
      layer.points.geometry.attributes.position.needsUpdate = true;
    }
  }
}
