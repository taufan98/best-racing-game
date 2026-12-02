// Sunset Ridge GP: boot, the fixed-step loop, the screens and the ?shot=
// scenes the screenshots are taken from. The game runs on one canvas scaled
// to the window; the rules live in world.js and never see the browser.
import { BEST_KEY, FIELD, STEP } from './config.js';
import { createWorld, EVENT_COUNTDOWN, EVENT_FINISH, EVENT_HIT, EVENT_LAP } from './world.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { render, SCREEN_COUNTDOWN, SCREEN_OVER, SCREEN_PAUSE, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';
import { driveAI } from './opponents.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const input = createInput();
const audio = createAudio();
const world = createWorld();
// A handle for headless play-tests (read-only state, no network, no eval).
window.__sunsetRidge = { world, getScreen: () => screen, setDemo: (on) => { demoDrive = on; } };

let screen = SCREEN_TITLE;
let bestStored = null;
// Headless play-test hook: when set, the player's car is driven by the same
// AI as the rivals, so a test driver can play a whole race through the real
// rules without faking input.
let demoDrive = false;
try {
  const raw = window.localStorage.getItem(BEST_KEY);
  bestStored = raw === null ? null : Number(raw);
  if (!Number.isFinite(bestStored)) bestStored = null;
} catch {
  bestStored = null;
}

function saveBest() {
  const best = world.bestLap();
  if (best === null) return;
  if (bestStored === null || best < bestStored) {
    bestStored = best;
    try {
      window.localStorage.setItem(BEST_KEY, String(best));
    } catch { /* best lap is a nicety; a blocked store never stops the race */ }
  }
}

/** Fit the 1280x720 field into the window, letterboxed, at device pixels. */
function resize() {
  const scale = Math.min(window.innerWidth / FIELD.width, window.innerHeight / FIELD.height);
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(FIELD.width * scale * dpr);
  canvas.height = Math.round(FIELD.height * scale * dpr);
  canvas.style.width = `${Math.round(FIELD.width * scale)}px`;
  canvas.style.height = `${Math.round(FIELD.height * scale)}px`;
  ctx.setTransform(canvas.width / FIELD.width, 0, 0, canvas.height / FIELD.height, 0, 0);
}

function announce(text) {
  if (statusEl) statusEl.textContent = text;
}

function startRace() {
  world.reset(1 + Math.floor(Math.random() * 100000));
  screen = SCREEN_COUNTDOWN;
  audio.resume();
  announce('Race started. Three laps of Sunset Ridge.');
}

function handleEvents(events) {
  if (events & EVENT_COUNTDOWN) audio.countdownBeep(world.state.countdownStep === 0);
  if (events & EVENT_LAP) {
    audio.lapChime();
    const player = world.player();
    announce(`Lap ${Math.min(player.lap, 3)} of 3. Position ${player.position} of 4.`);
  }
  if (events & EVENT_HIT) audio.thud();
  if (events & EVENT_FINISH) {
    audio.finishFanfare();
    saveBest();
    screen = SCREEN_OVER;
    const player = world.player();
    announce(`Finished ${player.position === 1 ? 'first' : `in position ${player.position}`}. Press R to race again.`);
  }
}

// ---- screenshot scenes: ?shot=title|race|drift|finish&seed=N ----
// A shot draws exactly once and freezes: no loop runs under it, so a
// virtual-time screenshot cannot simulate past the staged frame.
const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
if (shotName !== null) {
  resize();
  const staged = stageShot(shotName, world);
  render(ctx, world, staged.screen, bestStored);
  document.title = `Sunset Ridge GP — ${shotName}`;
} else {
  input.attach();
  resize();
  window.addEventListener('resize', resize);
  render(ctx, world, screen, bestStored);

  let last = performance.now();
  let accumulator = 0;
  let prevEnter = false;
  let prevR = false;
  let prevP = false;
  let prevM = false;

  function frame(now) {
    requestAnimationFrame(frame);
    const elapsed = Math.min(0.25, (now - last) / 1000);
    last = now;
    const enter = input.held('Enter');
    const r = input.held('KeyR');
    const p = input.held('KeyP');
    const m = input.held('KeyM');
    if (enter && !prevEnter && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) startRace();
    if (r && !prevR && screen !== SCREEN_TITLE) startRace();
    if (p && !prevP) {
      if (screen === SCREEN_PLAY) screen = SCREEN_PAUSE;
      else if (screen === SCREEN_PAUSE) screen = SCREEN_PLAY;
    }
    if (m && !prevM) {
      const muted = audio.toggleMute();
      announce(muted ? 'Sound off.' : 'Sound on.');
    }
    prevEnter = enter;
    prevR = r;
    prevP = p;
    prevM = m;

    if (screen === SCREEN_PLAY || screen === SCREEN_COUNTDOWN) {
      accumulator += elapsed;
      while (accumulator >= STEP) {
        accumulator -= STEP;
        const player = world.player();
        const control = demoDrive ? driveAI(player, player.total, STEP) : input.state;
        const events = world.step(STEP, control);
        handleEvents(events);
        if (world.state.running && screen === SCREEN_COUNTDOWN) screen = SCREEN_PLAY;
        if (screen === SCREEN_OVER) break;
      }
      const player = world.player();
      audio.engine(Math.min(1, Math.hypot(player.vx, player.vy) / 330), screen === SCREEN_PLAY);
    } else {
      audio.engine(0, false);
    }
    render(ctx, world, screen, bestStored);
  }
  requestAnimationFrame(frame);
}
