---------------------------- MODULE RoomServer ----------------------------
(* The backend Room as a whole: the lifecycle (room-lifecycle-machine.ts), the vote
   (packages/simulation/src/vote-machine.ts), the seats and the sockets, and the Durable Object that
   schedules the alarm (apps/backend/src/platform/room-object.ts), in one model. RoomLifecycle and
   RoomVote check each part alone; this one checks them moving together.

   Variables. `exists` is `this.state !== null`. `phase` and `since` are `state.lifecycle`. `seats`
   are `state.seats`, `owner` is `state.ownerSeat` ("none" is the empty string `openRoom` starts
   with). `vote`, `kind` and `yes` are `state.vote` (Idle or Open) with the open vote's kind and its
   yes ballots; the noes and the Game are outside the model (a no ballot only removes a yes).
   `sock[k]` is socket k of `ctx.getWebSockets()`: "off" (not attached), "open" (accepted, attachment
   seat ''), or the seat id in its attachment. `closing` holds sockets the server has asked to close
   (`end`, `close(4000)`, `rest`) whose `webSocketClose` has not run yet: they still count in
   `getWebSockets()` and hold their attachment unless `hello` reset it (`MoveClearsSeat`), and send nothing. `alarm` is the storage alarm:
   "off", "tick" (`now + ALARM_MS`) or "idle" (`since + ROOM_IDLE_MS + 1s`, due at `due`). `now` is
   the wall clock, one Tick; `Expired` stands for `now - since > ROOM_IDLE_MS`. `wakes` is the
   Durable Object restarts, one. `last` is a ghost that records what the last step did, so the rules
   can say "an intent landed in a Room that was not Live". Every handler is one step: Durable Object
   input gates hold other events back while it awaits storage. `save` always runs, so the model's
   state is the stored state.

   Actions and the code each stands for. `Tick`: wall time. `Wake`: the object restarts; the
   constructor restores the Room (`storedRoom`, `restoreRoom`), no socket is attached, the alarm
   stays set. `Connect`: `fetch` accepts a socket unless the Room is gone or Ended. `Hello`:
   `webSocketMessage` Hello -> `hello` -> `enter`/`join`/`watching` (Ended -> 'closed', expired ->
   'stale', gone -> 'removed'; each ends the socket), the other sockets of that seat close with 4000,
   then `schedule`. `Part`: `webSocketClose`/`webSocketError` -> `part`: `leave` for the socket's
   seat (a socket with no seat only calls `rest`), then `rest` + `stop` when no seat is left, else
   `schedule`. `Alarm`: `alarm`: clear an expired Room nobody holds; `stop` for a Room that is not
   Live or has no socket; else `advanceNow` (which may close the vote at its deadline) and `setAlarm`
   ALARM_MS. `Info`: `info` clears an expired Room. `Intents`: `intents` -> `advanceNow`, `apply`
   (refuses unless Live), `schedule`. `StartVote`: `startVote` (Live, no vote open, the seat is
   held). `Ballot`: `ballot` -> `advanceNow`, `ballot` (the seat must hold a seat; `votePasses`; an
   exit sends Ended, then `deleteAlarm`). `HandOver`: `handOver`: every socket but the owner's
   closes, then `clear`. `Kick`: `kick` (owner seat only, then `leave`; no `schedule`, no `stop`).
   `TakeOffline`: `takeOffline`: `Final`, every socket closes, `clear`. `stop`, `schedule`,
   `resting` and `leave` are the helpers below, line by line. MAX_CATCH_UP_STEPS, `owe` and the
   Game's own steps (`advance`'s loop), seat limits ('full'), the vote's id gate and `Speed` are
   outside the model, and a seat id is the one a socket sends, so there are no hash clashes. A
   `Wake` here drops sockets; the real runtime may keep hibernated sockets, which is a subset.
   `publish` after a clear is outside the model.

   Constants remove one guard each. `RefuseEnded` = TRUE is `join`'s `closed` refusal; FALSE lets a
   Join land in an Ended Room. `ApplyNeedsLive` = TRUE is `apply`'s `lifecycle._tag !== 'Live'`
   refusal (and `intents`' Ended check); FALSE lets an intent land in any Room. `BallotChecksSeat` =
   TRUE is `ballot`'s `state.seats.some(...)`; FALSE counts a ballot from a socket whose seat was
   removed. `CloseVoteOnEmpty` = TRUE is `leave` setting the vote to Idle when the last seat goes.
   `Rearm` = TRUE is `schedule` and `alarm` calling `setAlarm`; FALSE forgets to. `OwnerGateStrict`
   = TRUE is `isOwner`: the owner is set and equals the socket's seat; FALSE is the old test
   `seatOf(ws) !== ownerSeat`, which a socket with no seat passes before the owner has joined (both
   are ''). `MoveClearsSeat` = TRUE is `hello` resetting the attachment of the sockets it closes
   with 4000, so their `part` leaves no seat; FALSE lets that `part` remove the seat the new socket
   holds. *)
