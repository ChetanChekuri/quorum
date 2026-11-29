/* The board plays itself. Every busy Link is a voice in one tempo and one key,
   so the player hears the system run: more requests play more notes, failing
   calls spill, a Node that goes down powers off, Apdex sets the harmony, layers
   join as the Milestone nears, and an Incident takes the music over until it
   resolves. It reads the solved ledger; the simulation never knows it exists. */
import { eraOf, nextEra } from '@quorum/simulation/lookups'
import { isGlobal } from '@quorum/simulation/regions'
import { activeIncident } from '@quorum/simulation/state'
import { PACKET_SHAPES, packetShapeOf } from '@quorum/ui/game/packets'
import { isExited } from './company-machine.ts'
import { clockPaused, ledgerOf, type Model } from './model.ts'
import { onBoard } from './route.ts'
import { audioOut, setCeremony, setKey } from './sound.ts'

const VOICES = 8

type Voice = Readonly<{ id: string; degree: number; pan: number; hits: number; spill: number }>

export type Score = Readonly<{
  playing: boolean
  level: number
  voices: ReadonlyArray<Voice>
  traffic: number
  healthy: boolean
  brightness: number
  progress: number
  incident: boolean
  speed: 1 | 2 | 4
  stage: number
  down: ReadonlyArray<string>
}>

const clamp = (value: number) => Math.min(1, Math.max(0, value))

export const scoreOf = (model: Model): Score => {
  const game = model.board.game
  const ledger = ledgerOf(model)
  const region = model.board.region
  const byId = new Map(game.nodes.map((node) => [node.id, node]))
  const shown = game.nodes.filter((node) => node.region === region || isGlobal(node))
  const xs = shown.map((node) => node.x)
  const left = Math.min(...xs)
  const width = Math.max(1, Math.max(...xs) - left)
  const voices = ledger.links
    .filter((link) => {
      const from = byId.get(link.from)
      const to = byId.get(link.to)
      return (
        link.rate > 0.01 &&
        from !== undefined &&
        to !== undefined &&
        (from.region === region || isGlobal(from) || to.region === region || isGlobal(to))
      )
    })
    .toSorted((a, b) => b.rate - a.rate)
    .slice(0, VOICES)
    .map((link) => {
      const from = byId.get(link.from)!
      const to = byId.get(link.to)!
      return {
        id: `${link.from}>${link.to}`,
        degree: PACKET_SHAPES.indexOf(packetShapeOf(link.kind)),
        pan: (((from.x + to.x) / 2 - left) / width) * 1.2 - 0.6,
        hits: Math.max(1, Math.min(8, Math.round(Math.log2(1 + link.rate) * 1.2))),
        spill: link.failing ? Math.min(0.8, Math.max(0.25, link.failure)) : 0,
      }
    })
  const era = eraOf(game)
  const progress = nextEra(game) ? clamp(game.users / era.raiseAt) : 1
  const speed = model.board.clock.speed >= 4 ? 4 : model.board.clock.speed >= 2 ? 2 : 1
  return {
    playing:
      onBoard(model.route) &&
      !isExited(model.companyPhase) &&
      !model.prefs.muted &&
      model.prefs.music > 0 &&
      !clockPaused(model),
    level: model.prefs.music / 100,
    voices,
    traffic: clamp(Math.log10(1 + ledger.demand) / 4.5),
    healthy: ledger.demand < 0.01 || ledger.apdex >= era.apdexTarget - 0.1,
    brightness: ledger.demand < 0.01 ? 1 : clamp(ledger.apdex),
    progress,
    incident: activeIncident(game) !== null,
    speed,
    stage: game.stage,
    down: Object.entries(ledger.nodes)
      .filter(([, node]) => node.status === 'down')
      .map(([id]) => id),
  }
}

