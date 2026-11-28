import { Result } from 'effect'
import * as Actions from '@quorum/simulation/actions'
import { previewOf, whatIfsOf, type Preview, type WhatIf } from '@quorum/simulation/preview'
import { bottleneckOf } from '@quorum/simulation/solve'
import type { Game } from '@quorum/simulation/state'
import { nodeServiceOf } from '@quorum/simulation/team'
import type { TradeoffOption } from '../game/tradeoff.ts'
import { routeLinks, type RoutedLink, type RoutedNode, type Wire } from './routing.ts'

export const optionAction = (
  game: Game,
  nodeId: string,
  option: TradeoffOption,
): Actions.Action => {
  switch (option.kind) {
    case 'runtime':
      return Actions.setRuntime(game, nodeId, option.id)
    case 'framework':
      return Actions.setFramework(game, nodeId, option.id)
    case 'family':
      return Actions.setFamily(game, nodeId, option.id)
    case 'service':
      // The finished rewrite: every App Server of the Service on the new language.
      return game.nodes
        .filter(
          (node) => node.type === 'server' && nodeServiceOf(game, node)?.id === option.service,
        )
        .reduce<Actions.Action>(
          (next, node) =>
            Result.flatMap(next, (ghost) => Actions.setRuntime(ghost, node.id, option.id)),
          Result.succeed(game),
        )
  }
}

export type Jobs = {
  preview: {
    input: Readonly<{ game: Game; nodeId: string; option: TradeoffOption }>
    output: Preview | null
  }
  route: {
    input: Readonly<{ nodes: ReadonlyArray<RoutedNode>; links: ReadonlyArray<RoutedLink> }>
    output: Map<string, Wire>
  }
  bottleneck: { input: Readonly<{ game: Game }>; output: string | null }
  whatIf: {
    input: Readonly<{ game: Game; nodeId: string }>
    output: ReadonlyArray<WhatIf>
  }
}

export type Channel = keyof Jobs

export const JOBS: { [C in Channel]: (input: Jobs[C]['input']) => Jobs[C]['output'] } = {
  preview: ({ game, nodeId, option }) =>
    Result.match(
      previewOf(game, `${nodeId}:${option.kind}:${option.id}`, (ghost) =>
        optionAction(ghost, nodeId, option),
      ),
      { onSuccess: (preview) => preview, onFailure: () => null },
    ),
  route: ({ nodes, links }) => routeLinks(nodes, links),
  bottleneck: ({ game }) => bottleneckOf(game),
  whatIf: ({ game, nodeId }) => whatIfsOf(game, nodeId),
}

export const PRIORITY: ReadonlyArray<Channel> = ['route', 'preview', 'bottleneck', 'whatIf']
