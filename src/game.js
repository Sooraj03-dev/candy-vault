import * as THREE from 'three';
import { BlockManager, evaluateLanding, MAX_POLE_LENGTH } from './blocks.js';
import {
  DIFFICULTIES,
  createDailyRng,
  getBestEscape,
  getBestRoof,
  getBestScore,
  getTop5,
  recordRunScore,
  shareScore,
} from './competition.js';
import { EnemyManager, SnowKing } from './enemies.js';
import { Player } from './player.js';
import { SnowEnvironment } from './snow.js';
import { AudioController } from './audio.js';
import { UIController } from './ui.js';

const STATE = {
  GATE: 'GATE',
  OPENING: 'OPENING',
  START: 'START',
  IDLE: 'IDLE',
  GROWING: 'GROWING',
  VAULTING: 'VAULTING',
  WALKING: 'WALKING',
  FALLING: 'FALLING',
  CAUGHT: 'CAUGHT',
  GAME_OVER: 'GAME_OVER',
};

const SANTA_EDGE_OFFSET = 0.42;
const MIN_POLE_LENGTH = 0.18;
const DIFF_KEY = 'candy_vault_difficulty';
const GAMEOVER_RESTART_DELAY = 0.45;
const KONAMI_SEQUENCE = [
  'ArrowUp',
  'ArrowUp',
  'ArrowDown',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'ArrowLeft',
  'ArrowRight',
  'KeyB',
  'KeyA',
];
const GAMEPLAY_STATES = new Set([
  STATE.IDLE,
  STATE.GROWING,
  STATE.VAULTING,
  STATE.WALKING,
  STATE.FALLING,
  STATE.CAUGHT,
]);

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function loadDifficulty() {
  try {
    const saved = window.localStorage.getItem(DIFF_KEY);
    return saved && DIFFICULTIES[saved] ? saved : 'easy';
  } catch {
    return 'easy';
  }
}

function saveDifficulty(diffKey) {
  try {
    window.localStorage.setItem(DIFF_KEY, diffKey);
  } catch {
    // Ignore storage errors
  }
}

function createCandyCaneTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#F3F7FF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = '#C62336';
  const stripeH = 32;
  for (let y = -canvas.height; y < canvas.height * 2; y += stripeH * 2) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(canvas.width, y + canvas.width * 0.75);
    ctx.lineTo(canvas.width, y + canvas.width * 0.75 + stripeH);
    ctx.lineTo(0, y + stripeH);
    ctx.closePath();
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class Game {
  constructor(container) {
    this.container = container;
    this.state = STATE.START;

    this.difficultyKey = loadDifficulty();
    this.isDaily = false;
    this.runRng = Math.random;
    this.lives = DIFFICULTIES[this.difficultyKey].lives;
    this.score = 0;
    this.bestScore = getBestScore(this.difficultyKey);
    this.bestBeforeRun = this.bestScore;
    this.bestEscape = getBestEscape('impossible');
    this.currentRoofIndex = 0;
    this.landingsThisRun = 0;
    this.jumpWasCloseCall = false;
    this.caughtElapsed = 0;
    this.caughtDuration = 0.95;

    const impGrow = DIFFICULTIES.impossible.growSpeed;
    const impFullCharge = MAX_POLE_LENGTH / impGrow;
    const impFullVault = clamp(0.38 + Math.sqrt(MAX_POLE_LENGTH) * 0.075, 0.4, 0.62);
    const impMaxWalk = DIFFICULTIES.impossible.maxWidthStart / 4.0;
    this.impossibleMinInterval = impFullCharge + impFullVault + impMaxWalk + 0.5;
    this.combo = 0;
    this.perfectLandings = 0;
    this.maxCombo = 0;
    this.tier = 0;
    this.isPinePole = false;
    this.hasFirstJump = false;
    this.brokenBestThisRun = false;
    this.hasPlayedOpening = false;
    this.openingElapsed = 0;
    this.openingLanded = false;
    this.openingShook = false;
    this.openingCaught = false;
    this.growDir = 1;
    this.elapsedTime = 0;
    this.gameOverAt = 0;

    this.poleLength = 0;
    this.poleBend = 0;
    this.poleBaseX = 0;
    this.santaStartX = -SANTA_EDGE_OFFSET;
    this.landingX = 0;
    this.vaultElapsed = 0;
    this.vaultDuration = 0.48;
    this.walkTargetX = 0;
    this.fallOutcome = 'short';

    this.paused = false;
    this.antigravityArmed = false;
    this.antigravityRun = false;
    this.konamiUnlocked = false;
    this.konamiIndex = 0;
    this.menuTyped = '';
    this.moonTapCount = 0;
    this.titleTapCount = 0;
    this.gingerTriggered = false;
    this.pendingOpeningLaughDelay = 0;
    this.pendingStepLaughDelay = 0;
    this.pendingNewBestLaugh = false;

    const now = new Date();
    this.isChristmasDay = now.getMonth() === 11 && now.getDate() === 25;

    this.isHolding = false;
    this.activePointerId = null;
    this.spaceDown = false;
    this.cameraTargetX = 2.5;
    this.cameraCurrentX = 2.5;
    this.shakeDuration = 0.34;
    this.shakeTime = 0;
    this.shakeIntensity = 0.24;
    this._projVec = new THREE.Vector3();
    this.raycaster = new THREE.Raycaster();
    this.ndc = new THREE.Vector2();

    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    this.reducedMotion = mq ? mq.matches : false;
    if (mq?.addEventListener) {
      mq.addEventListener('change', (e) => {
        this.reducedMotion = e.matches;
      });
    }

    this.initScene();
    this.initPolePool();
    this.initPreviewDot();
    this.initOpeningProps();

    this.blocks = new BlockManager(this.scene);
    this.enemies = new EnemyManager(this.scene);
    this.snowKing = new SnowKing(this.scene);
    this.player = new Player(this.scene);
    this.snow = new SnowEnvironment(this.scene);
    this.audio = new AudioController();
    this.ui = new UIController({
      onBegin: () => this.beginExperience(),
      onStart: () => this.startGame(),
      onRestart: () => this.restartGame(),
      onMenu: () => this.exitToMenu(),
      onToggleMute: () => {
        const muted = this.audio.toggleMute();
        this.ui.setVolume(this.audio.volume, muted);
        return muted;
      },
      onChangeVolume: (vol) => {
        this.audio.unlock();
        const res = this.audio.setVolume(vol);
        this.ui.setMuted(res.muted);
        return res;
      },
      onPause: () => this.pauseGame(),
      onResume: () => this.resumeGame(),
      onExitToMenu: () => this.exitToMenu(),
      onSelectDifficulty: (diff) => this.setDifficulty(diff),
      onToggleDaily: () => this.toggleDaily(),
      onSkipOpening: () => this.finishOpening(),
      onTitleTap: () => this.handleTitleTap(),
      onShare: () =>
        shareScore({
          score: this.score,
          difficultyKey: this.difficultyKey,
          isDaily: this.isDaily,
        }),
    });
    this.ui.setMuted(this.audio.muted);
    this.ui.setVolume(this.audio.volume, this.audio.muted);
    this.ui.setChristmasBanner(this.isChristmasDay);
    this.heartbeatTimer = 0.5;

    this.resetWorld();
    this.state = STATE.GATE;
    this.ui.showTapToBegin();
    this.bindInputs();
    this.resize();
  }

  initScene() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x101c3f);

    this.camera = new THREE.PerspectiveCamera(42, 1, 0.5, 160);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.container.appendChild(this.renderer.domElement);

    const hemi = new THREE.HemisphereLight(0xd7e6ff, 0x101c3f, 1.05);
    this.scene.add(hemi);

    const dir = new THREE.DirectionalLight(0xfff1d6, 1.32);
    dir.position.set(6, 12, 9);
    this.scene.add(dir);

    const rim = new THREE.DirectionalLight(0x7fb4ff, 0.42);
    rim.position.set(-7, 4, -5);
    this.scene.add(rim);
  }

  initPolePool() {
    this.candySegGeo = new THREE.CylinderGeometry(0.068, 0.068, 0.25, 12);
    this.candySegGeo.translate(0, 0.125, 0);
    this.candyHookGeo = new THREE.TorusGeometry(0.14, 0.066, 10, 14, Math.PI);

    this.trunkGeo = new THREE.CylinderGeometry(0.045, 0.065, 1, 10);
    this.trunkGeo.translate(0, 0.5, 0);
    this.pineGeo = new THREE.ConeGeometry(0.24, 0.42, 9);
    this.pineSnowGeo = new THREE.ConeGeometry(0.16, 0.16, 9);
    this.starGeo = new THREE.OctahedronGeometry(0.11, 0);

    this.polePool = [];
    for (let i = 0; i < 6; i++) {
      const kind = i < 3 ? 'candy' : 'pine';
      const pivot = new THREE.Group();
      pivot.visible = false;
      this.scene.add(pivot);

      if (kind === 'candy') {
        const tex = createCandyCaneTexture();
        const candyMat = new THREE.MeshStandardMaterial({
          map: tex,
          roughness: 0.4,
          metalness: 0.08,
        });
        const goldenMat = new THREE.MeshStandardMaterial({
          color: 0xffd25a,
          emissive: 0x6b4500,
          emissiveIntensity: 0.35,
          roughness: 0.22,
          metalness: 0.82,
        });
        const segPivots = [];
        const segMeshes = [];
        let parentNode = pivot;
        for (let s = 0; s < 4; s++) {
          const segPivot = new THREE.Group();
          const segMesh = new THREE.Mesh(this.candySegGeo, candyMat);
          segPivot.add(segMesh);
          parentNode.add(segPivot);
          segPivots.push(segPivot);
          segMeshes.push(segMesh);
          parentNode = segPivot;
        }
        const hook = new THREE.Mesh(this.candyHookGeo, candyMat);
        hook.position.set(0.14, 0.25, 0);
        parentNode.add(hook);

        this.polePool.push({
          kind,
          pivot,
          segPivots,
          segMeshes,
          hook,
          tex,
          candyMat,
          goldenMat,
          materials: [candyMat, goldenMat],
          inUse: false,
          fading: false,
          opacity: 1,
          baseX: 0,
        });
      } else {
        const trunkMat = new THREE.MeshStandardMaterial({ color: 0x8a4b2a, roughness: 0.9 });
        const pineMat = new THREE.MeshStandardMaterial({ color: 0x1e5b43, roughness: 0.82 });
        const pineSnowMat = new THREE.MeshStandardMaterial({ color: 0xf3f7ff, roughness: 0.82 });
        const starMat = new THREE.MeshStandardMaterial({
          color: 0xffc857,
          emissive: 0x8f5b00,
          emissiveIntensity: 0.65,
          roughness: 0.25,
          metalness: 0.5,
        });
        const trunk = new THREE.Mesh(this.trunkGeo, trunkMat);
        pivot.add(trunk);

        const tiers = [];
        const tierCount = 7;
        for (let t = 0; t < tierCount; t++) {
          const tierGroup = new THREE.Group();
          const cone = new THREE.Mesh(this.pineGeo, pineMat);
          const snow = new THREE.Mesh(this.pineSnowGeo, pineSnowMat);
          snow.position.y = 0.14;
          tierGroup.add(cone, snow);
          pivot.add(tierGroup);
          tiers.push(tierGroup);
        }

        const star = new THREE.Mesh(this.starGeo, starMat);
        pivot.add(star);

        this.polePool.push({
          kind,
          pivot,
          trunk,
          tiers,
          star,
          materials: [trunkMat, pineMat, pineSnowMat, starMat],
          inUse: false,
          fading: false,
          opacity: 1,
          baseX: 0,
        });
      }
    }
    this.activePole = null;
  }

  applyPoleMaterial(pole) {
    if (pole.kind !== 'candy') return;
    const mat = this.konamiUnlocked ? pole.goldenMat : pole.candyMat;
    for (const m of pole.segMeshes) {
      m.material = mat;
    }
    pole.hook.material = mat;
  }

  setPoleOpacity(pole, opacity) {
    pole.opacity = opacity;
    const isTransparent = opacity < 0.999;
    for (const mat of pole.materials) {
      if (mat.transparent !== isTransparent) {
        mat.transparent = isTransparent;
        mat.needsUpdate = true;
      }
      mat.opacity = opacity;
    }
  }

  startPoleFade(pole) {
    if (!pole) return;
    pole.fading = true;
    this.setPoleOpacity(pole, Math.min(1, pole.opacity));
  }

  updatePoleFades(dt) {
    const fadeRate = this.reducedMotion ? 4.0 : 1.7;
    for (const pole of this.polePool) {
      if (!pole.fading || !pole.pivot.visible) continue;
      const nextOpacity = Math.max(0, pole.opacity - fadeRate * dt);
      this.setPoleOpacity(pole, nextOpacity);
      if (nextOpacity <= 0) {
        pole.fading = false;
        pole.inUse = false;
        pole.pivot.visible = false;
        this.setPoleOpacity(pole, 1);
      }
    }
  }

  unlockKonami() {
    this.konamiUnlocked = true;
    this.player.setSunglasses(true);
    for (const p of this.polePool) {
      this.applyPoleMaterial(p);
    }
    this.ui.showPopup('Golden cane & shades!', null, true);
  }

  acquirePole(kind, baseX) {
    const cutoff = this.cameraCurrentX - 18;
    for (const p of this.polePool) {
      if (p.inUse && p !== this.activePole && p.baseX < cutoff) {
        p.inUse = false;
        p.fading = false;
        p.pivot.visible = false;
        this.setPoleOpacity(p, 1);
      }
    }

    let pole = this.polePool.find((p) => !p.inUse && p.kind === kind);
    if (!pole) {
      pole = this.polePool.find((p) => p !== this.activePole && p.fading && p.kind === kind);
    }
    if (!pole) {
      pole = this.polePool.find((p) => p !== this.activePole && p.kind === kind);
    }

    pole.inUse = true;
    pole.fading = false;
    this.setPoleOpacity(pole, 1);
    pole.baseX = baseX;
    pole.pivot.position.set(baseX, 0, -0.02);
    pole.pivot.rotation.set(0, 0, 0);
    this.applyPoleMaterial(pole);
    pole.pivot.visible = true;
    this.activePole = pole;
    this.poleBend = 0;
    this.setPoleVisualLength(pole, 0.08, 0);
  }

  setPoleVisualLength(pole, length, bendAngle = 0) {
    const safeLen = Math.max(0.001, length);
    if (pole.kind === 'candy') {
      const segLen = 0.25 * safeLen;
      for (let s = 0; s < pole.segPivots.length; s++) {
        pole.segMeshes[s].scale.y = safeLen;
        pole.segPivots[s].position.y = s === 0 ? 0 : segLen;
        pole.segPivots[s].rotation.z = bendAngle * (s === 0 ? 0.35 : 1.0);
      }
      pole.hook.position.set(0.14, segLen, 0);
      pole.tex.repeat.set(1, Math.max(0.25, safeLen * 0.225));
    } else {
      pole.trunk.scale.y = safeLen;
      pole.star.position.y = safeLen;

      const count = pole.tiers.length;
      for (let i = 0; i < count; i++) {
        const frac = (i + 1) / (count + 0.6);
        const yPos = safeLen * lerp(0.24, 0.92, frac);
        const tier = pole.tiers[i];
        const visibleThreshold = (i + 1) * 0.25;
        const spread = clamp((safeLen - visibleThreshold * 0.4) / 0.6, 0, 1);
        const widthScale = lerp(1.15, 0.55, frac) * spread;
        tier.visible = spread > 0.02;
        tier.position.y = yPos;
        tier.rotation.z = bendAngle * 1.4;
        tier.scale.set(widthScale, clamp(safeLen * 0.25, 0.35, 1.0), widthScale);
      }
    }
  }

  getCameraFraming() {
    const aspect = this.camera.aspect || 1;
    const tanHalfFov = Math.tan(THREE.MathUtils.degToRad(this.camera.fov * 0.5));
    const isImpossible = this.difficultyKey === 'impossible';
    // Zoomed out ~40%: shows current roof + next 2 roofs and keeps full 9.2u cane inside frame;
    // Impossible widens slightly so 2 roofs + Snow King behind Santa at 40% stay clearly framed
    const minHeight = aspect < 1 ? 16.4 : 16.8;
    const minWidth = isImpossible
      ? aspect < 1
        ? 22.8
        : 25.0
      : aspect < 1
        ? 19.6
        : 22.8;

    const distH = minHeight / (2 * tanHalfFov);
    const distW = minWidth / (2 * tanHalfFov * aspect);
    const dist = Math.max(distH, distW);

    const visibleHeight = 2 * dist * tanHalfFov;
    const visibleWidth = visibleHeight * aspect;
    return { dist, visibleHeight, visibleWidth, aspect };
  }

  getCameraTargetXForBlock(block) {
    const { visibleWidth } = this.getCameraFraming();
    const santaAnchorX = block.rightEdge - SANTA_EDGE_OFFSET;
    // Left edge = camX - 0.5 * visibleWidth;
    // Impossible frames Santa at 40% from left (camX = santa + 0.10*w) to keep Snow King clearly visible;
    // Easy & Hard keep Santa at 20% from left (camX = santa + 0.30*w).
    const offsetFactor = this.difficultyKey === 'impossible' ? 0.1 : 0.3;
    return santaAnchorX + offsetFactor * visibleWidth;
  }

  getOffscreenLeftX(santaX) {
    const { visibleWidth } = this.getCameraFraming();
    return santaX - 0.2 * visibleWidth - 2.6;
  }

  initOpeningProps() {
    this.introGroup = new THREE.Group();
    this.introGroup.visible = false;
    this.scene.add(this.introGroup);

    // Hero foreground sleigh + 3 reindeer for the 4s opening sequence
    this.introSleigh = new THREE.Group();
    const sleighRed = new THREE.MeshStandardMaterial({ color: 0xc62336, roughness: 0.5 });
    const sleighGold = new THREE.MeshStandardMaterial({
      color: 0xffc857,
      roughness: 0.3,
      metalness: 0.5,
    });
    const deerMat = new THREE.MeshStandardMaterial({ color: 0x8a4b2a, roughness: 0.8 });
    const noseMat = new THREE.MeshBasicMaterial({ color: 0xc62336 });

    const body = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.65, 0.85), sleighRed);
    body.position.set(-0.2, 0.35, 0);
    const runner = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.09, 0.14), sleighGold);
    runner.position.set(-0.15, 0, 0.32);
    const runnerBack = runner.clone();
    runnerBack.position.z = -0.32;
    const tip = new THREE.Mesh(
      new THREE.TorusGeometry(0.24, 0.045, 8, 12, Math.PI * 0.75),
      sleighGold
    );
    tip.position.set(0.9, 0.22, 0.32);
    tip.rotation.z = -0.3;

    this.introSleigh.add(body, runner, runnerBack, tip);

    const deerBodyGeo = new THREE.BoxGeometry(0.65, 0.28, 0.24);
    const deerNeckGeo = new THREE.BoxGeometry(0.14, 0.32, 0.14);
    const deerHeadGeo = new THREE.BoxGeometry(0.24, 0.2, 0.18);
    for (let i = 0; i < 3; i++) {
      const d = new THREE.Group();
      d.position.set(1.5 + i * 1.1, 0.28 + (i % 2) * 0.1, 0);
      const db = new THREE.Mesh(deerBodyGeo, deerMat);
      const dn = new THREE.Mesh(deerNeckGeo, deerMat);
      dn.position.set(0.24, 0.2, 0);
      dn.rotation.z = -0.35;
      const dh = new THREE.Mesh(deerHeadGeo, deerMat);
      dh.position.set(0.36, 0.34, 0);
      d.add(db, dn, dh);
      if (i === 2) {
        const rn = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), noseMat);
        rn.position.set(0.5, 0.35, 0);
        d.add(rn);
      }
      this.introSleigh.add(d);
    }

    // Falling candy cane prop that Santa catches
    this.introCane = new THREE.Group();
    const caneTex = createCandyCaneTexture();
    caneTex.repeat.set(1, 1.5);
    const caneMat = new THREE.MeshStandardMaterial({ map: caneTex, roughness: 0.4 });
    const caneShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 1.5, 10), caneMat);
    const caneHook = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.062, 8, 12, Math.PI), caneMat);
    caneHook.position.set(0.14, 0.75, 0);
    this.introCane.add(caneShaft, caneHook);
    this.introCane.visible = false;

    this.introGroup.add(this.introSleigh, this.introCane);
  }

  beginExperience() {
    if (this.state !== STATE.GATE) return;
    this.audio.startMusic();
    if (!this.reducedMotion && !this.hasPlayedOpening) {
      this.startOpening();
    } else {
      this.hasPlayedOpening = true;
      this.titleTapCount = 0;
      this.menuTyped = '';
      this.state = STATE.START;
      this.ui.playSnowWipe(this.reducedMotion);
      this.ui.showStart(this.bestScore, this.difficultyKey, this.isDaily);
    }
  }

  startOpening() {
    this.state = STATE.OPENING;
    this.openingElapsed = 0;
    this.openingLanded = false;
    this.openingShook = false;
    this.openingCaught = false;
    this.pendingOpeningLaughDelay = 0;
    this.introGroup.visible = true;
    this.introSleigh.visible = true;
    this.introCane.visible = false;
    this.ui.showOpening();
  }

  finishOpening() {
    if (this.state !== STATE.OPENING) return;
    this.hasPlayedOpening = true;
    this.pendingOpeningLaughDelay = 0;
    this.audio.stopAllEffects();
    this.audio.setMusicLowered(false);
    this.introGroup.visible = false;
    this.introCane.visible = false;
    this.player.reset(this.currentBlock.rightEdge - SANTA_EDGE_OFFSET);
    this.player.setLookBack(0);
    this.titleTapCount = 0;
    this.menuTyped = '';
    this.state = STATE.START;
    this.ui.playSnowWipe(this.reducedMotion);
    this.ui.showStart(this.bestScore, this.difficultyKey, this.isDaily);
  }

  updateOpening(dt) {
    this.openingElapsed += dt;
    const t = this.openingElapsed;
    const santaTargetX = this.currentBlock.rightEdge - SANTA_EDGE_OFFSET;

    if (this.pendingOpeningLaughDelay > 0) {
      this.pendingOpeningLaughDelay -= dt;
      if (this.pendingOpeningLaughDelay <= 0) {
        this.pendingOpeningLaughDelay = 0;
        this.audio.playLaugh();
      }
    }

    // 0..1.25s: Sleigh flies in from left; 1.25..2.5s: Gust hits and sleigh zooms off upper right
    if (t < 1.25) {
      const u = t / 1.25;
      const ease = 1 - Math.pow(1 - u, 2);
      const sx = lerp(-12, santaTargetX + 0.2, ease);
      const sy = lerp(8.4, 5.4, ease) + Math.sin(t * 5) * 0.2;
      this.introSleigh.position.set(sx, sy, 0);
      this.introSleigh.rotation.z = -0.08 * (1 - u);

      this.player.root.position.set(sx - 0.25, sy + 0.35, 0.08);
      this.player.bodyPivot.rotation.set(0, 0, 0);
      this.player.leftArmPivot.rotation.z = 0.5;
      this.player.rightArmPivot.rotation.z = 0.5;
    } else if (t < 2.6) {
      if (!this.openingShook && t >= 1.25) {
        this.openingShook = true;
        // Gust swirl puff in midair as Santa leaves the sleigh
        this.player.spawnLandPuff(santaTargetX, false, 5.4);
        this.audio.playFall();
      }
      const g = Math.min(1, (t - 1.25) / 1.1);
      const gustX = lerp(santaTargetX + 0.2, 22, g * g);
      const gustY = lerp(5.4, 13.5, g) + Math.sin(g * Math.PI) * 1.2;
      this.introSleigh.position.set(gustX, gustY, 0);
      this.introSleigh.rotation.z = 0.38 * Math.sin(g * Math.PI * 0.8);
    } else {
      this.introSleigh.visible = false;
    }

    // 1.25..2.45s: Santa tumbles spinning down onto first roof
    if (t >= 1.25 && t < 2.45) {
      const u = (t - 1.25) / 1.2;
      const fallY = lerp(5.75, 0, u * u);
      this.player.root.position.set(santaTargetX, fallY, 0);
      this.player.bodyPivot.rotation.z = -u * Math.PI * 4;
      this.player.leftArmPivot.rotation.z = 2.2;
      this.player.rightArmPivot.rotation.z = 1.6;
    } else if (t >= 2.45 && t < 3.1) {
      if (!this.openingLanded) {
        this.openingLanded = true;
        this.player.root.position.set(santaTargetX, 0, 0);
        this.player.bodyPivot.rotation.z = 0;
        this.player.spawnLandPuff(santaTargetX, true);
        this.audio.stopFalling();
        this.audio.playSnowStep();
        this.pendingOpeningLaughDelay = 0.16;
      }
      // Shake off snow
      const st = t - 2.45;
      this.player.bodyPivot.rotation.z = Math.sin(st * 28) * 0.22 * (1 - st / 0.65);
      this.player.leftArmPivot.rotation.z = 0.7 + Math.sin(st * 24) * 0.5;
      this.player.rightArmPivot.rotation.z = 0.7 - Math.sin(st * 24) * 0.5;
    } else if (t >= 3.1 && t < 4.0) {
      // Catch falling candy cane
      const ct = (t - 3.1) / 0.55;
      this.introCane.visible = true;
      if (ct < 1) {
        this.introCane.position.set(santaTargetX + 0.16, lerp(8.5, 0.95, ct * ct), 0.28);
        this.introCane.rotation.z = (1 - ct) * Math.PI * 2;
        this.player.bodyPivot.rotation.z = 0;
        this.player.leftArmPivot.rotation.z = 2.5 * ct;
        this.player.rightArmPivot.rotation.z = 2.5 * ct;
      } else {
        if (!this.openingCaught) {
          this.openingCaught = true;
          this.player.spawnLandPuff(santaTargetX, false);
        }
        const post = t - 3.65;
        const hop = Math.sin(Math.min(1, post / 0.3) * Math.PI) * 0.25;
        this.player.root.position.set(santaTargetX, hop, 0);
        this.introCane.position.set(santaTargetX + 0.28, 0.95 + hop, 0.28);
        this.introCane.rotation.z = -0.25;
        this.player.leftArmPivot.rotation.z = 1.6;
        this.player.rightArmPivot.rotation.z = 1.6;
      }
    }

    if (t >= 4.0) {
      this.finishOpening();
    }
  }

  initPreviewDot() {
    this.previewGroup = new THREE.Group();
    const ringGeo = new THREE.RingGeometry(0.14, 0.22, 24);
    ringGeo.rotateX(-Math.PI * 0.5);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xffc857,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const dotGeo = new THREE.CircleGeometry(0.09, 18);
    dotGeo.rotateX(-Math.PI * 0.5);
    const dotMat = new THREE.MeshBasicMaterial({
      color: 0xf3f7ff,
      depthWrite: false,
    });
    this.previewGroup.add(new THREE.Mesh(ringGeo, ringMat), new THREE.Mesh(dotGeo, dotMat));
    this.previewGroup.position.set(0, 0.08, 0.02);
    this.previewGroup.visible = false;
    this.scene.add(this.previewGroup);
  }

  getDifficultyConfig() {
    return DIFFICULTIES[this.difficultyKey] || DIFFICULTIES.easy;
  }

  setDifficulty(diffKey) {
    if (!DIFFICULTIES[diffKey]) return;
    this.difficultyKey = diffKey;
    saveDifficulty(diffKey);
    this.bestScore = getBestScore(this.difficultyKey);
    if (this.ui) {
      this.ui.bestEl.textContent = String(this.bestScore);
    }
    if (this.state === STATE.START) {
      this.resetWorld();
    }
  }

  toggleDaily() {
    this.isDaily = !this.isDaily;
    if (this.state === STATE.START) {
      this.resetWorld();
    }
    return this.isDaily;
  }

  resetWorld() {
    for (const p of this.polePool) {
      p.inUse = false;
      p.fading = false;
      p.pivot.visible = false;
      this.setPoleOpacity(p, 1);
    }
    this.activePole = null;
    if (this.previewGroup) {
      this.previewGroup.visible = false;
    }
    if (this.enemies) {
      this.enemies.resetAll();
    }
    if (this.snowKing) {
      this.snowKing.hide();
    }
    if (this.ui) {
      this.ui.setFrost(0);
      this.ui.updateKingDistance(2, 0, false);
    }

    const cfg = this.getDifficultyConfig();
    this.lives = cfg.lives;
    this.heartbeatTimer = 0.5;
    this.currentRoofIndex = 0;
    this.landingsThisRun = 0;
    this.jumpWasCloseCall = false;
    this.caughtElapsed = 0;
    this.bestScore = getBestScore(this.difficultyKey);
    this.bestEscape = getBestEscape('impossible');
    this.runRng = this.isDaily ? createDailyRng(this.difficultyKey) : Math.random;

    this.blocks.setBestFlagRoof(getBestRoof(this.difficultyKey));
    const { currentBlock, lookahead } = this.blocks.resetInitialPair(
      this.difficultyKey,
      this.runRng
    );
    this.currentBlock = currentBlock;
    this.lookahead = lookahead;
    this.nextBlock = this.lookahead[0];

    for (let i = 0; i < this.lookahead.length; i++) {
      this.enemies.maybeSpawnForBlock(
        this.lookahead[i],
        this.lookahead[i].seqIndex,
        0,
        this.difficultyKey,
        this.runRng,
        cfg.growSpeed
      );
    }

    this.poleLength = 0;
    this.poleBend = 0;
    this.poleBaseX = this.currentBlock.rightEdge;
    this.tier = 0;
    this.isPinePole = false;
    this.hasFirstJump = false;
    this.gingerTriggered = false;
    this.growDir = 1;
    this.antigravityRun = this.antigravityArmed;
    this.snow.setBlizzardMode(this.difficultyKey === 'impossible');
    this.snow.setTier(0);
    this.blocks.setLandscape(0);

    this.player.reset(this.currentBlock.rightEdge - SANTA_EDGE_OFFSET);
    this.player.setLookBack(0);

    this.cameraTargetX = this.getCameraTargetXForBlock(this.currentBlock);
    this.cameraCurrentX = this.cameraTargetX;
    this.updateCameraTransform();
  }

  activateAntigravity() {
    this.antigravityArmed = true;
    this.antigravityRun = true;
    this.ui.showPopup('Antigravity Santa!', null, true);
  }

  handleTitleTap() {
    if (this.state !== STATE.START) return;
    this.titleTapCount += 1;
    if (this.titleTapCount === 7) {
      this.activateAntigravity();
    }
  }

  tryTapMoon(clientX, clientY) {
    if (!this.snow.moonHitMesh || this.paused) return false;
    if (this.state === STATE.GATE || this.state === STATE.OPENING) return false;
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return false;
    this.ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.ndc, this.camera);
    const hits = this.raycaster.intersectObject(this.snow.moonHitMesh, false);
    if (hits.length === 0) return false;

    this.moonTapCount += 1;
    if (this.moonTapCount % 5 === 0) {
      this.snow.toggleMoonHat();
      this.snow.triggerSleighFlyby();
    }
    return true;
  }

  pauseGame() {
    if (this.paused || !GAMEPLAY_STATES.has(this.state)) return;
    this.paused = true;
    this.isHolding = false;
    this.activePointerId = null;
    this.spaceDown = false;
    this.audio.stopGrow();

    if (this.state === STATE.GROWING) {
      if (this.previewGroup) {
        this.previewGroup.visible = false;
      }
      if (this.activePole) {
        this.activePole.pivot.visible = false;
        this.activePole.inUse = false;
        this.activePole = null;
      }
      this.poleLength = 0;
      this.poleBend = 0;
      this.state = STATE.IDLE;
      this.player.reset(this.currentBlock.rightEdge - SANTA_EDGE_OFFSET);
    this.player.setLookBack(0);
    }

    this.audio.setPaused(true);
    this.ui.showPause();
  }

  resumeGame() {
    if (!this.paused) return;
    this.paused = false;
    this.ui.hidePause();
    this.audio.setPaused(false);
  }

  exitToMenu() {
    this.paused = false;
    this.isHolding = false;
    this.activePointerId = null;
    this.spaceDown = false;
    this.pendingOpeningLaughDelay = 0;
    this.pendingStepLaughDelay = 0;
    this.pendingNewBestLaugh = false;
    this.audio.stopAllEffects();
    this.audio.setMusicLowered(false);
    this.audio.setPaused(false);
    this.ui.hidePause();
    this.ui.playSnowWipe(this.reducedMotion);

    this.antigravityArmed = false;
    this.antigravityRun = false;
    this.score = 0;
    this.combo = 0;
    this.perfectLandings = 0;
    this.maxCombo = 0;
    this.titleTapCount = 0;
    this.menuTyped = '';
    this.resetWorld();
    this.state = STATE.START;
    this.ui.showStart(this.bestScore, this.difficultyKey, this.isDaily);
  }

  startGame() {
    this.paused = false;
    this.ui.hidePause();
    this.pendingOpeningLaughDelay = 0;
    this.pendingStepLaughDelay = 0;
    this.pendingNewBestLaugh = false;
    this.audio.stopAllEffects();
    this.audio.setMusicLowered(false);
    this.audio.setPaused(false);
    this.audio.unlock();
    this.ui.playSnowWipe(this.reducedMotion);
    const cfg = this.getDifficultyConfig();
    this.lives = cfg.lives;
    this.bestBeforeRun = this.bestScore;
    this.brokenBestThisRun = false;
    this.perfectLandings = 0;
    this.maxCombo = 0;
    this.landingsThisRun = 0;
    this.jumpWasCloseCall = false;
    this.hasFirstJump = false;
    this.gingerTriggered = false;
    this.state = STATE.IDLE;
    this.ui.showPlaying(
      this.score,
      this.bestScore,
      this.lives,
      cfg.lives,
      cfg.label,
      this.isDaily
    );
    if (this.difficultyKey === 'impossible' && this.snowKing) {
      const startKingBlock = this.blocks.getBlockBySeqIndex(-2);
      this.snowKing.startForChase(startKingBlock, this.impossibleMinInterval);
      this.ui.updateKingDistance(2, 0, true);
    } else {
      this.ui.updateKingDistance(2, 0, false);
    }
  }

  restartGame() {
    this.paused = false;
    this.ui.hidePause();
    this.pendingOpeningLaughDelay = 0;
    this.pendingStepLaughDelay = 0;
    this.pendingNewBestLaugh = false;
    this.audio.stopAllEffects();
    this.audio.setMusicLowered(false);
    this.audio.setPaused(false);
    this.audio.unlock();
    this.ui.playSnowWipe(this.reducedMotion);

    this.antigravityArmed = false;
    this.antigravityRun = false;
    this.score = 0;
    this.combo = 0;
    this.perfectLandings = 0;
    this.maxCombo = 0;
    this.bestBeforeRun = this.bestScore;
    this.brokenBestThisRun = false;
    this.isHolding = false;
    this.activePointerId = null;
    this.resetWorld();
    const cfg = this.getDifficultyConfig();
    this.state = STATE.IDLE;
    this.ui.showPlaying(
      this.score,
      this.bestScore,
      this.lives,
      cfg.lives,
      cfg.label,
      this.isDaily
    );
    if (this.difficultyKey === 'impossible' && this.snowKing) {
      const startKingBlock = this.blocks.getBlockBySeqIndex(-2);
      this.snowKing.startForChase(startKingBlock, this.impossibleMinInterval);
      this.ui.updateKingDistance(2, 0, true);
    } else {
      this.ui.updateKingDistance(2, 0, false);
    }
  }

  beginHold() {
    if (this.paused || this.state !== STATE.IDLE || this.isHolding) return;
    this.audio.unlock();

    this.isHolding = true;
    this.state = STATE.GROWING;
    this.poleLength = 0.08;
    this.poleBend = 0;
    this.growDir = 1;
    this.poleBaseX = this.currentBlock.rightEdge;
    this.acquirePole(this.isPinePole ? 'pine' : 'candy', this.poleBaseX);
    if (this.getDifficultyConfig().previewDot) {
      this.previewGroup.position.x = this.poleBaseX + this.poleLength;
      this.previewGroup.visible = true;
    }
    this.audio.startGrow();
  }

  releaseHold() {
    if (this.state !== STATE.GROWING || !this.isHolding) return;
    this.isHolding = false;
    if (this.previewGroup) {
      this.previewGroup.visible = false;
    }
    this.audio.stopGrow();
    this.audio.playRelease();

    this.poleLength = Math.max(MIN_POLE_LENGTH, this.poleLength);
    if (this.activePole) {
      this.setPoleVisualLength(this.activePole, this.poleLength, this.poleBend);
    }

    if (this.difficultyKey === 'impossible' && this.snowKing && this.snowKing.active) {
      const roofsBehind = this.currentRoofIndex - this.snowKing.roofIndex;
      this.jumpWasCloseCall = this.hasFirstJump && roofsBehind === 1;
    } else {
      this.jumpWasCloseCall = false;
    }

    this.santaStartX = this.player.x;
    this.landingX = this.poleBaseX + this.poleLength;
    this.vaultElapsed = 0;
    this.vaultDuration = clamp(0.38 + Math.sqrt(this.poleLength) * 0.075, 0.4, 0.62);
    this.state = STATE.VAULTING;
  }

  bindInputs() {
    const dom = this.renderer.domElement;

    const handleGesture = (e) => {
      if (e.type !== 'keydown' && e.pointerType === 'mouse' && e.button !== 0) return;
      if (e.target && (e.target.closest?.('#mute-btn') || e.target.closest?.('#volume-bar'))) {
        return;
      }
      if (this.state === STATE.GATE) {
        this.beginExperience();
        return;
      }
      this.audio.unlock();
    };

    window.addEventListener('pointerdown', handleGesture, { capture: true });
    window.addEventListener('click', handleGesture, { capture: true });

    dom.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (this.paused) return;
      if (this.state === STATE.OPENING) {
        this.finishOpening();
        return;
      }
      if (this.tryTapMoon(e.clientX, e.clientY)) {
        return;
      }
      if (this.activePointerId !== null) return;
      if (this.state !== STATE.IDLE) return;
      this.activePointerId = e.pointerId;
      this.beginHold();
    });

    window.addEventListener('pointerup', (e) => {
      if (e.pointerId !== this.activePointerId) return;
      this.activePointerId = null;
      this.releaseHold();
    });

    window.addEventListener('pointercancel', (e) => {
      if (e.pointerId !== this.activePointerId) return;
      this.activePointerId = null;
      this.releaseHold();
    });

    window.addEventListener('keydown', (e) => {
      const isPureModifier = ['Shift', 'Control', 'Alt', 'Meta', 'Tab'].includes(e.key);
      const onMuteControl = Boolean(
        e.target && (e.target.closest?.('#mute-btn') || e.target.closest?.('#volume-bar'))
      );
      if (e.target && e.target.id === 'volume-slider') {
        if (e.code === 'Space') {
          e.preventDefault();
          e.target.blur();
        } else {
          return;
        }
      }
      if (this.state === STATE.GATE && !e.repeat && !isPureModifier && !onMuteControl) {
        if (e.code === 'Space' || e.code === 'Enter') {
          e.preventDefault();
        }
        this.beginExperience();
        return;
      }
      if (!e.repeat && !isPureModifier && !onMuteControl) {
        this.audio.unlock();
      }

      if (e.code === 'Escape') {
        if (this.paused) {
          e.preventDefault();
          this.resumeGame();
          return;
        }
        if (GAMEPLAY_STATES.has(this.state)) {
          e.preventDefault();
          this.pauseGame();
          return;
        }
      }

      if (!e.repeat && this.state !== STATE.GATE) {
        const expected = KONAMI_SEQUENCE[this.konamiIndex];
        const keyMatch =
          e.code === expected ||
          (expected === 'KeyB' && e.key?.toLowerCase() === 'b') ||
          (expected === 'KeyA' && e.key?.toLowerCase() === 'a');
        if (keyMatch) {
          this.konamiIndex += 1;
          if (this.konamiIndex >= KONAMI_SEQUENCE.length) {
            this.konamiIndex = 0;
            this.unlockKonami();
          }
        } else {
          this.konamiIndex = e.code === KONAMI_SEQUENCE[0] ? 1 : 0;
        }
      }

      if (!e.repeat && this.state === STATE.START && e.key && e.key.length === 1) {
        const ch = e.key.toLowerCase();
        if (ch >= 'a' && ch <= 'z') {
          this.menuTyped = (this.menuTyped + ch).slice(-5);
          if (this.menuTyped === 'santa') {
            this.menuTyped = '';
            this.activateAntigravity();
          }
        }
      }

      if (this.paused) return;
      if (e.code !== 'Space' && e.code !== 'Enter') return;
      if (
        e.code === 'Enter' &&
        this.state !== STATE.GATE &&
        this.state !== STATE.START &&
        this.state !== STATE.GAME_OVER &&
        this.state !== STATE.OPENING
      ) {
        return;
      }
      e.preventDefault();
      if (e.repeat) return;
      if (e.code === 'Space') {
        if (this.spaceDown) return;
        this.spaceDown = true;
      }

      if (this.state === STATE.GATE) {
        this.beginExperience();
      } else if (this.state === STATE.OPENING) {
        this.finishOpening();
      } else if (this.state === STATE.START) {
        this.startGame();
      } else if (this.state === STATE.GAME_OVER) {
        if (this.ui.isGameOverAnimating()) {
          this.ui.skipGameOverAnimation(false);
        } else if (this.elapsedTime - this.gameOverAt > GAMEOVER_RESTART_DELAY) {
          this.restartGame();
        }
      } else if (this.state === STATE.IDLE && e.code === 'Space') {
        this.beginHold();
      }
    });

    window.addEventListener('keyup', (e) => {
      if (e.code !== 'Space') return;
      e.preventDefault();
      this.spaceDown = false;
      this.releaseHold();
    });

    window.addEventListener('blur', () => {
      this.spaceDown = false;
      this.activePointerId = null;
      this.releaseHold();
      this.audio.stopGrow();
    });
  }

  projectWorldToScreen(worldX, worldY) {
    this._projVec.set(worldX, worldY, 0).project(this.camera);
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    return {
      x: clamp((this._projVec.x * 0.5 + 0.5) * w, 78, w - 78),
      y: clamp((-this._projVec.y * 0.5 + 0.5) * h, 84, h - 84),
    };
  }

  finishVault() {
    const result = evaluateLanding(this.landingX, this.nextBlock);
    if (result.outcome === 'landed') {
      const prevTier = this.tier;
      const isFirstJumpLanding = !this.hasFirstJump;

      if (isFirstJumpLanding) {
        this.hasFirstJump = true;
        this.ui.hideHoldHint();
      }

      if (result.perfect) {
        this.combo += 1;
        this.perfectLandings += 1;
        if (this.combo > this.maxCombo) {
          this.maxCombo = this.combo;
        }
      } else {
        this.combo = 0;
      }
      const cfg = this.getDifficultyConfig();
      const mult = cfg.multiplier;
      const closeCallBonus = this.difficultyKey === 'impossible' && this.jumpWasCloseCall ? 3 : 0;
      this.jumpWasCloseCall = false;
      const gained = ((result.perfect ? 2 * this.combo : 1) + closeCallBonus) * mult;
      this.score += gained;
      this.currentRoofIndex += 1;
      this.landingsThisRun += 1;

      if (!this.antigravityRun && this.score > this.bestScore) {
        this.bestScore = this.score;
      }

      this.ui.updateScore(this.score, this.bestScore, this.combo);

      const clampedX = clamp(
        this.landingX,
        this.nextBlock.leftEdge + 0.12,
        this.nextBlock.rightEdge - 0.12
      );

      if (result.perfect) {
        const label = this.combo > 1 ? `Perfect! x${this.combo}` : 'Perfect!';
        this.ui.showPopup(label, this.projectWorldToScreen(clampedX, 2.0), false);
      }
      if (closeCallBonus > 0) {
        const yPopup = result.perfect ? 2.85 : 2.0;
        this.ui.showPopup('Close call!', this.projectWorldToScreen(clampedX, yPopup), false);
      }

      if (!this.gingerTriggered && this.score >= 25) {
        this.gingerTriggered = true;
        this.snow.triggerGingerbreadRun();
      }

      const nextTier = Math.floor(this.score / 10);
      const isMilestone = nextTier > prevTier;
      if (isMilestone) {
        this.tier = nextTier;
        this.isPinePole = this.tier % 2 === 1;
        this.snow.setTier(this.tier);
        this.blocks.setLandscape(this.tier % 4);
        const names = ['Snowy village', 'Pine forest', 'Frozen lake', 'North Pole workshop'];
        this.ui.showPopup(names[this.tier % 4], null, true);
      }

      this.player.x = clampedX;
      this.player.walkPhase = 0;
      this.player.spawnLandPuff(clampedX, result.perfect, 0);
      this.audio.playLand(result.perfect, this.combo, isMilestone);

      const thirdPerfect = result.perfect && this.combo > 0 && this.combo % 3 === 0;
      if (!this.antigravityRun && !this.brokenBestThisRun && this.score > this.bestBeforeRun) {
        this.brokenBestThisRun = true;
      }
      if (thirdPerfect) {
        this.pendingStepLaughDelay = 0.14;
      }

      if (this.difficultyKey === 'impossible') {
        this.enemies.clearBlockEnemy(this.currentBlock);
        this.snowKing.setLandingsCount(this.landingsThisRun);
        if (result.perfect) {
          this.snowKing.stun(2.0);
        }
      }

      this.blocks.freezeBlock(this.nextBlock);
      if (this.activePole) {
        this.startPoleFade(this.activePole);
        this.activePole = null;
      }
      this.currentBlock = this.nextBlock;
      this.lookahead.shift();
      this.cameraTargetX = this.getCameraTargetXForBlock(this.currentBlock);
      const safeCamX = Math.min(this.cameraCurrentX, this.cameraTargetX);
      const tailBlock = this.lookahead[this.lookahead.length - 1] || this.currentBlock;
      const minKeepSeq =
        this.difficultyKey === 'impossible' && this.snowKing && this.snowKing.active
          ? this.snowKing.roofIndex - 1
          : null;
      const spawnedBlock = this.blocks.spawnNextBlock(
        tailBlock,
        safeCamX,
        this.difficultyKey,
        this.runRng,
        minKeepSeq
      );
      this.enemies.maybeSpawnForBlock(
        spawnedBlock,
        spawnedBlock.seqIndex,
        this.score,
        this.difficultyKey,
        this.runRng,
        cfg.growSpeed
      );
      this.lookahead.push(spawnedBlock);
      this.nextBlock = this.lookahead[0];
      this.walkTargetX = this.currentBlock.rightEdge - SANTA_EDGE_OFFSET;
      this.state = STATE.WALKING;
    } else {
      this.fallOutcome = result.outcome;
      this.lives = Math.max(0, this.lives - 1);
      this.ui.updateLives(this.lives, this.getDifficultyConfig().lives);
      this.player.x = this.landingX;
      this.beginFalling(result.outcome, 1.0);
    }
  }

  beginFalling(outcome = 'hit', shakeScale = 1.0) {
    this.fallOutcome = outcome;
    this.isHolding = false;
    this.pendingStepLaughDelay = 0;
    if (this.previewGroup) {
      this.previewGroup.visible = false;
    }
    this.audio.stopGrow();
    this.audio.stopSteps();
    this.player.startFall();
    this.audio.playFall();
    if (!this.reducedMotion) {
      this.shakeTime = this.shakeDuration * shakeScale;
    }
    this.state = STATE.FALLING;
  }

  updateCameraTransform() {
    const { dist, aspect } = this.getCameraFraming();
    const lookY = aspect < 1 ? 3.2 : 3.9;
    const camY = aspect < 1 ? 4.8 : 5.2;

    if (this.scene.fog) {
      this.scene.fog.near = dist + 14;
      this.scene.fog.far = dist + 44;
    }

    let shakeX = 0;
    let shakeY = 0;
    if (this.shakeTime > 0 && !this.reducedMotion) {
      const progress = this.shakeTime / this.shakeDuration;
      const amp = this.shakeIntensity * progress * progress;
      shakeX = Math.sin(this.elapsedTime * 58) * amp;
      shakeY = Math.cos(this.elapsedTime * 71) * amp * 0.8;
    }

    this.camera.position.set(this.cameraCurrentX + shakeX, camY + shakeY, dist);
    this.camera.lookAt(this.cameraCurrentX + shakeX * 0.4, lookY + shakeY * 0.4, 0);
  }

  resize() {
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = width / Math.max(1, height);
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(width, height);
    if (this.currentBlock) {
      this.cameraTargetX = this.getCameraTargetXForBlock(this.currentBlock);
      if (this.state === STATE.START || this.state === STATE.IDLE) {
        this.cameraCurrentX = this.cameraTargetX;
      }
    }
    this.updateCameraTransform();
  }

  enterCaughtState() {
    if (this.state === STATE.CAUGHT || this.state === STATE.GAME_OVER) return;
    this.isHolding = false;
    this.activePointerId = null;
    this.pendingStepLaughDelay = 0;
    if (this.previewGroup) {
      this.previewGroup.visible = false;
    }
    this.audio.stopGrow();
    this.audio.stopSteps();
    this.audio.playKingRoar();
    this.audio.playHit();
    this.lives = 0;
    this.ui.updateLives(0, this.getDifficultyConfig().lives);
    if (!this.reducedMotion) {
      this.shakeTime = this.shakeDuration * 0.65;
    }
    this.caughtElapsed = 0;
    this.state = STATE.CAUGHT;
  }

  triggerGameOver() {
    this.state = STATE.GAME_OVER;
    this.gameOverAt = this.elapsedTime;
    this.pendingStepLaughDelay = 0;
    this.audio.setMusicLowered(true);
    const isAntigravity = this.antigravityRun;
    this.antigravityArmed = false;

    if (isAntigravity) {
      this.pendingNewBestLaugh = false;
      this.ui.showGameOver({
        score: this.score,
        bestScore: this.bestScore,
        isNewBest: false,
        diffLabel: this.getDifficultyConfig().label,
        difficultyKey: this.difficultyKey,
        isDaily: this.isDaily,
        top5: getTop5(this.difficultyKey),
        currentIndex: -1,
        perfectLandings: this.perfectLandings,
        maxCombo: this.maxCombo,
        bestEscape: this.difficultyKey === 'impossible' ? this.bestEscape : 0,
        isAntigravity: true,
        reducedMotion: this.reducedMotion,
      });
      return;
    }

    const result = recordRunScore({
      difficultyKey: this.difficultyKey,
      score: this.score,
      roofIndex: this.currentRoofIndex,
      isDaily: this.isDaily,
      escapeRoofs: this.difficultyKey === 'impossible' ? this.currentRoofIndex : 0,
    });
    this.bestScore = result.bestScore;
    if (this.difficultyKey === 'impossible') {
      this.bestEscape = result.bestEscape;
    }
    this.pendingNewBestLaugh = Boolean(result.isNewBest);
    this.ui.showGameOver({
      score: this.score,
      bestScore: result.bestScore,
      isNewBest: result.isNewBest,
      diffLabel: this.getDifficultyConfig().label,
      difficultyKey: this.difficultyKey,
      isDaily: this.isDaily,
      top5: result.top5,
      currentIndex: result.currentIndex,
      perfectLandings: this.perfectLandings,
      maxCombo: this.maxCombo,
      bestEscape: this.difficultyKey === 'impossible' ? result.bestEscape : 0,
      isAntigravity: false,
      reducedMotion: this.reducedMotion,
    });
  }

  handleEnemyHit(hitInfo) {
    if (this.player.invulnTime > 0 || this.state === STATE.FALLING || this.state === STATE.GAME_OVER) {
      return;
    }
    this.lives = Math.max(0, this.lives - 1);
    this.ui.updateLives(this.lives, this.getDifficultyConfig().lives);
    this.player.spawnLandPuff(hitInfo.x, false);

    if (this.lives <= 0) {
      this.beginFalling('hit', 0.7);
    } else {
      if (!this.reducedMotion) {
        this.shakeTime = this.shakeDuration * 0.7;
      }
      this.audio.playHit();
      this.player.invulnTime = 1.4;
      this.ui.showPopup('1 life left!', this.projectWorldToScreen(this.player.x, 2.0), false);
    }
  }

  setTabHidden(hidden) {
    if (hidden) {
      this.spaceDown = false;
      this.activePointerId = null;
      if (GAMEPLAY_STATES.has(this.state)) {
        this.pauseGame();
      } else {
        this.audio.stopGrow();
      }
    }
    this.audio.setTabHidden(hidden);
  }

  update(dt) {
    if (this.paused) {
      this.renderer.render(this.scene, this.camera);
      return;
    }

    this.elapsedTime += dt;
    this.audio.update(dt);

    if (this.pendingStepLaughDelay > 0) {
      this.pendingStepLaughDelay -= dt;
      if (this.pendingStepLaughDelay <= 0) {
        this.pendingStepLaughDelay = 0;
        if (this.state === STATE.WALKING || this.state === STATE.IDLE || this.state === STATE.GROWING) {
          this.audio.playLaugh();
        }
      }
    }

    if (this.state === STATE.GAME_OVER && this.pendingNewBestLaugh && !this.audio.isFallingPlaying()) {
      this.pendingNewBestLaugh = false;
      this.audio.playLaugh();
    }

    if (this.state === STATE.OPENING) {
      this.updateOpening(dt);
    } else if (this.state === STATE.GATE || this.state === STATE.START || this.state === STATE.IDLE) {
      this.player.updateIdle(dt, this.antigravityRun, this.reducedMotion);
    } else if (this.state === STATE.GROWING) {
      const cfg = this.getDifficultyConfig();
      this.poleLength += this.growDir * cfg.growSpeed * dt;
      if (cfg.caneOscillate) {
        if (this.poleLength >= MAX_POLE_LENGTH) {
          this.poleLength = MAX_POLE_LENGTH;
          this.growDir = -1;
        } else if (this.poleLength <= MIN_POLE_LENGTH) {
          this.poleLength = MIN_POLE_LENGTH;
          this.growDir = 1;
        }
      } else {
        this.poleLength = Math.min(MAX_POLE_LENGTH, this.poleLength);
      }

      const arch = 0.022 * clamp(this.poleLength / 5, 0, 1);
      const wobble = this.reducedMotion
        ? 0
        : Math.sin(this.elapsedTime * 11) * 0.02 + Math.sin(this.elapsedTime * 17) * 0.01;
      this.poleBend = arch + wobble;

      if (this.activePole) {
        this.setPoleVisualLength(this.activePole, this.poleLength, this.poleBend);
      }
      if (cfg.previewDot && this.previewGroup) {
        this.previewGroup.position.x = this.poleBaseX + this.poleLength;
        this.previewGroup.rotation.y += dt * 2.4;
      }
      this.audio.updateGrow(this.poleLength / MAX_POLE_LENGTH);
      this.player.updateGrowing(dt, this.poleLength, MAX_POLE_LENGTH, this.antigravityRun);
    } else if (this.state === STATE.VAULTING) {
      this.vaultElapsed += dt;
      const u = clamp(this.vaultElapsed / this.vaultDuration, 0, 1);
      const alpha = Math.PI * 0.5 * Math.pow(u, 1.8);
      if (this.activePole) {
        this.setPoleVisualLength(this.activePole, this.poleLength, this.poleBend * (1 - u));
        this.activePole.pivot.rotation.z = -alpha;
      }
      this.player.updateVaulting(
        u,
        this.santaStartX,
        this.poleBaseX,
        this.poleLength,
        alpha,
        this.antigravityRun,
        dt
      );

      if (u >= 1) {
        this.finishVault();
      }
    } else if (this.state === STATE.WALKING) {
      const walkRes = this.player.updateWalking(dt, this.walkTargetX, 4.0, this.antigravityRun);
      if (walkRes.stepped) {
        this.audio.playSnowStep();
      }
      if (walkRes.arrived) {
        this.state = STATE.IDLE;
      }
    } else if (this.state === STATE.FALLING) {
      if (this.fallOutcome === 'short' && this.activePole) {
        const extraRot = Math.min(
          Math.PI * 0.78,
          Math.abs(this.activePole.pivot.rotation.z) + 2.8 * dt
        );
        this.activePole.pivot.rotation.z = -extraRot;
      }
      const doneFalling = this.player.updateFalling(dt);
      if (doneFalling) {
        if (this.activePole) {
          this.startPoleFade(this.activePole);
          this.activePole = null;
        }
        if (this.lives > 0) {
          this.audio.stopFalling();
          // Easy mode 2nd life respawn back on current roof
          const respawnX = this.currentBlock.rightEdge - SANTA_EDGE_OFFSET;
          this.player.reset(respawnX);
          this.player.spawnLandPuff(respawnX, false);
          this.ui.showPopup('1 life left!', this.projectWorldToScreen(respawnX, 2.0), false);
          this.state = STATE.IDLE;
        } else {
          this.triggerGameOver();
        }
      }
    } else if (this.state === STATE.CAUGHT) {
      this.caughtElapsed += dt;
      const u = clamp(this.caughtElapsed / this.caughtDuration, 0, 1);
      const scoop = this.snowKing.updateScooping(dt, u, this.player.x, this.reducedMotion);
      this.player.updateScooped(dt, scoop.grabX, scoop.grabY);
      if (u >= 1) {
        this.triggerGameOver();
      }
    }

    if (
      this.snowKing &&
      this.snowKing.active &&
      this.state !== STATE.CAUGHT &&
      this.state !== STATE.FALLING &&
      this.state !== STATE.GAME_OVER
    ) {
      const events = this.snowKing.update(dt, {
        hasFirstJump: this.hasFirstJump,
        santaRoofIndex: this.currentRoofIndex,
        getRoofBlock: (seq) => this.blocks.getBlockBySeqIndex(seq),
        reducedMotion: this.reducedMotion,
      });

      if (events.roared) {
        this.audio.playKingRoar();
      }
      if (events.leftRoof !== null) {
        const leftBlk = this.blocks.getBlockBySeqIndex(events.leftRoof);
        if (leftBlk) {
          this.blocks.startCrumble(leftBlk);
        }
      }
      if (events.landedRoof !== null) {
        const landedBlk = this.blocks.getBlockBySeqIndex(events.landedRoof);
        if (landedBlk) {
          this.blocks.crackRoof(landedBlk, true);
          this.enemies.clearBlockEnemy(landedBlk);
        }
        this.audio.playRoofCrack();
        if (!this.reducedMotion) {
          this.shakeTime = Math.max(this.shakeTime, this.shakeDuration * 0.42);
        }
      }

      const roofsBehind = Math.max(0, this.currentRoofIndex - this.snowKing.roofIndex);
      this.ui.updateKingDistance(roofsBehind, this.snowKing.stunTimer, true);

      const isClose = this.hasFirstJump && roofsBehind <= 1 && this.snowKing.stunTimer <= 0;
      this.player.setLookBack(isClose ? 1 : 0);

      const frost = !this.hasFirstJump
        ? 0
        : roofsBehind <= 0
          ? 0.88
          : roofsBehind === 1
            ? 0.62
            : 0.18;
      this.ui.setFrost(frost);

      if (isClose && !this.snowKing.leaping && !this.snowKing.entering) {
        this.heartbeatTimer -= dt;
        if (this.heartbeatTimer <= 0) {
          this.audio.playHeartbeat(roofsBehind === 0 ? 0.95 : 0.72);
          this.heartbeatTimer = 0.56;
        }
      }

      const canCatchState =
        this.state === STATE.IDLE || this.state === STATE.GROWING || this.state === STATE.WALKING;
      if (
        canCatchState &&
        this.hasFirstJump &&
        (events.caught || (!this.snowKing.leaping && this.snowKing.roofIndex >= this.currentRoofIndex))
      ) {
        this.enterCaughtState();
      }
    }

    if (this.shakeTime > 0) {
      this.shakeTime = Math.max(0, this.shakeTime - dt);
    }

    const canThrow =
      this.state === STATE.IDLE || this.state === STATE.GROWING || this.state === STATE.VAULTING;
    this.enemies.update(
      dt,
      this.elapsedTime,
      this.nextBlock,
      this.player.x,
      canThrow,
      this.reducedMotion
    );

    if (
      this.state === STATE.IDLE ||
      this.state === STATE.GROWING ||
      this.state === STATE.VAULTING ||
      this.state === STATE.WALKING
    ) {
      const checkBlock = this.state === STATE.WALKING ? this.currentBlock : this.nextBlock;
      const hit = this.enemies.checkCollision(this.player.x, this.player.y, checkBlock);
      if (hit) {
        this.handleEnemyHit(hit);
      }
    }

    this.updatePoleFades(dt);
    this.player.updateParticles(dt);
    this.blocks.update(dt, this.elapsedTime, this.reducedMotion, this.antigravityRun);
    this.cameraCurrentX += (this.cameraTargetX - this.cameraCurrentX) * (1 - Math.exp(-6.5 * dt));
    this.snow.update(
      dt,
      this.cameraCurrentX,
      this.camera.aspect || 1,
      this.reducedMotion,
      this.state === STATE.OPENING,
      this.isChristmasDay
    );
    this.updateCameraTransform();
    this.renderer.render(this.scene, this.camera);
  }
}
