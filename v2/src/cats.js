// @ts-check
// STARSHIP CAT CITY v2 — Procedural 16x18 (14x16 active) Micro-Chibi Cat Astronaut
// 5-Layer Monochrome Ink-Wash Paperdoll Renderer + 5-Personality FSM + SSR & Impostor Specials.

// ---- 1. Exact Shared Grid Constants (synced with world.js & render.js) ----
export const SHIP_X = 48;
export const SHIP_RIGHT = 320;
export const ELEV_X = 72;
export const COL_X = [92, 204];
export const COL_W = 108;
export const MERGED_W = 220;
export const DECK0_Y = 220;
export const DECK_H = 58;
export const deckFloorY = (deck) => DECK0_Y + (deck + 1) * DECK_H - 8;

// ---- 2. Pure Monochrome Ink-Wash Palette (ZERO color, ZERO pure #000000) ----
// Token indices: 0=transparent, 1=K(ink), 2=D(dark), 3=M(mid), 4=L(light), 5=W(chalk), 6=E(emissive bright), 7=G(emissive glass)
export const CAT_TONES = [
  0,        // 0: transparent
  0x1a1a1a, // 1: K — crisp 1px dark ink outline & dot eyes
  0x4a4a4a, // 2: D — dark charcoal patches, hat bands, dark gear
  0x8a8a8a, // 3: M — mid-gray stripes, beanie ribs, steel shading
  0xc8c8c8, // 4: L — light silver suit, subtle shading
  0xf4f4f4, // 5: W — bright chalk white face/fur
  0xf4f4f4, // 6: E — emissive bright highlight (SSR halo, visor glint, alien eyes)
  0xd8d8d8, // 7: G — emissive soft glass/aura
];

const CHAR_TO_TONE = {
  '.': 0, ' ': 0,
  'K': 1, 'D': 2, 'M': 3, 'L': 4, 'W': 5, 'E': 6, 'G': 7,
};

export const CAT_W = 16;
export const CAT_H = 18;

// ---- 3. Combinatorial Trait Tables ----
export const EAR_TYPES = ['pointy', 'folded', 'tall', 'notched'];
export const FUR_PATTERNS = ['chalk', 'cow', 'tabby', 'siamese'];
export const EXPRESSIONS = ['dot', 'star', 'deadpan', 'happy', 'shades', 'shock'];
export const HATS = ['beanie', 'helmet', 'chef', 'hardhat', 'captain', 'fish_top', 'antenna', 'crown'];
export const PROPS = ['wrench', 'spatula', 'fish', 'mug', 'welder', 'box', 'laser', 'scanner'];

export const PERSONALITIES = {
  WORKAHOLIC: {
    id: 'WORKAHOLIC',
    label: 'WORKAHOLIC',
    speedMult: 1.35,
    outputMult: 1.25,
    prefProp: 'prop_toolrack',
    defaultExpr: 'dot',
    prefHats: ['hardhat', 'beanie', 'antenna'],
    prefTools: ['wrench', 'welder', 'scanner'],
    bubbles: ['WORK!', 'GO!', 'WELD!', 'HUSTLE!'],
  },
  SLACKER: {
    id: 'SLACKER',
    label: 'SLACKER',
    speedMult: 0.84,
    outputMult: 0.92,
    prefProp: 'prop_pillow',
    defaultExpr: 'deadpan',
    prefHats: ['beanie', 'fish_top'],
    prefTools: ['mug', 'fish'],
    bubbles: ['Zzz', '5 MIN', 'NAP~', 'YAWN..'],
  },
  FOODIE: {
    id: 'FOODIE',
    label: 'FOODIE',
    speedMult: 1.06,
    outputMult: 1.05,
    prefProp: 'prop_fish_stack',
    defaultExpr: 'happy',
    prefHats: ['chef', 'fish_top', 'beanie'],
    prefTools: ['fish', 'spatula', 'mug'],
    bubbles: ['FISH?', 'YUM!', 'TUNA!', 'SNACK!'],
  },
  BOX_LOVER: {
    id: 'BOX_LOVER',
    label: 'BOX LOVER',
    speedMult: 0.96,
    outputMult: 1.02,
    prefProp: 'prop_box',
    defaultExpr: 'dot',
    prefHats: ['beanie', 'crown', 'hardhat'],
    prefTools: ['box', 'mug'],
    bubbles: ['BOX!', 'IF I FIT', 'COZY!', 'MINE!'],
  },
  CURIOUS: {
    id: 'CURIOUS',
    label: 'CURIOUS',
    speedMult: 1.12,
    outputMult: 1.08,
    prefProp: 'prop_plant',
    defaultExpr: 'star',
    prefHats: ['helmet', 'antenna', 'captain'],
    prefTools: ['scanner', 'laser', 'wrench'],
    bubbles: ['OOO!', 'STAR!', 'SHINY!', 'WHOA!'],
  },
};

export const PERSONALITY_KEYS = Object.keys(PERSONALITIES);

export const SSR_ARCHETYPES = [
  {
    id: 'four_arm_chef',
    name: '4-ARM CHEF',
    hat: 'chef',
    prop: 'spatula',
    expr: 'star',
    ear: 'pointy',
    fur: 'chalk',
    personality: 'FOODIE',
    bubbles: ['4X WOK!', 'MICHELIN!', 'SIZZLE!'],
  },
  {
    id: 'captain_shades',
    name: 'CAPTAIN SHADES',
    hat: 'captain',
    prop: 'laser',
    expr: 'shades',
    ear: 'tall',
    fur: 'cow',
    personality: 'WORKAHOLIC',
    bubbles: ['FULL AHEAD!', 'COOL.', 'ENGAGE!'],
  },
  {
    id: 'glow_core_cat',
    name: 'GLOW CORE CAT',
    hat: 'crown',
    prop: 'scanner',
    expr: 'star',
    ear: 'notched',
    fur: 'siamese',
    personality: 'CURIOUS',
    bubbles: ['RADIANT!', 'OVERDRIVE!', 'PURR~'],
  },
];

const CAT_NAMES = [
  'MOCHI', 'BEAN', 'SOOT', 'INKY', 'TOFU', 'NIBBLE', 'BOLT', 'PIP',
  'MISO', 'DUST', 'CHIP', 'LUNA', 'TUNA', 'NOODLE', 'KIP', 'SPROUT',
  'PEBBLE', 'ORBIT', 'COSMO', 'FIZZ', 'CRUMB', 'BLIP', 'ZIGGY', 'PAWS',
];

// ---- 4. Hand-Crafted Pixel-Exact 16x18 ASCII Grids (2-Head-Tall Micro-Chibi) ----
// Proportions match the reference: HUGE round head (11x9px, ~68% height), crisp 1px dark outline,
// tiny stubby 4px spacesuit torso + 2 tiny stubby feet at y=16..17, curved tail on left.

// Head shell (placed at y=5..13 normally, offset by headDy for idle breathe / walk bounce / nap)
// Uses 'W' for base fur so fur pattern pass can cleanly recolor head pixels without touching outline 'K'!
const HEAD_GRID = [
  '....KKKKKKK.....', // y+0 (y=5)
  '...KWWWWWWWK....', // y+1 (y=6)
  '..KWWWWWWWWWK...', // y+2 (y=7)
  '..KWWWWWWWWWK...', // y+3 (y=8)
  '..KWWWWWWWWWK...', // y+4 (y=9)
  '..KWWWWWWWWWK...', // y+5 (y=10)
  '..KWWWWWWWWWK...', // y+6 (y=11)
  '...KWWWWWWWK....', // y+7 (y=12)
  '....KKKKKKK.....', // y+8 (y=13)
];

