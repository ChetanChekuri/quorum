---------------------------- MODULE ClockReasons ----------------------------
(* The clock with every reason that pauses it. ClockOverlay.tla models only the overlay, player
   pause, blur and Severe on a Running clock; this model adds what happens to a reason that
   arrives while another holds the clock, plus Resumed, Exit, Room frames and leaving.

   `mode`, `causes` and `before` are clock-machine.ts ClockMode: Running, PausedByPlayer,
   PausedByBlur, PausedByIncident, PausedByOverlay{causes, before}; `before` is PauseCause.
   `ui` is what is on screen (palette open, menu or settings panel, boot reveal): the code calls
   withOverlay (update/shared.ts) to tell the machine, but some paths change `panel` directly.
   `pw`, `bw`, `iw` are not in the code. They record the reason a player, a blur or an incident
   gave, so the promises can say "no reason holds".

   Actions and the code they stand for:
   OpenOv / CloseOv  withOverlay -> overlayOpen / overlayClose (palette.ts, panels.ts PanelOpened,
                     shared.ts closePanel, shell.ts Connected and MenuChosen, update.ts connect).
                     closePanel and every PanelOpened call withOverlay(.., 'menu', ..) whatever the
                     panel was, so CloseOv("menu") needs no open menu.
   Toggle            clock.ts PauseToggled (Space; Easy mode): PauseToggled event.
   Blur / Focus      panels.ts WindowBlurred (blurPause, on the board, no Room) and WindowFocused
                     (only when clockAway): Blurred and Focused events.
   Tick              clock.ts tick; Severe is its `autoPaused` branch (not clockPaused): SevereIncident.
                     Acknowledging an incident has no clock event: the player resumes it with Toggle.
   Era               exit.ts RoundRaised / RoundDeclined set panel 'era' or 'offer' through `act`,
                     which never touches the clock.
   EasyOff           panels.ts plainClock when Easy mode goes off: Resumed unless clockAway. Resumed on an
                     overlay keeps the overlay and drops what it held back (before = running).
   Exit              exit.ts ExitTaken: Paused event, panel 'exited'. Taken from the Legacy panel, so no
                     overlay is open (ui = {}); Toggle afterwards is the player's own choice.
   Frame             room.ts `painted` (Welcome, Snapshot): Resumed, so an open overlay keeps holding.
   RoomLeave         room.ts RoomLeaveAsked, handover, Ended, RoomChecked: panel 'none', route Company,
                     and withOverlay closes the menu cause.
   LeaveBoard        session.ts leaveBoard: withOverlay closes palette, boot and menu.
   Continue          session.ts continued, back on the board: Resumed.

   Assumptions: Easy mode is on (the Sandbox always has it) and blurPause is on. LeaveBoard
   stands for leaveExited too. `TickGate` = "halted" stands for the gate at the top of clock.ts
   `tick` (`clockPaused`: no Room and the clock not Running), which replaces the subscription gate
   3d57c7a^ game/subscriptions.ts had (`running: onBoard && !halted`); "none" is the code without it
   (the bug). `BlurRank` = FALSE drops `stronger`. *)
EXTENDS Naturals, FiniteSets

CONSTANTS TickGate, BlurRank

Causes == {"palette", "menu", "boot"}
Modes == {"Running", "Player", "Blur", "Incident", "Overlay"}
Befores == {"running", "player", "blur", "incident"}

VARIABLES mode, causes, before, ui, room, board, exited, pw, bw, iw, era, tickPaused, tickUi
vars == <<mode, causes, before, ui, room, board, exited, pw, bw, iw, era, tickPaused, tickUi>>

Init ==
  /\ mode = "Running" /\ causes = {} /\ before = "running"
  /\ ui = {} /\ room = FALSE /\ board = TRUE /\ exited = FALSE
  /\ pw = FALSE /\ bw = FALSE /\ iw = FALSE /\ era = FALSE
  /\ tickPaused = FALSE /\ tickUi = FALSE

BeforeOf == CASE mode = "Running" -> "running" [] mode = "Player" -> "player"
              [] mode = "Blur" -> "blur" [] mode = "Incident" -> "incident" [] OTHER -> before
Release(b) == CASE b = "player" -> "Player" [] b = "blur" -> "Blur"
                [] b = "incident" -> "Incident" [] OTHER -> "Running"
Rank(b) == CASE b = "running" -> 0 [] b = "blur" -> 1 [] b = "player" -> 2 [] OTHER -> 3
Stronger(l, r) == IF Rank(r) > Rank(l) THEN r ELSE l
Away == mode = "Blur" \/ (mode = "Overlay" /\ before = "blur")
Halted == ~room /\ mode # "Running"
Quiet == /\ tickPaused' = FALSE /\ tickUi' = FALSE

Machine(m, cs, b) == /\ mode' = m /\ causes' = cs /\ before' = b
Resumed == Machine("Running", {}, "running") /\ pw' = FALSE /\ bw' = FALSE /\ iw' = FALSE
CloseAll == IF mode = "Overlay" THEN Machine(Release(before), {}, "running") ELSE UNCHANGED <<mode, causes, before>>

OpenOv(c) ==
  /\ board /\ ui' = ui \union {c}
  /\ IF mode = "Overlay" THEN Machine("Overlay", causes \union {c}, before)
     ELSE Machine("Overlay", {c}, BeforeOf)
  /\ UNCHANGED <<room, board, exited, pw, bw, iw, era>> /\ Quiet

CloseOv(c) ==
  /\ board /\ (c \in ui \/ c = "menu") /\ ui' = ui \ {c}
  /\ IF mode # "Overlay" THEN UNCHANGED <<mode, causes, before>>
     ELSE IF causes \ {c} = {} THEN Machine(Release(before), {}, "running")
     ELSE Machine("Overlay", causes \ {c}, before)
  /\ UNCHANGED <<room, board, exited, pw, bw, iw, era>> /\ Quiet

