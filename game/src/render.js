// Paints the mountain on a canvas: the map on the left, the quest panel on
// the right, and the title / choice / end overlays. Every colour comes from
// the cell's elevation and terrain, so the slope reads as one smooth grade
// from green valley to white summit.
import { MAP_W, MAP_H, REGIONS } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_OVER = 'over';
export const SCREEN_WIN = 'won';

const CELL_W = 15;
const CELL_H = 19;
const MAP_X = 8;
const MAP_Y = 8;
const PANEL_X = 976;
const PANEL_W = 296;
const CANVAS_W = 1280;
const CANVAS_H = 720;

const INK = '#d8dcc8';
const DIM = '#7d8468';
const AMBER = '#e8b34b';
const PALE = '#9fb4c8';

const GLYPH_COLOR = {
  '#': '#4a5266',
  '^': '#8d97ad',
  '.': '#8a8f7a',
  ',': '#7fae62',
  ':': '#9a938a',
  '`': '#dfe6ee',
  T: '#4f8f4a',
  '~': '#5fa8c8',
  '*': '#a8d8f0',
  H: '#e8b34b',
  '+': '#e8d27a',
  '?': '#e8d27a',
  R: '#e8b34b',
  C: '#7fb8a8',
  L: '#e8d27a',
  '%': '#ffd94a',
  w: '#c86a4a',
  g: '#c8b48a',
  c: '#9a9aa8',
  B: '#d84a3a',
  '@': '#ffd94a',
};

function lerp(a, b, t) {
  return Math.round(a + (b - a) * t);
}

function elevationBg(e) {
  // Valley green -> slate -> pale summit, one continuous grade.
  const stops = [
    [0.0, [16, 32, 22]],
    [0.4, [24, 34, 44]],
    [0.7, [40, 48, 66]],
    [1.0, [58, 66, 84]],
  ];
  for (let i = 0; i < stops.length - 1; i += 1) {
    const [t0, c0] = stops[i];
    const [t1, c1] = stops[i + 1];
    if (e >= t0 && e <= t1) {
      const t = (e - t0) / (t1 - t0);
      return `rgb(${lerp(c0[0], c1[0], t)},${lerp(c0[1], c1[1], t)},${lerp(c0[2], c1[2], t)})`;
    }
  }
  return 'rgb(58,66,84)';
}

