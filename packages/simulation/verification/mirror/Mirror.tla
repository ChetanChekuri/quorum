------------------------------ MODULE Mirror ------------------------------
(* One Mirror (packages/simulation/src/mirror.ts) and its `sync` machine
   (packages/simulation/src/mirror-machine.ts: `Applying { readyAt } | InSync | Drifted { since }`)
   with one Node it manages, on Terraform (`refreshOnPlan`, so every Apply is `Applying` for
   `REFRESH_TIME_MINUTES` and no change is hidden from a plan). The tool and the switch rules are
   in Iac.tla. Drift is not a stored fact: `driftOf` recomputes it from the Nodes, and `sync` is
   only the clock `advanceMirrors` keeps for it.

   `HandEdit` is the player changing a Mirror's Node (a managed field), `DesignEdit` the source
   region's design moving on (`drift.behind`), `Sell` is `actions.ts sell` on the Mirror's Node,
   `SetMode` is `setSyncMode`. `Tick` is one step of the clock followed by `advanceMirrors`: an
   Applying Mirror lands once `time >= readyAt` and goes no further (`continue`); a Mirror with a
   sync mode and drift becomes `Drifted { since }` (kept while drift lasts), loses `Drifted` when
   drift is gone, and starts an Apply once `time >= since + syncDelay(mode)`. `Apply` is
   `applyMirror` (`applyRefusal` refuses an Applying Mirror), both it and `Tick` ending in
   `write`: the plan is read now, the create is billed now (`applyCost`), the design change is
   in the plan (`behind` clears) and the Mirror becomes Applying. `Land` is `land`: it writes the
   plan over the live Node, so a hand edit is overwritten, a Node that is gone is created again,
   and it sets InSync. A design change after `write` is not in the plan and stays `behind`.

   `sell` refuses a Node while its Mirror applies (`SellWhileApplying` = "refused"); otherwise
   `LandIsBilled` fails: a Node sold while its Mirror applies comes back unbilled when the Apply
   lands.

   Delays: SYNC_POLL = 1, STAGE_WAIT = 2, refresh = 2 (the code's values are larger).

   Constants, each a guard of the code when it has its code value:
   - `SellWhileApplying` = "refused" is the code: `sell` refuses a Node its Mirror is applying
     ("An Apply is landing."). "allowed" lets the Sell through.
   - `SkipApplying` = "yes" is the code: `advanceMirrors` ends an Applying Mirror's turn.
     "no" lets the drift scan run on it.
   - `LandWait` = "ready" is the code: land when `time >= readyAt`. "none" lands at once.
   - `KeepSince` = "yes" is the code: `since` stays while Drifted. "no" restarts it each tick.
   - `AutoWait` = "since" is the code: an automatic Apply waits `syncDelay` from `since`. "none"
     drops the wait. *)
EXTENDS Naturals

CONSTANTS SellWhileApplying, SkipApplying, LandWait, KeepSince, AutoWait

PollDelay == 1
StageDelay == 2
RefreshWait == 2
MaxTime == 5

VARIABLES sync, since, readyAt, time, mode, nodeLive, hand, behind, paid, created, sold, applies
vars == <<sync, since, readyAt, time, mode, nodeLive, hand, behind, paid, created, sold, applies>>

Modes == {"none", "all", "staged"}

Init ==
  /\ sync = "InSync"
  /\ since = 0
  /\ readyAt = 0
  /\ time = 0
  /\ mode = "none"
  /\ nodeLive = TRUE
  /\ hand = FALSE
  /\ behind = FALSE
  /\ paid = 0
  /\ created = 0
  /\ sold = 0
  /\ applies = 0

\* mirror.ts `driftOf`: a hand edit, a design change, or a Node that is gone.
Drift == hand \/ behind \/ ~nodeLive

\* mirror.ts `syncDelay`.
Delay(m) == IF m = "staged" THEN StageDelay ELSE PollDelay

\* The player edits a managed field on the Mirror's Node.
HandEdit ==
  /\ nodeLive /\ ~hand
  /\ hand' = TRUE
  /\ UNCHANGED <<sync, since, readyAt, time, mode, nodeLive, behind, paid, created, sold, applies>>

\* The source region's design changes.
DesignEdit ==
  /\ ~behind
  /\ behind' = TRUE
  /\ UNCHANGED <<sync, since, readyAt, time, mode, nodeLive, hand, paid, created, sold, applies>>

\* actions.ts `sell` on the Mirror's Node.
Sell ==
  /\ nodeLive
  /\ (SellWhileApplying = "allowed" \/ sync # "Applying")
  /\ sold < 2
  /\ nodeLive' = FALSE
  /\ hand' = FALSE
  /\ sold' = sold + 1
  /\ UNCHANGED <<sync, since, readyAt, time, mode, behind, paid, created, applies>>

\* mirror.ts `setSyncMode`: changes `iac.sync` only, in any Mirror state.
SetMode(m) ==
  /\ mode' = m
  /\ UNCHANGED <<sync, since, readyAt, time, nodeLive, hand, behind, paid, created, sold, applies>>

\* mirror.ts `write`: the create is billed now, the design change is in the plan.
Write(t) ==
  /\ sync' = "Applying"
  /\ readyAt' = t + RefreshWait
  /\ paid' = paid + (IF nodeLive THEN 0 ELSE 1)
  /\ behind' = FALSE
  /\ applies' = applies + 1

\* mirror.ts `applyMirror` (via `applyRefusal`).
Apply ==
  /\ sync # "Applying"
  /\ applies < 2
  /\ Write(time)
  /\ UNCHANGED <<since, time, mode, nodeLive, hand, created, sold>>

\* mirror.ts `land`: the plan overwrites the Node, or creates it when it is gone.
Land(t) ==
  /\ sync' = "InSync"
  /\ nodeLive' = TRUE
  /\ hand' = FALSE
  /\ created' = created + (IF nodeLive THEN 0 ELSE 1)
  /\ time' = t
  /\ UNCHANGED <<since, readyAt, mode, behind, paid, sold, applies>>

\* The clock moves, then mirror.ts `advanceMirrors` runs for the Mirror.
Tick ==
  /\ time < MaxTime
  /\ LET t == time + 1
         ready == t >= readyAt \/ LandWait = "none"
     IN \/ /\ sync = "Applying" /\ ready
           /\ Land(t)
        \/ /\ sync = "Applying" /\ ~ready /\ SkipApplying = "yes"
           /\ time' = t
           /\ UNCHANGED <<sync, since, readyAt, mode, nodeLive, hand, behind, paid, created, sold, applies>>
        \/ /\ (sync # "Applying" \/ (SkipApplying = "no" /\ ~ready))
           /\ time' = t
           /\ \/ \* no sync mode: nothing to do
                 /\ mode = "none"
                 /\ UNCHANGED <<sync, since, readyAt, nodeLive, hand, behind, paid, created, sold, applies, mode>>
              \/ \* drift is gone: Drifted goes back to InSync
                 /\ mode # "none" /\ ~Drift
                 /\ sync' = IF sync = "Drifted" THEN "InSync" ELSE sync
                 /\ UNCHANGED <<since, readyAt, nodeLive, hand, behind, paid, created, sold, applies, mode>>
              \/ \* drift, not yet time: Drifted since the first tick that saw it
                 /\ mode # "none" /\ Drift
                 /\ LET first == IF sync = "Drifted" /\ KeepSince = "yes" THEN since ELSE t
                    IN /\ sync' = "Drifted"
                       /\ since' = first
                       /\ AutoWait = "since" => t < first + Delay(mode)
                       /\ UNCHANGED <<readyAt, nodeLive, hand, behind, paid, created, sold, applies, mode>>
              \/ \* drift, time is up: write
                 /\ mode # "none" /\ Drift
                 /\ applies < 2
                 /\ LET first == IF sync = "Drifted" /\ KeepSince = "yes" THEN since ELSE t
                    IN AutoWait = "none" \/ t >= first + Delay(mode)
                 /\ time' = t
                 /\ Write(t)
                 /\ UNCHANGED <<since, nodeLive, hand, created, sold, mode>>

Next == HandEdit \/ DesignEdit \/ Sell \/ (\E m \in Modes : SetMode(m)) \/ Apply \/ Tick
Spec == Init /\ [][Next]_vars

Bounded == sold <= 2 /\ applies <= 2

TypeOK ==
  /\ sync \in {"InSync", "Drifted", "Applying"}
  /\ mode \in Modes
  /\ time \in 0..MaxTime
  /\ nodeLive \in BOOLEAN /\ hand \in BOOLEAN /\ behind \in BOOLEAN

\* ---- Rules ----
\* Landing never creates a Node no Apply billed: every create `land` makes was paid for in `write`.
LandIsBilled == created <= paid
\* An Applying Mirror leaves Applying only by landing, and only once `readyAt` has passed,
\* whatever the sync mode and whatever drifted meanwhile.
ApplyingOnlyLands == [][ (sync = "Applying" /\ sync' # "Applying") =>
  (sync' = "InSync" /\ time' >= readyAt) ]_vars
\* ... and it lands on the first tick that reaches `readyAt`.
ApplyingLandsWhenReady == [][ (sync = "Applying" /\ time' >= readyAt /\ time' > time) =>
  sync' # "Applying" ]_vars
\* After a tick with a sync mode, drift never sits unnoticed in InSync.
TickNoticesDrift == [][ (time' > time /\ sync # "Applying" /\ mode # "none" /\ Drift') =>
  sync' \in {"Drifted", "Applying"} ]_vars
\* `since` stays put while the Mirror stays Drifted.
SinceKept == [][ (sync = "Drifted" /\ sync' = "Drifted") => since' = since ]_vars
\* An automatic Apply waits `syncDelay(mode)` from the first tick that saw the drift.
AutoApplyWaits == [][ (time' > time /\ sync # "Applying" /\ sync' = "Applying") =>
  (sync = "Drifted" /\ time' >= since + Delay(mode)) ]_vars
=======================================================================
