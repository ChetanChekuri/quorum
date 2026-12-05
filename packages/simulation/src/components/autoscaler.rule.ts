import { type Action, notAllowed, ok, patch, withNode, locked } from '../action-kit.ts'
import type { Game, ScaleSignal } from '../state.ts'
import { SCALE_MAXIMA, SCALE_TARGETS } from '../catalog.ts'
import { withinMax } from '../scaling.ts'

export const setAutoscaler = (
  game: Game,
  id: string,
  change: Readonly<{
    signal?: ScaleSignal
    target?: number
    minCopies?: number
    maxCopies?: number
    schedule?: boolean
  }>,
): Action =>
  withNode(game, id, (node) => {
    if (node.type !== 'autoscaler') return notAllowed('Only an Autoscaler scales.')
    const refused =
      change.schedule === undefined
        ? undefined
        : locked(game, 'autoscaler.schedule', change.schedule)
    if (refused) return refused
    if (
      change.target !== undefined &&
      !(SCALE_TARGETS as ReadonlyArray<number>).includes(change.target)
    )
      return notAllowed('A target is 40%, 60%, or 80%.')
    if (
      change.maxCopies !== undefined &&
      !(SCALE_MAXIMA as ReadonlyArray<number>).includes(change.maxCopies)
    )
      return notAllowed('A max is 4, 8, 16, or none.')
    const minCopies = change.minCopies ?? node.minCopies
    const maxCopies = change.maxCopies ?? node.maxCopies
    if (minCopies < 1 || minCopies > 16 || !Number.isInteger(minCopies))
      return notAllowed('A min is 1 to 16 copies.')
    if (maxCopies > 0 && minCopies > maxCopies) return notAllowed('The min is above the max.')
    const patched = patch(game, id, change)
    const members = new Set(game.links.filter((link) => link.to === id).map((link) => link.from))
    return ok({
      ...patched,
      nodes: patched.nodes.map((entry) =>
        members.has(entry.id) ? withinMax(entry, maxCopies) : entry,
      ),
    })
  })
