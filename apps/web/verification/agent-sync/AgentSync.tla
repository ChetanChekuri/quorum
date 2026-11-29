---------------------------- MODULE AgentSync ----------------------------
(* The agent sync flow: the AgentSync machine (apps/web/src/game/agent-sync-machine.ts)
   driven by apps/web/src/game/agent-room.ts. Phases are Off, Waiting, Creating, Ready,
   Uploading and Failed. A machine event that the current phase does not handle leaves
   the phase alone, as `planState` does; each action below spells that out.

   Modelling choices:
   - A Room's record is `rooms[c]`, a number. It stands for the write key, `roomId` and
     `epoch` together, so `epoch` equals the Room number and is not a separate variable.
   - `rev` is the Ready/Uploading `rev`. The server's rev for a Room is `srev[r]`; 0 means
     the Room holds no data.
   - `ensureRoom` over an existing record resolves in a microtask, so no event can land
     inside it. Over a missing record it awaits `roomIdOf`, so `send` waits in "ensuring".
   - `thens` counts pending callbacks per Company, capped at 2.
   - Every `fetch` is a gap: the PUT is "inflight", then "landed" on the server, and its
     reply is read in "parsing". A DELETE from `clearAll` is in flight in `dels`.
   - `syncAgent` runs on every Model update (CompanyPage.ts), in any order with the settings
     Command (ApplyAccess), which calls `setAgentAccess`. Only `setAgentAccess` turns the
     machine on or off; `syncAgent` leaves an Off machine alone, so the order does not matter.
   - `send` re-checks the phase after `ensureRoom`, and after the PUT it deletes the Room when
     access is off or the Company's record is gone, whatever the PUT's outcome.
   - `pruneAgentRooms` sends a DELETE for each record it drops.
   - Ready and Uploading may still name a Company that is no longer playing (ReadyNamesPlaying is
     not checked): `send` skips such a Company, and the next `syncAgent` moves the machine.

   Constants: ApplyFirst = TRUE makes SyncCall wait for ApplyAccess; the code holds for FALSE
   too. ReliableReplies = TRUE means a PUT that reached the server always gets its reply to
   `send`; the code holds for FALSE too. Companies are the Companies, MaxUploads bounds PUTs,
   MaxEnv bounds user steps (Toggle, Play, Delete), MaxRoom bounds Room records.
   `SkipOffDelete` = TRUE drops the DELETE that `send` makes when access is off, a negative
   control for NoDataLeftAfterOff. `SkipPruneDelete` = TRUE drops the DELETE of
   `pruneAgentRooms`, a negative control for NoDataInDroppedRooms. `NoCompanyGuard` = TRUE drops
   the `phase.companyId === companyId` check in the `ensureRoom().then` of `syncAgent`, a
   negative control for NoStaleRoomCreated. *)
EXTENDS Naturals, FiniteSets, TLC

CONSTANTS Companies, MaxUploads, MaxEnv, MaxRoom, ApplyFirst, ReliableReplies, SkipOffDelete, SkipPruneDelete, NoCompanyGuard

None == "none"
Phases == {"Off", "Waiting", "Creating", "Ready", "Uploading", "Failed"}
Pcs == {"idle", "ensuring", "inflight", "landed", "parsing", "deleting"}
RoomIds == 1..MaxRoom

VARIABLES
  phase, pco, proom, prev,        \* the machine: _tag, companyId, roomId, rev
  pref, applyPending, timer,      \* model.prefs.agentAccess, the settings Command, setInterval
  playing, alive, latest,         \* playingId(model), the Companies on disk, `latest !== null`
  rooms, nextRoom, thens,         \* readRooms(), the next Room number, ensureRoom().then callbacks
  sendPc, sendCo, sendRid,        \* where `send` is, and the companyId / roomId it read
  putRoom, ack,                   \* the Room the PUT went to, the rev the server acked
  srev, dels,                     \* the server's Rooms, DELETEs in flight
  ups, env, putAfterOff           \* counters, and history for NoPutAfterOff