function wrap(ctx, text, maxWidth) {
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

export function createRenderer(canvas) {
  canvas.width = CANVAS_W;
  canvas.height = CANVAS_H;
  const ctx = canvas.getContext('2d');

  function drawMap(world) {
    const st = world.state;
    const p = st.player;
    ctx.fillStyle = '#0b0e14';
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    ctx.font = '15px "Courier New", monospace';
    ctx.textBaseline = 'middle';
    for (let y = 0; y < MAP_H; y += 1) {
      for (let x = 0; x < MAP_W; x += 1) {
        const px = MAP_X + x * CELL_W;
        const py = MAP_Y + y * CELL_H;
        const glyph = st.grid[y][x];
        const dark = world.isDark(x, y) && !st.gear.lantern && Math.abs(x - p.x) + Math.abs(y - p.y) > 3;
        ctx.fillStyle = dark ? '#0d1017' : elevationBg(st.elev[y][x]);
        ctx.fillRect(px, py, CELL_W, CELL_H);
        if (glyph === '#' || glyph === '^' || glyph === '.' || glyph === ',' || glyph === ':' || glyph === '`') {
          ctx.fillStyle = dark ? '#232833' : GLYPH_COLOR[glyph];
          ctx.fillText(glyph, px + CELL_W / 2, py + CELL_H / 2 + 1);
        } else {
          ctx.fillStyle = dark ? '#2a2f3a' : GLYPH_COLOR[glyph] || INK;
          ctx.fillText(glyph, px + CELL_W / 2, py + CELL_H / 2 + 1);
        }
      }
    }
    // Faint region seams, so the nine regions read at a glance.
    ctx.strokeStyle = 'rgba(255,255,255,0.07)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 3; i += 1) {
      const bx = MAP_X + REGIONS[i * 3].x * CELL_W;
      ctx.beginPath();
      ctx.moveTo(bx, MAP_Y);
      ctx.lineTo(bx, MAP_Y + MAP_H * CELL_H);
      ctx.stroke();
    }
    for (let i = 1; i < 3; i += 1) {
      const by = MAP_Y + REGIONS[i * 3].y * CELL_H;
      ctx.beginPath();
      ctx.moveTo(MAP_X, by);
      ctx.lineTo(MAP_X + MAP_W * CELL_W, by);
      ctx.stroke();
    }
    // Region numbers, dim, at each room's corner.
    ctx.fillStyle = 'rgba(216,220,200,0.45)';
    ctx.font = 'bold 12px "Courier New", monospace';
    for (let i = 0; i < REGIONS.length; i += 1) {
      const room = st.rooms[i];
      ctx.fillText(String(i + 1), MAP_X + room.x0 * CELL_W + 2, MAP_Y + room.y0 * CELL_H + 8);
    }
    // Enemies, items already drawn as glyphs; the player gets a bright cell.
    ctx.font = '15px "Courier New", monospace';
    for (const e of st.enemies) {
      const dark = world.isDark(e.x, e.y) && !st.gear.lantern && Math.abs(e.x - p.x) + Math.abs(e.y - p.y) > 3;
      if (dark) continue;
      ctx.fillStyle = GLYPH_COLOR[e.glyph] || INK;
      if (e.kind === 'beast') ctx.font = 'bold 17px "Courier New", monospace';
      ctx.fillText(e.glyph, MAP_X + e.x * CELL_W + CELL_W / 2, MAP_Y + e.y * CELL_H + CELL_H / 2 + 1);
      if (e.kind === 'beast') ctx.font = '15px "Courier New", monospace';
    }
    ctx.fillStyle = 'rgba(255,217,74,0.28)';
    ctx.fillRect(MAP_X + p.x * CELL_W, MAP_Y + p.y * CELL_H, CELL_W, CELL_H);
    ctx.fillStyle = GLYPH_COLOR['@'];
    ctx.font = 'bold 16px "Courier New", monospace';
    ctx.fillText('@', MAP_X + p.x * CELL_W + CELL_W / 2, MAP_Y + p.y * CELL_H + CELL_H / 2 + 1);
    // The eagle, when it crosses the high sky.
    if (st.eagle.active && st.eagle.x >= 0 && st.eagle.x < MAP_W) {
      ctx.fillStyle = '#e8e4d8';
      ctx.font = '15px "Courier New", monospace';
      ctx.fillText('E', MAP_X + st.eagle.x * CELL_W + CELL_W / 2, MAP_Y + st.eagle.y * CELL_H + CELL_H / 2);
    }
    // Drifting snow, one small living moment on the high ground.
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    for (const flake of st.snow) {
      ctx.fillRect(MAP_X + flake.x * CELL_W + 6, MAP_Y + flake.y * CELL_H + 8, 2, 2);
    }
    // The changed pass: the rockslide reads as fresh rubble, the detour
    // as a new-cut track.
    if (st.rockslide) {
      ctx.fillStyle = 'rgba(232,179,75,0.9)';
      ctx.font = 'bold 12px "Courier New", monospace';
      const [sx, sy] = st.rockslide[0];
      ctx.fillText('ROCKSLIDE', MAP_X + sx * CELL_W - 10, MAP_Y + (sy - 1) * CELL_H + 8);
    }
  }

  function drawPanel(world) {
    const st = world.state;
    const p = st.player;
    const region = world.regionOf(p.x, p.y);
    let y = MAP_Y + 4;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    function header(text) {
      ctx.fillStyle = AMBER;
      ctx.font = 'bold 14px "Courier New", monospace';
      ctx.fillText(text, PANEL_X, y);
      y += 19;
    }
    function line(text, color) {
      ctx.fillStyle = color || INK;
      ctx.font = '14px "Courier New", monospace';
      const lines = wrap(ctx, text, PANEL_W - 4);
      for (const ln of lines) {
        ctx.fillText(ln, PANEL_X, y);
        y += 17;
      }
    }
    function gap(n) {
      y += n || 8;
    }

    ctx.fillStyle = AMBER;
    ctx.font = 'bold 15px "Courier New", monospace';
    ctx.fillText('WHEN THE MOUNTAIN', PANEL_X, y);
    y += 18;
    ctx.fillText('CALLS', PANEL_X, y);
    y += 22;
    header('— THE PASS —');
    line(`Seed ${st.seed}   Region ${region + 1}/9`);
    line(REGIONS[region].name, PALE);
    gap();
    header('— QUEST —');
    line(st.quest.title);
    line(st.quest.detail, DIM);
    line(st.objectiveDone ? 'Done — come home to the trailhead.' : 'Not yet done.', st.objectiveDone ? '#7fae62' : DIM);
    gap();
    header('— TRUE CLUE —');
    line(`"${st.quest.clue}"`, '#e8d27a');
    gap();
    header('— GEAR —');
    for (const g of ['rope', 'cloak', 'lantern']) {
      const def = { rope: ['R', 'Rope'], cloak: ['C', 'Cloak'], lantern: ['L', 'Lantern'] }[g];
      line(`${st.gear[g] ? '[x]' : '[ ]'} ${def[0]} ${def[1]}`, st.gear[g] ? '#7fae62' : DIM);
    }
    gap();
    header('— YOU —');
    const hpBar = '#'.repeat(Math.ceil((p.hp / p.maxHp) * 10)) + '-'.repeat(10 - Math.ceil((p.hp / p.maxHp) * 10));
    line(`HP ${p.hp}/${p.maxHp} [${hpBar}]`, p.hp <= 5 ? '#d84a3a' : INK);
    line(`Rations ${st.rations}   Turns ${st.turns}   Foes ${st.kills}`);
    gap();
    header('— TRAIL LOG —');
    ctx.font = '13px "Courier New", monospace';
    for (const msg of st.log.slice(-6)) {
      const lines = wrap(ctx, msg, PANEL_W - 4);
      for (const ln of lines) {
        ctx.fillStyle = DIM;
        ctx.fillText(ln, PANEL_X, y);
        y += 16;
      }
    }
    gap();
    ctx.fillStyle = DIM;
    ctx.font = '12px "Courier New", monospace';
    ctx.fillText('Arrows/WASD move . wait', PANEL_X, y);
    y += 15;
    ctx.fillText('R rest  F fight  T toss', PANEL_X, y);
    y += 15;
    ctx.fillText('N new mountain', PANEL_X, y);
    ctx.textAlign = 'left';
  }

  function drawBanner(world) {
    const st = world.state;
    if (st.bannerTurns > 0 && !st.outcome) {
      ctx.fillStyle = 'rgba(20,12,4,0.92)';
      ctx.fillRect(MAP_X, MAP_Y, MAP_W * CELL_W, 26);
      ctx.strokeStyle = AMBER;
      ctx.strokeRect(MAP_X + 0.5, MAP_Y + 0.5, MAP_W * CELL_W - 1, 25);
      ctx.fillStyle = AMBER;
      ctx.font = 'bold 14px "Courier New", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('!! THE PASS HAS CHANGED — A ROCKSLIDE SEALS THE OLD WAY !!', MAP_X + (MAP_W * CELL_W) / 2, MAP_Y + 13);
      ctx.textAlign = 'left';
    }
  }

  function drawPrompt(world) {
    const st = world.state;
    const pr = st.prompt;
    if (!pr) return;
    const foe = pr.enemy;
    const boxW = 560;
    const boxH = 118;
    const bx = MAP_X + (MAP_W * CELL_W - boxW) / 2;
    const by = MAP_Y + MAP_H * CELL_H - boxH - 12;
    ctx.fillStyle = 'rgba(12,10,8,0.96)';
    ctx.fillRect(bx, by, boxW, boxH);
    ctx.strokeStyle = '#c86a4a';
    ctx.lineWidth = 2;
    ctx.strokeRect(bx + 1, by + 1, boxW - 2, boxH - 2);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    let y = by + 10;
    ctx.fillStyle = '#e8b34b';
    ctx.font = 'bold 16px "Courier New", monospace';
    ctx.fillText(pr.title, bx + 16, y);
    y += 24;
    ctx.fillStyle = INK;
    ctx.font = '14px "Courier New", monospace';
    ctx.fillText(`${foe.name} — ${foe.hp}/${foe.maxHp} HP. You: ${st.player.hp}/${st.player.maxHp} HP.`, bx + 16, y);
    y += 22;
    ctx.fillText('F  Fight it — you strike 3, it bites back.', bx + 16, y);
    y += 20;
    ctx.fillText(`T  Toss a ration (${st.rations} left) — it wanders off, fed.`, bx + 16, y);
    y += 20;
    ctx.fillText('D  Step back — take the long way around.', bx + 16, y);
  }

  function drawOverlay(title, lines, accent) {
    ctx.fillStyle = 'rgba(6,8,12,0.72)';
    ctx.fillRect(MAP_X, MAP_Y, MAP_W * CELL_W, MAP_H * CELL_H);
    const cx = MAP_X + (MAP_W * CELL_W) / 2;
    ctx.textAlign = 'center';
    ctx.fillStyle = accent || AMBER;
    ctx.font = 'bold 34px "Courier New", monospace';
    ctx.textBaseline = 'top';
    ctx.fillText(title, cx, MAP_Y + 130);
    ctx.fillStyle = INK;
    ctx.font = '16px "Courier New", monospace';
    let y = MAP_Y + 200;
    for (const ln of lines) {
      ctx.fillText(ln, cx, y);
      y += 26;
    }
    ctx.textAlign = 'left';
  }

  function draw(world, screen) {
    drawMap(world);
    drawPanel(world);
    drawBanner(world);
    if (screen === SCREEN_TITLE) {
      drawOverlay('WHEN THE MOUNTAIN CALLS', [
        'An ASCII roguelike in nine regions.',
        `Quest: ${world.state.quest.title}`,
        `"${world.state.quest.clue}"`,
        '',
        'Press ENTER to climb. Arrows or WASD to move.',
        'Gear opens the way. Death ends the run.',
      ]);
    } else if (screen === SCREEN_OVER || screen === SCREEN_WIN) {
      const o = world.state.outcome;
      if (o) drawOverlay(o.title, o.lines, o.kind === 'won' ? '#7fae62' : '#d84a3a');
    } else {
      drawPrompt(world);
    }
    // Controls strip under the map.
    ctx.fillStyle = DIM;
    ctx.font = '13px "Courier New", monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('Arrows / WASD — move    . — wait    R — rest    F / T / D — when a foe blocks the pass    N — new mountain', MAP_X, MAP_Y + MAP_H * CELL_H + 6);
    // Credits line: original work, no borrowed art. Wrapped to the panel
    // so it never runs off the canvas edge.
    ctx.fillStyle = 'rgba(125,132,104,0.8)';
    ctx.font = '11px "Courier New", monospace';
    const credit = 'WHEN THE MOUNTAIN CALLS — an original ASCII roguelike, written fresh for make.fun. No borrowed art, music or code.';
    const creditLines = wrap(ctx, credit, PANEL_W - 4);
    let cy = CANVAS_H - 18 - (creditLines.length - 1) * 13;
    for (const ln of creditLines) {
      ctx.fillText(ln, PANEL_X, cy);
      cy += 13;
    }
  }

  return { draw };
}
