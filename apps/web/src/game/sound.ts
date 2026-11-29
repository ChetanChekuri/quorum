import {
  fan,
  roll,
  slide,
  strike,
  whoosh,
  type Body,
  type Fan,
  type Roll,
  type Slide,
  type Strike,
  type Whoosh,
} from './foley.ts'

type Layer =
  | (Readonly<{ kind: 'struck'; at: number }> & Strike)
  | (Readonly<{ kind: 'scraped'; at: number }> & Slide)
  | (Readonly<{ kind: 'rolled'; at: number }> & Roll)
  | (Readonly<{ kind: 'fan'; at: number }> & Fan)
  | (Readonly<{ kind: 'air'; at: number }> & Whoosh)

/* Every sound is rack hardware: plastic keys and bezels, steel latches, rails
   and chassis panels, relays, buzzers, and fans, each a physical model in
   foley.ts, down to the air a moving panel pushes. */

/* Every tone is in C major pentatonic, the menu hover's scale, with C6 as home:
   up to C6 is good, C6 twice is joined, C6 to E6 is more, an octave up is a
   gain, and low C5 is no. Error and incident buzz off key on purpose (exact). */
const PENTATONIC = [0, 2, 4, 7, 9, 12]
const C5 = 523.25,
  G5 = 783.99,
  A5 = 880,
  C6 = 1046.5,
  E6 = 1318.51,
  G6 = 1567.98,
  C7 = 2093
const note = (frequency: number): number => {
  const semis = 12 * Math.log2(frequency / 261.63)
  const octave = Math.floor(semis / 12)
  const within = semis - octave * 12
  const best = PENTATONIC.reduce((a, b) => (Math.abs(b - within) < Math.abs(a - within) ? b : a))
  return 261.63 * 2 ** ((octave * 12 + best) / 12)
}

/* Hardware is never in key: a latch rings where its steel puts it. */
const struck = (at: number, hit: Strike): Layer => ({ kind: 'struck', at, ...hit })

/* Signals and ceremonies are tuned parts, like the bars of a door chime:
   the lowest mode lands on the key, and the rest stay where physics puts them. */
const tuned = (at: number, hit: Strike): Layer =>
  struck(at, { ...hit, bodies: hit.bodies.map((body) => ({ ...body, size: note(body.size) })) })

const scraped = (at: number, move: Slide): Layer => ({ kind: 'scraped', at, ...move })

/* A sled on ball-bearing slide rails. The rails are loaded by the sled and
   run in grease, so they barely ring: the sound is the balls, not the steel. */
const rolled = (at: number, length: number, from: number, to: number, gain: number): Layer => ({
  kind: 'rolled',
  at,
  length,
  from,
  to,
  rough: 0.5,
  ring: 0.006,
  gain,
  bodies: [
    { size: 620, shape: 'plate', material: 'iron', gain: 0.7, span: 0.25 },
    { size: 1900, shape: 'plate', material: 'iron', gain: 0.4, span: 0.05 },
    { size: 240, shape: 'plate', material: 'iron', gain: 0.6, span: 0.4 },
  ],
})

type Impact = Readonly<{
  at?: number
  size: number
  shape: Body['shape']
  material: Body['material']
  /** 0 to 1: a hard part touches for a fraction of a millisecond, a soft one for over one. */
  hardness: number
  gain: number
}>

const contactOf = (hardness: number): number => 0.05 + 1.4 * (1 - hardness) ** 2

const impact = ({ at = 0, size, shape, material, hardness, gain }: Impact): Array<Layer> => [
  struck(at, {
    contact: contactOf(hardness),
    rough: 0.25 * hardness,
    gain,
    bodies: [{ size, shape, material, gain: 1 }],
  }),
]

/* Teeth passing a pawl: one part struck again and again, so it rings through the run. */
const ratchet = (object: Impact, length: number, from: number, to: number): Array<Layer> => {
  const hits: Array<number> = []
  for (let time = 1000 / from; time < length; time += 1000 / (from + ((to - from) * time) / length))
    hits.push(time)
  return [
    struck(object.at ?? 0, {
      contact: contactOf(object.hardness),
      rough: 0.25 * object.hardness,
      hits,
      gain: object.gain,
      bodies: [{ size: object.size, shape: object.shape, material: object.material, gain: 1 }],
    }),
  ]
}

