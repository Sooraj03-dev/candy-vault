import * as THREE from 'three';

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

const GRAVITY = 12.0;
export const SNOWMAN_HITBOX_HALF = 0.19;
export const SNOWBALL_HITBOX_RADIUS = 0.24;

/**
 * Pooled snowman enemies (Guard, Walker, Thrower) and thrown snowballs.
 */
export class EnemyManager {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.scene.add(this.group);

    this.initSharedAssets();
    this.initPools();
  }

  initSharedAssets() {
    this.snowMat = new THREE.MeshStandardMaterial({
      color: 0xf3f7ff,
      emissive: 0xd0e0ff,
      emissiveIntensity: 0.22,
      roughness: 0.8,
    });
    this.coalMat = new THREE.MeshStandardMaterial({ color: 0x101c3f, roughness: 0.6 });
    this.carrotMat = new THREE.MeshStandardMaterial({ color: 0xff8c2b, roughness: 0.5 });
    this.twigMat = new THREE.MeshStandardMaterial({ color: 0x8a4b2a, roughness: 0.9 });

    this.guardAccentMat = new THREE.MeshStandardMaterial({ color: 0xc62336, roughness: 0.55 });
    this.walkerAccentMat = new THREE.MeshStandardMaterial({ color: 0x1e5b43, roughness: 0.55 });
    this.throwerAccentMat = new THREE.MeshStandardMaterial({ color: 0xffc857, roughness: 0.45 });

    this.ballMat = new THREE.MeshStandardMaterial({
      color: 0xf3f7ff,
      emissive: 0x99d6ff,
      emissiveIntensity: 0.5,
      roughness: 0.5,
    });

    this.baseGeo = new THREE.SphereGeometry(0.24, 12, 10);
    this.midGeo = new THREE.SphereGeometry(0.18, 12, 10);
    this.headGeo = new THREE.SphereGeometry(0.14, 12, 10);
    this.eyeGeo = new THREE.SphereGeometry(0.022, 6, 6);
    this.noseGeo = new THREE.ConeGeometry(0.028, 0.12, 8);
    this.noseGeo.rotateZ(-Math.PI * 0.5);
    this.scarfGeo = new THREE.TorusGeometry(0.145, 0.036, 8, 14);
    this.scarfGeo.rotateX(Math.PI * 0.5);
    this.hatBrimGeo = new THREE.CylinderGeometry(0.18, 0.18, 0.035, 12);
    this.hatTopGeo = new THREE.CylinderGeometry(0.11, 0.12, 0.2, 12);
    this.beanieGeo = new THREE.ConeGeometry(0.14, 0.24, 10);
    this.armGeo = new THREE.CylinderGeometry(0.02, 0.022, 0.26, 6);
    this.ballGeo = new THREE.SphereGeometry(0.15, 10, 8);
  }

  createPooledSnowman() {
    const root = new THREE.Group();
    const bodyGroup = new THREE.Group();
    root.add(bodyGroup);

    const base = new THREE.Mesh(this.baseGeo, this.snowMat);
    base.position.y = 0.21;
    const mid = new THREE.Mesh(this.midGeo, this.snowMat);
    mid.position.y = 0.51;
    const head = new THREE.Mesh(this.headGeo, this.snowMat);
    head.position.y = 0.77;

    // Facing left (-X) toward Santa
    const eyeL = new THREE.Mesh(this.eyeGeo, this.coalMat);
    eyeL.position.set(-0.12, 0.8, 0.05);
    const eyeR = new THREE.Mesh(this.eyeGeo, this.coalMat);
    eyeR.position.set(-0.12, 0.8, -0.05);
    const nose = new THREE.Mesh(this.noseGeo, this.carrotMat);
    nose.position.set(-0.18, 0.76, 0);
    nose.rotation.y = Math.PI;

    const scarf = new THREE.Mesh(this.scarfGeo, this.guardAccentMat);
    scarf.position.y = 0.64;

    const hatGroup = new THREE.Group();
    hatGroup.position.y = 0.89;
    const brim = new THREE.Mesh(this.hatBrimGeo, this.coalMat);
    const topHat = new THREE.Mesh(this.hatTopGeo, this.coalMat);
    topHat.position.y = 0.1;
    const beanie = new THREE.Mesh(this.beanieGeo, this.walkerAccentMat);
    beanie.position.y = 0.11;
    hatGroup.add(brim, topHat, beanie);

    const armPivot = new THREE.Group();
    armPivot.position.set(0, 0.54, 0.18);
    const arm = new THREE.Mesh(this.armGeo, this.twigMat);
    arm.position.y = 0.11;
    const heldBall = new THREE.Mesh(this.ballGeo, this.ballMat);
    heldBall.position.y = 0.27;
    heldBall.scale.setScalar(0.01);
    armPivot.add(arm, heldBall);

    const otherArm = new THREE.Mesh(this.armGeo, this.twigMat);
    otherArm.position.set(0, 0.54, -0.18);
    otherArm.rotation.x = 0.45;

    bodyGroup.add(base, mid, head, eyeL, eyeR, nose, scarf, hatGroup, armPivot, otherArm);
    root.visible = false;
    this.group.add(root);

    return {
      root,
      bodyGroup,
      scarf,
      brim,
      topHat,
      beanie,
      armPivot,
      heldBall,
      active: false,
      hitCooldown: false,
      kind: 'guard',
      block: null,
      localOffsetX: 0,
      x: 0,
      y: 0,
      walkDir: 1,
      walkSpeed: 1.15,
      walkBoundHalf: 0.3,
      throwPhase: 0,
    };
  }

  initPools() {
    this.enemies = [];
    for (let i = 0; i < 10; i++) {
      this.enemies.push(this.createPooledSnowman());
    }

    this.snowballs = [];
    for (let i = 0; i < 10; i++) {
      const mesh = new THREE.Mesh(this.ballGeo, this.ballMat);
      mesh.visible = false;
      this.group.add(mesh);
      this.snowballs.push({
        mesh,
        active: false,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
      });
    }
  }

  resetAll() {
    for (const e of this.enemies) {
      e.active = false;
      e.block = null;
      e.root.visible = false;
    }
    for (const b of this.snowballs) {
      b.active = false;
      b.mesh.visible = false;
    }
  }

  maybeSpawnForBlock(block, seqIndex, score, difficultyKey, rng = Math.random, growSpeed = 4.9) {
    // No snowmen on the starting roof or the first two target roofs
    if (!block || seqIndex < 3) return null;

    let kind = null;
    const roll = rng();

    if (difficultyKey === 'easy') {
      if (score >= 10 && block.width >= 1.55 && roll < 0.55) {
        kind = 'guard';
      }
    } else if (difficultyKey === 'hard') {
      if (seqIndex >= 4 && block.width >= 1.38 && roll < 0.36) {
        kind = 'walker';
      } else if (block.width >= 1.44 && roll < 0.65) {
        kind = 'guard';
      }
    } else if (difficultyKey === 'impossible') {
      if (roll < 0.75) {
        if (roll < 0.28 && block.width >= 1.36) {
          kind = 'thrower';
        } else if (roll < 0.54 && block.width >= 1.36) {
          kind = 'walker';
        } else if (block.width >= 1.38) {
          kind = 'guard';
        }
      }
    }

    if (!kind) return null;

    // Verify spawning this snowman still leaves at least a 0.2s release window
    const moveEffective = block.isMoving ? block.moveAmp * block.moveSpeed * 0.5 : 0;
    const minWindowWidth = (growSpeed + moveEffective) * 0.2;
    const standingOffset = -block.width * 0.5 + 0.2; // near left end, never in the center
    const blockedSpan =
      kind === 'walker'
        ? SNOWMAN_HITBOX_HALF * 2
        : standingOffset + block.width * 0.5 + SNOWMAN_HITBOX_HALF + 0.04;
    if (block.width + 0.08 - blockedSpan < minWindowWidth) {
      return null;
    }

    const enemy = this.enemies.find((e) => !e.active);
    if (!enemy) return null;

    enemy.active = true;
    enemy.hitCooldown = false;
    enemy.kind = kind;
    enemy.block = block;
    enemy.throwPhase = rng() * 0.9;

    enemy.topHat.visible = kind === 'guard';
    enemy.brim.visible = kind === 'guard';
    enemy.beanie.visible = kind !== 'guard';
    enemy.heldBall.visible = kind === 'thrower';
    enemy.heldBall.scale.setScalar(0.01);
    enemy.armPivot.rotation.set(0, 0, 0);
    enemy.bodyGroup.rotation.set(0, 0, 0);
    enemy.bodyGroup.position.set(0, 0, 0);

    if (kind === 'guard') {
      enemy.scarf.material = this.guardAccentMat;
      // Place standing Guard near the left end of the roof, never in the center
      enemy.localOffsetX = standingOffset;
    } else if (kind === 'walker') {
      enemy.scarf.material = this.walkerAccentMat;
      enemy.beanie.material = this.walkerAccentMat;
      enemy.walkBoundHalf = Math.max(0.18, block.width * 0.5 - 0.22);
      enemy.localOffsetX = (rng() < 0.5 ? -1 : 1) * enemy.walkBoundHalf * 0.75;
      enemy.walkDir = enemy.localOffsetX > 0 ? -1 : 1;
      enemy.walkSpeed = difficultyKey === 'impossible' ? 1.15 : 1.05;
    } else {
      enemy.scarf.material = this.throwerAccentMat;
      enemy.beanie.material = this.throwerAccentMat;
      // Place Thrower near the left end of the roof, never in the center
      enemy.localOffsetX = standingOffset;
    }

    enemy.x = block.centerX + enemy.localOffsetX;
    enemy.y = block.currentY;
    enemy.root.position.set(enemy.x, enemy.y, 0);
    enemy.root.visible = true;
    block.enemy = enemy;
    return enemy;
  }

  spawnSnowball(startX, startY, targetX) {
    const ball = this.snowballs.find((b) => !b.active);
    if (!ball) return;

    const flightTime = 1.08;
    const targetY = 0.35;
    ball.active = true;
    ball.x = startX;
    ball.y = startY;
    ball.vx = (targetX - startX) / flightTime;
    ball.vy = (targetY - startY + 0.5 * GRAVITY * flightTime * flightTime) / flightTime;
    ball.mesh.position.set(ball.x, ball.y, 0);
    ball.mesh.visible = true;
  }

  clearBlockEnemy(block) {
    if (!block || !block.enemy) return;
    const e = block.enemy;
    e.active = false;
    e.block = null;
    e.root.visible = false;
    block.enemy = null;
  }

  update(dt, elapsedTime, activeTargetBlock, santaX, canThrow, reducedMotion = false) {
    // 1. Update enemies attached to active blocks
    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      if (!e.active) continue;

      const blk = e.block;
      if (!blk || !blk.inUse) {
        e.active = false;
        e.block = null;
        e.root.visible = false;
        continue;
      }

      if (e.kind === 'walker') {
        const speed = reducedMotion ? e.walkSpeed * 0.5 : e.walkSpeed;
        e.localOffsetX += e.walkDir * speed * dt;
        if (e.localOffsetX > e.walkBoundHalf) {
          e.localOffsetX = e.walkBoundHalf;
          e.walkDir = -1;
        } else if (e.localOffsetX < -e.walkBoundHalf) {
          e.localOffsetX = -e.walkBoundHalf;
          e.walkDir = 1;
        }
        e.bodyGroup.position.y = Math.abs(Math.sin(elapsedTime * 10 + i)) * 0.04;
      } else if (e.kind === 'thrower') {
        if (canThrow && blk === activeTargetBlock) {
          e.throwPhase += dt;
          const cycle = 3.5;
          const t = e.throwPhase % cycle;
          // 0..1.75s idle, 1.75..2.7s windup, 2.7s throw, 2.7..3.5s recover
          if (t >= 1.75 && t < 2.7) {
            const w = (t - 1.75) / 0.95;
            e.bodyGroup.rotation.z = -0.34 * w; // lean back right before throwing left
            e.armPivot.rotation.z = -2.4 * w;
            e.heldBall.scale.setScalar(clamp(w * 1.1, 0.05, 1.0));
          } else if (t >= 2.7 && e.throwPhase - dt < Math.floor(e.throwPhase / cycle) * cycle + 2.7) {
            // Release snowball across gap toward Santa
            e.bodyGroup.rotation.z = 0.25;
            e.armPivot.rotation.z = 0.9;
            e.heldBall.scale.setScalar(0.01);
            this.spawnSnowball(e.x - 0.16, e.y + 0.95, santaX);
          } else {
            e.bodyGroup.rotation.z = lerp(e.bodyGroup.rotation.z, 0, 1 - Math.exp(-10 * dt));
            e.armPivot.rotation.z = lerp(
              e.armPivot.rotation.z,
              reducedMotion ? 0.2 : 0.25 + Math.sin(elapsedTime * 3.5 + i) * 0.2,
              1 - Math.exp(-10 * dt)
            );
            e.heldBall.scale.setScalar(0.01);
          }
        } else {
          e.bodyGroup.rotation.z = reducedMotion ? 0 : Math.sin(elapsedTime * 2.4 + i) * 0.06;
          e.armPivot.rotation.z = reducedMotion ? 0.2 : 0.2 + Math.sin(elapsedTime * 3.2 + i) * 0.18;
          e.heldBall.scale.setScalar(0.01);
        }
      } else {
        // Guard idle sway and arm wave
        e.bodyGroup.scale.y = 1 + Math.sin(elapsedTime * 3.5 + i) * 0.03;
        e.bodyGroup.rotation.z = reducedMotion ? 0 : Math.sin(elapsedTime * 2.3 + i) * 0.055;
        e.armPivot.rotation.z = reducedMotion ? 0.15 : 0.2 + Math.sin(elapsedTime * 3.6 + i) * 0.22;
      }

      e.x = blk.centerX + e.localOffsetX;
      e.y = blk.currentY;
      e.root.position.set(e.x, e.y, 0);
    }

    // 2. Update flying snowballs
    for (let i = 0; i < this.snowballs.length; i++) {
      const b = this.snowballs[i];
      if (!b.active) continue;

      b.vy -= GRAVITY * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.mesh.position.set(b.x, b.y, 0);

      if (b.y <= 0.05 || b.y < -6) {
        b.active = false;
        b.mesh.visible = false;
      }
    }
  }

  /**
   * Checks collision against snowballs (anytime) or active block snowmen (near ground).
   * Returns { hit: true, type, x, y } or null.
   */
  checkCollision(santaX, santaY, targetBlock) {
    // Snowball hitbox is slightly smaller than visual model
    for (let i = 0; i < this.snowballs.length; i++) {
      const b = this.snowballs[i];
      if (!b.active) continue;
      const dx = santaX - b.x;
      const dy = santaY + 0.65 - b.y;
      if (dx * dx + dy * dy < SNOWBALL_HITBOX_RADIUS * SNOWBALL_HITBOX_RADIUS) {
        b.active = false;
        b.mesh.visible = false;
        return { hit: true, type: 'snowball', x: b.x, y: b.y };
      }
    }

    // Snowman hitbox is slightly smaller than visual model (radius ~0.24 -> hitbox 0.19)
    if (santaY < 0.78) {
      for (let i = 0; i < this.enemies.length; i++) {
        const e = this.enemies[i];
        if (!e.active || e.hitCooldown) continue;
        if (targetBlock && e.block !== targetBlock) continue;
        if (Math.abs(santaX - e.x) < SNOWMAN_HITBOX_HALF) {
          const hitX = e.x;
          const hitY = e.y + 0.5;
          e.active = false;
          if (e.block) e.block.enemy = null;
          e.block = null;
          e.root.visible = false;
          return { hit: true, type: e.kind, x: hitX, y: hitY };
        }
      }
    }

    return null;
  }
}

