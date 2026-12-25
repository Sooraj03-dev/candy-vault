import * as THREE from 'three';

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function easeOutCubic(t) {
  return 1 - Math.pow(1 - t, 3);
}

/**
 * Procedural 3D Santa (1.875x world scale = 1.25x over previous) built from
 * reused Three.js primitives, with soft rim light, fluttering scarf, sunglasses,
 * pooled snow puffs, and Perfect gift bursts.
 */
export class Player {
  constructor(scene) {
    this.scene = scene;
    this.root = new THREE.Group();
    this.root.scale.setScalar(1.875);
    this.bodyPivot = new THREE.Group();
    this.root.add(this.bodyPivot);

    this.buildSantaMesh();
    this.initRimLight();
    this.initPuffPool();
    this.initGiftBurstPool();
    this.scene.add(this.root);

    this.x = -0.42;
    this.y = 0;
    this.vy = 0;
    this.walkPhase = 0;
    this.idleTime = 0;
    this.landBounce = 0;
    this.invulnTime = 0;
    this.scarfPhase = 0;
    this.floatOffsetY = 0;
    this.lookBackAmount = 0;
  }

  initRimLight() {
    // Soft winter rim light following Santa so his silhouette stays crisp against any background
    this.rimLight = new THREE.PointLight(0xc4e2ff, 3.2, 7.5, 1.5);
    this.rimLight.position.set(-0.65, 1.4, -1.05);
    this.root.add(this.rimLight);
  }

