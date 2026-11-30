import {
  BOT_SURGE,
  DDOS_MAGNITUDE,
  STUFFING_MAGNITUDE,
  CREDENTIAL_PROTECTION_BLOCK,
  DEADLINE_SURGE,
  KIND_SURGE,
  DIURNAL_AMPLITUDE,
  REQUEST_KINDS,
  RPS_PER_USER,
  WEEKEND_FACTOR,
  type RequestKind,
} from './catalog.ts'
import { ventureOf } from './founding.ts'
import { calendarMinute, cosTurns, saleOf } from './calendar.ts'
import { mixOf } from './features.ts'
import { has } from './lookups.ts'
import { regional, regionalCycle, userSharesOf } from './regions.ts'
import { type Game } from './state.ts'
import { activeIncident } from './state.ts'

export const diurnal = (time: number): number => {
  const minute = calendarMinute(time) % 1440
  return 1 + DIURNAL_AMPLITUDE * cosTurns((minute - 20 * 60) / 1440)
}

export const weekly = (time: number): number => {
  const day = Math.floor(calendarMinute(time) / 1440) % 7
  return day >= 5 ? WEEKEND_FACTOR : 1
}

export const ventureDiurnal = (game: Game): number => {
  const venture = ventureOf(game)
  const minute = calendarMinute(game.time) % 1440
  return 1 + venture.amplitude * cosTurns((minute - venture.peak * 60) / 1440)
}

export const ventureWeekly = (game: Game): number => {
  const venture = ventureOf(game)
  const day = Math.floor(calendarMinute(game.time) / 1440) % 7
  return day >= 5 ? venture.weekend : 1
}

export const demandOf = (game: Game): Partial<Record<RequestKind, number>> => {
  const mix = mixOf(game)
  const incident = activeIncident(game)
  const spike = incident?.kind === 'spike' ? incident.magnitude : 1
  const deadline = incident?.kind === 'deadline-day' ? DEADLINE_SURGE : 1
  const surge = incident ? KIND_SURGE[incident.kind] : undefined
  const cycle = game.sandbox
    ? game.scenario?.daily && regional(game)
      ? regionalCycle(game.time, userSharesOf(game))
      : 1
    : regional(game)
      ? regionalCycle(game.time, userSharesOf(game)) * ventureWeekly(game)
      : ventureDiurnal(game) * ventureWeekly(game)
  const total = game.users * RPS_PER_USER * cycle * spike * deadline
  const sale = game.sandbox ? null : ventureOf(game).constraint.sale
  const selling = sale !== null && saleOf(game.time, sale).on ? sale : null
  const demand: Partial<Record<RequestKind, number>> = {}
  for (const kind of REQUEST_KINDS) {
    const share = mix[kind] ?? 0
    if (share > 0)
      demand[kind] =
        total *
        share *
        (surge?.[0] === kind ? surge[1] : 1) *
        (selling?.kind === kind ? selling.lift : 1)
  }
  const stuffing = has(game, 'credential-protection') ? CREDENTIAL_PROTECTION_BLOCK : 1
  const attack =
    incident?.kind === 'bot-surge'
      ? total * BOT_SURGE
      : incident?.kind === 'ddos'
        ? total * DDOS_MAGNITUDE
        : incident?.kind === 'stuffing'
          ? total * (mix.login ?? 0.04) * STUFFING_MAGNITUDE * stuffing
          : 0
  if (attack > 0) demand.bot = (demand.bot ?? 0) + attack
  return demand
}

export const forecastPeakOf = (game: Game, demand: number): number => {
  if (demand <= 0 || regional(game) || (game.sandbox && !game.scenario?.daily)) return demand
  const now = ventureDiurnal(game) * ventureWeekly(game)
  const peak = (1 + DIURNAL_AMPLITUDE) * ventureWeekly(game)
  return now > 0 ? demand * (peak / now) : demand
}
