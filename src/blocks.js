import * as THREE from 'three';
import { DIFFICULTIES } from './competition.js';

export const BLOCK_HEIGHT = 34;
export const BLOCK_DEPTH = 2.4;
export const PERFECT_HALF_WIDTH = 0.22;
export const EDGE_TOLERANCE = 0.04;
export const MAX_POLE_LENGTH = 9.2;
export const MIN_RELEASE_WINDOW = 0.2;

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function createGiftWrapTexture(bgColor, stripeColor, accentColor) {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, 128, 128);

  ctx.strokeStyle = stripeColor;
  ctx.lineWidth = 10;
  for (let i = -128; i < 256; i += 32) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 128, 128);
    ctx.stroke();
  }

  ctx.fillStyle = accentColor;
  for (let y = 16; y < 128; y += 32) {
    for (let x = 16; x < 128; x += 32) {
      ctx.beginPath();
      ctx.arc(x, y, 3.0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1.5, 11);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBrickTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#4f3528';
  ctx.fillRect(0, 0, 128, 128);

  const brickColors = ['#8A4B2A', '#9B5633', '#7A3E21', '#A45E39'];
  const rows = 4;
  const cols = 2;
  const rowH = 128 / rows;
  const colW = 128 / cols;

  for (let r = 0; r < rows; r++) {
    const offset = r % 2 === 1 ? colW * 0.5 : 0;
    for (let c = -1; c <= cols; c++) {
      const bx = c * colW + offset + 3;
      const by = r * rowH + 3;
      ctx.fillStyle = brickColors[(r * 3 + c + 4) % brickColors.length];
      ctx.fillRect(bx, by, colW - 6, rowH - 6);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1.6, 12);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSnowTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#F3F7FF';
  ctx.fillRect(0, 0, 64, 64);

  for (let i = 0; i < 40; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(222, 234, 255, 0.45)' : 'rgba(255, 255, 255, 0.85)';
    ctx.beginPath();
    ctx.arc((i * 19) % 64, (i * 29) % 64, 2 + (i % 3), 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBulbGlowTexture() {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const half = size * 0.5;
  const grad = ctx.createRadialGradient(half, half, 2, half, half, half);
  grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
  grad.addColorStop(0.35, 'rgba(255, 255, 255, 0.6)');
  grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createTimberTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#5a331d';
  ctx.fillRect(0, 0, 128, 128);
  const tones = ['#6e3f24', '#7b482a', '#5e351d', '#683b21'];
  for (let r = 0; r < 6; r++) {
    ctx.fillStyle = tones[r % tones.length];
    ctx.fillRect(0, r * 21 + 2, 128, 17);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1.5, 12);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createIceTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#528ec2';
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = 'rgba(210, 240, 255, 0.25)';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(75, 0);
  ctx.lineTo(30, 128);
  ctx.lineTo(0, 128);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(243, 247, 255, 0.35)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(18, 22);
  ctx.lineTo(95, 74);
  ctx.moveTo(42, 92);
  ctx.lineTo(118, 118);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1.5, 11);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createGingerbreadTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#8A4B2A';
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = '#FFC857';
  ctx.lineWidth = 4;
  for (let y = 16; y < 128; y += 32) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(128, y);
    ctx.stroke();
  }
  ctx.fillStyle = '#F3F7FF';
  for (let y = 32; y < 128; y += 32) {
    for (let x = 24; x < 128; x += 40) {
      ctx.beginPath();
      ctx.arc(x, y, 5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1.4, 11);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Pure landing detection function.
 * Evaluates whether a vault landing at `landingX` succeeds on `nextBlock`
 * and whether it hits the center Perfect marker.
 */
export function evaluateLanding(landingX, nextBlock, perfectHalfWidth = PERFECT_HALF_WIDTH) {
  if (!nextBlock) {
    return { outcome: 'short', perfect: false };
  }
  if (landingX < nextBlock.leftEdge - EDGE_TOLERANCE) {
    return { outcome: 'short', perfect: false };
  }
  if (landingX > nextBlock.rightEdge + EDGE_TOLERANCE) {
    return { outcome: 'overshoot', perfect: false };
  }

  const effectiveHalf = Math.min(perfectHalfWidth, nextBlock.width * 0.42);
  const perfect = Math.abs(landingX - nextBlock.centerX) <= effectiveHalf;
  return { outcome: 'landed', perfect };
}

/**
 * Computes progressive gap and width for the next block while mathematically
 * guaranteeing every jump stays possible and inside screen bounds.
 */
export function computeNextBlockParams(
  jumpIndex,
  difficultyKey = 'easy',
  maxPoleLength = MAX_POLE_LENGTH,
  rng = Math.random
) {
  const cfg = DIFFICULTIES[difficultyKey] || DIFFICULTIES.easy;
  const t = 1 - Math.exp(-Math.max(0, jumpIndex) / 26);

  const minWidth = lerp(cfg.minWidthStart, cfg.minWidthEnd, t);
  const maxWidth = lerp(cfg.maxWidthStart, cfg.maxWidthEnd, t);
  const width = lerp(minWidth, maxWidth, rng());

  const minGap = lerp(cfg.minGapStart, cfg.minGapEnd, t);
  const maxGap = lerp(cfg.maxGapStart, cfg.maxGapEnd, t);

  const moveMargin = cfg.movingRoofs ? 0.65 : 0;
  const maxReachableGap = maxPoleLength - width - 0.85 - moveMargin;
  const safeMaxGap = Math.max(minGap, Math.min(maxGap, maxReachableGap));
  const gap = clamp(lerp(minGap, safeMaxGap, rng()), 1.0, maxReachableGap);

  return { gap, width };
}

/**
 * Computes the available release timing window (in seconds) for landing on a roof
 * at the given cane growth speed.
 */
export function computeReleaseWindowSeconds(
  width,
  growSpeed,
  moveOpts = null,
  blockedSpan = 0
) {
  const safeSpan = width + EDGE_TOLERANCE * 2 - blockedSpan;
  const moveEffective = moveOpts && moveOpts.moving ? moveOpts.amp * moveOpts.speed * 0.5 : 0;
  const effectiveSpeed = Math.max(0.5, growSpeed + moveEffective);
  return safeSpan / effectiveSpeed;
}

/**
 * Object-pooled endless block manager featuring festive gift boxes with bows,
 * brick chimneys with rounded snow drips, center markers, and glowing string lights.
 */
export class BlockManager {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.scene.add(this.group);

    this.initSharedAssets();
    this.initSmokePool();
    this.initRubblePool();

    // Best-run flag (attached to the roof where the player's best run ended)
    this.bestFlag = this.createBestFlag();
    this.bestFlag.visible = false;
    this.bestFlagRoofIndex = null;

    this.pool = [];
    this.activeBlocks = [];
    this.jumpCount = 0;
    this.landscapeIndex = 0;

    const poolSize = 18;
    for (let i = 0; i < poolSize; i++) {
      const blk = this.createPooledBlock(i);
      blk.root.visible = false;
      this.group.add(blk.root);
      this.pool.push(blk);
    }
  }

  initSharedAssets() {
    this.boxGeo = new THREE.BoxGeometry(1, BLOCK_HEIGHT, BLOCK_DEPTH);
    this.capGeo = new THREE.BoxGeometry(1, 0.22, BLOCK_DEPTH + 0.16);
    this.dripGeo = new THREE.CapsuleGeometry(0.065, 0.14, 5, 8);
    this.markerGeo = new THREE.BoxGeometry(0.36, 0.085, 0.62);
    this.markerRibbonGeo = new THREE.BoxGeometry(0.1, 0.095, 0.66);
    this.ribbonVGeo = new THREE.BoxGeometry(0.24, BLOCK_HEIGHT, BLOCK_DEPTH + 0.04);
    this.ribbonHGeo = new THREE.BoxGeometry(1, 0.24, BLOCK_DEPTH + 0.04);
    this.bowLoopGeo = new THREE.TorusGeometry(0.15, 0.042, 8, 14);
    this.bowKnotGeo = new THREE.SphereGeometry(0.068, 10, 8);
    this.bowTailGeo = new THREE.BoxGeometry(0.065, 0.25, 0.03);
    this.rimGeo = new THREE.BoxGeometry(1, 0.36, BLOCK_DEPTH + 0.18);

    // Curved sagging wire for string lights (unit width [-0.5, 0.5])
    const wireZ = BLOCK_DEPTH * 0.5 + 0.09;
    const wireCurve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(-0.5, -0.25, wireZ),
      new THREE.Vector3(0, -0.43, wireZ),
      new THREE.Vector3(0.5, -0.25, wireZ)
    );
    this.wireGeo = new THREE.TubeGeometry(wireCurve, 14, 0.017, 6, false);
    this.bulbGeo = new THREE.SphereGeometry(0.062, 8, 6);
    this.glowGeo = new THREE.PlaneGeometry(0.38, 0.38);

    const snowTex = createSnowTexture();
    const brickTex = createBrickTexture();
    const glowTex = createBulbGlowTexture();

    this.giftMaterials = [
      new THREE.MeshStandardMaterial({
        map: createGiftWrapTexture('#C62336', 'rgba(255, 200, 87, 0.4)', 'rgba(243,247,255,0.68)'),
        roughness: 0.56,
      }),
      new THREE.MeshStandardMaterial({
        map: createGiftWrapTexture('#1E5B43', 'rgba(198, 35, 54, 0.46)', 'rgba(255,200,87,0.7)'),
        roughness: 0.56,
      }),
      new THREE.MeshStandardMaterial({
        map: createGiftWrapTexture('#1C366B', 'rgba(243, 247, 255, 0.32)', 'rgba(255,200,87,0.7)'),
        roughness: 0.56,
      }),
    ];

    this.ribbonMat = new THREE.MeshStandardMaterial({
      color: 0xffc857,
      roughness: 0.32,
      metalness: 0.32,
    });
    this.chimneyMat = new THREE.MeshStandardMaterial({ map: brickTex, roughness: 0.85 });
    this.chimneyRimMat = new THREE.MeshStandardMaterial({ color: 0x6f391f, roughness: 0.88 });
    this.timberMat = new THREE.MeshStandardMaterial({ map: createTimberTexture(), roughness: 0.82 });
    this.pineRimMat = new THREE.MeshStandardMaterial({ color: 0x1e5b43, roughness: 0.78 });
    this.iceMat = new THREE.MeshStandardMaterial({
      map: createIceTexture(),
      roughness: 0.35,
      metalness: 0.15,
    });
    this.iceRimMat = new THREE.MeshStandardMaterial({ color: 0x8cc7f0, roughness: 0.35 });
    this.gingerbreadMat = new THREE.MeshStandardMaterial({
      map: createGingerbreadTexture(),
      roughness: 0.75,
    });
    this.snowMat = new THREE.MeshStandardMaterial({
      map: snowTex,
      color: 0xf3f7ff,
      emissive: 0xcbdcf8,
      emissiveIntensity: 0.28,
      roughness: 0.8,
    });
    this.wireMat = new THREE.MeshBasicMaterial({ color: 0x101c3f });
    this.crackMat = new THREE.MeshBasicMaterial({
      color: 0x0b1124,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
    });
    this.crackGeo = new THREE.PlaneGeometry(0.32, 0.045);

    this.markerMat = new THREE.MeshStandardMaterial({
      color: 0xc62336,
      emissive: 0x6e0d1a,
      emissiveIntensity: 0.55,
      roughness: 0.32,
    });
    this.markerRibbonMat = new THREE.MeshStandardMaterial({
      color: 0xffc857,
      emissive: 0x7a5200,
      emissiveIntensity: 0.4,
      roughness: 0.28,
      metalness: 0.45,
    });

    const bulbHex = [0xc62336, 0xffc857, 0x2fd684, 0x7ae2ff];
    this.bulbMaterials = bulbHex.map(
      (hex) =>
        new THREE.MeshStandardMaterial({
          color: hex,
          emissive: hex,
          emissiveIntensity: 1.1,
          roughness: 0.2,
        })
    );
    this.bulbGlowMaterials = bulbHex.map(
      (hex) =>
        new THREE.MeshBasicMaterial({
          map: glowTex,
          color: hex,
          transparent: true,
          opacity: 0.75,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        })
    );
  }

  initSmokePool() {
    this.smokeGeo = new THREE.SphereGeometry(0.14, 8, 6);
    this.smokePool = [];
    for (let i = 0; i < 20; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xe6effc,
        transparent: true,
        opacity: 0.45,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this.smokeGeo, mat);
      mesh.visible = false;
      this.group.add(mesh);
      this.smokePool.push({
        mesh,
        mat,
        active: false,
        life: 0,
        maxLife: 1.8,
        vx: -0.25,
        vy: 1.1,
      });
    }
    this.smokeSpawnTimer = 0;
  }

  initRubblePool() {
    this.rubbleGeo = new THREE.BoxGeometry(0.14, 0.11, 0.12);
    this.rubblePool = [];
    for (let i = 0; i < 36; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: i % 3 === 0 ? 0xf3f7ff : i % 3 === 1 ? 0x6f391f : 0xc62336,
        transparent: true,
        opacity: 0.95,
      });
      const mesh = new THREE.Mesh(this.rubbleGeo, mat);
      mesh.visible = false;
      this.group.add(mesh);
      this.rubblePool.push({
        mesh,
        mat,
        active: false,
        life: 0,
        maxLife: 0.85,
        vx: 0,
        vy: 0,
        vz: 0,
        vr: 0,
      });
    }
  }

  spawnRubbleBurst(centerX, baseY, width, count = 8) {
    let spawned = 0;
    for (let i = 0; i < this.rubblePool.length && spawned < count; i++) {
      const r = this.rubblePool[i];
      if (r.active) continue;
      r.active = true;
      r.life = 0;
      r.maxLife = 0.55 + Math.random() * 0.45;
      const spreadX = (Math.random() - 0.5) * Math.max(0.6, width * 0.85);
      r.vx = spreadX * 2.4 + (Math.random() - 0.5) * 1.4;
      r.vy = 2.4 + Math.random() * 3.0;
      r.vz = (Math.random() - 0.5) * 1.8;
      r.vr = (Math.random() - 0.5) * 10;
      r.mesh.position.set(centerX + spreadX, baseY + 0.06, (Math.random() - 0.5) * 0.65);
      r.mesh.scale.setScalar(0.65 + Math.random() * 0.85);
      r.mesh.rotation.set(Math.random() * 2, Math.random() * 2, Math.random() * 2);
      r.mat.opacity = 0.95;
      r.mesh.visible = true;
      spawned += 1;
    }
  }

  createBestFlag() {
    const flagGroup = new THREE.Group();
    const poleMat = new THREE.MeshStandardMaterial({
      color: 0xffc857,
      roughness: 0.28,
      metalness: 0.5,
    });
    const clothMat = new THREE.MeshStandardMaterial({
      color: 0xc62336,
      emissive: 0x5c0a14,
      emissiveIntensity: 0.3,
      roughness: 0.6,
    });

    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 1.35, 8), poleMat);
    pole.position.y = 0.675;
    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 8), poleMat);
    finial.position.y = 1.37;

    const pennantGeo = new THREE.ConeGeometry(0.24, 0.62, 4);
    pennantGeo.rotateZ(-Math.PI * 0.5);
    const pennant = new THREE.Mesh(pennantGeo, clothMat);
    pennant.position.set(0.32, 1.12, 0);
    pennant.scale.set(1, 0.85, 0.25);

    flagGroup.add(pole, finial, pennant);
    this.bestFlagCloth = pennant;
    return flagGroup;
  }

  setBestFlagRoof(roofIndex) {
    this.bestFlagRoofIndex = roofIndex;
  }

  createPooledBlock(index) {
    const root = new THREE.Group();

    const body = new THREE.Mesh(this.boxGeo, this.chimneyMat);
    body.position.set(0, -BLOCK_HEIGHT * 0.5 - 0.11, 0);
    root.add(body);

    const cap = new THREE.Mesh(this.capGeo, this.snowMat);
    cap.position.set(0, -0.11, 0);
    root.add(cap);

    const snowDrips = [];
    const dripLengths = [0.85, 1.35, 0.75, 1.4, 0.9];
    for (let i = 0; i < dripLengths.length; i++) {
      const drip = new THREE.Mesh(this.dripGeo, this.snowMat);
      const lenScale = dripLengths[(i + index) % dripLengths.length];
      drip.scale.set(1.05, lenScale, 0.85);
      drip.position.set(0, -0.22 - 0.08 * lenScale, BLOCK_DEPTH * 0.5 + 0.05);
      root.add(drip);
      snowDrips.push(drip);
    }

    const ribbonV = new THREE.Mesh(this.ribbonVGeo, this.ribbonMat);
    ribbonV.position.set(0, -BLOCK_HEIGHT * 0.5 - 0.11, 0);
    const ribbonH = new THREE.Mesh(this.ribbonHGeo, this.ribbonMat);
    ribbonH.position.set(0, -1.25, 0);
    const bow = new THREE.Group();
    bow.position.set(0, -1.25, BLOCK_DEPTH * 0.5 + 0.07);
    const loopL = new THREE.Mesh(this.bowLoopGeo, this.ribbonMat);
    loopL.position.set(-0.14, 0.06, 0);
    loopL.rotation.z = 0.45;
    loopL.scale.set(1.15, 0.75, 0.8);
    const loopR = new THREE.Mesh(this.bowLoopGeo, this.ribbonMat);
    loopR.position.set(0.14, 0.06, 0);
    loopR.rotation.z = -0.45;
    loopR.scale.set(1.15, 0.75, 0.8);
    const knot = new THREE.Mesh(this.bowKnotGeo, this.ribbonMat);
    const tailL = new THREE.Mesh(this.bowTailGeo, this.ribbonMat);
    tailL.position.set(-0.08, -0.15, 0);
    tailL.rotation.z = -0.35;
    const tailR = new THREE.Mesh(this.bowTailGeo, this.ribbonMat);
    tailR.position.set(0.08, -0.15, 0);
    tailR.rotation.z = 0.35;
    bow.add(loopL, loopR, knot, tailL, tailR);

    const rim = new THREE.Mesh(this.rimGeo, this.chimneyRimMat);
    rim.position.set(0, -0.36, 0);
    root.add(ribbonV, ribbonH, bow, rim);

    const lightWire = new THREE.Mesh(this.wireGeo, this.wireMat);
    root.add(lightWire);

    const bulbs = [];
    const bulbGlows = [];
    for (let i = 0; i < 5; i++) {
      const matIdx = (index + i) % this.bulbMaterials.length;
      const bulb = new THREE.Mesh(this.bulbGeo, this.bulbMaterials[matIdx]);
      const glow = new THREE.Mesh(this.glowGeo, this.bulbGlowMaterials[matIdx]);
      root.add(glow, bulb);
      bulbs.push(bulb);
      bulbGlows.push(glow);
    }

    const markerGroup = new THREE.Group();
    markerGroup.position.set(0, 0.042, 0);
    const markerBox = new THREE.Mesh(this.markerGeo, this.markerMat);
    const markerRibbon = new THREE.Mesh(this.markerRibbonGeo, this.markerRibbonMat);
    markerGroup.add(markerBox, markerRibbon);
    root.add(markerGroup);

    const crackGroup = new THREE.Group();
    crackGroup.visible = false;
    const crackSpecs = [
      { x: -0.22, y: 0.015, z: BLOCK_DEPTH * 0.25, rx: -Math.PI * 0.5, rz: 0.24, s: 1.0 },
      { x: 0.14, y: 0.015, z: -BLOCK_DEPTH * 0.16, rx: -Math.PI * 0.5, rz: -0.38, s: 1.1 },
      { x: -0.05, y: -0.24, z: BLOCK_DEPTH * 0.5 + 0.09, rx: 0, rz: 0.65, s: 1.15 },
      { x: 0.2, y: -0.38, z: BLOCK_DEPTH * 0.5 + 0.09, rx: 0, rz: -0.52, s: 0.95 },
      { x: -0.25, y: -0.46, z: BLOCK_DEPTH * 0.5 + 0.09, rx: 0, rz: 0.42, s: 0.9 },
    ];
    for (let i = 0; i < crackSpecs.length; i++) {
      const c = crackSpecs[i];
      const m = new THREE.Mesh(this.crackGeo, this.crackMat);
      m.position.set(c.x, c.y, c.z);
      m.rotation.set(c.rx, 0, c.rz);
      m.scale.set(c.s, 1, 1);
      crackGroup.add(m);
    }
    root.add(crackGroup);

    return {
      index,
      style: 'chimney',
      inUse: false,
      root,
      body,
      cap,
      snowDrips,
      ribbonV,
      ribbonH,
      bow,
      rim,
      lightWire,
      bulbs,
      bulbGlows,
      markerGroup,
      crackGroup,
      width: 1,
      rightEdge: 0,
      leftEdge: -1,
      centerX: -0.5,
      baseCenterX: -0.5,
      isMoving: false,
      moveAmp: 0,
      moveSpeed: 0,
      movePhase: 0,
      gapFromPrev: 0,
      seqIndex: 0,
      cracked: false,
      crumbling: false,
      crumbleTimer: 0,
      crumbleVelY: 0,
      targetY: 0,
      currentY: 0,
    };
  }

  setLandscape(landscapeIndex) {
    this.landscapeIndex = landscapeIndex % 4;
  }

  styleForIndex(seqIdx) {
    const L = this.landscapeIndex;
    if (L === 0) return seqIdx % 2 === 0 ? 'gift' : 'chimney';
    if (L === 1) return 'forest';
    if (L === 2) return 'lake';
    return seqIdx % 3 === 0 ? 'gift' : 'workshop';
  }

  applyBlockStyle(blk, style) {
    blk.style = style;
    const isGift = style === 'gift';
    blk.ribbonV.visible = isGift;
    blk.ribbonH.visible = isGift;
    blk.bow.visible = isGift;
    blk.rim.visible = !isGift;

    if (style === 'gift') {
      blk.body.material = this.giftMaterials[blk.index % this.giftMaterials.length];
    } else if (style === 'forest') {
      blk.body.material = this.timberMat;
      blk.rim.material = this.pineRimMat;
    } else if (style === 'lake') {
      blk.body.material = this.iceMat;
      blk.rim.material = this.iceRimMat;
    } else if (style === 'workshop') {
      blk.body.material = this.gingerbreadMat;
      blk.rim.material = this.ribbonMat;
    } else {
      blk.body.material = this.chimneyMat;
      blk.rim.material = this.chimneyRimMat;
    }
  }

  acquireBlock(
    preferredStyle,
    rightEdge,
    width,
    animateRise = false,
    moveOpts = null,
    gapFromPrev = 2.0,
    seqIndex = 0
  ) {
    let blk = this.pool.find((b) => !b.inUse);
    if (!blk) {
      blk = this.activeBlocks.shift();
    }

    blk.inUse = true;
    blk.seqIndex = seqIndex;
    blk.cracked = false;
    blk.crackGroup.visible = false;
    blk.crumbling = false;
    blk.crumbleTimer = 0;
    blk.crumbleVelY = 0;
    blk.root.rotation.set(0, 0, 0);
    this.applyBlockStyle(blk, preferredStyle);

    if (this.bestFlagRoofIndex && seqIndex === this.bestFlagRoofIndex) {
      blk.root.add(this.bestFlag);
      this.bestFlag.position.set(-width * 0.5 + 0.2, 0, -BLOCK_DEPTH * 0.36);
      this.bestFlag.visible = true;
    } else if (this.bestFlag.parent === blk.root) {
      blk.root.remove(this.bestFlag);
      this.bestFlag.visible = false;
    }
    blk.width = width;
    blk.rightEdge = rightEdge;
    blk.leftEdge = rightEdge - width;
    blk.centerX = rightEdge - width * 0.5;
    blk.baseCenterX = blk.centerX;
    blk.gapFromPrev = gapFromPrev;

    if (moveOpts && moveOpts.moving) {
      blk.isMoving = true;
      blk.moveAmp = moveOpts.amp;
      blk.moveSpeed = moveOpts.speed;
      blk.movePhase = moveOpts.phase;
    } else {
      blk.isMoving = false;
      blk.moveAmp = 0;
      blk.moveSpeed = 0;
      blk.movePhase = 0;
    }

    blk.body.scale.x = width;
    blk.cap.scale.x = width + 0.08;
    blk.lightWire.scale.x = width;

    const halfSpan = Math.max(0.2, width * 0.41);
    for (let i = 0; i < blk.snowDrips.length; i++) {
      const ratio = (i / (blk.snowDrips.length - 1)) * 2 - 1;
      blk.snowDrips[i].position.x = ratio * halfSpan;
    }

    const bulbZ = BLOCK_DEPTH * 0.5 + 0.1;
    for (let i = 0; i < blk.bulbs.length; i++) {
      const ratio = (i / (blk.bulbs.length - 1)) * 2 - 1;
      const u = ratio * 0.82;
      const bx = u * width * 0.5;
      const wireY = -0.25 - 0.18 * (1 - u * u);
      const by = wireY - 0.055;
      blk.bulbs[i].position.set(bx, by, bulbZ);
      blk.bulbGlows[i].position.set(bx, by, bulbZ + 0.03);
    }

    blk.ribbonH.scale.x = width + 0.02;
    blk.rim.scale.x = width + 0.14;

    const markerScale = Math.min(1, (width * 0.5) / 0.36);
    blk.markerGroup.scale.x = markerScale;

    blk.targetY = 0;
    blk.currentY = animateRise ? -2.2 : 0;
    blk.root.position.set(blk.centerX, blk.currentY, 0);
    blk.root.visible = true;

    this.activeBlocks.push(blk);
    return blk;
  }

  freezeBlock(blk) {
    if (!blk) return;
    blk.isMoving = false;
  }

  getBlockBySeqIndex(seqIndex) {
    for (let i = 0; i < this.activeBlocks.length; i++) {
      if (this.activeBlocks[i].seqIndex === seqIndex) {
        return this.activeBlocks[i];
      }
    }
    return null;
  }

  crackRoof(blk, spawnBurst = true) {
    if (!blk) return;
    blk.cracked = true;
    if (blk.crackGroup) {
      blk.crackGroup.visible = true;
    }
    if (spawnBurst) {
      this.spawnRubbleBurst(blk.centerX, blk.currentY, blk.width, 8);
    }
  }

  startCrumble(blk) {
    if (!blk || blk.crumbling) return;
    blk.cracked = true;
    if (blk.crackGroup) {
      blk.crackGroup.visible = true;
    }
    blk.crumbling = true;
    blk.crumbleTimer = 0;
    blk.crumbleVelY = 0;
    this.spawnRubbleBurst(blk.centerX, blk.currentY, blk.width, 10);
  }

  makeMoveOpts(gap, width, difficultyKey, rng = Math.random) {
    const cfg = DIFFICULTIES[difficultyKey] || DIFFICULTIES.easy;
    if (!cfg.movingRoofs) return null;
    const maxSafeByGap = Math.max(0.15, gap * 0.34);
    const maxSafeByReach = Math.max(0.15, (MAX_POLE_LENGTH - gap - width - 0.65) * 0.8);
    const amp = Math.min(0.58, maxSafeByGap, maxSafeByReach);
    return {
      moving: true,
      amp,
      speed: lerp(1.35, 1.95, rng()),
      phase: rng() * Math.PI * 2,
    };
  }

  generateValidatedRoof(seqIndex, difficultyKey, rng = Math.random) {
    const cfg = DIFFICULTIES[difficultyKey] || DIFFICULTIES.easy;
    let params = null;
    let moveOpts = null;

    for (let attempt = 0; attempt < 20; attempt++) {
      params = computeNextBlockParams(seqIndex, difficultyKey, MAX_POLE_LENGTH, rng);
      moveOpts = cfg.movingRoofs
        ? this.makeMoveOpts(params.gap, params.width, difficultyKey, rng)
        : null;
      const win = computeReleaseWindowSeconds(params.width, cfg.growSpeed, moveOpts, 0);
      if (win >= MIN_RELEASE_WINDOW) {
        return { gap: params.gap, width: params.width, moveOpts };
      }
    }

    // Guaranteed fallback if random samples stayed too tight
    const moveEffective = moveOpts && moveOpts.moving ? moveOpts.amp * moveOpts.speed * 0.5 : 0;
    const minSafeWidth =
      Math.ceil(((cfg.growSpeed + moveEffective) * MIN_RELEASE_WINDOW - EDGE_TOLERANCE * 2) * 100) /
        100 +
      0.04;
    const safeWidth = Math.max(params.width, minSafeWidth);
    const maxGap = MAX_POLE_LENGTH - safeWidth - 0.85 - (cfg.movingRoofs ? 0.65 : 0);
    const safeGap = Math.min(params.gap, Math.max(1.0, maxGap));
    return { gap: safeGap, width: safeWidth, moveOpts };
  }

  resetInitialPair(difficultyKey = 'easy', rng = Math.random) {
    for (const blk of this.pool) {
      blk.inUse = false;
      blk.root.visible = false;
    }
    for (let i = 0; i < this.rubblePool.length; i++) {
      this.rubblePool[i].active = false;
      this.rubblePool[i].mesh.visible = false;
    }
    this.activeBlocks.length = 0;
    this.jumpCount = 0;
    this.landscapeIndex = 0;
    this.difficultyKey = difficultyKey;

    const startWidth = difficultyKey === 'impossible' ? 1.25 : difficultyKey === 'hard' ? 1.7 : 2.6;
    if (difficultyKey === 'impossible') {
      const trail1Width = 1.48;
      const trail1Gap = 2.35;
      const trail1Right = -startWidth - trail1Gap;
      const trail2Width = 1.56;
      const trail2Gap = 2.45;
      const trail2Right = trail1Right - trail1Width - trail2Gap;
      this.acquireBlock(this.styleForIndex(2), trail2Right, trail2Width, false, null, 0, -2);
      this.acquireBlock(this.styleForIndex(1), trail1Right, trail1Width, false, null, trail2Gap, -1);
    }
    const first = this.acquireBlock(this.styleForIndex(0), 0, startWidth, false, null, 0, 0);
    const lookahead = [];
    let tail = first;
    for (let i = 0; i < 3; i++) {
      const seq = i + 1;
      const { gap, width, moveOpts } = this.generateValidatedRoof(this.jumpCount + i, difficultyKey, rng);
      const style = this.styleForIndex(seq);
      const next = this.acquireBlock(
        style,
        tail.baseCenterX + tail.width * 0.5 + gap + width,
        width,
        false,
        moveOpts,
        gap,
        seq
      );
      lookahead.push(next);
      tail = next;
    }
    return { currentBlock: first, lookahead };
  }

  spawnNextBlock(
    tailBlock,
    cameraX,
    difficultyKey = this.difficultyKey,
    rng = Math.random,
    minKeepSeqIndex = null
  ) {
    this.jumpCount += 1;
    const idx = this.jumpCount + 2;
    const seq = idx + 1;
    const { gap, width, moveOpts } = this.generateValidatedRoof(idx, difficultyKey, rng);
    const style = this.styleForIndex(seq);
    const tailRight = tailBlock.baseCenterX + tailBlock.width * 0.5;
    const nextBlock = this.acquireBlock(
      style,
      tailRight + gap + width,
      width,
      true,
      moveOpts,
      gap,
      seq
    );

    this.recycleOffscreen(cameraX, minKeepSeqIndex);
    return nextBlock;
  }

  recycleOffscreen(cameraX, minKeepSeqIndex = null) {
    const cutoffX = cameraX - 24;
    for (let i = this.activeBlocks.length - 1; i >= 0; i--) {
      const blk = this.activeBlocks[i];
      if (blk.crumbling && blk.currentY < -14) {
        blk.inUse = false;
        blk.root.visible = false;
        this.activeBlocks.splice(i, 1);
        continue;
      }
      if (minKeepSeqIndex !== null && blk.seqIndex >= minKeepSeqIndex) {
        continue;
      }
      if (blk.rightEdge < cutoffX) {
        blk.inUse = false;
        blk.root.visible = false;
        this.activeBlocks.splice(i, 1);
      }
    }
  }

  update(dt, elapsedTime, reducedMotion = false, antigravity = false) {
    const pulse = 1 + Math.sin(elapsedTime * 5.2) * 0.08;
    const moveFactor = reducedMotion ? 0.45 : 1.0;
    for (let i = 0; i < this.activeBlocks.length; i++) {
      const blk = this.activeBlocks[i];
      if (blk.isMoving) {
        blk.movePhase += blk.moveSpeed * moveFactor * dt;
        const offsetX = Math.sin(blk.movePhase) * blk.moveAmp;
        blk.centerX = blk.baseCenterX + offsetX;
        blk.leftEdge = blk.centerX - blk.width * 0.5;
        blk.rightEdge = blk.centerX + blk.width * 0.5;
        blk.root.position.x = blk.centerX;
      }
      if (blk.crumbling) {
        blk.crumbleTimer += dt;
        if (blk.crumbleTimer < 0.36) {
          if (!reducedMotion) {
            blk.root.position.x = blk.centerX + Math.sin(blk.crumbleTimer * 48) * 0.04;
          }
        } else {
          blk.crumbleVelY -= 16 * dt;
          blk.currentY += blk.crumbleVelY * dt;
          blk.root.position.set(blk.centerX, blk.currentY, 0);
          blk.root.rotation.z -= 0.28 * dt;
        }
      } else if (blk.currentY < blk.targetY) {
        blk.currentY = lerp(blk.currentY, blk.targetY, 1 - Math.exp(-12 * dt));
        if (Math.abs(blk.targetY - blk.currentY) < 0.005) {
          blk.currentY = blk.targetY;
        }
        blk.root.position.y = blk.currentY;
      }

      if (antigravity) {
        const floatBob = reducedMotion ? 0.28 : 0.32 + Math.sin(elapsedTime * 3.0 + i) * 0.14;
        blk.markerGroup.position.y = floatBob;
        if (blk.style === 'gift' && !blk.crumbling && blk.currentY >= -0.05) {
          blk.root.position.y = reducedMotion ? 0.1 : Math.sin(elapsedTime * 2.2 + i) * 0.12;
        }
      } else {
        blk.markerGroup.position.y = 0.042;
        if (!blk.crumbling && blk.currentY === 0) {
          blk.root.position.y = 0;
        }
      }

      blk.markerGroup.scale.y = pulse;
    }

    // Chimney smoke puffs drifting from chimney roofs
    if (!reducedMotion) {
      this.smokeSpawnTimer -= dt;
      if (this.smokeSpawnTimer <= 0) {
        this.smokeSpawnTimer = 0.34;
        for (let i = 0; i < this.activeBlocks.length; i++) {
          const blk = this.activeBlocks[i];
          if (blk.style !== 'chimney' || blk.crumbling) continue;
          const puff = this.smokePool.find((p) => !p.active);
          if (!puff) break;
          puff.active = true;
          puff.life = 0;
          puff.maxLife = 1.6 + Math.random() * 0.6;
          puff.vx = -0.25 + (Math.random() - 0.5) * 0.22;
          puff.vy = 0.95 + Math.random() * 0.45;
          puff.mesh.position.set(
            blk.centerX - blk.width * 0.22,
            blk.currentY + 0.08,
            -BLOCK_DEPTH * 0.38
          );
          puff.mesh.scale.setScalar(0.6);
          puff.mat.opacity = 0.4;
          puff.mesh.visible = true;
          break;
        }
      }
    }

    for (let i = 0; i < this.smokePool.length; i++) {
      const p = this.smokePool[i];
      if (!p.active) continue;
      p.life += dt;
      const t = p.life / p.maxLife;
      if (t >= 1) {
        p.active = false;
        p.mesh.visible = false;
        continue;
      }
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.scale.setScalar(0.6 + t * 1.45);
      p.mat.opacity = 0.42 * (1 - t);
    }

    for (let i = 0; i < this.bulbMaterials.length; i++) {
      const phase = elapsedTime * 4.2 + i * 1.57;
      const wave = 0.5 + 0.5 * Math.sin(phase);
      this.bulbMaterials[i].emissiveIntensity = 0.3 + wave * 1.35;
      this.bulbGlowMaterials[i].opacity = 0.25 + wave * 0.65;
    }

    for (let i = 0; i < this.rubblePool.length; i++) {
      const r = this.rubblePool[i];
      if (!r.active) continue;
      r.life += dt;
      const t = r.life / r.maxLife;
      if (t >= 1) {
        r.active = false;
        r.mesh.visible = false;
        continue;
      }
      r.vy -= 18 * dt;
      r.mesh.position.x += r.vx * dt;
      r.mesh.position.y += r.vy * dt;
      r.mesh.position.z += r.vz * dt;
      r.mesh.rotation.z += r.vr * dt;
      r.mesh.rotation.x += r.vr * 0.6 * dt;
      r.mat.opacity = 0.95 * (1 - t);
    }

    if (this.bestFlag && this.bestFlag.visible && !reducedMotion) {
      this.bestFlagCloth.rotation.y = Math.sin(elapsedTime * 5.0) * 0.22;
    }
  }
}
