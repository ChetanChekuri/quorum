// A Mirror's Apply lands Links without `connect`, so it must not land one `connect` would refuse.
import { Result } from 'effect'
import { describe, expect, test } from 'vitest'
import * as Actions from '../src/actions.ts'
import { RESEARCH_IDS } from '../src/catalog.ts'
import { preseedGame } from '../src/company.ts'
import * as Mirrors from '../src/mirror.ts'
import type { Game } from '../src/state.ts'

const ok = (action: Actions.Action): Game => {
  if (Result.isFailure(action)) throw new Error(JSON.stringify(action.failure))
  return action.success
}

const lastId = (game: Game): string => game.nodes.at(-1)?.id ?? ''

const mirrored = (game: Game): Game => {
  const chosen = ok(Mirrors.pickIacTool(game, 'terraform'))
  return ok(Mirrors.startMirror(chosen, 'eu', 'na'))
}

const base = (): Game => ({
  ...preseedGame(),
  stage: 5,
  cash: 1e9,
  researched: [...RESEARCH_IDS],
  nextIncidentAt: Number.POSITIVE_INFINITY,
})

/** Each Link `connect` would refuse if it were drawn again now. */
const refused = (game: Game): ReadonlyArray<string> =>
  game.links.flatMap((link) => {
    const others = { ...game, links: game.links.filter((other) => other !== link) }
    const refusal = Actions.linkRefusalOf(others, link.from, link.to)
    return refusal === null ? [] : [`${link.from}>${link.to}: ${refusal}`]
  })

/** Apply the Mirror and let it land; null when the Apply is refused. */
const landed = (game: Game): Game | null => {
  const applied = Mirrors.applyMirror(game, 'eu')
  if (Result.isFailure(applied)) return null
  let next = applied.success
  for (let tick = 0; tick < 200; tick += 1)
    next = Mirrors.advanceMirrors({ ...next, time: next.time + 60 })
  return next
}

describe('a Mirror Apply keeps the Link rules', () => {
  test('an L4 Load Balancer carrying queries is copied as L4', () => {
    let game = base()
    game = ok(Actions.place(game, 'pooler', 400, 200))
    const pooler = lastId(game)
    game = ok(Actions.place(game, 'lb', 500, 200))
    const lb = lastId(game)
    game = ok(Actions.setLbVariant(game, lb, 'l4'))
    game = Actions.disconnect(game, 'server', 'database')
    game = ok(Actions.connect(game, 'server', pooler))
    game = ok(Actions.connect(game, pooler, lb))
    game = ok(Actions.connect(game, lb, 'database'))
    const after = landed(mirrored(game))
    expect(after).not.toBeNull()
    expect(refused(after!)).toEqual([])
    const copy = after!.nodes.find((node) => node.type === 'lb' && node.region === 'eu')
    expect(copy?.variant).toBe('l4')
  })

  test('an Apply that would link the region’s Users to a second host is refused', () => {
    let game = mirrored(base())
    game = ok(Actions.place(game, 'server', 400, 300, 'eu'))
    game = ok(Actions.connect(game, 'users-eu', lastId(game)))
    const after = landed(game)
    if (after !== null) expect(refused(after)).toEqual([])
    else expect(Result.isFailure(Mirrors.applyMirror(game, 'eu'))).toBe(true)
  })
})
