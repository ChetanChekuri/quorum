---
title: 8. Team and velocity
summary: Engineers, Dev Hours, features, tech debt, services, and Conway's law.
section: design
order: 8
---

Servers are half of the game, and the people who change them are the other half. Runtime choices
bite in both directions: Rust saves servers and costs engineer time, and Rails saves engineer time
and costs servers. Microservices become a real decision with a real reason, as
[Conway's law](/glossary/conways-law) and [Brooks's law](/glossary/brookss-law)
describe.

The Team system opens in two steps. In the Garage Era the player is the only engineer and produces
Dev Hours. Hiring unlocks in the Pre-seed Era.

## Dev Hours

**Dev Hours** (DH) are the currency of engineering work.

```latex
\begin{aligned}
\text{DH per calendar day} &= \sum_{\text{teams}} \text{effective engineers} \left(\text{team}\right) \times 8 \times \text{velocity} \left(\text{team}\right) \\ &\quad \times \text{policy} \times \text{error budget factor} \times \left(1 - \text{upkeep share}\right) \times \text{Night shift}
\end{aligned}
```

One DH is one engineer-hour. An engineer works 8 hours in a calendar day (the same work window that
limits deploys), so one engineer produces 8 DH per calendar day. The founder produces 0.8 of that,
because the founder also runs the company. Dev Hours follow the Team's calendar, like hiring,
ramp-up, and deploys. The live game runs the Team's calendar 24× faster than the board's (see the
[live tuning](/design/16-balancing#live-tuning)), so an engineer produces 8 DH per real minute.

| Term                  | Source                                                                                                                  |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `effective_engineers` | Headcount after the coordination penalty ([Coordination](#coordination)).                                               |
| `velocity`            | Language × framework × tech debt factor ([Runtimes](/design/06-runtimes#language-profiles)).                            |
| `policy`              | The team policy ([Team policy](#team-policy)).                                                                          |
| `error_budget_factor` | 1.1 with budget to spare, 1.0 normally, 0.5 during a freeze ([Incidents](/design/11-incidents#slos-and-error-budgets)). |
| `upkeep_share`        | The share that keeps live Features running ([Upkeep](#upkeep)).                                                         |
| `Night shift`         | 1 + 0.1 per Night shift Perk level ([Exit and Legacy](/design/13-prestige#the-legacy-shop)).                            |

Dev Hours are spent on six kinds of work:

| Work              | Examples                                                                | Section                                 |
| ----------------- | ----------------------------------------------------------------------- | --------------------------------------- |
| Features          | Onboarding, search filters, recommendations                             | [Features](#features)                   |
| Engineering tasks | Add an index, eager loading, idempotency keys, fix a memory leak        | [Engineering tasks](#engineering-tasks) |
| Migrations        | Change a service's language, carve out a capability, move auth in-house | [Migrations](#migrations)               |
| Debt paydown      | Refactoring sprints                                                     | [Tech debt](#tech-debt)                 |
| Upkeep            | Bug fixes, dependency updates, support for live Features                | [Upkeep](#upkeep)                       |
| Spikes            | Make the running Study faster                                           | [Spikes](#spikes)                       |

Work items sit in a **backlog** with a priority order. Engineers work on the top items in parallel,
up to one item per team at a time. An item can stop before it starts, waiting on something only the
player can give it; the owner writes, and Approve or Later is the answer ([Blocked](#blocked)).

Dev Hours a team does not spend stay in a company-wide **pool**, and the Team panel shows the pool
and its fill rate. **Rush** spends the pool on one backlog item: it pays as much of that item's
remaining cost as the pool holds, so an item finishes without waiting for a team to build it. A Team
that boosts a Study does not fill the pool while it boosts.
Rushed work is hurried work: when the item finishes, it adds tech debt to its Service, 2 points for
every full item's cost the pool paid. A half-rushed item adds 1. Cancelling the item before it
finishes keeps none of that debt, because its code never lands. From Pre-seed, a rushed Feature also
carries a bad-deploy risk into its deploy: 10 points for every full item's cost the pool paid, so a
half-rushed Feature adds 5. The deploy rolls that risk with its usual chance.
The autopilot rushes the item at the top of the backlog, and Add index rushes itself.

## Hiring

| Property     | Detail                                                                                                                                                                           |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Signing cost | One-time Cash: $2,000 × salary multiplier in the Pre-seed Era, scaling with the Era.                                                                                             |
| Salary       | Burn per engineer, multiplied by the language's salary factor ([Runtimes](/design/06-runtimes#hiring-and-salaries)).                                                             |
| Time to hire | Calendar days, multiplied by the language's time-to-hire factor, and −30% with `hiring-pipeline`. A company with services in several languages hires for the service's language. |
| Ramp-up      | A new hire produces 30% for the first calendar week, then 100%. Rails conventions halve the ramp.                                                                                |

### Layoffs and morale

Layoffs refund nothing, end the salary Burn, and cost 10% velocity for a calendar week (morale).
Morale is global: one team's layoff slows every team. An engineer can learn a new language instead
([Learning a Stack](#learning-a-stack)).

A **Team offsite** clears the morale hit for that team and restores its engineers' mood. It costs a
signing fee per engineer on the team, with a minimum of one, and happens at once. Each team can hold
one per calendar week, so a team that offsites right after a layoff gets its own output back while
the other teams keep the hit. An offsite also answers a long freeze, pages, or a pay gap before a
slump Mail arrives.

### Pay and mood

An engineer signs at the Era's going rate, and the salary index keeps climbing. Their pay does not
climb with it: an engineer hired in Pre-seed still earns Pre-seed's rate in Seed, which is half of
what a new hire commands. That is the **pay gap**. A raise pays them the Era's rate and raises the
payroll with them.

Three things wear an engineer's **mood** down, and the game tracks each:

- **A long freeze.** While the error budget is spent and Features run at half speed
  ([Incidents](/design/11-incidents#slos-and-error-budgets)), a calendar week of it takes all of a
  mood.
- **Pages.** Every incident that pages their team costs the engineer a little of it: −0.08, so a
  dozen pages is a slump.
- **A pay gap.** At a full gap, paid nothing against the Era's rate, the mood falls by a third of a
  point a calendar day. At a 50% gap it falls by a sixth.

An engineer at 0.35 mood writes to the player, once per slump. The three answers are theirs to
choose ([Mail](/design/18-mail#teammates)):

- **Give time off**: three calendar days with no Dev Hours, and they come back content.
- **Raise salary**: to the Era's rate.
- **Accept resignation**: they leave, the payroll ends, and there is no layoff's morale hit.

An engineer on time off produces nothing; the rest of the team carries the backlog.

Mood, the page count, and the salary index each engineer is paid at are saved with the Company. A
save from before them has every engineer content, on the Era's rate, with no pages.

### Learning a Stack

An engineer knows one language, the one they were hired for. On a Service that runs another, they
keep 70% of their output: the language is unfamiliar, though they still ship. Rewriting the
Service into a new language therefore leaves the whole team at 70% until each engineer moves to it.

The player can **train** an engineer instead of laying them off and hiring again. Training sends one
engineer to learn one language:

```latex
\begin{aligned}
\text{training time} &= 7\ \text{calendar days} \times \text{time to hire} \left(\text{language}\right) \\
\text{training cost} &= 0.25 \times \text{signing fee} \left(\text{language}\right)
\end{aligned}
```

The Cash goes at once. While they learn, the engineer produces 50% of their output, whatever the
Service runs. When the time is up they take the new language, with its salary factor, and produce
fully on a Stack that runs it. A rare language takes longer to learn for the same reason it takes
longer to hire for ([Runtimes](/design/06-runtimes#hiring-and-salaries)). Training toward the
language of a running migration is the usual case, and the Team panel offers that language: the
migration's target while one runs, else the Service's own.

| Way to move a team to a new language | Cash                       | Output lost                                                       | Morale                     |
| ------------------------------------ | -------------------------- | ----------------------------------------------------------------- | -------------------------- |
| Keep them                            | None                       | 30% for as long as the Service runs the language they do not know | None                       |
| Train them                           | A quarter of a signing fee | Half, for 7 days × time to hire                                   | None                       |
| Lay off and hire                     | A signing fee, no refund   | Nothing while the offer is open, then 30% for a week              | Every team −10% for a week |

An engineer who is already learning cannot start another training, and one cannot train for the
language they already know. The Cash must be on hand, and a Sandbox has no team. Laying off an
engineer in training, or accepting their resignation, ends it with no refund. Pay follows the new
language, so moving an engineer to a cheaper language lowers their Burn, as a rehire would, and
moving to a dearer one raises it. A training in progress is saved with the Company, and a save from
before it has none.

## Teams

Engineers belong to teams. The player creates teams and assigns engineers.

| Team type     | Unlocked                  | Owns                                       | Effect                                                                                                                                                                                                                                                                                                      |
| ------------- | ------------------------- | ------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Product team  | Pre-seed                  | One or more services                       | Produces DH for features and engineering tasks on its services.                                                                                                                                                                                                                                             |
| Platform team | Series A, `platform-team` | Kubernetes, CI/CD, the Service Mesh        | Removes the per-cluster DH tax. Halves deploy time.                                                                                                                                                                                                                                                         |
| SRE team      | Series A                  | On-call, runbooks, incident response       | MTTR −40%: an incident, and the recovery it drives, runs 60% as long. Open action items raise incident odds by half as much. It holds the pager a runbook needs ([Incidents](/design/11-incidents#runbooks)).                                                                                               |
| Data team     | Series B, `data-team`     | The warehouse, CDC, the Vector Index       | `report` and `ai` features cost −30% DH. A CDC pipeline has half the lag.                                                                                                                                                                                                                                   |
| Security team | Pre-IPO, `security-team`  | WAF rules, dependency scanning, compliance | Required for the SOC 2 milestone: the checklist item needs the SOC 2 program research and a Security team with an engineer on it. Halves the weakness that draws a Supply-chain compromise, stacking with Dependency scanning, and doubles the grace before an overdue CVE is exploited into a Data breach. |

Product, Platform, SRE, Data and Security teams exist. A Platform team needs
`platform-team` research, an SRE team `sre-team`, a Data team `data-team`, and a Security team
`security-team`, each with an engineer on it. Their Dev Hours build no backlog: they run the system
instead.

A team's kind also sets the Research tracks it can boost
([Progression](/design/10-progression#research-boost)). A Product team can boost any track, at half a
specialist's rate outside its own tracks. A kind change takes 3 calendar days at half output, its
specialist effect does not count, and the team cannot boost until the change ends.

## Coordination

Communication cost grows with the number of people who must agree. The game models this per team:

```latex
\begin{aligned}
\text{effective engineers} \left(\text{team}\right) &= n / \left(1 + k \times \left(n - 1\right) + \beta \times n \times \left(n - 1\right)\right) \\
k &= 0.08 \\
&\quad \text{by default, $\times$ 0.7 with a structured framework (Spring Boot, NestJS, Symfony)} \\
\beta &= 0.0004
\end{aligned}
```

| Engineers in one team | Effective engineers |
| --------------------- | ------------------- |
| 1                     | 1.0                 |
| 5                     | 3.8                 |
| 10                    | 5.7                 |
| 20                    | 7.5                 |
| 40                    | 8.4                 |
| 80                    | 8.1                 |

Past about 10 people, one team adds little. The β term is the retrograde term of the Universal
Scalability Law: a team above about 48 people produces less than a smaller one. This is the game's
version of Brooks's law: "adding manpower to a late software project makes it later".

## Services

A **Service** is a codebase with its own deploy pipeline and its own Stack, owned by one team. Every
App Server belongs to a Service. The starting company has one Service: the monolith. Workers keep
their own Stack, because they pull `task` from a Queue and serve no other kind
([Runtimes](/design/06-runtimes)).

A Service **carries capabilities**. A **capability** is one Request kind and every Feature that
unlocks it or changes its load, value, payload, or queries: `search` and Search filters are one
capability. Kinds that no Feature brings, such as `page`, `read`, and `search`, start in the starting
Service, so a Company that never splits plays the same, and an old save opens on one Service. A
Feature that touches kinds in two capabilities goes with the kind it unlocks. When it unlocks none,
the player picks.

A new App Server runs no Service. It serves nothing until the player deploys a Service to it, and no
balancer sends to it, because nothing listens on it. The Garage's first App Server starts on the
monolith, and a copy runs its source's Service.

Research "Carve out a Service" (Seed) lets the player **set up** a new Service: a name, a language,
and a framework, with no code. The setup costs 4 DH on the backlog, and no App Server can run the
Service until it ships. The player then deploys it to App Servers, builds Features in it, and
**carves** capabilities into it from other Services. A carve-out needs an App Server that runs the
target. The team that owns the starting Service owns the new one, so a new Service adds a codebase,
a deploy timer, and a blast radius, but no team. Research
"Service boundaries" (Series B) lets the player give a Service its own team, and that is where the
coordination gain below comes from.

```latex
\begin{aligned}
\text{move DH} &= f \times 0.5 \times \sum_{\text{Features moved}} \text{DH} && \qquad \text{at least 0.5 DH, to a tenth} \\
f &= 0.3 \quad \text{when the target Service runs the same language} \\
f &= 1.0 / \text{velocity} \left(\text{target language}\right) \quad \text{when it does not}
\end{aligned}
```

The 0.5 is the codebase's KLOC per Dev Hour. Moving Checkout, 320 DH, into a PHP Service from a PHP
monolith is 48 Dev Hours. Moving it into a Rust Service is a rewrite: 1.0 / 0.60 × 160 KLOC, or about
267 Dev Hours. The Dev Hours go on the backlog as one **move** item, owned by the team that owns the
target Service, and the moved code leaves the codebase it came from. A move into a new language is
a language migration of that capability, so it shifts traffic in the same steps
([Migrations](#migrations)).

A **new Feature** goes to the Service the player picks, and a Feature that changes a kind another
Service holds goes to that Service. The target Service's Stack velocity applies to the Feature's Dev
Hours, so the same Feature costs about half as much in Python with FastAPI (1.15 × 1.30) as in Rust
with Axum (0.60 × 1.15). Background Features (digests, exports, notifications, webhooks, push) are
built in the language of the Workers that pull their `task`.

Each Service deploys on its own timer and rolls its own bad deploy. The odds come from its owner's
policy and its own tech debt, not the Design's. One shared CI/CD Pipeline still sets the cadence and
strategy for every Service, so two Services on the same policy deploy about as often. The difference
is that a bad deploy on one Service never waits behind another's and never pulls it down.

Moving a Node to another Service redeploys it on that Service's Stack, so it recovers capacity
before it serves again. The Team panel lists each Service's Nodes and the Load Balancers that send
traffic to them. Burn is still reported per Service in proportion to its share of the codebase
(KLOC), not from its Nodes. A Stack change migrates one Service and the App Servers that run it.

A team that owns Services in more than one language loses 10% velocity for each language past the
first, because its engineers switch toolchains between items. Uber's 2016 account of 1,000 services
describes the same cost at scale: engineers split into camps by language, and expertise stopped
moving between teams.

| Gain                                           | Cost                                                                                                       |
| ---------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Teams stay small, so coordination improves     | A network hop between services: +1 ms and serialization CPU on both sides                                  |
| Each service runs the Stack that suits it      | Another deploy pipeline, more Nodes, more Burn, and a velocity cost for each extra language                |
| A bad deploy hits one service, not all of them | Distributed failure modes: partial outages, retries, timeouts ([Incidents](/design/11-incidents))          |
| Each service scales on its own                 | DH for the move itself (proportional to the moved code)                                                    |
| Traffic needs an L7 balancer or a Gateway      | An L4 Load Balancer in front of two Services misroutes ([Components](/design/05-components#load-balancer)) |

### Ownership

A Service has one owning team. The build ties the two together:

- **Who fixes it.** The owner's engineers take that Service's backlog items first. Another team's
  engineers do not take them, so a Service whose owner is busy waits. A team that owns no Service
  helps on the starting one, which keeps a Company that never splits playing as it did.
- **Who is paged.** A bad deploy names the Service whose code broke, and the incident and its
  postmortem name the owner as the team that fixes it.
- **What it costs.** A team's velocity uses the tech debt of the Service it owns, not the whole
  Design's.

The SRE team takes the pager for every Service. Handing a Service to another team takes knowledge
transfer: the handoff costs 8 Dev Hours on the backlog and lands when the work finishes. Until it
lands the current owner keeps the pager and the backlog; after it lands the new owner's engineers
take its backlog first, and the next bad deploy on it pages them. Moving a Service to another
Database also costs Dev Hours (16), because the code and its connections change, and the move lands
when the work finishes.

### Blast radius

A bad deploy fails **only the traffic of the Service that shipped it**: its own Feature kinds, at the
share [Bad deploy](/design/11-incidents#bad-deploy) gives. With one Service that is every kind, as an
old save expects. This is the mechanic behind the Gain row above: the deploy that breaks `buy` in
the checkout Service leaves `login` and `page` alone. Infrastructure incidents, such as a zone, a
Database, or a Queue, still hit every Service that uses the Node.

**Shared database penalty.** Services that share one database keep 50% of the coordination penalty,
because schema changes still need agreement between their teams. This is the "distributed monolith"
trap. The build multiplies the coordination constant `k` by 1.5 for a team whose Service shares its
Database with a Service another team owns. A team that owns both Services agrees with itself, so a
carve-out on the starting Database pays nothing until "Service boundaries" gives it its own team.
Two teams' services on the starting Database pay it, and a Service that names its own
Database Node, such as a second one the player placed, pays nothing. Giving each service its own
data store removes the penalty and creates the problems in
[keeping copies in sync](/design/07-data-tier#keeping-copies-in-sync).

A Service's Database is the Node it reads and writes. It defaults to the Design's first Database,
and the Services card names another one when more than one is on the Board. The Data Group decides
what naming means: two Databases in different groups hold different rows, so the penalty lifts; two
leaders in one Multi-leader group hold every row, so naming another leader lifts nothing. Splitting
a Service to a Database that is not on the Board is refused.

Conway's law works in both directions in the game: the team structure the player builds shapes the
service graph, and the service graph decides how well the teams work.

## Features

A **Feature** is a product change built with Dev Hours. Features are the main way to raise revenue
per user and market size. Every feature also changes load, which feeds the
[bottleneck loop](/design/03-game-loops#l1-bottleneck-30-seconds-to-3-minutes). A Feature that brings
a Request kind owns that kind's Product lever ([Levers](#levers)).

Four rules make Features behave like real product work:

1. **Real sizes.** A Feature costs what a small team needs to build it.
2. **Uncertain effects.** A Feature's effect is not known until users have it.
3. **Gradual rollout and adoption.** Users get a Feature in steps and pick it up over time.
4. **Upkeep.** A live Feature costs Dev Hours for as long as it stays in the product.

### Sizes

DH are engineer-hours, so sizes come from how long real teams take. The sizes follow the appetites in
Basecamp's _Shape Up_: a small batch is one engineer for one to two weeks, and a big batch is two
engineers for six weeks. A week is 40 DH.

| Feature                    | Era      | Requires                         | Size                 | DH  | Win effect on users and money             | Effect on load                                     |
| -------------------------- | -------- | -------------------------------- | -------------------- | --- | ----------------------------------------- | -------------------------------------------------- |
| Landing page               | Garage   | None                             | 1 day                | 8   | Market +20%                               | `page` +10%                                        |
| Signup flow                | Garage   | None                             | 2 days               | 16  | Growth +15%                               | Unlocks `write` early at a low share               |
| Pagination                 | Garage   | None                             | Half a day           | 4   | None                                      | `read` payload −50%, adds an unindexed query shape |
| Password login             | Pre-seed | Signup flow                      | 1 week               | 40  | Required for paid plans                   | Unlocks `login`                                    |
| Password reset             | Pre-seed | Password login                   | 1 day                | 8   | Churn −3%                                 | None                                               |
| Paid plans                 | Pre-seed | Password login                   | 6 days               | 48  | `write` value +15%                        | None                                               |
| Plan limits and upgrades   | Pre-seed | Paid plans                       | 4 days               | 32  | `write` value +13%                        | None                                               |
| Invite teammates           | Pre-seed | Signup flow                      | 2 days               | 16  | Growth +8%                                | `write` +5%                                        |
| Email digests              | Pre-seed | Signup flow, a Queue             | 1 week               | 40  | Churn −10%                                | `job` demand ×2: a burst through the Queue         |
| Search filters             | Seed     | None                             | 1 week               | 40  | `search` value +25%                       | `q-search` cost +40%                               |
| Saved searches             | Seed     | Search filters                   | 2 days               | 16  | `search` value +10%                       | None                                               |
| Profile photos             | Seed     | Password login                   | 1 week               | 40  | Growth +10%                               | Unlocks `upload`                                   |
| Two-factor login           | Seed     | Password login                   | 3 days               | 24  | Market +3%                                | `login` +10%                                       |
| Public API                 | Seed     | Password login                   | 8 days               | 64  | Market +10%                               | `read` +15%, bursty clients, bots                  |
| API docs                   | Seed     | Public API                       | 4 days               | 32  | Market +7%                                | None                                               |
| Client SDKs                | Seed     | API docs                         | 8 days               | 64  | Market +6%                                | `read` +13%                                        |
| Infinite scroll            | Seed     | Pagination                       | 3 days               | 24  | `read` value +10%, time in app +25%       | `read` +40%                                        |
| Video                      | Series A | Profile photos                   | 5 weeks              | 200 | Market +20%                               | Unlocks `media`                                    |
| Video captions             | Series A | Video                            | 3 weeks              | 120 | Market +8%                                | `media` +40%                                       |
| Video embeds and sharing   | Series A | Video captions                   | 4 weeks              | 160 | Market +8%                                | `media` +43%                                       |
| Chat                       | Series A | Password login                   | 5 weeks              | 200 | Churn −10%                                | Unlocks `rt`                                       |
| Group chats                | Series A | Chat                             | 4 weeks              | 160 | Churn −6%                                 | `rt` +60%                                          |
| Chat history and search    | Series A | Group chats                      | 3 weeks              | 120 | Churn −5%                                 | `rt` +67%                                          |
| Checkout                   | Series A | Paid plans                       | 2 engineers, 12 days | 192 | Unlocks `buy`                             | `q-tx`, Payment Provider dependency                |
| Saved cards                | Series A | Checkout                         | 16 days              | 128 | None                                      | `buy` ×2: one-click buys                           |
| Annual plans               | Series A | Paid plans                       | 2 days               | 16  | Churn −3%, `write` value +5%              | None                                               |
| Notifications center       | Series A | Chat                             | 2 weeks              | 80  | Growth +10%                               | `rt` +20%                                          |
| Mobile app                 | Series A | Public API                       | 6 weeks              | 240 | Market +15%                               | `read` +12%                                        |
| Mobile posting             | Series A | Mobile app                       | 4 weeks              | 160 | Market +13%                               | `read` +10%                                        |
| Second mobile platform     | Series A | Mobile posting                   | 2 engineers, 5 weeks | 400 | Market +15%                               | `read` +15%                                        |
| Deep links and widgets     | Series A | Second mobile platform           | 4 weeks              | 160 | Market +7%                                | `read` +6%                                         |
| Data export                | Series B | None                             | 2 weeks              | 80  | Enterprise plans: `write` value +20%      | Unlocks `job`                                      |
| Dashboards                 | Series B | None                             | 5 weeks              | 200 | None                                      | Unlocks `report`                                   |
| Report charts              | Series B | Dashboards                       | 4 weeks              | 160 | Market +5%                                | `report` +70%                                      |
| Scheduled reports          | Series B | Report charts                    | 3 weeks              | 120 | Market +5%                                | `report` +76%                                      |
| AI assistant               | Series B | None                             | 6 weeks              | 240 | Unlocks `ai`                              | GPU or LLM API dependency                          |
| Assistant on your data     | Series B | AI assistant                     | 6 weeks              | 240 | None                                      | `ai` ×2                                            |
| Recommendations            | Series B | Video, Data export               | 4 weeks              | 160 | None                                      | `media` +10%, batch `job` and a model              |
| Personalized home          | Series B | Recommendations                  | 4 weeks              | 160 | None                                      | `media` +10%                                       |
| Daily model retraining     | Series B | Personalized home                | 4 weeks              | 160 | None                                      | `media` +7.5%                                      |
| Audit log                  | Series B | Password login                   | 3 weeks              | 120 | Market +10%: enterprises can buy          | `q-write` +20%                                     |
| Activity feed              | Series C | None                             | 5 weeks              | 200 | Market +25%                               | Unlocks `feed`                                     |
| Feed ranking               | Series C | Activity feed                    | 4 weeks              | 160 | Market +10%                               | `feed` +60%                                        |
| Feed grouping              | Series C | Feed ranking                     | 3 weeks              | 120 | Market +9%                                | `feed` +67%                                        |
| Webhooks                   | Series C | Public API                       | 3 weeks              | 120 | Market +20% (integrations)                | Unlocks `hook`                                     |
| Push notifications         | Series C | Mobile app, Notifications center | 2 weeks              | 80  | Growth +15%, churn +5% if over-sent       | Unlocks `push`                                     |
| Localization               | Series C | None                             | 4 weeks              | 160 | Market +7%                                | None                                               |
| First five languages       | Series C | Localization                     | 5 weeks              | 200 | Market +10% outside North America         | More regions matter                                |
| Local dates and currencies | Series C | First five languages             | 3 weeks              | 120 | Market +5% outside North America          | None                                               |
| Offline mode               | Series C | Mobile app                       | 5 weeks              | 200 | Churn −5%                                 | None                                               |
| Offline edits and sync     | Series C | Offline mode                     | 7 weeks              | 280 | Churn −5%                                 | Sync bursts on reconnect                           |
| Single sign-on             | Pre-IPO  | Password login                   | 3 weeks              | 120 | Enterprise market +5%                     | `login` moves to SAML or OIDC                      |
| SCIM provisioning          | Pre-IPO  | Single sign-on                   | 3 weeks              | 120 | Enterprise market +5%                     | None                                               |
| Data map                   | Pre-IPO  | None                             | 6 weeks              | 240 | None                                      | None                                               |
| EU storage                 | Pre-IPO  | Data map                         | 2 engineers, 6 weeks | 480 | None                                      | None                                               |
| Data residency             | Pre-IPO  | EU storage, an open EU region    | 3 engineers, 6 weeks | 720 | Required for the EU market                | EU data stays in an EU region                      |
| Status page                | Pre-IPO  | None                             | 2 days               | 16  | Churn −10%                                | None                                               |
| Usage-based pricing        | Public   | Paid plans                       | 5 weeks              | 200 | `job`, `write`, `ai` and `hook` value +5% | Metering `job` and `q-write`                       |
| Usage invoices             | Public   | Usage-based pricing              | 4 weeks              | 160 | `job`, `write`, `ai` and `hook` value +5% | None                                               |
| Usage alerts and caps      | Public   | Usage invoices                   | 3 weeks              | 120 | `job`, `write`, `ai` and `hook` value +4% | None                                               |

Market gains multiply, up to a ceiling: together the Features add at most +100% to the Era's market,
so the Company's market never exceeds twice the Era's, however many Features ship. Features reach
more of the people who could use the product. They cannot create new people.

Email digests need a Queue in the Design when they are queued, because the weekly send is a burst
of `job` requests that the Queue takes off the App Servers.

Some features ship with hidden costs that appear later: a new unindexed query shape, an N+1 in a
list view, or a scan in a dashboard. Research "Code review" reveals these costs before the feature
ships.

### Stages

Real teams ship a small first version and add to it in later releases. Quorum does the same. A
large Feature ships as a base stage and one or more follow-up stages. Each stage is a separate
backlog item that requires the stage before it. The base stage brings the Request kind at a low
share, and each later stage raises that kind's load and adds to the win effect. Traffic for a new
kind grows over several releases, not in one step.

The stages of one Feature cost about the same Dev Hours as the single block they replace. The
largest item is now the last stage of Data residency, at 720 DH. It needs an open EU region,
checked when it is queued. From the Pre-IPO Era on, a Company with the EU region open cannot grow
it without Data residency: the Region's share of the market reads zero until it ships. Earlier
Eras, and every Era before regions split, are unaffected.

### Outcomes

The "Win effect" column is what a Feature does when it works. Most product changes do not
work as planned. When Microsoft ran controlled experiments, about a third of ideas improved the
metric they targeted, a third did nothing, and a third made it worse.

When a Feature is queued, the Simulation rolls its outcome from the Company's seeded random stream.
The roll changes only the effects on users and money: market, growth, churn, and value. The effect
on load is certain, because users call the new code whether it helps them or not. A Feature that
fails still costs capacity.

| Outcome | Chance | Realized effect, as a share of the win effect |
| ------- | ------ | --------------------------------------------- |
| Win     | 1/3    | 60% to 140%                                   |
| Flat    | 1/3    | −10% to +20%                                  |
| Loss    | 1/3    | −50% to −10%                                  |

A Feature that only unlocks a kind or meets a requirement, such as Password login or Checkout, always
does that. Its roll applies only to the other effects it has.

The player does not see the roll. The Feature card shows the win effect as "Expected". The player
learns the realized effect only by measuring it ([Measured lift](#measured-lift)).

### Levers

A **Product lever** is a product change that raises one Request kind's share of the mix. It is not a
Feature: it brings no kind, grows no market, and its effect is certain, so nothing is rolled
([Progression](/design/10-progression#product-levers)).

A lever step joins the backlog as a product item for the team that owns the kind's Feature, and it
costs 24, 80, or 240 Dev Hours. It ships on the next deploy for every user, with no rollout and no
adoption, because it is a policy rather than a new Feature. Removing a step refunds half its Dev
Hours and ends its growth cost. Building it again starts from zero.

The code belongs to the Service that carries the Feature, so a split moves the lever with it. The
lever pays no upkeep, because its growth cost is the recurring price. The Team panel's Live column
shows the lever a Feature owns, its step, and the share it produces.

### Rollout

Without Feature Flags ([Components](/design/05-components#feature-flags)), a Feature goes to every user
in the deploy that ships it.

With Feature Flags, each shipped Feature has a rollout. The player moves it through the design's
steps: dark, 5%, 25%, 50%, 100% of users.

The `ff` Component gives each Feature a rollout share, and the blast-radius rule follows from it.
The steps are the design's five. A bad deploy that comes from a flagged Feature hits only its rollout share, so a
Feature at 5% cannot break more than 5% of what it would have
([Incidents](/design/11-incidents#mitigation-toolbox)). A Feature with no step set is live for every
user, which is what a Design with no Feature Flags Node does with all of them, so an old save opens
unchanged. One click sets a step to Off, which is the mitigation an incident needs. The share counts
the moment it is set, and the Deploy bar and the flags card read it.

The rollout scales what users get. Effects and load follow the Feature's exposure, its
rollout times its adoption ([Adoption](#adoption)). A dark Feature earns nothing and costs no
capacity, and a Feature at 50% reaches half its effect once its users have adopted it.

**Shift** moves a live Feature's rollout, including to Off, through the Inspector's flag
control above. The change propagates to every server in seconds, so the blast radius and exposure
follow as it reaches them. A Feature turned off this way still pays its upkeep, because its code has not gone
anywhere ([Upkeep](#upkeep)). **Remove** takes the code out for good: the Feature leaves `shipped`
and the Service that carried it, every effect it had stops, and its upkeep ends with it. A Feature
another live or planned Feature `requires` cannot be removed, so the dependency graph the backlog
checks never breaks underfoot. Removing is not undone the way Undo undoes a board action: building
the Feature again queues it from zero, with a new rollout and a new rolled outcome.

### Adoption

A Feature's **adoption** share starts at 0 in the deploy that ships it and approaches 1
with calendar time. Its **exposure** is the product of its rollout and its adoption, and every
effect and every load change an exposure of 0 has none of and an exposure of 1 has all of. The
Team panel shows each live Feature's adopted share.

Users do not adopt a Feature on the day it ships. Adoption approaches 1 as calendar time passes:

```latex
\begin{aligned}
\text{adoption} \left(\text{next}\right) &= \text{adoption} + \left(1 - \text{adoption}\right) \times \frac{\Delta t}{\tau} \\
&\quad \text{$\tau$ = 7 calendar days} \\
\text{exposure} &= \text{rollout} \times \text{adoption}
\end{aligned}
```

All effects and load scale with `exposure`. After one calendar week, a Feature at 100% rollout
reaches about 63% of its effect, and about 95% after three weeks. Real adoption follows an S-curve
(the Bass diffusion model). The game uses the exponential approach because the Simulation allows only
exact arithmetic ([Simulation](/design/04-simulation)).

### Measured lift

With `ab-testing` researched, a Feature between 5% and 50% rollout reports its lift with
a confidence interval on its Team card. The counts are sampled requests from the exposed users and
from the holdout, since the Feature reached its current rollout step; a new step starts the count
again. Analytics' sample rate sets the rate, and a Design with no Analytics tap counts 1% of
requests.

The lift it measures is the Feature's realized outcome ([Outcomes](#outcomes)), not its win effect.
The interval narrows toward the rolled market, growth, and churn effects, so the verdict becomes
Wins for a Win or a strong Flat, and Loses for a Loss. Reading a Feature before A/B testing still
means comparing the metrics before and after its launch.

The 5% to 50% band leaves a holdout group of users who do not have the Feature. The card shows the
lift with a 95% confidence interval, which narrows as Analytics samples more requests from both
groups:

```latex
\begin{aligned}
\text{half width} &= 1.96 \times \sigma \times \sqrt{\frac{1}{n\ \text{exposed}} + \frac{1}{n\ \text{holdout}}} \\
\sigma &= 1.0 && \qquad \text{the spread of a relative effect, tunable}
\end{aligned}
```

`n_exposed` and `n_holdout` count sampled requests from each group since the Feature reached its
current step. The verdict is **Wins** when the interval is above zero, **Loses** when it is below
zero, and **Too early** while it contains zero. A higher sample rate gives a verdict sooner, which is
one more reason to pay for sampling ([Observability](/design/12-observability#the-cost-of-seeing)).

Before A/B testing, the player can compare the metrics before and after a launch. Growth, the Era,
and incidents also move those metrics at the same time. That is the real reason teams use
controlled experiments.

### Upkeep

Every live Feature needs upkeep: bug fixes, dependency updates, and support questions. Each
product team loses a share of its Dev Hours to the Features its Service carries, before the
backlog gets any:

```latex
\begin{aligned}
\text{upkeep share} \left(\text{service}\right) &= 0.4 \times \frac{S}{S + 2{,}000} \times \left(1 + \text{debt}\right) && \qquad \text{capped at 0.6} \\
S &= \text{DH of the Features shipped on the service and not yet removed}
\end{aligned}
```

A product with 500 DH of Features spends 8% of its Dev Hours on upkeep. With 4,000 DH it spends 27%,
and it approaches 40% with no debt. Developers in Stripe's survey spent about 42% of their week on
maintenance and bad code. Turning a Feature off does not end its upkeep. Removing it does.

Upkeep makes a large product slower to change. The player chooses which Features earn their upkeep
and removes the ones that lose or stay flat.

A team that runs the system instead of the product, a Platform, SRE or Data team, pays no upkeep: its
Dev Hours build no backlog. The Team panel's Live column shows the share.

### Blocked

An item can stop before its team does any work on it. The build checks the four waits the design
names, and the first that holds is the reason:

| Wait           | Holds when                                                                                      |
| -------------- | ----------------------------------------------------------------------------------------------- |
| An index       | The Service has a query shape with no index ([Data tier](/design/07-data-tier#indexes)).        |
| A copy         | The Service shares its Database with another ([the distributed monolith](#blast-radius)).       |
| A team too big | The team has eight engineers, near where the coordination table flattens.                       |
| A decision     | The Design is below its Apdex target: what to build first is the player's call, not the team's. |

An item with none of them moves. The team's owner writes and the item waits: its Dev Hours go to the
pool, and later items go ahead of it. **Approve** clears the wait for good, because an item never
stops twice. **Later** keeps it waiting and brings the Mail back after a calendar day.

A **patch ticket** skips all four waits: a CVE's deadline is the only clock it answers to
([Mail](/design/18-mail#cves-and-patches)). Once you move it up or rush it, a team starts on it.

## Engineering tasks

Tasks are DH spent on the system instead of the product. Many come from incident action items.

An action item is not always a task: a postmortem opens the first **research** in its kind's
prevention list that the player does not own and can study now
([Incidents](/design/11-incidents#postmortems)). The six kinds 11 names by hand open research, not
tasks here: online schema migrations, leap smearing, dependency scanning, Deno permissions,
point-in-time recovery, restore drills and infrastructure as code
([Incidents](/design/11-incidents#the-six-kinds)). A response during the incident is the other half:
cancel the migration, pin and redeploy, restore from a backup, restart the Nodes a clock jump hit
([Mitigation toolbox](/design/11-incidents#mitigation-toolbox)).

Ten tasks are in this list, and each one changes a mechanic. Six of them are **fixes**: once the
task is done, the Service's code has it for good, and the mechanic that reads it stops failing.
Sandboxes and Challenges without a Dev Hour budget start with every fix in place.

| Task                        | DH  | Effect                                                                                                                                                                 |
| --------------------------- | --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Add index (per query shape) | 4   | Removes one slow query shape ([Data tier](/design/07-data-tier#indexes)).                                                                                              |
| Eager loading               | 10  | Removes N+1 multipliers on one service.                                                                                                                                |
| Fix memory leak             | 15  | Stops RSS growth on one service until the next big feature.                                                                                                            |
| Idempotency keys            | 20  | Needs research "Idempotency keys". A retried charge does not fail as `duplicate`, and the Double charge incident cannot start.                                         |
| Move CPU work off the loop  | 12  | Needs research "Worker threads", and a Node.js or Python event-loop App Server. Moves the CPU-heavy kinds (`upload`, `report`, `job`) to worker threads, off the loop. |
| Add timeouts and retries    | 8   | Needs research "Timeouts and retries". Every Link out of an App Server or Worker gets a 5 s timeout and backoff retries.                                               |
| Graceful shutdown           | 6   | A deploy does not take App Servers down: the new copies start cold and the old ones finish their in-flight requests first.                                             |
| Health check endpoint       | 4   | Needs research "Health checks". A Load Balancer's health checks, including the deep check, work only once the endpoint exists.                                         |
| Write a runbook             | 10  | Enables automatic mitigation for one incident type (with an SRE team).                                                                                                 |
| Load test                   | 15  | Shows the Inspector's utilization of each Node at 2× current demand, for one calendar day.                                                                             |

The other four tasks:

| Task               | DH  | Effect                                                                    |
| ------------------ | --- | ------------------------------------------------------------------------- |
| Drop session state | 8   | A fix too: transaction pooling stops breaking queries.                    |
| Refactor           | 10  | Tech debt −20 points ([Tech debt](#tech-debt)).                           |
| Fix migration bugs | 1   | Queued by a migration: the new Stack stops failing requests.              |
| Upgrade clusters   | 24  | Every Kubernetes Cluster runs a supported version for a calendar quarter. |

### Condition tasks

Real teams fill the gaps between big projects with small jobs that a live problem or a shipped
kind makes worth doing. Quorum shows these only while their condition holds, so the list stays
short.

An **incident task** shows only while its incident is running, and ships the fix that ends it.

| Task                   | DH  | Ends                |
| ---------------------- | --- | ------------------- |
| Roll back the deploy   | 2   | Bad deploy          |
| Renew the certificate  | 1   | Certificate expired |
| Clear old logs         | 2   | Disk full           |
| Revert the config      | 1   | Bad config push     |
| Rewrite the regex      | 3   | Regex backtracking  |
| Reset OPcache          | 1   | Stale OPcache       |
| Purge the cached pages | 1   | Cached page leak    |
| Vacuum the tables      | 4   | Table bloat         |

A **kind task** shows once the Company serves its Request kind. Each one is a fix: it trims that
kind's bytes or queries for good.

| Task                     | DH  | Kind     | Effect          |
| ------------------------ | --- | -------- | --------------- |
| Lazy-load images         | 3   | `page`   | Payload −30%    |
| Select only used columns | 4   | `read`   | Payload −25%    |
| Cache popular searches   | 6   | `search` | `q-search` −30% |
| Resize images on upload  | 6   | `upload` | Payload −40%    |
| Adaptive bitrate         | 16  | `media`  | Payload −25%    |
| Limit report date ranges | 6   | `report` | `q-scan` −30%   |
| Trim the feed page       | 4   | `feed`   | Payload −30%    |

## Spikes

A **Spike** is a Team's time-boxed work on the running Study
([Progression](/design/10-progression#studies)). The player adds it to a Team's backlog like a task.
While the Team works on it, the Study runs at 2× speed, and the Team's Dev Hours go to the Spike
instead of to Features or tasks. The Spike ends when its Study completes or the player removes it.
Only one Team can spike a Study.

So research competes with the product for engineers, as it does at real companies. A player who
needs `caching` can buy it with a Team's time instead of waiting.

## Research boost

An idle Team can boost the running Study from its Team card or from the Research queue. The Team
adds speed with its effective engineers:

```latex
\text{speed} = 1 + \min\left(1,\ \text{track rate} \times \text{effective engineers}\right)
```

A specialist team has a track rate of 0.35 on its own tracks and 0 on every other track. A Product
team has 0.35 on a product track and half that on any other track, so it can help anywhere but needs
twice the engineers to reach the same speed.

| Team type     | Tracks                                                          |
| ------------- | --------------------------------------------------------------- |
| Product team  | Product, runtimes, frameworks, and any other track at half rate |
| Platform team | Infrastructure, performance, cost                               |
| SRE team      | Reliability, observability                                      |
| Data team     | Data                                                            |
| Security team | Security                                                        |

Only one Team boosts a Study. A Team must be idle: a Product team leaves its backlog, and a
specialist leaves its domain effect on hold. The SRE team hands off the pager, the Data team puts the
warehouse discount on hold, the Platform team stops running clusters, and the Security team pauses
its desk. The boost follows the queue while the next Study is on a track the Team can boost. It clears
when the track changes, the Team gets backlog work, the Team's kind changes, or the queue is empty.

[R&D roadmap](/research/rnd-roadmap) hands the choice to the autopilot. With the autopilot on and
no Feature or refactor for an idle Product team, it puts the team with the strongest boost on the
running Study, and it takes the team off while the Study is stalled, so those Dev Hours reach the
pool instead of a Study that cannot move. Specialist teams stay on their domain unless the player
moves them, because their boost puts a domain effect on hold.

An hour a Team would have spent on its domain can go into a Study instead. The trade is visible: the
boost is strongest where the team's kind matches the Study's track, and a team that changes kind
pays 3 days at half output, without its specialist effect, before it can boost the new track.

## Migrations

A migration changes a service's language, moves a capability between Components, or moves a
capability between Services.

```latex
\begin{aligned}
\text{migration DH} &= \text{codebase size} \times \text{migration factor} \\
\text{codebase size} &= \text{thousands of lines} \\
&\quad \text{grows with every Feature shipped on that service}
\end{aligned}
```

| Migration                                 | Factor                | Notes                                                                                                                                        |
| ----------------------------------------- | --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| Variant inside a language (FPM to Octane) | 0.1                   | Workers only. An App Server restarts on another variant of its Service's language at no cost, because the code does not change.              |
| Framework inside a language               | 0.5                   |                                                                                                                                              |
| Language change                           | 1.0                   | Multiplied by the target language's velocity inverse: rewriting into Rust costs more.                                                        |
| Move a capability to another Service      | 0.3 of the moved part | In the same language. Into another language it is a language change of the moved part ([Services](#services)).                               |
| Move auth in-house from an Auth Provider  | Fixed 120             | The Auth Provider leaves the Design. App Servers hash passwords, and the per-user fee ends.                                                  |
| Database engine change                    | 0.8                   | Plus a data copy that takes one calendar minute per GB the Databases hold. The Database keeps serving on the old engine until the copy ends. |

A Service's language or framework change moves the App Servers and Workers of that Service and costs its
codebase. A Service with no code changes at once ([Services](#services)). A language change leaves the engineers who do not know the new language at 70% of their
output until they learn it ([Learning a Stack](#learning-a-stack)). Moving auth in-house is queued
from the Auth Provider's card, and a Database engine change from the Database's engine picker. Each
is one backlog item, and only the engine change adds a copy after the Dev Hours. The first tranche
is built before any Node changes Stack, so the change never happens at once.

During a migration:

- Both versions run, and the player shifts in steps (strangler pattern). App Servers move at 5%, 25%, 50%, and 100%; Workers move at 50% and 100%.
- Each App Server step can reveal bugs, which appear as a small error rate on the new version until fixed. A Worker migration has no user-facing bug phase.
- Features on that service ship at half speed during an App Server migration, and at 80% speed during a Worker migration.

The "big rewrite" is a trap. A full-company language change while competitors ship features costs
users. The game makes this visible with a market-share line in the Series B Era and later.

## Tech debt

**Tech debt** is a percentage from 0% to 100% per service.

| Grows with                                                                                              | Effect                             |
| ------------------------------------------------------------------------------------------------------- | ---------------------------------- |
| Each Feature shipped, at its team's policy: 6 points under Move fast, 3 under Balanced, 1 under Quality | Velocity × (1 − 0.5 × debt)        |
| Hotfixes during incidents                                                                               | Incident chance × (1 + debt)       |
| No framework, as the codebase grows                                                                     | New hire ramp-up × (1 + debt)      |
| Skipped tests (no CI)                                                                                   | Bad-deploy chance × (1 + 2 × debt) |

Paydown: assign DH to "Refactor" on a service. Each DH removes a fixed amount of debt. Paying down
debt earns nothing directly. It makes everything else cheaper, which is why it is real.

A rushed item adds debt when it finishes: 2 points for every full item's cost the pool paid. The
debt is the price of skipping the work a team would have done, and it lands whether the item is a
Feature, a task, or a patch. From Pre-seed, a rushed Feature also raises its deploy's bad-deploy
chance: 10 points for every full item's cost the pool paid.

## Team policy

One setting per team, changeable at any time with a one-calendar-day transition.

| Policy    | Velocity | Debt per Feature                  | Bad-deploy chance | Deploys per day |
| --------- | -------- | --------------------------------- | ----------------- | --------------- |
| Move fast | 1.3×     | 6 points                          | 1.5×              | 16              |
| Balanced  | 1.0×     | 3 points                          | 1.0×              | 8               |
| Quality   | 0.8×     | 1 point, with 10% passive paydown | 0.5×              | 4               |

## Deploy frequency

Features ship in deploys. A feature finished between deploys waits for the next one.

```latex
\text{deploys per calendar day} = \operatorname{min}\left(\text{policy cap},\ 480\ \text{minutes of work} / \left(\text{build time} + \text{deploy time} + \text{verify time}\right)\right)
```

- Build time comes from the language ([Runtimes](/design/06-runtimes#language-profiles)). Rust's 12-minute
  builds and Java's 6-minute builds slow shipping. PHP's 30-second builds and file-copy deploys speed
  it up.
- Deploy time comes from the strategy ([Components](/design/05-components#cicd-pipeline)) and the runtime
  startup and warmup. A manual deploy takes 30 minutes and a pipeline 5 without a Pipeline placed,
  and checking the result takes 15. A placed CI/CD Pipeline deploys in 2 minutes on Recreate, 5 on
  Rolling, 7 on Blue-green and 10 on Canary; a Platform team halves any of them.
- More deploys per day ship features sooner and make each deploy smaller, which lowers the size of a
  bad deploy. DORA research links deployment frequency and short lead times to better
  delivery performance. Its 2024 report found that change failure rate does not fall in step: the
  medium cluster had a lower rate than the high cluster. So the game lowers the size of a bad deploy
  with frequency, and it does not lower the chance.

Every deploy then rolls for a bug: 10% from Pre-seed on (none in the Garage), times the policy's
bad-deploy chance, times (1 + 2 × debt), times 0.7 with automated tests and 0.8 with code review,
plus the bad-deploy risk of any rushed Feature in its batch (10 points for a full rush). A
bad deploy fails 8% of the requests for each item it shipped, up to the ceiling its deploy strategy
sets. The ceiling is 40% without a Pipeline and on Rolling, 100% on Recreate, 10% on Blue-green, and
5% on Canary.

Four of the five DORA metrics appear on the Team panel once the player has a CI/CD Pipeline:

- Deploy frequency.
- Lead time for changes: the sim seconds between deploy slots.
- Change failure rate: bad deploys over every deploy the Company has made.
- Failed deployment recovery time: the mean MTTR of every Bad deploy postmortem, a dash with none
  yet.

The panel shows no rework rate, because a deploy keeps no record of a change that a later deploy
redid.
