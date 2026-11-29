type Layer =
  | Readonly<{
      kind: 'modes'
      at: number
      partials: ReadonlyArray<number>
      amplitudes: ReadonlyArray<number>
      damping: number
    }>
  | Readonly<{
      kind: 'noise'
      at: number
      attack: number
      decay: number
      gain: number
      filter: BiquadFilterType
      frequency: number
      to: number
      q: number
    }>
  | Readonly<{
      kind: 'tone'
      at: number
      wave: OscillatorType
      frequency: number
      to: number
      attack: number
      hold: number
      decay: number
      gain: number
      cutoff: number
    }>

const SHAPE = {
  bar: [1, 2.78, 5.44, 9, 13.44],
  plate: [1, 1.59, 2.14, 2.3, 2.65, 2.92, 3.5],
  string: [1, 2, 3, 4, 5, 6],
} as const

const MATERIAL = { steel: 0.0015, iron: 0.02, plastic: 0.06, rubber: 0.25 } as const

type Impact = Readonly<{
  at?: number
  size: number
  shape: keyof typeof SHAPE
  material: keyof typeof MATERIAL
  hardness: number
  gain: number
}>

const impact = ({ at = 0, size, shape, material, hardness, gain }: Impact): Array<Layer> => {
  /* A struck object's fundamental lands on a note of the key, C major pentatonic. */
  const partials = SHAPE[shape].map((ratio) => note(size) * ratio)
  const slope = -(1 - hardness) * 0.0006
  const raw = partials.map((frequency) => Math.max(0, 1 + slope * (frequency - size)))
  const total = raw.reduce((sum, value) => sum + value, 0)
  return [
    {
      kind: 'modes',
      at,
      partials,
      amplitudes: raw.map((value) => (value / total) * gain),
      damping: MATERIAL[material],
    },
    {
      kind: 'noise',
      at,
      attack: 0.5,
      decay: 4 + 6 * (1 - hardness),
      gain: gain * 0.5 * hardness,
      filter: 'bandpass',
      frequency: 1500 + 6000 * hardness,
      to: 1500 + 6000 * hardness,
      q: 0.8,
    },
  ]
}

const ratchet = (object: Impact, length: number, from: number, to: number): Array<Layer> => {
  const layers: Array<Layer> = []
  for (let time = 0; time < length;) {
    layers.push(...impact({ ...object, at: (object.at ?? 0) + time }))
    time += 1000 / (from + ((to - from) * time) / length)
  }
  return layers
}

const hiss = (
  at: number,
  from: number,
  to: number,
  attack: number,
  decay: number,
  gain: number,
): Layer => ({
  kind: 'noise',
  at,
  attack,
  decay,
  gain,
  filter: 'bandpass',
  frequency: from,
  to,
  q: 1.2,
})

const motor = (at: number, from: number, to: number, length: number, gain: number): Layer => ({
  kind: 'tone',
  at,
  wave: 'sawtooth',
  frequency: from,
  to,
  attack: 10,
  hold: length - 40,
  decay: 30,
  gain,
  cutoff: 900,
})

/* The sub sine is quiet, and a filtered saw an octave up carries the weight
   on laptop and phone speakers, which play nothing below about 200-370 Hz. */
const thump = (
  at: number,
  from: number,
  to: number,
  length: number,
  gain: number,
): Array<Layer> => [
  {
    kind: 'tone',
    at,
    wave: 'sine',
    frequency: from,
    to,
    attack: 1,
    hold: 0,
    decay: length,
    gain: gain * 0.35,
    cutoff: 1000,
  },
  {
    kind: 'tone',
    at,
    wave: 'sawtooth',
    frequency: Math.max(160, from * 2),
    to: Math.max(110, to * 2),
    attack: 1,
    hold: 0,
    decay: length * 0.7,
    gain: gain * 0.45,
    cutoff: 900,
  },
]