vars == <<phase, pco, proom, prev, pref, applyPending, timer, playing, alive, latest,
          rooms, nextRoom, thens, sendPc, sendCo, sendRid, putRoom, ack, srev, dels,
          ups, env, putAfterOff>>

Phase(ph, co, rid, rv) == phase' = ph /\ pco' = co /\ proom' = rid /\ prev' = rv
OffPhase == Phase("Off", None, 0, 0)
Keep == UNCHANGED <<phase, pco, proom, prev>>
Enabled == phase # "Off"

Init ==
  /\ phase = "Off" /\ pco = None /\ proom = 0 /\ prev = 0
  /\ pref = FALSE /\ applyPending = FALSE /\ timer = FALSE
  /\ playing = None /\ alive = Companies /\ latest = FALSE
  /\ rooms = [c \in Companies |-> 0] /\ nextRoom = 1 /\ thens = [c \in Companies |-> 0]
  /\ sendPc = "idle" /\ sendCo = None /\ sendRid = 0
  /\ putRoom = 0 /\ ack = 0
  /\ srev = [r \in RoomIds |-> 0] /\ dels = {}
  /\ ups = 0 /\ env = 0 /\ putAfterOff = FALSE

(* syncAgent(model) with the model's playing Company `pl`: it only moves an enabled machine.
   Sets the machine and `thens`. *)
SyncAgentOp(pl) ==
  LET same == pl = None
              \/ (phase = "Creating" /\ pco = pl)
              \/ (phase \in {"Ready", "Uploading"} /\ pco = pl)
      \* `Watching` is handled in Waiting, Creating, Ready and Failed, not in Uploading
      watch == phase \in {"Waiting", "Creating", "Ready", "Failed"}
  IN IF phase = "Off" \/ same
     THEN Keep /\ UNCHANGED thens
     ELSE /\ IF watch THEN Phase("Creating", pl, 0, 0) ELSE Keep
          /\ thens' = [thens EXCEPT ![pl] = IF @ < 2 THEN @ + 1 ELSE @]

(* A user step that changes the Model. syncAgent(model) is a separate step (SyncCall), so
   it can run before or after the settings Command (ApplyAccess). *)
Toggle ==                                   \* the Agent access toggle (prefs.agentAccess)
  /\ env < MaxEnv
  /\ pref' = ~pref /\ applyPending' = TRUE /\ latest' = TRUE /\ env' = env + 1
  /\ UNCHANGED <<phase, pco, proom, prev, timer, playing, alive, rooms, nextRoom, thens,
                 sendPc, sendCo, sendRid, putRoom, ack, srev, dels, ups, putAfterOff>>

Play(c) ==                                  \* playingId(model) changes to Company c
  /\ env < MaxEnv /\ c \in alive /\ playing # c
  /\ playing' = c /\ latest' = TRUE /\ env' = env + 1
  /\ UNCHANGED <<phase, pco, proom, prev, pref, applyPending, timer, alive, rooms, nextRoom,
                 thens, sendPc, sendCo, sendRid, putRoom, ack, srev, dels, ups, putAfterOff>>

SyncCall ==                                 \* syncAgent(latest) runs on a Model update
  /\ latest /\ ~(ApplyFirst /\ applyPending)
  /\ SyncAgentOp(playing)
  /\ UNCHANGED <<pref, applyPending, timer, playing, alive, latest, rooms, nextRoom, sendPc,
                 sendCo, sendRid, putRoom, ack, srev, dels, ups, env, putAfterOff>>

Delete(c) ==                                \* a Company is deleted; pruneAgentRooms drops its record
  /\ env < MaxEnv /\ c \in alive
  /\ alive' = alive \ {c} /\ rooms' = [rooms EXCEPT ![c] = 0]
  /\ dels' = IF rooms[c] # 0 /\ ~SkipPruneDelete THEN dels \cup {rooms[c]} ELSE dels
  /\ playing' = IF playing = c THEN None ELSE playing
  /\ env' = env + 1
  /\ UNCHANGED <<phase, pco, proom, prev, pref, applyPending, timer, latest, nextRoom, thens,
                 sendPc, sendCo, sendRid, putRoom, ack, srev, ups, putAfterOff>>