const MAJOR = [0, 2, 4, 7, 9]
const MINOR = [0, 3, 5, 7, 10]
/* Every note moves with the Era's key. */
let transpose = 0
const hz = (midi: number) => 440 * 2 ** ((midi + transpose - 69) / 12)
const BPM = { 1: 84, 2: 104, 4: 128 } as const
/* One chord a bar, I–vi–IV–V in C; the minor set when Apdex misses its target. */
const BRIGHT = [
  [48, 55, 64, 74],
  [45, 52, 60, 67],
  [41, 48, 57, 64],
  [43, 50, 59, 62],
]
const DARK = [
  [48, 55, 63, 74],
  [44, 51, 60, 63],
  [41, 48, 56, 63],
  [43, 50, 55, 62],
]
const TENSE = [36, 48, 49, 55]
/* Each Era moves the music to a new key, up a step at a time and folded so it
   never climbs out of range: C, D, E, F, then G, A and B below. */
const KEYS = [0, 2, 4, 5, -5, -3, -1]
const keyOf = (stage: number) => KEYS[Math.max(0, stage) % KEYS.length]!

const euclid = (hits: number, step: number, rotate: number): boolean =>
  Math.floor(((step + rotate) * hits) / 16) !== Math.floor(((step + rotate - 1) * hits) / 16)

const rotationOf = (id: string): number => {
  let hash = 0
  for (const char of id) hash = (hash * 31 + char.charCodeAt(0)) % 16
  return hash
}

type Tone = Partial<{
  wave: OscillatorType
  attack: number
  hold: number
  decay: number
  gain: number
  pan: number
  cutoff: number
  room: number
}>

