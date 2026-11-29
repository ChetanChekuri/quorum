---
title: 15. Interface and game feel
summary: The board, Node cards, feedback, bulk actions, and accessibility.
section: design
order: 15
---

This document applies [pillar 4: the board is the dashboard](/design/01-vision#pillar-4-the-board-is-the-dashboard)
and [pillar 5: respect the player](/design/01-vision#pillar-5-respect-the-player).

## Interface rules

1. **Information over decoration.** Squares on the board carry numbers. Illustrations appear only on
   the title screen, the Era cards, and the Exit screens.
2. **No helper text.** No taglines, subtitles, or secondary labels. If a screen needs them to make
   sense, the layout is wrong. Explanations live in Tradeoff cards and the glossary, opened on demand.
3. **One click to the cause.** From any red number, one click opens the Node or link that causes it.
4. **Real units.** rps, ms, MB, $/s, users. No abstract points on the board.
5. **Fullscreen.** The board fills the window. Panels slide over it and close with Escape.
6. **Show only what the player can use.** A control appears when the game state makes it useful
   ([Progressive disclosure](#progressive-disclosure)). A locked control is not shown before its Era.

## Layout

```text
┌──────────────────────────────────────────────────────────────────────────────────────┐
│ HUD: Cash (net $/s) · Users (growth) · Apdex · p99 · Error % · Insight    Toolbar: Research · Team · … │
├──────────────────────────────────────────────────────────────────────────────┬───────┤
│                                                                              │       │
│                                   BOARD                                       │ Inspector
│   Users ──► [DNS] ──► [LB] ──► [App] [App] ──► [Pool] ──► [SQL] ──► [Replica] │ (slides │
│                                   │                    └──► [Cache]          │  in)   │
│                                   └──► [Queue] ──► [Worker] ──► [S3]          │       │
│                                                                              │       │
│   [Payments]                      [Analytics]                                │       │
├──────────────────────────────────────────────────────────────────────────────┴───────┤
│ Dock: Edge · Compute · Data · Messaging · … (seven groups)                    Inbox │
└──────────────────────────────────────────────────────────────────────────────────────┘
```

The layout shows every element, but a new Company starts with fewer
([Progressive disclosure](#progressive-disclosure)). The toolbar at the top right holds Research
(`R`), Team (`T`), Playbooks, Dashboard, How to play, Glossary, Undo, Redo, Pause, Speed, Tidy, Fit and
Fullscreen. Glossary opens the wiki, in a new tab. The dock holds only the build groups. Cost has no button: `$` opens it.

## Progressive disclosure

The Garage Era is the tutorial ([Progression](/design/10-progression#era-0-garage)), so its screen must
not show the whole game. A new Company starts with the Board, the build dock, the Inbox, pause and
speed, and four HUD rows: Cash, Users, Apdex, and Latency. Every other element appears the first
time the game state makes it useful.

### Rules

1. **Once shown, always shown.** An element stays for the rest of the Company. Controls that hide
   again are harder to learn than controls that never hid.
2. **The reveal is the cue.** A newly shown element animates in once and glows until the player uses
   it, for at most 30 seconds at any speed. There is no text, toast, or arrow. With reduced motion,
   the glow holds still.
3. **One reveal at a time.** When two triggers fire together, the second element waits until the
   player uses the first or 30 seconds pass.
4. **The save keeps the revealed set.** A save without the set reveals everything.
5. **Experienced players see everything.** The Sandbox, Challenges, and every Company after the first
   Exit show every element in the table below. The build dock and the Research screen follow their
   own rules for every player.
6. **How to play never opens by itself.** It stays on `H` for the player who looks for it. The
   reveals and the mentor's Mail ([Mail](/design/18-mail)) teach the Garage.

### Triggers

| Element                            | Appears when                                                      |
| ---------------------------------- | ----------------------------------------------------------------- |
| Undo and redo                      | The player makes the first Board action                           |
| Collect glow on Payments           | The drawer is half full for the first time                        |
| Resize glow on a Node card         | The Node is the bottleneck for the first time                     |
| Insight HUD row and Research (`R`) | Any pool reaches the cost of the cheapest available Research item |
| Product lever row                  | A running Study is limited by a pool that a lever can raise       |
| Errors HUD row                     | The first request fails                                           |
| Team (`T`) and the Feature HUD row | The first Feature is built                                        |
| Hiring in the Team panel           | The Pre-seed Era starts                                           |
| Engineering in the Team panel      | The first memory leak or the first tech debt                      |
| Autopilot in the Team panel        | The backlog holds two items                                       |
| Glossary                           | The first Tradeoff card opens                                     |
| Dashboard (`D`)                    | Metrics is researched                                             |
| The pager                          | Alerting is researched                                            |
| Postmortems                        | The first incident ends                                           |
| Playbooks (`P`)                    | The first Exit                                                    |
| Region tabs                        | The Series C Era starts                                           |

### The build dock

- The dock has seven groups: Edge, Compute, Data, Messaging, Platform, Observability and Managed.
- A group lists the Components the player can place, then at most one locked Component: the one with
  the cheapest available Research item. Other locked Components do not show.
- A group with nothing to place and nothing one Research item away does not show.
- The number keys follow the visible order: `1` to `7` pick a group, then a digit picks an item in it.
- Picking an item arms one placement. The list closes, the board shows "Click the board", and the
  first click, or `Enter` for the next free spot, places the part and clears the tool. Placing a
  second Node means picking again. `Esc` drops the part without placing it.

## The board

- Flow goes left to right: Users on the left, the data tier on the right, Payments and Analytics at the
  bottom. The board does not enforce this, but new Nodes snap to the matching column.
- Pan with drag, or two fingers sideways on a trackpad, and zoom with the wheel or two fingers up and
  down. Zoomed out, a card first drops its rows, then becomes a chip:
  its block, its name and a ring of the load it carries, so a large Design still reads as named
  blocks. Up close it is a whole card again.
- Cards never overlap. Each card keeps 24 px clear around it. A card dropped on others moves to the
  nearest free spot, preferring its column, and an outline shows that spot while the card is held.
- Links are belts. They run around cards in orthogonal lanes. Links into one Node merge into one
  trunk; links out of one port keep separate lanes and leave through a splitter. Where belts
  cross, the vertical one goes underground. A belt under several crossings in a row stays in one
  tunnel. Belts that dive under the same crossing share one thin portal.
- The pointer picks the nearest belt, not the first it finds. The belt under the pointer, and a
  belt the player picked, lifts above the others while the rest fade back, so one lane reads out
  of a crowded channel, and a dot marks each of its two ports.
- A belt is a soft body tinted by what it carries. Requests ride on it as items, each in its kind's
  shape, and faint chevrons point the way it runs. A busier belt runs faster; an idle belt is a thin
  grey line. Its rails are a faint edge in its own tint, and stand out on the focused path and on
  errors.
- A link with errors turns red. A belt that crosses zones has an amber ring around the port it
  arrives on. When the player hovers or selects the belt, its rails turn amber and a plate names
  both zones, such as `A → B`: its calls pay the cross-zone latency and Egress. A belt between two
  regions carries a plate under its midpoint with the round trip its calls pay, such as `75 ms`, in
  the amber of the cross-zone rails. A link into a global Component pays no place, so it shows no
  plate.
- From Series C, each region is a tab with its own board.
- Services: a Service is a codebase with its own language and framework, and each App Server runs
  one Service or none. The Team panel shows the Services, sets up new ones, and carves capabilities
  between them (see [Panels](#panels)). The Inspector's **Service** select deploys one to an App
  Server, and its **Runtime** picker then lists only that Service's language.

### Tidy by role column

Tidy reads the board as seven columns, left to right:

| Column | Holds                                                                     |
| ------ | ------------------------------------------------------------------------- |
| 1      | Users and the entry Components: DNS, CDN, WAF, API Gateway, Load Balancer |
| 2      | App Servers and the Autoscalers that scale them                           |
| 3      | Queue, Connection Pooler, Object Storage, Replicas                        |
| 4      | Workers, Cache, Replicas, the Worker's Autoscaler                         |
| 5      | Database, Replicas, Data Warehouse                                        |
| 6      | External providers: LLM, Payment Provider, Search, Auth Provider          |
| 7      | Analytics and Payments                                                    |

A Node's column comes from its role. Entry follows the inbound path, top to bottom: Users, DNS, CDN, WAF, API Gateway, Load Balancer. A Load Balancer or API Gateway fed by compute or data is not entry: it gets a column of its own just left of the Nodes it fronts, so a Load Balancer between App Servers and Connection Poolers sits between them. A Replica fills the shortest data column, unless a Link into it comes from a Database, Cache or Pooler, in which case it sits in that parent's column. On the bot board four Replicas fed by App Servers spread across columns 3, 4 and 5. An Autoscaler sits with the Node it scales. External providers and Analytics sit right of the data, because compute calls them and every link then runs left to right. The rest of the control plane (CI/CD, Feature Flags, Secrets, Mesh, an Autoscaler with no Node) has no place in the flow and sits in a strip below the board. A Node's zone stays on its card and link tint. Tidy no longer stacks a band per zone.

Inside a column, cards stack by role, and cards of one role are ordered by the mean place of their neighbours, so wires run level. Autoscalers sit above App Servers. Queue sits above Pooler and Object Storage. Autoscalers sit above Workers, and Workers above Cache. Replicas sit above the Database, and the Data Warehouse sits below it.

After placing the columns, Tidy pulls each card toward the Nodes it talks to, without changing the column order. A hub counts once per neighbour, so Analytics does not drag the whole board. This is what aligns the Queue with its Workers and the Pooler with its Database.

The 26-Node bot board lands at 2376×1103 with 9 backward links. A column taller than 3000 board units wraps into sub-columns, so the 61-Node board lands at 2376×2890 instead of a 3536-high stack. The cost is width and longer wires: providers and Analytics sit at the far right, so every App Server wire to them crosses the data columns. A Replica placed to balance a column can still run its link right to left.

## Node cards

Each card is a small window, like Upload Labs, with a light faceplate, a tinted header, and a dark
footer key. The card is the main information surface.

```text
┌─ APP · PHP-FPM · Laravel ─────── L3 ┐
│ Inbound     420 rps                  │
│ Capacity    ▓▓▓▓▓▓▓▓░░  82% of 512   │
│ Limit       workers 20/20            │   ← after research `profiling`
│ Latency     38 ms   p99 210 ms       │   ← p99 after research `percentiles`
│ Out         900/s                    │
│ [ ↑ medium ]                         │
│ [CPU 2c] [RAM 8g] [DISK +]          │
└──────────────────────────────────────┘
```

Rows use engraved separators, and the footer is a dark key against the light faceplate. The three
chips under the footer are **Slots**. CPU, Memory, and IOPS hold **Parts**, and an empty Slot shows a
plus. An App Server's IOPS Slot shows **Swap** because swap is built in. Each Slot is a seated
cartridge in a recessed well. A Slot's outline
turns amber at 70% of its limit and red at 90%, so a saturated Part is visible without the Inspector.
After Custom instances, a new Node outside the guided Sandboxes starts with empty Slots and an
**Install parts** footer; a starter Node comes equipped. Click a Slot, the footer, or the Inspector's
**Open parts catalog** button to open the shop. The header switches between the **Instance catalog**
and the **Parts catalog** ([Parts](/design/19-parts)).

With research `profiling`, the card carries the `Limit` row. The gauges that explain the limit live in
the Inspector. A goal bar names the tightest limit, and a bar follows for every limit the Ledger can
measure: CPU, RAM, worker slots, connections, CPU credits, and the network card. A limit it cannot
measure, such as disk IOPS or a flat Component's throughput, is named with no bar.

| Element      | Rule                                                                                                                  |
| ------------ | --------------------------------------------------------------------------------------------------------------------- |
| Code chip    | Three or four letters (`APP`, `SQL`, `KV`, `CDN`). Color by group.                                                    |
| Status mark  | A shape on the medallion's corner: a dot when ok, a triangle above 70%, a square above 90%, a cross when down.        |
| Stack        | Runtime variant and framework for compute Nodes. Engine and mode for data Nodes.                                      |
| Load bar     | Utilization of the limiting resource.                                                                                 |
| Stranded row | Red, replaces Out, when requests have nowhere to go.                                                                  |
| Bottleneck   | A pulsing outline on the one Node with the highest lost revenue ([Simulation](/design/04-simulation#the-bottleneck)). |

## Feedback after a change

Watching a system settle is a Factorio pleasure, and Quorum keeps it
([Influences](/design/02-influences#factorio)).

1. The player makes a change.
2. The HUD pill names the action, such as "Resized App Server", while queues drain and caches warm,
   with a small progress ring. It never says "Settling".
3. When rates stop changing (less than 1% change over 3 seconds), the pill shows **Stable** for 2
   seconds.
4. A delta pill compares before and after: "+$1.40/s (+18%) · p99 −120 ms · errors −2.1%", with a
   green dot.
5. A change that made things worse gets a red dot, not a red pill. Undo sits beside the delta for a
   good change too.

Undo and redo cover every board action for the last 50 actions. Undo refunds the full cost if the
action was less than 30 seconds ago, so experimenting is cheap. After 30 seconds, undo settles Cash
at normal prices: a Node it removes refunds like a sale, a Node it brings back costs its price, and a
resize refunds nothing. Undo and redo never gain Cash. Undo keeps what time did to each Node, such as
credits, a leak, or an incident outage.

Rates count as stopped when revenue and served requests agree within 1%, and the error share within
0.1 points, over 12 UI ticks (about 3 seconds). A change that has not settled after 30 sim seconds
shows its delta anyway.

## Tradeoff cards

A Tradeoff card appears when the player chooses an option: a runtime, a variant, a cache strategy, a
replication mode, a deploy strategy, a pricing model. A Product lever step uses one too, with the
share it adds, the load it adds to the kind's Node, the growth it costs, and the Dev Hours.

```text
┌ Runtime: PHP-FPM → Node.js (cluster) ─────────────────────────────────┐
│        Throughput ●────────○         Radar of the six axes            │
│              Tail ●──○                                                │
│            Memory ○──────●                                            │
│          Velocity ●○                                                  │
│        Resilience ●──────○                                            │
│       Operability ○──●                                                │
│                                                                       │
│ On your design (preview):  +$0.80/s · p99 +40 ms (login blocks loop)  │
│ Cost: 120 DH migration · 4 calendar days                              │
│ [Glossary: event loop] [Glossary: process per request]   [Confirm]    │
└───────────────────────────────────────────────────────────────────────┘
```

- **Preview** runs a ghost copy of the simulation for 10 sim seconds with the option applied and
  shows the result. The player sees the effect on their own design before they pay.
- The card names the real behavior behind each axis and links to the
  [engineering glossary](/glossary).
- After the first time, the card collapses to one line with the preview numbers.
- The preview shows the settled effect: the changed Nodes start up and warm. The restart is stated
  on its own, as "restarts cold for N s".
- Hovering an option shows its card. Clicking pins it with Confirm and Cancel. Once an option set
  has been confirmed, a click applies the option at once.
- The radar is drawn for every option set. Runtimes and frameworks use the six axes
  [Runtimes](/design/06-runtimes#the-six-axes) defines. An instance family reads the same six axes
  from its RAM per vCPU and its price per vCPU, which 05's family table carries. Throughput is vCPU
  per dollar, memory is RAM per vCPU, and a Burstable box loses tail, resilience, and operability to
  its credit throttle. Velocity sits neutral, because the Stack sets it, not the family.
- Glossary terms on a card are links that open that entry on the wiki, in a new tab.

## Bulk actions

The fix for Upload Labs click fatigue ([Influences](/design/02-influences#why-players-quit)).

| Tool                 | Available from | Effect                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| -------------------- | -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Buy ×1, ×10, Max     | Start          | Buy ×1 buys one size; ×10 buys up to ten at once, and Max buys to the largest affordable size.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| Hold to buy          | Start          | A card's footer button that buys a size must be held for about 0.6 s, while a fill crosses the button; a quick click buys nothing. One hold buys one size, and keeping the pointer down buys no more. Collect and Replace in the footer, and the Inspector's Upgrade and Larger, buy on a click.                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| Upgrade all of type  | Start          | The Inspector's Upgrade all buys one size on every Node of that Node's kind on the board, in board order. It skips the Nodes at their largest size and stops at the first one Cash cannot pay for; the toast names how many grew and what stopped it. One undo entry, one log line.                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Multi-select         | Start          | Shift+click toggles a Node, and Shift+drag on empty space draws a selection box (Shift+Ctrl or Shift+Cmd adds, Shift+Alt subtracts). The selection bar shows the count and acts on all: **Copy**, **Duplicate**, **Box the Nodes**, **Sell** and **Save as Playbook**. **Box the Nodes** draws a dashed, labeled box around two or more Nodes, under the belts. A box of one Component group takes that group's name and color: Data, Compute, Edge, and so on. A mixed box is Box 3. A Node is in at most one box, selecting a boxed group and pressing the button again takes the box off, and the Nodes stay. The box is the Data Group: its Databases hold one dataset, and a box of two or more Single Databases turns them to Sharded. |
| Copy and paste       | Start          | Duplicate a selection with its links and settings, including links to Nodes outside it. A paste keeps links inside the selection and to Users, Payments, and Analytics                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| Autoscaler           | Series A       | Capacity follows demand ([Components](/design/05-components#autoscaler))                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| Policies (Autopilot) | Legacy         | Rules such as "keep App Servers below 70% at peak" and "queue the cheapest Study"                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| Playbooks            | Legacy         | Place a saved design in one action ([Exit and Legacy](/design/13-prestige#playbooks))                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |

Rule: no action needs more than five repeated clicks without a bulk alternative.

## Panels

| Panel     | Opens with   | Contents                                                                                                                                   |
| --------- | ------------ | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Inspector | Click a Node | All numbers for the Node, its Parts, options, history, and Tradeoff cards                                                                  |
| Research  | `R`          | The tree by track, the Insight bottleneck, and its lever ([Research screen](#research-screen))                                             |
| Dashboard | `D`          | Charts over time, with its template variables, compare line and table view ([Observability](/design/12-observability#the-dashboard))       |
| Team      | `T`          | Teams, engineers, the Services and the carve-out, the backlog, policies, each Team's morale, DORA metrics, and the levers its Features own |
| Cost      | `$` only     | Burn by line, Revenue, and the margin ([Economy](/design/09-economy#the-cloud-bill))                                                       |
| Inbox     | `I`          | Mail: advice, offers, and reports ([Mail](/design/18-mail))                                                                                |
| Incidents | `D`          | The running Incident and its Postmortems with their three times, as a Dashboard row ([below](#company-and-incidents-panels)).              |
| Company   | `D`          | Cash, runway, the Team's shape, and the funding history, as a Dashboard row ([below](#company-and-incidents-panels))                       |
| Churn     | Users on HUD | The [Churn breakdown](/design/12-observability#the-churn-breakdown) by region                                                              |

### The Services card

The Team panel opens with the Company's Services ([Services](/design/08-team-and-velocity#services)),
one row per codebase. A row carries its name, a badge naming the team that owns it, its KLOC, tech
debt and Burn, its Stack as a language select and a framework select, and the Features it carries.
Changing either select starts that Service's migration, and both are disabled while one runs. A
`Setting up` badge marks a Service whose setup is still on the backlog. Burn is its share of the Company's total Burn, in
proportion to its share of the codebase. The row rings when an
incident names it, and a `Paged` badge marks the Service whose code broke. The starting Service's
row says it carries every Feature no other Service names. With Service boundaries and more than one
team, each row also holds a **Move to** select. Choosing another team queues a handoff on the
backlog, and the Service changes hands when it ships
([Ownership](/design/08-team-and-velocity#ownership)).

With Carve out a Service, the card holds a **New Service** fold: a name field, a language select, a
framework select, and a `Set up · 4 DH` button. The Service starts empty, and its setup is a backlog
item; no App Server can run it until the item ships. Below it sits a **Carve out a capability**
fold. It opens on a traffic
bar: one slice per kind the Company serves, sized by its share of traffic and drawn in the kind's
packet color. Under the bar, a legend groups the kinds by the Service that serves each one, under
that Service's stack logo. The player picks kinds by clicking a slice or a legend entry, and a
picked slice lifts out of the bar. A **From** row shows the source Service with a dot per picked
kind, and a **To** list shows each Service other than the starting one as a card with its stack
logo. The button says what the carve-out costs (`Carve out · 4.3 DH`), with the picked kinds' share
of traffic and KLOC beside it, and while the form breaks a rule it is disabled and says why. A
target that no App Server runs is refused, because its kinds would have nowhere to go. Each picked
kind arrives on the backlog as its own split item; a kind moves when its item ships.

Above the Features tiles, a **Build in** select appears once the Company has two Services. It sets
which Service the next queued Feature is built in, and each tile's Dev Hours follow that Service's
Stack. The Dashboard's Service drop-down narrows the per-kind panels to that Service's kinds
([Observability](/design/12-observability#the-dashboard)).

Each Team card carries a **Morale** row. It shows that team's morale and the mood of its engineers.
The morale line reads `Steady` or `Layoff · 10% slower for 6 d`; a team that has just held an
offsite reads `Steady` while the other teams keep the hit. The mood line reads `Everyone content`
or names the engineers who are unhappy or in a slump. **Team offsite** spends one signing fee per
engineer on that team to clear its morale hit and bring its engineers back to content, then waits a
calendar week before that team can go again. The button is disabled while the team is content, the
Company cannot pay, or the team's cooldown runs; the row says which.

Below the Services card, a **DORA metrics** card shows deploy frequency, lead time for changes,
change failure rate, and failed deployment recovery time (MTTR) once a CI/CD Pipeline is placed
([Deploy frequency](/design/08-team-and-velocity#deploy-frequency)). It reads nothing in a Sandbox
and nothing before a Pipeline, because the one shared pipeline has nothing to measure yet.

### The Live column

A live Feature's card shows what its users have and what Analytics reads from it. A Feature that owns
a Product lever also shows the lever's step and the share its kind takes. The card carries up to
three readings:

- Adoption, such as `63% adopted` ([Adoption](/design/08-team-and-velocity#adoption)).
- Measured lift, once `ab-testing` is done and its rollout leaves a holdout: `Lift +20% ±4% · Wins`,
  `· Loses`, or `· Too early` while the interval still contains zero
  ([Measured lift](/design/08-team-and-velocity#measured-lift)).
- A negative lift, when the Feature's roll landed a Loss. It can read `· Loses` once the interval
  clears zero below it ([Outcomes](/design/08-team-and-velocity#outcomes)).

The column's header shows the share of the Team's Dev Hours that keeps those Features running, such as
`Upkeep 12% of Dev Hours` ([Upkeep](/design/08-team-and-velocity#upkeep)). It shows nothing while the
Company has no live Feature. Each live Feature's card also carries a **Remove** button. Removing a
Feature deletes its code and ends its upkeep, which a flag turned Off does not do.

A teammate's Mail carries the buttons its thread needs (18 "Teammates"):

- **Approve** and **Later** on a blocked item.
- **Give time off**, **Raise salary**, and **Accept resignation** on an unhappy engineer.
- **Patch now**, **Queue the patch**, and **Open Team** on a proposal to patch.

Every one names where it goes when hovered, as every button does
([Interface rule 3](#interface-rules)).

## Company and Incidents panels

Both are rows of the [Dashboard](/design/12-observability#the-dashboard), not panels with keys of
their own. They use the Dashboard's vocabulary, a table with coloured cells and an LCD bar, so the
player reads the Company beside the charts of its system. They add no Chart and no new
metric: every figure comes from the Game, the Ledger, or the Inbox. Two figures are derived: runway,
Cash divided by net Burn, which [Economy](/design/09-economy#runway-and-running-out-of-cash) defines,
and the SLA credit, 10% of subscription revenue while the trailing week misses the target the Venture
signed ([Incidents](/design/11-incidents#slos-and-error-budgets)).

**The Company row** does not appear in a Sandbox or a Challenge, because neither has a Company.

| Panel   | Shows                                                                                                                                                                                                                                                                                 | Reads                                                                                                                             |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| Money   | Cash and its series over the Dashboard's range, Revenue per second, Burn per second, their net, Payroll, Equity, Runway in 30-day months (∞ while revenue covers the bill), SLA credits while an SLA is paying them, and while Cash is short, the bridge's grant, dilution and Accept | `Game.cash`, `Game.equity` and `Game.bridge`; the Ledger's `revenue`, `burn`, `salaries` and `subscriptions`; the Samples' `cash` |
| Team    | Each Team's kind, headcount with the founder included, effective engineers, velocity, and Dev Hours per real minute, with a layoff's morale hit named while it runs                                                                                                                   | `Game.teams`, `Game.engineers` and `Game.moraleUntil`; the Ledger's `velocity` and the Team's own output                          |
| Funding | Every round the Company entered, newest first: the Users milestone, the grant and dilution after its Mutators and perks, the answer, and when it happened                                                                                                                             | `Game.stage` and `Game.founding`; the Era catalog; the Inbox's term-sheet Thread                                                  |

The funding row's time and answer come from the Inbox, the only record the client keeps of when a
round happened. The Game holds no round time, and a round raised from the funding offer panel
leaves no answer, so that row reads "—". The Game records whether the current Era began with a
declined round and nothing about past rounds. The last row is the IPO: its grant reads "Public
market" and its answer "Listed", because it pays Burn rather than a fixed grant and cannot be
declined. The funding history is read from the Inbox.

The Money card carries the Cash series under its figures: one point per Sample, on the Dashboard's
time range, so the player sees Cash fall through the Garage and step up at a round. The last point is
the Cash the row above it shows. A Sample from a save made before the field holds no Cash and reads
0, so a loaded save's oldest series starts flat and fills in as the clock runs.

**The Incidents row** appears when an Incident is running or the Game holds a Postmortem.

| Panel             | Shows                                                                                                                                                                                              | Reads                                                                                                                    |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Running Incident  | The incident's kind, SEV, target, elapsed and total run as an LCD bar, MTTD and MTTA so far, MTTR so far, users lost, revenue lost, and failed requests                                            | `Game.incident`, `Game.time` and `Game.users`                                                                            |
| Incident history  | One row per Postmortem, newest first: incident, SEV, target, run, MTTD, MTTA, MTTR, users lost, revenue lost, failed requests, and the action item with whether it is owned                        | `Game.postmortems` and `Game.researched`                                                                                 |
| Postmortem        | The chosen row's cause, run, MTTD, MTTA, MTTR, cost, prevention, and the action item's state                                                                                                       | The chosen `Postmortem`, the incident catalog, and the research catalog                                                  |
| Incident timeline | One lane per Postmortem, from the second its run began to the one it ended at, split at its first signal and its acknowledgement and tinted by its SEV, with the running Incident as the last lane | `Game.postmortems` (`endedAt`, `duration`, `mttd` and `mtta`), `Game.incident` and `Game.time`; the rows the Charts draw |

Choosing a row is Dashboard view state: it changes no Game state, adds no undo entry, and writes no
log line. The Game keeps its last four Postmortems, so the history reaches back that far.

Below the two cards, the Incident timeline places each Postmortem on the Dashboard's time axis: one
lane per Postmortem, named for its Incident and tinted by its SEV, from the second its run began to
the one it ended at. A lane splits where the incident loop does. The span before the first signal is
grey and reads "not seen": the Company was failing requests and nobody had noticed. The span from
that signal to the acknowledgement is blue and reads "awaiting ack". The rest of the run keeps its
SEV colour, so the player reads at a glance how much of a run was missed, how much went unanswered,
and how much was worked. Each block's tooltip names its phase and its length, and the legend carries a
swatch for each phase and each SEV on the axis. Its axis is the rows the Charts above draw, so a run
lines up with the traffic beside it and slides left as time passes. A save that kept no Chart
history has no axis, so the lane reads "No run in this range." until the Charts fill. A run that
ended before the axis began is left out, and so is a Postmortem from a save made before the field,
which has no end time to place. The Game keeps its last four Postmortems, so the history reaches
back no further than them. The running Incident is the last lane, drawn from where it started to
now, and its phase follows the loop live. It is grey until its first signal lands, blue until a
player or the rotation answers, and its SEV colour after that.

Neither row needs a key of its own, and neither is a panel: `D` opens the Dashboard that holds them,
beside the charts of the system. The Dashboard's scroll area takes focus when the panel opens, and
`Tab` reaches it too, so a keyboard player scrolls down to these last rows; a focus ring shows where
the keyboard is.

The three times come from the Game: an Incident records the second its first signal landed and the
second it was acknowledged, so the Postmortem keeps an MTTD and an MTTA beside its MTTR
([Incidents](/design/11-incidents#the-incident-loop)). A run that never signalled shows a dash for
MTTD, and one nobody answered a dash for MTTA, as does a Postmortem from a save made before the
fields. A Postmortem from such a save, or one whose times the Game never recorded, draws one SEV bar
for the whole run, so the lane never invents a phase. The card, the two tables and the timeline's two
leading spans all read the same fields, so they agree.

`anomaly-detection` adds a forecast line at tomorrow's peak and halves the pager's hold.

## Research screen

- A fullscreen panel in three parts: the list of tracks, the tree of the shown track, and the detail
  of the focused item. It shows one track at a time, so a long track such as Runtimes has the whole
  tree to itself. The cost is that a prerequisite in another track is not on screen with the item
  that needs it.
- The track list names every track with its icon, the count of items owned out of its total, and the
  count of items ready to study. A dot on a track's icon marks a track that holds part of the
  focused item's chain, which is how a prerequisite in another track shows. On a narrow window the
  list becomes a row above the tree that scrolls sideways.
- The tree reads from left to right. Each column is an Era, a strip along the top names the columns
  and marks the current Era, and a track keeps only the Eras it has items in.
- An item is its icon with its name under it. A check marks an owned item, a meter shows a queued
  Study's progress, and a warning marks an item that a Postmortem's open action item names. Cost,
  duration, and unlocks stay in the detail, so the tree is icons and names only.
- A line joins an item to the first prerequisite it has in its own track. Focusing an item lights
  its whole chain and draws the lines to its other prerequisites in the track. The detail lists
  every prerequisite, and selecting one there shows its track.
- Locked items are visible and greyed, so the player can plan one Era ahead. Items beyond the next
  Era are faded and do not open. The screen opens scrolled to the focused item.
- A pressed mouse drags the tree, as it drags the board, so a player on a trackpad pans in both
  directions with one gesture. The wheel and touch scroll it as well. A drag that starts on an item
  does not select it.
- A search box above the track list finds items by name, description, or track. It marks each hit
  in the tree, fades the rest, and replaces each track's ready count with its count of hits. `Enter`
  moves to the next hit, changing track when the hit is elsewhere, and `Esc` clears the search.
- The detail shows the focused item's description, its cost as one row per recipe pool, its
  duration, what it requires, and what it leads to. On a phone it is a sheet over the bottom of the
  tree.
- A queue of up to 8 Studies. The running Study shows its progress, the pool that limits it, and the
  lever that raises that pool.
- The queue header names the Team that boosts the running Study and shows the speed it reaches, or
  **Assign team** when no Team boosts. A pause icon marks a Team whose domain effect is on hold, and
  its tooltip names the effect. The Team card carries the same control, with the multiplier and the
  reason it cannot boost: no Study, a role change, backlog work, no engineers, or a track the Team
  cannot help.
- Each recipe pool shows the rate the Study draws and the rate the pool earns. A pool that limits the
  Study is marked, and its row carries the lever's steps and **Build**, which queues the next step on
  the backlog with its Dev Hours and growth cost.

### Insight pools

Each Insight pool has its own icon, like a Factorio science pack, so the player reads a recipe at a
glance instead of reading labels.

- The icon's colour is the request kind's particle colour on the board, so a `buy` particle and
  `buy` Insight look the same. Failure Insight has its own colour, which no request kind uses.
- Each icon also has its own shape, so pools differ without colour. Its accessible name is the
  pool's name, such as "Checkout Insight".
- The same icon appears everywhere a pool appears: recipe chips, the HUD, the Analytics card, and
  Mail.

A pool's row also carries its Product lever, when its kind has one. The card names the kind's
Insight, gives the rate the pool earns against the rate the Study needs, and says what the next step
reaches in share of traffic and what it costs in user growth. **Build** queues the next step on the
backlog, and the Team panel shows it as a product item. A step that is still shipping reads
"Shipping". A step whose Era has not arrived is greyed, and the card names the Era that opens it.
**Remove** takes the last step off and returns half its Dev Hours.

## Notifications

Advice and offers are Mail ([Mail](/design/18-mail)). The rules below cover what stays on the Board.

- Banners share one lane at the top of the board and several can stack at once. Incidents take
  priority.
- No sounds or popups for routine events. A refused action answers with one low pulse, and the
  warning triple is for what the factory raises: a new alarm, or a change that made things worse.
  An incident has its own klaxon, and an Era milestone its whistle.
- The running Board plays itself, in one tempo and in C major pentatonic. Each busy Link (the
  eight busiest on the tab) is a voice whose Request kind picks its note and whose rate sets how
  many notes it plays in a bar. Packet rain and a quiet drone grow with traffic. Apdex below its
  target turns the harmony minor, failing calls spill, and a Node that goes down powers off.
  Layers join as the Milestone nears, an Incident takes the music over until it resolves, and a
  new voice or a raised round lands on the next beat. A pause stops it.
- Every tone in the one-shot sounds is in the same key, with C6 as home. Collecting Cash in a
  streak climbs the scale to the octave.
- Sound has two levels: Settings › Volume slides the effect mix from silent to full, and Settings ›
  Music sets the Board's music under it. Mute sound, or `M`, silences both. All three are saved
  with the other preferences.
- Era transitions use a full-screen card with an illustration of that Era's machines (one more machine in each Era, joined by cables), the new kinds and the new problem in one sentence. One
  click to continue.

## Accessibility

- Request kind colors pass contrast checks, and each kind's packets also carry one of four shapes
  (circle, square, triangle, diamond), so colour is not the only cue. Kinds that share a colour
  share a shape, and the Inspector's request list draws the same mark beside each name.
- Status uses icons and shapes as well as color: a dot, a triangle, a square, and a cross on the
  medallion.
- Reduced motion: particles stop, and every busy link shows still arrows with the rate it carries
  ("420/s") on a small plate. A still belt draws the arrows in place of its chevrons, so its flow
  is read once, not twice.
- Most actions have a keyboard shortcut, and the board supports keyboard navigation between Nodes.
  A list that the canvas cannot give names every Node on the board in board order, with its kind,
  its size, and its load. It stays hidden until a keyboard player tabs into it, and each entry is a
  button that opens that Node's Inspector. So the board is usable without seeing the canvas.
  The keyboard also places: with a part in hand, `Enter` drops it in the next free spot, as a click
  on the board does. `L` starts a link from the selected Node, the arrows pick the other end, and
  `Enter` or `L` joins them; `Esc` cancels. `Shift+T` tidies by zone, `Shift+F` fits the board, `F` toggles fullscreen,
  `Shift+Arrows` nudges the selection, `I` opens the Inbox, and `Enter` confirms a pinned Tradeoff
  card that has a preview. `Esc` closes the topmost layer first and opens the Menu when nothing is
  open.
- A click on a Link selects it and shows an **x** badge at its middle. Clicking the badge, or
  pressing `Delete`, cuts the Link. A click alone never cuts it.
- The Dashboard's Table view turns each time series into the table of the figures it plots: one row
  per time, one column per series, formatted as the Chart formats them, under a caption naming the
  Chart and its unit. A screen reader reads the numbers a plot cannot say, and any player reads an
  exact figure. Its Controls are in [Observability](/design/12-observability#controls).
- Text at 150%. Settings › Text at 150% multiplies the interface's type by 1.5 through the
  `--type-scale` token, so rows, panels, and the HUD keep their boxes while their text grows. The
  board's cards scale with the board's zoom instead, because they are drawn on the canvas. The
  Research tree is the exception: its item cells and the spacing between them grow by the same 1.5.
  A name too long for one line wraps onto a second inside the taller cell.

## Save

- Autosave to local storage every 5 sim seconds and on every Era change, per Company.
- The player names each Company and picks its logo before founding it.
- Any number of Companies are kept; the Companies page lists them and opens, or deletes, one.
- Each Company file carries `format`, the save format version. A file without this build's format
  is set aside and reported, not decoded. There is no migration from pre-public saves.
- Export and import as text: Settings › Copy save as text puts the save on the clipboard as one line
  (`QSV1:` and base64url JSON). Settings › Import a save asks for one and opens it. The title
  screen's settings carry the same two rows. The line carries the save format in front, so a string
  from another format is refused with the formats named instead of being read as this build's. An
  import replaces the open Company's game, and is refused in a Sandbox or a Challenge, which have no
  save.
