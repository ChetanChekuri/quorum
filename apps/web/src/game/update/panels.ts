import { ApplySettings, FocusDashboard, LoadLocale, WritePrefs } from '../commands.ts'
import { localeLoaded } from '../../i18n/messages.ts'
import { EMPTY_RESEARCH, ResearchMessage } from '../research.ts'
import { Message } from '../message.ts'
import { Model, clockAway, easyMode, offCompany, roomLive } from '../model.ts'
import { isExited } from '../company-machine.ts'
import { clockStep } from '../clock-machine.ts'
import { Option } from 'effect'
import { PrefsMessage, updatePrefs } from '../prefs.ts'
import { parsePrefs } from '../prefs-schema.ts'
import { updateSurvey } from '../survey.ts'
import { combine, foldChild } from '../step.ts'
import * as Menu from '../menu.ts'
import {
  act,
  closePanel,
  saveCommands,
  withOverlay,
  withToast,
  type Dispatch,
  type MessageCases,
  type UpdateResult,
} from './shared.ts'
import { intent } from '@quorum/simulation/room'
import { foldInbox } from './mail.ts'
import { leaveExited } from './companies.ts'
import { has } from '@quorum/simulation/lookups'
import { initTeam } from '../team.ts'
import { updateStackPicker } from '../stack-picker.ts'
import { type MoreItem } from '../more.ts'
import { onBoard } from '../route.ts'
import { openRegions } from '@quorum/simulation/regions'
import { listing, openingFolder } from '../inbox.ts'
import { type RegionId, type ResearchId } from '@quorum/simulation/catalog'
import { updateDashboard } from '../dashboard.ts'
import { partsUnlocked, presetPlan } from '@quorum/simulation/parts'

const savePrefs = (model: Model): UpdateResult => ({
  model,
  commands: [
    WritePrefs.make({ prefs: model.prefs }),
    ApplySettings.make({
      muted: model.prefs.muted,
      volume: model.prefs.volume,
      motion: model.prefs.motion,
      locale: model.prefs.locale,
      agentAccess: model.prefs.agentAccess,
      analytics: model.prefs.analytics,
      text: model.prefs.text,
      theme: model.prefs.theme,
    }),
  ],
})

const plainClock = (model: Model): UpdateResult =>
  easyMode(model)
    ? { model }
    : {
        model: {
          ...model,
          board: {
            ...model.board,
            clock: {
              ...model.board.clock,
              speed: 1,
              mode: clockAway(model)
                ? model.board.clock.mode
                : clockStep(model.board.clock.mode, { _tag: 'Resumed' }),
            },
          },
        },
      }

const foldPrefs = (model: Model, message: PrefsMessage): UpdateResult =>
  combine(model, [
    foldChild({
      update: updatePrefs,
      read: (parent: Model) => Option.some(parent.prefs),
      write: (parent, prefs) => ({ ...parent, prefs }),
      toParentMessage: (child) => Message.PrefsChanged({ message: child }),
    })(message),
    message._tag === 'EasyModeToggled' ? plainClock : (model: Model) => ({ model }),
    savePrefs,
  ])

const foldSurvey = foldChild({
  update: updateSurvey,
  read: (model: Model) => Option.some(model.survey),
  write: (model, survey) => ({ ...model, survey }),
  toParentMessage: (message) => Message.SurveyChanged({ message }),
})

const foldDashboard = foldChild({
  update: updateDashboard,
  read: (model: Model) => Option.some(model.board.dashboard),
  write: (model, dashboard) => ({ ...model, board: { ...model.board, dashboard } }),
  toParentMessage: (message) => Message.DashboardChanged({ message }),
})

const MORE_ACTIONS: Record<MoreItem, Message> = {
  exit: Message.PanelOpened({ panel: 'exit' }),
  playbooks: Message.PanelOpened({ panel: 'playbooks' }),
  dashboard: Message.PanelOpened({ panel: 'dashboard' }),
  help: Message.PanelOpened({ panel: 'help' }),
  undo: Message.UndoChosen(),
  redo: Message.RedoChosen(),
  tidy: Message.BoardTidied(),
  fit: Message.BoardFitted(),
  fullscreen: Message.FullscreenToggled(),
  screenshot: Message.ScreenshotToggled(),
}

const foldMoreMenu = (route: Dispatch) =>
  foldChild({
    update: Menu.update,
    read: (model: Model) => Option.some(model.moreMenu),
    write: (model: Model, moreMenu: Menu.MenuModel) => ({ ...model, moreMenu }),
    toParentMessage: (message: Menu.Message) => Message.MoreMenuChanged({ message }),
    foldOutMessage:
      ({ value }) =>
      (model) =>
        route(model, MORE_ACTIONS[value as MoreItem]),
  })