const createBand = (context: AudioContext, master: AudioNode) => {
  const level = context.createGain()
  level.gain.value = 0
  const duck = context.createGain()
  level.connect(duck).connect(master)
  const room = context.createConvolver()
  room.buffer = (() => {
    const rate = context.sampleRate
    const length = Math.round(rate * 1.6)
    const buffer = context.createBuffer(2, length, rate)
    for (let channel = 0; channel < 2; channel += 1) {
      const data = buffer.getChannelData(channel)
      for (let index = 0; index < length; index += 1)
        data[index] = (Math.random() * 2 - 1) * (1 - index / length) ** 3 * 0.5
    }
    return buffer
  })()
  room.connect(level)

  const noise = context.createBuffer(1, context.sampleRate, context.sampleRate)
  const samples = noise.getChannelData(0)
  for (let index = 0; index < samples.length; index += 1) samples[index] = Math.random() * 2 - 1

  const tone = (at: number, frequency: number, options: Tone = {}) => {
    const {
      wave = 'triangle',
      attack = 0.002,
      hold = 0,
      decay = 0.2,
      gain = 0.05,
      pan = 0,
      cutoff = 4000,
      room: wet = 0.25,
    } = options
    const oscillator = context.createOscillator()
    oscillator.type = wave
    oscillator.frequency.value = frequency
    const filter = context.createBiquadFilter()
    filter.frequency.value = cutoff
    const envelope = context.createGain()
    envelope.gain.setValueAtTime(0, at)
    envelope.gain.linearRampToValueAtTime(gain, at + attack)
    envelope.gain.setValueAtTime(gain, at + attack + hold)
    envelope.gain.setTargetAtTime(0, at + attack + hold, decay / 4)
    const panner = context.createStereoPanner()
    panner.pan.value = pan
    const send = context.createGain()
    send.gain.value = wet
    oscillator.connect(filter).connect(envelope).connect(panner)
    panner.connect(level)
    panner.connect(send).connect(room)
    oscillator.start(at)
    oscillator.stop(at + attack + hold + decay * 1.6 + 0.05)
  }

  const spill = (at: number, frequency: number, pan: number) => {
    const source = context.createBufferSource()
    source.buffer = noise
    const filter = context.createBiquadFilter()
    filter.type = 'bandpass'
    filter.frequency.value = frequency
    filter.Q.value = 4
    const envelope = context.createGain()
    envelope.gain.setValueAtTime(0.05, at)
    envelope.gain.exponentialRampToValueAtTime(0.0005, at + 0.05)
    const panner = context.createStereoPanner()
    panner.pan.value = pan
    source.connect(filter).connect(envelope).connect(panner).connect(level)
    source.start(at, Math.random() * 0.9)
    source.stop(at + 0.07)
  }

  const powerDown = (at: number, frequency: number) => {
    const oscillator = context.createOscillator()
    oscillator.type = 'sawtooth'
    oscillator.frequency.setValueAtTime(frequency, at)
    oscillator.frequency.exponentialRampToValueAtTime(40, at + 0.6)
    const filter = context.createBiquadFilter()
    filter.frequency.setValueAtTime(3000, at)
    filter.frequency.exponentialRampToValueAtTime(200, at + 0.6)
    const envelope = context.createGain()
    envelope.gain.setValueAtTime(0.08, at)
    envelope.gain.exponentialRampToValueAtTime(0.0005, at + 0.7)
    oscillator.connect(filter).connect(envelope).connect(level)
    oscillator.start(at)
    oscillator.stop(at + 0.75)
  }

  /* The traffic texture: a C–G drone that opens and breathes with traffic. */
  const droneFilter = context.createBiquadFilter()
  droneFilter.frequency.value = 700
  droneFilter.Q.value = 0.5
  const drone = context.createGain()
  drone.gain.value = 0
  const breath = context.createOscillator()
  breath.frequency.value = 0.07
  const breathDepth = context.createGain()
  breathDepth.gain.value = 0
  breath.connect(breathDepth).connect(drone.gain)
  breath.start()
  const droneNotes = (
    [
      [60, 0],
      [67, 4],
      [72, -3],
    ] as const
  ).map(([midi, cents]) => {
    const oscillator = context.createOscillator()
    oscillator.type = 'triangle'
    oscillator.frequency.value = hz(midi) * 2 ** (cents / 1200)
    oscillator.connect(droneFilter)
    oscillator.start()
    return { oscillator, midi, cents }
  })
  const retune = (at: number) => {
    for (const { oscillator, midi, cents } of droneNotes)
      oscillator.frequency.setTargetAtTime(hz(midi) * 2 ** (cents / 1200), at, 0.4)
  }
  const droneSend = context.createGain()
  droneSend.gain.value = 0.6
  droneFilter.connect(drone)
  drone.connect(level)
  drone.connect(droneSend).connect(room)

  /* The ceremony skips the duck, so it can soar while the band steps back. */
  const lift = context.createGain()
  lift.gain.value = 0
  lift.connect(master)

  const loud = (at: number, frequency: number, options: Tone = {}) => {
    const {
      wave = 'sawtooth',
      attack = 0.05,
      hold = 0,
      decay = 1,
      gain = 0.03,
      pan = 0,
      cutoff = 3000,
      room: wet = 0.6,
    } = options
    const oscillator = context.createOscillator()
    oscillator.type = wave
    oscillator.frequency.value = frequency
    const filter = context.createBiquadFilter()
    filter.frequency.setValueAtTime(cutoff * 0.25, at)
    filter.frequency.exponentialRampToValueAtTime(cutoff, at + attack + 0.6)
    const envelope = context.createGain()
    envelope.gain.setValueAtTime(0, at)
    envelope.gain.linearRampToValueAtTime(gain, at + attack)
    envelope.gain.setValueAtTime(gain, at + attack + hold)
    envelope.gain.setTargetAtTime(0, at + attack + hold, decay / 4)
    const panner = context.createStereoPanner()
    panner.pan.value = pan
    const send = context.createGain()
    send.gain.value = wet
    oscillator.connect(filter).connect(envelope).connect(panner)
    panner.connect(lift)
    panner.connect(send).connect(room)
    oscillator.start(at)
    oscillator.stop(at + attack + hold + decay * 1.6 + 0.05)
  }

  const air = (at: number, end: number, from: number, to: number, gain: number, rise: boolean) => {
    const source = context.createBufferSource()
    source.buffer = noise
    source.loop = true
    const filter = context.createBiquadFilter()
    filter.type = rise ? 'bandpass' : 'highpass'
    filter.Q.value = rise ? 1.2 : 0.7
    filter.frequency.setValueAtTime(from, at)
    filter.frequency.exponentialRampToValueAtTime(to, end)
    const envelope = context.createGain()
    if (rise) {
      envelope.gain.setValueAtTime(0.0005, at)
      envelope.gain.exponentialRampToValueAtTime(gain, end)
      envelope.gain.linearRampToValueAtTime(0, end + 0.02)
    } else {
      envelope.gain.setValueAtTime(gain, at)
      envelope.gain.exponentialRampToValueAtTime(0.0005, end)
    }
    source.connect(filter).connect(envelope).connect(lift)
    source.start(at, Math.random() * 0.5)
    source.stop(end + 0.05)
  }

  return {
    context,
    level,
    duck,
    lift,
    tone,
    loud,
    air,
    spill,
    powerDown,
    drone,
    droneFilter,
    breathDepth,
    retune,
  }
}