(* setAgentAccess(pref), run by the settings Command after the Model update. It returns
   early when the machine already agrees (on === agentSyncEnabled(phase)). *)
ApplyAccess ==
  /\ applyPending
  /\ applyPending' = FALSE
  /\ IF pref = Enabled
     THEN UNCHANGED <<phase, pco, proom, prev, timer, dels>>
     ELSE IF pref
          THEN \* Enabled, then syncAgent(latest) when a Model has been seen
               /\ IF latest /\ playing # None
                  THEN Phase("Creating", playing, 0, 0)
                  ELSE Phase("Waiting", None, 0, 0)
               /\ timer' = TRUE /\ UNCHANGED dels
          ELSE \* Disabled, clearInterval, then clearAll() DELETEs every record's Room
               /\ OffPhase /\ timer' = FALSE
               /\ dels' = dels \cup {rooms[c] : c \in {d \in Companies : rooms[d] # 0}}
  /\ thens' = IF pref /\ ~Enabled /\ latest /\ playing # None
              THEN [thens EXCEPT ![playing] = IF @ < 2 THEN @ + 1 ELSE @]
              ELSE thens
  /\ UNCHANGED <<pref, playing, alive, latest, rooms, nextRoom, sendPc, sendCo,
                 sendRid, putRoom, ack, srev, ups, env, putAfterOff>>

(* ensureRoom(companyId).then(...) in syncAgent. The record is created if missing, then
   RoomCreated applies only when the machine is Creating for that Company. *)
