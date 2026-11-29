------------------------------ MODULE Migration ------------------------------
(* A Stack migration of a Service (packages/simulation/src/migration.ts: `Service.migration` is
   `Idle | Building | Ready | Finishing`), moved by work.ts (`completed`, `autopilot`) and the
   player's `cancelMigration`. Two Services, the primary one (`serviceOf`) and another, can each
   migrate, so the model has one migration per Service. Design scope only; a Worker migration
   never reaches `Finishing` and refuses to start while any Service migrates.

   `Start` = `startMigration` (queues the `step-1` migration item). `Built` = `completed` on a
   `migration` item, which calls `trancheBuilt` (Building to Ready only). `Shift` =
   `shiftMigration`, called by `autopilot` every tick and by the player: it needs Ready, converts
   App Servers up to `nodesAt`, queues one `fix-bugs` task when something moved, queues the next
   step, and on the last step sets `Service.stack` and goes to Idle or `Finishing` (`shifted`).
   `FixDone` = `completed` on a `fix-bugs` item, which calls `bugsFixed` (`fixed`: Finishing to
   Idle, otherwise clears `bugs`). `Cancel` = `cancelMigration`: refused when Idle or
   Finishing, otherwise drops the Service's migration and fix-bugs items and converts the App
   Servers back. `LateBuilt` is a tranche completion that arrives again after the item is gone
   (`trancheBuilt` ignores it unless Building); a second `Shift` is `Shift` finding the state no
   longer Ready.

   Resharding (`queueReshard`) and an engine change (`queueEngineChange`) only touch a Database
   and the `reshard` / `engineChange` game fields; neither reads or writes `Service.migration`
   or a server's Stack, so the model has no action for them (the promise that they interfere is
   not in the code).

   Servers per Service N = 2 and K = 3 steps (the code has four): step 1 moves no App Server, so
   a step that moves nothing is covered; the rest are the same.

   `FixDedupe` = "global" fails `FinishingHasFix` (a Service stuck in Finishing, because another
   Service's `fix-bugs` item hid its own); the design document says a Service runs one migration at
   a time, so Services migrate side by side and the dedupe looks at the Service's own item.

   Constants, each a guard of the code when it has its code value:
   - `StartGuard` = "primary" is the code: a non-primary Service refuses to start while the
     primary one migrates, but the primary one starts while another Service migrates. "any"
     refuses while any Service migrates (not the design).
   - `FixDedupe` = "service" is the code: `shiftMigration` queues `fix-bugs` only when this
     Service has no `fix-bugs` item. "global" looks at the whole backlog.
   - `ShiftGuard` = "ready" is the code. "none" lets a Shift run on Building.
   - `TrancheGuard` = "building" is the code. "none" lets a late tranche mark any live migration
     Ready.
   - `CancelGuard` = "code" refuses Finishing. "none" cancels it. *)
EXTENDS Naturals

CONSTANTS Services, Primary, StartGuard, FixDedupe, ShiftGuard, TrancheGuard, CancelGuard

N == 2
K == 3
MaxStarts == 3

VARIABLES mig, step, bugs, stack, nodesB, stepItem, fixItem, starts
vars == <<mig, step, bugs, stack, nodesB, stepItem, fixItem, starts>>

Other(k) == IF k = "A" THEN "B" ELSE "A"

\* migration.ts `nodesAt`: servers that should be on the target after `s` steps.
NodesAt(s) == IF s >= K THEN N ELSE (s * N) \div K

\* How many of the Service's servers run on stack `k`.
On(sv, k) == IF k = "B" THEN nodesB[sv] ELSE N - nodesB[sv]

\* migration.ts `convert`: servers move until `count` run on the target.
Converted(sv, target, count) ==
  LET have == On(sv, target)
  IN IF have >= count THEN nodesB[sv]
     ELSE IF target = "B" THEN count ELSE N - count

Init ==
  /\ mig = [sv \in Services |-> "Idle"]
  /\ step = [sv \in Services |-> 0]
  /\ bugs = [sv \in Services |-> FALSE]
  /\ stack = [sv \in Services |-> "A"]
  /\ nodesB = [sv \in Services |-> 0]
  /\ stepItem = [sv \in Services |-> FALSE]
  /\ fixItem = [sv \in Services |-> FALSE]
  /\ starts = 0

Busy(sv) == mig[sv] # "Idle"

\* migration.ts `startMigration`: `refusalFor` this Service, and for the primary Service when
\* this one is not it.
Start(sv) ==
  /\ ~Busy(sv)
  /\ IF StartGuard = "primary"
       THEN (sv = Primary \/ ~Busy(Primary))
       ELSE \A t \in Services : ~Busy(t)
  /\ starts < MaxStarts
  /\ mig' = [mig EXCEPT ![sv] = "Building"]
  /\ step' = [step EXCEPT ![sv] = 0]
  /\ bugs' = [bugs EXCEPT ![sv] = FALSE]
  /\ stepItem' = [stepItem EXCEPT ![sv] = TRUE]
  /\ starts' = starts + 1
  /\ UNCHANGED <<stack, nodesB, fixItem>>

\* work.ts `completed` on a `migration` item, then migration.ts `trancheBuilt`.
Built(sv) ==
  /\ stepItem[sv]
  /\ stepItem' = [stepItem EXCEPT ![sv] = FALSE]
  /\ mig' = [mig EXCEPT ![sv] = IF mig[sv] = "Building" THEN "Ready" ELSE mig[sv]]
  /\ UNCHANGED <<step, bugs, stack, nodesB, fixItem, starts>>

