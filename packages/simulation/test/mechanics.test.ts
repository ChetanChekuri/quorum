import { Result } from 'effect'
import { describe, expect, test } from 'vitest'
import {
  installBackdoor,
  moveStudyTo,
  setPolicyOn,
  setProvider,
  setSlowStart,
  study,
} from '../src/actions.ts'
import { saleOf } from '../src/calendar.ts'
import {
  CALENDAR_START,
  CVE_DEFS,
  CVE_EVERY,
  FEATURE_IDS,
  FOREIGN_OUTPUT,
  INSIGHT_POOLS,
  LANGUAGES,
  LEARN_OUTPUT,
  RESEARCH_IDS,
  RUSH_BUG_CHANCE,
  RUSH_DEBT,
  VENTURES,
  type ResearchId,
} from '../src/catalog.ts'
import { preseedGame } from '../src/company.ts'
import { securityStaffed } from '../src/lookups.ts'
import { foundCompany } from '../src/founding.ts'
import { solveFlow } from '../src/solve.ts'
import { freeSandbox } from '../src/sandbox.ts'
import { step } from '../src/step.ts'
import { newGame } from '../src/company.ts'
import {
  NEW_ENGINEER,
  type Game,
  type Study,
  type StudyQueue,
  type Team,
  type WorkItem,
  activeIncident,
} from '../src/state.ts'
import type { IncidentId } from '../src/catalog.ts'
import { startIncident } from '../src/director.ts'
import { payloadFactor } from '../src/features.ts'
import type { Ledger } from '../src/ledger.ts'
import {
  advanceTeam,
  assignments,
  blockReason,
  cancelItem,
  resumeItem,
  createTeam,
  featureRefusal,
  placeItem,
  prioritizeItem,
  queueFeature,
  queueSpike,
  queueTask,
  taskRefusal,
  layoff,
  removeTeam,
  rushBugOf,
  rushItem,
  serviceOfItem,
  setResearchTeam,
  train,
  hire,
  renameService,
  renameTeam,
} from '../src/work.ts'
import {
  badDeployChance,
  dataStaffed,
  nextBadDeployChance,
  languageOfService,
  languagesInUse,
  fluencyOf,
  outputOf,
  payOf,
  signingOf,
  trainCost,
  trainSeconds,
} from '../src/team.ts'
import {
  spiked,
  advanceStudies,
  boostOf,
  progressOf,
  studySpeed,
  studyStall,
} from '../src/studies.ts'
import { currentStudy, studyCount } from '../src/study-machine.ts'

const queueOf = (...studies: ReadonlyArray<Study>): StudyQueue => {
  const [current, ...queued] = studies
  return current ? { _tag: 'Working', current, queued } : { _tag: 'Empty' }
}

const founded = (perks: Record<string, number>, venture = 'b2b-saas' as const) =>
  foundCompany(1, { venture, mutators: [], perks })

describe('Head start', () => {
  test('levels 2 and 3 start in Seed and Series A with a solvable Design', () => {
    for (const [level, stage] of [
      [1, 1],
      [2, 2],
      [3, 3],
    ] as const) {
      const game = founded({ 'head-start': level })
      expect(game.stage).toBe(stage)
      expect(game.stageAt).toBe(game.time)
      expect(solveFlow(game).demand).toBeGreaterThan(0)
      expect(Number.isFinite(step(game, 5).game.cash)).toBe(true)
    }
  })
})

describe('Autopilot policies', () => {
  test('a policy needs its level, and the research policy queues a Study', () => {
    expect(Result.isFailure(setPolicyOn(founded({}), 'research', true))).toBe(true)
    const game = Result.getOrThrow(
      setPolicyOn(founded({ autopilot: 1, 'head-start': 1 }), 'research', true),
    )
    let next = {
      ...game,
      pools: { ...game.pools, write: 1_000, login: 1_000, read: 1_000, page: 1_000 },
    }
    next = step(next, 1).game
    expect(studyCount(next.studies) + next.researched.length).toBeGreaterThan(
      game.researched.length,
    )
  })
})

describe('Slow start and Payment Provider', () => {
  test('both are settings on their own Component only', () => {
    const game = preseedGame(1)
    expect(Result.isFailure(setSlowStart(game, 'server', true))).toBe(true)
    expect(Result.isFailure(setProvider(game, 'second'))).toBe(true)
  })
})