// 3 Base Body Anims x 2 Frames + Curled Nap (2 Frames) — full 16x18 lower body + tail layers
// Drawn BEFORE head so the huge round head sits cleanly over the collar!
const BODY_ANIMS = {
  idle: [
    // Frame 0: upright stubby spacesuit, tail curled up, two tiny stubby feet on y=17
    {
      headDy: 0,
      propDx: 0,
      propDy: 0,
      grid: [
        '................', // 0
        '................', // 1
        '................', // 2
        '................', // 3
        '................', // 4
        '................', // 5
        '................', // 6
        '................', // 7
        '................', // 8
        '................', // 9
        '................', // 10
        '.KK.............', // 11 tail tip
        'KWWK............', // 12 tail
        '.KWWKKKKKKK.....', // 13 tail join + neck
        '..KKKLLWLLK.....', // 14 stubby torso
        '...KKLMWMLKK....', // 15 tiny stubby arms + suit belt
        '....KLLKLLK.....', // 16 stubby legs
        '....KKK.KKK.....', // 17 tiny stubby feet
      ],
    },
    // Frame 1: 1px cute breathe squish (head drops 1px, tail sways down 1px)
    {
      headDy: 1,
      propDx: 0,
      propDy: 1,
      grid: [
        '................', // 0
        '................', // 1
        '................', // 2
        '................', // 3
        '................', // 4
        '................', // 5
        '................', // 6
        '................', // 7
        '................', // 8
        '................', // 9
        '................', // 10
        '................', // 11
        '.KK.............', // 12 tail tip lowered 1px
        'KWWK............', // 13
        '.KWWKLLWLLK.....', // 14 compressed torso
        '..KKKLMWMLKK....', // 15 stubby arms
        '....KLLKLLK.....', // 16
        '....KKK.KKK.....', // 17
      ],
    },
  ],
  walk: [
    // Frame 0: left stubby foot planted at y=17, right stubby foot lifted 1px to y=16, bouncy tail
    {
      headDy: 0,
      propDx: 0,
      propDy: 0,
      grid: [
        '................', // 0
        '................', // 1
        '................', // 2
        '................', // 3
        '................', // 4
        '................', // 5
        '................', // 6
        '................', // 7
        '................', // 8
        '................', // 9
        '.KK.............', // 10 bouncy tail
        'KWWK............', // 11
        '.KWWK...........', // 12
        '..KKKLLLLLK.....', // 13
        '...KKLLWLLKK....', // 14
        '....KLMWMLK.....', // 15
        '...KLLKKLKK.....', // 16 left stepping down, right foot lifted cleanly
        '...KKK..........', // 17 left foot planted on floor
      ],
    },
    // Frame 1: bouncy hop (head -1px), left foot lifted 1px, right foot planted at y=17
    {
      headDy: -1,
      propDx: 1,
      propDy: -1,
      grid: [
        '................', // 0
        '................', // 1
        '................', // 2
        '................', // 3
        '................', // 4
        '................', // 5
        '................', // 6
        '................', // 7
        '................', // 8
        '................', // 9
        '................', // 10
        '.KK.............', // 11
        'KWWK............', // 12
        '.KWWKLLLLLK.....', // 13
        '...KKLLWLLKK....', // 14
        '....KLMWMLK.....', // 15
        '....KKLKKLLK....', // 16 left lifted cleanly, right stepping down
        '.........KKK....', // 17 right foot planted on floor
      ],
    },
  ],
  work: [
    // Frame 0: crouched forward working pose, front paw raised holding tool
    {
      headDy: 1,
      propDx: 1,
      propDy: 0,
      grid: [
        '................', // 0
        '................', // 1
        '................', // 2
        '................', // 3
        '................', // 4
        '................', // 5
        '................', // 6
        '................', // 7
        '................', // 8
        '................', // 9
        '................', // 10
        '................', // 11
        '.KK.............', // 12 perked tail
        'KWWK............', // 13
        '.KWWKLLWLLKK....', // 14 front paw reaching forward
        '...KKLMWMLK.....', // 15 braced torso
        '....KLLKLLK.....', // 16
        '....KKK.KKK.....', // 17
      ],
    },
    // Frame 1: energetic action beat (head bobs up, tool swings down/forward!)
    {
      headDy: 0,
      propDx: 1,
      propDy: -1,
      grid: [
        '................', // 0
        '................', // 1
        '................', // 2
        '................', // 3
        '................', // 4
        '................', // 5
        '................', // 6
        '................', // 7
        '................', // 8
        '................', // 9
        '................', // 10
        '.KK.............', // 11
        'KWWK............', // 12
        '.KWWKLLLLLKK....', // 13
        '...KKLLWLLKK....', // 14
        '....KLMWMLK.....', // 15
        '....KLLKLLK.....', // 16
        '....KKK.KKK.....', // 17
      ],
    },
  ],
  nap: [
    // Frame 0: ultra-cute curled sleeping loaf low on floor (head tucked down dy=+4)
    {
      headDy: 4,
      propDx: 0,
      propDy: 4,
      isNap: true,
      grid: [
        '................', // 0
        '................', // 1
        '................', // 2
        '................', // 3
        '................', // 4
        '................', // 5
        '................', // 6
        '................', // 7
        '................', // 8
        '................', // 9
        '................', // 10
        '................', // 11
        '................', // 12
        '.KKK............', // 13 curled back/tail
        'KLLLK...........', // 14 cozy loaf back
        'KLLLLK..........', // 15
        'KLLLLLKKKKKK....', // 16 curled paws under chin
        '.KKKKKKKKKKK....', // 17 resting flat on floor
      ],
    },
    // Frame 1: slow sleeping breathe (back rises 1px + floating tiny 'z' glint)
    {
      headDy: 4,
      propDx: 0,
      propDy: 4,
      isNap: true,
      grid: [
        '................', // 0
        '................', // 1
        '................', // 2
        '................', // 3
        '................', // 4
        '................', // 5
        '...........LL...', // 6 tiny floating Z
        '............L...', // 7
        '...........LL...', // 8
        '................', // 9
        '................', // 10
        '................', // 11
        '.KKK............', // 12 back rises 1px on inhale
        'KLLLK...........', // 13
        'KLLLLK..........', // 14
        'KLLLLK..........', // 15
        'KLLLLLKKKKKK....', // 16
        '.KKKKKKKKKKK....', // 17
      ],
    },
  ],
};

// ---- 5. Layer 2: 4 Distinct Cat Ear Silhouettes (drawn relative to head top y=5+headDy) ----
// Each ear grid covers rows y = headTop - 3 .. headTop + 1 (5 rows, 16 cols)
const EAR_GRIDS = {
  pointy: [
    '................', // y-3
    '...KK.....KK....', // y-2 (y=3)
    '..KWWK...KWWK...', // y-1 (y=4)
    '..KWLKKKKKLWK...', // y+0 (y=5) merges cleanly into head top
    '..KWWWWWWWWWK...', // y+1 (y=6)
  ],
  folded: [
    '................', // y-3
    '................', // y-2
    '..KKK.....KKK...', // y-1 cute drooping Scottish Fold ears!
    '.KWWKKKKKKKWWK..', // y+0
    '.KKWWWWWWWWWKK..', // y+1
  ],
  tall: [
    '...K.......K....', // y-3 tall perky tips!
    '..KWK.....KWK...', // y-2
    '..KWLK...KLWK...', // y-1
    '..KWWKKKKKWWK...', // y+0
    '..KWWWWWWWWWK...', // y+1
  ],
  notched: [
    '................', // y-3
    '...KK.....K.....', // y-2 right ear has veteran battle notch!
    '..KWWK...KWKK...', // y-1
    '..KWLKKKKKLWK...', // y+0
    '..KWWWWWWWWWK...', // y+1
  ],
};

// ---- 6. Layer 3: 6 Crisp Expressions (drawn onto face at x=4..11, y=7..11 + headDy) ----
// 3/4 right-facing micro-chibi face: eyes at x=6..7 and x=9..10 (matching ref proportions!)
function applyExpression(buf, expr, headDy, opts = {}) {
  const y0 = 7 + headDy;
  const set = (x, y, t) => {
    if (x >= 0 && x < CAT_W && y >= 0 && y < CAT_H) buf[y * CAT_W + x] = t;
  };
  const eyeTone = opts.emissiveEyes ? 6 : 1; // 6=E glowing alien eyes, 1=K dark ink dot eyes

  if (opts.isNap) {
    // Cozy sleeping closed eyes: - -
    set(6, y0 + 2, 1); set(7, y0 + 2, 1);
    set(10, y0 + 2, 1); set(11, y0 + 2, 1);
    set(8, y0 + 3, 3); // tiny soft nose
    return;
  }

  switch (expr) {
    case 'dot': // Exact match to user's reference: crisp 1x2 vertical dot eyes!
      if (opts.emissiveEyes) {
        // Impostor pulsing alien eye tell: crisp dark ring + glowing white pupil so it POPS on white fur!
        set(6, y0 + 1, 1); set(7, y0 + 1, 6); set(8, y0 + 1, 1);
        set(7, y0 + 2, 1);
        set(9, y0 + 1, 1); set(10, y0 + 1, 6); set(11, y0 + 1, 1);
        set(10, y0 + 2, 1);
      } else {
        set(7, y0 + 1, 1);
        set(7, y0 + 2, 1);
        set(10, y0 + 1, 1);
        set(10, y0 + 2, 1);
        set(9, y0 + 3, 3); // subtle nose dot
      }
      break;

    case 'star': // Crisp adorable sparkly star-struck eyes (clean, never cluttered!)
      set(6, y0 + 1, 1); set(7, y0 + 1, 6); set(7, y0 + 2, 1); set(6, y0 + 2, 1);
      set(10, y0 + 1, 6); set(11, y0 + 1, 1); set(10, y0 + 2, 1); set(11, y0 + 2, 1);
      set(9, y0 + 3, 3);
      break;

    case 'deadpan': // Half-lidded flat unimpressed bars
      set(6, y0 + 1, 3); set(7, y0 + 1, 3);
      set(6, y0 + 2, 1); set(7, y0 + 2, 1);
      set(10, y0 + 1, 3); set(11, y0 + 1, 3);
      set(10, y0 + 2, 1); set(11, y0 + 2, 1);
      set(8, y0 + 3, 3); set(9, y0 + 3, 3);
      break;

    case 'happy': // Joyful ^ ^ curved eyes + cute tiny smile
      set(6, y0 + 2, 1); set(7, y0 + 1, 1); set(8, y0 + 2, 1);
      set(10, y0 + 1, 1); set(11, y0 + 2, 1);
      set(9, y0 + 3, 1);
      break;

    case 'shades': // Cool monochrome aviator sunglasses with emissive glint! (raised 1px for crisp chin)
      for (let x = 5; x <= 11; x++) set(x, y0 + 0, 1);
      set(5, y0 + 1, 1); set(6, y0 + 1, 2); set(7, y0 + 1, 6); set(8, y0 + 1, 1);
      set(9, y0 + 1, 1); set(10, y0 + 1, 6); set(11, y0 + 1, 1);
      set(6, y0 + 2, 1); set(7, y0 + 2, 1); set(10, y0 + 2, 1); set(11, y0 + 2, 1);
      set(9, y0 + 3, 1);
      break;

    case 'shock': // Wide O_O startled eyes + open 'o' mouth!
      set(6, y0 + 1, 1); set(7, y0 + 1, 5); set(8, y0 + 1, 1);
      set(6, y0 + 2, 1); set(7, y0 + 2, 1); set(8, y0 + 2, 1);
      set(10, y0 + 1, 1); set(11, y0 + 1, 5);
      set(10, y0 + 2, 1); set(11, y0 + 2, 1);
      set(9, y0 + 3, 1); set(9, y0 + 4, 1);
      break;

    default:
      set(7, y0 + 1, eyeTone); set(7, y0 + 2, eyeTone);
      set(10, y0 + 1, eyeTone); set(10, y0 + 2, eyeTone);
      break;
  }
}