EXTENDS Naturals, FiniteSets

CONSTANTS Seats, Socks, Owner
CONSTANTS RefuseEnded, ApplyNeedsLive, BallotChecksSeat, CloseVoteOnEmpty, Rearm, OwnerGateStrict,
          MoveClearsSeat

ASSUME Owner \in Seats

VARIABLES exists, phase, since, now, seats, owner, sock, closing, alarm, due, vote, kind, yes,
          wakes, last
vars == <<exists, phase, since, now, seats, owner, sock, closing, alarm, due, vote, kind, yes,
          wakes, last>>

Phases == {"Live", "Abandoned", "Idle", "Ended"}
Kinds == {"fund", "exit"}
NoLast == [what |-> "none", seated |-> TRUE, phase |-> "Idle", expired |-> FALSE, byOwner |-> TRUE]

Cur == [exists |-> exists, phase |-> phase, since |-> since, seats |-> seats, owner |-> owner,
        vote |-> vote, kind |-> kind, yes |-> yes, alarm |-> alarm, due |-> due]

Assign(r) ==
  /\ exists' = r.exists /\ phase' = r.phase /\ since' = r.since /\ seats' = r.seats
  /\ owner' = r.owner /\ vote' = r.vote /\ kind' = r.kind /\ yes' = r.yes
  /\ alarm' = r.alarm /\ due' = r.due

