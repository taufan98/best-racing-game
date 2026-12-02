// The race itself: car physics, laps, collisions, boost pads, oil slicks and
// particles — no drawing and no browser in here, so a whole race can be
// simulated headlessly for the screenshots and plays the same in the browser.
import { BOOST_PADS, CAR, DRIVERS, LAPS, OIL_SLICKS, STEP, TRACK_HALF_WIDTH } from './config.js';
import { CENTRELINE, GATES, gridPose, nearestOnTrack, pointAhead } from './track.js';
import { driveAI } from './opponents.js';
import { mulberry32 } from './random.js';

export const EVENT_LAP = 1;
export const EVENT_FINISH = 2;
export const EVENT_HIT = 4;
export const EVENT_BOOST = 8;
export const EVENT_OIL = 16;
export const EVENT_COUNTDOWN = 32;

const PARTICLE_MAX = 420;
const SKID_MAX = 420;

function makeCar(driver, slot) {
  const pose = gridPose(slot);
  return {
    name: driver.name,
    color: driver.color,
    dark: driver.dark,
    stripe: driver.stripe,
    topSpeed: driver.topSpeed,
    skill: driver.skill,
    offset: driver.offset,
    isPlayer: slot === 0,
    x: pose.x,
    y: pose.y,
    heading: pose.heading,
    vx: 0,
    vy: 0,
    index: 0,
    progress: 0,
    total: 0,
    lastRaw: 0,
    lap: 1,
    nextGate: 0,
    lapStart: 0,
    lapTimes: [],
    finished: false,
    finishTime: 0,
    spin: 0,
    spinDir: 1,
    boost: 0,
    boostCooldown: 0,
    oilCooldown: 0,
    offTrack: false,
    position: slot + 1,
    slide: 0,
  };
}

/** Advance one car one fixed step under `control` ({ up, down, steer, drift }). */
export function driveCar(car, control, dt) {
  const forwardX = Math.cos(car.heading);
  const forwardY = Math.sin(car.heading);
  // Split velocity into forward and lateral parts; the lateral part is what
  // grip kills, so a drift (low grip) lets the tail hang out.
  let forwardSpeed = car.vx * forwardX + car.vy * forwardY;
  let lateralSpeed = -car.vx * forwardY + car.vy * forwardX;
  const grip = control.drift ? CAR.driftGrip : CAR.grip;
  lateralSpeed *= Math.exp(-grip * dt);

  const maxSpeed = car.boost > 0 ? CAR.boostMaxSpeed : car.topSpeed;
  const cap = car.offTrack ? Math.min(maxSpeed, CAR.grassMaxSpeed) : maxSpeed;
  if (control.up && car.spin <= 0) {
    forwardSpeed += (car.boost > 0 ? CAR.accel * 1.9 : CAR.accel) * dt;
  }
  if (control.down) {
    if (forwardSpeed > 30) forwardSpeed -= CAR.brake * dt;
    else forwardSpeed = Math.max(-CAR.reverseMax, forwardSpeed - CAR.accel * 0.7 * dt);
  }
  // Drag and rolling resistance, then the cap.
  forwardSpeed -= forwardSpeed * CAR.drag * dt;
  forwardSpeed -= Math.sign(forwardSpeed) * Math.min(Math.abs(forwardSpeed), CAR.rolling * dt);
  if (forwardSpeed > cap) forwardSpeed = Math.max(cap, forwardSpeed - 500 * dt);
  if (forwardSpeed < -CAR.reverseMax) forwardSpeed = -CAR.reverseMax;

  // Steering bites harder the faster the car goes, and harder still mid-drift.
  const steer = control.steer ?? ((control.right ? 1 : 0) - (control.left ? 1 : 0));
  const bite = Math.max(-1, Math.min(1, forwardSpeed / 170));
  const rate = CAR.steerRate * (control.drift ? CAR.driftSteer : 1) * bite;
  car.heading += steer * rate * dt;
  if (car.spin > 0) {
    car.spin -= dt;
    car.heading += car.spinDir * 9.5 * dt;
  }

  const nx = Math.cos(car.heading);
  const ny = Math.sin(car.heading);
  car.vx = nx * forwardSpeed - ny * lateralSpeed;
  car.vy = ny * forwardSpeed + nx * lateralSpeed;
  car.x += car.vx * dt;
  car.y += car.vy * dt;
  // The rendered slide: how far the body points away from where it travels.
  const travel = Math.atan2(car.vy, car.vx);
  let slide = travel - car.heading;
  while (slide > Math.PI) slide -= 2 * Math.PI;
  while (slide < -Math.PI) slide += 2 * Math.PI;
  car.slide = Math.hypot(car.vx, car.vy) > 60 ? slide : 0;
  return { forwardSpeed, lateralSpeed, speed: Math.hypot(car.vx, car.vy) };
}

