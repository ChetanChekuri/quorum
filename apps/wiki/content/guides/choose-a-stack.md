---
title: Choose a Stack
summary: Pick the runtime and framework for your App Servers from the limit your Design hits, then move to it with a migration that shifts traffic in steps.
section: guides
order: 8
aliases: stack, runtime, framework, language, migration, php, node, go, java, rust, elixir, strangler
gdd: /design/06-runtimes
---

Use this guide when your App Servers hit a limit that capacity does not fix, or when you want the
Team to ship Features faster.

A Stack is a runtime and a framework. No Stack is strictly better. Each one trades throughput, tail
latency, memory, and how fast the Team ships. See [Runtimes](/runtimes) for every option and its
numbers.

## Name the problem first

1. Select an App Server and read its **Resources** gauges.
2. Find your problem in the table. It points to the Stacks that fix it.

| What you see                                   | Stacks that help                                                                                                               |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| **RAM** is full before **CPU**.                | A runtime with little memory per request: [Go](/runtimes/go), [Tokio](/runtimes/tokio), [Node.js](/runtimes/node).             |
| **Workers busy** is full and CPU is low.       | A runtime where waiting holds no worker: [Go](/runtimes/go), [Node.js](/runtimes/node), [Kestrel](/runtimes/kestrel).          |
| One slow request raises the p99 of every kind. | A runtime with no single event loop: [Go](/runtimes/go), [BEAM](/runtimes/beam). Or [Node.js cluster](/runtimes/node_cluster). |
| The p50 is fine and the p99 spikes.            | A runtime with no GC pauses: [Tokio](/runtimes/tokio), [BEAM](/runtimes/beam). Or tune the collector on Java and Go.           |
| CPU is full on a small Design.                 | A faster runtime, or a framework with less overhead. [OPcache](/research/opcache) makes PHP 2.5 times faster.                  |
| Features ship too slowly.                      | A framework that ships fast: [Laravel](/frameworks/laravel), [Rails](/frameworks/rails), [Django](/frameworks/django).         |

Fast-shipping frameworks cost CPU, and Laravel, Rails, and Django send
[N+1 queries](/glossary/n1-query) until you research [Eager loading](/research/eager-loading).

## Compare the options

1. Open the **Runtime** section of the App Server.
2. Hold the pointer over a runtime. A Tradeoff card draws its six axes against your current Stack,
   with a preview of what it does to this Design.
3. A greyed option needs Research. Its tooltip names the Research that unlocks it.

In a Company, an App Server that runs a Service lists only the runtimes of that Service's language,
and its **Framework** section shows the Service's framework. To compare languages, open the
**Runtime** section of an empty App Server, one whose **Service** is empty.

Also compare the language's salary and time to hire. You hire engineers for the languages your App
Servers run, so a rare language makes the Team more expensive and slower to grow. Engineers who do not
know the new language work slower until you train them, which is cheaper than laying them off and
hiring again. See [Team and velocity](/explanation/team-and-velocity).

## Start the migration

In a Company, a Service's language and framework belong to its code, so changing them is a rewrite
of that Service, and only that Service. Each Service keeps its own Stack, so the monolith can stay
on PHP while a carved-out search Service runs Go.

1. Press **T** to open the Team panel, and open the Service's card.
2. Under **Stack**, pick the new language or framework. The game starts a migration and puts its
   first step on the Team backlog. A migration card at the top shows the old and new Stack.

The cost in Dev Hours depends on how large the change is and on that Service's codebase: a framework
costs less than a new language, and a slow-shipping language costs most of all. A Service with no
code yet switches at once.

A runtime of the same language is not a rewrite. Pick it in the App Server's **Runtime** section:
that App Server restarts on it, and it costs no Dev Hours.

## Shift traffic in steps

The migration moves the Service's App Servers to the new Stack in four steps: 5%, 25%, 50%, and 100%. This is the
[strangler pattern](/glossary/strangler-pattern).

1. Wait until the card shows **Ready**. The Team has built the step.
2. Click **Shift to …%**. The game moves that share of App Servers to the new Stack. They restart
   cold. With **Autopilot** on, the game shifts each ready step for you.
3. Watch the **Bugs** badge on the card. Requests on the new Stack fail a small share of the time
   until the **Fix migration bugs** task ships. The game queues that task for you.
4. Check Apdex and the error share on the HUD after each step.

If the new Stack makes things worse, click **Cancel** on the card. The moved App Servers go back,
and the Dev Hours you spent are lost. You cannot cancel after the last step. Fix its bugs instead.

:::Note{tone="warn"}
Features build at half speed while a migration runs. Start one when the Design is stable, not
during an incident.
:::

## Smaller changes

You do not always need to move the whole monolith. If one capability wants another language, such
as search on Go, set up a Go Service from **New Service** on the Team panel, deploy it to an App
Server, and carve that capability into it. See
[Carving out a Service](/explanation/team-and-velocity#carving-out-a-service).

You do not always need a new language:

- **Pool size.** On PHP-FPM and Gunicorn, the **Pool size** section sets the workers. Keep the count
  at or under **RAM fits**.
- **Collector.** On Java, research [ZGC](/research/zgc) and pick it in **Collector**.
- **GOGC.** On Go, research [Go GC tuning](/research/gogc-tuning) and change **GOGC**.
- **Node.js cluster.** Research [Node.js cluster mode](/research/node-cluster) to use every core.

Workers run their own Stack. A change on a Worker takes effect on that Worker at once, and after the
last shift the migration card reads **Migrated** until Fix migration bugs ships, then closes. The
gauge that was full when you started has room now, and **Velocity** on the Users Node shows how fast
the new Stack ships.

The [Event Loop Stall](/sandboxes/event-loop-stall) and [GC Pauses](/sandboxes/gc-pauses) Sandboxes
each show one runtime's weakness, and in a Sandbox a Stack change applies at once with no migration.
[Runtimes](/runtimes) lists every option and its numbers, and [Read p99](/guides/read-p99) covers the
GC pauses and event-loop stalls you may have just left behind.