/**
 * Giant Snow King boss for Impossible mode:
 * chases Santa from roof to roof starting 2 roofs behind after the first jump,
 * crouches and roars before leaping, cracks roofs on impact, gets stunned on
 * Perfect landings, and scoops Santa up on a catch.
 */
export class SnowKing {
  constructor(scene) {
    this.scene = scene;
    this.root = new THREE.Group();
    this.bodyPivot = new THREE.Group();
    this.root.add(this.bodyPivot);

    this.burstGroup = new THREE.Group();
    this.scene.add(this.burstGroup);

    this.buildMesh();
    this.initBurstPool();
    this.root.visible = false;
    this.scene.add(this.root);

    this.active = false;
    this.entering = false;
    this.enterElapsed = 0;
    this.enterDuration = 0.85;

    this.roofIndex = -2;
    this.fromRoofIndex = -2;
    this.toRoofIndex = -1;
    this.x = -8.2;
    this.y = 0;

    this.baseInterval = 4.0;
    this.minInterval = 3.35;
    this.landings = 0;
    this.waitTimer = 0;
    this.stunTimer = 0;
    this.crouchDuration = 0.52;
    this.leapDuration = 0.32;
    this.activeLeapDuration = 0.32;
    this.roaredForThisLeap = false;

    this.leaping = false;
    this.leapElapsed = 0;
    this.leapStartX = -8.2;
    this.leapEndX = -5.0;

    this.scooping = false;
    this.eyeRedMix = 0;
    this.elapsed = 0;
  }

