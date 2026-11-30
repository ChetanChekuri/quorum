import { Actions } from '../board-actions.ts'
import { intent, workIntent } from '@quorum/simulation/room'
import { CARD_W, boxOf, crowds, freeSpot, heightOf } from '@quorum/ui/board/geometry'
import { footerOf } from '@quorum/ui/board/card'
import { COMPONENTS } from '@quorum/simulation/catalog'
import { missingParts, provisioned } from '@quorum/simulation/parts'
import { FocusInspector } from '../commands.ts'
import { Message } from '../message.ts'
import { Model, confirmSellOf, placingOf, stampedClip } from '../model.ts'
import { step as boardStep } from '../board-machine.ts'
import { boardSurfaceStep } from '../board-surface-machine.ts'
import { Result } from 'effect'
import { capture, SHARED, duplicate, ghostReason, placeClip } from '@quorum/simulation/clipboard'
import { isOne } from '../../i18n/plural.ts'
import { nameIn, reasonIn, refusalIn } from '../../i18n/refusal.ts'
import { redoGame, undoGame } from '../feedback.ts'
import { regionView } from '@quorum/simulation/regions'
import {
  say,
  sync,
  withToast,
  act,
  reverse,
  nodeName,
  type Dispatch,
  type MessageCases,
  type UpdateResult,
} from './shared.ts'
import { type Note } from './clock.ts'
import { initStackPicker } from '../stack-picker.ts'

const chosenIds = (model: Model): ReadonlyArray<string> =>
  model.board.selection.length > 0
    ? model.board.selection
    : model.board.selected
      ? [model.board.selected]
      : []

export const NUDGE = 16

const countNodes = (count: number): string => (count === 1 ? '1 Node' : `${count} Nodes`)

const sellAll = Actions.sellAll

type CanvasTag =
  | 'BoardReady'
  | 'BoardFailed'
  | 'BuildGroupChosen'
  | 'PlacingChosen'
  | 'NodePlaced'
  | 'NodeSampleChosen'
  | 'NodeTapped'
  | 'ServiceAssigned'
  | 'RevealNode'
  | 'NodeToggled'
  | 'SelectionBoxed'
  | 'SelectionAll'
  | 'NodesCopied'
  | 'NodesCut'
  | 'NodesPasted'
  | 'NodesDuplicated'
  | 'NodesBoxed'
  | 'NodesNudged'
  | 'SellAsked'
  | 'SellConfirmed'
  | 'SellDismissed'
  | 'SelectionCleared'
  | 'NodeMoved'
  | 'LinkRequested'
  | 'LinkCut'
  | 'EmptyTapped'
  | 'FooterPressed'
  | 'UndoChosen'
  | 'RedoChosen'

