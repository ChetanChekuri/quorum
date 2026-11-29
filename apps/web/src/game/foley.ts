/* Rack hardware as physical models, rendered to samples.

   Strikes. A striker with mass meets a body through a Hunt-Crossley contact,
   f = k p^1.5 (1 + mu p'), after Avanzini and Rocchesso, "Modeling collision
   sounds: non-linear contact force" (DAFx 2001), and the Sound Design
   Toolkit's impact. Contact time, rebounds and chatter come out of the
   simulation instead of a drawn pulse. The body is a bank of modes, each
   driven by that force (van den Doel, "Modal synthesis for vibrating
   objects"), and each radiates only as well as a body its size can: below
   c / (pi span) a small part barely moves air, so a latch tab clicks and a
   panel thuds.

   Slides. A stylus follows a rough surface at the sliding speed, like a
   phonograph needle (van den Doel; the toolkit's scraping), with friction
   noise that grows as the square root of speed times load (the toolkit's
   elasto-plastic friction). Sparse ridges scratch and dense grain rubs
   (Conan et al., DAFx 2013).

   Rolling. A ball cannot follow detail narrower than its own curvature: it
   rides over small dips and lands on the next rise, so a rough raceway
   becomes a dense series of micro impacts (Rath and Rocchesso, "Continuous
   sonic feedback from a rolling ball", 2005; the toolkit's rolling). A slide
   rail carries a dozen balls in a cage on one raceway, and they knock in
   their pockets as they go.

   Fans. Blades passing the struts give tones at the blade pass rate.
   Vortices shed at St u / d along the blade hiss from hub to tip, with
   pressure rising as u cubed (Selfridge, Moffat and Reiss, "Physically
   derived sound synthesis model of a propeller", 2017). The hiss pulses as
   each blade passes, as the toolkit's DC motor modulates noise by its rotor.
   An unbalanced rotor shakes the chassis panel, and the housing colors it
   all with a comb.

   Air. A panel, a hand or a part moving through air sheds turbulence like a
   fan blade does: broadband pink noise whose band follows the speed and
   whose pressure rises as the speed cubed. */

/* Steel and iron here are parts of an assembly: screws, clamps and joints
   lose about ten times what the metal does alone (a bolted panel goes chk,
   a free bar goes ting, and a free bar is what glass sounds like). */
const MATERIAL = {
  steel: { loss: 0.006, restitution: 0.85 },
  iron: { loss: 0.012, restitution: 0.8 },
  plastic: { loss: 0.025, restitution: 0.7 },
  wood: { loss: 0.045, restitution: 0.55 },
  rubber: { loss: 0.2, restitution: 0.35 },
} as const

type Material = keyof typeof MATERIAL

/* Free-free beam roots, and a simply supported plate with sides 1 and 1.37. */
const BAR = [4.73004, 7.8532, 10.99561, 14.13717, 17.27876, 20.42035, 23.56194].map(
  (root) => (root / 4.73004) ** 2,
)
/* Real panels and housings are irregular, so their modes are dense and
   unevenly spaced: up to 40 times the lowest, about 60 of them. A few clean
   modes is what glass sounds like. */
const PLATE = (() => {
  const modes: Array<Readonly<{ ratio: number; m: number; n: number }>> = []
  for (let m = 1; m <= 12; m += 1)
    for (let n = 1; n <= 12; n += 1) modes.push({ ratio: m ** 2 + (n / 1.37) ** 2, m, n })
  const base = modes[0]!.ratio
  return modes
    .map((mode) => ({ ...mode, ratio: mode.ratio / base }))
    .filter((mode) => mode.ratio <= 40)
    .sort((a, b) => a.ratio - b.ratio)
})()

export type Body = Readonly<{
  /** Lowest mode in hertz. */
  size: number
  shape: 'bar' | 'plate'
  material: Material
  gain: number
  /** Metres across: how well the body moves air at low frequencies. Default 0.1. */
  span?: number
}>

export type Strike = Readonly<{
  bodies: ReadonlyArray<Body>
  /** Milliseconds the striker would touch a rigid stop: about 0.04 for metal on metal, 1 or more for a soft, heavy landing. */
  contact: number
  /** What hits the bodies; defaults to the first body's material, and sets how much bounce survives. */
  striker?: Material
  /** Body mass over striker mass. Default 20; a light body yields and chatters. */
  mass?: number
  /** A spring or gravity holds the striker on: milliseconds to its first rebound. */
  gap?: number
  /** Surface grain, 0 to 1: noise in the contact force and a little air squeezed out. */
  rough?: number
  /** Milliseconds of further contacts, such as a ratchet's teeth or a buzzer's armature. */
  hits?: ReadonlyArray<number>
  /** Seconds the part may ring before a hand or a mount damps it; defaults to the sound's ring. */
  ring?: number
  gain: number
}>

