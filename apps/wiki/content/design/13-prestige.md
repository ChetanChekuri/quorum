---
title: 13. Exit and Legacy
summary: The prestige layer: Exits, Legacy, Ventures, and Mutators.
section: design
order: 13
---

A company ends in an **Exit**, and the Exit pays **Legacy**. Legacy buys permanent perks. Every
**Venture** and **Mutator** is open when the player founds a company, so the rules of a company are a
choice rather than a purchase. This is the idle game prestige pattern
([Influences](/design/02-influences#idle-game-theory)). Ventures and Mutators keep each company
different, which answers the Upload Labs complaint about repetition.

## Exits

| Exit        | Available from    | Payout basis                  | Multiplier                  | Notes                                                   |
| ----------- | ----------------- | ----------------------------- | --------------------------- | ------------------------------------------------------- |
| Acqui-hire  | Series A          | Equity × min(valuation, $50M) | 0.5                         | Ends early. Good for a fast restart with a new Venture. |
| Acquisition | Series B          | Equity × valuation            | 1.0                         | The buyer pays the current valuation.                   |
| IPO         | Pre-IPO checklist | Equity × valuation at listing | 1.5                         | Continues into the Public Era.                          |
| Step down   | Public            | Equity × current market value | 1.5, + quarter streak bonus | Ends the company from the Public Era.                   |

```latex
\begin{aligned}
\text{payout} &= \text{equity} \times \text{valuation} \times \text{exit multiplier} \\
\text{legacy} &= \operatorname{floor}\left(\sqrt{\text{payout} / \$1{,}000{,}000} \times \text{founding multiplier}\right)
\end{aligned}
```

| Payout       | Legacy |
| ------------ | ------ |
| $1 million   | 1      |
| $100 million | 10     |
| $1 billion   | 31     |
| $10 billion  | 100    |
| $100 billion | 316    |

The table is for a founding multiplier of 1. The multiplier is the Venture's Legacy multiplier times
one plus the sum of the Mutators' shares ([Ventures](#ventures), [Mutators](#mutators)).

The square root is the common prestige curve. Each Exit is worth more than the last, but not
exponentially more, so the player keeps a reason to improve rather than repeat
([Balancing](/design/16-balancing#prestige-curve)).

**What resets.** Cash, Insight, Dev Hours, users, research, the board, the team, the product levers,
and Equity.

**What stays.** Legacy, Legacy shop purchases, Playbooks, achievements, Challenge results, and the
engineering glossary entries the player has discovered.

## The Legacy shop

| Perk                    | Levels | Cost (★) per level | Effect per level                                                                                                                                                                                                           |
| ----------------------- | ------ | ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Angel network           | 5      | 2, 5, 9, 18, 36    | Starting Cash ×2                                                                                                                                                                                                           |
| Alumni network          | 5      | 3, 7, 14, 27, 54   | +1 starting engineer (from the Pre-seed Era)                                                                                                                                                                               |
| Institutional knowledge | 10     | 6 each             | Keep one researched item of your choice through the next Exit                                                                                                                                                              |
| Pattern recognition     | 5      | 5, 9, 18, 36, 72   | Insight +20%                                                                                                                                                                                                               |
| Founder's reputation    | 5      | 5, 9, 18, 36, 72   | User growth +10%                                                                                                                                                                                                           |
| Better terms            | 5      | 7, 14, 27, 54, 108 | Dilution per round −2 points                                                                                                                                                                                               |
| Night shift             | 3      | 6, 17, 51          | Dev Hours +10% per level: the team runs a second shift                                                                                                                                                                     |
| Time dilation           | 2      | 23, 90             | Unlocks 20× and then 40× speed                                                                                                                                                                                             |
| Playbooks               | 4      | 6, 17, 51, 152     | Playbook slots: one free, then 2, 5, 10, 25 ([Playbooks](#playbooks))                                                                                                                                                      |
| Autopilot               | 3      | 11, 34, 101        | Policies, each a switch in the Team panel: queue the cheapest Study; hire while payroll is under a quarter of revenue; buy the next size for App Servers above 70% load                                                    |
| War stories             | 3      | 9, 27, 81          | Open action items raise incident odds by half as much                                                                                                                                                                      |
| Head start              | 3      | 28, 84, 253        | Start the next company in the Pre-seed Era, then in Seed, then in Series A, with that Era's Cash, Equity, Users and research, and a Design that has a Cache (and a Load Balancer behind a second App Server from Series A) |

The twelve perks cost 1,766 ★ in all. Costs grow so that a full shop takes several Exits, which is
the target for 80 to 150 hours.

## Playbooks

A **Playbook** is a saved sub-design: Nodes, links, Stacks, and settings. It plays the role of a
Factorio blueprint ([Influences](/design/02-influences#factorio)). A Playbook does not carry Product
levers, because a lever is product state rather than hardware.

- The player saves a selection on the board as a Playbook.
- Placing a Playbook places all its Nodes in one action, if the player has the Cash and the research.
  Missing research shows as ghost Nodes.
- Playbooks survive Exits. The second company's first hour is faster because the player places a
  known-good Garage design in one action.
- Playbooks export as a text string, so players can share them.

Playbooks remove the post-prestige tedium that Upload Labs players report
([Influences](/design/02-influences#why-players-quit)).

## Ventures

A **Venture** is the kind of company the player founds. Each Venture changes the request mix, demand
shape, constraints, and incidents. B2B SaaS is the default, and every Venture is open at founding. A
Venture sets the mix, and it can cap a Product lever at its first step when the product change
would erase the Venture's constraint
([Progression](/design/10-progression#product-levers)).

The mix is the Venture's own traffic, not a multiplier on the Era's. A profile gives every request
kind a share and sums to one, and each Era masks it to the kinds that Era serves: the Garage opens on
pages and reads for every Venture, and a Series A company carries video only once the Video Feature
ships. The profile is in `catalog/ventures.ts` and its shares, kind by kind, are on
[Ventures](/ventures).

| Venture             | Demand shape                                           | Traffic                                                      | Constraint                                                                                                     | Signature incident          |
| ------------------- | ------------------------------------------------------ | ------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------- | --------------------------- |
| B2B SaaS (default)  | Office-hours peak (12\:30), weekend 0.2×               | The Era's mix                                                | SLA credits from Series B                                                                                      | Big tenant hot shard        |
| Consumer social     | Evening peak, weekend 1.15×, viral spikes              | Feeds and video; reads far outnumber writes                  | Very low value per request; huge volume                                                                        | Celebrity post              |
| Fintech             | Business hours, month-end peaks                        | Checkouts and writes; a webhook per settled charge           | Any `stale` on money kinds is a compliance fine                                                                | Double charge               |
| Streaming media     | Evening peak, premieres                                | Video is most requests; egress decides the margin            | Egress dominates the bill                                                                                      | Premiere spike              |
| Game backend        | Evening peak by region                                 | Realtime messages; a state write for each session            | `rt` Apdex T 50 ms; regions matter from Series A                                                               | Launch day                  |
| AI startup          | Flat, with launch spikes                               | Prompts and uploads; batch jobs and reports                  | GPUs are scarce; inference cost decides margin                                                                 | GPU shortage                |
| E-commerce          | Daily, with a yearly event                             | Catalogue pages and site search; checkouts are a small share | One scheduled sale event per calendar month at ×20 demand                                                      | Flash sale                  |
| Developer platform  | Flat, bursty clients (peak 20\:00, ±10%)               | API reads and webhooks; the dashboard is a small share       | No naive retries on any Link: customers write their own retry loops                                            | Retry storm from a customer |
| Healthcare          | Business hours (12\:30), weekend 0.3×                  | Reads and writes; patient lookups and charts                 | Data Components stay in the home region from Series A                                                          | Audit finding               |
| Ad tech             | Flat, enormous (peak 20\:00, ±5%)                      | Bid requests; crawlers and verification follow               | A request whose mean passes 100 ms earns nothing (real-time bidding deadlines)                                 | Latency regression          |
| Bootstrapped indie  | Any                                                    | The Era's mix                                                | No funding rounds. Equity stays 100%. Salaries from revenue only.                                              | Runway                      |
| Government contract | Business hours (12\:30), weekend 0.1×, deadline spikes | Pages and records; forms that arrive as uploads              | Must use Java or C# for the core service; long procurement for new Components (placement takes 1 calendar day) | Deadline day                |

Every profile gives every kind a share, because a kind with none would dry up its Insight pool and
stall a default recipe ([Progression](/design/10-progression#recipes)). The shares follow the shape
each kind of company runs in production: an OLTP system is usually half reads and under a third
writes, a social feed reads tens of times for every post, a checkout is a fraction of the requests
that lead to it, and a bid is answered inside 100 ms or not at all. The value multiplier keeps each
profile earning what the slice tuned for that Venture, so the shapes change the Design the Venture
needs rather than the money it makes.

Four Ventures cap a lever. Fintech caps `buy` at the first step, because a regulated checkout cannot
become an upsell. AI startup caps `ai`, because GPUs are scarce. Healthcare caps `upload`, because
patient data stays minimal. Government contract caps `push`, because a public service does not send
marketing. A capped lever still has its first step, so the pool is not stuck; it just cannot become
the product's main surface.

Every Venture has its demand shape and its rule. Developer platform, Healthcare, Ad tech, and
Government contract also have their signature incident. So do the other Ventures, with one exception:
Bootstrapped indie's row names Runway, which is a figure rather than an incident, so it has none.
Four of those eight enforce the rule their row names: Bootstrapped indie's no-funding rule, and the
three below. Consumer social's celebrity post is the **Hot key** incident, and its own row names what
the player meets.

What each Venture starts with:

| Venture             | Cash | Equity | Stack and research                 | Legacy × | Signature incident   |
| ------------------- | ---- | ------ | ---------------------------------- | -------- | -------------------- |
| B2B SaaS            | $300 | 100%   | The Garage's                       | 1.0×     | Big tenant hot shard |
| Consumer social     | $300 | 100%   | The Garage's                       | 1.1×     | Hot key              |
| Fintech             | $300 | 100%   | The Garage's                       | 1.3×     | Double charge        |
| Streaming media     | $300 | 100%   | The Garage's                       | 1.2×     | Premiere spike       |
| Game backend        | $300 | 100%   | The Garage's                       | 1.3×     | Launch day           |
| AI startup          | $300 | 100%   | The Garage's                       | 1.3×     | GPU shortage         |
| E-commerce          | $300 | 100%   | The Garage's                       | 1.2×     | Flash sale           |
| Developer platform  | $300 | 100%   | The Garage's                       | 1.35×    | Retry storm          |
| Healthcare          | $300 | 100%   | The Garage's                       | 1.4×     | Audit finding        |
| Ad tech             | $400 | 100%   | The Garage's                       | 1.3×     | Latency regression   |
| Bootstrapped indie  | $300 | 100%   | The Garage's                       | 1.4×     | None                 |
| Government contract | $900 | 100%   | Tomcat, and `lang-java` researched | 1.5×     | Deadline day         |

All twelve Ventures start in the Garage, and the Head start perk still opens Pre-seed.

The game owns Cash, Equity, the demand curves and amplitudes, the traffic profiles, the market and
value multipliers, and the Legacy multipliers. This document sets the rest: the 100 ms bid deadline, the
Java-or-C# rule, calendar-day procurement, Series A residency, the no-naive-retry rule, the Series B
SLA, realtime regions from Series A, scarce GPUs, and the signature incidents. The SLA's one SLO level
and the AI startup's two GPU Nodes are the game's own.

Each signature incident hits for a few minutes:

- A hot shard costs three times the CPU per query.
- A premiere lifts video four times.
- A launch day lifts realtime six times.
- A flash sale lifts checkouts ×20.

The rule of each Venture is enforced where the player meets it. Developer platform refuses
`naive` retries on a Link (`retryRefusal`). Healthcare refuses to place a data Component outside the
home region from Series A (`venturePlaceRefusal`). Ad tech's requests earn nothing once the kind's
mean latency passes its deadline (`earnsInTime`). Government contract refuses a runtime that is not
Java or C# (`runtimeRefusal`), and a bought Component runs a calendar day after it is paid for
(`placedLife`).

Three of the older Ventures have their row's rule too. B2B SaaS signs its SLA from Series B: the
availability target it is held to moves one level above the Era's (`sloOf`), so its error budget is
the contract's and a missed week is a breach. With Enterprise sales researched, that breach pays
credits back at 10% of subscription revenue while the week is short
([Economy](/design/09-economy#sla-credits)). Game backend keeps one Realtime Hub per region from
Series A (`venturePlaceRefusal`): realtime is served where the players are. AI startup may hold two
GPU Nodes, whatever their size, and resizes them rather than buying more
(`venturePlaceRefusal`): GPUs are scarce.

The other four rows name a rule that is not a refusal or a target. Each runs in the Simulation:

- Consumer social's constraint is its market shape: a little over half the value per request and
  twice the market (`value` 0.55 and `market` 2 in `catalog/ventures.ts`, read by `features.ts`), and
  viral spikes come twice as often (`spikeWeight`).
- Streaming media's egress dominates the bill: video is more than a third of its requests, and every
  byte leaving the Design bills three times the price (`egress`). The Egress Shock achievement asks
  for the bill.
- Fintech's compliance fine charges 20 times the value of a request for each stale answer to a money
  kind (`read`, `write`, `buy`), as `fines` on the Ledger, taken from Cash beside Burn.
- E-commerce's sale is on the calendar: every 30 calendar days, at noon, for two calendar hours,
  `buy` demand is ×20 (`saleOf` in `calendar.ts`). The Flash sale stays the Venture's signature
  incident, at the same ×20.

A signature incident weighs four times as much for its own Venture (`SIGNATURE_WEIGHT`) and keeps a
weakness of 2 (`SIGNATURE_WEAKNESS`), so it can fire on a well-built Design. Six incidents exist only
as signatures: Latency regression, Deadline day, Big tenant hot shard, Premiere spike, Launch day and
Flash sale. No other Venture's weakness can start them. Retry storm, Audit finding, Hot key, Double
charge and GPU shortage stay general incidents, so Developer platform, Healthcare, Consumer social,
Fintech and AI startup meet theirs four times as often.

Ad tech serves the bid request kind the design names (value $0.001, Apdex T 100 ms). The kind arrives
with the Series A mix, and three of every ten requests Ad tech serves are bids, so its Earn per
request follows from the kind rather than from a `page`/`read` stand-in. Its 100 ms deadline is still
checked against the mean latency of every kind it serves, and the bid kind's own Apdex target is that
same 100 ms.

Each Venture has its own Legacy multiplier (1.0× to 1.5×), shown before founding.

## Mutators

A **Mutator** is an optional rule that makes a company harder in exchange for more Legacy. Every
Mutator is open at founding, so a player can pick the rule that teaches the lesson they want. Each one
adds a Legacy multiplier.

| Mutator                 | Rule                                                                                      | Legacy |
| ----------------------- | ----------------------------------------------------------------------------------------- | ------ |
| Chaos Monkey            | Instance failures are four times as likely, from the Seed Era                             | +25%   |
| Hacker News front page  | Traffic spikes are three times as frequent                                                | +15%   |
| Legacy monolith         | Start with a large PHP codebase: migrations cost 3× and tech debt starts at 40%           | +20%   |
| One region forever      | Multi-region is disabled                                                                  | +20%   |
| No caches               | The Cache and CDN are disabled                                                            | +40%   |
| Shared tenancy          | Noisy neighbours steal up to 30% of an instance's CPU, redrawn every 30 sim seconds       | +10%   |
| Tight budget            | Funding grants are halved                                                                 | +20%   |
| Single language         | Every App Server must run PHP                                                             | +15%   |
| Postgres for everything | The Cache, the Wide-column Store, Distributed SQL and the Data Warehouse cannot be placed | +30%   |
| Strict SLO              | The SLO is one level higher in every Era                                                  | +20%   |

"Postgres for everything" is a real engineering argument, and this Mutator lets the player make it.
Postgres can serve `q-search` with full-text search, `ai` lookups with pgvector, and queues with
`SKIP LOCKED`, each with a lower ceiling than the dedicated Component.

## Company history

Each Exit adds a row to the company history: the Company's name, Venture, Mutators, time played, peak users, Exit type,
payout, Legacy earned, final Stack mix, and a snapshot of the board. The history shows how the
player's engineering changed over time.