type Band = ReturnType<typeof createBand>

let band: Band | undefined
let score: Score | undefined
let timer: ReturnType<typeof setInterval> | undefined
let step = 0
let nextTime = 0
let heard = new Map<string, Voice>()
let downs = new Set<string>()
let pending: Array<(at: number, pos: number) => boolean> = []

const sixteenth = () => 60 / BPM[score?.speed ?? 1] / 4

const playStep = (b: Band, s: Score, at: number) => {
  const pos = step % 16
  const bar = Math.floor(step / 16)
  const scale = s.healthy ? MAJOR : MINOR
  const chord = s.incident ? TENSE : (s.healthy ? BRIGHT : DARK)[bar % 4]!
  const barLength = sixteenth() * 16
  /* A struggling board sounds wrong at once: the layers drop out, the pad
     closes, and a low pulse and a falling half step take their place. */
  const strained = !s.healthy && !s.incident
  const short = s.speed === 4 ? 0.5 : s.speed === 2 ? 0.75 : 1
  pending = pending.filter((run) => !run(at, pos))

  /* Packet rain: soft blips on the scale, more with more traffic. */
  const rate = (1.5 + s.traffic * 26) * (s.incident ? 0.35 : 1)
  let count = 0
  const threshold = Math.exp(-rate * sixteenth())
  for (let p = Math.random(); p > threshold; p *= Math.random()) count += 1
  for (let index = 0; index < count; index += 1) {
    const degree = Math.floor(Math.random() * 10)
    const midi = (s.incident ? 72 : 84) + scale[degree % 5]! + 12 * Math.floor(degree / 5)
    b.tone(at + Math.random() * sixteenth(), hz(midi), {
      wave: 'sine',
      attack: 0.004,
      decay: 0.05 + Math.random() * 0.08,
      gain: 0.006 + Math.random() * 0.01,
      pan: Math.random() * 1.6 - 0.8,
      room: 0.7,
    })
  }

  if (pos === 0) {
    const cutoff = s.incident ? 380 : strained ? 420 : 500 + s.brightness * 1500
    chord.forEach((note, index) => {
      for (const cents of [0, 7])
        b.tone(at, hz(note) * 2 ** (cents / 1200), {
          wave: 'sawtooth',
          attack: barLength * 0.35,
          hold: barLength * 0.4,
          decay: barLength * 0.5,
          gain: (s.incident ? 0.022 : 0.016) * (index === 0 ? 1.2 : 1),
          pan: (index - 1.5) * 0.3,
          cutoff,
          room: 0.5,
        })
    })
  }

  s.voices.forEach((voice, index) => {
    if (!euclid(voice.hits, pos, rotationOf(voice.id))) return
    if (Math.random() < (s.incident ? Math.max(0.5, voice.spill) : voice.spill)) {
      b.spill(at, 2500 + Math.random() * 2000, voice.pan)
      return
    }
    const degree = voice.degree + [0, 2, 1, 3][(bar + index) % 4]!
    const midi = 72 + scale[degree % 5]! + 12 * Math.floor(degree / 5) - (index % 2) * 12
    b.tone(at, hz(midi), {
      decay: 0.22 * short,
      gain: 0.045 * (0.6 + 0.4 * s.traffic),
      pan: voice.pan,
      cutoff: s.incident ? 900 : 2500 + s.brightness * 2500,
    })
  })

  if (!s.incident && !strained && s.progress >= 0.4 && pos % 2 === 0)
    b.tone(at, hz(108), {
      wave: 'triangle',
      decay: 0.03 * short,
      gain: pos % 4 === 2 ? 0.012 : 0.006,
      pan: 0.2,
      cutoff: 9000,
      room: 0,
    })
  if (!s.incident && !strained && s.progress >= 0.65 && (pos === 0 || pos === 10)) {
    b.tone(at, hz(chord[0]!), {
      wave: 'sawtooth',
      decay: 0.35,
      gain: 0.05,
      cutoff: 700,
      room: 0.05,
    })
    b.tone(at, hz(chord[0]! + 12), { wave: 'sine', decay: 0.3, gain: 0.04, room: 0.05 })
  }
  if (!s.incident && !strained && s.progress >= 0.85 && pos % 4 === 3)
    b.tone(at, hz(84 + scale[(bar + pos) % 5]!), {
      wave: 'sine',
      decay: 0.4,
      gain: 0.025,
      pan: 0.5,
      room: 0.6,
    })

  if (strained) {
    if (pos === 0 || pos === 8)
      b.tone(at, hz(chord[0]! - 12), { wave: 'sine', decay: 0.45, gain: 0.09, room: 0.1 })
    if (pos === 12 || pos === 14)
      b.tone(at, hz(pos === 12 ? 76 : 75), {
        wave: 'triangle',
        decay: 0.25,
        hold: 0.05,
        gain: 0.035,
        pan: -0.3,
        cutoff: 2500,
        room: 0.4,
      })
  }

  if (s.incident) {
    if (pos === 0 || pos === 3) {
      b.tone(at, 110, { wave: 'sine', decay: 0.18, gain: pos === 0 ? 0.12 : 0.08, room: 0 })
      b.tone(at, 220, { decay: 0.1, gain: pos === 0 ? 0.05 : 0.03, cutoff: 900, room: 0 })
    }
    if (bar % 2 === 0 && (pos === 8 || pos === 10))
      b.tone(at, hz(pos === 8 ? 81 : 80), { decay: 0.2, hold: 0.08, gain: 0.04, cutoff: 3000 })
  }
}

