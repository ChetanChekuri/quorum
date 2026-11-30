import { Prefs } from './prefs-schema.ts'
export { Motion, Prefs, TextSize, Theme, TradeoffKind } from './prefs-schema.ts'
import { MailMessage, Snippet } from './mail-text.ts'
import { TradeoffOption } from '@quorum/ui/game/tradeoff'
import { Effect, Schema } from 'effect'
import * as Drag from './drag.ts'
import * as MenuControl from './menu.ts'
import {
  DOCK_GROUPS,
  EXIT_IDS,
  REQUEST_KINDS,
  RESEARCH_TRACKS,
  type DockGroup,
} from '@quorum/simulation/catalog'
import type { Ledger } from '@quorum/simulation/ledger'
import { solveFlow } from '@quorum/simulation/solve'
import { exitOffers } from '@quorum/simulation/exit'
import { Founder } from '@quorum/simulation/founder'
import { Playbook } from '@quorum/simulation/playbook'
import { Boot } from './boot-machine.ts'
import { BoardSurface } from './board-surface-machine.ts'
import { PwaInstall } from './pwa-machine.ts'
import { Reveal } from './machine-state.ts'
export { Delta, Figures, PreviewFigures, Reveal } from './machine-state.ts'
import { CompanyPhase, companyIdOf, isExited, isPlaying } from './company-machine.ts'
import { SurveyPhase } from './survey-machine.ts'
import { TradeoffState } from './tradeoff-machine.ts'
import { ClockMode, away as clockAwayOf, paused as clockPausedOf } from './clock-machine.ts'
import { RoomPhase, inRoom } from './room-machine.ts'
import { Seat } from '@quorum/simulation/room'
import { RoomVote } from '@quorum/simulation/vote-machine'
import { ChangeState } from './change-machine.ts'
import { ConfirmDelete } from './confirm-delete-machine.ts'
import { DisclosureFlow } from './disclosure-machine.ts'
import { BoardFlow } from './board-machine.ts'
import { MailPhase } from './mail-machine.ts'
import { SENDER_KINDS } from './copy/senders.ts'
import { SandboxId, SandboxRun, Session } from './session-machine.ts'
import { History } from './history.ts'
import { NodeSample } from './node-metrics.ts'
import { StackPicker } from './stack-picker.ts'
import { AppRoute, MENU_PAGES } from './route.ts'
import { LogoId } from './logos.ts'
import { fileOf } from './saves.ts'
import { SavesState, savesOf } from './saves-machine.ts'
import {
  type ComponentId,
  FamilyId,
  FrameworkId,
  RequestKind,
  RuntimeId,
  Game,
  GameLink,
  GameNode,
  ResearchId,
  RegionId,
} from '@quorum/simulation/state'

export const Panel = Schema.Literals([
  'none',
  'room',
  'research',
  'team',
  'exit',
  'exited',
  'playbooks',
  'help',
  'offer',
  'era',
  'end',
  'dev',
  'passed',
  'challenge',
  'menu',
  'settings',
  'inbox',
  'dashboard',
  'churn',
  'mirror',
  'cost',
  'vitals',
  'shop',
])
export type Panel = typeof Panel.Type

export const ShopSlot = Schema.Literals(['cpu', 'ram', 'disk'])
export type ShopSlot = typeof ShopSlot.Type

export const ShopMode = Schema.Literals(['instance', 'parts'])
export type ShopMode = typeof ShopMode.Type

export const ShopSort = Schema.Literals(['recommended', 'price-asc', 'price-desc', 'capacity'])
export type ShopSort = typeof ShopSort.Type

export const BuildGroupKey = Schema.Literals(
  DOCK_GROUPS.map((group) => group.key) as [DockGroup, ...Array<DockGroup>],
)

export const Menu = Schema.Literals(['main', ...MENU_PAGES])
export type Menu = typeof Menu.Type

export { SandboxId, SandboxRun } from './session-machine.ts'

export const SandboxStore = Schema.Struct({
  passed: Schema.Array(SandboxId),
  free: Schema.NullOr(Game),
})
export type SandboxStore = typeof SandboxStore.Type

export const Survey = Schema.Struct({
  issues: Schema.String,
  likes: Schema.String,
  phase: SurveyPhase,
})
export type Survey = typeof Survey.Type

export const EMPTY_SURVEY: Survey = {
  issues: '',
  likes: '',
  phase: { _tag: 'Open' },
}

import { ChallengeRun } from './challenge-machine.ts'
export {
  ChallengeRun,
  type ChallengeResultRun,
  type ChallengeRunningRun,
} from './challenge-machine.ts'