export function createWorld() {
  const state = {
    cars: [],
    particles: [],
    skids: [],
    time: 0,
    countdown: 0,
    countdownStep: -1,
    running: false,
    over: false,
    overAt: 0,
    seed: 1,
    random: mulberry32(1),
  };

  function reset(seed) {
    state.seed = seed;
    state.random = mulberry32(seed);
    state.cars = DRIVERS.map((driver, slot) => makeCar(driver, slot));
    state.particles = [];
    state.skids = [];
    state.time = 0;
    state.countdown = 3.6;
    state.countdownStep = -1;
    state.running = false;
    state.over = false;
    state.overAt = 0;
  }

  function spawnParticle(x, y, vx, vy, life, size, color) {
    if (state.particles.length >= PARTICLE_MAX) state.particles.shift();
    state.particles.push({ x, y, vx, vy, life, maxLife: life, size, color });
  }

  function addSkid(x1, y1, x2, y2) {
    if (state.skids.length >= SKID_MAX) state.skids.shift();
    state.skids.push({ x1, y1, x2, y2, life: 6 });
  }

  /** A car's unwrapped progress, lap gates and lap times, from its position. */
  function updateProgress(car) {
    const near = nearestOnTrack(car.x, car.y, car.index);
    car.index = near.index;
    car.progress = near.progress;
    car.offTrack = near.dist > TRACK_HALF_WIDTH + 8;
    let raw = near.progress * CENTRELINE.total;
    let delta = raw - car.lastRaw;
    if (delta < -CENTRELINE.total / 2) delta += CENTRELINE.total;
    if (delta > CENTRELINE.total / 2) delta -= CENTRELINE.total;
    car.lastRaw = raw;
    car.total += delta;
    return near;
  }

  function checkGates(car) {
    if (car.finished) return 0;
    const lapBase = (car.lap - 1) * CENTRELINE.total;
    let events = 0;
    // A lap counts only after all three gates in order: cutting the infield
    // moves the car but never the gates.
    while (car.nextGate < GATES.length && car.total >= lapBase + GATES[car.nextGate] * CENTRELINE.total) {
      car.nextGate += 1;
    }
    if (car.nextGate === GATES.length && car.total >= lapBase + CENTRELINE.total) {
      const lapTime = state.time - car.lapStart;
      car.lapTimes.push(lapTime);
      car.lapStart = state.time;
      car.lap += 1;
      car.nextGate = 0;
      // Only the player's lap and finish ring the UI: a rival crossing the
      // line first must not end the player's race.
      if (car.isPlayer) events |= EVENT_LAP;
      if (car.lap > LAPS) {
        car.finished = true;
        car.finishTime = state.time;
        if (car.isPlayer) events |= EVENT_FINISH;
      }
    }
    return events;
  }

  function checkPads(car) {
    let events = 0;
    if (car.boostCooldown > 0) car.boostCooldown -= STEP;
    if (car.oilCooldown > 0) car.oilCooldown -= STEP;
    for (const pad of BOOST_PADS) {
      if (car.boostCooldown > 0) continue;
      const at = pointAhead(pad.at, 0);
      const nx = -Math.sin(at.heading);
      const ny = Math.cos(at.heading);
      const px = at.x + nx * pad.lateral;
      const py = at.y + ny * pad.lateral;
      if (Math.hypot(car.x - px, car.y - py) < 36) {
        car.boost = 1.15;
        car.boostCooldown = 2.5;
        events |= EVENT_BOOST;
      }
    }
    for (const slick of OIL_SLICKS) {
      if (car.oilCooldown <= 0 || car.spin > 0) continue;
      const at = pointAhead(slick.at, 0);
      const nx = -Math.sin(at.heading);
      const ny = Math.cos(at.heading);
      const px = at.x + nx * slick.lateral;
      const py = at.y + ny * slick.lateral;
      if (Math.hypot(car.x - px, car.y - py) < 26) {
        car.spin = 0.85;
        car.spinDir = car.isPlayer ? 1 : -1;
        car.oilCooldown = 4;
        events |= EVENT_OIL;
      }
    }
    return events;
  }

  function collideCars() {
    let hit = false;
    for (let i = 0; i < state.cars.length; i += 1) {
      for (let j = i + 1; j < state.cars.length; j += 1) {
        const a = state.cars[i];
        const b = state.cars[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy);
        const min = CAR.radius * 2 - 4;
        if (dist === 0 || dist >= min) continue;
        const nx = dx / dist;
        const ny = dy / dist;
        const push = (min - dist) / 2;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
        // Trade a little speed along the impact line, both ways.
        const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
        if (rel < 0) {
          const imp = -rel * 0.45;
          a.vx -= nx * imp;
          a.vy -= ny * imp;
          b.vx += nx * imp;
          b.vy += ny * imp;
          hit = true;
          spawnParticle((a.x + b.x) / 2, (a.y + b.y) / 2, -ny * 40, nx * 40, 0.4, 3, '#ffd76a');
          spawnParticle((a.x + b.x) / 2, (a.y + b.y) / 2, ny * 40, -nx * 40, 0.4, 3, '#ffd76a');
        }
      }
    }
    return hit;
  }

  function rankCars() {
    const order = [...state.cars].sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.total - a.total;
    });
    order.forEach((car, i) => { car.position = i + 1; });
  }

  function exhaust(car, speed, control) {
    const backX = car.x - Math.cos(car.heading) * 18;
    const backY = car.y - Math.sin(car.heading) * 18;
    if (car.boost > 0) {
      spawnParticle(backX, backY, -Math.cos(car.heading) * 60 + (state.random() - 0.5) * 40, -Math.sin(car.heading) * 60 + (state.random() - 0.5) * 40, 0.35, 5, '#37e0ff');
      spawnParticle(backX, backY, -Math.cos(car.heading) * 40, -Math.sin(car.heading) * 40, 0.3, 4, '#ff9d2e');
    } else if (speed > 200 && state.random() < 0.5) {
      spawnParticle(backX, backY, -car.vx * 0.08, -car.vy * 0.08, 0.5, 2.5, 'rgba(255,255,255,0.5)');
    }
    if (car.offTrack && speed > 120 && state.random() < 0.7) {
      spawnParticle(car.x, car.y, (state.random() - 0.5) * 30, (state.random() - 0.5) * 30 - 12, 0.7, 5, 'rgba(160,120,70,0.55)');
    }
    if (control.drift && speed > 200) {
      const wx = car.x - Math.cos(car.heading) * 12;
      const wy = car.y - Math.sin(car.heading) * 12;
      spawnParticle(wx, wy, (state.random() - 0.5) * 24, (state.random() - 0.5) * 24, 0.8, 6, 'rgba(230,230,230,0.5)');
      addSkid(wx - car.vy * 0.02, wy + car.vx * 0.02, wx, wy);
    }
  }

  /**
   * One fixed step. `input` is the player's control object; the rivals drive
   * themselves. Returns event flags for the caller (lap, finish, hit, ...).
   * During the countdown the cars hold still and only the clock runs.
   */
  function step(dt, input) {
    let events = 0;
    if (!state.running) {
      state.countdown -= dt;
      const stepNow = state.countdown > 2.6 ? 3 : state.countdown > 1.6 ? 2 : state.countdown > 0.6 ? 1 : 0;
      if (stepNow !== state.countdownStep) {
        state.countdownStep = stepNow;
        events |= EVENT_COUNTDOWN;
      }
      if (state.countdown <= 0) {
        state.running = true;
        for (const car of state.cars) car.lapStart = 0;
      }
      return events;
    }
    state.time += dt;
    const player = state.cars[0];
    for (const car of state.cars) {
      const control = car.isPlayer ? input : driveAI(car, player.total, dt);
      const { speed } = driveCar(car, control, dt);
      if (car.boost > 0) car.boost -= dt;
      updateProgress(car);
      events |= checkGates(car);
      events |= checkPads(car);
      exhaust(car, speed, control);
    }
    if (collideCars()) events |= EVENT_HIT;
    rankCars();
    // Particles fade; skid marks fade slowly.
    for (let i = state.particles.length - 1; i >= 0; i -= 1) {
      const p = state.particles[i];
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.life <= 0) state.particles.splice(i, 1);
    }
    for (let i = state.skids.length - 1; i >= 0; i -= 1) {
      state.skids[i].life -= dt;
      if (state.skids[i].life <= 0) state.skids.splice(i, 1);
    }
    if (player.finished && !state.over) {
      state.over = true;
      state.overAt = state.time;
    }
    return events;
  }

  function player() {
    return state.cars[0];
  }

  function bestLap() {
    let best = null;
    for (const car of state.cars) {
      for (const t of car.lapTimes) if (best === null || t < best) best = t;
    }
    return best;
  }

  return { state, reset, step, player, bestLap };
}