/* Air pushed by a moving part, its turbulence band moving from one centre to another. */
const hiss = (
  at: number,
  from: number,
  to: number,
  attack: number,
  decay: number,
  gain: number,
): Layer => ({ kind: 'air', at, attack, decay, from, to, gain })

/* A cooling fan changing speed, in revolutions per minute. */
const motor = (at: number, from: number, to: number, length: number, gain: number): Layer => ({
  kind: 'fan',
  at,
  from,
  to,
  length,
  gain,
})

/* A sheet steel chassis taking a blow. Its plate modes run well above the
   fundamental, so laptop and phone speakers, which play nothing below about
   200-370 Hz, still carry the weight. The drop in pitch is the second panel. */
const thump = (
  at: number,
  from: number,
  to: number,
  length: number,
  gain: number,
): Array<Layer> => [
  struck(at, {
    contact: Math.min(3, Math.max(0.6, length / 80)),
    rough: 0.2,
    ring: length / 1000,
    gain: gain * 0.8,
    bodies: [
      { size: from, shape: 'plate', material: 'iron', gain: 1, span: 0.4 },
      { size: Math.max(to * 2, 90) * 1.19, shape: 'plate', material: 'iron', gain: 0.6, span: 0.3 },
    ],
  }),
]

/* An in-key signal is a solenoid striking a bolted steel bar, as in a door
   chime but damped by its mounts, so it goes tonk, not ting; an exact one is
   a buzzer, its armature hammering a steel plate about 110 times a second. */
const beep = (
  at: number,
  frequency: number,
  length: number,
  gain: number,
  _onset = 6,
  exact = false,
): Layer =>
  exact
    ? {
        kind: 'struck',
        at,
        contact: 0.08,
        rough: 0.3,
        ring: 0.03,
        hits: Array.from({ length: Math.floor(length / 9) }, (_, index) => (index + 1) * 9),
        gain: gain * 1.6,
        bodies: [
          { size: frequency, shape: 'plate', material: 'iron', gain: 1 },
          { size: frequency * 3.1, shape: 'plate', material: 'steel', gain: 0.4 },
        ],
      }
    : tuned(at, {
        contact: 0.12,
        rough: 0.4,
        ring: (length + 120) / 1000,
        gain: gain * 1.6,
        bodies: [
          { size: frequency, shape: 'bar', material: 'steel', gain: 1 },
          /* The chime's housing shakes, and the plunger clacks on its stop. */
          { size: frequency * 0.37, shape: 'plate', material: 'iron', gain: 0.5, span: 0.08 },
          { size: 3500, shape: 'plate', material: 'iron', gain: 0.3 },
        ],
      })

/* A steel rail bolted into the rack, struck: the ceremonies' chords. */
const rail = (at: number, frequency: number, gain: number): Layer =>
  tuned(at, {
    contact: 0.4,
    rough: 0.25,
    ring: 1.2,
    gain: gain * 3,
    bodies: [
      { size: frequency, shape: 'bar', material: 'steel', gain: 1 },
      /* The rack frame it is bolted to answers. */
      { size: frequency * 0.6, shape: 'plate', material: 'iron', gain: 0.35, span: 0.3 },
    ],
  })

const TIER = { control: 0.18, gesture: 0.445, notice: 0.978, hero: 0.945 } as const

type Spec = Readonly<{
  tier: keyof typeof TIER
  vary: number
  room: number
  trim: number
  ring: number
  layers: ReadonlyArray<Layer>
}>

const control = (trim: number, layers: ReadonlyArray<Layer>): Spec => ({
  tier: 'control',
  vary: 0.05,
  room: 0.12,
  trim,
  ring: 0.05,
  layers,
})
const gesture = (trim: number, layers: ReadonlyArray<Layer>): Spec => ({
  tier: 'gesture',
  vary: 0.04,
  room: 0.18,
  trim,
  ring: 0.12,
  layers,
})
const notice = (trim: number, layers: ReadonlyArray<Layer>): Spec => ({
  tier: 'notice',
  vary: 0,
  room: 0.12,
  trim,
  ring: 0.35,
  layers,
})
const hero = (trim: number, layers: ReadonlyArray<Layer>): Spec => ({
  tier: 'hero',
  vary: 0,
  room: 0.35,
  trim,
  ring: 0.35,
  layers,
})