/* Every tone is in C major pentatonic, the menu hover's scale, with C6 as home:
   up to C6 is good, C6 twice is joined, C6 to E6 is more, an octave up is a
   gain, and low C5 is no. Error and incident stay off key on purpose (exact). */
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
const beep = (
  at: number,
  frequency: number,
  length: number,
  gain: number,
  onset = 6,
  exact = false,
): Layer => ({
  kind: 'tone',
  at,
  wave: 'triangle',
  frequency: exact ? frequency : note(frequency),
  to: exact ? frequency : note(frequency),
  attack: Math.max(6, onset),
  hold: length,
  decay: 30,
  gain: gain * 1.6,
  cutoff: 3200,
})

const TIER = { control: 0.18, gesture: 0.445, notice: 0.978, hero: 0.945 } as const

type Spec = Readonly<{
  tier: keyof typeof TIER
  vary: number
  room: number
  trim: number
  drive: number
  ring: number
  layers: ReadonlyArray<Layer>
}>

const control = (trim: number, layers: ReadonlyArray<Layer>): Spec => ({
  tier: 'control',
  vary: 0.05,
  room: 0,
  trim,
  drive: 1,
  ring: 0.05,
  layers,
})
const gesture = (trim: number, layers: ReadonlyArray<Layer>): Spec => ({
  tier: 'gesture',
  vary: 0.04,
  room: 0.12,
  trim,
  drive: 1.5,
  ring: 0.12,
  layers,
})
const notice = (trim: number, layers: ReadonlyArray<Layer>): Spec => ({
  tier: 'notice',
  vary: 0,
  room: 0.12,
  trim,
  drive: 0,
  ring: 0.35,
  layers,
})
const hero = (trim: number, layers: ReadonlyArray<Layer>): Spec => ({
  tier: 'hero',
  vary: 0,
  room: 0.35,
  trim,
  drive: 2,
  ring: 0.35,
  layers,
})

const key = (at: number, size: number, gain: number) =>
  impact({ at, size, shape: 'bar', material: 'plastic', hardness: 0.8, gain })
const latch = (at: number, size: number, gain: number) =>
  impact({ at, size, shape: 'plate', material: 'iron', hardness: 0.9, gain })

