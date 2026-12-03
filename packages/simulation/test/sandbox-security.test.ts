import { Result } from 'effect'
import { describe, expect, test } from 'vitest'
import * as Actions from '../src/actions.ts'
import { drillPassed } from '../src/drill-machine.ts'
import { activeIncident, type Game } from '../src/state.ts'
import { LONG, idle, lastId, ok, passesInTime, play, type Plan, type React } from './sandbox-kit.ts'

const SLOW_REACTION = 15

const answers =
  (kind: string, answer: (game: Game) => Game, after = 0): React =>
  (game) => {
    const incident = activeIncident(game)
    return incident?.kind === kind && game.time - incident.startedAt >= after ? answer(game) : game
  }

const at =
  (index: number, change: (game: Game) => Game): Plan =>
  (game, passed) =>
    passed === index ? change(game) : game

const all =
  (...plans: ReadonlyArray<Plan>): Plan =>
  (game, passed) =>
    plans.reduce((current, plan) => plan(current, passed), game)

describe('DDoS', () => {
  const underAttack: React = answers('ddos', (game) =>
    ok(Actions.setUnderAttack(game, 'waf', true)),
  )
  const biggerWaf = (game: Game): Game => ok(Actions.resize(game, 'waf', 1))
  const strictWaf = (level: number) => (game: Game) => ok(Actions.setParanoia(game, 'waf', level))

  test('Under attack mode holds at the edge, and a bigger WAF holds when the traffic doubles', () => {
    const grown = at(2, biggerWaf)
    passesInTime(play('ddos', grown, LONG, underAttack), 3)
    const late = answers(
      'ddos',
      (game) => ok(Actions.setUnderAttack(game, 'waf', true)),
      SLOW_REACTION,
    )
    passesInTime(play('ddos', grown, LONG, late), 3)
  })

  test('a bigger WAF at a stricter level and Under attack mode is the other way through', () => {
    const sized = all(at(1, (game) => strictWaf(3)(biggerWaf(game))))
    const run = play('ddos', sized, LONG, underAttack)
    passesInTime(run, 3)
  })

  test('the idle Design and the wrong answers fail', () => {
    expect(play('ddos', idle, LONG).objective).toBe(1)
    expect(play('ddos', at(1, strictWaf(4)), LONG).objective).toBe(1)
    expect(play('ddos', at(1, strictWaf(3)), LONG).objective).toBe(1)
    expect(play('ddos', at(1, biggerWaf), LONG).objective).toBe(1)
    expect(play('ddos', idle, LONG, underAttack).objective).toBe(2)
  })
})

describe('Certificate expired', () => {
  const renew: React = answers('certificate', (game) => ok(Actions.renewCertificate(game)))
  const automation: Plan = at(1, (game) => ok(Actions.place(game, 'pki', 700, 600)))

  test('Certificate automation renews it before it runs out', () => {
    const run = play('certificate', automation, LONG)
    expect(run.objective).toBe(2)
    expect(run.elapsed).toBeGreaterThanOrEqual(270)
    expect(run.elapsed).toBeLessThanOrEqual(300)
    expect(activeIncident(run.game)).toBeNull()
  })

  test('renewing by hand works, but only after the outage and a full hold', () => {
    const quick = play('certificate', idle, LONG, renew)
    const slow = play('certificate', idle, LONG, answers('certificate', renew, SLOW_REACTION))
    const automated = play('certificate', automation, LONG)
    expect(quick.objective).toBe(2)
    expect(slow.objective).toBe(2)
    expect(slow.elapsed).toBeGreaterThan(automated.elapsed)
    expect(slow.elapsed).toBeLessThanOrEqual(660)
  })

  test('the idle Design and more capacity stay down', () => {
    expect(play('certificate', idle, LONG).objective).toBe(1)
    const bigger: Plan = at(1, (game) =>
      ['server1', 'server2'].reduce(
        (current, id) => ok(Actions.resize(current, id, 1)),
        ok(Actions.resize(game, 'lb', 1)),
      ),
    )
    expect(play('certificate', bigger, LONG).objective).toBe(1)
  })
})

describe('Regex backtracking', () => {
  const disable: React = answers('regex', (game) => ok(Actions.disableRule(game)))

  test('disabling the rule ends it, at once or after a slow reaction', () => {
    passesInTime(play('regex', idle, LONG, disable), 2)
    const slow = answers('regex', (game) => ok(Actions.disableRule(game)), SLOW_REACTION)
    passesInTime(play('regex', idle, LONG, slow), 2)
  })

  test('a bigger WAF or a lower paranoia level rides it out without the button', () => {
    passesInTime(
      play(
        'regex',
        at(1, (game) => ok(Actions.resize(game, 'waf', 1))),
        LONG,
      ),
      2,
    )
    passesInTime(
      play(
        'regex',
        at(1, (game) => ok(Actions.setParanoia(game, 'waf', 2))),
        LONG,
      ),
      2,
    )
  })

  test('the idle Design and bigger App Servers fail', () => {
    expect(play('regex', idle, LONG).objective).toBe(1)
    const servers: Plan = at(1, (game) =>
      ['server1', 'server2'].reduce((current, id) => ok(Actions.resize(current, id, 1)), game),
    )
    expect(play('regex', servers, LONG).objective).toBe(1)
  })
})