Toggle ==
  /\ board /\ mode # "Overlay"
  /\ IF mode = "Running" THEN Machine("Player", {}, "running") /\ pw' = TRUE /\ UNCHANGED <<bw, iw>>
     ELSE Resumed
  /\ UNCHANGED <<ui, room, board, exited, era>> /\ Quiet

Blur ==
  /\ board /\ ~room
  /\ \/ /\ mode = "Running" /\ Machine("Blur", {}, "running") /\ bw' = TRUE
     \/ /\ mode = "Overlay"
        /\ LET nb == IF BlurRank THEN Stronger(before, "blur") ELSE "blur"
           IN Machine("Overlay", causes, nb) /\ bw' = (nb = "blur")
  /\ UNCHANGED <<ui, room, board, exited, pw, iw, era>> /\ Quiet

Focus ==
  /\ board /\ Away /\ bw' = FALSE
  /\ IF mode = "Blur" THEN Machine("Running", {}, "running") ELSE Machine("Overlay", causes, "running")
  /\ UNCHANGED <<ui, room, board, exited, pw, iw, era>> /\ Quiet

Tick ==
  /\ board /\ (TickGate = "none" \/ ~Halted)
  /\ tickPaused' = (~room /\ mode # "Running") /\ tickUi' = (~room /\ ui # {})
  /\ \/ UNCHANGED <<mode, causes, before, iw>>
     \/ /\ ~room /\ mode = "Running" /\ Machine("Incident", {}, "running") /\ iw' = TRUE
  /\ UNCHANGED <<ui, room, board, exited, pw, bw, era>>

Era ==
  /\ board /\ era' = ~era
  /\ UNCHANGED <<mode, causes, before, ui, room, board, exited, pw, bw, iw>> /\ Quiet

EasyOff ==
  /\ board /\ ~Away
  /\ IF mode = "Overlay" THEN Machine("Overlay", causes, "running") /\ pw' = FALSE /\ bw' = FALSE /\ iw' = FALSE
     ELSE Resumed
  /\ UNCHANGED <<ui, room, board, exited, era>> /\ Quiet

Exit ==
  /\ board /\ ~room /\ ~exited /\ ui = {} /\ exited' = TRUE
  /\ IF mode = "Overlay" THEN UNCHANGED <<mode, causes, before, pw, bw, iw>>
     ELSE Machine("Player", {}, "running") /\ pw' = TRUE /\ bw' = FALSE /\ iw' = FALSE
  /\ UNCHANGED <<ui, room, board, era>> /\ Quiet

Frame ==
  /\ board /\ ~exited /\ room' = TRUE
  /\ IF mode = "Overlay" THEN Machine("Overlay", causes, "running") /\ pw' = FALSE /\ bw' = FALSE /\ iw' = FALSE
     ELSE Resumed
  /\ UNCHANGED <<ui, board, exited, era>> /\ Quiet

RoomLeave ==
  /\ room /\ room' = FALSE /\ ui' = ui \ {"menu"}
  /\ IF mode # "Overlay" THEN UNCHANGED <<mode, causes, before>>
     ELSE IF causes \ {"menu"} = {} THEN Machine(Release(before), {}, "running")
     ELSE Machine("Overlay", causes \ {"menu"}, before)
  /\ UNCHANGED <<board, exited, pw, bw, iw, era>> /\ Quiet

LeaveBoard ==
  /\ board /\ ~room /\ board' = FALSE /\ exited' = FALSE /\ ui' = {} /\ CloseAll
  /\ UNCHANGED <<room, pw, bw, iw, era>> /\ Quiet

Continue ==
  /\ ~board /\ board' = TRUE /\ exited' = FALSE /\ Resumed
  /\ UNCHANGED <<ui, room, era>> /\ Quiet

Next ==
  \/ \E c \in Causes : OpenOv(c) \/ CloseOv(c)
  \/ Toggle \/ Blur \/ Focus \/ Tick \/ Era \/ EasyOff \/ Exit \/ Frame \/ RoomLeave
  \/ LeaveBoard \/ Continue

Spec == Init /\ [][Next]_vars

TypeOK ==
  /\ mode \in Modes /\ causes \subseteq Causes /\ before \in Befores /\ ui \subseteq Causes
  /\ {room, board, exited, pw, bw, iw, era, tickPaused, tickUi} \subseteq BOOLEAN

Reasons == pw \/ bw \/ iw \/ causes # {}

\* Promises the machine makes.
\* The clock never runs while a reason holds.
NoEarlyResume == mode = "Running" => ~pw /\ ~bw /\ ~iw /\ causes = {}
\* The clock is never held once every reason is gone.
NoStuckPause == mode # "Running" => Reasons
\* A blur, a focus or a closed overlay never undoes a player pause.
PlayerPauseKept == pw => mode = "Player" \/ (mode = "Overlay" /\ before = "player")
\* The overlay state always has a cause.
OverlayHasCause == mode = "Overlay" => causes # {}
\* Opening or closing the Era round changes nothing about the clock.
EraKeepsClock == [][era' # era => UNCHANGED <<mode, causes, before>>]_vars

\* Promises of the code around the machine.
\* The game never advances while the clock is paused, or behind an open overlay.
NoTickWhilePaused == ~tickPaused
NoTickBehindOverlay == ~tickUi
\* An overlay on screen holds the clock, and a held clock has an overlay on screen.
OverlayVisibleHolds == (board /\ ~room /\ ui # {}) => mode = "Overlay"
NoPhantomPause == (board /\ ~room /\ mode = "Overlay") => ui # {}
=============================================================================