export const Tone = Schema.Literals(['plain', 'ok', 'warn', 'danger', 'primary'])
export type Tone = typeof Tone.Type

export const Toast = Schema.Struct({
  id: Schema.Finite,
  message: Schema.String,
  tone: Tone,
  count: Schema.Finite,
})
export type Toast = typeof Toast.Type

const MailEntry = Schema.Struct({
  time: Schema.Finite,
  text: Schema.String,
  message: Schema.optionalKey(MailMessage),
  closing: Schema.optionalKey(Snippet),
})

const MailAction = Schema.Struct({ id: Schema.String, label: Schema.String })

const MAIL_FIELDS = {
  id: Schema.Finite,
  key: Schema.String,
  sender: Schema.String,
  subject: Schema.String,
  message: Schema.optionalKey(MailMessage),
  time: Schema.Finite,
  entries: Schema.Array(MailEntry),
  actions: Schema.Array(MailAction),
  read: Schema.Boolean,
  trashed: Schema.Boolean,
  spam: Schema.Boolean,
} as const

export const Mail = Schema.Struct({ ...MAIL_FIELDS, phase: MailPhase })
export type Mail = typeof Mail.Type

export const Folder = Schema.Literals(['action', 'fyi', 'spam', 'trash'])
export type Folder = typeof Folder.Type

export const MailLabel = Schema.Literals(SENDER_KINDS)
export type MailLabel = typeof MailLabel.Type

export { TradeoffOption }

const RevealCue = Schema.Struct({ key: Reveal, left: Schema.Finite })
export type RevealCue = typeof RevealCue.Type

const Palette = Schema.Struct({
  open: Schema.Boolean,
  query: Schema.String,
  active: Schema.NullOr(Schema.String),
})
export type Palette = typeof Palette.Type

export const EMPTY_PALETTE: Palette = { open: false, query: '', active: null }

export const Undo = Schema.Struct({
  label: Schema.String,
  nodes: Schema.Array(GameNode),
  links: Schema.Array(GameLink),
  nextId: Schema.Finite,
  cash: Schema.Finite,
  at: Schema.Finite,
})
export type Undo = typeof Undo.Type

export const ANNOTATION_GROUPS = ['design', 'deploys', 'incidents', 'company', 'research'] as const
export const AnnotationGroup = Schema.Literals(ANNOTATION_GROUPS)
export type AnnotationGroup = typeof AnnotationGroup.Type

export const Dashboard = Schema.Struct({
  history: History,
  range: Schema.Finite,
  hover: Schema.NullOr(Schema.Finite),
  postmortem: Schema.NullOr(Schema.Finite),
  groups: Schema.Array(AnnotationGroup),
  compare: Schema.Boolean,
  table: Schema.Boolean,
  kind: Schema.NullOr(Schema.Literals(REQUEST_KINDS)),
  service: Schema.NullOr(Schema.String).pipe(Schema.withDecodingDefaultKey(Effect.succeed(null))),
  region: Schema.NullOr(RegionId),
})
export type Dashboard = typeof Dashboard.Type

export const MailMute = Schema.Struct({ sender: Schema.String, until: Schema.Finite })
export type MailMute = typeof MailMute.Type

export const Inbox = Schema.Struct({
  mail: Schema.Array(Mail),
  focus: Schema.NullOr(Schema.Finite),
  peek: Schema.NullOr(Schema.Finite),
  bucket: Schema.Finite,
  sample: Schema.String,
  folder: Folder,
  label: Schema.NullOr(MailLabel),
  mutes: Schema.Array(MailMute),
  filter: Schema.Boolean.pipe(Schema.withDecodingDefaultKey(Effect.succeed(true))),
})
export type Inbox = typeof Inbox.Type

const ServiceDraft = Schema.Struct({
  name: Schema.String,
  kinds: Schema.Array(RequestKind),
  target: Schema.String,
  buildIn: Schema.NullOr(Schema.String),
  runtime: Schema.NullOr(RuntimeId).pipe(Schema.withDecodingDefaultKey(Effect.succeed(null))),
  framework: FrameworkId.pipe(Schema.withDecodingDefaultKey(Effect.succeed('none' as const))),
})
export type ServiceDraft = typeof ServiceDraft.Type

export const RenameTarget = Schema.Literals(['team', 'service'])
export type RenameTarget = typeof RenameTarget.Type

const RenameDraft = Schema.Struct({
  target: RenameTarget,
  id: Schema.String,
  draft: Schema.String,
})
export type RenameDraft = typeof RenameDraft.Type