describe('Venture rules', () => {
  test('the E-commerce sale runs on the calendar and Fintech fines stale answers', () => {
    const sale = VENTURES['e-commerce'].constraint.sale
    expect(sale).not.toBeNull()
    if (sale) {
      const at = (minute: number) => saleOf(minute - CALENDAR_START, sale).on
      const first = sale.everyDays * 1_440 + sale.startMinute
      expect(at(first - 1)).toBe(false)
      expect(at(first + 10)).toBe(true)
      expect(at(first + sale.minutes)).toBe(false)
    }
    expect(VENTURES.fintech.constraint.staleFine).toBeGreaterThan(0)
  })
})

describe('the fake advisory backdoor', () => {
  test('it records when it went in, and a second one is refused', () => {
    const game = { ...newGame(1), stage: 1 }
    const open = Result.getOrThrow(installBackdoor(game))
    expect(open.backdoorAt).toBe(game.time)
    expect(Result.isFailure(installBackdoor(open))).toBe(true)
  })

  test('a CVE whose patch still waits is not filed again after it leaves the recent list', () => {
    const base = preseedGame(1)
    const open = CVE_DEFS.filter((def) =>
      def.affects.some((id) => base.nodes.some((node) => node.type === id)),
    )
    const [old, ...rest] = open
    if (!old || rest.length < 4) throw new Error('expected five open CVEs')
    const busy = startIncident(base, solveFlow(base), 'zone', 0)!.game
    const waiting: WorkItem = {
      id: busy.workSeq + 1,
      kind: 'patch',
      ref: old.id,
      cost: 10,
      spent: 0,
      block: { _tag: 'Free' },
      answered: null,
      due: 0,
      target: 'server',
    }
    const game: Game = {
      ...busy,
      workSeq: waiting.id,
      backlog: [waiting],
      cves: rest.slice(-4).map((def) => def.id),
      time: CVE_EVERY * 10 - 1,
    }
    const after = step(game, 1).game
    expect(after.backlog.filter((item) => item.ref === old.id)).toHaveLength(1)
  })
})

describe('The user hop', () => {
  const euHop = (research: Array<'http2' | 'http3' | 'anycast'>, kind: 'page' | 'read') => {
    const game = { ...freeSandbox(), stage: 6, seed: 3 }
    const bare = game.researched.filter((id) => !['http2', 'http3', 'anycast'].includes(id))
    const withResearch = { ...game, researched: [...bare, ...research] }
    return solveFlow(withResearch).regionKinds.eu?.[kind]?.hopMs
  }

  test('Anycast takes 20 ms off, HTTP/3 20%, and HTTP/2 15% on page views only', () => {
    expect(euHop([], 'page')).toBe(150)
    expect(euHop(['anycast'], 'page')).toBe(130)
    expect(euHop(['http3'], 'page')).toBe(120)
    expect(euHop(['http2'], 'page')).toBe(127.5)
    expect(euHop(['http2'], 'read')).toBe(150)
    expect(euHop(['http2', 'http3', 'anycast'], 'page')).toBeCloseTo(85, 9)
  })
})