ThenRun(c) ==
  /\ thens[c] > 0 /\ (rooms[c] # 0 \/ nextRoom <= MaxRoom)
  /\ thens' = [thens EXCEPT ![c] = @ - 1]
  /\ LET made == rooms[c] = 0
         room == IF made THEN nextRoom ELSE rooms[c]
     IN /\ rooms' = [rooms EXCEPT ![c] = room]
        /\ nextRoom' = IF made THEN nextRoom + 1 ELSE nextRoom
        /\ IF phase = "Creating" /\ (NoCompanyGuard \/ pco = c)
           THEN Phase("Ready", c, room, 0) ELSE Keep
  /\ UNCHANGED <<pref, applyPending, timer, playing, alive, latest, sendPc, sendCo, sendRid,
                 putRoom, ack, srev, dels, ups, env, putAfterOff>>

(* What `send` does once `await ensureRoom(companyId)` returns `room`, with the
   companyId and roomId it read before the await. It first checks that the machine is still
   Ready for that Company and Room. *)
Resume(co, rid, room) ==
  \/ \* the phase moved on during the await: nothing to do
     /\ ~(phase = "Ready" /\ pco = co /\ proom = rid)
     /\ Keep /\ sendPc' = "idle" /\ UNCHANGED <<putRoom, ups, putAfterOff>>
  \/ \* room.roomId !== roomId: RoomCreated, handled in Ready
     /\ phase = "Ready" /\ pco = co /\ proom = rid /\ room # rid
     /\ Phase("Ready", co, room, 0)
     /\ sendPc' = "idle" /\ UNCHANGED <<putRoom, ups, putAfterOff>>
  \/ \* uploadOf(...) is null: nothing to send
     /\ phase = "Ready" /\ pco = co /\ proom = rid /\ room = rid
     /\ Keep /\ sendPc' = "idle" /\ UNCHANGED <<putRoom, ups, putAfterOff>>
  \/ \* the Uploading event, then the PUT
     /\ phase = "Ready" /\ pco = co /\ proom = rid /\ room = rid /\ ups < MaxUploads
     /\ Phase("Uploading", pco, proom, prev)
     /\ putRoom' = room /\ sendPc' = "inflight" /\ ups' = ups + 1
     /\ putAfterOff' = (putAfterOff \/ phase = "Off")

SendStart ==                                \* send(): the timer tick or the first call
  /\ timer /\ sendPc = "idle" /\ phase = "Ready" /\ latest
  /\ sendCo' = pco /\ sendRid' = proom
  /\ IF rooms[pco] # 0
     THEN /\ Resume(pco, proom, rooms[pco])
     ELSE /\ sendPc' = "ensuring" /\ Keep /\ UNCHANGED <<putRoom, ups, putAfterOff>>
  /\ UNCHANGED <<pref, applyPending, timer, playing, alive, latest, rooms, nextRoom, thens,
                 ack, srev, dels, env>>

EnsureDone ==                               \* ensureRoom(companyId) finishes creating the record
  /\ sendPc = "ensuring"
  /\ (rooms[sendCo] # 0 \/ nextRoom <= MaxRoom)
  /\ LET made == rooms[sendCo] = 0
         room == IF made THEN nextRoom ELSE rooms[sendCo]
     IN /\ rooms' = [rooms EXCEPT ![sendCo] = room]
        /\ nextRoom' = IF made THEN nextRoom + 1 ELSE nextRoom
        /\ Resume(sendCo, sendRid, room)
  /\ UNCHANGED <<pref, applyPending, timer, playing, alive, latest, thens, sendCo, sendRid,
                 ack, srev, dels, env>>

PutLand ==                                  \* the server writes the upload and acks its rev
  /\ sendPc = "inflight"
  /\ srev' = [srev EXCEPT ![putRoom] = @ + 1] /\ ack' = srev[putRoom] + 1
  /\ sendPc' = "landed"
  /\ UNCHANGED <<phase, pco, proom, prev, pref, applyPending, timer, playing, alive, latest,
                 rooms, nextRoom, thens, sendCo, sendRid, putRoom, dels, ups, env, putAfterOff>>

(* The `Failed` event is handled in Creating and Uploading only. *)
FailStep == IF phase \in {"Creating", "Uploading"} THEN Phase("Failed", None, 0, 0) ELSE Keep

\* After the PUT, whatever its outcome: delete the Room when access is off or its record is gone.
Finished ==
  IF (phase = "Off" /\ ~SkipOffDelete) \/ rooms[sendCo] # putRoom THEN "deleting" ELSE "idle"

PutRefused ==                               \* !response.ok: 'upload refused', nothing was written
  /\ sendPc = "inflight"
  /\ FailStep
  /\ sendPc' = Finished
  /\ UNCHANGED <<pref, applyPending, timer, playing, alive, latest, rooms, nextRoom, thens,
                 sendCo, sendRid, putRoom, ack, srev, dels, ups, env, putAfterOff>>

PutNetworkError ==                          \* fetch or response.json() throws: 'network'
  /\ sendPc = "inflight" \/ (~ReliableReplies /\ sendPc \in {"landed", "parsing"})
  /\ FailStep
  /\ sendPc' = Finished
  /\ UNCHANGED <<pref, applyPending, timer, playing, alive, latest, rooms, nextRoom, thens,
                 sendCo, sendRid, putRoom, ack, srev, dels, ups, env, putAfterOff>>

PutOk ==                                    \* response.ok, then `await response.json()`
  /\ sendPc = "landed"
  /\ sendPc' = "parsing"
  /\ UNCHANGED <<phase, pco, proom, prev, pref, applyPending, timer, playing, alive, latest,
                 rooms, nextRoom, thens, sendCo, sendRid, putRoom, ack, srev, dels, ups, env,
                 putAfterOff>>

Parsed ==                                   \* the Uploaded event, then the delete check
  /\ sendPc = "parsing"
  /\ IF phase = "Uploading" THEN Phase("Ready", pco, proom, ack) ELSE Keep
  /\ sendPc' = Finished
  /\ UNCHANGED <<pref, applyPending, timer, playing, alive, latest, rooms, nextRoom, thens,
                 sendCo, sendRid, putRoom, ack, srev, dels, ups, env, putAfterOff>>

OffDeleted ==                               \* the DELETE from send()
  /\ sendPc = "deleting"
  /\ srev' = [srev EXCEPT ![putRoom] = 0]
  /\ Keep /\ sendPc' = "idle"
  /\ UNCHANGED <<pref, applyPending, timer, playing, alive, latest, rooms, nextRoom, thens,
                 sendCo, sendRid, putRoom, ack, dels, ups, env, putAfterOff>>

DeleteLand(r) ==                            \* a DELETE from clearAll reaches the server
  /\ r \in dels
  /\ dels' = dels \ {r} /\ srev' = [srev EXCEPT ![r] = 0]
  /\ UNCHANGED <<phase, pco, proom, prev, pref, applyPending, timer, playing, alive, latest,
                 rooms, nextRoom, thens, sendPc, sendCo, sendRid, putRoom, ack, ups, env,
                 putAfterOff>>

Next ==
  \/ Toggle \/ SyncCall \/ ApplyAccess
  \/ \E c \in Companies : Play(c) \/ Delete(c) \/ ThenRun(c)
  \/ SendStart \/ EnsureDone \/ PutLand \/ PutRefused \/ PutNetworkError \/ PutOk
  \/ Parsed \/ OffDeleted
  \/ \E r \in RoomIds : DeleteLand(r)

Spec == Init /\ [][Next]_vars

TypeOK ==
  /\ phase \in Phases /\ pco \in Companies \cup {None} /\ proom \in 0..MaxRoom
  /\ prev \in 0..MaxUploads
  /\ pref \in BOOLEAN /\ applyPending \in BOOLEAN /\ timer \in BOOLEAN
  /\ playing \in Companies \cup {None} /\ alive \subseteq Companies /\ latest \in BOOLEAN
  /\ rooms \in [Companies -> 0..MaxRoom] /\ nextRoom \in 1..(MaxRoom + 1)
  /\ thens \in [Companies -> 0..2]
  /\ sendPc \in Pcs /\ sendCo \in Companies \cup {None} /\ sendRid \in 0..MaxRoom
  /\ putRoom \in 0..MaxRoom /\ ack \in 0..MaxUploads
  /\ srev \in [RoomIds -> 0..MaxUploads] /\ dels \subseteq RoomIds
  /\ ups \in 0..MaxUploads /\ env \in 0..MaxEnv /\ putAfterOff \in BOOLEAN

\* Promise: once access is off and nothing is in flight, no Room that still has a record
\* holds data on the server. (The code deletes the Room instead of keeping the write key
\* idle.) Rooms with no record are NoDataInDroppedRooms's.
NoDataLeftAfterOff ==
  (phase = "Off" /\ ~pref /\ ~applyPending /\ sendPc = "idle" /\ dels = {})
    => \A c \in Companies : rooms[c] # 0 => srev[rooms[c]] = 0

\* Promise: once nothing is in flight, a Room that no record names holds no data. (A Company's
\* record is dropped by `pruneAgentRooms`, which deletes the Room, and `send` deletes a Room whose
\* record is gone when its PUT ends.)
NoDataInDroppedRooms ==
  (sendPc = "idle" /\ dels = {})
    => \A r \in RoomIds : (\A c \in Companies : rooms[c] # r) => srev[r] = 0

\* Promise: a PUT is never issued while the machine is Off.
NoPutAfterOff == ~putAfterOff

\* Promise: Ready and Uploading name a Company and a Room.
ReadyNamesCompany == phase \in {"Ready", "Uploading"} => pco \in Companies /\ proom # 0

\* Promise: Ready and Uploading name the playing Company.
ReadyNamesPlaying == phase \in {"Ready", "Uploading"} => pco = playing

\* Promise: rev never goes backwards while the machine stays on the same Room.
RevMonotonic ==
  [][(phase \in {"Ready", "Uploading"} /\ phase' \in {"Ready", "Uploading"} /\ proom' = proom)
       => prev' >= prev]_vars

\* Promise: the RoomCreated from `syncAgent`'s ensureRoom().then never replaces a Creating
\* for another Company. (It is the step that changes `thens`.)
NoStaleRoomCreated ==
  [][(phase = "Creating" /\ phase' = "Ready" /\ thens' # thens) => pco' = pco]_vars

\* The same promise for the RoomCreated that `send` applies when the Room record changed
\* under it. `send` applies it only when the phase is still Ready for its Company and Room.
NoStaleRoomCreatedBySend ==
  [][(phase = "Creating" /\ phase' = "Ready" /\ thens' = thens) => pco' = pco]_vars

Bounded == env <= MaxEnv /\ ups <= MaxUploads
===========================================================================
