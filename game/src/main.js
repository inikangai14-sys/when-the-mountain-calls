// Boot and the one loop: the game is turn-based, so a keydown is a turn
// and the frame just repaints. Title, play, and the run's end (won or
// kept by the mountain) are the screens.
//
// ?seed=N fixes the mountain. ?shot=start|play|return|end (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { createRandom } from './random.js';
import { createWorld } from './world.js';
import { ACTION_CONFIRM, ACTION_NEW, ACTION_WAIT, ACTION_REST, ACTION_FIGHT, ACTION_TOSS, ACTION_BACK, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(seed);
// Exposed for headless playtests only; the game itself never reads it.
window.__world = world;
const renderer = createRenderer(canvas);

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world, scene.screen);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(document);
  let screen = SCREEN_TITLE;

  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    screen = SCREEN_PLAY;
    announce(`Playing. Quest: ${world.state.quest.title}.`);
  }

  function endGame() {
    screen = world.state.outcome.kind === 'won' ? SCREEN_WIN : SCREEN_OVER;
    announce(`${world.state.outcome.title}. ${world.state.outcome.lines[0]}`);
  }

  function handleInput() {
    const actions = input.takeActions();
    const move = input.takeMove();
    if (screen === SCREEN_TITLE) {
      if (actions & ACTION_CONFIRM) startGame();
      return;
    }
    if (screen === SCREEN_OVER || screen === SCREEN_WIN) {
      if (actions & (ACTION_NEW | ACTION_CONFIRM)) {
        world.reset();
        screen = SCREEN_TITLE;
        announce('When the Mountain Calls. Press Enter to climb.');
      }
      return;
    }
    // Playing.
    if (world.state.prompt) {
      if (actions & ACTION_FIGHT) world.fight();
      else if (actions & ACTION_TOSS) world.tossRation();
      else if (actions & ACTION_BACK) world.stepBack();
    } else if (move) {
      world.tryMove(move[0], move[1]);
    } else if (actions & ACTION_WAIT) {
      world.wait();
    } else if (actions & ACTION_REST) {
      world.rest();
    }
    if (world.state.outcome) endGame();
  }

  function frame() {
    requestAnimationFrame(frame);
    handleInput();
    renderer.draw(world, screen);
  }

  announce('When the Mountain Calls. Press Enter to climb.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