describe('Team assignments', () => {
  test('an empty team takes no backlog item, so the next staffed team builds it', () => {
    let game = founded({ 'head-start': 1 })
    game = Result.getOrThrow(createTeam(game))
    game = Result.getOrThrow(createTeam(game))
    const [, empty, staffed] = game.teams
    if (!empty || !staffed) throw new Error('expected three teams')
    game = {
      ...game,
      engineers: [
        ...game.engineers,
        {
          ...NEW_ENGINEER,
          id: 'e-test',
          team: staffed.id,
          language: 'php',
          hiredAt: game.time - 3600,
        },
      ],
    }
    const open = FEATURE_IDS.filter((id) => featureRefusal(game, id) === null).slice(0, 3)
    for (const id of open) game = Result.getOrThrow(queueFeature(game, id))
    const [first, second] = game.backlog

    const assigned = assignments(game)
    expect(assigned.get(game.teams[0]?.id ?? '')?.id).toBe(first?.id)
    expect(assigned.has(empty.id)).toBe(false)
    expect(assigned.get(staffed.id)?.id).toBe(second?.id)

    const after = step(game, 5).game
    expect(after.backlog.find((item) => item.id === second?.id)?.spent ?? 1).toBeGreaterThan(0)
  })

  test('a dragged item lands among the queued items and never displaces the one a Team builds', () => {
    let game = founded({ 'head-start': 1 })
    const open = FEATURE_IDS.filter((id) => featureRefusal(game, id) === null)
    expect(open.length).toBeGreaterThanOrEqual(3)
    for (const id of open.slice(0, 3)) game = Result.getOrThrow(queueFeature(game, id))
    const [building, b, c] = game.backlog.map((item) => item.id)
    if (building === undefined || b === undefined || c === undefined)
      throw new Error('expected three items')
    expect([...assignments(game).values()].map((item) => item.id)).toEqual([building])
    const order = (next: typeof game) => next.backlog.map((item) => item.id)

    expect(order(Result.getOrThrow(placeItem(game, c, 0)))).toEqual([building, c, b])
    expect(order(Result.getOrThrow(placeItem(game, b, 1)))).toEqual([building, c, b])
    expect(order(Result.getOrThrow(placeItem(game, b, 0)))).toEqual(order(game))
    expect(order(Result.getOrThrow(placeItem(game, building, 1)))).toEqual(order(game))
  })

  test('a patch ticket skips the waits, even on a team past eight engineers', () => {
    let game = founded({ 'head-start': 3 })
    game = {
      ...game,
      cash: 10_000_000,
      engineers: Array.from({ length: 12 }, (_, index) => ({
        ...NEW_ENGINEER,
        id: `e${index + 1}`,
        team: game.teams[0]?.id ?? 'core',
        language: 'php' as const,
        hiredAt: game.time - 3_600,
      })),
    }
    const open = FEATURE_IDS.find((id) => featureRefusal(game, id) === null)
    if (!open) throw new Error('expected an open Feature')
    game = Result.getOrThrow(queueFeature(game, open))

    const disclosed = step({ ...game, time: CVE_EVERY - 5 }, 5).game
    const patch = disclosed.backlog.find((item) => item.kind === 'patch')
    if (!patch) throw new Error('expected a patch ticket')
    expect(blockReason(disclosed, patch)).toBeNull()

    const top = Result.getOrThrow(prioritizeItem(disclosed, patch.id))
    const after = step(top, 5).game
    expect(after.backlog.find((item) => item.id === patch.id)?.spent ?? 0).toBeGreaterThan(0)
  })

  test('a Spike speeds its Study only while a Team builds it', () => {
    let game = Result.getOrThrow(createTeam(founded({ 'head-start': 1 })))
    const research = RESEARCH_IDS.find((id) => Result.isSuccess(study(game, id)))
    if (!research) throw new Error('expected a Study to start')
    game = Result.getOrThrow(study(game, research))
    const feature = FEATURE_IDS.find((id) => featureRefusal(game, id) === null)
    if (!feature) throw new Error('expected an open Feature')
    game = Result.getOrThrow(queueSpike(Result.getOrThrow(queueFeature(game, feature))))
    expect(spiked(game)).toBe(true)

    expect(spiked({ ...game, backlog: [...game.backlog].reverse() })).toBe(false)
  })
})