/* A key cap bottoming out on its steel frame. */
const key = (at: number, size: number, gain: number): Array<Layer> => [
  struck(at, {
    contact: contactOf(0.8),
    rough: 0.2,
    gain,
    bodies: [
      { size, shape: 'plate', material: 'plastic', gain: 1, span: 0.015 },
      { size: size * 1.9, shape: 'plate', material: 'steel', gain: 0.35, span: 0.04 },
    ],
  }),
]
/* A sprung steel latch hitting its stop in an iron housing.*/
const latch = (at: number, size: number, gain: number): Array<Layer> => [
  struck(at, {
    contact: 0.05,
    striker: 'steel',
    rough: 0.5,
    /* Its own spring presses on the pawl, so it stops within a few cycles. */
    ring: 0.008,
    gain,
    bodies: [
      { size, shape: 'plate', material: 'steel', gain: 1, span: 0.03 },
      { size: size * 0.35, shape: 'plate', material: 'iron', gain: 0.25, span: 0.12 },
    ],
  }),
]

const SOUNDS = {
  clockin: hero(9.4, [
    hiss(0, 2600, 1800, 60, 150, 0.12),
    ...latch(270, 1500, 0.7),
    ...thump(270, 150, 55, 180, 0.9),
    ...impact({
      at: 272,
      size: 160,
      shape: 'plate',
      material: 'plastic',
      hardness: 0.4,
      gain: 0.6,
    }),
    beep(380, G5, 60, 0.18),
    beep(480, C6, 90, 0.18),
  ]),
  burst: gesture(1.1, [
    ...thump(0, 130, 40, 260, 1.4),
    ...impact({ size: 200, shape: 'plate', material: 'plastic', hardness: 0.5, gain: 1 }),
    ...impact({ size: 1100, shape: 'plate', material: 'iron', hardness: 0.9, gain: 0.25 }),
  ]),
  pop: control(15.4, [...key(0, 1800, 0.6), ...thump(0, 240, 120, 50, 0.3)]),
  hover: control(
    11.5,
    impact({ size: 2093, shape: 'bar', material: 'plastic', hardness: 0.3, gain: 0.25 }),
  ),
  choose: control(9.1, [
    ...key(0, 1400, 0.8),
    ...thump(0, 200, 90, 80, 0.5),
    beep(20, C6, 50, 0.3),
  ]),

  tick: control(14.8, [...key(0, 2400, 0.7), ...thump(0, 260, 140, 35, 0.25)]),
  /* A plastic lever hits its stop in a plastic housing, and a spring contact closes. */
  toggle: control(11.8, [
    struck(0, {
      contact: 0.25,
      rough: 0.2,
      gain: 1,
      bodies: [
        { size: 900, shape: 'plate', material: 'plastic', gain: 0.6 },
        { size: 300, shape: 'plate', material: 'plastic', gain: 0.7 },
        { size: 1800, shape: 'plate', material: 'iron', gain: 0.4 },
      ],
    }),
    struck(28, {
      contact: 0.06,
      gain: 0.35,
      bodies: [{ size: 2300, shape: 'plate', material: 'iron', gain: 1 }],
    }),
  ]),
  open: control(-2.0, [
    hiss(0, 5000, 2000, 10, 140, 0.6),
    ...latch(70, 1400, 0.45),
    ...thump(70, 170, 65, 130, 1),
  ]),
  close: control(2.0, [
    ...latch(0, 1200, 0.55),
    ...thump(0, 160, 60, 130, 1),
    hiss(5, 2500, 4500, 2, 110, 0.4),
  ]),
  switch: control(14.3, [
    ...key(0, 2000, 0.6),
    ...thump(0, 240, 130, 40, 0.3),
    ...key(16, 2600, 0.3),
  ]),
  pick: control(5.0, [
    ...ratchet(
      { size: 2200, shape: 'plate', material: 'plastic', hardness: 0.6, gain: 0.25 },
      50,
      90,
      140,
    ),
    ...latch(55, 1600, 0.55),
    ...thump(55, 190, 70, 120, 1),
  ]),

  /* A sled lets go of its latch and starts rolling out on ball-bearing rails. */
  lift: gesture(1.0, [...latch(0, 1500, 0.3), rolled(5, 70, 0.2, 0.4, 0.8)]),
  detent: control(12.6, [...key(0, 3200, 0.3), ...thump(0, 300, 180, 25, 0.15)]),
  /* A part set down on its rubber feet. */
  drop: gesture(4.3, [
    ...thump(0, 150, 55, 140, 1),
    ...impact({ size: 180, shape: 'plate', material: 'rubber', hardness: 0.3, gain: 0.9 }),
    ...key(0, 1500, 0.3),
  ]),
  pull: gesture(9.3, [
    hiss(0, 3000, 2400, 3, 30, 0.25),
    ...impact({ at: 25, size: 700, shape: 'plate', material: 'plastic', hardness: 0.4, gain: 0.5 }),
    ...thump(25, 180, 90, 70, 0.4),
  ]),
  /* A metal clip seats in a plastic shell, rebounds once, then the shell settles. */
  snap: gesture(11.8, [
    struck(0, {
      contact: 0.1,
      gap: 5,
      rough: 0.15,
      gain: 1,
      bodies: [
        { size: 2600, shape: 'plate', material: 'iron', gain: 0.6 },
        { size: 400, shape: 'plate', material: 'plastic', gain: 0.8 },
      ],
    }),
    struck(14, {
      contact: 0.2,
      gain: 0.4,
      bodies: [{ size: 1700, shape: 'plate', material: 'plastic', gain: 1 }],
    }),
  ]),
  release: gesture(6.1, [
    hiss(0, 1800, 900, 5, 80, 0.3),
    ...key(80, 1200, 0.45),
    ...thump(80, 200, 90, 70, 0.5),
  ]),
  /* A part lands on the board in a short whoosh, rebounds twice, and its retention clip latches. */
  place: gesture(-6.5, [
    hiss(0, 1500, 4500, 18, 6, 0.2),
    struck(20, {
      contact: 1.4,
      gap: 14,
      rough: 0.3,
      gain: 2.8,
      bodies: [
        { size: 180, shape: 'plate', material: 'plastic', gain: 1 },
        { size: 110, shape: 'plate', material: 'wood', gain: 0.9 },
        { size: 620, shape: 'plate', material: 'steel', gain: 0.05 },
      ],
    }),
    struck(28, {
      contact: 0.08,
      rough: 0.1,
      gain: 0.35,
      bodies: [{ size: 1900, shape: 'plate', material: 'iron', gain: 1 }],
    }),
  ]),
  /* A server comes out: its latch lets go, the sled rolls out on its ball-bearing rails, and its fan coasts down. */
  remove: gesture(-1.3, [
    ...latch(0, 1400, 0.45),
    rolled(15, 120, 0.5, 0.2, 0.7),
    motor(10, 9000, 2100, 260, 0.35),
  ]),
  /* A cable plugs in: the jack's contact springs scrape over the plug, the
     latch tab snaps up into its catch and chatters on its own spring, and
     the plug's nose hits the back of the jack, which thuds through the board. */
  connect: gesture(7.3, [
    scraped(0, {
      length: 24,
      from: 0.4,
      to: 0.12,
      ridges: 1,
      rough: 0.35,
      gain: 0.45,
      bodies: [
        { size: 2900, shape: 'plate', material: 'steel', gain: 0.8, span: 0.015 },
        { size: 1100, shape: 'plate', material: 'plastic', gain: 1, span: 0.02 },
      ],
    }),
    struck(24, {
      contact: 0.06,
      striker: 'plastic',
      mass: 12,
      gap: 2.5,
      rough: 0.25,
      gain: 1,
      bodies: [
        { size: 3800, shape: 'bar', material: 'plastic', gain: 1, span: 0.008 },
        { size: 2900, shape: 'plate', material: 'steel', gain: 0.35, span: 0.015 },
      ],
    }),
    struck(24.6, {
      contact: 0.35,
      striker: 'plastic',
      mass: 60,
      rough: 0.2,
      gain: 0.6,
      bodies: [
        { size: 650, shape: 'plate', material: 'plastic', gain: 1, span: 0.04 },
        { size: 210, shape: 'plate', material: 'plastic', gain: 0.5, span: 0.35 },
      ],
    }),
  ]),
  /* A cable unplugs: a thumb presses the tab, the latch lets go, the plug
     slides out over the contact springs, and the cable's jacket flops. */
  cut: gesture(12.1, [
    struck(0, {
      contact: 0.8,
      striker: 'rubber',
      gain: 0.25,
      bodies: [{ size: 3800, shape: 'bar', material: 'plastic', gain: 1, span: 0.008 }],
    }),
    struck(16, {
      contact: 0.05,
      striker: 'plastic',
      rough: 0.2,
      gain: 0.5,
      bodies: [
        { size: 3800, shape: 'bar', material: 'plastic', gain: 1, span: 0.008 },
        { size: 2900, shape: 'plate', material: 'steel', gain: 0.35, span: 0.015 },
      ],
    }),
    scraped(18, {
      length: 30,
      from: 0.15,
      to: 0.6,
      ridges: 1,
      rough: 0.35,
      gain: 0.45,
      bodies: [
        { size: 2900, shape: 'plate', material: 'steel', gain: 0.8, span: 0.015 },
        { size: 1100, shape: 'plate', material: 'plastic', gain: 1, span: 0.02 },
      ],
    }),
    struck(60, {
      contact: 2,
      striker: 'rubber',
      gain: 0.3,
      bodies: [{ size: 320, shape: 'bar', material: 'rubber', gain: 1, span: 0.15 }],
    }),
  ]),
  /* A server spins its fan up while a steel pawl clicks over its lever's teeth, then the lever seats. */
  upgrade: gesture(-0.3, [
    motor(0, 2100, 6600, 260, 0.35),
    ...ratchet(
      { size: 2400, shape: 'plate', material: 'steel', hardness: 0.9, gain: 0.18 },
      220,
      20,
      60,
    ),
    ...latch(230, 1500, 0.4),
    ...thump(230, 160, 70, 120, 0.5),
  ]),
  downgrade: gesture(2.3, [
    motor(0, 6600, 2100, 260, 0.35),
    ...ratchet(
      { size: 2400, shape: 'plate', material: 'steel', hardness: 0.9, gain: 0.18 },
      220,
      60,
      20,
    ),
    ...latch(230, 1500, 0.4),
    ...thump(230, 160, 70, 120, 0.5),
  ]),
  /* The power button clicks, the fan coasts down, then drives back up. */
  reboot: gesture(0.6, [
    ...key(0, 1600, 0.5),
    motor(10, 7800, 1500, 220, 0.35),
    motor(230, 1500, 7800, 260, 0.35),
  ]),
  coin: {
    tier: 'gesture',
    vary: 0,
    room: 0.18,
    trim: 5.3,
    ring: 0.12,
    layers: [
      ...key(0, 2000, 0.3),
      ...thump(0, 200, 80, 120, 0.8),
      ...key(25, 2300, 0.3),
      ...impact({
        at: 25,
        size: 2093,
        shape: 'plate',
        material: 'steel',
        hardness: 0.9,
        gain: 0.25,
      }),
    ],
  },
  undo: gesture(7.1, [
    hiss(0, 3000, 1500, 4, 60, 0.3),
    ...key(60, 1500, 0.4),
    ...thump(60, 190, 90, 70, 0.4),
  ]),

  unlock: hero(12.4, [
    ...thump(0, 160, 60, 120, 0.6),
    ...ratchet(
      { size: 2600, shape: 'plate', material: 'plastic', hardness: 0.7, gain: 0.2 },
      160,
      35,
      35,
    ),
    beep(190, C6, 60, 0.16),
    beep(270, C7, 120, 0.16),
  ]),
  ready: notice(10.9, [beep(0, G5, 40, 0.16), beep(90, G5, 40, 0.16), beep(180, C6, 80, 0.16)]),
  fanfare: hero(0.8, [
    ...latch(0, 1500, 0.4),
    ...thump(0, 140, 45, 250, 1.2),
    rail(20, 261.63, 0.2),
    rail(20, 392, 0.16),
  ]),
  purchase: hero(3.9, [
    ...latch(0, 1500, 0.45),
    ...thump(0, 150, 45, 260, 1.3),
    hiss(10, 4000, 2000, 20, 120, 0.08),
    ...[C6, E6, G6, C7].flatMap((size, step) =>
      impact({
        at: 90 + step * 80,
        size,
        shape: 'bar',
        material: 'steel',
        hardness: 0.9,
        gain: 0.3,
      }),
    ),
    ...[C6, E6, G6, C7].map((frequency) => rail(340, frequency, 0.09)),
  ]),

  settle: notice(10.3, [beep(0, C7, 12, 0.08)]),
  refuse: notice(11.5, [beep(0, C5, 45, 0.18, 8)]),
  notify: notice(13.5, [beep(0, C6, 70, 0.2)]),
  success: notice(10.7, [beep(0, G5, 50, 0.18), beep(90, C6, 80, 0.18)]),
  warn: notice(7.5, [
    beep(0, A5, 60, 0.2, 20),
    beep(150, A5, 60, 0.2, 20),
    beep(300, A5, 60, 0.2, 20),
  ]),
  error: notice(4.7, [
    ...thump(0, 120, 50, 120, 0.6),
    ...thump(130, 120, 50, 120, 0.6),
    beep(0, 233, 80, 0.12, 6, true),
    beep(130, 233, 140, 0.12, 6, true),
  ]),

  incident: hero(2.8, [
    ...thump(0, 110, 40, 300, 1.2),
    ...[0, 1, 2, 3, 4, 5].flatMap((step) => {
      const frequency = step % 2 === 0 ? 784 : 587
      return [
        beep(step * 85, frequency, 60, 0.13),
        beep(step * 85, frequency * 1.06, 60, 0.08, 6, true),
      ]
    }),
  ]),
  era: hero(-1.1, [
    ...thump(0, 90, 30, 600, 1.6),
    ...impact({ size: 140, shape: 'plate', material: 'plastic', hardness: 0.5, gain: 1 }),
    hiss(40, 3000, 2400, 40, 500, 0.1),
    rail(60, 196, 0.16),
    rail(60, 294, 0.13),
    rail(60, 392, 0.06),
  ]),
  achievement: hero(1.5, [
    ...thump(0, 120, 40, 300, 1.4),
    ...impact({ size: 110, shape: 'plate', material: 'plastic', hardness: 0.6, gain: 0.9 }),
    ...latch(0, 1500, 0.3),
    beep(80, G6, 50, 0.15),
    beep(150, C7, 120, 0.15),
  ]),
} satisfies Record<string, Spec>

