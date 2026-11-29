#!/usr/bin/env bash
# Checks every TLA+ model in this folder with everystate. Prints each result. Exits 1 when a rule breaks.
set -uo pipefail

here="$(cd "$(dirname "$0")" && pwd)"
failed=0

for model in runway/Runway node-life/NodeLife incident/Incident quarter/Quarter drill/Drill era-round/EraRound era-card/EraCard exit-file/ExitFile iac/Iac work-block/WorkBlock gesture/Gesture data-move/DataMove mirror/Mirror migration/Migration; do
  echo "=== ${model##*/}"
  pnpm --silent exec everystate -config "$here/$model.cfg" "$here/$model.tla" || failed=1
done
exit "$failed"
