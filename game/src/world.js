// The race itself, with no drawing and no browser in it: the cars, the arcade
// physics, lap and checkpoint counting, the AI rivals, boost pads, collisions
// and particles. step() advances one fixed step and returns what happened as bit
// flags, so the caller can react without the world knowing about screens or sound.
import { BOOST_PADS, CAR, FIELD, LAPS, PLAYER, RIVALS, TRACK_HALF_WIDTH } from './config.js';
import { createTrack } from './track.js';

export const EVENT_LAP = 1;
export const EVENT_FINISH = 2;
export const EVENT_CRASH = 4;
export const EVENT_BOOST = 8;
export const EVENT_OFFTRACK = 16;

const CHECKPOINTS = [0.25, 0.5, 0.75];

function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export function createWorld(random) {
  const track = createTrack();
  const pads = BOOST_PADS.map((pad) => {
    const index = Math.floor(pad.at * track.samples.length);
    const s = track.sampleAt(index);
    return { x: s.x, y: s.y, angle: s.angle, boost: pad.boost, cooldown: 0 };
  });

  const cars = [];
  const playerCar = makeCar(PLAYER.color, PLAYER.name, true, 0);
  cars.push(playerCar);
  RIVALS.forEach((rival, i) => cars.push(makeCar(rival.color, rival.name, false, i + 1)));

  const particles = [];
  for (let i = 0; i < 240; i += 1) {
    particles.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, max: 1, size: 3, color: '#ffffff' });
  }

  const state = {
    cars,
    particles,
    pads,
    lap: 1,
    elapsed: 0,
    raceTime: 0,
    lapStart: 0,
    lapTimes: [],
    bestLap: 0,
    finished: false,
    finishOrder: [],
    countdown: 0,
    message: '',
  };

  function makeCar(color, name, isPlayer, gridSlot) {
    return {
      color,
      name,
      isPlayer,
      gridSlot,
      x: 0,
      y: 0,
      angle: 0,
      speed: 0,
      sample: 0,
      dist: 0,
      lap: 1,
      progress: 0,
      totalProgress: 0,
      nextCheckpoint: 0,
      finished: false,
      finishTime: 0,
      offTrack: false,
      boostTimer: 0,
      padCooldown: 0,
      lateral: (random() - 0.5) * 44,
      skill: 1,
      wobble: random() * Math.PI * 2,
    };
  }

  function reset() {
    state.lap = 1;
    state.elapsed = 0;
    state.raceTime = 0;
    state.lapStart = 0;
    state.lapTimes = [];
    state.bestLap = 0;
    state.finished = false;
    state.finishOrder = [];
    state.countdown = 0;
    state.message = '';
    for (const p of particles) p.active = false;
    for (const pad of pads) pad.cooldown = 0;
    // The grid: two rows of two, just behind the start line, facing down the straight.
    cars.forEach((car, i) => {
      const row = Math.floor(i / 2);
      const col = i % 2;
      const index = (track.startIndex - 26 - row * 30 + track.samples.length) % track.samples.length;
      const s = track.sampleAt(index);
      const nx = Math.cos(s.angle + Math.PI / 2);
      const ny = Math.sin(s.angle + Math.PI / 2);
      const side = col === 0 ? -24 : 24;
      car.x = s.x + nx * side;
      car.y = s.y + ny * side;
      car.angle = s.angle;
      car.speed = 0;
      car.sample = index;
      car.dist = 0;
      car.lap = 1;
      car.progress = track.progressOf(index);
      // Behind the line, so the race distance starts slightly negative: the first
      // crossing of the line starts lap 1, it does not end one.
      car.totalProgress = car.progress - 1;
      car.crossings = 0;
      car.started = false;
      car.nextCheckpoint = 0;
      car.finished = false;
      car.finishTime = 0;
      car.offTrack = false;
      car.boostTimer = 0;
      car.padCooldown = 0;
      car.skill = car.isPlayer ? 1 : RIVALS[car.gridSlot - 1].skill;
      // Rivals spread across the road on their own lanes; the player takes the middle.
      car.lateral = car.isPlayer ? 0 : [-30, 0, 30][car.gridSlot - 1];
    });
  }

  function spawnParticle(x, y, vx, vy, life, size, color) {
    for (const p of particles) {
      if (p.active) continue;
      p.active = true;
      p.x = x;
      p.y = y;
      p.vx = vx;
      p.vy = vy;
      p.life = life;
      p.max = life;
      p.size = size;
      p.color = color;
      return;
    }
  }

  function burst(x, y, count, color, speed) {
    for (let i = 0; i < count; i += 1) {
      const a = random() * Math.PI * 2;
      const v = speed * (0.4 + random() * 0.6);
      spawnParticle(x, y, Math.cos(a) * v, Math.sin(a) * v, 0.4 + random() * 0.4, 2 + random() * 3, color);
    }
  }

  function drive(car, ctrl, dt, attract) {
    const onGrass = car.dist > TRACK_HALF_WIDTH - 8;
    car.offTrack = onGrass;
    const topSpeed = onGrass ? CAR.offTrackMax : CAR.maxSpeed * car.skill;
    if (ctrl.throttle > 0) {
      const accel = onGrass ? CAR.accel * 0.45 : CAR.accel;
      car.speed += accel * ctrl.throttle * dt;
    }
    if (ctrl.brake > 0) {
      if (car.speed > 12) car.speed -= CAR.brake * ctrl.brake * dt;
      else car.speed -= CAR.reverseAccel * ctrl.brake * dt;
    }
    // Rolling drag, stronger on grass.
    car.speed -= car.speed * (onGrass ? 1.5 : 0.22) * dt;
    if (car.boostTimer > 0) {
      car.boostTimer -= dt;
    } else if (car.speed > topSpeed) {
      car.speed = Math.max(topSpeed, car.speed - 320 * dt);
    }
    car.speed = clamp(car.speed, -CAR.maxReverse, CAR.maxSpeed + 220);
    if (Math.abs(car.speed) < 4 && ctrl.throttle === 0 && ctrl.brake === 0) car.speed = 0;

    // Steering bites only while moving, and less at very high speed.
    const speedFactor = clamp(Math.abs(car.speed) / 230, 0, 1) * (car.speed < 0 ? -1 : 1);
    const grip = 1 - Math.min(Math.abs(car.speed) / CAR.maxSpeed, 1) * 0.32;
    car.angle += ctrl.steer * CAR.turnRate * grip * speedFactor * dt;

    const nx = Math.cos(car.angle);
    const ny = Math.sin(car.angle);
    car.x += nx * car.speed * dt;
    car.y += ny * car.speed * dt;

    // Skid dust when steering hard at speed, or churning grass.
    const sliding = Math.abs(ctrl.steer) > 0.7 && Math.abs(car.speed) > 300;
    if ((sliding || onGrass) && Math.abs(car.speed) > 60 && random() < 0.5) {
      spawnParticle(
        car.x - nx * 14, car.y - ny * 14,
        -nx * car.speed * 0.12 + (random() - 0.5) * 40,
        -ny * car.speed * 0.12 + (random() - 0.5) * 40,
        0.5, 3 + random() * 3, onGrass ? '#7fae62' : '#cfc8b8',
      );
    }
    if (car.boostTimer > 0) {
      spawnParticle(car.x - nx * 20, car.y - ny * 20, -nx * 120 + (random() - 0.5) * 60, -ny * 120 + (random() - 0.5) * 60, 0.35, 4, '#39d98a');
      spawnParticle(car.x - nx * 20, car.y - ny * 20, -nx * 90, -ny * 90, 0.3, 5, '#ffd76a');
    }

    // The road's edge: past the white line the car is pushed back and scrubbed off.
    const near = track.nearest(car.x, car.y, car.sample);
    car.sample = near.index;
    car.dist = near.dist;
    const s = track.sampleAt(near.index);
    if (near.dist > TRACK_HALF_WIDTH + 12) {
      const dx = car.x - s.x;
      const dy = car.y - s.y;
      const len = Math.hypot(dx, dy) || 1;
      const over = near.dist - (TRACK_HALF_WIDTH + 12);
      car.x = s.x + (dx / len) * (TRACK_HALF_WIDTH + 12);
      car.y = s.y + (dy / len) * (TRACK_HALF_WIDTH + 12);
      const wasFast = Math.abs(car.speed) > 260;
      car.speed *= 0.55;
      if (wasFast && !attract) {
        burst(car.x, car.y, 10, '#ffd76a', 160);
        return EVENT_CRASH;
      }
    }
    return 0;
  }

  /** Where an AI car wants to go: a point ahead on the centreline, its own lane offset. */
  function aiControl(car, dt) {
    const look = Math.floor(10 + Math.abs(car.speed) * 0.045);
    const target = track.pointAhead(car.sample, look, car.lateral);
    const want = Math.atan2(target.y - car.y, target.x - car.x);
    const steer = clamp(angleDiff(want, car.angle) * 2.4, -1, 1);
    // Slow for the bend ahead: the sharper the road turns, the lower the target speed.
    const ahead = track.sampleAt(car.sample + look + 14);
    const cornerSpeed = 480 - Math.abs(ahead.curve) * 2200;
    let targetSpeed = clamp(cornerSpeed, 235, CAR.maxSpeed * car.skill);
    // Rubber band: a rival far behind gets a little help, one far ahead eases off.
    const gap = playerCar.totalProgress - car.totalProgress;
    if (gap > 0.12) targetSpeed *= 1.07;
    else if (gap < -0.12) targetSpeed *= 0.94;
    const ctrl = { throttle: 0, brake: 0, steer };
    if (car.speed < targetSpeed) ctrl.throttle = 1;
    else if (car.speed > targetSpeed + 30) ctrl.brake = 0.7;
    return ctrl;
  }

  function collideCars() {
    for (let i = 0; i < cars.length; i += 1) {
      for (let j = i + 1; j < cars.length; j += 1) {
        const a = cars[i];
        const b = cars[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        const min = CAR.radius * 2 + 2;
        if (d >= min || d === 0) continue;
        const push = (min - d) / 2;
        const ux = dx / d;
        const uy = dy / d;
        a.x -= ux * push;
        a.y -= uy * push;
        b.x += ux * push;
        b.y += uy * push;
        a.speed *= 0.88;
        b.speed *= 0.88;
      }
    }
  }

  function updateLap(car, dt) {
    const prev = car.progress;
    car.progress = track.progressOf(car.sample);
    // Checkpoints in order, so cutting across the infield cannot count a lap.
    if (car.nextCheckpoint < CHECKPOINTS.length && car.progress >= CHECKPOINTS[car.nextCheckpoint] && car.progress < CHECKPOINTS[car.nextCheckpoint] + 0.3) {
      car.nextCheckpoint += 1;
    }
    const crossed = prev > 0.9 && car.progress < 0.06;
    if (crossed) {
      if (!car.started) {
        // The first crossing is the start of lap 1, not the end of one.
        car.started = true;
        car.nextCheckpoint = 0;
      } else if (car.nextCheckpoint === CHECKPOINTS.length) {
        car.crossings += 1;
        car.nextCheckpoint = 0;
        car.lap = Math.min(car.crossings + 1, LAPS);
        if (car.isPlayer) {
          const lapTime = state.raceTime - state.lapStart;
          state.lapTimes.push(lapTime);
          state.lapStart = state.raceTime;
          if (state.bestLap === 0 || lapTime < state.bestLap) state.bestLap = lapTime;
          if (car.crossings >= LAPS) {
            car.finished = true;
            car.finishTime = state.raceTime;
            state.finishOrder.push(car);
            state.finished = true;
            car.totalProgress = car.crossings + car.progress;
            return EVENT_LAP | EVENT_FINISH;
          }
          state.lap = car.lap;
          car.totalProgress = car.crossings + car.progress;
          return EVENT_LAP;
        }
        if (car.crossings >= LAPS && !car.finished) {
          car.finished = true;
          car.finishTime = state.raceTime;
          state.finishOrder.push(car);
        }
      }
    }
    car.totalProgress = car.started ? car.crossings + car.progress : car.progress - 1;
    return 0;
  }

  function positionOf(car) {
    let place = 1;
    for (const other of cars) {
      if (other === car) continue;
      if (other.finished && !car.finished) place += 1;
      else if (other.finished && car.finished) {
        if (other.finishTime < car.finishTime) place += 1;
      } else if (!other.finished && !car.finished && other.totalProgress > car.totalProgress) place += 1;
    }
    return place;
  }

  /**
   * One fixed step. `ctrl` drives the player; rivals drive themselves.
   * `racing` false means the countdown is still running (cars hold still).
   * `attract` true means the title screen's demo: cars cruise, nothing counts.
   */
  function step(dt, ctrl, racing, attract) {
    let events = 0;
    state.elapsed += dt;
    if (racing && !state.finished) state.raceTime += dt;
    for (const pad of pads) if (pad.cooldown > 0) pad.cooldown -= dt;

    for (const car of cars) {
      if (car.finished) continue;
      let c = ctrl;
      if (!car.isPlayer) c = aiControl(car, dt);
      if (!racing) c = { throttle: 0, brake: 1, steer: 0 };
      if (attract) {
        const cruise = aiControl(car, dt);
        cruise.throttle = car.speed < 300 ? 1 : 0;
        c = cruise;
      }
      events |= drive(car, c, dt, attract);
      if (car.padCooldown > 0) car.padCooldown -= dt;
      if (car.padCooldown <= 0) {
        for (const pad of pads) {
          if (pad.cooldown > 0) continue;
          if (Math.hypot(car.x - pad.x, car.y - pad.y) < 30) {
            car.speed = Math.min(car.speed + pad.boost, CAR.maxSpeed + 220);
            car.boostTimer = 0.9;
            car.padCooldown = 1.2;
            pad.cooldown = 0.4;
            if (car.isPlayer) events |= EVENT_BOOST;
            break;
          }
        }
      }
    }
    collideCars();
    if (!attract) {
      for (const car of cars) {
        if (car.finished) continue;
        events |= updateLap(car, dt);
      }
      if (playerCar.offTrack) events |= EVENT_OFFTRACK;
    } else {
      // In attract mode the cars still circulate; keep their lap numbers sane.
      for (const car of cars) {
        const prev = car.progress;
        car.progress = track.progressOf(car.sample);
        if (prev > 0.9 && car.progress < 0.06) {
          car.crossings = 0;
          car.started = true;
          car.lap = 1;
        }
        car.totalProgress = car.started ? car.crossings + car.progress : car.progress - 1;
      }
    }
    for (const p of particles) {
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 1 - 2.2 * dt;
      p.vy *= 1 - 2.2 * dt;
    }
    return events;
  }

  reset();
  return {
    state,
    track,
    reset,
    step,
    positionOf,
    player() {
      return playerCar;
    },
  };
}