Nobody(sk) == \A k \in Socks : sk[k] = "off"           \* room-object.ts `nobody`
NotOff(sk) == {k \in Socks : sk[k] # "off"}
Expired(r) == r.phase \in {"Idle", "Abandoned"} /\ now > r.since   \* room.ts `expired`

\* room-object.ts `clear`: deleteAlarm, deleteAll, state = null.
Cleared == [exists |-> FALSE, phase |-> "Idle", since |-> 0, seats |-> {}, owner |-> "none",
            vote |-> "Idle", kind |-> "none", yes |-> {}, alarm |-> "off", due |-> 0]

CloseVote(r) == [r EXCEPT !.vote = "Idle", !.kind = "none", !.yes = {}]

\* room-lifecycle-machine.ts: the events and the states that handle them.
Emptied(r) ==
  IF r.phase \in {"Live", "Abandoned"} THEN [r EXCEPT !.phase = "Idle", !.since = now] ELSE r
Joined(r) == IF r.phase \in {"Idle", "Abandoned"} THEN [r EXCEPT !.phase = "Live"] ELSE r
EndedEvent(r) == IF r.phase \in {"Live", "Abandoned"} THEN [r EXCEPT !.phase = "Ended"] ELSE r

\* room.ts `leave`: drops the seat and its ballot, closes the vote with the last seat, and sends
\* Emptied or Joined. A seat that is not held changes nothing.
LeaveSeat(r, s) ==
  IF s \notin r.seats THEN r
  ELSE LET sn == r.seats \ {s}
           r1 == IF sn = {} /\ CloseVoteOnEmpty THEN CloseVote([r EXCEPT !.seats = sn])
                 ELSE [r EXCEPT !.seats = sn, !.yes = r.yes \ {s}]
       IN IF sn = {} THEN Emptied(r1) ELSE Joined(r1)

\* room-object.ts `stop`: an Ended Room with no socket is cleared; otherwise `resting` (Live ->
\* Idle with no seat, Abandoned with seats; Abandoned with no seat -> Idle) and the idle alarm.
Stop(r, sk) ==
  IF r.phase = "Ended" THEN (IF Nobody(sk) THEN Cleared ELSE r)
  ELSE LET n == Cardinality(r.seats)
           p == IF r.phase = "Live" THEN (IF n = 0 THEN "Idle" ELSE "Abandoned")
                ELSE IF r.phase = "Abandoned" /\ n = 0 THEN "Idle" ELSE r.phase
           s2 == IF p # r.phase THEN now ELSE r.since
       IN [r EXCEPT !.phase = p, !.since = s2, !.alarm = "idle", !.due = s2 + 1]

\* room-object.ts `schedule`.
Schedule(r, sk) ==
  IF r.phase = "Live" /\ ~Nobody(sk) THEN (IF Rearm THEN [r EXCEPT !.alarm = "tick"] ELSE r)
  ELSE IF Nobody(sk) THEN Stop(r, sk)
  ELSE [r EXCEPT !.alarm = "off"]

\* room.ts `advance` inside `advanceNow`: a Live Room may reach an open vote's deadline.
Advanced(r) == IF r.phase = "Live" /\ r.vote = "Open" THEN {r, CloseVote(r)} ELSE {r}

\* `seatOf(ws) !== ownerSeat` in `kick`, `takeOffline` and `speed`, passed.
Auth(k) ==
  \/ sock[k] = "open" /\ owner = "none" /\ ~OwnerGateStrict
  \/ sock[k] \in Seats /\ sock[k] = owner

Init ==
  /\ exists = TRUE        \* publish: openRoom, Idle, empty, no owner yet
  /\ phase = "Idle" /\ since = 0 /\ now = 0
  /\ seats = {} /\ owner = "none"
  /\ sock = [k \in Socks |-> "off"] /\ closing = {}
  /\ alarm = "idle" /\ due = 1
  /\ vote = "Idle" /\ kind = "none" /\ yes = {}
  /\ wakes = 0 /\ last = NoLast

\* Wall time passes.
Tick ==
  /\ now < 1 /\ now' = now + 1
  /\ UNCHANGED <<exists, phase, since, seats, owner, sock, closing, alarm, due, vote, kind, yes,
                 wakes, last>>

\* room-object.ts constructor: the object restarts; the Room is restored, no socket is attached.
Wake ==
  /\ wakes < 1 /\ ~(exists /\ phase = "Ended") /\ NotOff(sock) # {}
  /\ sock' = [k \in Socks |-> "off"] /\ closing' = {} /\ wakes' = wakes + 1
  /\ last' = NoLast
  /\ UNCHANGED <<exists, phase, since, now, seats, owner, alarm, due, vote, kind, yes>>

\* room-object.ts `fetch`.
Connect(k) ==
  /\ exists /\ phase # "Ended" /\ sock[k] = "off"
  /\ sock' = [sock EXCEPT ![k] = "open"] /\ last' = NoLast
  /\ UNCHANGED <<exists, phase, since, now, seats, owner, closing, alarm, due, vote, kind, yes,
                 wakes>>

\* room-object.ts `hello`, `enter`, `join`, `watching`, then `schedule`.
Hello(k, s) ==
  /\ sock[k] = "open" /\ k \notin closing
  /\ IF ~exists \/ (RefuseEnded /\ phase = "Ended") \/ Expired(Cur)
     THEN /\ closing' = closing \cup {k}      \* `end(ws, ...)`
          /\ last' = NoLast
          /\ UNCHANGED <<exists, phase, since, now, seats, owner, sock, alarm, due, vote, kind, yes,
                         wakes>>
     ELSE LET sk == [sock EXCEPT ![k] = s]
              joined == Joined([Cur EXCEPT !.seats = seats \cup {s},
                                           !.owner = IF s = Owner THEN Owner ELSE owner])
          IN /\ Assign(Schedule(joined, sk))
             /\ sock' = IF MoveClearsSeat
                        THEN [j \in Socks |-> IF j # k /\ sock[j] = s THEN "open" ELSE sk[j]]
                        ELSE sk
             /\ closing' = closing \cup {j \in Socks \ {k} : sock[j] = s}   \* close(4000)
             /\ last' = [what |-> "Join", seated |-> TRUE, phase |-> phase, expired |-> FALSE,
                         byOwner |-> TRUE]
             /\ UNCHANGED <<now, wakes>>

\* room-object.ts `part`: a socket closes (a client leaves, drops, or the server's close completes).
Part(k) ==
  /\ sock[k] # "off"
  /\ LET att == sock[k]
         sk == [sock EXCEPT ![k] = "off"]
         cl0 == closing \ {k}
     IN /\ sock' = sk
        /\ last' = NoLast
        /\ UNCHANGED <<now, wakes>>
        /\ IF ~exists THEN /\ closing' = cl0
                           /\ UNCHANGED <<exists, phase, since, seats, owner, alarm, due, vote,
                                          kind, yes>>
           ELSE IF att = "open"
           THEN /\ closing' = IF seats = {} THEN cl0 \cup NotOff(sk) ELSE cl0   \* `rest`
                /\ UNCHANGED <<exists, phase, since, seats, owner, alarm, due, vote, kind, yes>>
           ELSE LET lv == LeaveSeat(Cur, att)
                IN IF lv.seats = {}
                   THEN /\ closing' = cl0 \cup NotOff(sk)                      \* `rest`
                        /\ Assign(Stop(lv, sk))
                   ELSE /\ closing' = cl0
                        /\ Assign(Schedule(lv, sk))

\* room-object.ts `alarm`.
Alarm ==
  /\ alarm # "off" /\ (alarm = "tick" \/ now >= due)
  /\ LET r0 == [Cur EXCEPT !.alarm = "off"]
         swept == exists /\ Nobody(sock) /\ Expired(Cur)
     IN \/ /\ ~exists /\ Assign(r0)
        \/ /\ swept /\ Assign(Cleared)
        \/ /\ exists /\ ~swept /\ (phase # "Live" \/ Nobody(sock)) /\ Assign(Stop(r0, sock))
        \/ /\ exists /\ ~swept /\ phase = "Live" /\ ~Nobody(sock)
           /\ \E r \in Advanced(r0) :
                Assign([r EXCEPT !.alarm = IF Rearm THEN "tick" ELSE "off", !.due = 0])
  /\ last' = NoLast
  /\ UNCHANGED <<now, sock, closing, wakes>>

\* room-object.ts `info`: an expired Room is cleared.
Info ==
  /\ exists /\ Expired(Cur)
  /\ Assign(Cleared) /\ last' = NoLast
  /\ UNCHANGED <<now, sock, closing, wakes>>

\* room-object.ts `intents`, room.ts `apply`.
Intents(k) ==
  /\ exists /\ sock[k] \in Seats /\ k \notin closing
  /\ (phase = "Live" \/ ~ApplyNeedsLive)
  /\ \E r \in Advanced(Cur) : Assign(Schedule(r, sock))
  /\ last' = [what |-> "Intent", seated |-> sock[k] \in seats, phase |-> phase, expired |-> FALSE,
              byOwner |-> TRUE]
  /\ UNCHANGED <<now, sock, closing, wakes>>

\* room-object.ts `startVote`, room.ts `startVote`.
StartVote(k) ==
  /\ exists /\ sock[k] \in Seats /\ k \notin closing
  /\ phase = "Live" /\ vote = "Idle" /\ sock[k] \in seats
  /\ \E kd \in Kinds :
       /\ vote' = "Open" /\ kind' = kd /\ yes' = {sock[k]}
  /\ last' = NoLast
  /\ UNCHANGED <<exists, phase, since, now, seats, owner, sock, closing, alarm, due, wakes>>

\* room-object.ts `ballot`, room.ts `ballot` and `votePasses`.
Ballot(k, y) ==
  /\ exists /\ sock[k] \in Seats /\ k \notin closing /\ vote = "Open"
  /\ LET s == sock[k]
     IN \E r \in Advanced(Cur) :
          IF r.vote = "Idle"
          THEN /\ Assign(r) /\ last' = NoLast
          ELSE /\ (s \in seats \/ ~BallotChecksSeat)
               /\ LET ny == IF y THEN r.yes \cup {s} ELSE r.yes \ {s}
                      passes == seats # {} /\ 2 * Cardinality(ny \cap seats) > Cardinality(seats)
                  IN Assign(IF ~passes THEN [r EXCEPT !.yes = ny]
                            ELSE IF r.kind = "exit"
                            THEN [EndedEvent(CloseVote(r)) EXCEPT !.alarm = "off", !.due = 0]
                            ELSE CloseVote(r))
               /\ last' = [what |-> "Ballot", seated |-> s \in seats, phase |-> phase,
                           expired |-> FALSE, byOwner |-> TRUE]
  /\ UNCHANGED <<now, sock, closing, wakes>>

\* room-object.ts `handOver`: everyone but the owner's sockets closes, then `clear`.
HandOver ==
  /\ exists /\ phase = "Ended"
  /\ Assign(Cleared)
  /\ closing' = closing \cup {j \in NotOff(sock) : sock[j] # Owner}
  /\ last' = NoLast
  /\ UNCHANGED <<now, sock, wakes>>

\* room-object.ts `kick`, room.ts `kick`: the owner removes a seat that is not the owner's.
Kick(k, s) ==
  /\ exists /\ k \notin closing /\ Auth(k)
  /\ s \in seats /\ s # Owner
  /\ Assign(LeaveSeat(Cur, s))
  /\ closing' = closing \cup {j \in Socks : sock[j] = s}
  /\ last' = [what |-> "Kick", seated |-> TRUE, phase |-> phase, expired |-> FALSE,
              byOwner |-> sock[k] = Owner]
  /\ UNCHANGED <<now, sock, wakes>>