export type Slide = Readonly<{
  bodies: ReadonlyArray<Body>
  /** Milliseconds of sliding. */
  length: number
  /** Sliding speed in metres per second at the start and the end. */
  from: number
  to: number
  /** Millimetres between ridges the stylus rides over, such as contact springs or rail teeth. */
  ridges?: number
  /** Surface grain, 0 to 1. */
  rough: number
  ring?: number
  gain: number
}>

const SPEED_OF_SOUND = 343
/* Tails end 54 dB down, under the rest of the mix, with a short fade. */
const SILENT = 0.002

/* The same object always has the same small mistuning; only where it is hit changes. */
const detune = (size: number, index: number): number => {
  const hash = Math.sin(size * 12.9898 + index * 78.233) * 43758.5453
  return 1 + (index === 0 ? 0 : 0.03 * ((hash - Math.floor(hash)) * 2 - 1))
}

type Mode = Readonly<{ frequency: number; amplitude: number; decay: number; shape: number }>

const modesOf = (
  body: Body,
  pitch: number,
  ring: number,
  random: () => number,
  rate: number,
): Array<Mode> => {
  const x = 0.15 + 0.3 * random()
  const y = 0.15 + 0.3 * random()
  const shapes =
    body.shape === 'bar'
      ? BAR.map((ratio, index) => ({
          ratio,
          weight: Math.abs(Math.sin((index + 1.5) * Math.PI * x)),
        }))
      : PLATE.map(({ ratio, m, n }) => ({
          ratio,
          weight: Math.abs(Math.sin(m * Math.PI * x) * Math.sin(n * Math.PI * y)),
        }))
  const total = shapes.reduce((sum, shape) => sum + 0.1 + shape.weight, 0)
  /* A piston of radius a radiates poorly below ka = 1; pressure falls 6 dB an octave there. */
  const corner = SPEED_OF_SOUND / (Math.PI * (body.span ?? 0.1))
  return (
    shapes
      .map(({ ratio, weight }, index) => {
        const frequency = body.size * pitch * ratio * detune(body.size, index)
        const radiation = frequency / corner / Math.hypot(1, frequency / corner)
        /* Loss grows with frequency, and a held control is damped by the hand within its ring. */
        /* Joints, screws and air damp high modes much harder than the material alone. */
        const physical =
          Math.PI * frequency * MATERIAL[body.material].loss * (1 + (frequency / 1500) ** 1.5)
        return {
          frequency,
          amplitude: ((0.1 + weight) / total) * body.gain * radiation,
          decay: Math.max(physical, 1 / ring),
          shape: weight,
        }
      })
      /* Above about 12 kHz, real parts are damped and small enough to stay quiet. */
      .filter((mode) => mode.frequency < Math.min(12000, rate * 0.45) && mode.amplitude > 0)
  )
}

/* Drives every mode with a force signal and sums the bank, ending once the last tail is silent. */
const resonate = (
  modes: ReadonlyArray<Mode>,
  input: Float32Array,
  rate: number,
): Float32Array<ArrayBuffer> => {
  /* A steady load does not radiate: only the changing part of the force drives the sound. */
  let force: Float32Array = input
  const changing = new Float32Array(force.length)
  let slow = 0
  const follow = 1 - Math.exp((-2 * Math.PI * 80) / rate)
  for (let index = 0; index < force.length; index += 1) {
    slow += follow * (force[index]! - slow)
    changing[index] = force[index]! - slow
  }
  force = changing
  const tail = Math.max(0, ...modes.map((mode) => Math.log(mode.amplitude / SILENT) / mode.decay))
  const data = new Float32Array(Math.ceil(Math.min(rate * 1.5, force.length + rate * tail)) + 1)
  for (const mode of modes) {
    const omega = (2 * Math.PI * mode.frequency) / rate
    const radius = Math.exp(-mode.decay / rate)
    const c1 = 2 * radius * Math.cos(omega)
    const c2 = -radius * radius
    const drive = mode.amplitude * Math.sin(omega)
    const end = Math.min(
      data.length,
      Math.ceil(force.length + (Math.log(mode.amplitude / SILENT) / mode.decay) * rate),
    )
    let y1 = 0
    let y2 = 0
    for (let index = 0; index < end; index += 1) {
      const y = c1 * y1 + c2 * y2 + drive * (force[index] ?? 0)
      data[index]! += y
      y2 = y1
      y1 = y
    }
  }
  return data
}

