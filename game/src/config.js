// Shared constants for When the Mountain Calls: the board size, the player's
// starting shape, and the fixed lists (regions, quests, gear) the world draws
// from. Nothing here knows about the canvas or the keyboard.
export const MAP_W = 64;
export const MAP_H = 36;

export const PLAYER_MAX_HP = 20;
export const PLAYER_HIT = 3;
export const START_RATIONS = 3;

// The pass is a 3x3 grid of regions; each entry is [x, y, width, height]
// in map cells. The right column is one cell wider so the board fills out.
export const REGIONS = [
  { x: 0,  y: 0,  w: 21, h: 12, name: 'Pinefoot',    floor: ',', theme: 'meadow' },
  { x: 21, y: 0,  w: 21, h: 12, name: 'Goat Hollow', floor: '.', theme: 'scree' },
  { x: 42, y: 0,  w: 22, h: 12, name: 'Scree Field', floor: ':', theme: 'scree' },
  { x: 0,  y: 12, w: 21, h: 12, name: 'The Chasm',   floor: '.', theme: 'stone' },
  { x: 21, y: 12, w: 21, h: 12, name: 'Mistwood',    floor: '.', theme: 'pines' },
  { x: 42, y: 12, w: 22, h: 12, name: 'Snowline',    floor: '`', theme: 'snow' },
  { x: 0,  y: 24, w: 21, h: 12, name: 'The Shrine',   floor: '.', theme: 'stone' },
  { x: 21, y: 24, w: 21, h: 12, name: 'The Dark Cut', floor: '.', theme: 'dark' },
  { x: 42, y: 24, w: 22, h: 12, name: 'The Summit',   floor: '`', theme: 'snow' },
];

// One quest per seed. The clue is always true and always names the place.
export const QUESTS = [
  {
    type: 'relic',
    title: 'Recover the Sunken Relic',
    detail: 'Carry the relic back to the trailhead.',
    clue: 'The relic sleeps beneath the white pines of the Summit.',
    targetRegion: 8,
  },
  {
    type: 'curse',
    title: 'Break the Curse of the Shrine',
    detail: 'Stand at the old shrine and break the curse.',
    clue: 'The curse breaks where the old shrine stands, far west.',
    targetRegion: 6,
  },
  {
    type: 'beast',
    title: 'Drive Out the Beast',
    detail: 'Slay the beast that dens on the Summit, then come home.',
    clue: 'The beast dens where the old pass ends, on the Summit.',
    targetRegion: 8,
  },
];

// Gear, in the order a climber meets it: rope before the chasm, cloak
// before the storm, lantern before the dark.
export const GEAR = [
  { kind: 'rope',   glyph: 'R', name: 'Rope',   blurb: 'cross the chasm' },
  { kind: 'cloak',  glyph: 'C', name: 'Cloak',  blurb: 'ignore the storm' },
  { kind: 'lantern', glyph: 'L', name: 'Lantern', blurb: 'see in the dark' },
];

export const ENEMY_KINDS = {
  wolf:  { glyph: 'w', hp: 6,  dmg: 2, name: 'Wolf' },
  goat:  { glyph: 'g', hp: 4,  dmg: 1, name: 'Mountain Goat' },
  crow:  { glyph: 'c', hp: 2,  dmg: 1, name: 'Stone Crow' },
  beast: { glyph: 'B', hp: 14, dmg: 3, name: 'The Beast' },
};
