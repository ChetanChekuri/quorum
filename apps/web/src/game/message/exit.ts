import { EXIT_IDS, PERK_IDS } from '@quorum/simulation/catalog'
import { MutatorId, ResearchId, VentureId } from '@quorum/simulation/state'
import { Schema } from 'effect'

export const exitCases = {
  ExitTaken: { exit: Schema.Literals(EXIT_IDS) },
  ExitAsked: { exit: Schema.Literals(EXIT_IDS) },
  ExitCancelled: {},
  KeepToggled: { id: ResearchId },
  PerkBought: { id: Schema.Literals(PERK_IDS) },
  VentureChosen: { id: VentureId },
  MutatorToggled: { id: MutatorId },
  RoundRaised: {},
  RoundDeclined: {},
  BridgeAccepted: {},
  PostmortemFiled: { id: Schema.Finite, take: Schema.Boolean },

  SurveySubmitted: {},
  SurveySkipped: {},
  SurveySent: {},
  SurveyFailed: { message: Schema.String, offline: Schema.Boolean },
}