export type Sound = keyof typeof SOUNDS
export const SOUND_NAMES = Object.keys(SOUNDS) as ReadonlyArray<Sound>

export type Bus = Readonly<{ dry: AudioNode; room: AudioNode }>

/* A room of steel racks: close cabinet walls give dense early reflections,
   the cabinets themselves ring faintly, and highs die first, as air and
   surfaces absorb them: the tail darkens from 9 kHz to under 2 kHz. */
const hallOf = (context: BaseAudioContext): AudioBuffer => {
  const rate = context.sampleRate
  const length = Math.round(rate * 0.7)
  const buffer = context.createBuffer(2, length, rate)
  for (let channel = 0; channel < 2; channel += 1) {
    const data = buffer.getChannelData(channel)
    let dark = 0
    let rumble = 0
    for (let index = 0; index < length; index += 1) {
      const fade = index / length
      const cutoff = 9000 * (1 - fade) ** 2 + 1500
      dark += (Math.random() * 2 - 1 - dark) * (1 - Math.exp((-2 * Math.PI * cutoff) / rate))
      rumble += (dark - rumble) * (1 - Math.exp((-2 * Math.PI * 120) / rate))
      data[index] = 0.9 * (dark - rumble) * (1 - fade) ** 4 * Math.min(1, index / (rate * 0.004))
    }
    for (const [hz, gain] of [
      [610, 0.012],
      [1130, 0.01],
      [1870, 0.008],
    ] as const) {
      const shift = 1 + channel * 0.013
      for (let index = 0; index < length; index += 1)
        data[index]! +=
          gain *
          Math.sin((2 * Math.PI * hz * shift * index) / rate) *
          Math.exp(-index / (rate * 0.18))
    }
    for (const [ms, gain] of [
      [3, 0.45],
      [5, 0.35],
      [8, 0.4],
      [11, 0.3],
      [14, 0.25],
      [19, 0.2],
      [23, 0.15],
    ] as const) {
      /* Each reflection loses some top on the way: a three-tap smear instead of a click. */
      const at = Math.round(((ms + channel * 1.3) / 1000) * rate)
      const sign = channel ? -1 : 1
      data[at - 1]! += 0.25 * gain * sign
      data[at]! += 0.5 * gain * sign
      data[at + 1]! += 0.25 * gain * sign
    }
  }
  return buffer
}

