// The keyboard, and nothing else: one keydown becomes one action the game
// loop consumes. Movement is arrows or WASD; F, T and B answer a foe that
// blocks the pass (B steps back — D stays a move key, so it can never be
// an answer key); the rest is waiting, resting and starting over.
export const ACTION_CONFIRM = 1;
export const ACTION_NEW = 2;
export const ACTION_WAIT = 4;
export const ACTION_REST = 8;
export const ACTION_FIGHT = 16;
export const ACTION_TOSS = 32;
export const ACTION_BACK = 64;

const MOVES = {
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  w: [0, -1],
  s: [0, 1],
  a: [-1, 0],
  d: [1, 0],
  W: [0, -1],
  S: [0, 1],
  A: [-1, 0],
  D: [1, 0],
};

export function createInput(target) {
  let actions = 0;
  let move = null;
  target.addEventListener('keydown', (event) => {
    const k = event.key;
    if (MOVES[k]) {
      move = MOVES[k];
      event.preventDefault();
      return;
    }
    if (k === 'Enter' || k === ' ') actions |= ACTION_CONFIRM;
    else if (k === 'n' || k === 'N') actions |= ACTION_NEW;
    else if (k === '.') actions |= ACTION_WAIT;
    else if (k === 'r' || k === 'R') actions |= ACTION_REST;
    else if (k === 'f' || k === 'F') actions |= ACTION_FIGHT;
    else if (k === 't' || k === 'T') actions |= ACTION_TOSS;
    else if (k === 'b' || k === 'B') actions |= ACTION_BACK;
    else return;
    event.preventDefault();
  });
  return {
    takeMove() {
      const m = move;
      move = null;
      return m;
    },
    takeActions() {
      const a = actions;
      actions = 0;
      return a;
    },
  };
}
