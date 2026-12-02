// The screenshot scenes behind ?shot=title|race|drift|finish. Each one plays
// the real rules forward from a fresh world for a fixed stretch, steered by
// an autopilot that drives the player's car the way the AI does — so every
// frame is what a real race looks like, and the same seed always gives the
// same frame.
import { LAPS, STEP } from './config.js';
import { CENTRELINE } from './track.js';
import { EVENT_FINISH } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { driveAI } from './opponents.js';

const TITLE_SECONDS = 6;
const RACE_SECONDS = 24;
const DRIFT_SECONDS = 17.5;
const FINISH_LIMIT_SECONDS = 600;

/**
 * Drive the player's car like a rival would, and hold the drift through the
 * hairpin (progress ~0.24–0.30) so the drift scene shows real skid marks.
 */
function autopilot(world, car) {
  const control = driveAI(car, world.player().total, STEP);
  const frac = ((car.total % CENTRELINE.total) + CENTRELINE.total) % CENTRELINE.total / CENTRELINE.total;
  if (frac > 0.3 && frac < 0.38 && Math.hypot(car.vx, car.vy) > 150) control.drift = true;
  return control;
}

function runFor(world, seconds, pilot) {
  let events = 0;
  for (let t = 0; t < seconds / STEP; t += 1) {
    const player = world.player();
    events |= world.step(STEP, pilot ? autopilot(world, player) : { up: false, down: false, left: false, right: false, drift: false });
    if (events & EVENT_FINISH) break;
  }
  return events;
}

/**
 * Set `world` to the named scene (title, race, drift or finish; any other
 * name is title) and return the screen to draw over it.
 */
export function stageShot(name, world) {
  if (name === 'race') {
    world.reset(7);
    runFor(world, RACE_SECONDS, true);
    return { screen: SCREEN_PLAY };
  }
  if (name === 'drift') {
    world.reset(7);
    runFor(world, DRIFT_SECONDS, true);
    return { screen: SCREEN_PLAY };
  }
  if (name === 'finish') {
    world.reset(11);
    const events = runFor(world, FINISH_LIMIT_SECONDS, true);
    if (events & EVENT_FINISH || world.player().finished) return { screen: SCREEN_OVER };
    return { screen: SCREEN_PLAY };
  }
  world.reset(7);
  runFor(world, TITLE_SECONDS, true);
  return { screen: SCREEN_TITLE };
}