describe('Research boost', () => {
  const pools = Object.fromEntries(INSIGHT_POOLS.map((pool) => [pool, 1_000_000])) as Game['pools']

  const staffed = (kind: Team['kind'], change: Partial<Game> = {}): Game => {
    const game = newGame(1)
    const team: Team = {
      id: 'boosters',
      name: 'Boosters',
      kind,
      policy: 'balanced',
      previous: 'balanced',
      since: 0,
      offsiteUntil: 0,
      offsiteReadyAt: 0,
    }
    return {
      ...game,
      pools,
      engineers: [{ ...NEW_ENGINEER, id: 'e1', team: team.id, language: 'php', hiredAt: 0 }],
      teams: [game.teams[0]!, team],
      studies: queueOf({ id: 'query-analysis', phase: { _tag: 'Running', progress: 0 } }),
      researchTeam: team.id,
      ...change,
    }
  }
  const advance = (game: Game): Game => advanceStudies(game, solveFlow(game), 1, [])

  test('a specialist boosts a Study in its track and pauses its passive effect', () => {
    const game = staffed('data')
    const ledger = solveFlow(game)
    const boost = boostOf(game, ledger, 'query-analysis')
    expect(boost).toBeGreaterThan(0)
    expect(studySpeed(game, ledger, 'query-analysis')).toBeCloseTo(1 + boost, 9)

    const plain = advance({ ...game, researchTeam: null })
    const boosted = advance(game)
    const baseline = progressOf(currentStudy(plain.studies)) ?? 0
    expect(progressOf(currentStudy(boosted.studies))).toBeCloseTo(baseline * (1 + boost), 9)
    expect(dataStaffed(game)).toBe(false)
    expect(dataStaffed({ ...game, researchTeam: null })).toBe(true)
  })

  test('a specialist outside its tracks gives no boost and keeps its passive effect', () => {
    const game = staffed('security')
    const ledger = solveFlow(game)
    expect(boostOf(game, ledger, 'query-analysis')).toBe(0)
    expect(securityStaffed(game)).toBe(true)
    expect(Result.isFailure(setResearchTeam({ ...game, researchTeam: null }, 'boosters'))).toBe(
      true,
    )

    const plain = advance({ ...game, researchTeam: null })
    expect(progressOf(currentStudy(advance(game).studies))).toBeCloseTo(
      progressOf(currentStudy(plain.studies)) ?? 0,
      9,
    )
  })

  test('a Product team helps any track, but less than a specialist', () => {
    const product = staffed('product')
    const data = staffed('data')
    const ledger = solveFlow(product)
    const generalist = boostOf(product, ledger, 'query-analysis')
    const specialist = boostOf(data, solveFlow(data), 'query-analysis')
    expect(generalist).toBeGreaterThan(0)
    expect(generalist).toBeCloseTo(specialist / 2, 9)
  })

  test('a busy team, no Study, or a role change gives no boost', () => {
    const game = staffed('product')
    const item: WorkItem = {
      id: 1,
      kind: 'feature',
      ref: FEATURE_IDS[0]!,
      cost: 100,
      spent: 0,
      block: { _tag: 'Free' },
      answered: null,
    }
    const busy = { ...game, researchTeam: game.teams[0]!.id, backlog: [item] }
    expect(assignments(busy).get(game.teams[0]!.id)).toBe(item)
    expect(boostOf(busy, solveFlow(busy), 'query-analysis')).toBe(0)

    const idle = { ...game, studies: queueOf() }
    expect(boostOf(idle, solveFlow(idle), 'query-analysis')).toBe(0)

    const ramping = staffed('data', {
      teams: [newGame(1).teams[0]!, { ...staffed('data').teams[1]!, kindAt: 100 }],
    })
    const ledger = solveFlow(ramping)
    expect(boostOf(ramping, ledger, 'query-analysis')).toBe(0)
    expect(Result.isFailure(setResearchTeam({ ...ramping, researchTeam: null }, 'boosters'))).toBe(
      true,
    )
  })

  test('a finished Study clears its booster', () => {
    const game = staffed('data', {
      studies: queueOf({ id: 'query-analysis', phase: { _tag: 'Running', progress: 0.999 } }),
    })
    const after = advanceStudies(game, solveFlow(game), 60, [])
    expect(after.researched).toContain('query-analysis')
    expect(after.researchTeam).toBeNull()
    expect(after.studies).toEqual({ _tag: 'Empty' })
    const again = advanceStudies(after, solveFlow(after), 60, [])
    expect(again.researched.filter((id) => id === 'query-analysis')).toHaveLength(1)
  })

  test('a finished Study keeps the booster while the next one is on its track', () => {
    const after = (next: ResearchId): Game =>
      advanceStudies(
        staffed('data', {
          studies: queueOf(
            { id: 'query-analysis', phase: { _tag: 'Running', progress: 0.999 } },
            { id: next, phase: { _tag: 'Queued', progress: 0 } },
          ),
        }),
        solveFlow(staffed('data')),
        60,
        [],
      )
    expect(after('replication').researchTeam).toBe('boosters')
    expect(after('logs').researchTeam).toBeNull()
  })

  test('a reorder keeps the booster only when the new head is on its track', () => {
    const game = staffed('data', {
      studies: queueOf(
        { id: 'query-analysis', phase: { _tag: 'Running', progress: 0.1 } },
        { id: 'replication', phase: { _tag: 'Queued', progress: 0 } },
      ),
    })
    expect(Result.getOrThrow(moveStudyTo(game, 'replication', 0)).researchTeam).toBe('boosters')
    const other: Game = {
      ...game,
      studies: queueOf(
        { id: 'query-analysis', phase: { _tag: 'Running', progress: 0.1 } },
        { id: 'logs', phase: { _tag: 'Queued', progress: 0 } },
      ),
    }
    expect(Result.getOrThrow(moveStudyTo(other, 'logs', 0)).researchTeam).toBeNull()
  })

  describe('R&D roadmap', () => {
    const live = { _tag: 'Live', rollout: 1, adoption: 1, lift: null } as const
    const roadmapped = (change: Partial<Game> = {}, owned = true): Game => {
      const game = staffed('product', { researchTeam: null, autopilot: true })
      return {
        ...game,
        features: Object.fromEntries(FEATURE_IDS.map((id) => [id, live])),
        researched: owned ? [...game.researched, 'rnd-roadmap'] : game.researched,
        ...change,
      }
    }
    const teamStep = (game: Game): Game => advanceTeam(game, solveFlow(game), 1).game

    test('puts the idle Product team with the strongest boost on the running Study', () => {
      const game = roadmapped()
      const ledger = solveFlow(game)
      const [core, boosters] = game.teams
      const rates = [core!, boosters!].map((team) =>
        boostOf({ ...game, researchTeam: team.id }, ledger, 'query-analysis'),
      )
      expect(rates[0]).not.toBeCloseTo(rates[1]!, 9)
      const best = rates[0]! > rates[1]! ? core!.id : boosters!.id
      expect(teamStep(game).researchTeam).toBe(best)
      expect(teamStep(roadmapped({}, false)).researchTeam).toBeNull()
      expect(teamStep({ ...game, autopilot: false }).researchTeam).toBeNull()
    })

    test('takes the Team off a stalled Study', () => {
      // No login Feature is live, so nothing earns login Insight; two items wait on a decision.
      const waiting = (id: number): WorkItem => ({
        id,
        kind: 'feature',
        ref: FEATURE_IDS[id]!,
        cost: 100,
        spent: 0,
        block: { _tag: 'Blocked', reason: 'decision', owner: 'e1', at: 0, remindAt: 1e9 },
        answered: null,
      })
      const stalled = roadmapped({
        features: {},
        backlog: [waiting(0), waiting(1)],
        pools: { ...pools, login: 0 },
        studies: queueOf({ id: 'auth-provider', phase: { _tag: 'Running', progress: 0.1 } }),
        researchTeam: 'boosters',
      })
      expect(studyStall(stalled, solveFlow(stalled), 'auth-provider')).not.toBeNull()
      expect(teamStep(stalled).researchTeam).toBeNull()
    })

    test('moves an unanswered patch to the top and leaves a queued one where the player put it', () => {
      const item = (
        id: number,
        kind: WorkItem['kind'],
        answered: WorkItem['answered'],
      ): WorkItem => ({
        id,
        kind,
        ref: kind === 'patch' ? CVE_DEFS[0]!.id : FEATURE_IDS[0]!,
        cost: 1_000,
        spent: 0,
        block: { _tag: 'Free' },
        answered,
      })
      const backlog = [item(1, 'feature', null), item(2, 'patch', 'queued'), item(3, 'patch', null)]
      const after = teamStep(roadmapped({ backlog }))
      expect(after.backlog.map((entry) => [entry.id, entry.answered])).toEqual([
        [3, 'now'],
        [1, null],
        [2, 'queued'],
      ])
      expect(teamStep(roadmapped({ backlog }, false)).backlog.map((entry) => entry.id)).toEqual([
        1, 2, 3,
      ])
    })
  })

  test('removing the boosting team clears the assignment', () => {
    const after = Result.getOrThrow(removeTeam(staffed('data'), 'boosters'))
    expect(after.teams.some((team) => team.id === 'boosters')).toBe(false)
    expect(after.researchTeam).toBeNull()
  })
})