export const Team = Schema.Struct({
  drag: Drag.DragModel,
  service: ServiceDraft,
  rename: Schema.NullOr(RenameDraft),
})
export type Team = typeof Team.Type

export const ResearchTrackId = Schema.Literals(RESEARCH_TRACKS.map((track) => track.key))

export const Research = Schema.Struct({
  focus: Schema.NullOr(ResearchId),
  /* The track the tree shows. Without one, it shows the focused item's track. */
  track: Schema.NullOr(ResearchTrackId),
  query: Schema.String,
  /* A phone shows the detail sheet in full only when the player asks. */
  detailOpen: Schema.Boolean,
  /* The detail sheet shows the focused item. Pressing that item again closes it. */
  sheetOpen: Schema.Boolean,
  /* The Insight pools show in a popover under the Research header. */
  poolsOpen: Schema.Boolean,
  drag: Drag.DragModel,
  sheetWidth: Schema.Finite,
  sideWidth: Schema.Finite,
})
export type Research = typeof Research.Type

const Clock = Schema.Struct({
  speed: Schema.Finite,
  mode: ClockMode,
  carry: Schema.Finite,
  savedAt: Schema.Finite,
  unsavedMs: Schema.Finite,
  sampledAt: Schema.Finite,
})
export type Clock = typeof Clock.Type

export const WhatIfRow = Schema.Struct({
  change: Schema.Literals(['larger', 'retries-off']),
  target: Schema.String,
  before: Schema.Finite,
  after: Schema.Finite,
})
export type WhatIfRow = typeof WhatIfRow.Type

export const Board = Schema.Struct({
  game: Game,
  session: Session,
  surface: BoardSurface,
  region: RegionId,
  selected: Schema.NullOr(Schema.String),
  selection: Schema.Array(Schema.String),
  flow: BoardFlow,
  clipboard: Schema.NullOr(Playbook),
  buildGroup: Schema.NullOr(BuildGroupKey),
  team: Team,
  research: Research,
  insightHelp: Schema.Boolean,
  clock: Clock,
  change: ChangeState,
  tradeoff: TradeoffState,
  disclosure: DisclosureFlow,
  undo: Schema.Array(Undo),
  redo: Schema.Array(Undo),
  whatIfsAt: Schema.Finite,
  screenshot: Schema.Boolean,
  whatIfs: Schema.NullOr(
    Schema.Struct({
      nodeId: Schema.String,
      at: Schema.Finite,
      rows: Schema.Array(WhatIfRow),
    }),
  ),
  nodeHistory: Schema.Record(Schema.String, Schema.Array(NodeSample)),
  nodeSample: Schema.NullOr(Schema.Struct({ nodeId: Schema.String, time: Schema.Finite })),
  inbox: Inbox,
  dashboard: Dashboard,
  alertQuiet: Schema.Array(Schema.Literals(['errors', 'latency', 'saturation', 'queue', 'budget'])),
  researchOffer: Schema.NullOr(Schema.Struct({ id: ResearchId, what: Schema.String })),
  lastGoal: Schema.String,
  lastBottleneck: Schema.String,
})
export type Board = typeof Board.Type

export const boardSandbox = (board: Board): SandboxRun | null =>
  board.session._tag === 'Sandbox' ? board.session.run : null

export const boardChallenge = (board: Board): ChallengeRun | null =>
  board.session._tag === 'Challenge' ? board.session.run : null

export const Room = Schema.Struct({
  phase: RoomPhase,
  seats: Schema.Array(Seat),
  speed: Schema.Finite,
  vote: RoomVote,
  seq: Schema.Finite,
  name: Schema.String,
  draft: Schema.String,
})
export type Room = typeof Room.Type

export const EMPTY_ROOM: Room = {
  phase: { _tag: 'Idle' },
  seats: [],
  speed: 1,
  vote: { _tag: 'Idle' },
  seq: 1,
  name: '',
  draft: '',
}

export const roomLive = (model: Model): boolean => inRoom(model.room.phase)

export const onlineFileOf = (model: Model, code: string) =>
  savesOf(model.saves).companies.find((file) => file.online?.code === code) ?? null

export const roomCode = (model: Model): string | null =>
  RoomPhase.guards.Idle(model.room.phase) ? null : model.room.phase.code

export const roomOwner = (model: Model): boolean =>
  RoomPhase.guards.Online(model.room.phase) && model.room.phase.owner

export const SettingsSection = Schema.Literals(['sound', 'play', 'display', 'privacy', 'save'])
export type SettingsSection = typeof SettingsSection.Type

