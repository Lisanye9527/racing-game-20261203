// The screenshot scenes behind ?shot=start|play|chase|end. Each one plays the real
// rules forward from a fresh world for a fixed time, steered by an autopilot that
// aims the player's car at a point ahead on the centreline and brakes for bends,
// so the frame is what a real race looks like and the same seed always gives the
// same frame.
import { LAPS, STEP } from './config.js';
import { EVENT_FINISH, EVENT_LAP } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 2;
const PLAY_SECONDS = 42;
const CHASE_SECONDS = 18;
const END_LIMIT_SECONDS = 600;

function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/** The autopilot's control for the player's car: aim ahead, brake for sharp bends. */
function autopilot(world) {
  const player = world.player();
  const track = world.track;
  const look = Math.floor(12 + Math.abs(player.speed) * 0.05);
  const target = track.pointAhead(player.sample, look, 0);
  const want = Math.atan2(target.y - player.y, target.x - player.x);
  const steer = clamp(angleDiff(want, player.angle) * 2.6, -1, 1);
  const ahead = track.sampleAt(player.sample + look + 16);
  const cornerSpeed = 480 - Math.abs(ahead.curve) * 2200;
  const targetSpeed = clamp(cornerSpeed, 240, 470);
  if (player.speed < targetSpeed) return { throttle: 1, brake: 0, steer };
  if (player.speed > targetSpeed + 30) return { throttle: 0, brake: 0.7, steer };
  return { throttle: 0.4, brake: 0, steer };
}

/**
 * Set `world` to the named scene (start, play, chase or end; any other name is
 * start) and return the screen to draw over it, the position to show and the
 * countdown number (0 when the race is already running).
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'chase' && name !== 'end') {
    for (let index = 0; index < START_SECONDS / STEP; index += 1) {
      world.step(STEP, { throttle: 0, brake: 0, steer: 0 }, false, true);
    }
    return { screen: SCREEN_TITLE, position: 4, countdown: 0 };
  }
  const limit = name === 'end' ? END_LIMIT_SECONDS : name === 'chase' ? CHASE_SECONDS : PLAY_SECONDS;
  let events = 0;
  for (let index = 0; index < limit / STEP; index += 1) {
    events = world.step(STEP, autopilot(world), true, false);
    if (events & EVENT_FINISH) break;
    // The play scene wants the middle of lap 2, not the finish: stop once the
    // player has started lap 2 and is a third of the way round it.
    if (name === 'play' && world.player().started && world.player().crossings >= 1 && world.player().progress > 0.3) break;
  }
  const over = world.state.finished;
  return { screen: over ? SCREEN_OVER : SCREEN_PLAY, position: world.positionOf(world.player()), countdown: 0 };
}