\* room-object.ts `takeOffline`: `Final`, every socket closes, `clear`.
TakeOffline(k) ==
  /\ exists /\ k \notin closing /\ Auth(k)
  /\ Assign(Cleared)
  /\ closing' = closing \cup NotOff(sock)
  /\ last' = [what |-> "TakeOffline", seated |-> TRUE, phase |-> phase, expired |-> FALSE,
              byOwner |-> sock[k] = Owner]
  /\ UNCHANGED <<now, sock, wakes>>

Next ==
  \/ Tick \/ Wake \/ Alarm \/ Info \/ HandOver
  \/ \E k \in Socks : Connect(k) \/ Part(k) \/ Intents(k) \/ StartVote(k) \/ TakeOffline(k)
  \/ \E k \in Socks, s \in Seats : Hello(k, s) \/ Kick(k, s)
  \/ \E k \in Socks, y \in BOOLEAN : Ballot(k, y)
Spec == Init /\ [][Next]_vars

Bounded == now <= 1 /\ wakes <= 1

TypeOK ==
  /\ exists \in BOOLEAN /\ phase \in Phases /\ since \in 0..1 /\ now \in 0..1
  /\ seats \subseteq Seats /\ owner \in Seats \cup {"none"}
  /\ sock \in [Socks -> {"off", "open"} \cup Seats] /\ closing \subseteq Socks
  /\ alarm \in {"off", "tick", "idle"} /\ due \in 0..2
  /\ vote \in {"Idle", "Open"} /\ kind \in Kinds \cup {"none"} /\ yes \subseteq Seats
  /\ wakes \in 0..1