const clipCurve = (() => {
  const curve = new Float32Array(1025)
  for (let index = 0; index < curve.length; index += 1) {
    const x = index / 512 - 1
    curve[index] =
      Math.abs(x) < 0.5 ? x : Math.sign(x) * (0.5 + 0.5 * Math.tanh((Math.abs(x) - 0.5) / 0.5))
  }
  return curve
})()

const busOf = (context: BaseAudioContext, output: AudioNode): Bus => {
  const clipper = context.createWaveShaper()
  clipper.curve = clipCurve
  clipper.oversample = '2x'
  clipper.connect(output)
  const room = context.createConvolver()
  room.buffer = hallOf(context)
  room.connect(clipper)
  return { dry: clipper, room }
}

/* Rendering a model costs milliseconds, so each layer keeps a few renders,
   each struck at its own spot, and replays them faster or slower for pitch:
   the same part, smaller or larger. A sound that never varies keeps one.
   The cache fills in idle time. */
const variantsOf = (spec: Spec): number => (spec.vary > 0 ? 3 : 1)
const rendered = new WeakMap<Layer, Map<string, Array<AudioBuffer>>>()
const bufferOf = (
  context: BaseAudioContext,
  layer: Layer,
  ring: number,
  variants: number,
  random: () => number,
): AudioBuffer => {
  let byKey = rendered.get(layer)
  if (!byKey) rendered.set(layer, (byKey = new Map()))
  const key = `${context.sampleRate} ${ring}`
  let buffers = byKey.get(key)
  if (!buffers) byKey.set(key, (buffers = []))
  if (buffers.length >= variants) return buffers[Math.floor(random() * buffers.length)]!
  const rate = context.sampleRate
  const data =
    layer.kind === 'fan'
      ? fan(layer, rate, 1, random)
      : layer.kind === 'air'
        ? whoosh(layer, rate, 1, random)
        : layer.kind === 'rolled'
          ? roll(layer, rate, 1, ring, random)
          : layer.kind === 'scraped'
            ? slide(layer, rate, 1, ring, random)
            : strike(layer, rate, 1, ring, random)
  const buffer = context.createBuffer(1, data.length, context.sampleRate)
  buffer.copyToChannel(data, 0)
  buffers.push(buffer)
  return buffer
}

