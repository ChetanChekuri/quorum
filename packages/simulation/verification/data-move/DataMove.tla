------------------------------ MODULE DataMove ------------------------------
(* The data move machine (packages/simulation/src/data-move-machine.ts: Idle | Building | Copying;
   events Queued, Built, Finished) as `Game.reshard.phase` and
   `Game.engineChange.phase` use it, and what a Node's sale, drain or shutdown does to a move.
   work.ts `queueReshard` and `queueTopology` send Queued and `queueEngineChange` sends Queued; each
   also puts one `move` item on the backlog (`reshard`, `engine`). `moved` sends Built when that item
   completes, `cancelItem` on an unassigned item deletes it and sends Finished, and
   `finishReshard` / `finishEngineChange` (end of the work step) send Finished once Copying is over.
   A move finishes only while no Database it writes is Shut (`finishReshard` and
   `finishEngineChange` wait), and `sell` of a move's target drops its item and sends Finished.
   An assigned (Held) cancel and the copy deadline `until` are outside this model: a Copying move
   may finish at any time. Two databases n1, n2: the engine change rewrites `dbEngine` and the
   reshard rewrites `topology` on every database (of the group), and `shards` only on the target.
   A reshard and an engine change may overlap: they are separate fields, and the design document
   does not forbid it. An engine change rewrites every Database by design (\"it copies every copy
   at once\"). The model treats every Node as a Database of the group.

   Constants, each a guard of the code when it has its code value:
   - `SingleGuard` = \"phase\" is the code: both queue functions refuse while the phase is not Idle
     or an item is queued. \"none\" drops that refusal.
   - `ShutGuard` = \"wait\" is the code: a move does not finish while a Node is Shut. \"none\"
     finishes it anyway.
   - `SellGuard` = \"cancel\" is the code: selling a move's target cancels the move. \"none\"
     leaves it. *)
EXTENDS Naturals, FiniteSets

CONSTANTS Nodes, SingleGuard, ShutGuard, SellGuard

VARIABLES rphase, rnode, ritems, ephase, enode, eitems, present, service, applied, orphan
vars == <<rphase, rnode, ritems, ephase, enode, eitems, present, service, applied, orphan>>

Phases == {"Idle", "Building", "Copying"}

\* data-move-machine.ts `step`: an event with no transition leaves the phase as it is.
Step(p, e) ==
  IF p = "Idle" /\ e = "Queued" THEN "Building"
  ELSE IF p = "Building" /\ e = "Built" THEN "Copying"
  ELSE IF p = "Building" /\ e = "Finished" THEN "Idle"
  ELSE IF p = "Copying" /\ e = "Finished" THEN "Idle"
  ELSE p

Init ==
  /\ rphase = "Idle" /\ rnode = "none" /\ ritems = 0
  /\ ephase = "Idle" /\ enode = "none" /\ eitems = 0
  /\ present = [n \in Nodes |-> TRUE]
  /\ service = [n \in Nodes |-> "InService"]
  /\ applied = {} /\ orphan = FALSE

Idle(a) == a' = {}

\* work.ts `queueReshard`, `queueTopology`: the target is a Database that exists. It may be
\* Draining or Shut; the code does not look. It does not look at `engineChange` either.
QueueReshard(n) ==
  /\ present[n] /\ ritems < 2
  /\ SingleGuard = "none" \/ (rphase = "Idle" /\ ritems = 0)
  /\ rphase' = Step(rphase, "Queued") /\ rnode' = n /\ ritems' = ritems + 1
  /\ applied' = {}
  /\ UNCHANGED <<ephase, enode, eitems, present, service, orphan>>

\* work.ts `queueEngineChange`.
QueueEngine(n) ==
  /\ present[n] /\ eitems < 2
  /\ SingleGuard = "none" \/ (ephase = "Idle" /\ eitems = 0)
  /\ ephase' = Step(ephase, "Queued") /\ enode' = n /\ eitems' = eitems + 1
  /\ applied' = {}
  /\ UNCHANGED <<rphase, rnode, ritems, present, service, orphan>>

\* work.ts `moved`: the `reshard` item completes (`Idle` leaves the game as it was).
BuiltReshard ==
  /\ ritems > 0 /\ ritems' = ritems - 1 /\ rphase' = Step(rphase, "Built")
  /\ applied' = {}
  /\ UNCHANGED <<rnode, ephase, enode, eitems, present, service, orphan>>

\* work.ts `moved`: the `engine` item completes.
BuiltEngine ==
  /\ eitems > 0 /\ eitems' = eitems - 1 /\ ephase' = Step(ephase, "Built")
  /\ applied' = {}
  /\ UNCHANGED <<enode, rphase, rnode, ritems, present, service, orphan>>

\* work.ts `cancelItem` on an unassigned `reshard` / `engine` item: deleted, then Finished.
CancelReshard ==
  /\ ritems > 0 /\ ritems' = ritems - 1 /\ rphase' = Step(rphase, "Finished")
  /\ applied' = {}
  /\ UNCHANGED <<rnode, ephase, enode, eitems, present, service, orphan>>
CancelEngine ==
  /\ eitems > 0 /\ eitems' = eitems - 1 /\ ephase' = Step(ephase, "Finished")
  /\ applied' = {}
  /\ UNCHANGED <<enode, rphase, rnode, ritems, present, service, orphan>>

\* The Nodes a finishing move writes are not Shut (`ShutGuard`).
NoneShut == ShutGuard = "none" \/ \A n \in Nodes : ~present[n] \/ service[n] # "Shut"

\* work.ts `finishReshard`: Copying is over; every database of the group gets the topology,
\* and the target gets the shards. `applied` is the Nodes written. A sold target is an orphan.
FinishReshard ==
  /\ rphase = "Copying" /\ rphase' = Step(rphase, "Finished")
  /\ NoneShut
  /\ applied' = {n \in Nodes : present[n]}
  /\ orphan' = (orphan \/ (rnode \in Nodes /\ ~present[rnode]))
  /\ UNCHANGED <<rnode, ritems, ephase, enode, eitems, present, service>>

\* work.ts `finishEngineChange`: every database gets `dbEngine`.
FinishEngine ==
  /\ ephase = "Copying" /\ ephase' = Step(ephase, "Finished")
  /\ NoneShut
  /\ applied' = {n \in Nodes : present[n]}
  /\ orphan' = (orphan \/ (enode \in Nodes /\ ~present[enode]))
  /\ UNCHANGED <<enode, eitems, rphase, rnode, ritems, present, service>>

\* actions.ts `sell`: the Node leaves, and a move aimed at it is cancelled (`cancelMoves`): its
\* item is deleted and Finished is sent.
Sell(n) ==
  /\ present[n] /\ present' = [present EXCEPT ![n] = FALSE]
  /\ applied' = {}
  /\ LET cr == SellGuard = "cancel" /\ rnode = n /\ rphase # "Idle"
         ce == SellGuard = "cancel" /\ enode = n /\ ephase # "Idle"
     IN /\ rphase' = IF cr THEN Step(rphase, "Finished") ELSE rphase
        /\ ritems' = IF cr THEN 0 ELSE ritems
        /\ ephase' = IF ce THEN Step(ephase, "Finished") ELSE ephase
        /\ eitems' = IF ce THEN 0 ELSE eitems
  /\ UNCHANGED <<rnode, enode, service, orphan>>

\* actions.ts `drain` and step.ts `DrainFinished`.
Drain(n) ==
  /\ present[n] /\ service[n] = "InService" /\ service' = [service EXCEPT ![n] = "Draining"]
  /\ applied' = {}
  /\ UNCHANGED <<rphase, rnode, ritems, ephase, enode, eitems, present, orphan>>
DrainDone(n) ==
  /\ present[n] /\ service[n] = "Draining" /\ service' = [service EXCEPT ![n] = "InService"]
  /\ applied' = {}
  /\ UNCHANGED <<rphase, rnode, ritems, ephase, enode, eitems, present, orphan>>

\* runway.ts `shutdownNode`, and lookups.ts `restarted` bringing a Shut Node back.
Shut(n) ==
  /\ present[n] /\ service[n] # "Shut" /\ service' = [service EXCEPT ![n] = "Shut"]
  /\ applied' = {}
  /\ UNCHANGED <<rphase, rnode, ritems, ephase, enode, eitems, present, orphan>>
Revive(n) ==
  /\ present[n] /\ service[n] = "Shut" /\ service' = [service EXCEPT ![n] = "InService"]
  /\ applied' = {}
  /\ UNCHANGED <<rphase, rnode, ritems, ephase, enode, eitems, present, orphan>>

Next ==
  \/ BuiltReshard \/ BuiltEngine \/ CancelReshard \/ CancelEngine
  \/ FinishReshard \/ FinishEngine
  \/ \E n \in Nodes :
       QueueReshard(n) \/ QueueEngine(n) \/ Sell(n) \/ Drain(n) \/ DrainDone(n) \/ Shut(n) \/ Revive(n)
Spec == Init /\ [][Next]_vars

\* ---- Rules ----
TypeOK ==
  /\ rphase \in Phases /\ ephase \in Phases
  /\ rnode \in Nodes \cup {"none"} /\ enode \in Nodes \cup {"none"}
  /\ ritems \in 0..2 /\ eitems \in 0..2
  /\ present \in [Nodes -> BOOLEAN] /\ service \in [Nodes -> {"InService", "Draining", "Shut"}]
  /\ applied \subseteq Nodes /\ orphan \in BOOLEAN

\* At most one move item per kind, and Building matches a queued item.
AtMostOneItem == ritems <= 1 /\ eitems <= 1
\* A move item sits on the backlog only while its phase is Building.
ItemMeansBuilding == (ritems > 0 => rphase = "Building") /\ (eitems > 0 => ephase = "Building")

\* A move never finishes on a Shut Node, and never after its target was sold.
NoMoveOnShut == \A n \in applied : service[n] # "Shut"
NoOrphanMove == ~orphan
=============================================================================
