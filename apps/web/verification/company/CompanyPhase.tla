---------------------------- MODULE CompanyPhase ----------------------------
(* The Company phase (company-machine.ts) with the saves list and the load results around it.
   Each step is one indivisible Message of the real code:

     Boot       Message.SavesLoaded (update/companies.ts loadedSaves): step SavesLoaded with the
                last played id, then LoadCompany. A boot that already has a list is CompanyPage.ts
                init, which writes phase Opening for the last played id and dispatches LoadCompany.
     Open       Message.CompanyOpened (companies.ts): refuses an id not in the list; the Open
                Company itself only continues; anything else steps Open and dispatches LoadCompany.
     Found      found / startCompany (companies.ts): the new id comes from newSaveId, which only
                reads the list, so a deleted id can come back. It runs opened = Open then Loaded.
     Loaded     Message.CompanyLoaded with a readable file: applyCompany steps Loaded and applies
                the save when the result is Open on that id.
     Unread     Message.CompanyUnread: steps Failed, leaves the list alone.
     Dropped    Message.CompanyLoaded with no file or a broken file: dropped() removes the id from
                the list, dispatches DeleteCompany, steps Failed.
     Delete     Message.CompanyDeleteConfirmed: removes the id from the list (withoutFile also
                clears lastPlayed), and when it is the current Company steps Deleted.
     Exit       Message.ExitTaken (update/exit.ts): removes the last played file, steps ExitTaken
                with the phase's own id. ExitFile.tla checks the save that lands after this.
     Close      leaveExited (companies.ts), called by MenuChosen, PanelClosed and Escape only when
                the phase is Exited. The machine ignores Closed while Opening; nothing sends it.

   A Load is a LoadCompany command in flight. Each one ends in Loaded, Unread or Dropped, in any
   order, so a result can arrive after the Company was replaced or deleted. Two Loads of one id
   can be in flight (two clicks on Open). The disk copy is the file the Load reads; Delete, Exit
   and Dropped remove it at once here (the late write is ExitFile.tla's).

   GuardId = TRUE is the code: Loaded, Failed and Deleted only move an Opening or Open phase of
   their own id. FALSE removes that guard, so a stale Loaded replaces the id. *)
EXTENDS Naturals, FiniteSets, TLC

CONSTANTS Ids, None, GuardId

VARIABLES phase, pid, saves, last, disk, loads, booted
vars == <<phase, pid, saves, last, disk, loads, booted>>

Phases == {"none", "opening", "open", "exited"}

Init ==
  /\ phase = "none"
  /\ pid = None
  /\ \E s \in SUBSET Ids :
       /\ saves = s
       /\ disk = s
       /\ last \in s \cup {None}
  /\ loads = [i \in Ids |-> 0]
  /\ booted = FALSE

Bump(i) == [loads EXCEPT ![i] = @ + 1]
Drop(i) == [loads EXCEPT ![i] = @ - 1]

\* CompanyPage.ts init: a saved list with a last played id boots to Opening on it, then loads.
BootOpen ==
  /\ ~booted
  /\ last # None
  /\ phase' = "opening"
  /\ pid' = last
  /\ loads' = Bump(last)
  /\ booted' = TRUE
  /\ UNCHANGED <<saves, last, disk>>

\* loadedSaves: SavesLoaded opens the last played Company, or stays None without one.
BootSaves ==
  /\ ~booted
  /\ booted' = TRUE
  /\ IF last = None
       THEN UNCHANGED <<phase, pid, loads>>
       ELSE /\ phase' = "opening"
            /\ pid' = last
            /\ loads' = Bump(last)
  /\ UNCHANGED <<saves, last, disk>>

OpenCompany(i) ==
  /\ booted
  /\ i \in saves
  /\ phase # "exited"
  /\ ~(phase = "open" /\ pid = i)
  /\ loads[i] < 2
  /\ phase' = "opening"
  /\ pid' = i
  /\ loads' = Bump(i)
  /\ UNCHANGED <<saves, last, disk, booted>>

\* opened = Open then Loaded: always ends Open on the new id.
Found(i) ==
  /\ booted
  /\ i \notin saves
  /\ phase # "exited"
  /\ phase' = "open"
  /\ pid' = i
  /\ saves' = saves \cup {i}
  /\ last' = i
  /\ disk' = disk \cup {i}
  /\ UNCHANGED <<loads, booted>>

\* applyCompany: step Loaded, and apply only while the phase is Opening on that id. A second Loaded
\* for the Open id leaves the live board alone.
Loaded(i) ==
  /\ loads[i] > 0
  /\ i \in disk
  /\ loads' = Drop(i)
  /\ IF phase = "opening" /\ (pid = i \/ ~GuardId)
       THEN /\ phase' = "open"
            /\ pid' = i
            /\ last' = i
       ELSE UNCHANGED <<phase, pid, last>>
  /\ UNCHANGED <<saves, disk, booted>>

Unread(i) ==
  /\ loads[i] > 0
  /\ loads' = Drop(i)
  /\ IF phase \in {"opening", "open"} /\ pid = i
       THEN /\ phase' = "none"
            /\ pid' = None
       ELSE UNCHANGED <<phase, pid>>
  /\ UNCHANGED <<saves, last, disk, booted>>

Dropped(i) ==
  /\ loads[i] > 0
  /\ loads' = Drop(i)
  /\ saves' = saves \ {i}
  /\ disk' = disk \ {i}
  /\ last' = IF last = i THEN None ELSE last
  /\ IF phase \in {"opening", "open"} /\ pid = i
       THEN /\ phase' = "none"
            /\ pid' = None
       ELSE UNCHANGED <<phase, pid>>
  /\ UNCHANGED <<booted>>

\* The Deleted step: Opening and Open need the same id; Exited takes any id.
Delete(i) ==
  /\ booted
  /\ i \in saves
  /\ saves' = saves \ {i}
  /\ disk' = disk \ {i}
  /\ last' = IF last = i THEN None ELSE last
  /\ IF (last = i \/ pid = i)
        /\ (phase = "exited" \/ (phase \in {"opening", "open"} /\ pid = i))
       THEN /\ phase' = "none"
            /\ pid' = None
       ELSE UNCHANGED <<phase, pid>>
  /\ UNCHANGED <<loads, booted>>

Exit ==
  /\ phase = "open"
  /\ phase' = "exited"
  /\ saves' = IF last = None THEN saves ELSE saves \ {last}
  /\ disk' = IF last = None THEN disk ELSE disk \ {last}
  /\ last' = None
  /\ UNCHANGED <<pid, loads, booted>>

Close ==
  /\ phase = "exited"
  /\ phase' = "none"
  /\ pid' = None
  /\ last' = None
  /\ UNCHANGED <<saves, disk, loads, booted>>

Next ==
  \/ BootOpen \/ BootSaves \/ Exit \/ Close
  \/ \E i \in Ids : OpenCompany(i) \/ Found(i) \/ Loaded(i) \/ Unread(i) \/ Dropped(i) \/ Delete(i)

Spec == Init /\ [][Next]_vars

\* ---- Rules ----
\* The Open phase has a Failed step for its own id, and the boot starts in Opening, so a Load that
\* fails (the boot Load, or the second of two clicks on Open) leaves the phase on None.
TypeOK ==
  /\ phase \in Phases
  /\ pid \in Ids \cup {None}
  /\ saves \subseteq Ids /\ disk \subseteq Ids
  /\ last \in Ids \cup {None}
  /\ loads \in [Ids -> 0..2]
  /\ (phase = "none") = (pid = None)

\* The saves list only holds a lastPlayed that it lists.
LastListed == last # None => last \in saves
\* Open holds an id that is in the saves list.
OpenListed == phase = "open" => pid \in saves
\* An Exited Company is gone from the list and from disk, so it cannot be opened again.
ExitedGone == phase = "exited" => pid \notin saves /\ pid \notin disk
\* A Company that is Open or Opening is the one the list names, or one still loading.
OpenIsLastPlayed == phase = "open" => last = pid
\* Only a Load that is in flight turns Opening into Open, so Opening always has one.
OpeningHasLoad == phase = "opening" => loads[pid] > 0
\* A deleted Company never becomes Open: its id is in the list or the phase is not on it.
NoDeletedOpen == phase \in {"opening", "open"} => pid \in saves

\* A load result for an id that is not the Opening one never changes the phase, except that a
\* failed Load for the Open id moves it to None.
StaleLoadedKeeps ==
  [][\A i \in Ids : (loads[i] > 0 /\ loads' = [loads EXCEPT ![i] = @ - 1] /\ ~(phase = "opening" /\ pid = i))
        => ((phase' = phase /\ pid' = pid) \/ (phase = "open" /\ pid = i /\ phase' = "none"))]_vars=============================================================================