const tick = () => {
  if (!band || !score) return
  if (typeof document !== 'undefined' && document.hidden) return
  const { context } = band
  if (nextTime < context.currentTime) nextTime = context.currentTime + 0.05
  while (nextTime < context.currentTime + 0.12) {
    playStep(band, score, nextTime)
    nextTime += sixteenth()
    step += 1
  }
}

/* Musical tails wait for the next eighth or bar; the gesture sound itself plays at once. */
const onNext = (grid: 2 | 16, run: (at: number) => void) =>
  pending.push((at, pos) => (pos % grid === 0 ? (run(at), true) : false))

/* The next downbeat on a grid of 16ths (8 = half bar), at least `lead` away. */
const nextOn = (grid: number, lead: number): number => {
  const now = band!.context.currentTime
  if (!timer) return now + lead
  const left = (grid - (step % grid)) % grid
  let at = nextTime + left * sixteenth()
  while (at - now < lead) at += grid * sixteenth()
  return at
}

let pendingKey: number | null = null
let pendingStage = 1
let pendingFinal = false
/* A second call before the I is the same ceremony; the music rings until its tail ends. */
let ceremonyUntil = 0
let ringUntil = 0

/* A raised round is a ceremony: a timpani roll and rising air while the band
   steps back, a IV–V–I cadence in the new Era's key, and a crash and bells
   on the I. Each Era makes it bigger: a longer I, an octave on top, low brass
   under it. The last Era cadences ♭VI–♭VII–I instead. The one-shot fanfare
   lands with the I; a second call in the same ceremony (the Era sound) is
   swallowed. */