describe('Hiring', () => {
  test('a hire waits for its readyAt, then joins in one step and leaves no record', () => {
    const game = { ...founded({ 'head-start': 1 }), cash: 1_000_000 }
    const hired = Result.getOrThrow(hire(game))
    expect(hired.hires).toHaveLength(1)
    const readyAt = hired.hires[0]!.readyAt
    expect(hired.engineers).toHaveLength(game.engineers.length)
    const waiting = step({ ...hired, time: readyAt - 2 }, 1).game
    expect(waiting.time).toBe(readyAt - 1)
    expect(waiting.hires).toHaveLength(1)
    const joined = step({ ...hired, time: readyAt - 1 }, 1).game
    expect(joined.time).toBe(readyAt)
    expect(joined.hires).toEqual([])
    const engineer = joined.engineers.find((entry) => entry.id === hired.hires[0]!.id)
    expect(engineer?.hiredAt).toBe(readyAt)
    expect(engineer?.learning).toBeNull()
  })

  test('a hire picks any language an App Server runs, and no other', () => {
    const base = { ...founded({ 'head-start': 1 }), cash: 1_000_000 }
    const first = base.nodes.find((node) => node.type === 'server')!
    const game = {
      ...base,
      nodes: [...base.nodes, { ...first, id: 'node-server', runtime: 'node_cluster' as const }],
    }
    expect(languagesInUse(game)).toEqual(['php', 'node'])
    const hired = Result.getOrThrow(hire(game, 'node'))
    expect(hired.hires[0]?.language).toBe('node')
    expect(hired.cash).toBe(game.cash - signingOf(game, 'node'))
    const joined = step({ ...hired, time: hired.hires[0]!.readyAt - 1 }, 1).game
    expect(fluencyOf(joined, joined.engineers.at(-1)!)).toBe(1)
    expect(Result.isFailure(hire(game, 'go'))).toBe(true)
  })
})

