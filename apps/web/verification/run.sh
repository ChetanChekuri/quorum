#!/usr/bin/env bash
# Checks the web state machines with everystate. Prints each result. Exits 1 when a rule breaks.
set -uo pipefail

here="$(cd "$(dirname "$0")" && pwd)"
failed=0

for model in clock/ClockOverlay room/RoomClient board/BoardSurface room-lifecycle/RoomLifecycle vote/RoomVote study/StudyQueue; do
  echo "=== ${model##*/}"
  pnpm --silent exec everystate -config "$here/$model.cfg" "$here/$model.tla" || failed=1
done
exit "$failed"
