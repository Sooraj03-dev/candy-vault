const CONFETTI_COUNT = 20;
const CONFETTI_COLORS = ['#FFC857', '#FFE28A', '#F3F7FF', '#C62336'];
const SEQUENCE_TOTAL_MS = 1000;
const COUNT_START_MS = 180;
const COUNT_END_MS = 620;
const RIBBON_STAMP_MS = 620;
const ACTIONS_POP_MS = 780;

export class UIController {
  constructor({
    onBegin,
    onStart,
    onRestart,
    onMenu,
    onToggleMute,
    onChangeVolume,
    onPause,
    onResume,
    onExitToMenu,
    onSelectDifficulty,
    onToggleDaily,
    onSkipOpening,
    onShare,
    onTitleTap,
  }) {
    this.scoreCenter = document.getElementById('score-center');
    this.scoreEl = document.getElementById('hud-score');
    this.diffEl = document.getElementById('hud-diff');
    this.kingBar = document.getElementById('king-bar');
    this.kingBarFill = document.getElementById('king-bar-fill');
    this.kingBarLabel = document.getElementById('king-bar-label');
    this.comboCounter = document.getElementById('combo-counter');
    this.bestTag = document.getElementById('best-tag');
    this.bestEl = document.getElementById('hud-best');
    this.livesRow = document.getElementById('lives-row');
    this.holdHint = document.getElementById('hold-hint');
    this.skipBtn = document.getElementById('skip-btn');
    this.frostOverlay = document.getElementById('frost-overlay');
    this.popupLayer = document.getElementById('popup-layer');
    this.snowWipe = document.getElementById('snow-wipe');
    this.xmasBanner = document.getElementById('xmas-banner');

    this.tapScreen = document.getElementById('tap-screen');
    this.tapBeginBtn = document.getElementById('tap-begin-btn');

    this.startScreen = document.getElementById('start-screen');
    this.startTitleWrap = document.getElementById('start-title-wrap');
    this.startBtn = document.getElementById('start-btn');
    this.dailyBtn = document.getElementById('daily-btn');
    this.diffButtons = Array.from(document.querySelectorAll('.diff-btn'));

    this.pauseBtn = document.getElementById('pause-btn');
    this.pauseScreen = document.getElementById('pause-screen');
    this.pauseTitle = document.getElementById('pause-title');
    this.pauseMain = document.getElementById('pause-main');
    this.pauseConfirm = document.getElementById('pause-confirm');
    this.resumeBtn = document.getElementById('resume-btn');
    this.pauseRestartBtn = document.getElementById('pause-restart-btn');
    this.pauseExitBtn = document.getElementById('pause-exit-btn');
    this.exitConfirmYes = document.getElementById('exit-confirm-yes');
    this.exitConfirmNo = document.getElementById('exit-confirm-no');

    this.gameoverScreen = document.getElementById('gameover-screen');
    this.gameoverPanel = document.getElementById('gameover-panel');
    this.gameoverMode = document.getElementById('gameover-mode');
    this.overScoreEl = document.getElementById('over-score');
    this.overBestLine = document.getElementById('over-best-line');
    this.overEscapeLine = document.getElementById('over-escape-line');
    this.newBestPill = document.getElementById('new-best-pill');
    this.gameoverConfetti = document.getElementById('gameover-confetti');
    this.overPerfectsEl = document.getElementById('over-perfects');
    this.overMaxComboEl = document.getElementById('over-max-combo');
    this.top5List = document.getElementById('top5-list');
    this.gameoverActions = document.getElementById('gameover-actions');
    this.restartBtn = document.getElementById('restart-btn');
    this.shareBtn = document.getElementById('share-btn');
    this.shareBtnLabel = document.getElementById('share-btn-label');
    this.gameoverMenuBtn = document.getElementById('gameover-menu-btn');

    this.muteBtn = document.getElementById('mute-btn');
    this.volumeBar = document.getElementById('volume-bar');
    this.volumeSlider = document.getElementById('volume-slider');
    this.iconSoundOn = document.getElementById('icon-sound-on');
    this.iconSoundOff = document.getElementById('icon-sound-off');

    this.prevLives = null;
    this.prevScore = 0;

    this.gameoverAnimRaf = null;
    this.gameoverAnimating = false;
    this.gameoverUnlockPending = false;
    this.gameoverTargetScore = 0;
    this.gameoverIsNewBest = false;
    this.gameoverStamped = false;
    this.gameoverActionsShown = false;

    const stopProp = (e) => e.stopPropagation();

    this.muteBtn.addEventListener('pointerdown', stopProp);
    this.muteBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const muted = onToggleMute();
      this.setMuted(muted);
      this.muteBtn.blur();
    });

    if (this.volumeBar) {
      this.volumeBar.addEventListener('pointerdown', stopProp);
      this.volumeBar.addEventListener('click', stopProp);
    }

    if (this.volumeSlider) {
      this.volumeSlider.addEventListener('pointerdown', stopProp);
      this.volumeSlider.addEventListener('click', stopProp);
      this.volumeSlider.addEventListener('input', (e) => {
        e.stopPropagation();
        if (!onChangeVolume) return;
        const pct = Number(this.volumeSlider.value);
        const res = onChangeVolume(pct / 100);
        if (res) {
          this.setVolume(res.volume, res.muted);
        }
      });
      this.volumeSlider.addEventListener('change', (e) => {
        e.stopPropagation();
        this.volumeSlider.blur();
      });
    }

    if (this.pauseBtn) {
      this.pauseBtn.addEventListener('pointerdown', stopProp);
      this.pauseBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (onPause) onPause();
        this.pauseBtn.blur();
      });
    }

    if (this.resumeBtn) {
      this.resumeBtn.addEventListener('pointerdown', stopProp);
      this.resumeBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (onResume) onResume();
      });
    }

    if (this.pauseRestartBtn) {
      this.pauseRestartBtn.addEventListener('pointerdown', stopProp);
      this.pauseRestartBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        onRestart();
      });
    }

    if (this.pauseExitBtn) {
      this.pauseExitBtn.addEventListener('pointerdown', stopProp);
      this.pauseExitBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.showExitConfirm(true);
      });
    }

    if (this.exitConfirmNo) {
      this.exitConfirmNo.addEventListener('pointerdown', stopProp);
      this.exitConfirmNo.addEventListener('click', (e) => {
        e.stopPropagation();
        this.showExitConfirm(false);
      });
    }

    if (this.exitConfirmYes) {
      this.exitConfirmYes.addEventListener('pointerdown', stopProp);
      this.exitConfirmYes.addEventListener('click', (e) => {
        e.stopPropagation();
        if (onExitToMenu) onExitToMenu();
      });
    }

    if (this.startTitleWrap) {
      this.startTitleWrap.addEventListener('pointerdown', stopProp);
      this.startTitleWrap.addEventListener('click', (e) => {
        e.stopPropagation();
        if (onTitleTap) onTitleTap();
      });
    }

    for (const btn of this.diffButtons) {
      btn.addEventListener('pointerdown', stopProp);
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const diff = btn.dataset.diff;
        this.setActiveDifficulty(diff);
        onSelectDifficulty(diff);
        btn.blur();
      });
    }

    if (this.dailyBtn) {
      this.dailyBtn.addEventListener('pointerdown', stopProp);
      this.dailyBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const enabled = onToggleDaily();
        this.setDailyMode(enabled);
        this.dailyBtn.blur();
      });
    }

    if (this.tapScreen) {
      this.tapScreen.addEventListener('pointerdown', (e) => {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        e.stopPropagation();
        if (onBegin) onBegin();
      });
      this.tapScreen.addEventListener('click', (e) => {
        e.stopPropagation();
        if (onBegin) onBegin();
      });
    }

    if (this.tapBeginBtn) {
      this.tapBeginBtn.addEventListener('pointerdown', (e) => {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        e.stopPropagation();
        if (onBegin) onBegin();
      });
      this.tapBeginBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (onBegin) onBegin();
      });
    }

    this.startBtn.addEventListener('pointerdown', stopProp);
    this.startBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      onStart();
    });

    if (this.gameoverScreen) {
      this.gameoverScreen.addEventListener('pointerdown', (e) => {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        if (this.gameoverAnimating) {
          e.stopPropagation();
          this.skipGameOverAnimation(true);
        }
      });
      const releaseUnlock = () => {
        if (this.gameoverUnlockPending) {
          this.unlockGameOverActionsSoon();
        }
      };
      this.gameoverScreen.addEventListener('pointerup', releaseUnlock);
      this.gameoverScreen.addEventListener('pointercancel', releaseUnlock);
    }

    this.restartBtn.addEventListener('pointerdown', stopProp);
    this.restartBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (this.gameoverAnimating || this.gameoverUnlockPending) return;
      onRestart();
    });

    if (this.shareBtn) {
      this.shareBtn.addEventListener('pointerdown', stopProp);
      this.shareBtn.addEventListener('click', async (e) => {
        e.stopPropagation();
        if (this.gameoverAnimating || this.gameoverUnlockPending || !onShare) return;
        const status = await onShare();
        if (status === 'copied') {
          this.setShareLabel('Copied!');
          window.setTimeout(() => {
            this.setShareLabel('Share');
          }, 1800);
        }
      });
    }

    if (this.gameoverMenuBtn) {
      this.gameoverMenuBtn.addEventListener('pointerdown', stopProp);
      this.gameoverMenuBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (this.gameoverAnimating || this.gameoverUnlockPending) return;
        const menuFn = onMenu || onExitToMenu;
        if (menuFn) menuFn();
      });
    }

    if (this.skipBtn) {
      this.skipBtn.addEventListener('pointerdown', stopProp);
      this.skipBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (onSkipOpening) onSkipOpening();
      });
    }
  }

  setShareLabel(text) {
    if (this.shareBtnLabel) {
      this.shareBtnLabel.textContent = text;
    } else if (this.shareBtn) {
      this.shareBtn.textContent = text;
    }
  }

  setActiveDifficulty(diffKey) {
    for (const btn of this.diffButtons) {
      btn.classList.toggle('active', btn.dataset.diff === diffKey);
    }
  }

  setDailyMode(enabled) {
    if (!this.dailyBtn) return;
    this.dailyBtn.classList.toggle('active', enabled);
    this.dailyBtn.textContent = enabled ? 'Daily challenge: On' : 'Daily challenge: Off';
  }

  setMuted(muted) {
    const isMuted = Boolean(muted);
    this.iconSoundOn.style.display = isMuted ? 'none' : 'block';
    this.iconSoundOff.style.display = isMuted ? 'block' : 'none';
    if (this.muteBtn) {
      this.muteBtn.setAttribute('aria-pressed', isMuted ? 'true' : 'false');
      this.muteBtn.setAttribute('aria-label', isMuted ? 'Unmute sound' : 'Mute sound');
    }
  }

  setVolume(volume, muted = false) {
    const clamped = Math.max(0, Math.min(1, Number(volume) || 0));
    const displayPct = muted ? 0 : Math.round(clamped * 100);
    if (this.volumeBar && this.volumeBar.style && typeof this.volumeBar.style.setProperty === 'function') {
      this.volumeBar.style.setProperty('--vol-pct', `${displayPct}%`);
    }
    if (this.volumeSlider) {
      this.volumeSlider.value = String(displayPct);
      this.volumeSlider.setAttribute('aria-valuetext', `${displayPct}%`);
      this.volumeSlider.title = `Volume: ${displayPct}%`;
    }
  }

  setFrost(intensity) {
    if (!this.frostOverlay) return;
    this.frostOverlay.style.opacity = String(Math.max(0, Math.min(1, intensity)));
  }

  setChristmasBanner(visible) {
    if (!this.xmasBanner) return;
    this.xmasBanner.classList.toggle('hidden', !visible);
  }

  playSnowWipe(reducedMotion = false) {
    if (!this.snowWipe || reducedMotion) return;
    this.snowWipe.classList.remove('active');
    void this.snowWipe.offsetWidth;
    this.snowWipe.classList.add('active');
  }

  updateLives(lives, maxLives) {
    const lostIndex = this.prevLives !== null && lives < this.prevLives ? lives : -1;
    this.prevLives = lives;

    this.livesRow.innerHTML = '';
    for (let i = 0; i < maxLives; i++) {
      const wrap = document.createElement('div');
      wrap.className = i === lostIndex ? 'life-heart-wrap breaking' : 'life-heart-wrap';

      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('viewBox', '0 0 24 24');
      svg.setAttribute('class', i < lives ? 'life-heart' : 'life-heart lost');

      const body = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      body.setAttribute(
        'd',
        'M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z'
      );
      body.setAttribute('fill', '#C62336');
      body.setAttribute('stroke', '#F3F7FF');
      body.setAttribute('stroke-width', '1.8');

      // Candy glossy highlight
      const shine = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      shine.setAttribute('d', 'M7.2 6.2c-1.4.3-2.3 1.4-2.4 2.8');
      shine.setAttribute('fill', 'none');
      shine.setAttribute('stroke', '#F3F7FF');
      shine.setAttribute('stroke-width', '1.6');
      shine.setAttribute('stroke-linecap', 'round');

      svg.append(body, shine);
      wrap.appendChild(svg);
      this.livesRow.appendChild(wrap);
    }
  }

  hideAllOverlays() {
    this.stopGameOverAnimation();
    if (this.tapScreen) this.tapScreen.classList.add('hidden');
    if (this.skipBtn) this.skipBtn.classList.add('hidden');
    if (this.pauseBtn) this.pauseBtn.classList.add('hidden');
    if (this.pauseScreen) this.pauseScreen.classList.add('hidden');
    if (this.kingBar) this.kingBar.classList.add('hidden');
    this.startScreen.classList.add('hidden');
    this.gameoverScreen.classList.add('hidden');
    this.gameoverScreen.classList.remove('animating');
    this.scoreCenter.classList.add('hidden');
    this.bestTag.classList.add('hidden');
    this.livesRow.classList.add('hidden');
    this.holdHint.classList.add('hidden');
  }

  showTapToBegin() {
    this.setFrost(0);
    this.hideAllOverlays();
    if (this.tapScreen) this.tapScreen.classList.remove('hidden');
  }

  showOpening() {
    this.setFrost(0);
    this.hideAllOverlays();
    if (this.skipBtn) this.skipBtn.classList.remove('hidden');
  }

  showStart(bestScore, diffKey = 'easy', isDaily = false) {
    this.setFrost(0);
    this.hideAllOverlays();
    this.setActiveDifficulty(diffKey);
    this.setDailyMode(isDaily);
    this.bestEl.textContent = String(bestScore);
    this.startScreen.classList.remove('hidden');
  }

  showPlaying(score, bestScore, lives, maxLives, diffLabel = 'Easy', isDaily = false) {
    this.prevLives = lives;
    this.prevScore = score;
    this.hideAllOverlays();
    if (this.pauseBtn) this.pauseBtn.classList.remove('hidden');
    this.scoreCenter.classList.remove('hidden');
    this.bestTag.classList.remove('hidden');
    this.livesRow.classList.remove('hidden');
    this.holdHint.classList.remove('hidden');
    if (this.diffEl) {
      this.diffEl.textContent = isDaily ? `${diffLabel} • Daily` : diffLabel;
    }
    this.updateScore(score, bestScore, 0);
    this.updateLives(lives, maxLives);
  }

  updateKingDistance(roofsBehind, stunLeft = 0, visible = true) {
    if (!this.kingBar) return;
    this.kingBar.classList.toggle('hidden', !visible);
    if (!visible) return;

    const clampedDist = Math.max(0, Math.min(2, roofsBehind));
    const pct = Math.round((clampedDist / 2) * 100);
    if (this.kingBarFill) {
      this.kingBarFill.style.width = `${Math.max(12, pct)}%`;
    }
    this.kingBar.classList.toggle('stunned', stunLeft > 0);
    this.kingBar.classList.toggle('close', stunLeft <= 0 && clampedDist <= 1);
    if (this.kingBarLabel) {
      if (stunLeft > 0) {
        this.kingBarLabel.textContent = `King stunned ${stunLeft.toFixed(1)}s`;
      } else if (clampedDist === 0) {
        this.kingBarLabel.textContent = 'Snow King: On roof!';
      } else if (clampedDist === 1) {
        this.kingBarLabel.textContent = 'Snow King: 1 roof';
      } else {
        this.kingBarLabel.textContent = `Snow King: ${clampedDist} roofs`;
      }
    }
  }

  showPause() {
    this.showExitConfirm(false);
    if (this.pauseScreen) this.pauseScreen.classList.remove('hidden');
  }

  hidePause() {
    if (this.pauseScreen) this.pauseScreen.classList.add('hidden');
  }

  showExitConfirm(show) {
    if (!this.pauseMain || !this.pauseConfirm || !this.pauseTitle) return;
    this.pauseMain.classList.toggle('hidden', show);
    this.pauseConfirm.classList.toggle('hidden', !show);
    this.pauseTitle.textContent = show ? 'Exit to menu' : 'Paused';
  }

  isConfirmingExit() {
    return this.pauseConfirm && !this.pauseConfirm.classList.contains('hidden');
  }

  hideHoldHint() {
    this.holdHint.classList.add('hidden');
  }

  updateScore(score, bestScore, combo = 0) {
    this.scoreEl.textContent = String(score);
    this.bestEl.textContent = String(bestScore);

    if (score > this.prevScore) {
      this.scoreEl.classList.remove('pop');
      void this.scoreEl.offsetWidth;
      this.scoreEl.classList.add('pop');
    }
    this.prevScore = score;

    if (this.comboCounter) {
      if (combo >= 1) {
        this.comboCounter.textContent = combo > 1 ? `Combo x${combo}` : 'Perfect!';
        this.comboCounter.classList.add('visible');
      } else {
        this.comboCounter.classList.remove('visible');
      }
    }
  }

  showPopup(text, screenPos = null, isMilestone = false) {
    const el = document.createElement('div');
    el.className = isMilestone ? 'floating-popup milestone' : 'floating-popup';
    el.textContent = text;
    if (!isMilestone && screenPos) {
      el.style.left = `${Math.round(screenPos.x)}px`;
      el.style.top = `${Math.round(screenPos.y)}px`;
    }
    this.popupLayer.appendChild(el);
    window.setTimeout(() => {
      el.remove();
    }, 1050);
  }

  spawnGoldConfetti() {
    if (!this.gameoverConfetti) return;
    this.gameoverConfetti.innerHTML = '';
    for (let i = 0; i < CONFETTI_COUNT; i++) {
      const bit = document.createElement('span');
      bit.className = 'confetti-bit';
      const angle = (i / CONFETTI_COUNT) * Math.PI * 2 + (i % 3) * 0.14;
      const dist = 48 + (i % 4) * 26;
      const cx = Math.round(Math.cos(angle) * dist);
      const cy = Math.round(Math.sin(angle) * dist * 0.58 - 12);
      const cr = `${(i % 2 === 0 ? 1 : -1) * (140 + i * 24)}deg`;
      bit.style.setProperty('--cx', `${cx}px`);
      bit.style.setProperty('--cy', `${cy}px`);
      bit.style.setProperty('--cr', cr);
      bit.style.background = CONFETTI_COLORS[i % CONFETTI_COLORS.length];
      this.gameoverConfetti.appendChild(bit);
    }
  }

  clearGoldConfetti() {
    if (this.gameoverConfetti) {
      this.gameoverConfetti.innerHTML = '';
    }
  }

  stopGameOverAnimation() {
    if (
      this.gameoverAnimRaf !== null &&
      typeof window !== 'undefined' &&
      typeof window.cancelAnimationFrame === 'function'
    ) {
      window.cancelAnimationFrame(this.gameoverAnimRaf);
    }
    this.gameoverAnimRaf = null;
    this.gameoverAnimating = false;
    this.gameoverUnlockPending = false;
    this.clearGoldConfetti();
  }

  unlockGameOverActionsSoon() {
    this.gameoverUnlockPending = false;
    if (!this.gameoverActions) return;
    if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
      window.requestAnimationFrame(() => {
        if (!this.gameoverAnimating && !this.gameoverUnlockPending && this.gameoverActions) {
          this.gameoverActions.classList.remove('locked');
        }
      });
    } else {
      this.gameoverActions.classList.remove('locked');
    }
  }

  isGameOverAnimating() {
    return this.gameoverAnimating;
  }

  skipGameOverAnimation(fromPointer = false) {
    if (!this.gameoverAnimating) return;
    if (
      this.gameoverAnimRaf !== null &&
      typeof window !== 'undefined' &&
      typeof window.cancelAnimationFrame === 'function'
    ) {
      window.cancelAnimationFrame(this.gameoverAnimRaf);
    }
    this.gameoverAnimRaf = null;
    this.gameoverAnimating = false;
    this.gameoverScreen.classList.remove('animating');

    this.overScoreEl.textContent = String(this.gameoverTargetScore);
    if (this.gameoverIsNewBest && !this.gameoverStamped) {
      this.gameoverStamped = true;
      this.newBestPill.classList.remove('pre-stamp');
      this.newBestPill.classList.remove('stamping');
    }
    if (this.gameoverActions) {
      this.gameoverActions.classList.remove('pre-pop');
    }

    if (fromPointer) {
      this.gameoverUnlockPending = true;
      if (this.gameoverActions) {
        this.gameoverActions.classList.add('locked');
      }
    } else {
      this.unlockGameOverActionsSoon();
    }
  }

  showGameOver({
    score,
    bestScore,
    isNewBest,
    diffLabel,
    difficultyKey = 'easy',
    isDaily,
    top5 = [],
    currentIndex = -1,
    perfectLandings = 0,
    maxCombo = 0,
    bestEscape = 0,
    isAntigravity = false,
    reducedMotion = false,
  }) {
    this.stopGameOverAnimation();

    // Hide all in-game HUD items behind the card cleanly
    if (this.pauseBtn) this.pauseBtn.classList.add('hidden');
    if (this.pauseScreen) this.pauseScreen.classList.add('hidden');
    if (this.kingBar) this.kingBar.classList.add('hidden');
    this.scoreCenter.classList.add('hidden');
    this.bestTag.classList.add('hidden');
    this.livesRow.classList.add('hidden');
    this.holdHint.classList.add('hidden');

    if (this.gameoverMode) {
      if (isAntigravity) {
        this.gameoverMode.textContent = `${diffLabel} • Antigravity`;
      } else {
        this.gameoverMode.textContent = isDaily ? `${diffLabel} • Daily challenge` : diffLabel;
      }
    }

    if (this.overEscapeLine) {
      if (difficultyKey === 'impossible') {
        const unit = bestEscape === 1 ? 'roof' : 'roofs';
        this.overEscapeLine.textContent = `Longest escape: ${bestEscape} ${unit}`;
        this.overEscapeLine.classList.remove('hidden');
      } else {
        this.overEscapeLine.classList.add('hidden');
      }
    }

    if (this.overPerfectsEl) {
      this.overPerfectsEl.textContent = String(perfectLandings);
    }
    if (this.overMaxComboEl) {
      this.overMaxComboEl.textContent = String(maxCombo);
    }

    if (isNewBest) {
      this.newBestPill.classList.remove('hidden');
      if (this.overBestLine) this.overBestLine.classList.add('hidden');
    } else {
      this.newBestPill.classList.add('hidden');
      if (this.overBestLine) {
        this.overBestLine.textContent = isAntigravity
          ? 'Antigravity (not saved)'
          : `Best ${bestScore} on ${diffLabel}`;
        this.overBestLine.classList.remove('hidden');
      }
    }

    if (this.top5List) {
      this.top5List.innerHTML = '';
      if (top5.length === 0) {
        this.top5List.classList.add('hidden');
      } else {
        this.top5List.classList.remove('hidden');
        for (let i = 0; i < top5.length; i++) {
          const entry = top5[i];
          const cell = document.createElement('div');
          cell.className = i === currentIndex ? 'top5-cell current' : 'top5-cell';
          const rank = document.createElement('span');
          rank.className = 'top5-rank';
          rank.textContent = `#${i + 1}`;
          const val = document.createElement('span');
          val.className = 'top5-val';
          val.textContent = String(entry.score);
          cell.append(rank, val);
          this.top5List.appendChild(cell);
        }
      }
    }

    this.setShareLabel('Share');
    this.gameoverTargetScore = score;
    this.gameoverIsNewBest = Boolean(isNewBest);
    this.gameoverStamped = false;
    this.gameoverActionsShown = false;

    const canAnimate =
      !reducedMotion &&
      typeof window !== 'undefined' &&
      typeof window.requestAnimationFrame === 'function' &&
      typeof performance !== 'undefined';

    if (!canAnimate) {
      this.overScoreEl.textContent = String(score);
      this.newBestPill.classList.remove('pre-stamp', 'stamping');
      if (this.gameoverActions) {
        this.gameoverActions.classList.remove('pre-pop', 'locked');
      }
      this.gameoverScreen.classList.remove('animating', 'hidden');
      return;
    }

    this.overScoreEl.textContent = '0';
    if (this.gameoverIsNewBest) {
      this.newBestPill.classList.remove('stamping');
      this.newBestPill.classList.add('pre-stamp');
    }
    if (this.gameoverActions) {
      this.gameoverActions.classList.add('pre-pop', 'locked');
    }

    this.gameoverAnimating = true;
    this.gameoverScreen.classList.remove('hidden', 'animating');
    void this.gameoverScreen.offsetWidth;
    this.gameoverScreen.classList.add('animating');

    const startTime = performance.now();
    const step = (now) => {
      if (!this.gameoverAnimating) return;
      const elapsed = now - startTime;

      const countT = Math.max(
        0,
        Math.min(1, (elapsed - COUNT_START_MS) / (COUNT_END_MS - COUNT_START_MS))
      );
      const eased = 1 - Math.pow(1 - countT, 3);
      this.overScoreEl.textContent = String(Math.round(score * eased));

      if (this.gameoverIsNewBest && !this.gameoverStamped && elapsed >= RIBBON_STAMP_MS) {
        this.gameoverStamped = true;
        this.newBestPill.classList.remove('pre-stamp');
        this.newBestPill.classList.add('stamping');
        this.spawnGoldConfetti();
      }

      if (!this.gameoverActionsShown && elapsed >= ACTIONS_POP_MS) {
        this.gameoverActionsShown = true;
        if (this.gameoverActions) {
          this.gameoverActions.classList.remove('pre-pop');
        }
      }

      if (elapsed >= SEQUENCE_TOTAL_MS) {
        this.overScoreEl.textContent = String(score);
        this.gameoverAnimating = false;
        this.gameoverAnimRaf = null;
        this.gameoverScreen.classList.remove('animating');
        if (this.gameoverActions) {
          this.gameoverActions.classList.remove('pre-pop', 'locked');
        }
        return;
      }

      this.gameoverAnimRaf = window.requestAnimationFrame(step);
    };

    this.gameoverAnimRaf = window.requestAnimationFrame(step);
  }
}
