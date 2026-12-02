// Everything the eye sees: the ridge, the asphalt, the cars, the HUD and the
// screens — drawn from the world state alone, so a staged screenshot and a
// live race are the same picture.
import { BOOST_PADS, CAR, FIELD, FONT, LAPS, OIL_SLICKS, PALETTE, TRACK_HALF_WIDTH } from './config.js';
import { CENTRELINE, SCENERY, pointAhead } from './track.js';

export const SCREEN_TITLE = 0;
export const SCREEN_COUNTDOWN = 1;
export const SCREEN_PLAY = 2;
export const SCREEN_PAUSE = 3;
export const SCREEN_OVER = 4;

/** mm:ss.t — the race clock and lap times. */
export function formatTime(seconds) {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds)) return '--:--.-';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${String(m).padStart(2, '0')}:${s.toFixed(1).padStart(4, '0')}`;
}

function ordinal(n) {
  if (n === 1) return '1st';
  if (n === 2) return '2nd';
  if (n === 3) return '3rd';
  return `${n}th`;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Centreline samples where the track turns hard — the kerbs live there. */
const KERB_SAMPLES = (() => {
  const out = [];
  const pts = CENTRELINE.points;
  for (let i = 0; i < pts.length; i += 1) {
    const a = CENTRELINE.headings[(i - 6 + pts.length) % pts.length];
    const b = CENTRELINE.headings[(i + 6) % pts.length];
    let diff = b - a;
    while (diff > Math.PI) diff -= 2 * Math.PI;
    while (diff < -Math.PI) diff += 2 * Math.PI;
    if (Math.abs(diff) > 0.16) out.push(i);
  }
  return out;
})();

function drawGrass(ctx) {
  ctx.fillStyle = PALETTE.grass;
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  // Mow stripes, alternating light and dark bands.
  ctx.fillStyle = PALETTE.grassLight;
  for (let y = 0; y < FIELD.height; y += 120) ctx.fillRect(0, y, FIELD.width, 60);
  ctx.fillStyle = PALETTE.grassDark;
  for (let y = 60; y < FIELD.height; y += 120) ctx.fillRect(0, y, FIELD.width, 60);
  // A sandy runoff outside the hairpin.
  ctx.fillStyle = PALETTE.sand;
  ctx.beginPath();
  ctx.ellipse(1090, 300, 66, 92, 0.35, 0, Math.PI * 2);
  ctx.fill();
}

function drawScenery(ctx) {
  // Grandstand above the start straight, with its striped roof.
  const s = SCENERY.stand;
  ctx.fillStyle = PALETTE.stand;
  ctx.fillRect(s.x, s.y, s.w, s.h);
  ctx.fillStyle = PALETTE.standRoof;
  ctx.fillRect(s.x, s.y, s.w, 12);
  ctx.fillStyle = '#ffffff';
  for (let x = s.x + 14; x < s.x + s.w - 10; x += 28) ctx.fillRect(x, s.y + 20, 14, 22);
  // Tyre stacks guarding the hairpin.
  for (const t of SCENERY.tyres) {
    ctx.fillStyle = '#1c1e24';
    ctx.beginPath();
    ctx.arc(t.x, t.y, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3a3d46';
    ctx.beginPath();
    ctx.arc(t.x, t.y, 5, 0, Math.PI * 2);
    ctx.fill();
  }
  // Trees, each a dark ring with a light crown and a soft shadow.
  for (const tree of SCENERY.trees) {
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.beginPath();
    ctx.ellipse(tree.x + 3, tree.y + 4, tree.r, tree.r * 0.7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.treeDark;
    ctx.beginPath();
    ctx.arc(tree.x, tree.y, tree.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.tree;
    ctx.beginPath();
    ctx.arc(tree.x - 2, tree.y - 2, tree.r * 0.62, 0, Math.PI * 2);
    ctx.fill();
  }
}

function traceCentreline(ctx) {
  const pts = CENTRELINE.points;
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i += 1) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
}

function drawTrack(ctx) {
  // Asphalt ribbon.
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  traceCentreline(ctx);
  ctx.strokeStyle = PALETTE.asphalt;
  ctx.lineWidth = TRACK_HALF_WIDTH * 2;
  ctx.stroke();
  // Red/white kerbs on the outside of the hard corners.
  for (const i of KERB_SAMPLES) {
    const p = CENTRELINE.points[i];
    const h = CENTRELINE.headings[i];
    const nx = -Math.sin(h);
    const ny = Math.cos(h);
    const a = CENTRELINE.headings[(i - 6 + CENTRELINE.points.length) % CENTRELINE.points.length];
    const b = CENTRELINE.headings[(i + 6) % CENTRELINE.points.length];
    let diff = b - a;
    while (diff > Math.PI) diff -= 2 * Math.PI;
    while (diff < -Math.PI) diff += 2 * Math.PI;
    const side = diff > 0 ? 1 : -1; // kerb on the outside of the turn
    const ex = p[0] + nx * side * (TRACK_HALF_WIDTH + 4);
    const ey = p[1] + ny * side * (TRACK_HALF_WIDTH + 4);
    ctx.fillStyle = Math.floor(i / 3) % 2 === 0 ? PALETTE.kerbRed : PALETTE.kerbWhite;
    ctx.beginPath();
    ctx.arc(ex, ey, 5, 0, Math.PI * 2);
    ctx.fill();
  }
  // Edge lines and the dashed centre line.
  traceCentreline(ctx);
  ctx.strokeStyle = PALETTE.asphaltEdge;
  ctx.lineWidth = 3;
  ctx.stroke();
  traceCentreline(ctx);
  ctx.strokeStyle = PALETTE.asphalt;
  ctx.lineWidth = TRACK_HALF_WIDTH * 2 - 10;
  ctx.stroke();
  traceCentreline(ctx);
  ctx.strokeStyle = PALETTE.centreLine;
  ctx.lineWidth = 3;
  ctx.setLineDash([18, 22]);
  ctx.stroke();
  ctx.setLineDash([]);
  drawStartLine(ctx);
}

function drawStartLine(ctx) {
  const start = pointAhead(0, 0);
  const nx = -Math.sin(start.heading);
  const ny = Math.cos(start.heading);
  const tx = Math.cos(start.heading);
  const ty = Math.sin(start.heading);
  const cell = 11.5;
  for (let row = -4; row < 4; row += 1) {
    for (let col = 0; col < 2; col += 1) {
      const dark = (row + col) % 2 === 0;
      ctx.fillStyle = dark ? '#14161c' : '#f4f4f4';
      const cx = start.x + nx * row * cell + tx * (col - 0.5) * cell;
      const cy = start.y + ny * row * cell + ty * (col - 0.5) * cell;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(start.heading);
      ctx.fillRect(-cell / 2, -cell / 2, cell, cell);
      ctx.restore();
    }
  }
}

function drawPadsAndSlicks(ctx) {
  for (const pad of BOOST_PADS) {
    const at = pointAhead(pad.at, 0);
    ctx.save();
    ctx.translate(at.x, at.y);
    ctx.rotate(at.heading);
    ctx.fillStyle = 'rgba(55, 224, 255, 0.25)';
    ctx.fillRect(-26, -TRACK_HALF_WIDTH + 6, 52, TRACK_HALF_WIDTH * 2 - 12);
    ctx.fillStyle = PALETTE.boost;
    for (const off of [-14, 0, 14]) {
      ctx.beginPath();
      ctx.moveTo(off - 8, -14);
      ctx.lineTo(off + 8, 0);
      ctx.lineTo(off - 8, 14);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }
  for (const slick of OIL_SLICKS) {
    const at = pointAhead(slick.at, 0);
    const nx = -Math.sin(at.heading);
    const ny = Math.cos(at.heading);
    ctx.fillStyle = PALETTE.oil;
    ctx.beginPath();
    ctx.ellipse(at.x + nx * slick.lateral, at.y + ny * slick.lateral, 24, 15, at.heading, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.beginPath();
    ctx.ellipse(at.x + nx * slick.lateral - 6, at.y + ny * slick.lateral - 4, 8, 4, at.heading, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawSkidsAndParticles(ctx, world) {
  for (const skid of world.state.skids) {
    ctx.strokeStyle = `rgba(20, 20, 24, ${Math.min(0.5, skid.life / 12)})`;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(skid.x1, skid.y1);
    ctx.lineTo(skid.x2, skid.y2);
    ctx.stroke();
  }
  for (const p of world.state.particles) {
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawCar(ctx, car) {
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.heading + (car.slide || 0) * 0.55);
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  roundRect(ctx, -CAR.length / 2 + 2, -CAR.width / 2 + 3, CAR.length, CAR.width, 6);
  ctx.fill();
  // Body.
  ctx.fillStyle = car.color;
  roundRect(ctx, -CAR.length / 2, -CAR.width / 2, CAR.length, CAR.width, 6);
  ctx.fill();
  ctx.strokeStyle = car.dark;
  ctx.lineWidth = 2;
  ctx.stroke();
  // Nose and tail details.
  ctx.fillStyle = car.dark;
  ctx.fillRect(CAR.length / 2 - 6, -CAR.width / 2 + 2, 4, CAR.width - 4);
  // Windshield and roof stripe: the silhouette that tells the cars apart.
  ctx.fillStyle = 'rgba(20, 28, 40, 0.85)';
  roundRect(ctx, -2, -CAR.width / 2 + 3, 9, CAR.width - 6, 3);
  ctx.fill();
  ctx.fillStyle = car.stripe;
  ctx.fillRect(-CAR.length / 2 + 4, -2.5, CAR.length - 16, 5);
  // Boost flame.
  if (car.boost > 0) {
    ctx.fillStyle = '#ff9d2e';
    ctx.beginPath();
    ctx.moveTo(-CAR.length / 2 - 4, -5);
    ctx.lineTo(-CAR.length / 2 - 16, 0);
    ctx.lineTo(-CAR.length / 2 - 4, 5);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
  // Player marker: a small white triangle above the player's car.
  if (car.isPlayer) {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(car.x, car.y - 24);
    ctx.lineTo(car.x - 6, car.y - 33);
    ctx.lineTo(car.x + 6, car.y - 33);
    ctx.closePath();
    ctx.fill();
  }
  // Spin stars when a car is spinning on oil.
  if (car.spin > 0) {
    ctx.fillStyle = '#ffe14d';
    ctx.font = 'bold 16px ' + FONT;
    ctx.textAlign = 'center';
    ctx.fillText('✦', car.x, car.y - 30);
  }
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = PALETTE.panel;
  roundRect(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 1;
  ctx.stroke();
}

function drawHud(ctx, world) {
  const player = world.player();
  const speed = Math.hypot(player.vx, player.vy);
  const kmh = Math.round(speed * 0.55);
  ctx.textBaseline = 'alphabetic';
  // Top-left: lap and position.
  panel(ctx, 16, 14, 210, 64);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = '600 12px ' + FONT;
  ctx.textAlign = 'left';
  ctx.fillText('LAP', 30, 36);
  ctx.fillText('POSITION', 118, 36);
  ctx.fillStyle = PALETTE.text;
  ctx.font = 'bold 26px ' + FONT;
  ctx.fillText(`${Math.min(player.lap, LAPS)}/${LAPS}`, 30, 66);
  ctx.fillStyle = player.position === 1 ? '#ffd76a' : PALETTE.text;
  ctx.fillText(ordinal(player.position), 118, 66);
  // Top-centre: race clock.
  panel(ctx, FIELD.width / 2 - 95, 14, 190, 64);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = '600 12px ' + FONT;
  ctx.textAlign = 'center';
  ctx.fillText('TIME', FIELD.width / 2, 36);
  ctx.fillStyle = PALETTE.text;
  ctx.font = 'bold 26px ' + FONT;
  ctx.fillText(formatTime(world.state.time), FIELD.width / 2, 66);
  // Top-right: best lap.
  const best = world.bestLap();
  panel(ctx, FIELD.width - 226, 14, 210, 64);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = '600 12px ' + FONT;
  ctx.textAlign = 'left';
  ctx.fillText('BEST LAP', FIELD.width - 212, 36);
  ctx.fillStyle = PALETTE.text;
  ctx.font = 'bold 26px ' + FONT;
  ctx.fillText(formatTime(best), FIELD.width - 212, 66);
  // Bottom-right: speed, big enough to read at a glance.
  panel(ctx, FIELD.width - 196, FIELD.height - 92, 180, 78);
  ctx.fillStyle = player.boost > 0 ? PALETTE.boost : PALETTE.text;
  ctx.font = 'bold 44px ' + FONT;
  ctx.textAlign = 'right';
  ctx.fillText(String(kmh), FIELD.width - 66, FIELD.height - 34);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = '600 13px ' + FONT;
  ctx.textAlign = 'left';
  ctx.fillText('km/h', FIELD.width - 58, FIELD.height - 34);
  if (player.boost > 0) {
    ctx.fillStyle = PALETTE.boost;
    ctx.font = 'bold 13px ' + FONT;
    ctx.textAlign = 'center';
    ctx.fillText('BOOST!', FIELD.width - 106, FIELD.height - 100);
  }
  drawMinimap(ctx, world);
}

function drawMinimap(ctx, world) {
  const w = 190;
  const h = 112;
  const x0 = 16;
  const y0 = FIELD.height - h - 14;
  panel(ctx, x0, y0, w, h);
  const sx = (w - 24) / FIELD.width;
  const sy = (h - 24) / FIELD.height;
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  for (let i = 0; i <= CENTRELINE.points.length; i += 4) {
    const p = CENTRELINE.points[i % CENTRELINE.points.length];
    const px = x0 + 12 + p[0] * sx;
    const py = y0 + 12 + p[1] * sy;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.stroke();
  for (const car of world.state.cars) {
    ctx.fillStyle = car.isPlayer ? '#ffffff' : car.color;
    ctx.beginPath();
    ctx.arc(x0 + 12 + car.x * sx, y0 + 12 + car.y * sy, car.isPlayer ? 5 : 4, 0, Math.PI * 2);
    ctx.fill();
    if (car.isPlayer) {
      ctx.strokeStyle = '#ff7a1a';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }
}

function drawTitle(ctx, bestStored) {
  ctx.fillStyle = 'rgba(10, 14, 20, 0.55)';
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffb02e';
  ctx.font = 'bold 84px ' + FONT;
  ctx.fillText('SUNSET RIDGE', FIELD.width / 2, 218);
  ctx.fillStyle = PALETTE.text;
  ctx.font = 'bold 84px ' + FONT;
  ctx.fillText('GRAND PRIX', FIELD.width / 2, 306);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = '600 20px ' + FONT;
  ctx.fillText('Four cars. Three laps. One ridge. Brake late, drift the hairpin, mind the oil.', FIELD.width / 2, 352);
  ctx.fillStyle = PALETTE.text;
  ctx.font = '20px ' + FONT;
  ctx.fillText('↑ / W  accelerate      ↓ / S  brake      ← →  steer      SPACE  drift', FIELD.width / 2, 420);
  ctx.fillText('P  pause      M  sound      R  restart', FIELD.width / 2, 452);
  if (bestStored !== null) {
    ctx.fillStyle = '#ffd76a';
    ctx.font = 'bold 20px ' + FONT;
    ctx.fillText(`Best lap: ${formatTime(bestStored)}`, FIELD.width / 2, 496);
  }
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 26px ' + FONT;
  const blink = Math.floor(Date.now() / 500) % 2 === 0;
  if (blink) ctx.fillText('— PRESS ENTER TO RACE —', FIELD.width / 2, 556);
}

function drawCountdown(ctx, world) {
  const step = world.state.countdownStep;
  const cx = FIELD.width / 2;
  const cy = 300;
  ctx.textAlign = 'center';
  for (let i = 0; i < 3; i += 1) {
    const lit = step <= 3 - i && step >= 0;
    ctx.fillStyle = lit ? '#ff3b30' : 'rgba(255,255,255,0.18)';
    ctx.beginPath();
    ctx.arc(cx - 90 + i * 90, cy, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 3;
    ctx.stroke();
  }
  if (step > 0) {
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 72px ' + FONT;
    ctx.fillText(String(step), cx, cy + 130);
  } else {
    ctx.fillStyle = '#7dff6a';
    ctx.font = 'bold 72px ' + FONT;
    ctx.fillText('GO!', cx, cy + 130);
  }
}

function drawPause(ctx) {
  ctx.fillStyle = 'rgba(10, 14, 20, 0.6)';
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.text;
  ctx.font = 'bold 56px ' + FONT;
  ctx.fillText('PAUSED', FIELD.width / 2, 330);
  ctx.font = '20px ' + FONT;
  ctx.fillStyle = PALETTE.muted;
  ctx.fillText('P to resume  ·  R to restart', FIELD.width / 2, 380);
}

function drawFinish(ctx, world, bestStored) {
  const player = world.player();
  ctx.fillStyle = 'rgba(10, 14, 20, 0.62)';
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  const order = [...world.state.cars].sort((a, b) => a.position - b.position);
  const w = 560;
  const h = 420;
  const x0 = FIELD.width / 2 - w / 2;
  const y0 = 130;
  panel(ctx, x0, y0, w, h);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd76a';
  ctx.font = 'bold 40px ' + FONT;
  ctx.fillText(player.position === 1 ? '🏆 YOU WIN!' : `FINISH — ${ordinal(player.position)}`, FIELD.width / 2, y0 + 58);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = '16px ' + FONT;
  ctx.fillText(`Race time ${formatTime(player.finishTime || world.state.time)}`, FIELD.width / 2, y0 + 88);
  ctx.textAlign = 'left';
  ctx.font = 'bold 20px ' + FONT;
  let y = y0 + 132;
  ctx.fillStyle = PALETTE.muted;
  ctx.fillText('POS', x0 + 28, y);
  ctx.fillText('DRIVER', x0 + 96, y);
  ctx.fillText('TIME', x0 + 300, y);
  ctx.fillText('BEST LAP', x0 + 420, y);
  y += 16;
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.beginPath();
  ctx.moveTo(x0 + 20, y);
  ctx.lineTo(x0 + w - 20, y);
  ctx.stroke();
  y += 34;
  for (const car of order) {
    ctx.fillStyle = car.isPlayer ? '#ffffff' : PALETTE.text;
    ctx.font = (car.isPlayer ? 'bold ' : '') + '20px ' + FONT;
    ctx.fillText(ordinal(car.position), x0 + 28, y);
    ctx.fillStyle = car.color;
    ctx.fillRect(x0 + 76, y - 14, 12, 12);
    ctx.fillStyle = car.isPlayer ? '#ffffff' : PALETTE.text;
    ctx.fillText(car.name, x0 + 96, y);
    ctx.fillText(car.finished ? formatTime(car.finishTime) : `Lap ${Math.min(car.lap, LAPS)}`, x0 + 300, y);
    const best = car.lapTimes.length > 0 ? Math.min(...car.lapTimes) : null;
    ctx.fillText(formatTime(best), x0 + 420, y);
    y += 34;
  }
  if (bestStored !== null) {
    ctx.fillStyle = '#ffd76a';
    ctx.font = 'bold 17px ' + FONT;
    ctx.textAlign = 'center';
    ctx.fillText(`Your best lap ever: ${formatTime(bestStored)}`, FIELD.width / 2, y0 + h - 52);
  }
  ctx.fillStyle = PALETTE.text;
  ctx.font = 'bold 20px ' + FONT;
  ctx.fillText('R — race again', FIELD.width / 2, y0 + h - 22);
}

/** Draw the whole game for `screen`, from the world state. */
export function render(ctx, world, screen, bestStored) {
  ctx.save();
  drawGrass(ctx);
  drawScenery(ctx);
  drawTrack(ctx);
  drawPadsAndSlicks(ctx);
  drawSkidsAndParticles(ctx, world);
  for (const car of [...world.state.cars].sort((a, b) => (a.isPlayer ? 1 : 0) - (b.isPlayer ? 1 : 0))) drawCar(ctx, car);
  if (screen === SCREEN_TITLE) {
    drawTitle(ctx, bestStored);
  } else if (screen === SCREEN_COUNTDOWN) {
    drawHud(ctx, world);
    drawCountdown(ctx, world);
  } else if (screen === SCREEN_PLAY) {
    drawHud(ctx, world);
  } else if (screen === SCREEN_PAUSE) {
    drawHud(ctx, world);
    drawPause(ctx);
  } else if (screen === SCREEN_OVER) {
    drawHud(ctx, world);
    drawFinish(ctx, world, bestStored);
  }
  ctx.restore();
}
