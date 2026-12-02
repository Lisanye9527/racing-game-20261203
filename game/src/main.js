// Boot and the one loop: input is read every frame, the world advances in fixed
// 1/60 s steps (several in a slow frame, none in a fast one), and the renderer
// paints what is there. The game moves between five screens: title, countdown,
// play, paused and race over.
//
// ?seed=N fixes the rivals' behaviour. ?shot=start|play|chase|end (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot, with window.__shotInfo describing it.
import { BEST_KEY, CAR, LAPS, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_BOOST, EVENT_CRASH, EVENT_FINISH, EVENT_LAP } from './world.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { createRenderer, SCREEN_COUNTDOWN, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, formatTime } from './render.js';
import { createSound } from './sound.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;
/** Seconds of 3-2-1 before the lights go out. */
const COUNTDOWN_SECONDS = 3;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const sound = createSound();

function readBest() {
  try {
    return Number.parseFloat(window.localStorage.getItem(BEST_KEY) ?? '0') || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best time then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  const player = world.player();
  let painted = 0;
  function paint() {
    renderer.draw(world, scene.screen, readBest(), scene.position, scene.countdown);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else {
      window.__shotReady = true;
      window.__shotInfo = {
        screen: scene.screen,
        lap: player.lap,
        crossings: player.crossings,
        progress: Math.round(player.progress * 1000) / 1000,
        speed: Math.round(player.speed),
        raceTime: Math.round(world.state.raceTime * 100) / 100,
        position: scene.position,
        finished: world.state.finished,
        lapTimes: world.state.lapTimes.map((t) => Math.round(t * 100) / 100),
      };
    }
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let countdownLeft = COUNTDOWN_SECONDS;
  let countdownShown = COUNTDOWN_SECONDS + 1;
  let attractTime = 0;

  // Screen readers (and anyone watching the page's text) hear the screen changes.
  function announce(message) {
    status.textContent = message;
  }

  function startRace() {
    world.reset();
    accumulator = 0;
    countdownLeft = COUNTDOWN_SECONDS;
    countdownShown = COUNTDOWN_SECONDS + 1;
    screen = SCREEN_COUNTDOWN;
    sound.unlock();
    announce(`Race starting. ${LAPS} laps.`);
  }

  function endRace() {
    screen = SCREEN_OVER;
    sound.engineOff();
    sound.finish();
    const total = world.state.raceTime;
    if (total > 0 && (best === 0 || total < best)) {
      best = total;
      saveBest(best);
    }
    const place = world.positionOf(world.player());
    announce(`Race over. You finished ${place === 1 ? 'first' : place === 2 ? 'second' : place === 3 ? 'third' : 'fourth'} in ${formatTime(total)}.`);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      const muted = sound.toggleMute();
      announce(muted ? 'Sound off.' : 'Sound on.');
    }
    if (actions & ACTION_RESTART && (screen === SCREEN_PLAY || screen === SCREEN_PAUSED || screen === SCREEN_OVER || screen === SCREEN_COUNTDOWN)) {
      startRace();
      return;
    }
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) startRace();
    else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      sound.engineOff();
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Racing.');
    }
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      // The demo race circulates behind the title panel.
      world.step(STEP, { throttle: 0, brake: 0, steer: 0 }, false, true);
      attractTime += STEP;
      if (attractTime > 90) {
        world.reset();
        attractTime = 0;
      }
      return;
    }
    if (screen === SCREEN_COUNTDOWN) {
      countdownLeft -= STEP;
      const shown = Math.ceil(countdownLeft);
      if (shown !== countdownShown && shown > 0) {
        countdownShown = shown;
        sound.countdown(false);
      }
      if (countdownLeft <= 0) {
        screen = SCREEN_PLAY;
        sound.countdown(true);
        announce('Go!');
      }
      return;
    }
    const events = world.step(STEP, input.control(), true, false);
    if (events & EVENT_LAP) sound.lap();
    if (events & EVENT_CRASH) sound.crash();
    if (events & EVENT_BOOST) sound.boost();
    if (events & EVENT_FINISH) endRace();
    const player = world.player();
    if (screen === SCREEN_PLAY) sound.engine(Math.abs(player.speed) / CAR.maxSpeed, !player.offTrack);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_COUNTDOWN || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_COUNTDOWN || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    const countdownNumber = screen === SCREEN_COUNTDOWN ? Math.max(0, Math.ceil(countdownLeft)) : 0;
    renderer.draw(world, screen, best, world.positionOf(world.player()), countdownNumber);
  }

  // Leaving the tab pauses a running race rather than letting rivals drive unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      sound.engineOff();
      announce('Paused.');
    }
  });

  // A small debug handle for local play-testing: the race state, read-only.
  window.__race = {
    screen() {
      return screen;
    },
    state() {
      const player = world.player();
      return {
        screen,
        lap: player.lap,
        crossings: player.crossings,
        progress: player.progress,
        speed: player.speed,
        x: player.x,
        y: player.y,
        angle: player.angle,
        sample: player.sample,
        raceTime: world.state.raceTime,
        position: world.positionOf(player),
        finished: world.state.finished,
        lapTimes: world.state.lapTimes.slice(),
      };
    },
    /** A point ahead on the centreline, for steering tests: {x, y, angle}. */
    trackPoint(index, ahead) {
      return world.track.pointAhead(index, ahead, 0);
    },
  };

  announce('Sunset Circuit. Press Space or click to start the race.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
