import { Actions, Runway } from '../board-actions.ts'
import { DeleteCompany, WriteFounder, AppendLog, SendRoom, SubmitSurvey } from '../commands.ts'
import { EXITS, RESEARCH } from '@quorum/simulation/catalog'
import { Model, currentFile, roomLive, EMPTY_SURVEY } from '../model.ts'
import { companyIdOf, isExited, step } from '../company-machine.ts'
import { canSubmit, isSending, step as surveyStep } from '../survey-machine.ts'
import { PRE_IPO_STAGE } from '@quorum/simulation/ipo'
import { Result } from 'effect'
import { afterRound } from './session.ts'
import {
  buyPerk,
  chooseVenture,
  recordExit,
  toggleKeep,
  toggleMutator,
} from '@quorum/simulation/founder'
import { changeFounder, listed } from './companies.ts'
import { everyVenture } from '@quorum/simulation/achievements'
import { line } from '../telemetry.ts'
import { money } from '@quorum/ui/game/format'
import { refusalIn } from '../../i18n/refusal.ts'
import { say, withToast, act, achieve, type MessageCases, type UpdateResult } from './shared.ts'
import { solveFlow } from '@quorum/simulation/solve'
import { takeExit } from '@quorum/simulation/exit'
import { clockStep } from '../clock-machine.ts'
import { withoutFile } from '../saves.ts'
import { savesOf, withSaves } from '../saves-machine.ts'

type ExitTag =
  | 'ExitTaken'
  | 'ExitAsked'
  | 'ExitCancelled'
  | 'KeepToggled'
  | 'PerkBought'
  | 'VentureChosen'
  | 'MutatorToggled'
  | 'RoundRaised'
  | 'RoundDeclined'
  | 'BridgeAccepted'
  | 'PostmortemFiled'
  | 'SurveySubmitted'
  | 'SurveySkipped'
  | 'SurveySent'
  | 'SurveyFailed'

const submitSurvey = (model: Model): UpdateResult => {
  if (!canSubmit(model.survey.phase)) return { model }
  const exited = isExited(model.companyPhase) ? model.companyPhase : null
  if (!exited) return withToast(model, say(model).survey.noExit, 'warn')
  const issues = model.survey.issues.trim()
  const likes = model.survey.likes.trim()
  if (issues.length === 0 && likes.length === 0)
    return withToast(model, say(model).survey.empty, 'warn')
  const row = exited.row
  return {
    model: {
      ...model,
      survey: { ...model.survey, phase: surveyStep(model.survey.phase, { _tag: 'Submitted' }) },
    },
    commands: [
      SubmitSurvey.make({
        submission: {
          deviceId: model.founder.deviceId,
          locale: model.prefs.locale,
          exit: {
            exit: row.exit,
            stage: row.stage,
            time: row.time,
            peak: row.peak,
            payout: row.payout,
            legacy: row.legacy,
            venture: row.founding.venture,
            mutators: [...row.founding.mutators],
            perks: row.founding.perks,
          },
          issues,
          likes,
        },
      }),
    ],
  }
}