// ---- 7. Layer 4: 8 Hats (anchored to head top y = 0..7 + headDy) ----
// Drawn cleanly with crisp 1px dark ink outline!
const HAT_GRIDS = {
  // Exact cozy tilted ribbed knit beanie matching the user's reference! (curved cuff keeps head round!)
  beanie: {
    yOff: 2,
    coverEars: false,
    grid: [
      '....KKKKKK......', // y=2 cozy rounded top
      '..KKDMMDMKK.....', // y=3 ribbed knit top
      '.KDMMDMDDMMK....', // y=4 tilted knit stripes
      '.KDDMMDMDDMK....', // y=5 cozy curved cuff
      '.KKKKKKK..KK....', // y=6 diagonal curve opens up cute round forehead!
    ],
  },
  // Iconic round monochrome glass astronaut helmet dome (clean bubble rim + curved glass glint!)
  helmet: {
    yOff: 1,
    coverEars: false,
    overlayOnly: true,
    grid: [
      '....KKKKKKK.....', // y=1 outer glass rim
      '..KKGGGGGGGKK...', // y=2 soft glass dome shine
      '.KGEE.....GGK...', // y=3 curved bright specular glint on upper-left!
      '.KGE........GK..', // y=4
      '.KG..........K..', // y=5
      'KG...........GK.', // y=6
      'K.............K.', // y=7
      'K.............K.', // y=8
      'K.............K.', // y=9
      '.K...........K..', // y=10
      '.KK.........KK..', // y=11
      '..KKLLLLLLLKK...', // y=12 sturdy steel neck collar ring
      '...KKKKKKKKK....', // y=13
    ],
  },
  // Tall puffy pleated chef toque
  chef: {
    yOff: 0,
    grid: [
      '...KK.KKK.KK....', // y=0 puffy top lobes
      '..KWWKWWWKWWK...', // y=1
      '..KWWLWWWLWWK...', // y=2 chef pleats
      '...KWWWWWWWK....', // y=3
      '...KDDDDDDDK....', // y=4 crisp chef headband
      '...KKKKKKKKK....', // y=5
    ],
  },
  // Construction safety hardhat with ridge & forward visor brim
  hardhat: {
    yOff: 2,
    grid: [
      '....KKKKKK......', // y=2
      '...KLLWLLLK.....', // y=3 white center safety ridge
      '..KLLMWMLLLK....', // y=4
      '..KDDDDDDDDKKK..', // y=5 forward safety brim!
      '..KKKKKKKKKKKK..', // y=6
    ],
  },
  // Starship naval captain peaked cap with glowing star emblem
  captain: {
    yOff: 1,
    grid: [
      '..KKKKKKKKKK....', // y=1 flat officer crown
      '..KWWWWWWWWK....', // y=2 crisp white top
      '...KWWWEWWK.....', // y=3 glowing emissive star emblem!
      '...KDDDDDDKKKK..', // y=4 dark band + forward visor peak
      '...KKKKKKKKKKK..', // y=5
    ],
  },
  // Hilarious whole monochrome fish balanced right on top of the head!
  fish_top: {
    yOff: 1,
    grid: [
      '......KKK.......', // y=1 dorsal fin
      '.KK..KWWWK......', // y=2 bright white fish body
      '.KWKWWWLKWK.....', // y=3 forked tail + plump body + crisp K eye!
      '.KK..KLLKK......', // y=4
      '......KKK.......', // y=5
    ],
  },
  // Sci-fi twin glowing bobble antennae
  antenna: {
    yOff: 0,
    grid: [
      '..KE.......EK...', // y=0 glowing emissive tips!
      '...K.......K....', // y=1 thin stalks
      '....K.....K.....', // y=2
      '....K.....K.....', // y=3
      '....KKKKKKK.....', // y=4 sleek headband
    ],
  },
  // Regal 3-prong miniature monochrome crown with emissive jewel
  crown: {
    yOff: 1,
    grid: [
      '....K..K..K.....', // y=1 3 prongs
      '....KWKWKWK.....', // y=2
      '....KLWEWLK.....', // y=3 glowing center gem
      '....KKKKKKK.....', // y=4
    ],
  },
};

// ---- 8. Layer 4B: 8 Held Props (held in front paw on right side x=10..15, y=10..17) ----
const PROP_GRIDS = {
  wrench: {
    xOff: 10, yOff: 10,
    grid: [
      '..K.K.', // C-jaw spanner head
      '..KLK.',
      '..KMK.',
      '.KMK..',
      '.KK...',
    ],
  },
  spatula: {
    xOff: 10, yOff: 9,
    grid: [
      '..KKK.', // flat shiny turner head
      '.KWLWK',
      '.KWLWK',
      '..KDK.',
      '..KDK.',
      '..KK..',
    ],
  },
  fish: {
    xOff: 10, yOff: 12,
    grid: [
      '..KKK.', // plump held fish!
      'KKLWWK',
      'KMWKDK',
      'KKLLK.',
    ],
  },
  mug: {
    xOff: 10, yOff: 11,
    grid: [
      '..L...', // cute steam wisp!
      '.KKKK.',
      '.KWWKK', // white mug + handle
      '.KLLKK',
      '.KKKK.',
    ],
  },
  welder: {
    xOff: 10, yOff: 11,
    grid: [
      '....E.', // glowing weld arc spark!
      '..KKE.',
      '.KDDK.',
      '.KMK..',
      '.KK...',
    ],
  },
  box: {
    xOff: 9, yOff: 11,
    grid: [
      '.KKKKK.', // cute cardboard parcel!
      '.KLLLK.',
      '.KLDLK.', // tape seam
      '.KMMMK.',
      '.KKKKK.',
    ],
  },
  laser: {
    xOff: 10, yOff: 12,
    grid: [
      '.KKKKE', // raygun barrel + glowing emitter tip!
      '.KLDKK',
      '.KK...',
    ],
  },
  scanner: {
    xOff: 10, yOff: 11,
    grid: [
      '..KKK.', // glowing tricorder screen!
      '.KEEEK',
      '.KDDDK',
      '.KMMMK',
      '..KKK.',
    ],
  },
};

// ---- 9. Fur Pattern Shader Pass (recolors white head/ear/tail fur pixels cleanly) ----
function applyFurPattern(buf, fur, headDy, isNap) {
  const hy = 5 + headDy;
  const isFur = (t) => t === 5; // Only tint base 'W' fur pixels, NEVER outline 'K' or suit 'L'

  if (fur === 'chalk') {
    // Clean chalk-white cat with subtle soft silver shadow on bottom chin row
    for (let x = 4; x <= 10; x++) {
      const idx = (hy + 7) * CAT_W + x;
      if (hy + 7 < CAT_H && buf[idx] === 5) buf[idx] = 4;
    }
    return;
  }

  if (fur === 'cow') {
    // Bold dark charcoal cow/tuxedo patch on upper-left ear & forehead + dark tail tip!
    for (let y = Math.max(0, hy - 3); y <= Math.min(CAT_H - 1, hy + 2); y++) {
      for (let x = 2; x <= 6; x++) {
        if (y === hy + 2 && x >= 5) continue;
        const idx = y * CAT_W + x;
        if (isFur(buf[idx])) buf[idx] = 2; // D charcoal patch
      }
    }
    // Small dark spot on right ear tip
    for (let y = Math.max(0, hy - 3); y <= Math.min(CAT_H - 1, hy - 1); y++) {
      for (let x = 9; x <= 11; x++) {
        const idx = y * CAT_W + x;
        if (isFur(buf[idx])) buf[idx] = 2;
      }
    }
    // Dark tail tip
    if (!isNap) {
      for (let y = 10; y <= 13; y++) {
        for (let x = 0; x <= 2; x++) {
          const idx = y * CAT_W + x;
          if (buf[idx] === 5) buf[idx] = 2;
        }
      }
    }
    return;
  }

  if (fur === 'tabby') {
    // Soft silver coat (L) with crisp mid-dark (M/D) forehead M-stripes & cheek stripes!
    for (let y = Math.max(0, hy - 3); y <= Math.min(CAT_H - 1, hy + 7); y++) {
      for (let x = 2; x <= 12; x++) {
        const idx = y * CAT_W + x;
        if (isFur(buf[idx])) {
          // Keep lower muzzle bright white for cute tabby contrast!
          if (y >= hy + 4 && x >= 6 && x <= 11) continue;
          buf[idx] = 4; // L silver fur
        }
      }
    }
    // Forehead tabby stripes (M/D)
    const setStripe = (x, y, t) => {
      if (x >= 0 && x < CAT_W && y >= 0 && y < CAT_H && (buf[y * CAT_W + x] === 4 || buf[y * CAT_W + x] === 5)) {
        buf[y * CAT_W + x] = t;
      }
    };
    setStripe(5, hy + 1, 2); setStripe(7, hy + 1, 2); setStripe(9, hy + 1, 2);
    setStripe(6, hy + 2, 3); setStripe(8, hy + 2, 3);
    // Cheek stripes on left side
    setStripe(3, hy + 3, 3); setStripe(4, hy + 3, 3);
    setStripe(3, hy + 5, 3); setStripe(4, hy + 5, 3);
    return;
  }

  if (fur === 'siamese') {
    // High-contrast monochrome Siamese: dark charcoal ears + shaded cheeks + dark tail,
    // keeping central eye mask pale so dot eyes ALWAYS pop crisply even in 1-BIT mode!
    for (let y = Math.max(0, hy - 3); y <= Math.min(CAT_H - 1, hy + 0); y++) {
      for (let x = 2; x <= 12; x++) {
        const idx = y * CAT_W + x;
        if (isFur(buf[idx])) buf[idx] = 2; // dark Siamese ears!
      }
    }
    // Soft shaded outer cheeks & chin rim
    for (let y = hy + 1; y <= Math.min(CAT_H - 1, hy + 7); y++) {
      for (const x of [3, 4, 11]) {
        const idx = y * CAT_W + x;
        if (isFur(buf[idx])) buf[idx] = 4; // L cream/silver shade
      }
    }
    // Dark Siamese nose/muzzle bridge dot below eye line
    const ny = hy + 5;
    if (ny < CAT_H) {
      if (isFur(buf[ny * CAT_W + 8])) buf[ny * CAT_W + 8] = 2;
      if (isFur(buf[ny * CAT_W + 9])) buf[ny * CAT_W + 9] = 3;
    }
    // Dark tail
    for (let y = 10; y <= 14; y++) {
      for (let x = 0; x <= 3; x++) {
        const idx = y * CAT_W + x;
        if (buf[idx] === 5) buf[idx] = 2;
      }
    }
  }
}

