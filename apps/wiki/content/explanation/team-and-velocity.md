---
title: Team and velocity
summary: Where Dev Hours come from, why a bigger team is not a faster team, and how deploys, tech debt, and policy decide how fast you ship.
section: explanation
order: 8
era: 1
aliases: team, dev hours, dh, velocity, engineers, hiring, layoff, morale, team offsite, training, learn a language, rewrite, coordination, team size, brooks's law, tech debt, policy, deploys, backlog, migration, platform team, autopilot
gdd: /design/08-team-and-velocity
---

Servers are half of your Company, and the people who change them are the other half. Their work is
measured in Dev Hours (DH), or engineer-hours. The Team spends Dev Hours on Features, engineering
tasks, migrations, and security patches.

## Where Dev Hours come from

In the Garage, you are the only engineer. You make 80% of an engineer's output because you also run
the Company, and you draw no salary. Hiring opens in Pre-seed.

Each team makes Dev Hours by this rule:

```latex
\begin{aligned}
\text{DH per Team day} &= \text{effective engineers} \times \text{velocity} \times 8 \\
\text{velocity} &= \text{Stack velocity} \times \left(1 - 0.5 \times \text{tech debt}\right) \times \text{policy} \\ &\quad \times \text{morale} \times \text{error budget}
\end{aligned}
```

An engineer works an 8-hour day. At 1× speed, one Team day passes in one real minute, so one
engineer makes 8 DH a minute.

Stack velocity comes from the language and framework of the Service a team owns, so a team on a
Laravel monolith ships faster than one on a Rust search Service. A convention-heavy framework such as
Rails or Laravel raises it, and Rust lowers it. A team that owns Services in two languages pays for
the switching: each extra language it keeps in its head slows its output.
The [Runtimes](/runtimes) pages list each Stack's velocity. A fast runtime can save servers and cost
engineer time, and a productive one does the reverse.

## Hiring takes Cash and time

A hire costs a one-time signing fee in Cash, and after that the salary adds to your Burn every
second. Both scale with the Era and with the language's salary factor. You pick the language of
each hire from the languages your App Servers run, and a rare language such as Elixir or Rust takes
longer to hire for.

A new hire works at 30% for their first Team week. Rails conventions halve that ramp, and with no
framework, tech debt stretches it. A layoff refunds nothing. It ends the salary, and the rest of the
team works at 90% for a Team week.

A layoff's morale hit is not permanent. Hold a **Team offsite** from a Team's Morale row: it costs a
signing fee per engineer on that team and brings that team's morale and every engineer's mood back
at once. Each team can hold one per calendar week, so a team that offsites right after a layoff
recovers its output while the other teams keep the hit.

## Teaching the team a new language

An engineer knows the language they were hired for. If you rewrite your Service into another one,
the engineers who do not know it work slower on it until they learn it, so the rewrite has a cost in
people as well as Dev Hours.

You have two ways out. You can lay the team off and hire people who know the new language, which
costs a signing fee per hire, an empty seat while each offer is open, a slow first week, and a
morale hit for everyone who stays. Or you can **train** them: hover an engineer on the Team panel and
select the graduation cap. Training costs a fraction of a signing fee and makes the engineer slower
while they learn, but nobody leaves, and they keep their place on their team. A rare language takes
longer to learn, as it does to hire for, and the engineer's pay moves to the new language's rate when
they finish.

