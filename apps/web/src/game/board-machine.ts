import { Machine } from '@typeonce/effect-machine'
import { Schema } from 'effect'
import { ComponentId } from '@quorum/simulation/state'
import { planState } from './machine.ts'

export const BoardFlow = Schema.TaggedUnion({
  Idle: {},
  Placing: {
    type: ComponentId,
  },
  Stamping: {},
  Linking: {
    from: Schema.String,
  },
  ConfirmingSell: {
    ids: Schema.Array(Schema.String),
  },
})
export type BoardFlow = typeof BoardFlow.Type

const BoardFlowEvent = Schema.TaggedUnion({
  PartChosen: {
    type: ComponentId,
  },
  StampChosen: {},
  Placed: {},
  LinkStarted: {
    from: Schema.String,
  },
  LinkRequested: {
    to: Schema.String,
  },
  SellAsked: {
    ids: Schema.Array(Schema.String),
  },
  SellConfirmed: {},
  SellDismissed: {},
  Cancelled: {},
})
export type BoardFlowEvent = typeof BoardFlowEvent.Type

const States = Machine.state({ states: BoardFlow.cases })
const Events = Machine.eventsFromSchemas(BoardFlowEvent)

const boardMachine = Machine.make({ root: States, events: Events }).handle({
  initial: { target: 'Idle' },
  states: {
    Idle: {
      on: {
        PartChosen: {
          target: 'Placing',
          data: ({ event }) => ({ _tag: 'Placing', type: event.type }),
        },
        StampChosen: { target: 'Stamping' },
        LinkStarted: {
          target: 'Linking',
          data: ({ event }) => ({ _tag: 'Linking', from: event.from }),
        },
        SellAsked: {
          target: 'ConfirmingSell',
          data: ({ event }) => ({ _tag: 'ConfirmingSell', ids: event.ids }),
        },
      },
    },
    Placing: {
      on: {
        PartChosen: {
          target: 'Placing',
          data: ({ event }) => ({ _tag: 'Placing', type: event.type }),
        },
        Placed: { target: 'Idle' },
        Cancelled: { target: 'Idle' },
        StampChosen: { target: 'Stamping' },
      },
    },
    Stamping: {
      on: {
        StampChosen: { target: 'Stamping' },
        Placed: { target: 'Idle' },
        Cancelled: { target: 'Idle' },
        PartChosen: {
          target: 'Placing',
          data: ({ event }) => ({ _tag: 'Placing', type: event.type }),
        },
      },
    },
    Linking: {
      on: {
        LinkRequested: {
          target: 'Idle',
          guard: ({ state, event }) => event.to !== state.from,
        },
        Cancelled: { target: 'Idle' },
        PartChosen: {
          target: 'Placing',
          data: ({ event }) => ({ _tag: 'Placing', type: event.type }),
        },
        StampChosen: { target: 'Stamping' },
      },
    },
    ConfirmingSell: {
      on: {
        SellConfirmed: { target: 'Idle' },
        SellDismissed: { target: 'Idle' },
        Cancelled: { target: 'Idle' },
        PartChosen: {
          target: 'Placing',
          data: ({ event }) => ({ _tag: 'Placing', type: event.type }),
        },
        StampChosen: { target: 'Stamping' },
      },
    },
  },
})

export const step = (flow: BoardFlow, event: BoardFlowEvent): BoardFlow =>
  planState(boardMachine, flow, event)