const ceremony = (b: Band) => (): number | undefined => {
  const now = b.context.currentTime
  if (ceremonyUntil > now) return undefined
  const beat = sixteenth() * 4
  const half = beat * 2
  const grand = Math.min(1, Math.max(0, (pendingStage - 1) / 6))
  const final = pendingFinal
  const hold = half * (3 + Math.round(grand * 3))
  const start = nextOn(8, beat * 1.5)
  const land = start + half * 2
  ceremonyUntil = land + half
  ringUntil = land + hold + half
  if (pendingKey !== null) {
    transpose = pendingKey
    pendingKey = null
    setKey(transpose)
    b.retune(start)
  }
  b.lift.gain.cancelScheduledValues(now)
  b.lift.gain.setValueAtTime(1, now)
  b.duck.gain.cancelScheduledValues(now)
  b.duck.gain.setTargetAtTime(0.2, now, 0.15)
  b.duck.gain.setTargetAtTime(1, land + hold, 0.8)

  /* The build: a roll that speeds up and swells, and air that rises into the hit. */
  b.air(now, start, 300, 7000, 0.06, true)
  for (let at = now, gap = 0.16; at < start - 0.02; at += gap, gap = Math.max(0.045, gap * 0.9)) {
    const swell = 0.25 + 0.75 * ((at - now) / Math.max(0.01, start - now)) ** 2
    b.loud(at, hz(36), {
      wave: 'sine',
      attack: 0.003,
      decay: 0.25,
      gain: 0.09 * swell,
      cutoff: 800,
      room: 0.2,
    })
    b.loud(at, hz(48), {
      wave: 'triangle',
      attack: 0.003,
      decay: 0.12,
      gain: 0.035 * swell,
      cutoff: 1200,
      room: 0.2,
    })
  }

  const chord = (at: number, notes: ReadonlyArray<number>, length: number, gain: number) => {
    notes.forEach((note, index) => {
      for (const cents of [-8, 8])
        b.loud(at, hz(note) * 2 ** (cents / 1200), {
          attack: 0.04,
          hold: length,
          decay: 1.4,
          gain,
          pan: ((index % 3) - 1) * 0.35 + cents / 100,
          cutoff: 1400 + note * 30,
        })
    })
    b.loud(at, hz(notes[0]! - 12), {
      wave: 'sine',
      attack: 0.004,
      decay: 1.2,
      gain: 0.16,
      room: 0.3,
    })
    b.loud(at, hz(notes[0]!), {
      wave: 'triangle',
      attack: 0.004,
      decay: 0.6,
      gain: 0.06,
      room: 0.3,
    })
  }
  if (final) {
    chord(start, [56, 63, 68, 72, 75, 80], half * 0.8, 0.012)
    chord(start + half, [58, 65, 70, 74, 77, 82], half * 0.8, 0.013)
  } else {
    chord(start, [53, 60, 65, 69, 72, 77], half * 0.7, 0.011)
    chord(start + half, [55, 62, 67, 71, 74, 79], half * 0.7, 0.012)
  }
  chord(land, [48, 55, 60, 64, 67, 72, 76, 79], hold, 0.012 * (1 + 1.2 * grand))
  /* An octave on top from Series A, low brass from Series C. */
  if (grand >= 0.3)
    for (const note of [84, 88, 91])
      b.loud(land + 0.03, hz(note), {
        attack: 0.3,
        hold,
        decay: 1.8,
        gain: 0.012 * grand,
        cutoff: 6000,
        room: 0.9,
      })
  if (grand >= 0.6)
    for (const note of [36, 43, 48])
      b.loud(land, hz(note), {
        attack: 0.08,
        hold,
        decay: 1.6,
        gain: 0.045 * grand,
        cutoff: 900,
        room: 0.4,
      })
  b.air(start, start + 1.4, 9000, 4000, 0.035, false)
  b.air(land, land + 3, 9000, 3000, 0.06, false)
  /* The last Era ends on a stab: the I again, short, with the roll's last hit. */
  if (final) {
    const end = land + hold
    chord(end, [48, 55, 60, 64, 67, 72, 76, 84], half * 0.4, 0.016)
    b.loud(end, hz(36), {
      wave: 'sine',
      attack: 0.003,
      decay: 1.6,
      gain: 0.14,
      cutoff: 800,
      room: 0.4,
    })
    b.air(end, end + 2.5, 9000, 2500, 0.05, false)
  }
  const bells = [72, 76, 79, 84, 88, 91, 96, 100]
  ;(grand >= 0.5 ? [...bells, ...bells.toReversed().slice(1)] : bells).forEach((note, index) =>
    b.loud(land + index * sixteenth(), hz(note), {
      wave: 'sine',
      attack: 0.003,
      decay: 0.9,
      gain: 0.03,
      pan: Math.sin(index * 0.9) * 0.6,
      cutoff: 9000,
      room: 0.8,
    }),
  )
  return land
}