/* The founding form asks one question per step, so each choice gets the screen. */
export const FoundStep = Schema.Literals(['company', 'venture', 'mutators'])
export type FoundStep = typeof FoundStep.Type

export const Pwa = Schema.Struct({
  install: PwaInstall,
  online: Schema.Boolean,
  updated: Schema.Boolean,
})
export type Pwa = typeof Pwa.Type

export const Model = Schema.Struct({
  route: AppRoute,
  boot: Boot,
  panel: Panel,
  shopSlot: ShopSlot.pipe(Schema.withDecodingDefaultKey(Effect.succeed('cpu' as const))),
  shopFamily: FamilyId.pipe(Schema.withDecodingDefaultKey(Effect.succeed('general' as const))),
  shopMode: ShopMode.pipe(Schema.withDecodingDefaultKey(Effect.succeed('instance' as const))),
  shopQuery: Schema.String.pipe(Schema.withDecodingDefaultKey(Effect.succeed(''))),
  shopSort: ShopSort.pipe(Schema.withDecodingDefaultKey(Effect.succeed('recommended' as const))),
  palette: Palette,
  toast: Schema.NullOr(Toast),
  toastSeq: Schema.Finite,
  board: Board,
  room: Room,
  parkedCompany: Schema.NullOr(Board),
  companyPhase: CompanyPhase,
  saves: SavesState,
  draft: Schema.Struct({ name: Schema.String, logo: LogoId }),
  foundStep: FoundStep,
  saveFocus: Schema.NullOr(Schema.String),
  saveConfirm: ConfirmDelete,
  exitConfirm: Schema.NullOr(Schema.Literals(EXIT_IDS)),
  founder: Founder,
  survey: Survey,
  passed: Schema.Array(SandboxId),
  freeBoard: Schema.NullOr(Game),
  today: Schema.String,
  prefs: Prefs,
  pwa: Pwa,
  settingsSection: SettingsSection,
  /* Whether the menu tree has the section open as its own column. */
  settingsOpen: Schema.Boolean,
  runtimePicker: StackPicker,
  frameworkPicker: StackPicker,
  moreMenu: MenuControl.MenuModel,
})
export type Model = typeof Model.Type

export const ledgerOf = (model: Model): Ledger => {
  const flow = solveFlow(model.board.game)
  const known = ledgers.get(flow)
  if (known) return known
  const ledger = { ...flow, bottleneck: null }
  ledgers.set(flow, ledger)
  return ledger
}

const ledgers = new WeakMap<Ledger, Ledger>()

export const currentFile = (model: Model) =>
  fileOf(savesOf(model.saves), companyIdOf(model.companyPhase))

export const playingId = (model: Model): string | null =>
  isPlaying(model.companyPhase) ? model.companyPhase.id : null

export const hasCompany = (model: Model): boolean =>
  playingId(model) !== null && currentFile(model) !== null

export const offCompany = (model: Model): boolean => model.board.session._tag !== 'Company'

/** A Sandbox always has Easy mode's clock: pause and every speed, whatever the preference says. */
export const easyMode = (model: Model): boolean =>
  model.prefs.easyMode || model.board.session._tag === 'Sandbox'

export const parkedCompanyOf = (model: Model): Board | null =>
  offCompany(model) && isPlaying(model.companyPhase) ? model.parkedCompany : null

export const exitLegacy = (model: Model): number | null => {
  if (offCompany(model) || isExited(model.companyPhase)) return null
  const offers = exitOffers(model.board.game, ledgerOf(model))
  return offers.length === 0 ? null : Math.max(...offers.map((offer) => offer.legacy))
}

export const halted = (model: Model): boolean =>
  !roomLive(model) && clockPausedOf(model.board.clock.mode)

export const clockPaused = (model: Model): boolean =>
  !roomLive(model) && clockPausedOf(model.board.clock.mode)

export const clockAway = (model: Model): boolean => clockAwayOf(model.board.clock.mode)

export const stampedPlaybook = (model: Model): Playbook | null => {
  const flow = model.board.flow
  if (flow._tag !== 'Stamping') return null
  return flow.source === 'clipboard'
    ? model.board.clipboard
    : (model.founder.playbooks[flow.source] ?? null)
}

export const placingOf = (model: Model): ComponentId | null =>
  model.board.flow._tag === 'Placing' ? model.board.flow.type : null

export const linkFromOf = (board: Board): string | null =>
  board.flow._tag === 'Linking' ? board.flow.from : null

export const confirmSellOf = (board: Board): ReadonlyArray<string> | null =>
  board.flow._tag === 'ConfirmingSell' ? board.flow.ids : null