const normalize = (data: Float32Array<ArrayBuffer>, gain: number, rate: number) => {
  let peak = 0
  for (const sample of data) peak = Math.max(peak, Math.abs(sample))
  const scale = peak > 0 ? gain / peak : 0
  const fade = Math.min(data.length, Math.round(rate * 0.02))
  for (let index = 0; index < data.length; index += 1)
    data[index]! *= scale * Math.min(1, (data.length - index) / fade)
  return data
}

/* The contact force over time, from a striker meeting the lower modes of the bodies.
   Units are the striker's: mass 1, arriving at speed 1. */
const OVERSAMPLE = 4
const HERTZ = 1.5
const contactForce = (
  hit: Strike,
  modes: ReadonlyArray<Mode>,
  rate: number,
  random: () => number,
): Float32Array => {
  const step = 1 / (rate * OVERSAMPLE)
  const time = (hit.contact / 1000) * (0.9 + 0.2 * random())
  /* Hertz contact on a rigid stop lasts 3.214 (m / k)^(2/5) v^(-1/5); solve for k at m = v = 1. */
  const stiffness = (3.214 / time) ** (1 / 0.4)
  const bounce = MATERIAL[hit.striker ?? hit.bodies[0]!.material].restitution
  /* Hunt-Crossley loses energy so that e = 1 - (2/3) mu v. */
  const damping = (1.5 * (1 - bounce)) / 1
  /* A held striker falls back under a constant pull: flight time 2 e v / a. */
  const pull = hit.gap ? (2 * bounce) / (hit.gap / 1000) : 0
  const mass = hit.mass ?? 20
  const coupled = modes.filter((mode) => mode.frequency < 6000)
  const omega2 = coupled.map((mode) => (2 * Math.PI * mode.frequency) ** 2)
  const loss = coupled.map((mode) => 2 * mode.decay)
  const shape = coupled.map((mode) => mode.shape)
  const where = new Float64Array(coupled.length)
  const speed = new Float64Array(coupled.length)

  const launches = [
    { at: 0, speed: 1 },
    ...(hit.hits ?? []).map((at) => ({ at: at / 1000, speed: 0.8 + 0.4 * random() })),
  ].sort((a, b) => a.at - b.at)
  const last = launches.at(-1)!.at
  const settle = pull > 0 ? Math.min(0.3, (6 * hit.gap!) / 1000) : 4 * time
  const steps = Math.ceil((last + settle) / step)
  const force = new Float32Array(Math.ceil(steps / OVERSAMPLE) + 1)

  let striker = 0
  let velocity = 0
  let next = 0
  for (let index = 0; index < steps; index += 1) {
    let surface = 0
    let surfaceSpeed = 0
    for (let mode = 0; mode < coupled.length; mode += 1) {
      surface += shape[mode]! * where[mode]!
      surfaceSpeed += shape[mode]! * speed[mode]!
    }
    if (next < launches.length && index * step >= launches[next]!.at) {
      striker = surface
      velocity = launches[next]!.speed
      next += 1
    }
    const press = striker - surface
    const push =
      press > 0
        ? Math.max(0, stiffness * press ** HERTZ * (1 + damping * (velocity - surfaceSpeed)))
        : 0
    velocity += (pull - push) * step
    striker += velocity * step
    for (let mode = 0; mode < coupled.length; mode += 1) {
      speed[mode]! +=
        ((shape[mode]! * push) / mass - omega2[mode]! * where[mode]! - loss[mode]! * speed[mode]!) *
        step
      where[mode]! += speed[mode]! * step
    }
    force[Math.floor(index / OVERSAMPLE)]! += push / OVERSAMPLE
    /* Without a pull, the striker is done once it leaves for good. */
    if (pull === 0 && next === launches.length && press < 0 && velocity < 0) {
      return force.subarray(0, Math.floor(index / OVERSAMPLE) + 1)
    }
  }
  /* A part left resting on its spring lets go of the load slowly, not as a step. */
  if (pull > 0) {
    const fade = Math.min(force.length, Math.round(rate * 0.008))
    for (let index = force.length - fade; index < force.length; index += 1)
      force[index]! *= (force.length - index) / fade
  }
  return force
}