// ---- 10. Paperdoll Compositor & Horizontal Span Compiler (Cached for WebGL2 Speed!) ----
function stampGrid(buf, grid, xOff, yOff, overlayOnly = false) {
  for (let r = 0; r < grid.length; r++) {
    const yy = yOff + r;
    if (yy < 0 || yy >= CAT_H) continue;
    const row = grid[r];
    for (let c = 0; c < row.length; c++) {
      const xx = xOff + c;
      if (xx < 0 || xx >= CAT_W) continue;
      const t = CHAR_TO_TONE[row[c]] || 0;
      if (t !== 0) {
        buf[yy * CAT_W + xx] = t;
      } else if (!overlayOnly) {
        // '.' is transparent in all layers
      }
    }
  }
}

/**
 * Rasterizes any cat's 5 paperdoll layers into a 16x18 Uint8Array of tone indices (0..7).
 * Exported so preview tools and unit tests can inspect exact pixels!
 */
export function rasterizeCatPixels(cat, animState = {}) {
  const buf = new Uint8Array(CAT_W * CAT_H);
  const pose = animState.pose || cat.pose || 'idle';
  const frames = BODY_ANIMS[pose] || BODY_ANIMS.idle;
  const frameIdx = (animState.frame ?? cat.animFrame ?? 0) & 1;
  const body = frames[frameIdx];
  const headDy = body.headDy || 0;
  const isNap = !!body.isNap;

  // Layer 1: Base stubby body + tail
  stampGrid(buf, body.grid, 0, 0);

  // Optional EVA backpack oxygen tank on back (when isEva and not napping)
  if (cat.isEva && !isNap) {
    stampGrid(buf, [
      'KKK',
      'KLK',
      'KMK',
      'KKK',
    ], 1, 13);
  }

  // Optional SSR 4-ARM CHEF extra waving chibi back-arms holding a mini spatula!
  if (cat.isSSR && cat.ssrId === 'four_arm_chef' && !isNap) {
    const armDy = frameIdx === 0 ? 0 : -1;
    stampGrid(buf, [
      'KKK',
      'KWE',
      '.KK',
      '..K',
    ], 0, 10 + armDy);
  }

  // Layer 2A: Round micro-chibi head base
  stampGrid(buf, HEAD_GRID, 0, 5 + headDy);

  // Layer 2B: Ears (normal cat ears drawn before hat; Impostor wiggly tentacle tell drawn AFTER hat!)
  if (!cat.isImpostor) {
    const earGrid = EAR_GRIDS[cat.ear] || EAR_GRIDS.pointy;
    stampGrid(buf, earGrid, 0, 2 + headDy);
  } else {
    stampGrid(buf, EAR_GRIDS.pointy, 0, 2 + headDy);
  }

  // Layer 2C: Monochrome fur pattern shading (chalk / cow / tabby / siamese)
  applyFurPattern(buf, cat.fur || 'chalk', headDy, isNap);

  // Layer 3: Dynamic facial expression
  const activeExpr = animState.expr || cat.expr || 'dot';
  const alienEyePulse = !!(cat.isImpostor && animState.alienEyePulse);
  applyExpression(buf, activeExpr, headDy, { isNap, emissiveEyes: alienEyePulse });

  // Layer 4A: Hat (and EVA glass helmet dome if isEva!)
  const hatName = cat.isEva ? 'helmet' : (cat.hat || 'beanie');
  const hatDef = HAT_GRIDS[hatName];
  if (hatDef) {
    // For glass helmet, soften dark cheek side-outline slightly inside the glass bubble so it reads as airy glass!
    if (hatName === 'helmet') {
      for (let ry = 7 + headDy; ry <= 10 + headDy; ry++) {
        if (ry >= 0 && ry < CAT_H) {
          if (buf[ry * CAT_W + 2] === 1) buf[ry * CAT_W + 2] = 4;
          if (buf[ry * CAT_W + 12] === 1) buf[ry * CAT_W + 12] = 4;
        }
      }
    }
    stampGrid(buf, hatDef.grid, 0, hatDef.yOff + headDy, !!hatDef.overlayOnly);
    // Keep beanie unmistakably feline by letting tiny 1px ear-tips peek subtly at top corners
    if (hatName === 'beanie' && !cat.isImpostor) {
      const ey = Math.max(0, 2 + headDy);
      buf[ey * CAT_W + 3] = 1;
      buf[ey * CAT_W + 10] = 1;
    }
  }

  // Impostor unmistakable comical wiggly tentacle ears (drawn AFTER hat so they ALWAYS wiggle visibly!)
  if (cat.isImpostor) {
    const wig = (animState.alienWiggle ?? 0) & 1;
    const tentacleGrid = wig === 0
      ? [
          '.KE.........EK..',
          '..K.........K...',
          '...K.......K....',
        ]
      : [
          '...EK.....KE....',
          '...K.......K....',
          '...K.......K....',
        ];
    stampGrid(buf, tentacleGrid, 0, Math.max(0, headDy), true);
  }

  // Layer 4B: Held prop (hidden while curled up in nap)
  if (!isNap && cat.prop && PROP_GRIDS[cat.prop]) {
    const p = PROP_GRIDS[cat.prop];
    stampGrid(buf, p.grid, p.xOff + (body.propDx || 0), p.yOff + (body.propDy || 0));
  }

  // Layer 5: SSR subtle bright emissive halo / orbiting pixel sparkles!
  if (cat.isSSR) {
    const sp = (animState.ssrSparkle ?? frameIdx) & 1;
    const setE = (x, y, t = 6) => {
      if (x >= 0 && x < CAT_W && y >= 0 && y < CAT_H && buf[y * CAT_W + x] === 0) {
        buf[y * CAT_W + x] = t;
      }
    };
    if (sp === 0) {
      setE(1, 3 + headDy, 6);
      setE(14, 2 + headDy, 6);
      setE(14, 9 + headDy, 7);
    } else {
      setE(0, 5 + headDy, 7);
      setE(13, 1 + headDy, 6);
      setE(1, 9 + headDy, 6);
    }
    // Glow Core Cat gets a glowing core pixel on the spacesuit chest!
    if (cat.ssrId === 'glow_core_cat' && !isNap) {
      buf[14 * CAT_W + 7] = 6;
    }
  }

  return buf;
}

const SPAN_CACHE = new Map();

function getCompiledSpans(cat, animState) {
  const pose = animState.pose || cat.pose || 'idle';
  const frame = (animState.frame ?? cat.animFrame ?? 0) & 1;
  const expr = animState.expr || cat.expr || 'dot';
  const alienWiggle = cat.isImpostor ? ((animState.alienWiggle ?? 0) & 1) : 0;
  const alienEyePulse = cat.isImpostor && animState.alienEyePulse ? 1 : 0;
  const ssrSparkle = cat.isSSR ? ((animState.ssrSparkle ?? frame) & 1) : 0;

  const key = [
    pose, frame, cat.ear, cat.fur, expr,
    cat.isEva ? 'helmet' : cat.hat,
    cat.prop || '',
    cat.isEva ? 1 : 0,
    cat.isSSR ? (cat.ssrId || 'ssr') : 0,
    ssrSparkle,
    cat.isImpostor ? 1 : 0,
    alienWiggle,
    alienEyePulse,
  ].join('|');

  let compiled = SPAN_CACHE.get(key);
  if (compiled) return compiled;

  const buf = rasterizeCatPixels(cat, {
    pose, frame, expr, alienWiggle, alienEyePulse, ssrSparkle,
  });

  const normalSpans = [];
  const emisSpans = [];

  for (let y = 0; y < CAT_H; y++) {
    let x = 0;
    while (x < CAT_W) {
      const t = buf[y * CAT_W + x];
      if (t === 0) { x++; continue; }
      let len = 1;
      while (x + len < CAT_W && buf[y * CAT_W + x + len] === t) len++;
      if (t === 6 || t === 7) {
        emisSpans.push([x, y, len, t]);
      } else {
        normalSpans.push([x, y, len, t]);
      }
      x += len;
    }
  }

  compiled = { w: CAT_W, h: CAT_H, normalSpans, emisSpans };
  if (SPAN_CACHE.size > 1200) SPAN_CACHE.clear();
  SPAN_CACHE.set(key, compiled);
  return compiled;
}

