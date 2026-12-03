Node.js runs JavaScript on one event loop. A CPU-heavy task such as password hashing blocks everything queued behind it, so one slow kind raises the p99 of every kind. Security raising the bcrypt cost makes each [login 4× heavier](/incidents/loop).

Read the p99 on the [App Server](/components/server). A single-core loop does not get faster when the VM gets bigger.

## In the real world

Node.js's guide on [not blocking the event loop](https://nodejs.org/en/learn/asynchronous-work/dont-block-the-event-loop) explains that one slow callback delays every request queued behind it. Netflix's [Node.js in Flames](https://netflixtechblog.com/node-js-in-flames-ddd073803aa4) describes a Node app whose request latency grew over time while it burned more CPU than expected.

:::Spoiler
**These pass.**

- Switch the App Server's runtime to Node.js cluster mode, which runs one event loop per core.
- Route logins to their own App Servers. Put an [API Gateway](/components/gw) in front, add a second App Server in cluster mode two sizes up that links to the Database, and set the Gateway's Links so only `login` goes to it and `page`, `read` and `write` stay on the first.

**These fail.**

- A bigger App Server. One event loop still uses one core, so the first objective never passes.
:::
