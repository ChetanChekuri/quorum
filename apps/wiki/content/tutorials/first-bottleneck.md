---
title: Your first bottleneck
summary: Find the limit of the Garage box, move the database to its own Node, and choose an instance family for the box.
section: tutorials
order: 2
era: 0
aliases: first bottleneck, out of ram, swapping, split the database, cpu credits, burstable, vertical scaling
gdd: /design/10-progression
---

In this lesson you find the Node that limits your Design, work out why, and fix it. The Garage gives
you a memory limit to clear, so start from the Company you made in
[Your first Company](/tutorials/first-company).

## Wait for the first limit

1. Keep the game running and collect your revenue.
2. Watch the App Server card. At a few hundred users, its **Load** row jumps, and the row turns
   amber or red.
3. Look at the App Server. Its outline starts to pulse in amber.

The bottleneck is the one Node that costs you the most revenue now. See
[How requests flow](/explanation/requests) for how the game finds it.

When the box is the bottleneck for the first time, the resize button at the bottom of its card
glows. Do not click it yet. First, find out why the box is full.

## Read the cause

1. Select the App Server. The Inspector opens.
2. Read the red box under the title. It says **Out of RAM and swapping: every request is slower.**
3. Find the **Resources** section. The **RAM** gauge is full.

The App Server and PostgreSQL share one machine, and the database keeps more data in memory as your
users grow, so the box runs out of RAM. It moves memory to disk, which is called swapping, and every
request slows down. On the HUD, **Apdex** falls under its target and **Users** shows a ▼, because
users leave while you wait.

## Move the database to its own Node

The first fix is to give the database its own machine, which is what most teams do early.

1. In the build dock at the bottom, select the **Data** group. You can also press its number key.
   Each pick arms one part, so pick again for every Node you place.
2. Select **Database** in the list. Its price shows at the right of the row.
3. Click the board to the right of the App Server. The Database card appears.
4. Find the blue output port on the App Server card.
5. Drag from that port to the Database card. A Link appears. To cut a Link later, click it, then
   click the **x** that appears on it or press **Delete**.

When you link the first box to a Database, PostgreSQL moves off the box for good. Select the App
Server again. The red box is gone, and the **RAM** gauge is far from full.

Now watch the HUD for half a minute:

- **Apdex** climbs back over its target.
- **Users** shows a ▲ again.
- The outline leaves the App Server, or no Node has it.

If you made a mistake, press **Z** to undo. An undo within 30 seconds refunds the full cost.

:::Note{tone="real"}
One box for the app and the database is how most products start. Moving the database out is the
classic first scaling step. Each part can grow on its own.
:::

## Choose an instance family

The App Server starts on the **General** family. It has steady CPU and never throttles.

1. Select the App Server.
2. Find the **Instance** section in the Inspector. It shows five families: **Burstable**,
   **General**, **Compute**, **Memory**, and **ARM**. ARM needs research.
3. Select **Burstable** to see the cheaper option. If a Tradeoff card opens, read its preview.

A Burstable box costs less per second, but it spends CPU credits when it works hard. When the
credits run out, the **CPU credits** gauge is empty, the Inspector shows **Out of CPU credits:
throttled to 20% CPU.**, and the box runs at a small fraction of its CPU. Select **General** to
leave Burstable.

You can also make the box bigger. Select **Larger** in the **Instance** section, or press **U** with
the Node selected. A larger box has more CPU and RAM, and a higher price. This is
[vertical scaling](/glossary/vertical-and-horizontal-scaling).

The size button in the card footer buys only if you hold it for about 0.6 seconds, so a quick click
does nothing. Keep holding to buy more sizes.

Two guided Sandboxes repeat this lesson on a fixed board: [Out of Credits](/sandboxes/out-of-credits)
and [Shared Box](/sandboxes/shared-box). [How requests flow](/explanation/requests) explains the walk
from Users to data that you have now done twice, and [Your first incident](/tutorials/first-incident)
starts the moment this Company raises its Pre-seed round.