/** Renders one strike to mono samples at the given rate. */
export const strike = (
  hit: Strike,
  rate: number,
  pitch = 1,
  ring = 0.35,
  random: () => number = Math.random,
): Float32Array<ArrayBuffer> => {
  const rough = hit.rough ?? 0
  const modes = hit.bodies.flatMap((body) => modesOf(body, pitch, hit.ring ?? ring, random, rate))
  const force = contactForce(hit, modes, rate, random)

  /* Grain is noise no brighter than the contact itself: a soft landing
     has no sharp edges to rattle, so it cannot excite the top modes. */
  const smooth = 1 - Math.exp((-2 * Math.PI * Math.min(6000, 3000 / hit.contact)) / rate)
  let rumble = 0
  let grain = 0
  const grainy = () => {
    rumble += smooth * (random() * 2 - 1 - rumble)
    return (grain += smooth * (rumble - grain))
  }
  let loudest = 0
  for (const sample of force) loudest = Math.max(loudest, sample)
  const air = new Float32Array(force.length)
  for (let index = 0; index < force.length; index += 1) {
    air[index] = force[index]! * grainy()
    force[index]! *= 1 + rough * grainy()
  }
  const data = resonate(modes, force, rate)

  /* The residual: air pushed out of the contact, as long and as bright as the contact. */
  if (rough > 0 && loudest > 0) {
    let peak = 0
    for (const sample of data) peak = Math.max(peak, Math.abs(sample))
    let top = 0
    for (const sample of air) top = Math.max(top, Math.abs(sample))
    for (let index = 0; index < air.length; index += 1)
      data[index]! += (0.8 * rough * peak * air[index]!) / top
  }
  return normalize(data, hit.gain, rate)
}

/** Renders one slide to mono samples at the given rate. */
export const slide = (
  move: Slide,
  rate: number,
  pitch = 1,
  ring = 0.35,
  random: () => number = Math.random,
): Float32Array<ArrayBuffer> => {
  const length = Math.ceil((move.length / 1000) * rate)
  const force = new Float32Array(length)
  /* The surface: grain with a 1/f slope plus ridges, read at the stylus position. */
  const ridge = (move.ridges ?? 0) / 1000
  const patch = 0.00004
  let position = random() * 0.001
  let height = 0
  let brown = 0
  let previous = 0
  let contact = 0
  let hiss = 0
  for (let index = 0; index < length; index += 1) {
    const along = index / length
    const speed = move.from * (Math.max(move.to, 1e-4) / Math.max(move.from, 1e-4)) ** along
    const travel = speed / rate
    position += travel
    /* Grain: real surfaces measure close to 1/f squared, so brown noise, refreshed every 10 micrometres. */
    const cells = Math.max(1, Math.round(travel / 0.00001))
    for (let cell = 0; cell < cells; cell += 1) brown = 0.995 * brown + 0.1 * (random() * 2 - 1)
    const grain = move.rough * brown
    let bump = 0
    if (ridge > 0) {
      const phase = (position / ridge) % 1
      bump = phase < 0.15 ? phase / 0.15 : Math.max(0, 1 - (phase - 0.15) / 0.05)
    }
    height = grain + 2 * bump
    /* The stylus touches a patch, so it cannot follow detail finer than the patch at this speed. */
    const cutoff = 1 - Math.exp((-2 * Math.PI * Math.min(rate * 0.4, speed / patch)) / rate)
    contact += cutoff * (height - contact)
    const slope = (contact - previous) * rate
    previous = contact
    const load = Math.min(1, index / (rate * 0.002), (length - index) / (rate * 0.003))
    /* Friction noise is no finer than the contact patch either. */
    hiss += 0.5 * (random() * 2 - 1 - hiss)
    const friction = hiss * Math.sqrt(speed * load) * 0.6
    force[index] = load * (speed * 0.002 * slope + friction)
  }
  const modes = move.bodies.flatMap((body) => modesOf(body, pitch, move.ring ?? ring, random, rate))
  return normalize(resonate(modes, force, rate), move.gain, rate)
}

export type Roll = Readonly<{
  bodies: ReadonlyArray<Body>
  /** Milliseconds of rolling. */
  length: number
  /** Rolling speed in metres per second at the start and the end. */
  from: number
  to: number
  /** Raceway wear, 0 to 1. */
  rough: number
  ring?: number
  gain: number
}>