\* The same completion delivered again with no item left.
LateBuilt(sv) ==
  /\ ~stepItem[sv]
  /\ Busy(sv)
  /\ mig' = [mig EXCEPT ![sv] =
       IF TrancheGuard = "building"
         THEN (IF mig[sv] = "Building" THEN "Ready" ELSE mig[sv])
         ELSE "Ready"]
  /\ UNCHANGED <<step, bugs, stack, nodesB, stepItem, fixItem, starts>>

\* migration.ts `shiftMigration` and `shifted`.
Shift(sv) ==
  /\ IF ShiftGuard = "ready" THEN mig[sv] = "Ready" ELSE mig[sv] \in {"Building", "Ready"}
  /\ step[sv] < K
  /\ LET s == step[sv] + 1
         target == Other(stack[sv])
         after == Converted(sv, target, NodesAt(s))
         moved == after # nodesB[sv]
         seen == IF FixDedupe = "global" THEN \E t \in Services : fixItem[t] ELSE fixItem[sv]
         done == s >= K
         bugsNow == bugs[sv] \/ moved
     IN /\ nodesB' = [nodesB EXCEPT ![sv] = after]
        /\ fixItem' = [fixItem EXCEPT ![sv] = fixItem[sv] \/ (moved /\ ~seen)]
        /\ stepItem' = [stepItem EXCEPT ![sv] = ~done]
        /\ step' = [step EXCEPT ![sv] = s]
        /\ bugs' = [bugs EXCEPT ![sv] = bugsNow]
        /\ mig' = [mig EXCEPT ![sv] =
             IF ~done THEN "Building" ELSE IF bugsNow THEN "Finishing" ELSE "Idle"]
        /\ stack' = [stack EXCEPT ![sv] = IF done THEN target ELSE stack[sv]]
  /\ UNCHANGED starts

\* work.ts `completed` on a `fix-bugs` item, then migration.ts `bugsFixed` and `fixed`.
FixDone(sv) ==
  /\ fixItem[sv]
  /\ fixItem' = [fixItem EXCEPT ![sv] = FALSE]
  /\ mig' = [mig EXCEPT ![sv] = IF mig[sv] = "Finishing" THEN "Idle" ELSE mig[sv]]
  /\ bugs' = [bugs EXCEPT ![sv] = FALSE]
  /\ UNCHANGED <<step, stack, nodesB, stepItem, starts>>

\* migration.ts `cancelMigration`.
Cancel(sv) ==
  \* `fromRuntime` and `fromFramework`: the Stack the migration left, which is no longer
  \* `Service.stack` once the last step has landed.
  LET from == IF mig[sv] = "Finishing" THEN Other(stack[sv]) ELSE stack[sv]
  IN
  /\ Busy(sv)
  /\ (CancelGuard = "none" \/ mig[sv] # "Finishing")
  /\ mig' = [mig EXCEPT ![sv] = "Idle"]
  /\ step' = [step EXCEPT ![sv] = 0]
  /\ bugs' = [bugs EXCEPT ![sv] = FALSE]
  /\ stepItem' = [stepItem EXCEPT ![sv] = FALSE]
  /\ fixItem' = [fixItem EXCEPT ![sv] = FALSE]
  /\ nodesB' = [nodesB EXCEPT ![sv] = IF from = "A" THEN 0 ELSE N]
  /\ UNCHANGED <<stack, starts>>

Next == \E sv \in Services :
  Start(sv) \/ Built(sv) \/ LateBuilt(sv) \/ Shift(sv) \/ FixDone(sv) \/ Cancel(sv)
Spec == Init /\ [][Next]_vars

TypeOK ==
  /\ mig \in [Services -> {"Idle", "Building", "Ready", "Finishing"}]
  /\ step \in [Services -> 0..K]
  /\ bugs \in [Services -> BOOLEAN]
  /\ stack \in [Services -> {"A", "B"}]
  /\ nodesB \in [Services -> 0..N]
  /\ stepItem \in [Services -> BOOLEAN]
  /\ fixItem \in [Services -> BOOLEAN]

\* ---- Rules ----
\* Building and Ready stand before the last step.
StepsInRange == \A sv \in Services :
  (mig[sv] \in {"Building", "Ready"}) => step[sv] < K
\* A step item is queued exactly while its tranche is being built.
ItemMatchesState == \A sv \in Services :
  /\ stepItem[sv] => mig[sv] = "Building"
  /\ (mig[sv] = "Building") => stepItem[sv]
\* Finishing can always be left: its Service has a fix-bugs item queued.
FinishingHasFix == \A sv \in Services : mig[sv] = "Finishing" => fixItem[sv]
\* An Idle Service has all its App Servers on its Stack, and no items.
IdleIsWhole == \A sv \in Services : mig[sv] = "Idle" =>
  /\ nodesB[sv] = IF stack[sv] = "A" THEN 0 ELSE N
  /\ ~stepItem[sv]
\* The step counter only goes up by one, from Ready.
ShiftNeedsReady == [][ \A sv \in Services :
  step'[sv] > step[sv] => (mig[sv] = "Ready" /\ step'[sv] = step[sv] + 1) ]_vars
\* The Service's Stack changes once, as the last step lands, never while Finishing.
StackSetOnce == [][ \A sv \in Services :
  stack'[sv] # stack[sv] => (mig[sv] = "Ready" /\ step[sv] + 1 = K) ]_vars
\* Finishing is applied once: leaving it changes no server and no Stack.
FinishingAppliedOnce == [][ \A sv \in Services :
  mig[sv] = "Finishing" => (stack'[sv] = stack[sv] /\ nodesB'[sv] = nodesB[sv]) ]_vars
=======================================================================