// ---- 11. Cat Factory ----
let _catSeq = 1;

function pick(arr, rng) {
  const r = typeof rng === 'function' ? rng() : Math.random();
  return arr[Math.floor(Math.max(0, Math.min(0.999999, r)) * arr.length)];
}

function rand(rng) {
  return typeof rng === 'function' ? rng() : Math.random();
}

/**
 * Creates a procedural micro-chibi cat astronaut.
 * Supports opts: { deck, col, x, y, isEva, isSSR, isImpostor, hat, prop, ear, fur, expr, personality, name, ssrId }
 */
export function createCat(rng, opts = {}) {
  const isImpostor = !!opts.isImpostor;
  const isSSR = !isImpostor && !!opts.isSSR;
  const isEva = !isImpostor && !!opts.isEva;

  let ssrArchetype = null;
  if (isSSR) {
    ssrArchetype = opts.ssrId
      ? (SSR_ARCHETYPES.find((a) => a.id === opts.ssrId) || pick(SSR_ARCHETYPES, rng))
      : pick(SSR_ARCHETYPES, rng);
  }

  const pKey = opts.personality && PERSONALITIES[opts.personality]
    ? opts.personality
    : (ssrArchetype ? ssrArchetype.personality : pick(PERSONALITY_KEYS, rng));
  const pDef = PERSONALITIES[pKey];

  const deck = opts.deck ?? 0;
  const col = opts.col ?? (rand(rng) < 0.5 ? 0 : 1);
  const defaultX = isEva
    ? (SHIP_RIGHT + 14)
    : (COL_X[col] + 24 + Math.floor(rand(rng) * (COL_W - 48)));
  const x = opts.x ?? defaultX;
  const y = opts.y ?? (isEva ? (DECK0_Y + 30) : deckFloorY(deck));

  const hat = opts.hat
    ?? (isEva ? 'helmet'
      : isImpostor ? pick(['beanie', 'fish_top', 'antenna'], rng)
      : ssrArchetype ? ssrArchetype.hat
      : (rand(rng) < 0.65 ? pick(pDef.prefHats, rng) : pick(HATS, rng)));

  const prop = opts.prop
    ?? (isImpostor ? 'fish'
      : isEva ? pick(['wrench', 'scanner', 'welder'], rng)
      : ssrArchetype ? ssrArchetype.prop
      : (rand(rng) < 0.65 ? pick(pDef.prefTools, rng) : pick(PROPS, rng)));

  const ear = opts.ear ?? (ssrArchetype ? ssrArchetype.ear : pick(EAR_TYPES, rng));
  const fur = opts.fur ?? (ssrArchetype ? ssrArchetype.fur : pick(FUR_PATTERNS, rng));
  const baseExpr = opts.expr ?? (ssrArchetype ? ssrArchetype.expr : (isImpostor ? 'dot' : pDef.defaultExpr));

  const name = opts.name
    ?? (isImpostor ? 'TOTALLY CAT'
      : ssrArchetype ? ssrArchetype.name
      : pick(CAT_NAMES, rng));

  const speedMult = isImpostor ? 1.55 : (isSSR ? 1.25 : pDef.speedMult);
  const outputMult = isImpostor ? 0 : (isSSR ? 2.2 : pDef.outputMult);

  return {
    id: opts.id || `cat_${_catSeq++}`,
    name,
    personality: pKey,
    prefProp: pDef.prefProp,
    ear,
    fur,
    hat,
    prop,
    baseExpr,
    expr: baseExpr,
    isEva,
    isSSR,
    ssrId: ssrArchetype ? ssrArchetype.id : null,
    ssrTitle: ssrArchetype ? ssrArchetype.name : null,
    isImpostor,
    bonks: 0,
    speedMult,
    outputMult,
    // Spatial & FSM state
    deck,
    col,
    x,
    y,
    vx: 0,
    vy: 0,
    dir: rand(rng) < 0.5 ? 1 : -1,
    mode: isEva ? 'eva' : (isImpostor ? 'impostor_run' : 'idle'),
    pose: isEva ? 'idle' : (isImpostor ? 'walk' : 'idle'),
    targetDeck: deck,
    targetX: x,
    targetRoomType: null,
    nextMode: pKey === 'WORKAHOLIC' ? 'work' : 'idle',
    stateTimer: 0.25 + rand(rng) * 0.75,
    animTime: rand(rng) * 4.0,
    animFrame: 0,
    phase: rand(rng) * Math.PI * 2,
    exprTimer: 0,
    sparkTimer: 0.4 + rand(rng) * 0.6,
    bubbleTimer: 1.8 + rand(rng) * 4.2,
    bubble: null, // { text, life, maxLife }
    // EVA anchor
    evaHomeX: isEva ? x : SHIP_RIGHT + 14,
    evaHomeY: isEva ? y : DECK0_Y + 30,
    tetherX: isEva ? SHIP_RIGHT - 2 : null,
    tetherY: isEva ? DECK0_Y + 26 : null,
    // Hop offset for tactile tap/bonk/box jumps
    hopY: 0,
    hopVy: 0,
  };
}

// ---- 12. Room & State Introspection Helpers (tolerant of world.js shapes) ----
function getDeckCount(state) {
  if (!state) return 1;
  if (Array.isArray(state.decks) && state.decks.length > 0) return state.decks.length;
  if (typeof state.deckCount === 'number' && state.deckCount > 0) return state.deckCount;
  return 1;
}

function getAllRooms(state) {
  const out = [];
  if (!state) return out;
  if (Array.isArray(state.rooms)) {
    for (const r of state.rooms) {
      if (r && r.typeId && !r.linkedTo) out.push(r);
    }
    return out;
  }
  if (Array.isArray(state.decks)) {
    for (let d = 0; d < state.decks.length; d++) {
      const deckObj = state.decks[d];
      const slots = deckObj?.rooms || deckObj?.slots || (Array.isArray(deckObj) ? deckObj : null);
      if (!Array.isArray(slots)) continue;
      for (let c = 0; c < slots.length; c++) {
        const r = slots[c];
        if (r && (r.typeId || r.type) && !r.linkedTo && !r.isMergedSecondary) {
          out.push({
            ...r,
            deck: r.deck ?? d,
            col: r.col ?? c,
            typeId: r.typeId || r.type,
          });
        }
      }
    }
  }
  return out;
}

function getRoomBounds(room) {
  const col = room.col ?? 0;
  const rx = COL_X[col] ?? COL_X[0];
  const rw = room.merged ? MERGED_W : COL_W;
  return { minX: rx + 12, maxX: rx + rw - 12, centerX: rx + rw * 0.5 };
}

function getRoomCenterX(room) {
  return getRoomBounds(room).centerX;
}

function isInsideBuiltRoom(cat, rooms) {
  for (let i = 0; i < rooms.length; i++) {
    const r = rooms[i];
    if (r.deck !== cat.deck) continue;
    const b = getRoomBounds(r);
    if (cat.x >= b.minX - 4 && cat.x <= b.maxX + 4) return true;
  }
  return false;
}

function emitBubble(state, cat, text, life, hooks) {
  const dur = life ?? 1.6;
  cat.bubble = { text, life: dur, maxLife: dur };
  if (hooks && typeof hooks.addBubble === 'function') {
    hooks.addBubble(cat.x, cat.y - 22, text, dur, cat);
  } else if (state && Array.isArray(state.bubbles)) {
    state.bubbles.push({ x: cat.x, y: cat.y - 22, text, life: dur, maxLife: dur });
    if (state.bubbles.length > 14) state.bubbles.shift();
  }
}

function emitSparks(state, x, y, count, speed, hooks) {
  if (hooks && typeof hooks.addSparks === 'function') {
    hooks.addSparks(x, y, count, speed);
  } else if (state && Array.isArray(state.sparks)) {
    for (let i = 0; i < count; i++) {
      const a = (i / Math.max(1, count)) * Math.PI * 2 + 0.3;
      const sp = (speed || 42) * (0.45 + ((i * 37) % 10) * 0.06);
      state.sparks.push({
        x, y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 12,
        life: 0.28 + ((i * 19) % 10) * 0.03,
      });
    }
  }
}

// ---- 13. Impostor Bonk & Interactive Cat Tap ----
/**
 * Bonks an alien impostor cat!
 * Tap 1: startles in shock, bounces & runs faster shouting 'EEP! STILL CAT!' -> { popped: false, bonusAlloy: 0 }
 * Tap 2: yeets impostor spinning into deep space and awards +120 bonus Alloy -> { popped: true, bonusAlloy: 120 }
 */