const BALLS = 12
const BALL_SPACING = 0.006
/* The steepest drop a loaded ball follows; steeper dips it flies over. */
const BALL_DROP = 0.04
const RACEWAY_STEP = 0.000005

/** Renders a ball-bearing slide rolling, to mono samples at the given rate. */
export const roll = (
  move: Roll,
  rate: number,
  pitch = 1,
  ring = 0.35,
  random: () => number = Math.random,
): Float32Array<ArrayBuffer> => {
  const length = Math.ceil((move.length / 1000) * rate)
  const speedAt = (index: number) =>
    move.from * (Math.max(move.to, 1e-4) / Math.max(move.from, 1e-4)) ** (index / length)
  let distance = 0
  for (let index = 0; index < length; index += 1) distance += speedAt(index) / rate
  /* The raceway: wear measures close to 1/f squared, so brown noise along its length. */
  const raceway = new Float32Array(Math.ceil((distance + BALLS * BALL_SPACING) / RACEWAY_STEP) + 2)
  let brown = 0
  for (let index = 0; index < raceway.length; index += 1) {
    brown = 0.998 * brown + 0.05 * (random() * 2 - 1)
    raceway[index] = brown + 0.15 * (random() * 2 - 1)
  }
  const heightAt = (position: number) => {
    const cell = position / RACEWAY_STEP
    const low = Math.floor(cell)
    return raceway[low]! + (raceway[low + 1]! - raceway[low]!) * (cell - low)
  }
  const ground = new Float64Array(BALLS).map((_, ball) => heightAt(ball * BALL_SPACING))
  const force = new Float32Array(length)
  let position = 0
  let landing = 0
  let knock = 0
  for (let index = 0; index < length; index += 1) {
    const speed = speedAt(index)
    const travel = speed / rate
    position += travel
    let bumps = 0
    for (let ball = 0; ball < BALLS; ball += 1) {
      const height = heightAt(position + ball * BALL_SPACING)
      const fallen = ground[ball]! - BALL_DROP * travel * 1000
      /* Rising ground hits the ball; falling ground leaves it in flight until it lands. */
      if (height > fallen) bumps += height - Math.max(fallen, Math.min(ground[ball]!, height))
      ground[ball] = Math.max(fallen, height)
    }
    /* The ball's contact is short but not instant: about a fifth of a millisecond. */
    landing += 0.35 * (bumps * speed - landing)
    /* Balls knock in their cage pockets, more often the faster they go. */
    if (random() < (600 * speed) / rate) knock += (random() ** 2 - knock * 0.5) * 0.3
    knock *= 0.7
    const load = Math.min(1, index / (rate * 0.003), (length - index) / (rate * 0.004))
    force[index] = load * (landing * 40 * move.rough + knock)
  }
  const modes = move.bodies.flatMap((body) => modesOf(body, pitch, move.ring ?? ring, random, rate))
  return normalize(resonate(modes, force, rate), move.gain, rate)
}

export type Fan = Readonly<{
  /** Rotor speed in revolutions per minute at the start. */
  from: number
  to: number
  /** Milliseconds the speed changes over; a rising fan is driven, a falling one coasts on drag. */
  length: number
  gain: number
}>

const BLADES = 7

/* A topology-preserving state variable filter, stable up to Nyquist. */
const svf = () => {
  let s1 = 0
  let s2 = 0
  return (input: number, center: number, q: number, rate: number) => {
    const g = Math.tan((Math.PI * Math.min(center, rate * 0.45)) / rate)
    const k = 1 / q
    const high = (input - (k + g) * s1 - s2) / (1 + k * g + g * g)
    const band = g * high + s1
    s1 = g * high + band
    const low = g * band + s2
    s2 = g * band + low
    return { low, band, high }
  }
}

/** Renders a cooling fan changing speed to mono samples at the given rate.

    Fitted to recordings, not drawn from blade theory alone: a server room
    measures flat from 63 Hz to 1 kHz in octave bands and falls about 10 dB an
    octave above, with its strongest tones only about 10 dB over the noise and
    its level drifting by a few dB. So the fan is pink turbulence below a
    corner that rises with blade speed, a faint wandering blade tone, and a
    slow flutter of the airflow. */