type PanelsTag =
  | 'PanelOpened'
  | 'ShopOpened'
  | 'ShopSlotChosen'
  | 'ShopFamilyChosen'
  | 'ShopModeChosen'
  | 'SelectInstance'
  | 'ShopQueryChanged'
  | 'ShopSortChosen'
  | 'InstallCpu'
  | 'InstallRam'
  | 'InstallDisk'
  | 'ResearchShown'
  | 'ChurnFixTaken'
  | 'PanelClosed'
  | 'PrefsLoaded'
  | 'PrefsChanged'
  | 'SurveyChanged'
  | 'WindowBlurred'
  | 'WindowFocused'
  | 'InsightHelpToggled'
  | 'InboxChanged'
  | 'DashboardChanged'
  | 'RuntimePickerChanged'
  | 'FrameworkPickerChanged'
  | 'MoreMenuChanged'
  | 'ToastRaised'
  | 'AlertsShown'
  | 'ResearchOfferDismissed'
  | 'ToastCleared'
  | 'Synced'

export const panelsHandlers = (
  model: Model,
  route: Dispatch,
): MessageCases<UpdateResult, PanelsTag> => ({
  PanelOpened: ({ panel }) => {
    const opened: Model = {
      ...model,
      panel,
      exitConfirm: null,
      board: {
        ...model.board,
        team: initTeam(),
        flow: { _tag: 'Idle' },
        research: EMPTY_RESEARCH,
        dashboard: { ...model.board.dashboard, hover: null },
        buildGroup: null,
      },
    }
    const next =
      panel === 'inbox'
        ? {
            ...opened,
            board: {
              ...opened.board,
              inbox: listing(
                {
                  ...opened.board.inbox,
                  folder: openingFolder(opened.board.inbox),
                  label: null,
                },
                opened.board.inbox.focus,
              ),
            },
          }
        : opened
    const withMenu = withOverlay(next, 'menu', panel === 'menu' || panel === 'settings')
    return {
      model: withMenu,
      commands:
        panel === 'dashboard' && model.panel !== 'dashboard' ? [FocusDashboard.make({})] : [],
    }
  },

  ShopOpened: ({ nodeId, slot, mode }) => {
    const node = model.board.game.nodes.find((entry) => entry.id === nodeId)
    if (!node || (node.type !== 'server' && node.type !== 'database')) return { model }
    const unlocked = partsUnlocked(model.board.game)
    return {
      model: {
        ...model,
        panel: 'shop',
        shopSlot: slot,
        shopFamily: node.family,
        shopMode: unlocked ? (mode ?? 'parts') : 'instance',
        shopQuery: '',
        board: {
          ...model.board,
          selected: nodeId,
          selection: [],
          tradeoff: { _tag: 'Closed' },
        },
      },
    }
  },

  ShopSlotChosen: ({ slot }) => ({ model: { ...model, shopSlot: slot, shopQuery: '' } }),

  ShopFamilyChosen: ({ family }) => ({
    model: { ...model, shopFamily: family, shopQuery: '' },
  }),

  ShopModeChosen: ({ mode }) => ({
    model: {
      ...model,
      shopMode: partsUnlocked(model.board.game) ? mode : 'instance',
      shopQuery: '',
    },
  }),

  SelectInstance: ({ nodeId, family, size }) => {
    const node = model.board.game.nodes.find((entry) => entry.id === nodeId)
    if (!node) return { model }
    if (!partsUnlocked(model.board.game)) {
      const steps = Array.from({ length: Math.abs(size - node.size) }, () =>
        intent('resize', nodeId, size < node.size ? -1 : 1),
      )
      const intents = [
        ...(node.family === family ? [] : [intent('setFamily', nodeId, family)]),
        ...steps,
      ]
      return act(model, 'Selected an instance', intents, {
        undoable: true,
        panel: () => 'shop',
      })
    }
    const plan = presetPlan(model.board.game, node, family, size)
    if (plan === null) return { model }
    const intents = [
      ...(plan.cpu ? [intent('installCpu', nodeId, size)] : []),
      ...(plan.ram ? [intent('installRam', nodeId, family)] : []),
      ...(plan.disk ? [intent('installDisk', nodeId, 'general')] : []),
    ]
    if (intents.length === 0) return { model }
    return act(model, 'Selected an instance', intents, {
      undoable: true,
      panel: () => 'shop',
    })
  },

  ShopQueryChanged: ({ query }) => ({ model: { ...model, shopQuery: query } }),

  ShopSortChosen: ({ sort }) => ({ model: { ...model, shopSort: sort } }),

  InstallCpu: ({ nodeId, size }) =>
    act(model, 'Installed a CPU', intent('installCpu', nodeId, size), {
      undoable: true,
      panel: () => 'shop',
    }),

  InstallRam: ({ nodeId, family }) =>
    act(model, 'Installed a memory kit', intent('installRam', nodeId, family), {
      undoable: true,
      panel: () => 'shop',
    }),

  InstallDisk: ({ nodeId, iops }) =>
    act(model, 'Installed a volume', intent('installDisk', nodeId, iops), {
      undoable: true,
      panel: () => 'shop',
    }),

  ResearchOfferDismissed: () => ({
    model: { ...model, board: { ...model.board, researchOffer: null } },
  }),

  AlertsShown: () => {
    const opened = route(model, Message.PanelOpened({ panel: 'dashboard' }))
    return { model: opened.model, commands: [FocusDashboard.make({ focus: 'alert-rules' })] }
  },

  ResearchShown: ({ id }) => {
    const opened = route(
      { ...model, board: { ...model.board, researchOffer: null } },
      Message.PanelOpened({ panel: 'research' }),
    )
    const focused = route(
      opened.model,
      Message.ResearchChanged({ message: ResearchMessage.Focused({ id }) }),
    )
    return { ...focused, commands: [...(opened.commands ?? []), ...(focused.commands ?? [])] }
  },

  ChurnFixTaken: ({ fix, target }) => {
    const game = model.board.game
    const board = { ...model, panel: 'none' as const }
    if (fix === 'research') return route(model, Message.ResearchShown({ id: target as ResearchId }))
    if (fix === 'node') {
      const node = game.nodes.find((entry) => entry.id === target)
      if (!node) return { model: board }
      return route(board, Message.RevealNode({ nodeId: node.id }))
    }
    const region = target as RegionId
    const shown = route(
      board,
      openRegions(game).includes(region)
        ? Message.RegionPicked({ region })
        : Message.RegionOpened({ region }),
    )
    const empty = !game.nodes.some((node) => node.region === region && node.type !== 'users')
    return has(game, 'infra-as-code') && empty && shown.model.board.region === region
      ? { ...shown, model: { ...shown.model, panel: 'mirror' } }
      : shown
  },

  PanelClosed: () => {
    if (isExited(model.companyPhase)) return leaveExited(model, 'found')
    const next = closePanel(model)
    return { model: next }
  },

  PrefsLoaded: ({ json }) =>
    Option.match(json === null ? Option.none() : parsePrefs(json), {
      onNone: () => ({ model }),
      onSome: (prefs) => ({
        model: {
          ...model,
          prefs,
        },
        commands: [
          ApplySettings.make({
            muted: prefs.muted,
            volume: prefs.volume,
            motion: prefs.motion,
            locale: prefs.locale,
            agentAccess: prefs.agentAccess,
            analytics: prefs.analytics,
            text: prefs.text,
            theme: prefs.theme,
          }),
        ],
      }),
    }),

  /* A language whose copy has not loaded yet loads first, then comes back as
     the same message: the board keys its drawings by locale, so a locale that
     arrived before its copy would keep English labels. */
  PrefsChanged: ({ message }) =>
    message._tag === 'LocaleChosen' && !localeLoaded(message.locale)
      ? { model, commands: [LoadLocale.make({ locale: message.locale })] }
      : foldPrefs(model, message),

  SurveyChanged: ({ message }) => foldSurvey(model, message),

  WindowBlurred: () => {
    const unsaved =
      model.board.game.time !== model.board.clock.savedAt &&
      onBoard(model.route) &&
      !offCompany(model)
    const saved: Model = unsaved
      ? {
          ...model,
          board: {
            ...model.board,
            clock: { ...model.board.clock, savedAt: model.board.game.time, unsavedMs: 0 },
          },
        }
      : model
    const commands = unsaved ? saveCommands(saved, true) : []
    if (!model.prefs.blurPause || roomLive(model) || !onBoard(model.route))
      return { model: saved, commands }
    const next: Model = {
      ...saved,
      board: {
        ...saved.board,
        clock: {
          ...saved.board.clock,
          mode: clockStep(saved.board.clock.mode, { _tag: 'Blurred' }),
        },
      },
    }
    return { model: next, commands }
  },

  WindowFocused: () => {
    if (!clockAway(model)) return { model }
    const next: Model = {
      ...model,
      board: {
        ...model.board,
        clock: {
          ...model.board.clock,
          mode: clockStep(model.board.clock.mode, { _tag: 'Focused' }),
        },
      },
    }
    return { model: next }
  },

  InsightHelpToggled: () => ({
    model: { ...model, board: { ...model.board, insightHelp: !model.board.insightHelp } },
  }),

  InboxChanged: ({ message }) => foldInbox(model, message, route),

  DashboardChanged: ({ message }) => foldDashboard(model, message),

  RuntimePickerChanged: ({ message }) => ({
    model: { ...model, runtimePicker: updateStackPicker(model.runtimePicker, message) },
  }),

  FrameworkPickerChanged: ({ message }) => ({
    model: { ...model, frameworkPicker: updateStackPicker(model.frameworkPicker, message) },
  }),

  MoreMenuChanged: ({ message }) => foldMoreMenu(route)(model, message),

  ToastRaised: ({ message: text, tone }) => withToast(model, text, tone),

  ToastCleared: ({ id }) => ({
    model: model.toast?.id === id ? { ...model, toast: null } : model,
  }),

  Synced: () => ({ model }),
})