describe('Learning a Stack', () => {
  const staffed = () => {
    const game = founded({ 'head-start': 1 })
    return {
      ...game,
      cash: 1_000_000,
      engineers: [
        {
          ...NEW_ENGINEER,
          id: 'e-test',
          team: game.teams[0]?.id ?? 'core',
          language: 'ruby' as const,
          hiredAt: game.time - 3_600,
        },
      ],
    }
  }

  test('an engineer in a language the Service does not run keeps FOREIGN_OUTPUT of their Dev Hours', () => {
    const game = staffed()
    const engineer = game.engineers[0]!
    expect(languageOfService(game)).toBe('php')
    expect(outputOf(game, engineer)).toBe(FOREIGN_OUTPUT)
    expect(outputOf(game, { ...engineer, language: 'php' })).toBe(1)
  })

  test('training costs Cash and half their output, then moves their language and pay', () => {
    const game = staffed()
    const engineer = game.engineers[0]!
    const started = Result.getOrThrow(train(game, engineer.id, 'php'))
    expect(started.cash).toBe(game.cash - trainCost(game, 'php'))
    expect(outputOf(started, started.engineers[0]!)).toBe(LEARN_OUTPUT)

    const readyAt = started.engineers[0]!.learning!.readyAt
    expect(readyAt - started.time).toBe(trainSeconds('php'))
    const before = step({ ...started, time: readyAt - 10 }, 5).game
    expect(before.engineers[0]?.learning).not.toBeNull()
    expect(before.engineers[0]?.language).toBe('ruby')

    const after = step({ ...started, time: readyAt - 5 }, 5).game
    expect(after.engineers[0]?.learning).toBeNull()
    const learned = after.engineers[0]!
    expect(learned.language).toBe('php')
    expect(outputOf(after, learned)).toBe(1)
    expect(payOf(after, learned) / payOf(after, engineer)).toBeCloseTo(
      LANGUAGES.php.salary / LANGUAGES.ruby.salary,
      9,
    )
  })

  test('a rare language takes longer to learn, and training is refused when it makes no sense', () => {
    const game = staffed()
    const engineer = game.engineers[0]!
    expect(trainSeconds('haskell')).toBeGreaterThan(trainSeconds('php'))
    expect(Result.isFailure(train(game, engineer.id, 'ruby'))).toBe(true)
    expect(Result.isFailure(train(game, 'nobody', 'php'))).toBe(true)
    expect(Result.isFailure(train({ ...game, cash: 0 }, engineer.id, 'php'))).toBe(true)
    const started = Result.getOrThrow(train(game, engineer.id, 'php'))
    expect(Result.isFailure(train(started, engineer.id, 'python'))).toBe(true)
  })

  test('laying off an engineer in training ends the training', () => {
    const started = Result.getOrThrow(train(staffed(), 'e-test', 'php'))
    expect(started.engineers[0]?.learning).not.toBeNull()
    const gone = Result.getOrThrow(layoff(started, 'e-test'))
    expect(gone.engineers).toEqual([])
    expect(step(gone, 5).game.engineers).toEqual([])
  })
})

