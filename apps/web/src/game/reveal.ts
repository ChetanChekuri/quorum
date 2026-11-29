import { DOCK_GROUPS, COMPONENTS, RESEARCH } from '@quorum/simulation/catalog'
import type { DockGroup, ComponentId } from '@quorum/simulation/catalog'
import type { Ledger } from '@quorum/simulation/ledger'
import {
  buildItems,
  drawerSize,
  has,
  isUnlocked,
  researchAffordable,
  researchReady,
  resizePrice,
} from '@quorum/simulation/lookups'
import { awaitingFeatures, liveFeatures } from '@quorum/simulation/features'
import { solveFlow } from '@quorum/simulation/solve'
import type { Game } from '@quorum/simulation/state'
import type { Message } from './message.ts'
import { Reveal, offCompany, type Model } from './model.ts'
import { step as disclosureStep, type DisclosureFlow } from './disclosure-machine.ts'
import { firstStepNodeOf } from './first-steps.ts'

const ALL: ReadonlyArray<Reveal> = Reveal.literals

const veteran = (model: Model): boolean => offCompany(model) || model.founder.history.length > 0

export const shown = (model: Model, key: Reveal): boolean =>
  veteran(model) || model.board.disclosure.revealed.includes(key)

/* A Company shows Research once it is revealed. Of the Sandboxes, only the free one shows it:
   everything there is researched, so the player can read the whole tree. */
export const researchShown = (model: Model): boolean =>
  model.board.session._tag === 'Company'
    ? shown(model, 'research')
    : model.board.session._tag === 'Sandbox' && model.board.session.run.id === null

export const glowing = (model: Model, key: Reveal): boolean => {
  const flow = model.board.disclosure
  return flow._tag === 'Cueing' && flow.key === key && flow.left > 0
}

export const playbooksShown = (model: Model): boolean =>
  !offCompany(model) && model.founder.history.length > 0

const pressuredResizable = (game: Game, ledger: Ledger): string | null =>
  game.nodes
    .filter(
      (node) =>
        node.type !== 'payments' &&
        node.life._tag !== 'Stopped' &&
        resizePrice(game, node) !== null,
    )
    .map((node) => [node.id, ledger.nodes[node.id]?.utilization ?? 0] as const)
    .filter(([, utilization]) => utilization > 0.6)
    .toSorted((a, b) => b[1] - a[1])[0]?.[0] ?? null

const triggered = (key: Reveal, model: Model, ledger: Ledger): boolean => {
  const game = model.board.game
  switch (key) {
    case 'undo':
      return model.board.undo.length > 0
    case 'collect':
      return !has(game, 'stripe') && game.pending >= drawerSize(game, ledger.revenue) / 2
    case 'resize':
      return pressuredResizable(game, ledger) !== null
    case 'research':
      return researchAffordable(game)
    case 'errors':
      return ledger.errorShare > 0.001
    case 'team':
      return liveFeatures(game).length > 0 || awaitingFeatures(game).length > 0
    case 'engineering':
      return (
        game.nodes.some((node) => node.leak > 0) ||
        game.services.some((service) => service.debt > 0)
      )
    case 'autopilot':
      return game.backlog.length >= 2
    case 'glossary':
      return model.board.tradeoff._tag !== 'Closed'
  }
}

const CUES: ReadonlyArray<Reveal> = ['collect', 'resize']

export const revealAtStart = (model: Model, ledger: Ledger): Model => ({
  ...model,
  board: {
    ...model.board,
    disclosure: disclosureStep(model.board.disclosure, {
      _tag: 'RevealedAtStart',
      triggered: ALL.filter((key) => !CUES.includes(key) && triggered(key, model, ledger)),
    }),
  },
})

export const advanceReveals = (model: Model, ledger: Ledger): Model => {
  if (veteran(model)) return model
  const flow = model.board.disclosure
  const pending = flow._tag === 'Queued' ? flow.pending : flow._tag === 'Cueing' ? flow.pending : []
  const fired = ALL.filter(
    (key) =>
      !flow.revealed.includes(key) && !pending.includes(key) && triggered(key, model, ledger),
  )
  return {
    ...model,
    board: {
      ...model.board,
      disclosure: disclosureStep(flow, { _tag: 'Ticked', triggered: fired }),
    },
  }
}

const USES: Partial<Record<Message['_tag'], (message: Message) => Reveal | null>> = {
  UndoChosen: () => 'undo',
  Collected: () => 'collect',
  ResizeChosen: () => 'resize',
  TaskQueued: () => 'engineering',
  AuthMoveQueued: () => 'engineering',
  AutopilotToggled: () => 'autopilot',
  PanelOpened: (message) =>
    message._tag === 'PanelOpened' && (message.panel === 'research' || message.panel === 'team')
      ? message.panel
      : null,
}

export const noticed = (model: Model, message: Message): Model => {
  const key = USES[message._tag]?.(message) ?? null
  if (key === null || veteran(model)) return model
  return {
    ...model,
    board: {
      ...model.board,
      disclosure: disclosureStep(model.board.disclosure, { _tag: 'Used', key }),
    },
  }
}

export const cueNode = (model: Model): string | null => {
  const first = firstStepNodeOf(model)
  if (first !== null) return first
  const flow = model.board.disclosure
  if (flow._tag !== 'Cueing' || !glowing(model, flow.key)) return null
  if (flow.key === 'collect')
    return model.board.game.nodes.find((node) => node.type === 'payments')?.id ?? null
  if (flow.key === 'resize')
    return pressuredResizable(model.board.game, solveFlow(model.board.game))
  return null
}

const revealsOfSave = (
  saved: unknown,
): Readonly<{ revealed: ReadonlyArray<Reveal>; pending: ReadonlyArray<Reveal> }> => {
  const disclosure =
    typeof saved === 'object' && saved !== null && 'disclosure' in saved ? saved.disclosure : null
  if (typeof disclosure !== 'object' || disclosure === null) return { revealed: ALL, pending: [] }
  const pick = (value: unknown): ReadonlyArray<Reveal> =>
    Array.isArray(value) ? ALL.filter((key) => value.includes(key)) : []
  return {
    revealed: pick('revealed' in disclosure ? disclosure.revealed : null),
    pending: pick('pending' in disclosure ? disclosure.pending : null),
  }
}

export const disclosureOfSave = (saved: unknown): DisclosureFlow => {
  const { revealed, pending } = revealsOfSave(saved)
  return pending.length > 0
    ? { _tag: 'Queued', revealed, pending: [pending[0]!, ...pending.slice(1)] }
    : { _tag: 'Idle', revealed }
}

export const dockItems = (game: Game, group: DockGroup): ReadonlyArray<ComponentId> => {
  const items = buildItems(group)
  const placeable = items.filter((type) => isUnlocked(game, type))
  const next = items
    .filter((type) => {
      const unlock = COMPONENTS[type].unlock
      return !isUnlocked(game, type) && unlock !== null && researchReady(game, unlock)
    })
    .toSorted(
      (a, b) =>
        RESEARCH[COMPONENTS[a].unlock ?? 'stripe'].cost -
        RESEARCH[COMPONENTS[b].unlock ?? 'stripe'].cost,
    )[0]
  return next ? [...placeable, next] : placeable
}

export const dockGroups = (game: Game): ReadonlyArray<DockGroup> =>
  DOCK_GROUPS.map((group) => group.key).filter((key) => dockItems(game, key).length > 0)