export const canvasHandlers = (
  model: Model,
  route: Dispatch,
): MessageCases<UpdateResult, CanvasTag> => ({
  BoardReady: () => ({
    model: {
      ...model,
      board: {
        ...model.board,
        surface: boardSurfaceStep(model.board.surface, { _tag: 'Started' }),
      },
    },
  }),

  BoardFailed: ({ reason }) => ({
    model: {
      ...model,
      board: {
        ...model.board,
        surface: boardSurfaceStep(model.board.surface, { _tag: 'Unavailable', reason }),
      },
    },
  }),

  BuildGroupChosen: ({ group }) => ({
    model: {
      ...model,
      board: { ...model.board, buildGroup: model.board.buildGroup === group ? null : group },
    },
  }),

  PlacingChosen: ({ type }) => {
    const next: Model = {
      ...model,
      panel: 'none',
      board: {
        ...model.board,
        flow: boardStep(
          model.board.flow,
          type === null || placingOf(model) === type
            ? { _tag: 'Cancelled' }
            : { _tag: 'PartChosen', type },
        ),
        buildGroup: null,
      },
    }
    return { model: next }
  },

  NodePlaced: ({ x, y }) => {
    const clip = stampedClip(model)
    const others = regionView(model.board.game, model.board.region).nodes.map(boxOf)
    if (clip) {
      const spot = freeSpot(others, {
        x,
        y,
        w: Math.max(...clip.nodes.map((node) => node.dx)) + CARD_W,
        h: Math.max(...clip.nodes.map((node) => node.dy + heightOf(node.type))),
      })
      const placed = placeClip(model.board.game, clip, spot.x, spot.y, model.board.region)
      return act(
        model,
        `Placed ${clip.name}`,
        Result.map(placed, (result) => result.game),
        {
          undoable: true,
          patch: () => ({ flow: boardStep(model.board.flow, { _tag: 'Placed' }) }),
          note: () =>
            Result.match(placed, {
              onFailure: () => null,
              onSuccess: (result): Note =>
                result.ghosts.length > 0
                  ? [
                      say(model).toasts.placedSome(
                        result.placed,
                        result.ghosts.length,
                        [
                          ...new Set(
                            result.ghosts.map((ghost) => {
                              const why = ghostReason(model.board.game, ghost, model.board.region)
                              return why === null
                                ? ''
                                : nameIn(say(model), reasonIn(say(model), why))
                            }),
                          ),
                        ].join(', '),
                      ),
                      'warn',
                    ]
                  : [say(model).toasts.placedOne(clip.name), 'ok'],
            }),
        },
      )
    }
    const type = placingOf(model)
    if (!type) return { model }
    const spot = freeSpot(others, { x, y, w: CARD_W, h: heightOf(type) })
    return act(
      model,
      `Placed ${COMPONENTS[type].name}`,
      Actions.place(model.board.game, type, spot.x, spot.y, model.board.region),
      {
        undoable: true,
        patch: (_, game) => ({
          flow: boardStep(model.board.flow, { _tag: 'Placed' }),
          selected: game.nodes.at(-1)?.id ?? null,
        }),
      },
    )
  },

  NodeSampleChosen: ({ nodeId, time }) => {
    if (nodeId !== model.board.selected) return { model }
    if (time !== null && !model.board.nodeHistory[nodeId]?.some((sample) => sample.time === time))
      return { model }
    return {
      model: {
        ...model,
        board: { ...model.board, nodeSample: time === null ? null : { nodeId, time } },
      },
    }
  },

  NodeTapped: ({ nodeId }) => {
    const next: Model = {
      ...model,
      panel: model.panel === 'inbox' ? 'none' : model.panel,
      runtimePicker: initStackPicker(),
      frameworkPicker: initStackPicker(),
      board: {
        ...model.board,
        selected: nodeId,
        selection: [],
        nodeSample: model.board.selected === nodeId ? model.board.nodeSample : null,
        tradeoff: model.board.selected === nodeId ? model.board.tradeoff : { _tag: 'Closed' },
      },
    }
    return { model: next }
  },

  ServiceAssigned: ({ nodeId, serviceId }) =>
    act(
      model,
      serviceId === ''
        ? 'Took a Node out of its Service'
        : `Moved a Node to ${model.board.game.services.find((entry) => entry.id === serviceId)?.name ?? 'a Service'}`,
      workIntent('assignService', nodeId, serviceId === '' ? null : serviceId),
    ),

  RevealNode: ({ nodeId }) => {
    const node = model.board.game.nodes.find((entry) => entry.id === nodeId)
    if (!node) return { model }
    const next: Model = {
      ...model,
      panel: 'none',
      board: {
        ...model.board,
        region: node.region,
        selected: nodeId,
        selection: [],
        flow: { _tag: 'Idle' },
        nodeSample: null,
        tradeoff: { _tag: 'Closed' },
      },
    }
    return { model: next, commands: [sync(next, false, nodeId), FocusInspector.make({})] }
  },

  NodeToggled: ({ nodeId }) => {
    const selection = model.board.selection.includes(nodeId)
      ? model.board.selection.filter((id) => id !== nodeId)
      : [
          ...model.board.selection,
          ...(model.board.selected &&
          model.board.selection.length === 0 &&
          model.board.selected !== nodeId
            ? [model.board.selected]
            : []),
          nodeId,
        ]
    const next: Model = {
      ...model,
      board: { ...model.board, selection, selected: null, tradeoff: { _tag: 'Closed' } },
    }
    return { model: next }
  },

  SelectionBoxed: ({ ids, mode }) => {
    const selection =
      mode === 'add'
        ? [
            ...new Set([
              ...model.board.selection,
              ...(model.board.selected ? [model.board.selected] : []),
              ...ids,
            ]),
          ]
        : mode === 'subtract'
          ? model.board.selection.filter((id) => !ids.includes(id))
          : [...ids]
    const next: Model = {
      ...model,
      board: { ...model.board, selection, selected: null, tradeoff: { _tag: 'Closed' } },
    }
    return { model: next }
  },

  SelectionAll: () => {
    const ids = regionView(model.board.game, model.board.region)
      .nodes.filter((node) => !COMPONENTS[node.type].fixed && !SHARED.includes(node.type))
      .map((node) => node.id)
    if (ids.length === 0) return { model }
    const next: Model = {
      ...model,
      board: { ...model.board, selection: ids, selected: null, tradeoff: { _tag: 'Closed' } },
    }
    return { model: next }
  },

  NodesCopied: () => {
    const clip = capture(model.board.game, chosenIds(model), 'Nodes')
    if (!clip) return withToast(model, say(model).toasts.selectToCopy, 'plain')
    const next: Model = { ...model, board: { ...model.board, clipboard: clip } }
    return withToast(
      next,
      say(model).toasts.copiedNodes(
        say(model).toasts.nodes(clip.nodes.length, isOne(model.prefs.locale, clip.nodes.length)),
      ),
      'ok',
    )
  },

  NodesCut: () => {
    const clip = capture(model.board.game, chosenIds(model), 'Nodes')
    if (!clip) return withToast(model, say(model).toasts.selectToCut, 'plain')
    return act(
      model,
      `Cut ${countNodes(clip.nodes.length)}`,
      intent(
        'sellAll',
        clip.nodes.map((node) => node.key),
      ),
      {
        undoable: true,
        patch: () => ({ clipboard: clip, selected: null, selection: [] }),
      },
    )
  },

  NodesPasted: () => {
    if (!model.board.clipboard) return withToast(model, say(model).toasts.copyFirst, 'plain')
    const next: Model = {
      ...model,
      panel: 'none',
      board: {
        ...model.board,
        flow: { _tag: 'Stamping' },
        selected: null,
        selection: [],
      },
    }
    return { model: next }
  },

  NodesDuplicated: () => {
    const clip = capture(model.board.game, chosenIds(model), 'Nodes')
    if (!clip) return withToast(model, say(model).toasts.selectToDuplicate, 'plain')
    const keys = clip.nodes.map((node) => node.key)
    const chosen = model.board.game.nodes.filter((node) => keys.includes(node.id))
    const left = Math.min(...chosen.map((node) => node.x))
    const top = Math.min(...chosen.map((node) => node.y))
    const spot = freeSpot(regionView(model.board.game, model.board.region).nodes.map(boxOf), {
      x: left + 48,
      y: top + 48,
      w: Math.max(...clip.nodes.map((node) => node.dx)) + CARD_W,
      h: Math.max(...clip.nodes.map((node) => node.dy + heightOf(node.type))),
    })
    const placed = duplicate(model.board.game, clip, spot.x, spot.y, model.board.region)
    return act(
      model,
      `Duplicated ${countNodes(clip.nodes.length)}`,
      Result.map(placed, (result) => result.game),
      { undoable: true },
    )
  },

  NodesBoxed: () => {
    const ids = chosenIds(model)
    const game = model.board.game
    const boxed = game.boxes.some(
      (box) => ids.length > 0 && ids.every((id) => box.nodes.includes(id)),
    )
    return boxed
      ? act(model, 'Unboxed the Nodes', Actions.unboxNodes(game, ids), { undoable: true })
      : act(model, `Boxed ${countNodes(ids.length)}`, Actions.boxNodes(game, ids), {
          undoable: true,
        })
  },

  NodesNudged: ({ dx, dy }) => {
    const ids = chosenIds(model)
    if (ids.length === 0) return { model }
    const moving = model.board.game.nodes.filter((node) => ids.includes(node.id))
    const still = regionView(model.board.game, model.board.region)
      .nodes.filter((node) => !ids.includes(node.id))
      .map(boxOf)
    const moved = moving.map((node) => ({ ...boxOf(node), x: node.x + dx, y: node.y + dy }))
    if (moved.some((box) => still.some((other) => crowds(box, other)))) return { model }
    const game = moving.reduce(
      (current, node) => Actions.move(current, node.id, node.x + dx, node.y + dy),
      model.board.game,
    )
    const next: Model = { ...model, board: { ...model.board, game } }
    return { model: next }
  },

  SellAsked: () => {
    if (confirmSellOf(model.board)) return route(model, Message.SellConfirmed())
    const ids = chosenIds(model)
    if (ids.length === 0) return { model }
    const sold = sellAll(model.board.game, ids)
    if (Result.isFailure(sold)) return withToast(model, refusalIn(say(model), sold.failure), 'warn')
    return {
      model: {
        ...model,
        board: {
          ...model.board,
          flow: boardStep(model.board.flow, { _tag: 'SellAsked', ids }),
        },
      },
    }
  },

  SellConfirmed: () => {
    const ids = confirmSellOf(model.board) ?? []
    const cleared: Model = {
      ...model,
      board: {
        ...model.board,
        flow: boardStep(model.board.flow, { _tag: 'SellConfirmed' }),
      },
    }
    return act(cleared, `Sold ${countNodes(ids.length)}`, intent('sellAll', ids), {
      undoable: true,
      patch: () => ({
        selected: null,
        selection: [],
        flow: boardStep(model.board.flow, { _tag: 'SellConfirmed' }),
      }),
    })
  },

  SellDismissed: () => ({
    model: {
      ...model,
      board: {
        ...model.board,
        flow: boardStep(model.board.flow, { _tag: 'SellDismissed' }),
      },
    },
  }),

  SelectionCleared: () => {
    const next: Model = { ...model, board: { ...model.board, selection: [] } }
    return { model: next }
  },

  NodeMoved: ({ nodeId, x, y }) => {
    const node = model.board.game.nodes.find((entry) => entry.id === nodeId)
    if (!node) return { model }
    const group =
      model.board.selection.length > 1 && model.board.selection.includes(nodeId)
        ? model.board.selection
        : [nodeId]
    const members = model.board.game.nodes.filter((entry) => group.includes(entry.id))
    const others = regionView(model.board.game, model.board.region)
      .nodes.filter((entry) => !group.includes(entry.id))
      .map(boxOf)
    const left = Math.min(...members.map((entry) => entry.x))
    const top = Math.min(...members.map((entry) => entry.y))
    const spot = freeSpot(others, {
      x: left + x - node.x,
      y: top + y - node.y,
      w: Math.max(...members.map((entry) => entry.x + CARD_W)) - left,
      h: Math.max(...members.map((entry) => entry.y + heightOf(entry.type))) - top,
    })
    const dx = spot.x - left
    const dy = spot.y - top
    return act(
      model,
      `Moved ${countNodes(members.length)}`,
      members.map((entry) => Actions.move(model.board.game, entry.id, entry.x + dx, entry.y + dy)),
    )
  },

  LinkRequested: ({ from, to }) => {
    if (model.board.game.links.some((link) => link.from === from && link.to === to))
      return { model }
    return act(
      model,
      `Linked ${nodeName(model.board.game, from)} to ${nodeName(model.board.game, to)}`,
      Actions.connect(model.board.game, from, to),
      {
        undoable: true,
        patch: () => ({ flow: boardStep(model.board.flow, { _tag: 'LinkRequested', to }) }),
        note: (game) =>
          model.board.game.nodes.find((node) => node.id === from)?.localDb &&
          !game.nodes.find((node) => node.id === from)?.localDb
            ? [say(model).toasts.postgresMoved, 'ok']
            : null,
      },
    )
  },

  LinkCut: ({ from, to }) =>
    act(
      model,
      `Cut ${nodeName(model.board.game, from)} → ${nodeName(model.board.game, to)}`,
      Actions.disconnect(model.board.game, from, to),
      {
        undoable: true,
      },
    ),

  EmptyTapped: () => {
    if (model.board.selected === null && model.board.selection.length === 0) return { model }
    const next: Model = {
      ...model,
      board: {
        ...model.board,
        selected: null,
        selection: [],
        tradeoff: { _tag: 'Closed' },
        flow: boardStep(model.board.flow, { _tag: 'Cancelled' }),
      },
    }
    return { model: next }
  },

  FooterPressed: ({ nodeId }) => {
    const node = model.board.game.nodes.find((entry) => entry.id === nodeId)
    if (!node) return { model }
    if (!provisioned(model.board.game, node))
      return route(
        model,
        Message.ShopOpened({ nodeId, slot: missingParts(model.board.game, node)[0] ?? 'cpu' }),
      )
    if (node.type === 'payments') return route(model, Message.Collected())
    const footer = footerOf(model.board.game, node)
    if (footer !== null && !footer.enabled) return { model }
    if (node.life._tag === 'Stopped') return route(model, Message.ReplaceBought({ nodeId }))
    return route(model, Message.ResizeChosen({ nodeId, direction: 1 }))
  },

  UndoChosen: () => reverse(model, undoGame(model.board), 'Undid'),

  RedoChosen: () => reverse(model, redoGame(model.board), 'Redid'),
})