const schedule = (
  context: BaseAudioContext,
  output: AudioNode,
  layer: Layer,
  start: number,
  pitch: number,
  spec: Spec,
  random: () => number = Math.random,
): number => {
  const at = start + layer.at / 1000
  const source = context.createBufferSource()
  source.buffer = bufferOf(context, layer, spec.ring, variantsOf(spec), random)
  source.playbackRate.value = pitch
  source.connect(output)
  source.start(at)
  return at + source.buffer.duration / source.playbackRate.value
}

const render = (
  context: BaseAudioContext,
  bus: Bus,
  sound: Sound,
  { pitch = 1, pan = 0, start = context.currentTime, random = Math.random } = {},
): number => {
  const spec: Spec = SOUNDS[sound]
  const jitter = () => (spec.vary > 0 ? random() * 2 - 1 : 0)
  const level = context.createGain()
  level.gain.value = TIER[spec.tier] * 10 ** (spec.trim / 20) * (1 + jitter() * spec.vary * 2)
  const panner = context.createStereoPanner()
  panner.pan.value = pan
  const send = context.createGain()
  send.gain.value = spec.room
  level.connect(panner)
  panner.connect(bus.dry)
  panner.connect(send).connect(bus.room)
  /* Pitch drifts a fifth of the level's variation, so a repeat stays on its note. */
  const varied = pitch * (1 + jitter() * spec.vary * 0.2)
  return spec.layers.reduce(
    (end, layer) => Math.max(end, schedule(context, level, layer, start, varied, spec, random)),
    start,
  )
}

