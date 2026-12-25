import { Game } from './game.js';

const app = document.getElementById('app');
const game = new Game(app);

let lastTime = performance.now();

function loop(now) {
  const rawDt = (now - lastTime) * 0.001;
  lastTime = now;
  const dt = Math.min(rawDt, 0.05);
  game.update(dt);
  requestAnimationFrame(loop);
}

window.addEventListener('resize', () => game.resize());
window.addEventListener('orientationchange', () => {
  window.setTimeout(() => game.resize(), 80);
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    game.setTabHidden(true);
  } else {
    lastTime = performance.now();
    game.setTabHidden(false);
  }
});

window.addEventListener('pagehide', () => {
  game.setTabHidden(true);
});

requestAnimationFrame(loop);