describe('Rush quality', () => {
  test('a rush adds tech debt and a bad-deploy risk when the item finishes, in proportion to the pool', () => {
    const open = () => {
      const queued = Result.getOrThrow(queueFeature(preseedGame(1), FEATURE_IDS[0]!))
      return {
        queued: {
          ...queued,
          services: queued.services.map((service) => ({
            ...service,
            nextDeployAt: queued.time + 10_000,
          })),
        },
        item: queued.backlog[0]!,
      }
    }
    const normal = open()
    const base = serviceOfItem(
      step({ ...normal.queued, backlog: [{ ...normal.item, spent: normal.item.cost }] }, 0.1).game,
      normal.item,
    ).debt

    const full = open()
    const rushedFull = step(
      Result.getOrThrow(rushItem({ ...full.queued, devHours: full.item.cost }, full.item.id)),
      0.1,
    ).game
    expect(serviceOfItem(rushedFull, full.item).debt).toBeCloseTo(base + RUSH_DEBT, 10)
    expect(rushedFull.rushedFeatures[full.item.ref]).toBeCloseTo(1, 10)
    expect(rushBugOf(full.queued, full.item, full.item.cost)).toBeCloseTo(RUSH_BUG_CHANCE, 10)
    const fullService = serviceOfItem(rushedFull, full.item)
    expect(nextBadDeployChance(rushedFull, undefined, fullService)).toBeCloseTo(
      badDeployChance(rushedFull, undefined, fullService) + RUSH_BUG_CHANCE,
      10,
    )

    const half = open()
    const rushedHalf = Result.getOrThrow(
      rushItem({ ...half.queued, devHours: half.item.cost / 2 }, half.item.id),
    )
    const finishedHalf = step(
      { ...rushedHalf, backlog: [{ ...rushedHalf.backlog[0]!, spent: half.item.cost }] },
      0.1,
    ).game
    expect(serviceOfItem(finishedHalf, half.item).debt).toBeCloseTo(base + RUSH_DEBT / 2, 10)
    expect(finishedHalf.rushedFeatures[half.item.ref]).toBeCloseTo(0.5, 10)
    expect(rushBugOf(half.queued, half.item, half.item.cost / 2)).toBeCloseTo(
      RUSH_BUG_CHANCE / 2,
      10,
    )
  })

  test('a deploy waits while another incident runs, so its bad deploy never replaces that incident', () => {
    const base = preseedGame(1)
    const zone = startIncident(base, solveFlow(base), 'zone', 0)!.game
    const due: Game = {
      ...zone,
      features: { ...zone.features, [FEATURE_IDS[0]!]: { _tag: 'Awaiting' } },
      services: zone.services.map((service) => ({ ...service, nextDeployAt: zone.time, debt: 5 })),
    }
    const after = step(due, 1).game
    expect(activeIncident(after)?.kind).toBe('zone')
    expect(activeIncident(after)?.startedAt).toBe(activeIncident(due)?.startedAt)
    expect(after.features[FEATURE_IDS[0]!]?._tag).toBe('Awaiting')
  })

  test('a task carries no bad-deploy risk, because it ships no Feature', () => {
    const task: WorkItem = {
      id: 999,
      kind: 'task',
      ref: 'load-test',
      cost: 15,
      spent: 0,
      block: { _tag: 'Free' },
      answered: null,
    }
    expect(rushBugOf(preseedGame(1), task, task.cost)).toBe(0)
  })

  test('the Garage has no bad deploy, so a rushed Feature carries no risk there', () => {
    const feature: WorkItem = {
      id: 999,
      kind: 'feature',
      ref: FEATURE_IDS[0]!,
      cost: 8,
      spent: 0,
      block: { _tag: 'Free' },
      answered: null,
    }
    expect(rushBugOf(newGame(1), feature, feature.cost)).toBe(0)
    expect(rushBugOf(preseedGame(1), feature, feature.cost)).toBeCloseTo(RUSH_BUG_CHANCE, 10)
  })

  test('a cancelled rushed item adds no debt, because its code never lands', () => {
    const queued = Result.getOrThrow(queueFeature(preseedGame(1), FEATURE_IDS[0]!))
    const item = queued.backlog[0]!
    const before = serviceOfItem(queued, item).debt
    const rushed = Result.getOrThrow(rushItem({ ...queued, devHours: item.cost }, item.id))
    const held = Result.getOrThrow(cancelItem(rushed, item.id))
    const cancelled = Result.getOrThrow(cancelItem(held, item.id))
    const advanced = step(cancelled, 0.1).game
    expect(serviceOfItem(advanced, item).debt).toBe(before)
  })

  test('cancelling work in progress returns it to the queue with its progress, and the team moves on', () => {
    let game = Result.getOrThrow(queueFeature(preseedGame(1), FEATURE_IDS[0]!))
    game = Result.getOrThrow(queueFeature(game, FEATURE_IDS[1]!))
    const [first, second] = game.backlog
    game = step(game, 60).game
    const spent = game.backlog.find((entry) => entry.id === first!.id)!.spent
    expect(spent).toBeGreaterThan(0)

    game = Result.getOrThrow(cancelItem(game, first!.id))
    expect(game.backlog.map((entry) => entry.id)).toEqual([first!.id, second!.id])
    expect(game.backlog[0]!.spent).toBe(spent)
    expect(game.backlog[0]!.block._tag).toBe('Held')
    expect([...assignments(game).values()].map((entry) => entry.id)).toEqual([second!.id])

    game = step(game, 60).game
    expect(game.backlog.find((entry) => entry.id === first!.id)!.spent).toBe(spent)
    expect(Result.isFailure(rushItem({ ...game, devHours: 100 }, first!.id))).toBe(true)

    const paid = {
      ...game,
      backlog: game.backlog.map((entry) =>
        entry.id === first!.id ? { ...entry, spent: entry.cost } : entry,
      ),
    }
    expect(step(paid, 60).game.backlog.some((entry) => entry.id === first!.id)).toBe(true)

    game = Result.getOrThrow(resumeItem(game, first!.id))
    expect(game.backlog[0]!.block._tag).toBe('Free')
    expect([...assignments(game).values()].map((entry) => entry.id)).toEqual([first!.id])
  })
})