describe('Cached page leak', () => {
  const cookieKey = (game: Game): Game =>
    ok(Actions.setCdnOptions(game, 'cdn', { cacheKey: 'full' }))
  const biggerServers = (game: Game): Game =>
    ['server1', 'server2'].reduce((current, id) => ok(Actions.resize(current, id, 1)), game)

  test('a key with the cookie and a bigger origin keeps the pages private and fast', () => {
    const run = play(
      'page-leak',
      at(1, (game) => biggerServers(cookieKey(game))),
      LONG,
    )
    expect(run.objective).toBe(2)
    expect(run.elapsed).toBeGreaterThanOrEqual(180)
    expect(run.elapsed).toBeLessThanOrEqual(300)
  })

  test('the idle Design, a key that still shares, and a key with no origin to carry it fail', () => {
    expect(play('page-leak', idle, LONG).objective).toBe(1)
    expect(play('page-leak', at(1, cookieKey), LONG).objective).toBe(1)
    const query: Plan = at(1, (game) =>
      biggerServers(ok(Actions.setCdnOptions(game, 'cdn', { cacheKey: 'query' }))),
    )
    expect(play('page-leak', query, LONG).objective).toBe(1)
    expect(play('page-leak', at(1, biggerServers), LONG).objective).toBe(1)
  })
})

describe('Audit finding', () => {
  const secondRegion = (game: Game, spread: boolean): Game => {
    let next = ok(Actions.place(ok(Actions.openRegion(game, 'eu')), 'server', 600, 300, 'eu'))
    const id = lastId(next)
    next = {
      ...next,
      nodes: next.nodes.map((node) =>
        node.id === id ? { ...node, size: 3, runtime: 'go' } : node,
      ),
    }
    for (const to of ['wide', 'storage', 'psp']) next = ok(Actions.connect(next, id, to))
    next = ok(Actions.connect(next, 'users-eu', id))
    return spread ? ok(Actions.setSpread(next, 'wide', true)) : next
  }
  const prepared: Plan = (game, passed) => (passed === 0 ? secondRegion(game, true) : game)
  const unspread: Plan = (game, passed) => (passed === 0 ? secondRegion(game, false) : game)
  const rerun: React = (game) =>
    game.time >= 100 &&
    game.drill._tag !== 'Running' &&
    !drillPassed(game.drill) &&
    activeIncident(game) === null
      ? ok(Actions.runDrill(game))
      : game
  const dropsSpread: Plan = (game, passed) =>
    passed === 0
      ? secondRegion(game, true)
      : passed === 2
        ? ok(Actions.setSpread(game, 'wide', false))
        : game

  test('a second region with spread data passes the drill, and passes it again after the finding', () => {
    const run = play('audit', prepared, LONG, rerun)
    passesInTime(run, 3)
    expect(run.elapsed).toBeGreaterThanOrEqual(240)
    expect(drillPassed(run.game.drill)).toBe(true)
  })

  test('without a drill, with one region, with data that stays home, or with the drill left alone after the finding, it fails', () => {
    expect(play('audit', idle, LONG).objective).toBe(1)
    expect(play('audit', idle, LONG, rerun).objective).toBe(1)
    expect(play('audit', unspread, LONG, rerun).objective).toBe(1)
    expect(play('audit', prepared, LONG).objective).toBe(1)
    expect(play('audit', dropsSpread, LONG, rerun).objective).toBe(2)
  })
})

const START_USERS = 6_000
const VERY_LATE = 120

describe.each([
  ['breach', Actions.patchAndRotate],
  ['credential-leak', Actions.rotateCredentials],
] as const)('%s', (kind, answer) => {
  const react: React = answers(kind, (game) => ok(answer(game)))
  const biggerServers: Plan = at(1, (game) =>
    ['server1', 'server2'].reduce((current, id) => ok(Actions.resize(current, id, 1)), game),
  )

  test('the answer shuts the intruder out, at once or after a slow reaction', () => {
    passesInTime(play(kind, idle, LONG, react), 2)
    passesInTime(
      play(
        kind,
        idle,
        LONG,
        answers(kind, (game) => ok(answer(game)), SLOW_REACTION),
      ),
      2,
    )
  })

  test('the idle Design, bigger servers and a WAF leave the intruder in', () => {
    expect(play(kind, idle, LONG).objective).toBe(1)
    expect(play(kind, biggerServers, LONG).objective).toBe(1)
    const waf: Plan = at(1, (game) => ok(Actions.place(game, 'waf', 240, 480)))
    expect(play(kind, waf, LONG).objective).toBe(1)
  })

  test('an open incident drains customers, and the answer stops it', () => {
    const slow = play(
      kind,
      idle,
      LONG,
      answers(kind, (game) => ok(answer(game)), SLOW_REACTION),
    )
    // A 15 s reaction (two 10 s steps at most) of a 90 to 120 s span costs under 6%.
    expect(slow.game.users).toBeGreaterThanOrEqual(START_USERS * 0.94)
    expect(slow.game.users).toBeLessThan(START_USERS)
    // Two minutes in, a 10-15% loss spread over 90 to 120 s has passed the 10% line.
    const late = play(
      kind,
      idle,
      LONG,
      answers(kind, (game) => ok(answer(game)), VERY_LATE),
    )
    expect(late.objective).toBe(1)
    expect(late.game.users).toBeLessThan(START_USERS * 0.9)
    expect(late.game.users).toBeGreaterThan(START_USERS * 0.8)
    expect(activeIncident(late.game)).toBeNull()
  })

  test('with no answer the customers keep draining', () => {
    const run = play(kind, idle, LONG)
    expect(run.objective).toBe(1)
    expect(run.game.users).toBeLessThan(START_USERS * 0.5)
  })

  test('the answer is refused outside a Sandbox', () => {
    expect(Result.isFailure(answer({ ...play(kind, idle, 0).game, sandbox: false }))).toBe(true)
  })
})