const warm = (context: BaseAudioContext): void => {
  const queue = Object.values(SOUNDS).flatMap((spec: Spec) =>
    spec.layers.flatMap((layer) =>
      Array.from({ length: variantsOf(spec) }, () => ({ layer, spec })),
    ),
  )
  const idle = (run: () => void) =>
    typeof requestIdleCallback === 'function' ? requestIdleCallback(run) : setTimeout(run, 50)
  const step = () => {
    const until = performance.now() + 8
    while (queue.length > 0 && performance.now() < until) {
      const { layer, spec } = queue.shift()!
      bufferOf(context, layer, spec.ring, variantsOf(spec), Math.random)
    }
    if (queue.length > 0) idle(step)
  }
  idle(step)
}

const REPEAT_GAP_MS = 40
const lastPlayed = new Map<Sound, number>()

const MASTER = 0.5

let volume = 1

let live: Readonly<{ context: AudioContext; master: GainNode; bus: Bus }> | undefined

let pointerPan = 0
if (typeof window !== 'undefined') {
  addEventListener(
    'pointerdown',
    (event) => (pointerPan = (event.clientX / Math.max(1, innerWidth)) * 2 - 1),
    true,
  )
  addEventListener('keydown', () => (pointerPan = 0), true)
}

let muted = false