Start the training while the migration runs and the team arrives at the new Stack already fluent.
Training everyone at once slows the whole team at the same time, so a team that has to keep shipping
trains in turns. See [Learning a Stack](/design/08-team-and-velocity#learning-a-stack) for the
numbers.

## Why ten engineers are not ten times faster

Every person on a team must agree with the others, and the number of conversations grows faster than
the headcount. The Simulation models this as a coordination penalty, its version of
[Brooks's law](/glossary/brookss-law):

```latex
\text{effective engineers} = n / \left(1 + 0.08 \times \left(n - 1\right) + 0.0004 \times n \times \left(n - 1\right)\right)
```

Eight people work like about five. Past about 48 people, a team gets slower as it grows. The penalty
counts inside each team, so you can split people into up to four teams, each with its own policy. A
structured framework such as Symfony, Spring Boot, or NestJS lowers the penalty by 30%, because its structure means less to agree on.

:::Note{tone="real"}
The second term comes from Neil Gunther's Universal Scalability Law, which also describes servers
that slow down as you add cores. Real companies split into small teams for the same reason, and a
Service in Quorum works the same way. A Service is a codebase one team owns, with its own Stack,
deploys, and bad deploys. Handing a Service to its own team is where the split pays off. See
[Conway's law](/glossary/conways-law).
:::

## The eighth engineer

A team of eight engineers stops. Each item the team starts waits for you, and its card says
**Waiting on you: team too big**. On Core you are an extra person on the card, so your own team waits
at nine people.

Approve an item to let it move, but the next item waits too. The real answer is a smaller team, so
move some engineers to another team. Once you own [Service boundaries](/research/service-boundaries),
hand that team a Service of its own, so both teams have work.

Nine engineers do less than eight, which is why the stop comes before the drop. Coordination grows
faster than headcount, and effort per person falls as a group grows. Your ninth engineer adds less
than the eighth did, and the tenth adds less again.

:::Note{tone="real"}
The limit is well studied. An analysis of the ISBSG project database found teams of nine or more
significantly less productive than smaller teams
([Rodríguez et al., 2012](https://www.sciencedirect.com/science/article/abs/pii/S0164121211002366)),
and a study of 491 projects put the best size at three to seven people
([Putnam, 1997](https://qsm.com/articles/team-size-can-be-key-successful-project)). An analysis of 58
open-source projects found that each developer's contribution falls as the team grows, the Ringelmann
effect ([Scholtes et al., 2016](https://link.springer.com/article/10.1007/s10664-015-9406-4)). In one
experiment, people in the largest teams worked about 30% less than people working alone
([Mao et al., 2016](https://journals.plos.org/plosone/article?id=10.1371/journal.pone.0153048)).
Amazon keeps a team below ten people, and the Scrum Guide calls ten the usual ceiling.
:::

## The backlog and deploys

Work waits in a backlog in priority order, and each team builds the first item that no team ahead of
it has taken. A team with no engineers takes nothing. Spare Dev Hours go to a pool, which can rush
any item. A rushed item finishes now, but the hurry adds tech debt to its Service, and from Pre-seed
a rushed Feature makes its deploy likelier to ship a bug. With the autopilot
on, an idle team picks the next Feature it can build, and it queues a Refactor when debt gets high.

A finished Feature does not reach users at once. It waits for the next deploy:

```latex
\text{deploys per Team day} = \operatorname{min}\left(\text{policy cap},\ 480\ \text{work minutes} / \left(\text{build} + \text{deploy} + 15\ \text{verify}\right)\right)
```

Build time comes from the language. PHP builds in seconds, and Rust takes many minutes. A deploy by
hand takes 30 minutes, and [Continuous delivery](/research/ci) cuts that to 5 and lets you roll back a
bad deploy. A Platform team halves the deploy time again.

When a Feature ships, its card's effects apply to every user, and so does its load. Some Features
also ship hidden costs, such as a new query with no index, and [Code review](/research/code-review)
shows these costs before the Feature ships. The [Team](/team#features) reference lists every Feature.

## Bad deploys and blast radius

Each deploy can ship a bug. From Pre-seed, the base chance is 10%. The Move fast policy raises it, and
tech debt can triple it. [Automated tests](/research/testing-culture) lower it by 30% and Code review
by 20%.

A bad deploy fails 8% of App Server requests for each item it shipped, up to 40%. Small, frequent
deploys therefore break less when they break, which is the idea of
[blast radius](/glossary/blast-radius). The [Bad deploy](/incidents/bad-deploy) page shows how to end
one.

## Tech debt and team policy

[Tech debt](/glossary/tech-debt) is a percentage on your Service. Each shipped Feature adds some.
Code with no framework adds a point more, and a task shipped during an incident adds two, because it
is a hotfix. Debt slows velocity by up to half, raises the bad-deploy chance, and makes every
incident likelier.

Each team works under a policy:

| Policy    | Velocity | Debt per Feature | Bad-deploy chance | Most deploys a day |
| --------- | -------- | ---------------- | ----------------- | ------------------ |
| Move fast | 1.3×     | 6 points         | 1.5×              | 16                 |
| Balanced  | 1×       | 3 points         | 1×                | 8                  |
| Quality   | 0.8×     | 1 point          | 0.5×              | 4                  |

Quality also spends 10% of its Dev Hours on debt. A new policy takes over after one Team day. The
Refactor task removes 20 points for 10 DH. It earns nothing directly, but it makes everything else
cheaper and safer.

## Error budgets feed back into speed

From Series A, failed requests count against your SLO. After
[Error budgets](/research/error-budgets) research, the budget changes velocity. With more than half
the budget left, teams work 10% faster, and with the budget spent, they work at half speed.
Reliability becomes a resource that you spend on speed. [How incidents work](/explanation/incidents)
explains the budget.

## Platform teams

From Series A, any team but the founder's can become a Platform team. It builds no backlog and runs
your Kubernetes Clusters and the pipeline instead. Without one, each live Cluster takes half an
engineer's Dev Hours from your product teams. A staffed Platform team removes that tax, keeps Clusters
on a supported version, and halves deploy time.

## Carving out a Service

A Service is a codebase written in one language and framework, and every App Server runs one
Service or none. You start with one, the monolith, and every kind of request runs on it. Real companies split for two reasons
at two different sizes. Early on, one capability wants a different runtime: search is CPU-bound and
runs far better on Go or Rust than on PHP. Later, the team is too big to share one codebase. Quorum
unlocks the two at different Eras.

[Carve out a Service](/research/service-carve-out) does the first. Open **New Service** on the Team
panel, name it, and pick its language and framework. It starts empty, and a short setup goes on the
backlog. Once the setup ships, deploy it to an App Server from the Inspector's **Service** select.
Then build new Features in it with **Build in**, or move existing kinds into it with **Carve out a
capability**. A carve-out moves the kinds and the Features that touch them once the split items
ship. Carving into the same language costs little. A new language means rewriting that code, so it
costs much more. A Feature belongs to one Service, and a kind it brings belongs to that Service from
the start.

The team that owned the monolith owns the new Service too. That keeps the carve-out cheap, but the
team now ships in two languages and pays for it in velocity. [Service
boundaries](/research/service-boundaries) lets you hand the Service to a team of its own.

A carve-out changes how traffic moves. An App Server only answers the kinds its Service serves, and
an empty one answers nothing. An L7 [Load Balancer](/components/lb) and an [API
Gateway](/components/gw) read each request and send it to a Service that serves it. An L4 Load
Balancer cannot, so behind it some requests land on the wrong Service and fail as `misrouted`.

## Migrations

Changing a Service's language or framework on its Team panel card starts a migration of that
Service. Its Dev Hours grow with its own codebase, so a small carved-out Service changes Stack far
more cheaply than the monolith. A language change costs the most. A runtime is not part of the
code: each App Server picks a runtime of its Service's language in the Inspector, and a change
restarts that App Server at no Dev Hours cost. Traffic moves in four steps: 5%, 25%, 50%, then 100%. Requests on the
new Stack fail 3% of the time until you fix its bugs, and Features build at half speed meanwhile. This
is the [strangler pattern](/glossary/strangler-pattern). See
[Choose a Stack](/guides/choose-a-stack).
