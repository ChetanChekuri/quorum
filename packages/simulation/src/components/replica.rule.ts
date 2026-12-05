import { type Action, notAllowed, ok, patch, withNode, locked } from '../action-kit.ts'
import type { Game } from '../state.ts'

import { crashCharged } from '../director.ts'
import { databasesOfGroup, dataGroupOf, isDown, primaryOf } from '../lookups.ts'
import { warming } from '../life.ts'
import { PROMOTE_DATA_LOSS } from '../generated/replica.ts'

export const setSync = (game: Game, id: string, sync: boolean): Action =>
  withNode(game, id, (node) => {
    if (node.type !== 'replica') return notAllowed('Only a Read Replica replicates synchronously.')
    const refused = locked(game, 'replica.sync', sync)
    if (refused) return refused
    const primary = primaryOf(game, node)
    if (sync && primary === undefined)
      return notAllowed('Link a Database into this Read Replica first.')
    if (node.sync === sync) return ok(game)
    if (primary !== undefined && isDown(primary))
      return notAllowed('The Database is down: this replica holds what it copied before.')
    return ok(patch(game, id, { sync }))
  })

export const promoteReplica = (game: Game, id: string): Action =>
  withNode(game, id, (node) => {
    if (node.type !== 'replica') return notAllowed('Only a Read Replica can be promoted.')
    const primary = primaryOf(game, node)
    if (!primary)
      return notAllowed('Link a Database into this Read Replica first: it copies nothing.')
    if (isDown(node)) return notAllowed('The Read Replica is down: there is nothing to promote.')
    if (databasesOfGroup(game, dataGroupOf(game, primary)).length !== 1)
      return notAllowed('Promote needs exactly one Database.')
    const loss = node.sync || crashCharged(game, primary) ? 0 : PROMOTE_DATA_LOSS
    return ok({
      ...game,
      data: game.data * (1 - loss),
      nodes: game.nodes.map((entry) => {
        if (entry.id === node.id)
          return {
            ...entry,
            type: 'database' as const,
            sync: false,
            topology: 'single' as const,
            life: warming(0),
          }
        if (entry.id === primary.id) return { ...entry, type: 'replica' as const, sync: false }
        return entry
      }),
    })
  })