export const exitHandlers = (model: Model): MessageCases<UpdateResult, ExitTag> => ({
  ExitTaken: ({ exit }) =>
    Result.match(
      takeExit(model.board.game, solveFlow(model.board.game), exit, currentFile(model)?.name ?? ''),
      {
        onFailure: (refusal) => withToast(model, refusalIn(say(model), refusal), 'warn'),
        onSuccess: (result) => {
          const exited = recordExit(model.founder, result)
          const [earned, earnedCommands] = achieve(
            { ...model, founder: exited },
            everyVenture(exited.history.map((row) => row.founding.venture))
              ? ['serial-founder']
              : [],
          )
          const founder = earned.founder
          const removed = savesOf(earned.saves).lastPlayed
          const saves =
            removed === null ? savesOf(earned.saves) : withoutFile(savesOf(earned.saves), removed)
          const phase = step(earned.companyPhase, {
            _tag: 'ExitTaken',
            id: companyIdOf(earned.companyPhase) ?? '',
            row: result.row,
            researched: model.board.game.researched,
          })
          const next: Model = {
            ...earned,
            founder,
            survey: EMPTY_SURVEY,
            companyPhase: phase,
            panel: isExited(phase) ? 'exited' : earned.panel,
            exitConfirm: null,
            saves: withSaves(earned.saves, saves),
            board: {
              ...earned.board,
              selected: null,
              selection: [],
              flow: { _tag: 'Idle' },
              clock: {
                ...earned.board.clock,
                mode: clockStep(earned.board.clock.mode, { _tag: 'Paused' }),
              },
            },
          }
          return {
            model: next,
            commands: [
              ...earnedCommands,
              WriteFounder.make({ founder }),
              ...(removed === null ? [] : [DeleteCompany.make({ id: removed, index: saves })]),
              AppendLog.make({
                entries: [
                  line(model.board.game.time, 'Exited', {
                    exit: EXITS[exit].name,
                    payout: result.row.payout,
                    legacy: result.legacy,
                    era: model.board.game.stage,
                  }),
                ],
              }),
            ],
          }
        },
      },
    ),

  ExitAsked: ({ exit }) => ({ model: { ...model, exitConfirm: exit } }),

  ExitCancelled: () => ({ model: { ...model, exitConfirm: null } }),

  KeepToggled: ({ id }) => changeFounder(model, toggleKeep(model.founder, id)),

  PerkBought: ({ id }) =>
    changeFounder(
      model,
      buyPerk(model.founder, id),
      say(model).toasts.perkBought(say(model).catalog.perks[id].name),
    ),

  VentureChosen: ({ id }) => changeFounder(model, chooseVenture(model.founder, id)),

  MutatorToggled: ({ id }) => changeFounder(model, toggleMutator(model.founder, id)),

  RoundRaised: () => {
    if (roomLive(model))
      return {
        model: { ...model, panel: 'offer' },
        commands: [SendRoom.make({ message: { _tag: 'StartVote', kind: 'fund' } })],
      }
    if (model.board.game.stage !== PRE_IPO_STAGE || !Actions.canRaise(model.board.game))
      return act(model, 'Raised a round', Actions.raise(model.board.game), { panel: afterRound })
    const ipo = listed(model, model.board.game)
    const result = act({ ...model, founder: ipo.founder }, 'Listed', Actions.raise(ipo.game), {
      panel: afterRound,
      note: (game) => [say(model).toasts.listed(game.banked), 'primary'],
    })
    return result.model.board.game === model.board.game
      ? withToast(model, say(model).toasts.ipoFailed, 'warn')
      : {
          ...result,
          commands: [...(result.commands ?? []), WriteFounder.make({ founder: ipo.founder })],
        }
  },

  RoundDeclined: () =>
    roomLive(model)
      ? {
          model: { ...model, panel: 'offer' },
          commands: [SendRoom.make({ message: { _tag: 'StartVote', kind: 'decline' } })],
        }
      : act(model, 'Declined a round', Actions.decline(model.board.game), { panel: afterRound }),

  BridgeAccepted: () => {
    const bridge = model.board.game.bridge
    if (bridge._tag !== 'Offered') return withToast(model, say(model).toasts.noBridge, 'warn')
    const took = act(model, 'Accepted the bridge', Runway.acceptBridge(model.board.game))
    if (took.model.board.game === model.board.game) return took
    return withToast(
      took.model,
      say(model).toasts.bridgeTaken(money(bridge.grant), Math.round(bridge.dilution * 100)),
      'primary',
      took.commands,
    )
  },

  PostmortemFiled: ({ id, take }) => {
    const action = model.board.game.postmortems.find((entry) => entry.id === id)?.action
    return act(model, 'Postmortem', Actions.filePostmortem(model.board.game, id, take), {
      note: () => (take && action ? [`Study queued: ${RESEARCH[action].name}.`, 'primary'] : null),
    })
  },

  SurveySubmitted: () => submitSurvey(model),
  SurveySkipped: () => ({
    model: {
      ...model,
      survey: { ...model.survey, phase: surveyStep(model.survey.phase, { _tag: 'Skipped' }) },
    },
  }),
  SurveySent: () =>
    isExited(model.companyPhase) && isSending(model.survey.phase)
      ? {
          model: {
            ...model,
            survey: { ...model.survey, phase: surveyStep(model.survey.phase, { _tag: 'Sent' }) },
          },
        }
      : { model },
  SurveyFailed: ({ message, offline }) =>
    isExited(model.companyPhase) && isSending(model.survey.phase)
      ? {
          model: {
            ...model,
            survey: {
              ...model.survey,
              phase: surveyStep(model.survey.phase, {
                _tag: 'Failed',
                note: offline ? say(model).survey.offline : message,
              }),
            },
          },
        }
      : { model },
})
