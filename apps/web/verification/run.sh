#!/usr/bin/env bash
# Checks the web state machines with everystate. Prints each result. Exits 1 when a rule breaks.
set -uo pipefail

here="$(cd "$(dirname "$0")" && pwd)"
failed=0

for model in clock/ClockOverlay room/RoomClient board/BoardSurface room-lifecycle/RoomLifecycle vote/RoomVote study/StudyQueue agent-sync/AgentSync company/CompanyPhase clock-reasons/ClockReasons; do
  echo "=== ${model##*/}"
  pnpm --silent exec everystate -config "$here/$model.cfg" "$here/$model.tla" || failed=1
done

# RoomServer is the largest model, so it uses every core.
echo "=== RoomServer"
pnpm --silent exec everystate -workers auto -config "$here/room-server/RoomServer.cfg" "$here/room-server/RoomServer.tla" || failed=1
exit "$failed"
