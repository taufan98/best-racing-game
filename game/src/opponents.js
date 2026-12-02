// The three rivals: each one steers at a point ahead on the centreline, with
// its own lateral line and its own pace, brakes for sharp corners, and eases
// off when it pulls too far ahead so the field stays close for a whole race.
import { curvatureAhead, pointAhead } from './track.js';
import { angleDifference } from './input.js';

const LOOKAHEAD_BASE = 120;

/**
 * The control object for one AI car this step: { up, down, left, right,
 * drift } in the same shape the player's keyboard gives the world.
 */
export function driveAI(car, playerTotal, dt) {
  const speed = Math.hypot(car.vx, car.vy);
  const lookahead = LOOKAHEAD_BASE + speed * 0.42;
  const target = pointAhead(car.progress, lookahead);
  // Each rival holds its own line through the corner: a fixed lateral offset.
  const nx = -Math.sin(target.heading);
  const ny = Math.cos(target.heading);
  const tx = target.x + nx * car.offset;
  const ty = target.y + ny * car.offset;
  const wanted = Math.atan2(ty - car.y, tx - car.x);
  const steer = Math.max(-1, Math.min(1, angleDifference(car.heading, wanted) * 2.4));

  // Brake for what is coming: the sharper the turn ahead, the slower the
  // corner speed, and a rival never brakes later than its skill allows.
  const turn = Math.abs(curvatureAhead(car.progress, 60, 170));
  const cornerSpeed = 340 - Math.min(200, turn * 380);
  const wantSpeed = Math.min(car.topSpeed, cornerSpeed);

  // Rubber band, kept small: a leader 150 px clear eases off, a trailer
  // 150 px down gets a nudge, so nobody runs away with the race.
  const gapPx = playerTotal - car.total;
  const band = Math.max(-0.07, Math.min(0.07, gapPx / 900));

  const targetSpeed = wantSpeed * (1 + band);
  const control = { up: false, down: false, left: steer < -0.08, right: steer > 0.08, drift: false };
  if (speed < targetSpeed) control.up = true;
  else if (speed > targetSpeed + 60) control.down = true;
  // Drift the hairpin like a show-off when the turn ahead is very sharp.
  if (turn > 0.85 && speed > 190) control.drift = true;
  control.steer = steer;
  return control;
}