\* ---- Rules ----
\* An Idle Room holds no seat; an Abandoned Room holds some.
IdleIsEmpty == exists /\ phase = "Idle" => seats = {}
AbandonedIsSeated == exists /\ phase = "Abandoned" => seats # {}
\* A vote never stays Open with no seat, and an Open vote carries its kind.
NoOpenVoteWithoutSeats == vote = "Open" => seats # {}
OpenHasKind == (vote = "Open") = (kind # "none")
\* Every yes ballot belongs to a seat the Room holds.
YesAreSeated == yes \subseteq seats
\* A gone Room carries nothing.
GoneIsEmpty == ~exists => (seats = {} /\ vote = "Idle" /\ alarm = "off")
\* The alarm is always set while the Room is Live (so an unattended Live Room is swept), and ticking
\* while it has a socket.
LiveIsArmed == exists /\ phase = "Live" => alarm = "tick"
\* An Ended Room accepts no join and no intent; an intent lands only in a Live Room.
EndedAcceptsNoJoin == last.what = "Join" => last.phase # "Ended"
IntentsOnlyWhenLive == last.what = "Intent" => last.phase = "Live"
\* A ballot lands only from a seat the Room holds; a removed seat cannot ballot.
KickedCannotBallot == last.what = "Ballot" => last.seated
\* Only the owner kicks a seat or takes the Room offline.
OnlyOwnerActs == last.what \in {"Kick", "TakeOffline"} => last.byOwner
\* A socket that is not closing and holds a seat id is that seat of the Room (no stale `part`).
SocketSeatIsHeld ==
  exists /\ phase # "Ended" =>
    \A k \in Socks : (sock[k] \in Seats /\ k \notin closing) => sock[k] \in seats
\* A vote that dies with the Room's end: an Ended Room carries no Open vote.
EndedHasNoVote == phase = "Ended" => vote = "Idle"
\* An Ended Room never goes back to a lived phase, and only loses seats.
EndedStays == [][ phase = "Ended" => (phase' \in {"Ended", "Idle"} /\ seats' \subseteq seats) ]_vars
=============================================================================