let audioUnavailable = false

export const setMuted = (value: boolean): void => {
  muted = value
}

export const setVolume = (percent: number): void => {
  volume = Math.min(1, Math.max(0, percent / 100))
  if (live) live.master.gain.setTargetAtTime(MASTER * volume, live.context.currentTime, 0.02)
}

const canPlay = (): boolean => !audioUnavailable && typeof AudioContext !== 'undefined'

/** The shared audio graph, built on first use after the player has interacted. */
export const audioOut = (): Readonly<{ context: AudioContext; master: GainNode }> | undefined => {
  if (muted || !canPlay()) return undefined
  if (!(navigator.userActivation?.hasBeenActive ?? true)) return undefined
  if (!live) {
    try {
      const context = new AudioContext({ latencyHint: 'interactive' })
      const master = context.createGain()
      master.gain.value = MASTER * volume
      master.connect(context.destination)
      live = { context, master, bus: busOf(context, master) }
      warm(context)
    } catch {
      audioUnavailable = true
      return undefined
    }
  }
  if (live.context.state === 'suspended') void live.context.resume()
  return live
}

/* The board's music sets these while it plays: the key every tone moves to,
   and the ceremony that takes over a raised round or a new Era. */
let keyRatio = 1
let ceremony: (() => number | undefined) | undefined
export const setKey = (semitones: number): void => {
  keyRatio = 2 ** (semitones / 12)
}
export const setCeremony = (run: (() => number | undefined) | undefined): void => {
  ceremony = run
}

/* Collecting in a streak climbs the scale to the octave, and resets after a pause. */
const STREAK = [0, 2, 4, 7, 9, 12]
const STREAK_GAP_MS = 1600
let streak = 0
let streakAt = -Infinity

export const play = (sound: Sound, pitch = 1, spatial = false): void => {
  const now = performance.now()
  if (now - (lastPlayed.get(sound) ?? -Infinity) < REPEAT_GAP_MS) return
  const out = audioOut()
  if (!out || !live) return
  lastPlayed.set(sound, now)
  let shifted = pitch
  if (sound === 'coin') {
    streak = now - streakAt < STREAK_GAP_MS ? Math.min(streak + 1, STREAK.length - 1) : 0
    streakAt = now
    shifted *= 2 ** (STREAK[streak]! / 12)
  }
  /* With the music on, the round and the Era are one ceremony on the downbeat;
     the fanfare's latch and thump land with its first chord. */
  const grand = sound === 'fanfare' || sound === 'era'
  const start = grand && ceremony ? ceremony() : undefined
  if (grand && ceremony && start === undefined) return
  render(live.context, live.bus, sound, {
    pitch: shifted * keyRatio,
    pan: spatial ? pointerPan * 0.35 : 0,
    ...(start === undefined ? {} : { start }),
  })
}