  buildMesh() {
    const iceMat = new THREE.MeshStandardMaterial({
      color: 0xdcebff,
      emissive: 0x3b6ea5,
      emissiveIntensity: 0.35,
      roughness: 0.45,
    });
    const cloakMat = new THREE.MeshStandardMaterial({
      color: 0x2a1444,
      emissive: 0x160824,
      emissiveIntensity: 0.3,
      roughness: 0.8,
    });
    this.eyeColorCold = new THREE.Color(0x7ef2ff);
    this.eyeColorAngry = new THREE.Color(0xff2336);
    this.eyeMat = new THREE.MeshBasicMaterial({ color: 0x7ef2ff });
    const crownMat = new THREE.MeshStandardMaterial({
      color: 0xffc857,
      emissive: 0x7a4e00,
      emissiveIntensity: 0.45,
      roughness: 0.25,
      metalness: 0.6,
    });

    const lower = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 1.32, 1.72, 12), cloakMat);
    lower.position.y = 0.86;
    const torso = new THREE.Mesh(new THREE.SphereGeometry(1.02, 14, 12), iceMat);
    torso.position.y = 1.92;

    const shoulderL = new THREE.Mesh(new THREE.SphereGeometry(0.46, 10, 10), iceMat);
    shoulderL.position.set(0.14, 2.34, 0.84);
    const shoulderR = new THREE.Mesh(new THREE.SphereGeometry(0.46, 10, 10), iceMat);
    shoulderR.position.set(0.14, 2.34, -0.84);

    // Articulated arms for roaring, leaping, and scooping Santa
    const armGeo = new THREE.CapsuleGeometry(0.22, 0.82, 6, 8);
    const clawGeo = new THREE.SphereGeometry(0.26, 8, 8);

    this.armPivotL = new THREE.Group();
    this.armPivotL.position.set(0.16, 2.3, 0.96);
    const armL = new THREE.Mesh(armGeo, iceMat);
    armL.position.set(0, -0.52, 0);
    const handL = new THREE.Mesh(clawGeo, cloakMat);
    handL.position.set(0.08, -1.02, 0);
    this.armPivotL.add(armL, handL);

    this.armPivotR = new THREE.Group();
    this.armPivotR.position.set(0.16, 2.3, -0.96);
    const armR = new THREE.Mesh(armGeo, iceMat);
    armR.position.set(0, -0.52, 0);
    const handR = new THREE.Mesh(clawGeo, cloakMat);
    handR.position.set(0.08, -1.02, 0);
    this.armPivotR.add(armR, handR);

    this.headGroup = new THREE.Group();
    this.headGroup.position.set(0.1, 3.04, 0);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.66, 14, 12), iceMat);

    // Glowing ice-to-crimson eyes (never rapid flashing)
    const eyeGeo = new THREE.SphereGeometry(0.105, 8, 8);
    const eyeL = new THREE.Mesh(eyeGeo, this.eyeMat);
    eyeL.position.set(0.6, 0.08, 0.22);
    const eyeR = new THREE.Mesh(eyeGeo, this.eyeMat);
    eyeR.position.set(0.6, 0.08, -0.22);

    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, 0.62), cloakMat);
    brow.position.set(0.58, 0.22, 0);
    brow.rotation.z = -0.2;
    this.brow = brow;

    // Jagged ice-gold crown
    const crownGroup = new THREE.Group();
    crownGroup.position.set(0, 0.62, 0);
    const spikeGeo = new THREE.ConeGeometry(0.14, 0.56, 6);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const spike = new THREE.Mesh(spikeGeo, crownMat);
      spike.position.set(Math.cos(a) * 0.35, 0.2, Math.sin(a) * 0.35);
      spike.rotation.z = -Math.cos(a) * 0.22;
      crownGroup.add(spike);
    }

    // Swirling stun crystals around crown when stunned by Perfect landings
    this.stunHaloGroup = new THREE.Group();
    this.stunHaloGroup.position.set(0, 1.05, 0);
    const shardGeo = new THREE.OctahedronGeometry(0.16, 0);
    const shardMat = new THREE.MeshBasicMaterial({ color: 0xffc857 });
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      const shard = new THREE.Mesh(shardGeo, shardMat);
      shard.position.set(Math.cos(a) * 0.72, 0, Math.sin(a) * 0.72);
      this.stunHaloGroup.add(shard);
    }
    this.stunHaloGroup.visible = false;

    this.headGroup.add(head, eyeL, eyeR, brow, crownGroup, this.stunHaloGroup);

    this.bodyPivot.add(
      lower,
      torso,
      shoulderL,
      shoulderR,
      this.armPivotL,
      this.armPivotR,
      this.headGroup
    );
  }

  initBurstPool() {
    const geo = new THREE.SphereGeometry(0.16, 6, 5);
    this.burstPool = [];
    for (let i = 0; i < 28; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xf3f7ff,
        transparent: true,
        opacity: 0.9,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.visible = false;
      this.burstGroup.add(mesh);
      this.burstPool.push({
        mesh,
        mat,
        active: false,
        life: 0,
        maxLife: 0.65,
        vx: 0,
        vy: 0,
        vz: 0,
      });
    }
  }

  spawnLandingBurst(x, count = 14) {
    let spawned = 0;
    for (let i = 0; i < this.burstPool.length && spawned < count; i++) {
      const p = this.burstPool[i];
      if (p.active) continue;
      p.active = true;
      p.life = 0;
      p.maxLife = 0.45 + Math.random() * 0.35;
      const side = (Math.random() - 0.5) * 2.2;
      p.vx = side * 2.5;
      p.vy = 2.0 + Math.random() * 2.8;
      p.vz = (Math.random() - 0.5) * 2.0;
      p.mesh.position.set(x + side * 0.3, 0.12, -0.78 + (Math.random() - 0.5) * 0.6);
      p.mesh.scale.setScalar(0.75 + Math.random() * 0.85);
      p.mat.opacity = 0.92;
      p.mesh.visible = true;
      spawned += 1;
    }
  }

  updateBursts(dt) {
    for (let i = 0; i < this.burstPool.length; i++) {
      const p = this.burstPool[i];
      if (!p.active) continue;
      p.life += dt;
      const t = p.life / p.maxLife;
      if (t >= 1) {
        p.active = false;
        p.mesh.visible = false;
        continue;
      }
      p.vy -= 14 * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      p.mesh.scale.setScalar(0.8 + t * 0.9);
      p.mat.opacity = 0.92 * (1 - t);
    }
  }

  hide() {
    this.active = false;
    this.entering = false;
    this.leaping = false;
    this.scooping = false;
    this.stunTimer = 0;
    this.waitTimer = 0;
    this.root.visible = false;
    if (this.stunHaloGroup) {
      this.stunHaloGroup.visible = false;
    }
    if (this.burstPool) {
      for (let i = 0; i < this.burstPool.length; i++) {
        this.burstPool[i].active = false;
        this.burstPool[i].mesh.visible = false;
      }
    }
  }

  startForChase(startRoofBlock, minInterval = 3.35) {
    this.active = true;
    this.entering = true;
    this.enterElapsed = 0;
    this.minInterval = minInterval;
    this.landings = 0;
    this.roofIndex = startRoofBlock ? startRoofBlock.seqIndex : -2;
    this.fromRoofIndex = this.roofIndex;
    this.toRoofIndex = this.roofIndex + 1;
    this.x = startRoofBlock ? startRoofBlock.centerX - 0.14 : -8.2;
    this.y = -8.5;
    this.waitTimer = 0;
    this.stunTimer = 0;
    this.roaredForThisLeap = false;
    this.leaping = false;
    this.leapElapsed = 0;
    this.scooping = false;
    this.eyeRedMix = 0;
    this.eyeMat.color.copy(this.eyeColorCold);

    this.bodyPivot.scale.set(1, 1, 1);
    this.bodyPivot.rotation.set(0, 0, -0.05);
    this.headGroup.rotation.set(0, 0, 0);
    this.armPivotL.rotation.set(0, 0, 0.25);
    this.armPivotR.rotation.set(0, 0, 0.25);
    this.stunHaloGroup.visible = false;
    this.root.position.set(this.x, this.y, -0.82);
    this.root.visible = true;
  }

  setLandingsCount(landings) {
    this.landings = Math.max(0, landings);
  }

  getCurrentInterval() {
    const speedSteps = Math.floor(this.landings / 5);
    return Math.max(this.minInterval, this.baseInterval - speedSteps * 0.45);
  }

  stun(seconds = 2.0) {
    if (!this.active) return;
    this.stunTimer = Math.max(this.stunTimer, seconds);
    this.roaredForThisLeap = false;
    if (!this.leaping) {
      const cap = Math.max(0, this.getCurrentInterval() - this.crouchDuration - 0.2);
      this.waitTimer = Math.min(this.waitTimer, cap);
    }
  }

  startLeap(getRoofBlock, fastCatchup = false) {
    this.fromRoofIndex = this.roofIndex;
    this.toRoofIndex = this.roofIndex + 1;
    const toBlk = getRoofBlock ? getRoofBlock(this.toRoofIndex) : null;
    this.leapStartX = this.x;
    this.leapEndX = toBlk ? toBlk.centerX - 0.14 : this.x + 3.4;
    this.leaping = true;
    this.leapElapsed = 0;
    this.activeLeapDuration = fastCatchup ? 0.22 : this.leapDuration;
    this.waitTimer = 0;
    this.roaredForThisLeap = false;
    return this.fromRoofIndex;
  }

  update(dt, { hasFirstJump = false, santaRoofIndex = 0, getRoofBlock = null, reducedMotion = false } = {}) {
    this.updateBursts(dt);
    const events = {
      roared: false,
      leftRoof: null,
      landedRoof: null,
      caught: false,
    };
    if (!this.active) return events;
    this.elapsed += dt;

    if (this.entering) {
      this.enterElapsed += dt * (hasFirstJump ? 1.6 : 1.0);
      const t = clamp(this.enterElapsed / this.enterDuration, 0, 1);
      const ease = 1 - Math.pow(1 - t, 3);
      const startBlk = getRoofBlock ? getRoofBlock(this.roofIndex) : null;
      if (startBlk) {
        this.x = startBlk.centerX - 0.14;
      }
      this.y = lerp(-8.5, 0, ease);
      this.root.position.set(this.x, this.y, -0.82);
      if (t >= 1) {
        this.entering = false;
        this.y = 0;
      }
      if (!hasFirstJump || this.entering) {
        return events;
      }
    }

    if (!hasFirstJump) {
      const startBlk = getRoofBlock ? getRoofBlock(this.roofIndex) : null;
      if (startBlk) {
        this.x = startBlk.centerX - 0.14;
      }
      const idleBob = reducedMotion ? 0 : Math.sin(this.elapsed * 2.4) * 0.08;
      this.root.position.set(this.x, idleBob, -0.82);
      this.bodyPivot.rotation.z = -0.06;
      return events;
    }

    const roofsBehind = santaRoofIndex - this.roofIndex;
    const isClose = roofsBehind <= 1;
    this.eyeRedMix = lerp(this.eyeRedMix, isClose ? 1 : 0, 1 - Math.exp(-8 * dt));
    this.eyeMat.color.copy(this.eyeColorCold).lerp(this.eyeColorAngry, this.eyeRedMix);
    this.brow.rotation.z = -0.2 - this.eyeRedMix * 0.22;

    if (this.stunTimer > 0 && !this.leaping) {
      this.stunTimer = Math.max(0, this.stunTimer - dt);
    }
    this.stunHaloGroup.visible = this.stunTimer > 0;
    if (this.stunHaloGroup.visible && !reducedMotion) {
      this.stunHaloGroup.rotation.y += dt * 4.5;
    }

    if (this.leaping) {
      this.leapElapsed += dt;
      const u = clamp(this.leapElapsed / this.activeLeapDuration, 0, 1);
      const toBlk = getRoofBlock ? getRoofBlock(this.toRoofIndex) : null;
      const targetX = toBlk ? toBlk.centerX - 0.14 : this.leapEndX;
      this.x = lerp(this.leapStartX, targetX, u);
      this.y = Math.sin(u * Math.PI) * 2.2;

      this.root.position.set(this.x, this.y, -0.82);
      this.bodyPivot.scale.set(1.04, 0.96 + Math.sin(u * Math.PI) * 0.1, 1);
      this.bodyPivot.rotation.z = -0.22 + u * 0.12;
      this.headGroup.rotation.z = 0.05;
      this.armPivotL.rotation.set(0, 0, 1.35 - u * 0.5);
      this.armPivotR.rotation.set(0, 0, 1.15 - u * 0.5);

      if (u >= 1) {
        this.leaping = false;
        this.roofIndex = this.toRoofIndex;
        this.x = targetX;
        this.y = 0;
        this.waitTimer = 0;
        this.roaredForThisLeap = false;
        this.bodyPivot.scale.set(1.12, 0.86, 1);
        this.spawnLandingBurst(this.x, reducedMotion ? 6 : 14);
        events.landedRoof = this.roofIndex;
        if (this.roofIndex >= santaRoofIndex) {
          events.caught = true;
        }
      }
      return events;
    }

    const currentBlk = getRoofBlock ? getRoofBlock(this.roofIndex) : null;
    if (currentBlk) {
      this.x = currentBlk.centerX - 0.14;
    }

    // Clamp trailing distance: never fall more than 2 roofs behind Santa
    if (roofsBehind > 2) {
      events.leftRoof = this.startLeap(getRoofBlock, true);
      return events;
    }

    const interval = this.getCurrentInterval();
    if (this.stunTimer <= 0) {
      this.waitTimer += dt;
      const timeToLeap = interval - this.waitTimer;
      if (timeToLeap <= this.crouchDuration && timeToLeap > 0) {
        if (!this.roaredForThisLeap) {
          this.roaredForThisLeap = true;
          events.roared = true;
        }
        const crouchU = clamp(1 - timeToLeap / this.crouchDuration, 0, 1);
        this.bodyPivot.scale.set(1 + crouchU * 0.12, 1 - crouchU * 0.16, 1);
        this.bodyPivot.rotation.z = -0.18 * crouchU;
        this.headGroup.rotation.z = 0.28 * crouchU;
        this.armPivotL.rotation.set(0, 0, 0.5 + crouchU * 0.8);
        this.armPivotR.rotation.set(0, 0, 0.4 + crouchU * 0.7);
      } else {
        this.bodyPivot.scale.x = lerp(this.bodyPivot.scale.x, 1, 1 - Math.exp(-10 * dt));
        this.bodyPivot.scale.y = lerp(this.bodyPivot.scale.y, 1, 1 - Math.exp(-10 * dt));
        this.bodyPivot.rotation.z = reducedMotion
          ? -0.05
          : -0.08 + Math.sin(this.elapsed * 2.4) * 0.04;
        this.headGroup.rotation.z = 0;
        this.armPivotL.rotation.set(0, 0, 0.35 + Math.sin(this.elapsed * 2.8) * 0.12);
        this.armPivotR.rotation.set(0, 0, 0.25 - Math.sin(this.elapsed * 2.8) * 0.12);
      }

      if (this.waitTimer >= interval) {
        events.leftRoof = this.startLeap(getRoofBlock, false);
        return events;
      }
    } else {
      // Stunned shiver animation
      const shiver = reducedMotion ? 0 : Math.sin(this.elapsed * 22) * 0.04;
      this.bodyPivot.scale.set(1.04, 0.92, 1);
      this.bodyPivot.rotation.z = 0.08 + shiver;
      this.headGroup.rotation.z = -0.16;
      this.armPivotL.rotation.set(0, 0, -0.35);
      this.armPivotR.rotation.set(0, 0, -0.35);
    }

    const bob = reducedMotion || this.stunTimer > 0 ? 0 : Math.sin(this.elapsed * 3.0) * 0.09;
    // Seated at z = -0.82 behind Santa (z = 0) so he never covers Santa
    this.root.position.set(this.x, bob, -0.82);
    return events;
  }

  updateScooping(dt, u, santaX, reducedMotion = false) {
    this.updateBursts(dt);
    this.scooping = true;
    const lungeX = lerp(this.x, santaX - 0.85, clamp(u * 2.4, 0, 1));
    const armSweep = u < 0.45 ? lerp(-0.4, 0.95, u / 0.45) : lerp(0.95, 1.55, (u - 0.45) / 0.55);
    this.bodyPivot.scale.set(1.04, 1.02, 1);
    this.bodyPivot.rotation.z = lerp(-0.14, 0.04, u);
    this.headGroup.rotation.z = lerp(0.18, 0.06, u);
    this.armPivotL.rotation.set(0.3, 0, armSweep);
    this.armPivotR.rotation.set(-0.2, 0, armSweep * 0.92);
    const bounce = reducedMotion ? 0 : Math.sin(u * Math.PI) * 0.22;
    this.root.position.set(lungeX, bounce, -0.82);

    const grabX = lungeX + 0.78;
    const grabY = u < 0.3 ? lerp(0, 0.55, u / 0.3) : lerp(0.55, 2.35, (u - 0.3) / 0.7);
    return { grabX, grabY };
  }
}