describe('Renaming teams and Services', () => {
  test('a team name is trimmed, collapsed, and checked against the other teams', () => {
    let game = founded({ 'head-start': 1 })
    game = Result.getOrThrow(createTeam(game))
    const second = game.teams[1]!
    game = Result.getOrThrow(renameTeam(game, second.id, '  Platform   Ops  '))
    expect(game.teams[1]?.name).toBe('Platform Ops')
    expect(Result.isFailure(renameTeam(game, second.id, '   '))).toBe(true)
    expect(Result.isFailure(renameTeam(game, second.id, 'Core'))).toBe(true)
  })

  test('a Service name is trimmed and checked against the other Services', () => {
    let game = preseedGame(1)
    const service = game.services[0]!
    game = Result.getOrThrow(renameService(game, service.id, ' Payments '))
    expect(game.services[0]?.name).toBe('Payments')
    game = {
      ...game,
      services: [...game.services, { ...service, id: 'service-2', name: 'Checkout' }],
    }
    expect(Result.isFailure(renameService(game, service.id, 'Checkout'))).toBe(true)
    expect(Result.isFailure(renameService(game, service.id, '  '))).toBe(true)
  })
})

describe('the solve on the sim-time grid', () => {
  const ledgersDuring = (kind: IncidentId): number => {
    const base: Game = { ...preseedGame(), users: 5_000 }
    const started = startIncident(base, solveFlow(base), kind, 0)
    if (!started) throw new Error(`no target for ${kind}`)
    let game = started.game
    const ledgers = new Set<Ledger>()
    for (let index = 0; index < 50; index += 1) {
      const result = step(game, 0.1)
      ledgers.add(result.ledger)
      game = result.game
    }
    expect(activeIncident(game)?.kind).toBe(kind)
    return ledgers.size
  }

  test("a Step that changes no Node keeps the Game's list of Nodes", () => {
    let game: Game = { ...preseedGame(), users: 5_000 }
    let kept = 0
    for (let index = 0; index < 50; index += 1) {
      const next = step(game, 0.1).game
      const unchanged = next.nodes.every((node, at) => node === game.nodes[at])
      if (unchanged) {
        expect(next.nodes).toBe(game.nodes)
        kept += 1
      }
      game = next
    }
    expect(kept).toBeGreaterThan(25)
  })

  test('an open incident that does not change is solved once a second', () => {
    expect(ledgersDuring('slow-query')).toBe(6)
  })

  test('an incident that stops a Node is solved at every Step', () => {
    expect(ledgersDuring('instance')).toBe(50)
  })
})

describe('condition tasks', () => {
  const lasts = (game: Game, kind: IncidentId): number => {
    let seconds = 0
    while (activeIncident(game)?.kind === kind && seconds < 900) {
      game = step(game, 1).game
      seconds += 1
    }
    return seconds
  }

  test('an incident task opens only during its incident, and ends it once it ships', () => {
    const base: Game = { ...preseedGame(), users: 5_000 }
    expect(taskRefusal(base, 'clear-logs')).not.toBeNull()
    const started = startIncident(base, solveFlow(base), 'disk-full', 0)
    if (!started) throw new Error('no target for disk-full')
    const alone = lasts(started.game, 'disk-full')
    const fixed = lasts(Result.getOrThrow(queueTask(started.game, 'clear-logs')), 'disk-full')
    expect(fixed).toBeLessThan(alone / 2)
  })

  test('a kind task trims bytes only for a kind the Company serves, after it ships', () => {
    const game = preseedGame()
    expect(taskRefusal(game, 'adaptive-bitrate')).not.toBeNull()
    expect(taskRefusal(game, 'lazy-images')).toBeNull()
    const shipped: Game = {
      ...game,
      services: game.services.map((service) => ({
        ...service,
        fixes: [...service.fixes, 'lazy-images'],
      })),
    }
    expect(payloadFactor(shipped, 'page') / payloadFactor(game, 'page')).toBeCloseTo(0.7, 12)
    expect(payloadFactor(shipped, 'read')).toBe(payloadFactor(game, 'read'))
    expect(taskRefusal(shipped, 'lazy-images')).not.toBeNull()
  })
})
