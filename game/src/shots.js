// The screenshot scenes behind ?shot=start|play|return|end. Each one plays
// the real rules forward from a fresh world, steered by an autopilot that
// walks the true pass (collecting gear on the way, because the chasm, the
// storm and the dark each need it), so the frame is what a real game looks
// like and the same seed always gives the same frame.
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';

// Cheapest-first search over (x, y, gear-mask): a step onto a gear tile
// adds that gear to the mask, so the path can route through the rope, the
// cloak and the lantern in the order the climb needs them. A storm cell
// costs extra without the cloak, so the autopilot walks around the storm
// instead of through it.
function findPath(world, from, goal) {
  const st = world.state;
  const maskOf = (gear) => (gear.rope ? 1 : 0) | (gear.cloak ? 2 : 0) | (gear.lantern ? 4 : 0);
  const startMask = maskOf(st.gear);
  const startKey = `${from.x},${from.y},${startMask}`;
  const best = new Map([[startKey, 0]]);
  const open = [{ x: from.x, y: from.y, mask: startMask, cost: 0, path: [] }];
  while (open.length > 0) {
    let bi = 0;
    for (let i = 1; i < open.length; i += 1) if (open[i].cost < open[bi].cost) bi = i;
    const node = open.splice(bi, 1)[0];
    if (goal(node.x, node.y)) return node.path;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = node.x + dx;
      const ny = node.y + dy;
      const gear = { rope: !!(node.mask & 1), cloak: !!(node.mask & 2), lantern: !!(node.mask & 4) };
      if (!world.walkable(nx, ny, gear)) continue;
      const item = world.itemAt(nx, ny);
      let mask = node.mask;
      if (item && item.kind === 'rope') mask |= 1;
      if (item && item.kind === 'cloak') mask |= 2;
      if (item && item.kind === 'lantern') mask |= 4;
      const stepCost = world.inStorm(nx, ny) && !(mask & 2) ? 5 : 1;
      const cost = node.cost + stepCost;
      const k = `${nx},${ny},${mask}`;
      if (best.has(k) && best.get(k) <= cost) continue;
      best.set(k, cost);
      open.push({ x: nx, y: ny, mask, cost, path: [...node.path, [dx, dy]] });
    }
  }
  return null;
}

// One real step. A foe on the step opens the choice; the autopilot fights
// it, as a climber would. Returns 'moved', 'blocked' or 'dead'.
function walkStep(world, dx, dy) {
  const s = world.state;
  const px = s.player.x;
  const py = s.player.y;
  world.tryMove(dx, dy);
  let guard = 0;
  while (s.prompt && !s.outcome && guard < 30) {
    guard += 1;
    // Hurt and holding rations, a climber feeds the foe instead of
    // trading blows two-on-one: the fed foe wanders off. The Beast is
    // never fed — it is the quest, and it must be fought.
    if (s.player.hp <= 5 && s.rations > 0 && s.prompt.enemy.kind !== 'beast') world.tossRation();
    else world.fight();
  }
  if (s.outcome) return 'dead';
  if (s.player.x !== px || s.player.y !== py) return 'moved';
  return 'blocked';
}

// Walk to `goal`, re-planning from the real position after every step, so
// a foe that wanders onto the path can never desync the walk: the next
// plan starts where the climber actually stands. A step that ends in a
// fight leaves the climber unmoved with the way now clear, so it is
// retried; only a step that stays blocked after re-planning gives up.
// A hurt climber rests first (unless `rest` is false, as in the end
// scene, where the mountain is meant to win).
function walkTo(world, goal, maxSteps = 500, rest = true) {
  let steps = 0;
  let stuck = 0;
  while (steps < maxSteps) {
    const st = world.state;
    if (st.outcome) return false;
    if (goal(st.player.x, st.player.y)) return true;
    if (rest && st.player.hp <= 10) {
      // Rest only when nothing is close enough to bite: a rest refused
      // for danger spends no turn, so retrying it would spin forever.
      const near = st.enemies.some((e) => Math.abs(e.x - st.player.x) + Math.abs(e.y - st.player.y) <= 1);
      if (!near) {
        world.rest();
        steps += 1;
        continue;
      }
    }
    const path = findPath(world, st.player, goal);
    if (!path || path.length === 0) return false;
    const [dx, dy] = path[0];
    const px = st.player.x;
    const py = st.player.y;
    const res = walkStep(world, dx, dy);
    steps += 1;
    if (res === 'dead') return false;
    if (st.player.x === px && st.player.y === py) {
      stuck += 1;
      if (stuck >= 3) return false;
    } else {
      stuck = 0;
    }
  }
  return goal(world.state.player.x, world.state.player.y);
}

// Step next to `foe`, bump it (which opens the choice), then fight until
// it falls or we do.
function fightFoe(world, foe, rest = true) {
  if (!walkTo(world, (x, y) => Math.abs(x - foe.x) + Math.abs(y - foe.y) === 1, 500, rest)) return false;
  const dx = Math.sign(foe.x - world.state.player.x);
  const dy = Math.sign(foe.y - world.state.player.y);
  if (walkStep(world, dx, dy) === 'dead') return false;
  return !world.state.outcome;
}