export function bonkImpostor(state, cat, rng, hooks) {
  if (!cat || !cat.isImpostor || cat.mode === 'yeet') {
    return { popped: false, bonusAlloy: 0 };
  }

  cat.bonks = (cat.bonks || 0) + 1;
  cat.expr = 'shock';
  cat.exprTimer = 1.6;

  if (cat.bonks < 2) {
    cat.hopVy = -72;
    cat.dir = -cat.dir || 1;
    cat.speedMult = 1.95;
    // Clamp fleeing target strictly inside a built room on this deck (never an unbuilt + BUILD slot!)
    const deckRooms = getAllRooms(state).filter((r) => r.deck === cat.deck);
    if (deckRooms.length > 0) {
      const targetRm = cat.dir > 0 ? deckRooms[deckRooms.length - 1] : deckRooms[0];
      const b = getRoomBounds(targetRm);
      cat.targetX = cat.dir > 0 ? b.maxX : b.minX;
    } else {
      cat.targetX = COL_X[0] + 24;
    }
    emitBubble(state, cat, 'EEP! STILL CAT!', 1.5, hooks);
    emitSparks(state, cat.x, cat.y - 10, 8, 52, hooks);
    if (hooks && typeof hooks.playSfx === 'function') hooks.playSfx('bonk', 1);
    return { popped: false, bonusAlloy: 0 };
  }

  // 2nd bonk: launch spinning off into deep space + +120 bonus Alloy!
  const bonusAlloy = 120;
  cat.mode = 'yeet';
  cat.pose = 'idle';
  cat.vx = (cat.x > 180 ? 1 : -1) * (110 + rand(rng) * 55);
  cat.vy = -195 - rand(rng) * 45;
  cat.yeetTimer = 2.4;

  if (state && typeof state.alloy === 'number') {
    state.alloy += bonusAlloy;
  }
  emitBubble(state, cat, 'MY FISHHH!!', 1.6, hooks);
  emitSparks(state, cat.x, cat.y - 10, 18, 86, hooks);
  if (hooks && typeof hooks.onToast === 'function') {
    hooks.onToast(`IMPOSTOR BONKED! +${bonusAlloy} ALLOY`);
  } else if (state && 'toast' in state) {
    state.toast = { text: `IMPOSTOR BONKED! +${bonusAlloy} ALLOY`, life: 2.4 };
  }
  if (hooks && typeof hooks.playSfx === 'function') hooks.playSfx('bonk', 2);

  return { popped: true, bonusAlloy };
}

/**
 * Handles player tapping any cat (wakes sleeping SLACKER in shock, bonks impostor, or cheers normal cats).
 */
export function tapCat(state, cat, rng, hooks) {
  if (!cat) return { kind: 'none' };
  if (cat.isImpostor) {
    return { kind: 'impostor', ...bonkImpostor(state, cat, rng, hooks) };
  }
  cat.hopVy = -58;
  if (cat.personality === 'SLACKER' && cat.mode === 'nap') {
    cat.mode = 'idle';
    cat.pose = 'idle';
    cat.nextMode = 'work';
    cat.expr = 'shock';
    cat.exprTimer = 1.6;
    cat.stateTimer = 2.4;
    emitBubble(state, cat, 'IM AWAKE!!', 1.5, hooks);
    emitSparks(state, cat.x, cat.y - 10, 6, 40, hooks);
    if (hooks && typeof hooks.playSfx === 'function') hooks.playSfx('cryo');
    return { kind: 'woke_slacker' };
  }
  cat.expr = cat.isSSR ? 'star' : 'happy';
  cat.exprTimer = 1.4;
  const pDef = PERSONALITIES[cat.personality] || PERSONALITIES.CURIOUS;
  emitBubble(state, cat, pick(pDef.bubbles, rng), 1.4, hooks);
  emitSparks(state, cat.x, cat.y - 10, 5, 34, hooks);
  if (hooks && typeof hooks.playSfx === 'function') hooks.playSfx('ui');
  return { kind: 'pet' };
}

// ---- 14. Goal Selection per Personality (strictly constrained to built rooms!) ----
function pickNextGoal(state, cat, rooms, deckCount, rng) {
  const pKey = cat.personality;

  // Defensive fallback if zero rooms exist yet
  if (!rooms || rooms.length === 0) {
    cat.targetDeck = 0;
    cat.targetX = COL_X[0] + 24;
    cat.nextMode = 'idle';
    cat.nextDuration = 2.0;
    cat.mode = cat.deck === 0 ? 'walk' : 'to_elev';
    return;
  }

  const assignRoomDest = (room, nextMode, duration, customX = null) => {
    const clampedDeck = Math.max(0, Math.min(deckCount - 1, room.deck ?? 0));
    const b = getRoomBounds(room);
    const rawX = customX != null ? customX : (b.minX + rand(rng) * Math.max(0, b.maxX - b.minX));
    cat.targetDeck = clampedDeck;
    cat.targetX = Math.max(b.minX, Math.min(b.maxX, rawX));
    cat.nextMode = nextMode;
    cat.nextDuration = duration;
    cat.targetRoomType = room.typeId || null;
    if (clampedDeck !== cat.deck) {
      cat.mode = 'to_elev';
    } else {
      cat.mode = 'walk';
    }
  };

  if (pKey === 'WORKAHOLIC') {
    const rm = pick(rooms, rng);
    const b = getRoomBounds(rm);
    const tx = b.centerX + (rand(rng) - 0.5) * 34;
    assignRoomDest(rm, 'work', 3.0 + rand(rng) * 2.8, tx);
    return;
  }

  if (pKey === 'SLACKER') {
    // 55% chance to plop right down for a cozy floor nap ONLY if already inside a built room!
    if (rand(rng) < 0.55 && isInsideBuiltRoom(cat, rooms)) {
      cat.mode = 'nap';
      cat.pose = 'nap';
      cat.stateTimer = 3.8 + rand(rng) * 3.5;
      cat.expr = 'deadpan';
      return;
    }
    const bunk = rooms.find((r) => r.typeId === 'bunk');
    if (bunk && rand(rng) < 0.55) {
      const b = getRoomBounds(bunk);
      assignRoomDest(bunk, 'nap', 4.5 + rand(rng) * 3.0, b.centerX + (rand(rng) - 0.5) * 32);
      return;
    }
    const rm = pick(rooms, rng);
    assignRoomDest(rm, 'nap', 3.6 + rand(rng) * 2.8);
    return;
  }

  if (pKey === 'FOODIE') {
    // Always prefers visiting the nearest built FISH room for snacks!
    const fishRooms = rooms.filter((r) => r.typeId === 'fish');
    if (fishRooms.length > 0 && rand(rng) < 0.78) {
      fishRooms.sort((a, b) => Math.abs(a.deck - cat.deck) - Math.abs(b.deck - cat.deck));
      const rm = fishRooms[0];
      const b = getRoomBounds(rm);
      assignRoomDest(rm, 'snack', 2.8 + rand(rng) * 2.2, b.centerX + (rand(rng) - 0.5) * 36);
      return;
    }
    const rm = pick(rooms, rng);
    assignRoomDest(rm, 'idle', 1.8 + rand(rng) * 1.6);
    return;
  }

  if (pKey === 'BOX_LOVER') {
    const bunkRooms = rooms.filter((r) => r.typeId === 'bunk');
    if (bunkRooms.length > 0 && rand(rng) < 0.72) {
      const rm = pick(bunkRooms, rng);
      const b = getRoomBounds(rm);
      assignRoomDest(rm, 'nap', 3.8 + rand(rng) * 3.0, b.centerX + (rand(rng) - 0.5) * 36);
      return;
    }
    // Hop into a cozy corner inside a built room!
    const rm = pick(rooms, rng);
    const b = getRoomBounds(rm);
    const cornerX = rand(rng) < 0.5 ? (b.minX + 4) : (b.maxX - 4);
    assignRoomDest(rm, 'nap', 3.4 + rand(rng) * 2.5, cornerX);
    return;
  }

  // CURIOUS: wanders to built glass windows (wash / catnip / bridge) or built room outer edges!
  const curiousRooms = rooms.filter((r) => r.typeId === 'catnip' || r.typeId === 'bridge' || r.typeId === 'wash');
  if (curiousRooms.length > 0 && rand(rng) < 0.72) {
    const rm = pick(curiousRooms, rng);
    const b = getRoomBounds(rm);
    const windowX = (rm.col === 1 || rm.merged) ? (b.maxX - 2) : (b.minX + 2);
    assignRoomDest(rm, 'gaze', 2.6 + rand(rng) * 2.4, windowX);
    return;
  }
  const rm = pick(rooms, rng);
  const b = getRoomBounds(rm);
  const edgeX = rand(rng) < 0.5 ? (b.maxX - 2) : (b.minX + 2);
  assignRoomDest(rm, 'gaze', 2.4 + rand(rng) * 2.0, edgeX);
}

// ---- 15. Main Cat FSM Simulation Step ----
/**
 * Steps all cats: deck walking, glass elevator travel between decks, EVA zero-G float,
 * 5 personality routines, dynamic expressions, speech bubbles, and impostor comedy sprint/yeet.
 */