  buildSantaMesh() {
    const redMat = new THREE.MeshStandardMaterial({ color: 0xc62336, roughness: 0.6 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf3f7ff, roughness: 0.8 });
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xffcfb3, roughness: 0.72 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x101c3f, roughness: 0.5 });
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xffc857,
      roughness: 0.3,
      metalness: 0.55,
    });
    const pineMat = new THREE.MeshStandardMaterial({ color: 0x1e5b43, roughness: 0.72 });
    const noseMat = new THREE.MeshStandardMaterial({ color: 0xd93848, roughness: 0.5 });

    const legGeo = new THREE.CylinderGeometry(0.065, 0.065, 0.22, 10);
    const bootGeo = new THREE.BoxGeometry(0.16, 0.1, 0.15);

    this.leftLegPivot = new THREE.Group();
    this.leftLegPivot.position.set(0, 0.28, 0.1);
    const leftLeg = new THREE.Mesh(legGeo, redMat);
    leftLeg.position.y = -0.11;
    const leftBoot = new THREE.Mesh(bootGeo, darkMat);
    leftBoot.position.set(0.03, -0.23, 0);
    this.leftLegPivot.add(leftLeg, leftBoot);
    this.bodyPivot.add(this.leftLegPivot);

    this.rightLegPivot = new THREE.Group();
    this.rightLegPivot.position.set(0, 0.28, -0.1);
    const rightLeg = new THREE.Mesh(legGeo, redMat);
    rightLeg.position.y = -0.11;
    const rightBoot = new THREE.Mesh(bootGeo, darkMat);
    rightBoot.position.set(0.03, -0.23, 0);
    this.rightLegPivot.add(rightLeg, rightBoot);
    this.bodyPivot.add(this.rightLegPivot);

    const torsoGeo = new THREE.CylinderGeometry(0.2, 0.26, 0.48, 14);
    const torso = new THREE.Mesh(torsoGeo, redMat);
    torso.position.y = 0.52;
    this.bodyPivot.add(torso);

    const hemGeo = new THREE.TorusGeometry(0.25, 0.055, 8, 16);
    const hem = new THREE.Mesh(hemGeo, whiteMat);
    hem.rotation.x = Math.PI * 0.5;
    hem.position.y = 0.31;
    this.bodyPivot.add(hem);

    const beltGeo = new THREE.CylinderGeometry(0.242, 0.252, 0.09, 14);
    const belt = new THREE.Mesh(beltGeo, darkMat);
    belt.position.y = 0.45;
    this.bodyPivot.add(belt);

    const buckleGeo = new THREE.BoxGeometry(0.05, 0.1, 0.12);
    const buckle = new THREE.Mesh(buckleGeo, goldMat);
    buckle.position.set(0.235, 0.45, 0);
    this.bodyPivot.add(buckle);

    // Scarf around neck + articulated fluttering tail
    const scarfCollar = new THREE.Mesh(new THREE.TorusGeometry(0.175, 0.045, 8, 16), pineMat);
    scarfCollar.rotation.x = Math.PI * 0.5;
    scarfCollar.position.y = 0.75;
    this.bodyPivot.add(scarfCollar);

    this.scarfTailPivot = new THREE.Group();
    this.scarfTailPivot.position.set(-0.15, 0.74, 0.08);
    const scarfSeg1 = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.065, 0.08), pineMat);
    scarfSeg1.position.set(-0.1, -0.02, 0);
    this.scarfTipPivot = new THREE.Group();
    this.scarfTipPivot.position.set(-0.2, -0.02, 0);
    const scarfSeg2 = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.055, 0.075), goldMat);
    scarfSeg2.position.set(-0.08, 0, 0);
    this.scarfTipPivot.add(scarfSeg2);
    this.scarfTailPivot.add(scarfSeg1, this.scarfTipPivot);
    this.bodyPivot.add(this.scarfTailPivot);

    const armGeo = new THREE.CylinderGeometry(0.055, 0.06, 0.3, 10);
    const mittenGeo = new THREE.SphereGeometry(0.072, 10, 10);

    this.leftArmPivot = new THREE.Group();
    this.leftArmPivot.position.set(0, 0.7, 0.24);
    const leftArm = new THREE.Mesh(armGeo, redMat);
    leftArm.position.y = -0.14;
    const leftMitten = new THREE.Mesh(mittenGeo, whiteMat);
    leftMitten.position.y = -0.3;
    this.leftArmPivot.add(leftArm, leftMitten);
    this.bodyPivot.add(this.leftArmPivot);

    this.rightArmPivot = new THREE.Group();
    this.rightArmPivot.position.set(0, 0.7, -0.24);
    const rightArm = new THREE.Mesh(armGeo, redMat);
    rightArm.position.y = -0.14;
    const rightMitten = new THREE.Mesh(mittenGeo, whiteMat);
    rightMitten.position.y = -0.3;
    this.rightArmPivot.add(rightArm, rightMitten);
    this.bodyPivot.add(this.rightArmPivot);

    this.headPivot = new THREE.Group();
    this.headPivot.position.set(0, 0.88, 0);
    this.bodyPivot.add(this.headPivot);

    const headGeo = new THREE.SphereGeometry(0.175, 14, 12);
    const head = new THREE.Mesh(headGeo, skinMat);
    head.position.set(0, 0, 0);
    this.headPivot.add(head);

    const eyeGeo = new THREE.SphereGeometry(0.025, 8, 8);
    const leftEye = new THREE.Mesh(eyeGeo, darkMat);
    leftEye.position.set(0.155, 0.03, 0.06);
    const rightEye = new THREE.Mesh(eyeGeo, darkMat);
    rightEye.position.set(0.155, 0.03, -0.06);
    this.headPivot.add(leftEye, rightEye);

    // Konami sunglasses (hidden by default)
    this.sunglassesGroup = new THREE.Group();
    this.sunglassesGroup.position.set(0.165, 0.03, 0);
    const lensGeo = new THREE.BoxGeometry(0.032, 0.065, 0.085);
    const lensL = new THREE.Mesh(lensGeo, darkMat);
    lensL.position.z = 0.062;
    const lensR = new THREE.Mesh(lensGeo, darkMat);
    lensR.position.z = -0.062;
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.022, 0.24), goldMat);
    bridge.position.y = 0.02;
    this.sunglassesGroup.add(lensL, lensR, bridge);
    this.sunglassesGroup.visible = false;
    this.headPivot.add(this.sunglassesGroup);

    const noseGeo = new THREE.SphereGeometry(0.042, 10, 10);
    const nose = new THREE.Mesh(noseGeo, noseMat);
    nose.position.set(0.185, -0.005, 0);
    this.headPivot.add(nose);

    const beardGeo = new THREE.SphereGeometry(0.145, 12, 10);
    const beard = new THREE.Mesh(beardGeo, whiteMat);
    beard.position.set(0.1, -0.11, 0);
    beard.scale.set(0.95, 1.1, 1.08);
    this.headPivot.add(beard);

    this.hatGroup = new THREE.Group();
    this.hatGroup.position.set(0, 0.11, 0);

    const brimGeo = new THREE.TorusGeometry(0.17, 0.048, 8, 16);
    const brim = new THREE.Mesh(brimGeo, whiteMat);
    brim.rotation.x = Math.PI * 0.5;
    this.hatGroup.add(brim);

    const hatConeGeo = new THREE.ConeGeometry(0.165, 0.36, 12);
    const hatCone = new THREE.Mesh(hatConeGeo, redMat);
    hatCone.position.set(-0.04, 0.17, 0);
    hatCone.rotation.z = 0.24;
    this.hatGroup.add(hatCone);

    const pomGeo = new THREE.SphereGeometry(0.055, 10, 10);
    const pom = new THREE.Mesh(pomGeo, whiteMat);
    pom.position.set(-0.1, 0.35, 0);
    this.hatGroup.add(pom);

    this.headPivot.add(this.hatGroup);
  }

  setLookBack(amount) {
    this.lookBackAmount = clamp(amount, 0, 1);
  }

  setSunglasses(enabled) {
    if (this.sunglassesGroup) {
      this.sunglassesGroup.visible = Boolean(enabled);
    }
  }

  initPuffPool() {
    this.puffGeo = new THREE.SphereGeometry(0.14, 8, 6);
    this.puffSnowMat = new THREE.MeshBasicMaterial({ color: 0xf3f7ff });
    this.puffGoldMat = new THREE.MeshBasicMaterial({ color: 0xffc857 });

    this.puffPool = [];
    for (let i = 0; i < 24; i++) {
      const mesh = new THREE.Mesh(this.puffGeo, this.puffSnowMat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.puffPool.push({
        mesh,
        active: false,
        life: 0,
        maxLife: 0.45,
        vx: 0,
        vy: 0,
        vz: 0,
        baseScale: 1,
      });
    }
  }

  initGiftBurstPool() {
    this.giftBurstGeo = new THREE.BoxGeometry(0.14, 0.14, 0.14);
    this.giftBurstMats = [
      new THREE.MeshBasicMaterial({ color: 0xc62336 }),
      new THREE.MeshBasicMaterial({ color: 0xffc857 }),
      new THREE.MeshBasicMaterial({ color: 0x1e5b43 }),
      new THREE.MeshBasicMaterial({ color: 0xf3f7ff }),
    ];

    this.giftBurstPool = [];
    for (let i = 0; i < 16; i++) {
      const mesh = new THREE.Mesh(
        this.giftBurstGeo,
        this.giftBurstMats[i % this.giftBurstMats.length]
      );
      mesh.visible = false;
      this.scene.add(mesh);
      this.giftBurstPool.push({
        mesh,
        active: false,
        life: 0,
        maxLife: 0.65,
        vx: 0,
        vy: 0,
        vz: 0,
        spinX: 0,
        spinZ: 0,
      });
    }
  }

  spawnGiftBurst(x) {
    for (let i = 0; i < this.giftBurstPool.length; i++) {
      const g = this.giftBurstPool[i];
      const angle = (i / this.giftBurstPool.length) * Math.PI * 2 + Math.random() * 0.25;
      const speed = 2.2 + Math.random() * 2.2;
      g.active = true;
      g.life = 0;
      g.maxLife = 0.52 + Math.random() * 0.22;
      g.vx = Math.cos(angle) * speed;
      g.vy = 2.6 + Math.random() * 2.4;
      g.vz = Math.sin(angle) * speed * 0.45;
      g.spinX = (Math.random() - 0.5) * 10;
      g.spinZ = (Math.random() - 0.5) * 10;
      g.mesh.position.set(x, 0.2, 0.15);
      g.mesh.rotation.set(0, 0, 0);
      g.mesh.scale.setScalar(1);
      g.mesh.visible = true;
    }
  }

  spawnLandPuff(x, isPerfect = false, y = 0.06) {
    const count = isPerfect ? 18 : 11;
    let spawned = 0;
    for (let i = 0; i < this.puffPool.length && spawned < count; i++) {
      const p = this.puffPool[i];
      if (p.active) continue;

      const angle = (spawned / count) * Math.PI * 2 + Math.random() * 0.4;
      const speed = (isPerfect ? 2.5 : 1.8) + Math.random() * 1.4;
      p.active = true;
      p.life = 0;
      p.maxLife = 0.34 + Math.random() * 0.18;
      p.vx = Math.cos(angle) * speed;
      p.vy = 1.25 + Math.random() * (isPerfect ? 2.4 : 1.5);
      p.vz = Math.sin(angle) * speed * 0.55;
      p.baseScale = 0.7 + Math.random() * 0.55;

      p.mesh.material = isPerfect && spawned % 2 === 0 ? this.puffGoldMat : this.puffSnowMat;
      p.mesh.position.set(x + (Math.random() - 0.5) * 0.22, y, (Math.random() - 0.5) * 0.24);
      p.mesh.scale.setScalar(p.baseScale);
      p.mesh.visible = true;
      spawned += 1;
    }
    if (isPerfect && y <= 0.2) {
      this.spawnGiftBurst(x);
    }
    this.landBounce = 1;
  }

  updateParticles(dt) {
    if (this.invulnTime > 0) {
      this.invulnTime = Math.max(0, this.invulnTime - dt);
      this.root.visible = Math.floor(this.invulnTime * 12) % 2 === 0;
    } else {
      this.root.visible = true;
    }

    for (let i = 0; i < this.puffPool.length; i++) {
      const p = this.puffPool[i];
      if (!p.active) continue;

      p.life += dt;
      const t = p.life / p.maxLife;
      if (t >= 1) {
        p.active = false;
        p.mesh.visible = false;
        continue;
      }

      p.vy -= 5.8 * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y = Math.max(0.02, p.mesh.position.y + p.vy * dt);
      p.mesh.position.z += p.vz * dt;

      const scale =
        p.baseScale *
        (t < 0.25 ? lerp(0.5, 1.15, t / 0.25) : lerp(1.15, 0.01, (t - 0.25) / 0.75));
      p.mesh.scale.setScalar(scale);
    }

    for (let i = 0; i < this.giftBurstPool.length; i++) {
      const g = this.giftBurstPool[i];
      if (!g.active) continue;
      g.life += dt;
      const t = g.life / g.maxLife;
      if (t >= 1) {
        g.active = false;
        g.mesh.visible = false;
        continue;
      }
      g.vy -= 9.5 * dt;
      g.mesh.position.x += g.vx * dt;
      g.mesh.position.y += g.vy * dt;
      g.mesh.position.z += g.vz * dt;
      g.mesh.rotation.x += g.spinX * dt;
      g.mesh.rotation.z += g.spinZ * dt;
      g.mesh.scale.setScalar(Math.max(0.01, 1 - t));
    }
  }

  updateScarf(dt, windSpeed = 1.0) {
    this.scarfPhase += dt * (4.5 + windSpeed * 10);
    const amp = 0.08 + windSpeed * 0.28;
    this.scarfTailPivot.rotation.z = -0.25 + Math.sin(this.scarfPhase) * amp;
    this.scarfTipPivot.rotation.z = Math.sin(this.scarfPhase - 1.1) * amp * 1.3;
  }

  reset(x) {
    this.x = x;
    this.y = 0;
    this.vy = 0;
    this.walkPhase = 0;
    this.idleTime = 0;
    this.landBounce = 0;
    this.invulnTime = 0;
    this.floatOffsetY = 0;
    this.lookBackAmount = 0;
    this.root.visible = true;
    this.root.position.set(x, 0, 0);
    this.root.rotation.set(0, 0, 0);
    this.bodyPivot.position.set(0, 0, 0);
    this.bodyPivot.rotation.set(0, 0, 0);
    this.bodyPivot.scale.set(1, 1, 1);
    this.headPivot.rotation.set(0, 0, 0);
    this.leftLegPivot.rotation.z = 0;
    this.rightLegPivot.rotation.z = 0;
    this.leftArmPivot.rotation.z = 0;
    this.rightArmPivot.rotation.z = 0;
    this.hatGroup.rotation.z = 0;
    this.scarfTailPivot.rotation.z = -0.25;
    this.scarfTipPivot.rotation.z = 0;

    for (const p of this.puffPool) {
      p.active = false;
      p.mesh.visible = false;
    }
    for (const g of this.giftBurstPool) {
      g.active = false;
      g.mesh.visible = false;
    }
  }

  updateIdle(dt, antigravity = false, reducedMotion = false) {
    this.idleTime += dt;
    const breath = reducedMotion ? 0 : Math.sin(this.idleTime * 3.2) * 0.018;
    this.hatGroup.rotation.z = reducedMotion ? 0 : Math.sin(this.idleTime * 2.2) * 0.055;
    this.floatOffsetY = antigravity
      ? 0.45 + (reducedMotion ? 0 : Math.sin(this.idleTime * 2.6) * 0.16)
      : 0;

    this.bodyPivot.position.y = breath;
    this.bodyPivot.rotation.z = lerp(this.bodyPivot.rotation.z, 0, 1 - Math.exp(-12 * dt));
    this.bodyPivot.scale.set(1 - breath * 0.35, 1 + breath * 0.65, 1);

    this.leftLegPivot.rotation.z = lerp(this.leftLegPivot.rotation.z, 0, 1 - Math.exp(-14 * dt));
    this.rightLegPivot.rotation.z = lerp(this.rightLegPivot.rotation.z, 0, 1 - Math.exp(-14 * dt));
    this.leftArmPivot.rotation.z = lerp(this.leftArmPivot.rotation.z, 0.12, 1 - Math.exp(-12 * dt));
    this.rightArmPivot.rotation.z = lerp(this.rightArmPivot.rotation.z, 0.12, 1 - Math.exp(-12 * dt));
    const targetHeadYaw = this.lookBackAmount * Math.PI * 0.7;
    this.headPivot.rotation.y = lerp(this.headPivot.rotation.y, targetHeadYaw, 1 - Math.exp(-10 * dt));
    this.updateScarf(dt, reducedMotion ? 0.1 : 0.35);
    this.root.position.set(this.x, this.y + this.floatOffsetY, 0);
  }

  updateGrowing(dt, poleLength, maxPoleLength, antigravity = false) {
    this.idleTime += dt;
    const charge = clamp(poleLength / maxPoleLength, 0, 1);
    const crouchY = -0.07 - charge * 0.06;
    this.floatOffsetY = antigravity ? 0.38 : 0;

    this.bodyPivot.position.y = lerp(this.bodyPivot.position.y, crouchY, 1 - Math.exp(-14 * dt));
    this.bodyPivot.rotation.z = lerp(
      this.bodyPivot.rotation.z,
      0.16 + charge * 0.1,
      1 - Math.exp(-12 * dt)
    );
    this.bodyPivot.scale.set(1 + charge * 0.07, 1 - charge * 0.08, 1);

    this.leftArmPivot.rotation.z = lerp(this.leftArmPivot.rotation.z, 0.95, 1 - Math.exp(-14 * dt));
    this.rightArmPivot.rotation.z = lerp(this.rightArmPivot.rotation.z, 0.95, 1 - Math.exp(-14 * dt));
    this.leftLegPivot.rotation.z = -0.18;
    this.rightLegPivot.rotation.z = 0.2;
    const targetHeadYaw = this.lookBackAmount * Math.PI * 0.65;
    this.headPivot.rotation.y = lerp(this.headPivot.rotation.y, targetHeadYaw, 1 - Math.exp(-10 * dt));
    this.updateScarf(dt, 0.65 + charge * 0.4);
    this.root.position.set(this.x, this.y + this.floatOffsetY, 0);
  }

  updateVaulting(u, santaStartX, poleBaseX, poleLength, alpha, antigravity = false, dt = 0.016) {
    const tipX = poleBaseX + poleLength * Math.sin(alpha);
    const tipY = poleLength * Math.cos(alpha);

    const gripBlend = clamp(u / 0.24, 0, 1);
    const landBlend = smoothstep(0.68, 1.0, u);

    const hangDrop = Math.min(1.56, tipY * 0.78) * (1 - landBlend);
    const targetX = tipX - 0.22 * Math.cos(alpha) * (1 - landBlend);
    const extraArc = antigravity ? Math.sin(u * Math.PI) * 1.1 : 0;
    const targetY = Math.max(0, tipY - hangDrop + extraArc);

    this.x = lerp(santaStartX, targetX, easeOutCubic(gripBlend));
    this.y = lerp(0, targetY, Math.sin(gripBlend * Math.PI * 0.5));

    this.root.position.set(this.x, this.y, 0);

    const overheadAngle = lerp(2.75, 0.25, landBlend);
    this.leftArmPivot.rotation.z = lerp(0.9, overheadAngle, gripBlend);
    this.rightArmPivot.rotation.z = lerp(0.9, overheadAngle, gripBlend);

    const tuck = Math.sin(u * Math.PI) * 0.45 * (1 - landBlend);
    this.leftLegPivot.rotation.z = -tuck;
    this.rightLegPivot.rotation.z = tuck * 0.7;

    this.bodyPivot.position.y = 0;
    this.bodyPivot.scale.set(1, 1, 1);
    this.bodyPivot.rotation.z = -0.26 * Math.sin(u * Math.PI) * (1 - landBlend);
    this.hatGroup.rotation.z = 0.2 * Math.sin(u * Math.PI);
    this.headPivot.rotation.y = lerp(this.headPivot.rotation.y, 0, 1 - Math.exp(-14 * dt));
    this.updateScarf(dt, 1.9);
  }

  updateWalking(dt, targetX, walkSpeed = 4.0, antigravity = false) {
    this.idleTime += dt;
    const dx = targetX - this.x;
    const step = walkSpeed * dt;
    let arrived = false;
    let stepped = false;

    if (Math.abs(dx) <= step) {
      this.x = targetX;
      arrived = true;
    } else {
      this.x += Math.sign(dx) * step;
    }

    this.landBounce = Math.max(0, this.landBounce - dt * 4.8);
    const squash = Math.sin(this.landBounce * Math.PI) * 0.24;

    this.y = 0;
    this.floatOffsetY = antigravity ? 0.45 + Math.sin(this.idleTime * 2.8) * 0.14 : 0;

    if (dx >= 0) {
      const prevStepIdx = Math.floor(this.walkPhase / Math.PI);
      this.walkPhase += dt * 16;
      const nextStepIdx = Math.floor(this.walkPhase / Math.PI);
      if (nextStepIdx > prevStepIdx && !arrived) {
        stepped = true;
      }
      const swing = Math.sin(this.walkPhase) * 0.55;
      this.leftLegPivot.rotation.z = swing;
      this.rightLegPivot.rotation.z = -swing;
      this.leftArmPivot.rotation.z = -swing * 0.6;
      this.rightArmPivot.rotation.z = swing * 0.6;
      this.bodyPivot.position.y = Math.abs(Math.sin(this.walkPhase)) * 0.045;
      this.bodyPivot.rotation.z = -0.06;
    } else {
      this.leftLegPivot.rotation.z = lerp(this.leftLegPivot.rotation.z, 0, 1 - Math.exp(-18 * dt));
      this.rightLegPivot.rotation.z = lerp(this.rightLegPivot.rotation.z, 0, 1 - Math.exp(-18 * dt));
      this.bodyPivot.position.y = 0;
      this.bodyPivot.rotation.z = 0.04;
    }

    this.bodyPivot.scale.set(1 + squash * 0.55, 1 - squash, 1 + squash * 0.28);
    this.headPivot.rotation.y = lerp(this.headPivot.rotation.y, 0, 1 - Math.exp(-14 * dt));
    this.updateScarf(dt, 0.9);
    this.root.position.set(this.x, this.y + this.floatOffsetY, 0);
    return { arrived, stepped };
  }

  updateScooped(dt, targetX, targetY) {
    this.idleTime += dt;
    this.x = lerp(this.x, targetX, 1 - Math.exp(-16 * dt));
    this.y = lerp(this.y, targetY, 1 - Math.exp(-16 * dt));
    this.root.position.set(this.x, this.y, 0.25);
    this.bodyPivot.position.y = 0;
    this.bodyPivot.scale.set(1, 1, 1);
    this.bodyPivot.rotation.z = 0.28 + Math.sin(this.idleTime * 16) * 0.08;
    this.headPivot.rotation.y = Math.PI * 0.7;
    this.leftArmPivot.rotation.z = 2.4 + Math.sin(this.idleTime * 20) * 0.45;
    this.rightArmPivot.rotation.z = 2.4 - Math.sin(this.idleTime * 20) * 0.45;
    this.leftLegPivot.rotation.z = Math.sin(this.idleTime * 22) * 0.75;
    this.rightLegPivot.rotation.z = -Math.sin(this.idleTime * 22) * 0.75;
    this.updateScarf(dt, 2.0);
  }

  startFall() {
    this.vy = -1.2;
  }

  updateFalling(dt) {
    this.idleTime += dt;
    this.vy -= 28 * dt;
    this.y += this.vy * dt;
    this.x += 0.75 * dt;
    this.root.position.set(this.x, this.y, 0);

    // Lively arm flailing and tumble
    this.bodyPivot.rotation.z -= 3.8 * dt;
    this.leftArmPivot.rotation.z = 2.3 + Math.sin(this.idleTime * 22) * 1.1;
    this.rightArmPivot.rotation.z = 2.3 - Math.sin(this.idleTime * 22) * 1.1;
    this.leftLegPivot.rotation.z = Math.sin(this.idleTime * 18) * 0.65;
    this.rightLegPivot.rotation.z = -Math.sin(this.idleTime * 18) * 0.65;
    this.updateScarf(dt, 2.2);

    return this.y < -6.8;
  }
}