const SOUNDS = {
  clockin: hero(1, [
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
  burst: gesture(-0.3, [
    ...thump(0, 130, 40, 260, 1.4),
    ...impact({ size: 200, shape: 'plate', material: 'plastic', hardness: 0.5, gain: 1 }),
    ...impact({ size: 1100, shape: 'bar', material: 'iron', hardness: 0.9, gain: 0.25 }),
  ]),
  pop: control(6, [...key(0, 1800, 0.6), ...thump(0, 240, 120, 50, 0.3)]),
  hover: control(
    2.1,
    impact({ size: 2093, shape: 'bar', material: 'plastic', hardness: 0.3, gain: 0.25 }),
  ),
  choose: control(-3.4, [
    ...key(0, 1400, 0.8),
    ...thump(0, 200, 90, 80, 0.5),
    beep(20, C6, 50, 0.3),
  ]),

  tick: control(4.6, [...key(0, 2400, 0.7), ...thump(0, 260, 140, 35, 0.25)]),
  toggle: control(3.3, [
    ...latch(0, 1800, 0.6),
    ...thump(0, 210, 100, 70, 0.45),
    ...impact({ size: 900, shape: 'bar', material: 'plastic', hardness: 0.5, gain: 0.5 }),
    ...latch(28, 2300, 0.35),
  ]),
  open: control(1.6, [
    hiss(0, 5000, 2000, 10, 140, 0.6),
    ...latch(70, 1400, 0.45),
    ...thump(70, 170, 65, 130, 1),
  ]),
  close: control(3.2, [
    ...latch(0, 1200, 0.55),
    ...thump(0, 160, 60, 130, 1),
    hiss(5, 2500, 4500, 2, 110, 0.4),
  ]),
  switch: control(4.7, [
    ...key(0, 2000, 0.6),
    ...thump(0, 240, 130, 40, 0.3),
    ...key(16, 2600, 0.3),
  ]),
  pick: control(0.1, [
    ...ratchet(
      { size: 2200, shape: 'bar', material: 'plastic', hardness: 0.6, gain: 0.25 },
      50,
      90,
      140,
    ),
    ...latch(55, 1600, 0.55),
    ...thump(55, 190, 70, 120, 1),
  ]),

  lift: gesture(7.3, [motor(0, 140, 260, 70, 0.22), ...key(0, 1900, 0.25)]),
  detent: control(3.5, [...key(0, 3200, 0.3), ...thump(0, 300, 180, 25, 0.15)]),
  drop: gesture(4.5, [
    ...thump(0, 150, 55, 140, 1),
    ...impact({ size: 180, shape: 'plate', material: 'rubber', hardness: 0.3, gain: 0.9 }),
    ...key(0, 1500, 0.3),
  ]),
  pull: gesture(5.6, [
    hiss(0, 3000, 2400, 3, 30, 0.25),
    ...impact({ at: 25, size: 700, shape: 'bar', material: 'plastic', hardness: 0.4, gain: 0.5 }),
    ...thump(25, 180, 90, 70, 0.4),
  ]),
  snap: gesture(3.7, [
    ...impact({ size: 2600, shape: 'bar', material: 'iron', hardness: 0.9, gain: 0.45 }),
    ...thump(0, 220, 90, 90, 0.7),
    ...key(14, 1700, 0.4),
  ]),
  release: gesture(7.8, [
    hiss(0, 1800, 900, 5, 80, 0.3),
    ...key(80, 1200, 0.45),
    ...thump(80, 200, 90, 70, 0.5),
  ]),
  place: gesture(-2.9, [
    hiss(0, 1500, 4500, 18, 6, 0.2),
    ...thump(20, 130, 42, 260, 1.6),
    ...impact({ at: 20, size: 180, shape: 'plate', material: 'plastic', hardness: 0.3, gain: 1.6 }),
    ...impact({ at: 20, size: 620, shape: 'plate', material: 'steel', hardness: 0.9, gain: 0.06 }),
    ...latch(28, 1900, 0.35),
  ]),
  remove: gesture(-0.7, [
    ...latch(0, 1400, 0.45),
    ...thump(0, 170, 60, 140, 0.7),
    motor(10, 300, 70, 220, 0.25),
  ]),
  connect: gesture(0.9, [
    ...impact({ size: 2600, shape: 'bar', material: 'iron', hardness: 0.9, gain: 0.45 }),
    ...impact({ size: 180, shape: 'plate', material: 'plastic', hardness: 0.5, gain: 0.4 }),
    ...thump(0, 200, 75, 120, 0.8),
    beep(45, C6, 25, 0.12),
    beep(85, C6, 25, 0.12),
  ]),
  cut: gesture(4.8, [
    hiss(0, 7000, 4000, 1, 70, 0.45),
    ...impact({ size: 2900, shape: 'bar', material: 'steel', hardness: 1, gain: 0.1 }),
    ...key(0, 1300, 0.4),
    ...thump(0, 220, 80, 110, 0.9),
  ]),
  upgrade: gesture(-3.5, [
    motor(0, 70, 220, 220, 0.25),
    ...ratchet(
      { size: 1600, shape: 'bar', material: 'plastic', hardness: 0.6, gain: 0.18 },
      220,
      20,
      60,
    ),
    ...thump(220, 160, 70, 120, 0.6),
    beep(240, C6, 40, 0.14),
    beep(300, E6, 60, 0.14),
  ]),
  downgrade: gesture(-3.4, [
    motor(0, 220, 70, 220, 0.25),
    ...ratchet(
      { size: 1600, shape: 'bar', material: 'plastic', hardness: 0.6, gain: 0.18 },
      220,
      60,
      20,
    ),
    ...thump(220, 160, 70, 120, 0.6),
    beep(240, E6, 40, 0.14),
    beep(300, C6, 60, 0.14),
  ]),
  reboot: gesture(-1.2, [
    ...latch(0, 1400, 0.45),
    ...thump(0, 170, 60, 140, 0.7),
    motor(0, 260, 70, 180, 0.22),
    motor(220, 70, 260, 180, 0.22),
    beep(420, C6, 40, 0.14),
  ]),
  coin: {
    tier: 'gesture',
    vary: 0,
    room: 0.18,
    trim: 0.2,
    drive: 1.5,
    ring: 0.12,
    layers: [
      ...key(0, 2000, 0.3),
      ...thump(0, 200, 80, 120, 0.8),
      ...key(25, 2300, 0.3),
      ...impact({ at: 25, size: 2093, shape: 'bar', material: 'steel', hardness: 0.9, gain: 0.25 }),
    ],
  },
  undo: gesture(8.3, [
    hiss(0, 3000, 1500, 4, 60, 0.3),
    ...key(60, 1500, 0.4),
    ...thump(60, 190, 90, 70, 0.4),
  ]),

  unlock: hero(-0.6, [
    ...thump(0, 160, 60, 120, 0.6),
    ...ratchet(
      { size: 2600, shape: 'bar', material: 'plastic', hardness: 0.7, gain: 0.2 },
      160,
      35,
      35,
    ),
    beep(190, C6, 60, 0.16),
    beep(270, C7, 120, 0.16),
  ]),
  ready: notice(-3.8, [beep(0, G5, 40, 0.16), beep(90, G5, 40, 0.16), beep(180, C6, 80, 0.16)]),
  fanfare: hero(1.7, [
    ...latch(0, 1500, 0.4),
    ...thump(0, 140, 45, 250, 1.2),
    {
      kind: 'tone',
      at: 20,
      wave: 'sawtooth',
      frequency: 261.63,
      to: 261.63,
      attack: 25,
      hold: 250,
      decay: 160,
      gain: 0.2,
      cutoff: 1400,
    },
    {
      kind: 'tone',
      at: 20,
      wave: 'sawtooth',
      frequency: 392,
      to: 392,
      attack: 25,
      hold: 250,
      decay: 160,
      gain: 0.16,
      cutoff: 1400,
    },
  ]),
  purchase: hero(-0.8, [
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
    ...[C6, E6, G6, C7].map((frequency) => ({
      kind: 'tone' as const,
      at: 340,
      wave: 'sine' as const,
      frequency,
      to: frequency,
      attack: 6,
      hold: 120,
      decay: 520,
      gain: 0.09,
      cutoff: 6000,
    })),
  ]),

  settle: notice(-1.4, [beep(0, C7, 12, 0.08)]),
  refuse: notice(-2.8, [beep(0, C5, 45, 0.18, 8)]),
  notify: notice(-2.4, [beep(0, C6, 70, 0.2)]),
  success: notice(-4, [beep(0, G5, 50, 0.18), beep(90, C6, 80, 0.18)]),
  warn: notice(-6.5, [
    beep(0, A5, 60, 0.2, 20),
    beep(150, A5, 60, 0.2, 20),
    beep(300, A5, 60, 0.2, 20),
  ]),
  error: notice(-4.7, [
    ...thump(0, 120, 50, 120, 0.6),
    ...thump(130, 120, 50, 120, 0.6),
    {
      kind: 'tone',
      at: 0,
      wave: 'sawtooth',
      frequency: 220,
      to: 220,
      attack: 6,
      hold: 80,
      decay: 20,
      gain: 0.18,
      cutoff: 2000,
    },
    beep(0, 233, 80, 0.12, 6, true),
    {
      kind: 'tone',
      at: 130,
      wave: 'sawtooth',
      frequency: 220,
      to: 220,
      attack: 6,
      hold: 140,
      decay: 30,
      gain: 0.18,
      cutoff: 2000,
    },
    beep(130, 233, 140, 0.12, 6, true),
  ]),

  incident: hero(0.3, [
    ...thump(0, 110, 40, 300, 1.2),
    ...[0, 1, 2, 3, 4, 5].flatMap((step) => {
      const frequency = step % 2 === 0 ? 784 : 587
      return [
        beep(step * 85, frequency, 60, 0.13),
        beep(step * 85, frequency * 1.06, 60, 0.08, 6, true),
      ]
    }),
  ]),
  era: hero(-0.6, [
    ...thump(0, 90, 30, 600, 1.6),
    ...impact({ size: 140, shape: 'plate', material: 'plastic', hardness: 0.5, gain: 1 }),
    hiss(40, 3000, 2400, 40, 500, 0.1),
    {
      kind: 'tone',
      at: 60,
      wave: 'sawtooth',
      frequency: 196,
      to: 196,
      attack: 50,
      hold: 450,
      decay: 300,
      gain: 0.16,
      cutoff: 1800,
    },
    {
      kind: 'tone',
      at: 60,
      wave: 'sawtooth',
      frequency: 294,
      to: 294,
      attack: 50,
      hold: 450,
      decay: 300,
      gain: 0.13,
      cutoff: 1800,
    },
    {
      kind: 'tone',
      at: 60,
      wave: 'square',
      frequency: 392,
      to: 392,
      attack: 50,
      hold: 450,
      decay: 300,
      gain: 0.06,
      cutoff: 1800,
    },
  ]),
  achievement: hero(-1.9, [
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

const noiseBuffers = new WeakMap<BaseAudioContext, AudioBuffer>()
const noiseOf = (context: BaseAudioContext): AudioBuffer => {
  let buffer = noiseBuffers.get(context)
  if (!buffer) {
    buffer = context.createBuffer(1, context.sampleRate, context.sampleRate)
    const data = buffer.getChannelData(0)
    for (let index = 0; index < data.length; index += 1) data[index] = Math.random() * 2 - 1
    noiseBuffers.set(context, buffer)
  }
  return buffer
}

const hallOf = (context: BaseAudioContext): AudioBuffer => {
  const rate = context.sampleRate
  const length = Math.round(rate * 1.1)
  const buffer = context.createBuffer(2, length, rate)
  for (let channel = 0; channel < 2; channel += 1) {
    const data = buffer.getChannelData(channel)
    let low = 0
    for (let index = 0; index < length; index += 1) {
      const fade = index / length
      low += (Math.random() * 2 - 1 - low) * (0.6 - 0.55 * fade)
      data[index] = 0.7 * low * (1 - fade) ** 4 * Math.min(1, index / (rate * 0.02))
    }
    for (const [ms, gain] of [
      [11, 0.5],
      [19, 0.35],
      [29, 0.3],
      [43, 0.2],
    ] as const)
      data[Math.round(((ms + channel * 3) / 1000) * rate)]! += gain
  }
  return buffer
}

const driveCurves = new Map<number, Float32Array<ArrayBuffer>>()
const driveCurve = (drive: number): Float32Array<ArrayBuffer> => {
  let curve = driveCurves.get(drive)
  if (!curve) {
    curve = new Float32Array(2049)
    for (let index = 0; index < curve.length; index += 1) {
      const x = (index / 1024 - 1) * 4
      curve[index] = Math.tanh(drive * x) / drive / 4
    }
    driveCurves.set(drive, curve)
  }
  return curve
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

const SILENT = 0.0005

const schedule = (
  context: BaseAudioContext,
  output: AudioNode,
  layer: Layer,
  start: number,
  pitch: number,
  jitter: () => number,
  ring = 0.35,
): number => {
  const at = start + layer.at / 1000
  const nyquist = context.sampleRate / 2
  switch (layer.kind) {
    case 'modes': {
      let end = at
      layer.partials.forEach((partial, index) => {
        const frequency = partial * pitch * (1 + jitter() * 0.01)
        const amplitude = layer.amplitudes[index]!
        if (amplitude <= 0 || frequency >= nyquist * 0.9) return
        const tau = Math.min(frequency < 600 ? 0.35 : 0.15, 1 / (frequency * layer.damping), ring)
        const stop = at + 0.001 + tau * Math.log(amplitude / SILENT)
        const oscillator = context.createOscillator()
        oscillator.frequency.value = frequency
        const gain = context.createGain()
        gain.gain.setValueAtTime(0, at)
        gain.gain.linearRampToValueAtTime(amplitude, at + 0.001)
        gain.gain.setTargetAtTime(0, at + 0.001, tau)
        oscillator.connect(gain).connect(output)
        oscillator.start(at)
        oscillator.stop(stop)
        end = Math.max(end, stop)
      })
      return end
    }
    case 'noise': {
      const attack = layer.attack / 1000
      const stop = at + attack + layer.decay / 1000
      const source = context.createBufferSource()
      source.buffer = noiseOf(context)
      source.loop = true
      const filter = context.createBiquadFilter()
      filter.type = layer.filter
      filter.Q.value = layer.q
      const from = Math.min(layer.frequency * pitch, nyquist * 0.9)
      filter.frequency.setValueAtTime(from, at)
      filter.frequency.exponentialRampToValueAtTime(Math.min(layer.to * pitch, nyquist * 0.9), stop)
      const gain = context.createGain()
      gain.gain.setValueAtTime(0, at)
      gain.gain.linearRampToValueAtTime(layer.gain, at + attack)
      gain.gain.exponentialRampToValueAtTime(SILENT, stop)
      source.connect(filter).connect(gain).connect(output)
      source.start(at, Math.random())
      source.stop(stop)
      return stop
    }
    case 'tone': {
      const attack = layer.attack / 1000
      const hold = layer.hold / 1000
      const stop = at + attack + hold + layer.decay / 1000
      const oscillator = context.createOscillator()
      oscillator.type = layer.wave
      oscillator.frequency.setValueAtTime(layer.frequency * pitch, at)
      oscillator.frequency.exponentialRampToValueAtTime(layer.to * pitch, stop)
      const filter = context.createBiquadFilter()
      filter.type = 'lowpass'
      filter.frequency.value = layer.cutoff
      filter.Q.value = 0.7
      const gain = context.createGain()
      gain.gain.setValueAtTime(0, at)
      gain.gain.linearRampToValueAtTime(layer.gain, at + attack)
      gain.gain.setValueAtTime(layer.gain, at + attack + hold)
      gain.gain.exponentialRampToValueAtTime(SILENT, stop)
      oscillator.connect(filter).connect(gain).connect(output)
      oscillator.start(at)
      oscillator.stop(stop)
      return stop
    }
  }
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
  let input: AudioNode = level
  if (spec.drive > 0) {
    const quarter = context.createGain()
    quarter.gain.value = 0.25
    const shaper = context.createWaveShaper()
    shaper.curve = driveCurve(spec.drive)
    shaper.oversample = '4x'
    const restore = context.createGain()
    restore.gain.value = 4
    input = quarter
    quarter.connect(shaper).connect(restore).connect(level)
  }
  level.connect(panner)
  panner.connect(bus.dry)
  panner.connect(send).connect(bus.room)
  /* Pitch drifts a fifth of the level's variation, so a repeat stays on its note. */
  const varied = pitch * (1 + jitter() * spec.vary * 0.2)
  return spec.layers.reduce(
    (end, layer) =>
      Math.max(end, schedule(context, input, layer, start, varied, jitter, spec.ring)),
    start,
  )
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