export const fan = (
  spin: Fan,
  rate: number,
  pitch = 1,
  random: () => number = Math.random,
): Float32Array<ArrayBuffer> => {
  const length = spin.length / 1000
  const tail = 0.12
  const data = new Float32Array(Math.ceil(rate * (length + tail)))
  const top = Math.max(spin.from, spin.to)
  const corner = svf()
  const rumble = svf()
  /* Pink noise, Paul Kellet's filter: equal energy per octave. */
  let b0 = 0,
    b1 = 0,
    b2 = 0,
    b3 = 0,
    b4 = 0,
    b5 = 0,
    b6 = 0
  let flutter = 0
  let drift = 0
  let phase = random()
  let peak = 0
  for (let index = 0; index < data.length; index += 1) {
    const time = index / rate
    const along = Math.min(1, time / length)
    /* Driven up, the speed closes on its target exponentially; cut, drag slows it as 1 / (1 + t). */
    const rpm =
      spin.to >= spin.from
        ? spin.to + (spin.from - spin.to) * Math.exp(-3 * along)
        : spin.from / (1 + (spin.from / spin.to - 1) * along)
    const turns = (rpm / 60) * pitch
    const white = random() * 2 - 1
    b0 = 0.99886 * b0 + white * 0.0555179
    b1 = 0.99332 * b1 + white * 0.0750759
    b2 = 0.969 * b2 + white * 0.153852
    b3 = 0.8665 * b3 + white * 0.3104856
    b4 = 0.55 * b4 + white * 0.5329522
    b5 = -0.7616 * b5 - white * 0.016898
    const pink = b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362
    b6 = white * 0.115926
    /* The corner follows tip speed: about 1.5 kHz at 6000 rpm. */
    const shaped = corner(pink, (1500 * turns) / 100, 0.6, rate).low
    const air = shaped - rumble(shaped, 45, 0.7, rate).low
    /* The airflow swells and sags a few times a second. */
    flutter += ((random() * 2 - 1 - flutter) * (2 * Math.PI * 3)) / rate
    drift += ((random() * 2 - 1 - drift) * (2 * Math.PI * 0.7)) / rate
    phase += ((turns * BLADES) / rate) * (1 + 0.004 * drift * 40)
    const tone = Math.sin(2 * Math.PI * phase) + 0.4 * Math.sin(4 * Math.PI * phase)
    const loud = (rpm / top) ** 3
    const swell = Math.exp(0.35 * flutter * 12)
    const envelope =
      Math.min(1, time / 0.04) * (time > length ? Math.exp(-(time - length) / 0.04) : 1)
    data[index] = envelope * loud * (air * swell + 0.035 * tone)
    peak = Math.max(peak, Math.abs(data[index]!))
  }
  const scale = peak > 0 ? spin.gain / peak : 0
  for (let index = 0; index < data.length; index += 1) data[index]! *= scale
  return data
}

export type Whoosh = Readonly<{
  /** Milliseconds the part speeds up, then slows down. */
  attack: number
  decay: number
  /** Centre of the turbulence band in hertz at the start and at the end. */
  from: number
  to: number
  gain: number
}>

/** Renders air moved by a part that speeds up and slows down, to mono samples at the given rate. */
export const whoosh = (
  move: Whoosh,
  rate: number,
  pitch = 1,
  random: () => number = Math.random,
): Float32Array<ArrayBuffer> => {
  const rise = Math.max(1, move.attack) / 1000
  const fall = Math.max(1, move.decay) / 1000
  const data = new Float32Array(Math.ceil(rate * (rise + fall)))
  const band = svf()
  const top = svf()
  let b0 = 0,
    b1 = 0,
    b2 = 0
  let flutter = 0
  let peak = 0
  for (let index = 0; index < data.length; index += 1) {
    const time = index / rate
    const along = time / (rise + fall)
    /* Speed rises and falls smoothly; pressure goes as its cube. */
    const speed =
      time < rise
        ? Math.sin(((Math.PI / 2) * time) / rise)
        : Math.cos(((Math.PI / 2) * (time - rise)) / fall)
    const center = move.from * (move.to / move.from) ** along * pitch * (0.6 + 0.4 * speed)
    const white = random() * 2 - 1
    b0 = 0.99765 * b0 + white * 0.099046
    b1 = 0.963 * b1 + white * 0.2965164
    b2 = 0.57 * b2 + white * 1.0526913
    const pink = b0 + b1 + b2 + white * 0.1848
    flutter += (random() * 2 - 1 - flutter) * ((2 * Math.PI * 12) / rate)
    const air = top(band(pink, center, 0.7, rate).band, center * 1.8, 0.6, rate).low
    data[index] = air * speed ** 3 * (1 + 3 * flutter)
    peak = Math.max(peak, Math.abs(data[index]!))
  }
  return normalize(data, move.gain, rate)
}