export function stepCats(state, dt, rng, hooks) {
  if (!state || !Array.isArray(state.cats)) return;
  const clampedDt = Math.min(0.1, Math.max(0, dt || 0));
  const deckCount = getDeckCount(state);
  const rooms = getAllRooms(state);
  const baseWalkSpeed = 34;
  const maxFloorY = deckFloorY(Math.max(0, deckCount - 1));
  const elevWaitX = COL_X[0] + 6; // x=98: firmly on solid steel room floor (floor starts at x=88), zero shaft overhang!

  // Read current elevator car Y from world state (synced with world.js state.elevator.y & state.elevY)
  let elevY = (state.elevator && typeof state.elevator.y === 'number')
    ? state.elevator.y
    : (typeof state.elevY === 'number' ? state.elevY : deckFloorY(0));
  elevY = Math.max(deckFloorY(0), Math.min(maxFloorY, elevY));

  // Guard: if any indoor cat was spawned on a completely unbuilt deck, relocate it to a real built room immediately!
  if (rooms.length > 0) {
    for (let i = 0; i < state.cats.length; i++) {
      const c = state.cats[i];
      if (!c || c.isEva || c.mode === 'yeet' || c.mode === 'ride_elev') continue;
      if (!rooms.some((r) => r.deck === c.deck)) {
        const home = rooms[i % rooms.length];
        const b = getRoomBounds(home);
        c.deck = home.deck;
        c.targetDeck = home.deck;
        c.x = b.centerX;
        c.targetX = b.centerX;
        c.y = deckFloorY(home.deck);
        if (c.mode === 'wait_elev' || c.mode === 'to_elev') c.mode = c.isImpostor ? 'impostor_run' : 'idle';
      }
    }
  }

  // ---- Elevator Dispatch (single synchronized car: riders stay locked inside, waiters stand on floor!) ----
  const riders = [];
  const waiters = [];
  for (let i = 0; i < state.cats.length; i++) {
    const c = state.cats[i];
    if (!c || c.isEva || c.mode === 'yeet') continue;
    if (c.mode === 'ride_elev') riders.push(c);
    else if (c.mode === 'wait_elev') waiters.push(c);
  }

  let elevGoalY = null;
  if (riders.length > 0) {
    const leadDeck = Math.max(0, Math.min(deckCount - 1, riders[0].targetDeck ?? 0));
    elevGoalY = deckFloorY(leadDeck);
  } else if (waiters.length > 0) {
    const waitDeck = Math.max(0, Math.min(deckCount - 1, waiters[0].deck ?? 0));
    elevGoalY = deckFloorY(waitDeck);
  }

  if (elevGoalY != null) {
    const edy = elevGoalY - elevY;
    const step = 96 * clampedDt;
    if (Math.abs(edy) <= step) {
      elevY = elevGoalY;
    } else {
      elevY += Math.sign(edy) * step;
    }
  }

  // Board any waiting cats whose deck floor the elevator car has reached (max 2 co-riders so car looks tidy)
  let riderCount = riders.length;
  for (let i = 0; i < waiters.length; i++) {
    const w = waiters[i];
    const wDeck = Math.max(0, Math.min(deckCount - 1, w.deck ?? 0));
    const wFloorY = deckFloorY(wDeck);
    if (Math.abs(elevY - wFloorY) <= 4 && riderCount < 2) {
      w.mode = 'ride_elev';
      w.x = ELEV_X + (riderCount === 0 ? 0 : (riderCount === 1 ? -3 : 3));
      w.y = elevY;
      riderCount++;
    }
  }

  for (let i = state.cats.length - 1; i >= 0; i--) {
    const cat = state.cats[i];
    if (!cat) continue;

    cat.animTime = (cat.animTime || 0) + clampedDt;
    cat.phase = (cat.phase || 0) + clampedDt * 2.2;

    // Step hop physics
    if (cat.hopY < 0 || cat.hopVy !== 0) {
      cat.hopY += cat.hopVy * clampedDt;
      cat.hopVy += 260 * clampedDt;
      if (cat.hopY >= 0) {
        cat.hopY = 0;
        cat.hopVy = 0;
      }
    }

    // Step expression override timer
    if (cat.exprTimer > 0) {
      cat.exprTimer -= clampedDt;
      if (cat.exprTimer <= 0) {
        cat.expr = cat.baseExpr || 'dot';
      }
    }

    // Step local bubble timer
    if (cat.bubble) {
      cat.bubble.life -= clampedDt;
      if (cat.bubble.life <= 0) cat.bubble = null;
    }

    // ---- Mode: YEET (bonked impostor flying off into deep space!) ----
    if (cat.mode === 'yeet') {
      cat.x += (cat.vx || 120) * clampedDt;
      cat.y += (cat.vy || -180) * clampedDt;
      cat.vy = (cat.vy || -180) - 35 * clampedDt;
      cat.dir = Math.floor(cat.animTime * 14) % 2 === 0 ? 1 : -1;
      cat.animFrame = Math.floor(cat.animTime * 10) & 1;
      cat.yeetTimer = (cat.yeetTimer ?? 2.0) - clampedDt;
      if (cat.yeetTimer <= 0 || cat.y < -60 || cat.x < -60 || cat.x > 420) {
        state.cats.splice(i, 1);
      }
      continue;
    }

    // ---- Mode: EVA Tethered Cat floating outside Deck 0 ----
    if (cat.isEva) {
      cat.pose = 'idle';
      cat.animFrame = Math.floor(cat.animTime * 2.2) & 1;
      const hx = cat.evaHomeX ?? (SHIP_RIGHT + 14);
      const hy = cat.evaHomeY ?? (DECK0_Y + 30);
      cat.x = hx + Math.sin(cat.phase * 0.55) * 6.5;
      cat.y = hy + Math.cos(cat.phase * 0.72) * 8.5;
      cat.dir = Math.cos(cat.phase * 0.55) >= 0 ? -1 : 1;
      cat.tetherX = SHIP_RIGHT - 2;
      cat.tetherY = DECK0_Y + 26;

      cat.bubbleTimer -= clampedDt;
      if (cat.bubbleTimer <= 0) {
        cat.bubbleTimer = 5.5 + rand(rng) * 5.0;
        emitBubble(state, cat, pick(['ZERO-G!', 'SHINY!', 'SALVAGE!', 'FLOAT~'], rng), 1.6, hooks);
      }
      continue;
    }

    // ---- Mode: Impostor Alien Cat Comedy Run (never harms rooms!) ----
    if (cat.isImpostor) {
      const speed = baseWalkSpeed * (cat.speedMult || 1.55);
      cat.prop = 'fish'; // Always clutching stolen fish!
      cat.animFrame = Math.floor(cat.animTime * 9.0) & 1;

      if (cat.mode === 'to_elev') {
        cat.pose = 'walk';
        const dx = elevWaitX - cat.x;
        cat.dir = dx < 0 ? -1 : 1;
        cat.x += Math.sign(dx) * speed * clampedDt;
        cat.y = deckFloorY(cat.deck);
        if (Math.abs(dx) <= 3) {
          cat.x = elevWaitX;
          cat.mode = 'wait_elev';
        }
      } else if (cat.mode === 'wait_elev') {
        cat.pose = 'idle';
        cat.x = elevWaitX;
        cat.y = deckFloorY(cat.deck);
        cat.dir = -1;
        if (cat.targetDeck === cat.deck) {
          cat.mode = 'impostor_run';
          const dRooms = rooms.filter((r) => r.deck === cat.deck);
          const rm = dRooms.length > 0 ? pick(dRooms, rng) : null;
          cat.targetX = rm ? getRoomBounds(rm).maxX : (COL_X[0] + 24);
        }
      } else if (cat.mode === 'ride_elev') {
        cat.pose = 'idle';
        const destDeck = Math.max(0, Math.min(deckCount - 1, cat.targetDeck ?? 0));
        const ty = deckFloorY(destDeck);
        // Strictly lock riding cat inside the glass elevator carriage!
        cat.y = elevY;
        if (Math.abs(elevY - ty) <= 3) {
          cat.y = ty;
          cat.deck = destDeck;
          cat.mode = 'impostor_run';
          const dRooms = rooms.filter((r) => r.deck === destDeck);
          const rm = dRooms.length > 0 ? pick(dRooms, rng) : null;
          cat.targetX = rm ? getRoomBounds(rm).maxX : (COL_X[0] + 24);
        }
      } else {
        cat.pose = 'walk';
        const dx = cat.targetX - cat.x;
        if (Math.abs(dx) <= 4) {
          // Pick another built room (never unbuilt decks or empty + BUILD slots!)
          if (rooms.length > 0) {
            const sameDeckRooms = rooms.filter((r) => r.deck === cat.deck);
            const jumpDeck = rooms.some((r) => r.deck !== cat.deck) && rand(rng) < 0.4;
            const targetRm = jumpDeck
              ? pick(rooms, rng)
              : (sameDeckRooms.length > 0 ? pick(sameDeckRooms, rng) : pick(rooms, rng));
            const b = getRoomBounds(targetRm);
            cat.targetDeck = targetRm.deck;
            cat.targetX = Math.abs(cat.x - b.minX) > Math.abs(cat.x - b.maxX) ? b.minX : b.maxX;
            if (cat.targetDeck !== cat.deck) {
              cat.mode = 'to_elev';
            }
          } else {
            cat.targetX = COL_X[0] + 24;
          }
        } else {
          cat.dir = dx < 0 ? -1 : 1;
          cat.x += Math.sign(dx) * speed * clampedDt;
          cat.y = deckFloorY(cat.deck);
        }
      }

      cat.bubbleTimer -= clampedDt;
      if (cat.bubbleTimer <= 0) {
        cat.bubbleTimer = 2.4 + rand(rng) * 2.2;
        emitBubble(state, cat, pick(['TOTALLY CAT!', 'MEOW? YES!', 'MY FISH!', 'NOT ALIEN!'], rng), 1.6, hooks);
      }
      continue;
    }

    // ---- Regular & SSR Cat Movement / Elevator / Personality FSM ----
    const speed = baseWalkSpeed * (cat.speedMult || 1.0);
    cat.col = cat.x >= COL_X[1] ? 1 : 0;

    if (cat.mode === 'to_elev') {
      cat.pose = 'walk';
      cat.animFrame = Math.floor(cat.animTime * 6.5 * (cat.speedMult || 1)) & 1;
      const dx = elevWaitX - cat.x;
      cat.dir = dx < 0 ? -1 : 1;
      cat.x += Math.sign(dx) * speed * clampedDt;
      cat.y = deckFloorY(cat.deck);
      if (Math.abs(dx) <= 2.5) {
        cat.x = elevWaitX;
        cat.mode = 'wait_elev';
      }
    } else if (cat.mode === 'wait_elev') {
      cat.pose = 'idle';
      cat.animFrame = Math.floor(cat.animTime * 2.2) & 1;
      cat.x = elevWaitX;
      cat.y = deckFloorY(cat.deck);
      cat.dir = -1; // Face elevator door while waiting!
      if (cat.targetDeck === cat.deck) {
        cat.mode = 'walk';
      }
    } else if (cat.mode === 'ride_elev') {
      cat.pose = 'idle';
      cat.animFrame = Math.floor(cat.animTime * 2.5) & 1;
      const destDeck = Math.max(0, Math.min(deckCount - 1, cat.targetDeck ?? 0));
      const targetY = deckFloorY(destDeck);
      // Strictly lock riding cat to the physical glass elevator car (ZERO levitation!)
      cat.y = elevY;
      if (Math.abs(elevY - targetY) <= 3) {
        cat.y = targetY;
        cat.deck = destDeck;
        cat.mode = 'walk';
      }
    } else if (cat.mode === 'walk') {
      cat.pose = 'walk';
      cat.animFrame = Math.floor(cat.animTime * 6.5 * (cat.speedMult || 1)) & 1;
      cat.y = deckFloorY(cat.deck);
      const dx = cat.targetX - cat.x;
      if (Math.abs(dx) <= 2.5) {
        cat.x = cat.targetX;
        cat.mode = cat.nextMode || 'idle';
        cat.stateTimer = cat.nextDuration || (2.0 + rand(rng) * 2.5);
        // Personality arrival flourish!
        if (cat.mode === 'nap') {
          cat.pose = 'nap';
          if (cat.personality === 'BOX_LOVER') {
            cat.hopVy = -44; // cute hop into box!
            emitBubble(state, cat, pick(['BOX!', 'IF I FIT'], rng), 1.6, hooks);
          } else if (cat.personality === 'SLACKER') {
            emitBubble(state, cat, pick(['Zzz', '5 MIN'], rng), 1.6, hooks);
          }
        } else if (cat.mode === 'snack') {
          cat.pose = 'work';
          cat.expr = 'happy';
          cat.exprTimer = 2.2;
          emitBubble(state, cat, pick(['FISH?', 'YUM!', 'TUNA!'], rng), 1.6, hooks);
        } else if (cat.mode === 'gaze') {
          cat.pose = 'idle';
          cat.expr = 'star';
          cat.exprTimer = 2.4;
          cat.dir = cat.x > 180 ? 1 : -1; // face outward toward window/space!
          emitBubble(state, cat, pick(['OOO!', 'STAR!'], rng), 1.6, hooks);
        } else if (cat.mode === 'work') {
          cat.pose = 'work';
          if (cat.personality === 'WORKAHOLIC') {
            emitBubble(state, cat, pick(['WORK!', 'GO!'], rng), 1.4, hooks);
          }
        }
      } else {
        cat.dir = dx < 0 ? -1 : 1;
        cat.x += Math.sign(dx) * speed * clampedDt;
      }
    } else if (cat.mode === 'work' || cat.mode === 'snack') {
      cat.pose = 'work';
      cat.y = deckFloorY(cat.deck);
      cat.animFrame = Math.floor(cat.animTime * (cat.personality === 'WORKAHOLIC' ? 6.8 : 4.5)) & 1;

      // WORKAHOLIC throws welding/tool sparks while working!
      if (cat.mode === 'work' && (cat.personality === 'WORKAHOLIC' || cat.isSSR)) {
        cat.sparkTimer -= clampedDt;
        if (cat.sparkTimer <= 0) {
          cat.sparkTimer = 0.55 + rand(rng) * 0.65;
          emitSparks(state, cat.x + cat.dir * 7, cat.y - 7, 3, 28, hooks);
        }
      }

      cat.stateTimer -= clampedDt;
      if (cat.stateTimer <= 0) {
        pickNextGoal(state, cat, rooms, deckCount, rng);
      }
    } else if (cat.mode === 'nap') {
      cat.pose = 'nap';
      cat.y = deckFloorY(cat.deck);
      cat.animFrame = Math.floor(cat.animTime * 1.4) & 1;
      cat.stateTimer -= clampedDt;
      if (cat.stateTimer <= 0) {
        pickNextGoal(state, cat, rooms, deckCount, rng);
      }
    } else {
      // 'idle' or 'gaze'
      cat.pose = 'idle';
      cat.y = deckFloorY(cat.deck);
      cat.animFrame = Math.floor(cat.animTime * 2.2) & 1;
      cat.stateTimer -= clampedDt;
      if (cat.stateTimer <= 0) {
        pickNextGoal(state, cat, rooms, deckCount, rng);
      }
    }

    // Periodic ambient personality / SSR chatter bubbles
    cat.bubbleTimer -= clampedDt;
    if (cat.bubbleTimer <= 0) {
      cat.bubbleTimer = 5.5 + rand(rng) * 6.5;
      if (cat.isSSR) {
        const ssrDef = SSR_ARCHETYPES.find((a) => a.id === cat.ssrId);
        emitBubble(state, cat, pick(ssrDef ? ssrDef.bubbles : ['SSR!', 'PURR~'], rng), 1.6, hooks);
      } else {
        const pDef = PERSONALITIES[cat.personality] || PERSONALITIES.CURIOUS;
        emitBubble(state, cat, pick(pDef.bubbles, rng), 1.5, hooks);
      }
    }
  }

  // Keep world state's elevator car perfectly synced with riding cats (prevents double-step in world.js)
  if (typeof state.elevY === 'number' || state.elevator) {
    state.elevY = elevY;
    if (state.elevator && typeof state.elevator === 'object') {
      state.elevator.y = elevY;
      state.elevator.targetY = elevY;
    }
  }
}