function nearestFoe(world, kind) {
  const p = world.state.player;
  let best = null;
  let bestDist = Infinity;
  for (const e of world.state.enemies) {
    if (kind && e.kind !== kind) continue;
    const d = Math.abs(e.x - p.x) + Math.abs(e.y - p.y);
    if (d < bestDist) {
      bestDist = d;
      best = e;
    }
  }
  return best;
}

function collectGear(world) {
  for (const kind of ['rope', 'cloak', 'lantern']) {
    if (world.state.gear[kind]) continue;
    const item = world.state.items.find((it) => it.kind === kind);
    if (!item) continue;
    walkTo(world, (x, y) => x === item.x && y === item.y);
  }
}

function reachObjective(world) {
  const st = world.state;
  const q = st.quest.type;
  if (q === 'relic' || q === 'curse') {
    const o = st.objective;
    walkTo(world, (x, y) => x === o.x && y === o.y);
  } else if (q === 'beast') {
    const beast = st.enemies.find((e) => e.kind === 'beast');
    if (beast) fightFoe(world, beast);
  }
}

/**
 * Set `world` to the named scene and return the screen to draw over it.
 * start: the title over a fresh mountain. play: the pass wolf blocks the
 * corridor and the choice is open. return: the quest is done, the pass has
 * changed, and the climber is on the long way home. end: a hurried climber
 * fights every foe and the mountain keeps them.
 */
export function stageShot(name, world) {
  world.reset();
  const st = world.state;
  if (name !== 'play' && name !== 'return' && name !== 'end') {
    // A few real steps toward the rope, then the title over the live map.
    const rope = st.items.find((it) => it.kind === 'rope');
    if (rope) walkTo(world, (x, y) => x === rope.x && y === rope.y, 4);
    return { screen: SCREEN_TITLE };
  }
  if (name === 'play') {
    const guard = st.enemies.find((e) => e.guard);
    if (guard) {
      walkTo(world, (x, y) => Math.abs(x - guard.x) + Math.abs(y - guard.y) === 1);
      const dx = Math.sign(guard.x - st.player.x);
      const dy = Math.sign(guard.y - st.player.y);
      if (Math.abs(guard.x - st.player.x) + Math.abs(guard.y - st.player.y) === 1) {
        world.tryMove(dx, dy);
      }
    }
    return { screen: st.outcome ? SCREEN_OVER : SCREEN_PLAY };
  }
  if (name === 'return') {
    collectGear(world);
    reachObjective(world);
    if (!st.objectiveDone) return { screen: SCREEN_PLAY };
    // Walk home through the changed pass: aim for the fresh crack beside
    // the rockslide, and stop in Mistwood just past it, banner still up,
    // the slide and the new track both on the map.
    const slide = st.rockslide && st.rockslide.length > 0 ? st.rockslide[0] : null;
    const goal = slide
      ? (x, y) => Math.abs(x - slide[0]) + Math.abs(y - (slide[1] + 2)) <= 1
      : (x, y) => world.regionOf(x, y) === 4;
    // On the way home a fed foe is cheaper than a fight: toss a ration
    // when one blocks the path; with no rations left, fight through.
    // A toss or a fight leaves the climber unmoved, so the loop plans
    // again from where they stand instead of stopping.
    let guard = 0;
    while (!st.outcome && !goal(st.player.x, st.player.y) && guard < 400) {
      guard += 1;
      if (st.player.hp <= 8) {
        const near = st.enemies.some((e) => Math.abs(e.x - st.player.x) + Math.abs(e.y - st.player.y) <= 1);
        if (!near) {
          world.rest();
          continue;
        }
      }
      const path = findPath(world, st.player, goal);
      if (!path || path.length === 0) break;
      const [dx, dy] = path[0];
      const px = st.player.x;
      const py = st.player.y;
      world.tryMove(dx, dy);
      let prompted = false;
      let f = 0;
      while (st.prompt && !st.outcome && f < 30) {
        prompted = true;
        f += 1;
        if (st.rations > 0) world.tossRation();
        else world.fight();
      }
      if (st.outcome) break;
      // A step that moved nothing and opened no prompt hit a wall: stop
      // rather than push against the rock forever.
      if (st.player.x === px && st.player.y === py && !prompted) break;
    }
    return { screen: st.outcome ? SCREEN_WIN : SCREEN_PLAY };
  }
  // end: fight every foe in reach, never resting, never feeding one.
  let guard = 0;
  while (!st.outcome && guard < 200) {
    guard += 1;
    const foe = nearestFoe(world, 'wolf') || nearestFoe(world);
    if (!foe) break;
    if (!fightFoe(world, foe, false)) break;
  }
  if (!st.outcome) {
    // No foe in reach: walk into the storm until the mountain wins.
    const storm = st.stormCells[0];
    if (storm) {
      walkTo(world, (x, y) => x === storm[0] && y === storm[1]);
      for (let i = 0; i < 40 && !st.outcome; i += 1) world.wait();
    }
  }
  return { screen: st.outcome ? (st.outcome.kind === 'won' ? SCREEN_WIN : SCREEN_OVER) : SCREEN_PLAY };
}
