// The mountain itself: seeded generation of nine connected regions, the
// quest, the gear, the dangers, and every rule of a turn. The renderer and
// the keyboard never touch the grid directly; they go through this module.
//
// Tiles: '#' rock wall, '^' peak, '.' stone, ',' meadow, ':' scree,
// '`' snow, 'T' pine, '~' chasm, '*' storm, 'H' trailhead, '+' shrine,
// '?' clue tablet. Gear: 'R' rope, 'C' cloak, 'L' lantern. Relic: '%'.
import { MAP_W, MAP_H, REGIONS, QUESTS, GEAR, ENEMY_KINDS, PLAYER_MAX_HP, PLAYER_HIT, START_RATIONS } from './config.js';
import { createRandom } from './random.js';

const WALL = '#';
const PEAK = '^';

function key(x, y) {
  return `${x},${y}`;
}

export function createWorld(seed) {
  const rng = createRandom(seed);
  const grid = [];
  const elev = [];
  for (let y = 0; y < MAP_H; y += 1) {
    grid.push(new Array(MAP_W).fill(WALL));
    elev.push(new Array(MAP_W).fill(0));
  }

  const quest = rng.pick(QUESTS);
  const rooms = [];
  const corridors = [];

  function regionOf(x, y) {
    for (let i = 0; i < REGIONS.length; i += 1) {
      const r = REGIONS[i];
      if (x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h) return i;
    }
    return 0;
  }

  function carveRoom(region, floor) {
    const w = 10 + rng.int(0, 5);
    const h = 6 + rng.int(0, 3);
    const cx = region.x + Math.floor(region.w / 2);
    const cy = region.y + Math.floor(region.h / 2);
    const x0 = Math.max(region.x + 1, cx - Math.floor(w / 2) + rng.int(-1, 1));
    const y0 = Math.max(region.y + 1, cy - Math.floor(h / 2) + rng.int(-1, 1));
    const room = { x0, y0, x1: Math.min(region.x + region.w - 2, x0 + w - 1), y1: Math.min(region.y + region.h - 2, y0 + h - 1), cx, cy };
    for (let y = room.y0; y <= room.y1; y += 1) {
      for (let x = room.x0; x <= room.x1; x += 1) grid[y][x] = floor;
    }
    rooms.push(room);
    return room;
  }

  function carveCorridor(x0, y0, x1, y1) {
    const cells = [];
    let x = x0;
    let y = y0;
    while (x !== x1) {
      if (grid[y][x] === WALL) grid[y][x] = '.';
      cells.push([x, y]);
      x += Math.sign(x1 - x);
    }
    while (y !== y1) {
      if (grid[y][x] === WALL) grid[y][x] = '.';
      cells.push([x, y]);
      y += Math.sign(y1 - y);
    }
    if (grid[y][x] === WALL) grid[y][x] = '.';
    cells.push([x, y]);
    corridors.push(cells);
    return cells;
  }

  // Nine rooms, one per region, then the pass between neighbours.
  for (let i = 0; i < REGIONS.length; i += 1) carveRoom(REGIONS[i], REGIONS[i].floor);
  for (let i = 0; i < REGIONS.length; i += 1) {
    const rx = i % 3;
    const ry = Math.floor(i / 3);
    if (rx < 2) carveCorridor(rooms[i].cx, rooms[i].cy, rooms[i + 1].cx, rooms[i + 1].cy);
    if (ry < 2) carveCorridor(rooms[i].cx, rooms[i].cy, rooms[i + 3].cx, rooms[i + 3].cy);
  }

  // Peaks ring the board; elevation rises toward the north (the Summit).
  for (let x = 0; x < MAP_W; x += 1) {
    grid[0][x] = PEAK;
    grid[MAP_H - 1][x] = PEAK;
  }
  for (let y = 0; y < MAP_H; y += 1) {
    grid[y][0] = PEAK;
    grid[y][MAP_W - 1] = PEAK;
  }
  for (let y = 0; y < MAP_H; y += 1) {
    for (let x = 0; x < MAP_W; x += 1) {
      elev[y][x] = Math.max(0, Math.min(1, (MAP_H - y) / MAP_H + (rng.next() - 0.5) * 0.22));
    }
  }

  // Pines in the pine regions, clear of rooms' centres and corridors.
  function scatterPines(regionIndex, count) {
    const room = rooms[regionIndex];
    let placed = 0;
    let guard = 0;
    while (placed < count && guard < 200) {
      guard += 1;
      const x = rng.int(room.x0, room.x1);
      const y = rng.int(room.y0, room.y1);
      // Never on the room's centre cross: the pass runs through it, and
      // a pine there would seal the only way out.
      if (x === room.cx || y === room.cy) continue;
      if (grid[y][x] === REGIONS[regionIndex].floor && !(x === room.cx && y === room.cy)) {
        grid[y][x] = 'T';
        placed += 1;
      }
    }
  }
  scatterPines(0, 5);
  scatterPines(4, 7);

  const items = [];
  function placeOnFloor(regionIndex, glyph, kind) {
    const room = rooms[regionIndex];
    for (let guard = 0; guard < 200; guard += 1) {
      const x = rng.int(room.x0, room.x1);
      const y = rng.int(room.y0, room.y1);
      if (grid[y][x] === REGIONS[regionIndex].floor) {
        grid[y][x] = glyph;
        items.push({ x, y, kind, glyph });
        return { x, y };
      }
    }
    return null;
  }

  // Gear in the order the climb needs it.
  placeOnFloor(1, 'R', 'rope');
  placeOnFloor(4, 'C', 'cloak');
  placeOnFloor(5, 'L', 'lantern');
  // A clue tablet in Goat Hollow spells the true clue out in the world.
  const tablet = placeOnFloor(1, '?', 'tablet');

  // The chasm: three open cells on the pass from Scree Field down to
  // Snowline (region 2 -> region 5). The pass runs down the far side of
  // the corridor, so the chasm sits on its vertical stretch. No rope,
  // no crossing.
  const chasmCells = [];
  {
    const from = rooms[2];
    const to = rooms[5];
    const cx = to.cx;
    for (let y = from.cy + 2; y <= from.cy + 4; y += 1) {
      // Any carved floor will do: the pass may cross a room's edge here.
      if (grid[y][cx] !== WALL && grid[y][cx] !== PEAK && grid[y][cx] !== 'T') {
        grid[y][cx] = '~';
        chasmCells.push([cx, y]);
      }
    }
  }

  // The storm: a biting patch across the Snowline room.
  const stormCells = [];
  {
    const room = rooms[5];
    for (let y = room.y0 + 1; y <= room.y1 - 1; y += 1) {
      for (let x = room.cx - 2; x <= room.cx + 2; x += 1) {
        if (grid[y][x] === REGIONS[5].floor || grid[y][x] === '.') {
          grid[y][x] = '*';
          stormCells.push([x, y]);
        }
      }
    }
  }

  // The quest's mark: relic on the Summit, shrine in the west, beast denned
  // on the Summit.
  let objective = null;
  if (quest.type === 'relic') {
    const at = placeOnFloor(8, '%', 'relic');
    objective = { ...at, kind: 'relic' };
  } else if (quest.type === 'curse') {
    const room = rooms[6];
    grid[room.cy][room.cx] = '+';
    objective = { x: room.cx, y: room.cy, kind: 'shrine' };
  }

  const enemies = [];
  function spawn(kind, regionIndex, guardTile) {
    const def = ENEMY_KINDS[kind];
    const room = rooms[regionIndex];
    for (let g = 0; g < 200; g += 1) {
      const x = rng.int(room.x0, room.x1);
      const y = rng.int(room.y0, room.y1);
      const t = grid[y][x];
      if ((t === '.' || t === ',' || t === ':' || t === '`') && !(guardTile && x === guardTile.x && y === guardTile.y)) {
        enemies.push({ x, y, kind, name: def.name, glyph: def.glyph, hp: def.hp, maxHp: def.hp, dmg: def.dmg, fed: 0, guard: !!guardTile });
        return enemies[enemies.length - 1];
      }
    }
    return null;
  }
  // The pass wolf: one ordinary wolf standing in the narrow corridor out
  // of Pinefoot, so the first real decision cannot be walked around for free.
  const passCorridor = corridors[0];
  const guardCell = passCorridor[Math.floor(passCorridor.length / 2)];
  const guardWolf = { x: guardCell[0], y: guardCell[1], kind: 'wolf', name: 'Wolf', glyph: 'w', hp: 6, maxHp: 6, dmg: 2, fed: 0, guard: true };
  enemies.push(guardWolf);
  spawn('goat', 0);
  spawn('wolf', 1);
  spawn('goat', 2);
  spawn('wolf', 3);
  spawn('goat', 4);
  spawn('wolf', 5);
  spawn('crow', 6);
  spawn('crow', 7);
  spawn('wolf', 7);
  spawn('crow', 8);
  if (quest.type === 'beast') {
    const room = rooms[8];
    enemies.push({ x: room.cx, y: room.cy, kind: 'beast', name: 'The Beast', glyph: 'B', hp: 14, maxHp: 14, dmg: 3, fed: 0, guard: false });
  }

  const start = { x: rooms[0].cx, y: rooms[0].cy };
  grid[start.y][start.x] = 'H';

  const state = {
    seed,
    grid,
    elev,
    rooms,
    corridors,
    chasmCells,
    stormCells,
    quest,
    objective,
    tablet,
    player: { x: start.x, y: start.y, hp: PLAYER_MAX_HP, maxHp: PLAYER_MAX_HP },
    start: { ...start },
    rations: START_RATIONS,
    turns: 0,
    gear: { rope: false, cloak: false, lantern: false },
    items,
    enemies,
    log: [
      'The mountain calls. One pass, nine regions, one quest.',
      `Quest: ${quest.title}`,
      `Clue: ${quest.clue}`,
    ],
    prompt: null,
    outcome: null,
    objectiveDone: false,
    returning: false,
    reshaped: false,
    bannerTurns: 0,
    rockslide: null,
    detour: null,
    visited: new Set([0]),
    kills: 0,
    eagle: { x: -4, y: 2, active: false, timer: 30 },
    snow: [],
    cause: null,
  };
  for (let i = 0; i < 40; i += 1) {
    state.snow.push({ x: rng.int(0, MAP_W - 1), y: rng.int(0, MAP_H - 1), drift: rng.int(0, 2) });
  }

  function log(msg) {
    state.log.push(msg);
    if (state.log.length > 6) state.log.shift();
  }

  function tileAt(x, y) {
    if (x < 0 || y < 0 || x >= MAP_W || y >= MAP_H) return WALL;
    return grid[y][x];
  }

  function enemyAt(x, y) {
    return state.enemies.find((e) => e.x === x && e.y === y) || null;
  }

  function itemAt(x, y) {
    return state.items.find((it) => it.x === x && it.y === y) || null;
  }

  function walkable(x, y, gear) {
    const t = tileAt(x, y);
    if (t === WALL || t === PEAK || t === 'T') return false;
    if (t === '~' && !(gear && gear.rope)) return false;
    return true;
  }

  function inStorm(x, y) {
    return tileAt(x, y) === '*';
  }

  function isDark(x, y) {
    return regionOf(x, y) === 7;
  }

  function checkObjective() {
    if (state.objectiveDone) return;
    const p = state.player;
    if (quest.type === 'relic' && objective && p.x === objective.x && p.y === objective.y) {
      state.objectiveDone = true;
      state.returning = true;
      grid[p.y][p.x] = REGIONS[8].floor;
      log('You lift the Sunken Relic. It is cold, and it is yours.');
      log('Now come home: the trailhead waits in Pinefoot.');
      reshapePass();
    } else if (quest.type === 'curse' && objective && p.x === objective.x && p.y === objective.y) {
      state.objectiveDone = true;
      state.returning = true;
      log('You speak the old words. The curse lifts like morning fog.');
      log('Now come home: the trailhead waits in Pinefoot.');
      reshapePass();
    }
  }

  // The return journey: a rockslide seals the pass between Mistwood and
  // Snowline, and a fresh crack opens a longer way around. The mountain
  // is not the same mountain on the way back.
  function reshapePass() {
    if (state.reshaped) return;
    state.reshaped = true;
    state.bannerTurns = 120;
    // The pass from Mistwood to Snowline runs level along this row; the
    // slide seals three of its cells.
    const from = rooms[4];
    const to = rooms[5];
    const slideY = from.cy;
    const slide = [];
    for (let x = from.cx + 1; x <= from.cx + 3; x += 1) {
      if (grid[slideY][x] === '.') {
        grid[slideY][x] = '#';
        slide.push([x, slideY]);
      }
    }
    // The new way: a crack two rows south, around the slide.
    const detour = [];
    const dy = slideY + 2;
    for (let x = from.cx - 1; x <= to.cx + 1; x += 1) {
      if (grid[dy][x] === WALL) {
        grid[dy][x] = '.';
        detour.push([x, dy]);
      }
    }
    for (let y = slideY; y <= dy; y += 1) {
      if (grid[y][from.cx - 1] === WALL) {
        grid[y][from.cx - 1] = '.';
        detour.push([from.cx - 1, y]);
      }
      if (grid[y][to.cx + 1] === WALL) {
        grid[y][to.cx + 1] = '.';
        detour.push([to.cx + 1, y]);
      }
    }
    state.rockslide = slide;
    state.detour = detour;
    // A pine falls across the Mistwood room: the map itself has moved.
    const room = rooms[4];
    if (grid[room.y0][room.cx] === 'T') grid[room.y0][room.cx] = ',';
    log('THE PASS HAS CHANGED — a rockslide seals the old way!');
    log('A fresh crack opens to the south. The long way home.');
  }

  function die(cause) {
    state.cause = cause;
    const visited = [...state.visited].sort((a, b) => a - b).map((i) => i + 1).join(', ');
    state.outcome = {
      kind: 'dead',
      title: 'THE MOUNTAIN KEEPS YOU',
      lines: [
        cause,
        `You reached region ${visited || '1'} of 9. ${state.kills} foe${state.kills === 1 ? '' : 's'} slain in ${state.turns} turns.`,
        state.objectiveDone
          ? `The quest was done — the relic never made it home.`
          : `Quest unfinished: ${quest.title}.`,
        'Press N for a new mountain.',
      ],
    };
    log(cause);
  }

  function win() {
    const visited = [...state.visited].sort((a, b) => a - b).map((i) => i + 1).join(', ');
    state.outcome = {
      kind: 'won',
      title: 'THE MOUNTAIN LETS YOU GO',
      lines: [
        `Quest complete: ${quest.title}.`,
        `You crossed regions ${visited} and came home in ${state.turns} turns.`,
        `${state.kills} foe${state.kills === 1 ? '' : 's'} slain, ${state.rations} ration${state.rations === 1 ? '' : 's'} left.`,
        'Press N for a new mountain.',
      ],
    };
    log('You step onto the trailhead. The mountain lets you go.');
  }

  function enemyTurn() {
    const p = state.player;
    for (const e of [...state.enemies]) {
      if (e.fed > 0) {
        e.fed -= 1;
        const dx = Math.sign(e.x - p.x);
        const dy = Math.sign(e.y - p.y);
        const nx = e.x + (rng.chance(0.7) ? dx : 0);
        const ny = e.y + (rng.chance(0.7) ? dy : 0);
        if (walkable(nx, ny, state.gear) && !enemyAt(nx, ny) && !(nx === p.x && ny === p.y)) {
          e.x = nx;
          e.y = ny;
        }
        continue;
      }
      const dist = Math.abs(e.x - p.x) + Math.abs(e.y - p.y);
      // A guard holds its post: it never chases, so the pass wolf is
      // always standing in the narrow corridor when the climber meets it.
      if (e.guard && dist !== 1) continue;
      if (dist === 1) {
        p.hp -= e.dmg;
        log(`${e.name} bites you for ${e.dmg}. (${p.hp}/${p.maxHp} HP)`);
        if (p.hp <= 0) {
          p.hp = 0;
          die(`Slain by ${e.name === 'The Beast' ? 'the Beast' : `a ${e.name.toLowerCase()}`} on the pass.`);
          return;
        }
      } else if (dist <= 6) {
        const dx = Math.sign(p.x - e.x);
        const dy = Math.sign(p.y - e.y);
        const stepXFirst = rng.chance(0.5);
        const tries = stepXFirst ? [[dx, 0], [0, dy]] : [[0, dy], [dx, 0]];
        for (const [sx, sy] of tries) {
          const nx = e.x + sx;
          const ny = e.y + sy;
          if (walkable(nx, ny, state.gear) && !enemyAt(nx, ny) && !(nx === p.x && ny === p.y)) {
            e.x = nx;
            e.y = ny;
            break;
          }
        }
      } else if (rng.chance(0.3)) {
        const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
        const [sx, sy] = rng.pick(dirs);
        const nx = e.x + sx;
        const ny = e.y + sy;
        if (walkable(nx, ny, state.gear) && !enemyAt(nx, ny) && !(nx === p.x && ny === p.y)) {
          e.x = nx;
          e.y = ny;
        }
      }
    }
  }

  function afterPlayerTurn() {
    const p = state.player;
    state.turns += 1;
    if (state.bannerTurns > 0) state.bannerTurns -= 1;
    // The storm bites anyone crossing it without a cloak.
    if (inStorm(p.x, p.y) && !state.gear.cloak) {
      p.hp -= 1;
      log(`The storm bites (-1 HP). (${p.hp}/${p.maxHp} HP)`);
      if (p.hp <= 0) {
        p.hp = 0;
        die('Frozen in the storm on the Snowline.');
        return;
      }
    }
    // A small living moment: an eagle crosses the high sky now and then.
    const eagle = state.eagle;
    if (!eagle.active) {
      eagle.timer -= 1;
      if (eagle.timer <= 0) {
        eagle.active = true;
        eagle.x = -2;
        eagle.y = 2;
      }
    } else {
      eagle.x += 1;
      if (eagle.x > MAP_W + 2) {
        eagle.active = false;
        eagle.timer = 40 + rng.int(0, 30);
      }
    }
    for (const flake of state.snow) {
      flake.y += 1;
      flake.x += flake.drift - 1;
      if (flake.y >= MAP_H) {
        flake.y = 0;
        flake.x = rng.int(0, MAP_W - 1);
      }
      if (flake.x < 0) flake.x = MAP_W - 1;
      if (flake.x >= MAP_W) flake.x = 0;
    }
    enemyTurn();
    if (state.outcome) return;
    // Coming home with the quest done ends the run.
    if (state.objectiveDone && p.x === state.start.x && p.y === state.start.y) win();
  }

  function tryMove(dx, dy) {
    if (state.outcome || state.prompt) return;
    const p = state.player;
    const nx = p.x + dx;
    const ny = p.y + dy;
    const foe = enemyAt(nx, ny);
    if (foe) {
      state.prompt = {
        enemy: foe,
        title: foe.guard
          ? `A ${foe.name.toUpperCase()} BLOCKS THE PASS`
          : `A ${foe.name.toUpperCase()} BARS THE WAY`,
      };
      log(`A ${foe.name} blocks you. Choose: fight, feed, or go around.`);
      return;
    }
    const t = tileAt(nx, ny);
    if (!walkable(nx, ny, state.gear)) {
      if (t === '~') log('The chasm yawns. You need a rope to cross.');
      else if (t === 'T') log('A pine blocks the way.');
      else log('Rock. No way through.');
      return;
    }
    p.x = nx;
    p.y = ny;
    state.visited.add(regionOf(nx, ny));
    const item = itemAt(nx, ny);
    if (item) {
      if (item.kind === 'rope' || item.kind === 'cloak' || item.kind === 'lantern') {
        state.gear[item.kind] = true;
        const def = GEAR.find((g) => g.kind === item.kind);
        log(`You take the ${def.name} — ${def.blurb}.`);
        grid[ny][nx] = '.';
        state.items = state.items.filter((it) => it !== item);
      } else if (item.kind === 'tablet') {
        log(`The tablet reads: "${quest.clue}"`);
      }
    }
    checkObjective();
    if (!state.outcome) afterPlayerTurn();
  }

  function fight() {
    const pr = state.prompt;
    if (!pr) return;
    const foe = pr.enemy;
    const p = state.player;
    const hit = PLAYER_HIT + rng.int(0, 1);
    foe.hp -= hit;
    log(`You strike the ${foe.name} for ${hit}. (${Math.max(0, foe.hp)}/${foe.maxHp})`);
    if (foe.hp <= 0) {
      state.enemies = state.enemies.filter((e) => e !== foe);
      state.kills += 1;
      log(`The ${foe.name} falls. The way is open.`);
      if (foe.kind === 'beast') {
        state.objectiveDone = true;
        state.returning = true;
        log('The Beast is driven out. The Summit is quiet.');
        log('Now come home: the trailhead waits in Pinefoot.');
        reshapePass();
      }
      state.prompt = null;
      afterPlayerTurn();
      return;
    }
    p.hp -= foe.dmg;
    log(`The ${foe.name} bites back for ${foe.dmg}. (${p.hp}/${p.maxHp} HP)`);
    if (p.hp <= 0) {
      p.hp = 0;
      state.prompt = null;
      die(`Slain by ${foe.name === 'The Beast' ? 'the Beast' : `a ${foe.name.toLowerCase()}`} in single combat.`);
      return;
    }
    afterPlayerTurn();
  }

  function tossRation() {
    const pr = state.prompt;
    if (!pr) return;
    if (state.rations <= 0) {
      log('No rations left to toss.');
      return;
    }
    const foe = pr.enemy;
    state.rations -= 1;
    foe.fed = 12;
    log(`You toss a ration. The ${foe.name} sniffs it, then wanders off, fed. (${state.rations} left)`);
    state.prompt = null;
    afterPlayerTurn();
  }

  function stepBack() {
    const pr = state.prompt;
    if (!pr) return;
    // Give ground for real: one step away from the foe, when the ground
    // allows it. Straight back first; if that cell is rock or held by
    // another foe, a sidestep that still puts distance between you and the
    // foe will do. The long way around starts with not standing
    // nose-to-nose with the thing that blocks the pass — and it costs a
    // turn, like every other answer to a foe.
    const foe = pr.enemy;
    const p = state.player;
    const here = Math.abs(p.x - foe.x) + Math.abs(p.y - foe.y);
    const away = [Math.sign(p.x - foe.x), Math.sign(p.y - foe.y)];
    const tries = [[away[0], away[1]], [1, 0], [-1, 0], [0, 1], [0, -1]];
    let best = null;
    for (const [dx, dy] of tries) {
      if (dx === 0 && dy === 0) continue;
      const nx = p.x + dx;
      const ny = p.y + dy;
      const dist = Math.abs(nx - foe.x) + Math.abs(ny - foe.y);
      if (dist <= here) continue;
      if (!walkable(nx, ny, state.gear) || enemyAt(nx, ny)) continue;
      if (!best || dist > best.dist) best = { x: nx, y: ny, dist };
    }
    if (best) {
      p.x = best.x;
      p.y = best.y;
      state.visited.add(regionOf(best.x, best.y));
      log('You step back from the foe. The long way around will cost turns — but not blood.');
    } else {
      log('No room to step back — you hold your ground and look for the long way around.');
    }
    state.prompt = null;
    afterPlayerTurn();
  }

  function wait() {
    if (state.outcome || state.prompt) return;
    log('You catch your breath.');
    afterPlayerTurn();
  }

  function rest() {
    if (state.outcome || state.prompt) return;
    const p = state.player;
    const near = state.enemies.some((e) => Math.abs(e.x - p.x) + Math.abs(e.y - p.y) <= 1);
    if (near) {
      log('Too close to danger to rest.');
      return;
    }
    p.hp = Math.min(p.maxHp, p.hp + 2);
    log(`You rest a while. (+2 HP, ${p.hp}/${p.maxHp})`);
    afterPlayerTurn();
  }

  const api = {
    state,
    regionOf,
    tileAt,
    enemyAt,
    itemAt,
    walkable,
    inStorm,
    isDark,
    tryMove,
    fight,
    tossRation,
    stepBack,
    wait,
    rest,
    log,
    // A fresh mountain from the same seed: rebuild and swap every method
    // and the state onto this same object, so callers keep their reference.
    reset() {
      const fresh = createWorld(seed);
      for (const k of Object.keys(fresh)) {
        if (k !== 'reset') api[k] = fresh[k];
      }
    },
  };
  return api;
}