// ---- 16. WebGL2 Pixelcore G-Buffer Batch Renderer ----
/**
 * Draws a procedural 16x18 micro-chibi cat astronaut into pixelcore's G-buffer batch!
 * Uses compiled horizontal spans + batch.style({ z, occ: 0, emis, shade: 'round' }) + batch.rect(...).
 */
export function drawCat(batch, cat, camY = 0, Z = null, opts = {}) {
  if (!batch || !cat) return;

  const z = opts.z ?? (typeof Z === 'number' ? Z : (Z && Z.ACTOR != null ? Z.ACTOR : 0.5));
  const flip = opts.flip ?? (cat.dir < 0);
  const scale = opts.scale ?? 1;
  const baseEmis = opts.emis ?? 0;

  // pixelcore's r.batch takes WORLD coordinates (GPU subtracts scene.camera.y automatically);
  // use viewY strictly for viewport culling so Deck 8+ cats never get culled or double-scrolled!
  const worldX = Math.round(cat.x);
  const worldBottomY = Math.round(cat.y + (cat.hopY || 0));
  const viewY = worldBottomY - camY;

  // Viewport cull (360x640 virtual frame with generous margin)
  if (viewY < -36 || viewY > 680) return;

  // Draw EVA tether cable back to ship airlock in WORLD coords if floating outside!
  if (cat.isEva && opts.drawTether !== false && cat.tetherX != null && cat.tetherY != null) {
    const ax = Math.round(cat.tetherX);
    const ay = Math.round(cat.tetherY);
    const bx = worldX - (flip ? -3 : 3);
    const by = worldBottomY - 5;
    const tetherZ = (Z && typeof Z === 'object' && Z.PROP != null) ? Z.PROP : 0.46;
    batch.style({ z: tetherZ, occ: 0, emis: 40, shade: 'flat' });
    const steps = 10;
    for (let s = 1; s < steps; s++) {
      const t = s / steps;
      const sag = Math.sin(t * Math.PI) * 5;
      const px = Math.round(ax + (bx - ax) * t);
      const py = Math.round(ay + (by - ay) * t + sag);
      batch.rect(px, py, 1, 1, (s & 1) ? 0xc8c8c8 : 0x4a4a4a);
    }
  }

  const animTime = cat.animTime || 0;
  const compiled = getCompiledSpans(cat, {
    pose: opts.pose || cat.pose || 'idle',
    frame: opts.frame ?? cat.animFrame ?? 0,
    expr: opts.expr || cat.expr || 'dot',
    alienWiggle: Math.floor(animTime * 5.5) & 1,
    alienEyePulse: Math.floor(animTime * 3.8) % 3 === 0,
    ssrSparkle: Math.floor(animTime * 3.0) & 1,
  });

  const ox = Math.round(worldX - (compiled.w * scale) * 0.5);
  const oy = Math.round(worldBottomY - compiled.h * scale);

  // Pass 1: Crisp monochrome ink-wash cat spans (receives real 2D lighting!)
  if (compiled.normalSpans.length > 0) {
    batch.style({ z, occ: 0, emis: baseEmis, shade: 'round' });
    for (let i = 0; i < compiled.normalSpans.length; i++) {
      const [sx, sy, len, t] = compiled.normalSpans[i];
      const rx = flip ? ox + (compiled.w - sx - len) * scale : ox + sx * scale;
      batch.rect(rx, oy + sy * scale, len * scale, scale, CAT_TONES[t]);
    }
  }

  // Pass 2: Subtle emissive glints (0..255 byte scale: EVA glass glint, SSR sparkles, impostor eyes, welder/laser)
  if (compiled.emisSpans.length > 0) {
    const hiEmis = cat.isSSR ? 215 : (cat.isImpostor ? 195 : 165);
    batch.style({ z, occ: 0, emis: Math.max(baseEmis, hiEmis), shade: 'round' });
    for (let i = 0; i < compiled.emisSpans.length; i++) {
      const [sx, sy, len, t] = compiled.emisSpans[i];
      const rx = flip ? ox + (compiled.w - sx - len) * scale : ox + sx * scale;
      batch.rect(rx, oy + sy * scale, len * scale, scale, CAT_TONES[t]);
    }
  }
}