/** Brings the music in line with the game; called after every update. */
export const syncMusic = (model: Model): void => {
  if (!model.prefs.music && !band) return
  const next = scoreOf(model)
  const out = next.playing ? audioOut() : undefined
  if (out && !band) band = createBand(out.context, out.master)
  if (!band) return
  const b = band
  const before = score
  score = next
  const now = b.context.currentTime
  const live = next.playing && out !== undefined
  const droneLevel = next.incident ? 0.004 : 0.0025 + next.traffic * 0.007
  b.level.gain.cancelScheduledValues(now)
  b.level.gain.setTargetAtTime(live || ringUntil > now ? next.level : 0, now, 0.3)
  b.drone.gain.setTargetAtTime(live ? droneLevel : 0, now, 0.6)
  b.breathDepth.gain.setTargetAtTime(live ? droneLevel * 0.4 : 0, now, 0.6)
  b.droneFilter.frequency.setTargetAtTime(next.incident ? 500 : 700 + next.traffic * 1100, now, 0.6)
  /* A paused board keeps its ceremony: an Era panel can pause the clock. */
  const ready =
    next.level > 0 && !model.prefs.muted && onBoard(model.route) && !isExited(model.companyPhase)
  setCeremony(ready ? ceremony(b) : undefined)
  if (!before || next.stage < before.stage) {
    transpose = keyOf(next.stage)
    pendingKey = null
    setKey(transpose)
    b.retune(now)
  } else if (next.stage > before.stage) {
    pendingKey = keyOf(next.stage)
    pendingStage = next.stage
    pendingFinal = !nextEra(model.board.game)
  }
  if (!live) {
    if (timer) clearInterval(timer)
    timer = undefined
    if (ringUntil > now) b.level.gain.setTargetAtTime(0, ringUntil, 0.3)
    return
  }
  if (!timer) {
    nextTime = now + 0.05
    timer = setInterval(tick, 25)
  }
  if (!before) {
    heard = new Map(next.voices.map((voice) => [voice.id, voice]))
    downs = new Set(next.down)
    return
  }
  for (const voice of next.voices)
    if (!heard.has(voice.id))
      onNext(2, (at) =>
        b.tone(at, hz(72 + MAJOR[voice.degree]!), { decay: 0.35, gain: 0.08, pan: voice.pan }),
      )
  heard = new Map(next.voices.map((voice) => [voice.id, voice]))
  for (const id of next.down) if (!downs.has(id)) b.powerDown(now, hz(72))
  downs = new Set(next.down)
  if (before.incident && !next.incident)
    onNext(16, (at) =>
      [67, 72, 76, 79].forEach((note, index) =>
        b.tone(at + index * sixteenth(), hz(note), { decay: 0.5, gain: 0.07, room: 0.5 }),
      ),
    )
  if (!before.incident && next.incident) {
    b.duck.gain.cancelScheduledValues(now)
    b.duck.gain.setTargetAtTime(0.5, now, 0.03)
    b.duck.gain.setTargetAtTime(1, now + 1.2, 0.25)
  }
}

/** Silences the board when the game page closes. */
export const stopMusic = (): void => {
  if (timer) clearInterval(timer)
  timer = undefined
  score = undefined
  pending = []
  pendingKey = null
  ceremonyUntil = 0
  ringUntil = 0
  transpose = 0
  setKey(0)
  setCeremony(undefined)
  band?.level.gain.setTargetAtTime(0, band.context.currentTime, 0.1)
  band?.drone.gain.setTargetAtTime(0, band.context.currentTime, 0.1)
}
