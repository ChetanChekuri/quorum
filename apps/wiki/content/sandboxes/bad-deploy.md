A deploy that ships a bug fails requests on every App Server it reaches. The two ways out are to undo it or to ship in small enough steps that the bug only reaches a few servers. See [Bad deploy](/incidents/bad-deploy).

Look at the error rate and the [CI/CD Pipeline](/components/ci)'s deploy strategy. The Board has two App Servers behind it.

## In the real world

In the SEC's order on [Knight Capital](https://www.sec.gov/files/litigation/admin/2013/34-70694.pdf), a rollout of new trading code left one server running the old code, and the firm lost over $460 million from the resulting unwanted positions. Google's [release engineering chapter](https://sre.google/sre-book/release-engineering/) and its [canarying chapter](https://sre.google/workbook/canarying-releases/) explain why changes go out to a few servers first.

:::Spoiler
**These pass.**

- Roll back from the incident banner. The previous version comes back and the errors stop.
- Or set the CI/CD Pipeline's deploy strategy to canary, so a new version reaches a small share of servers first and the bad one is caught early.

**These fail.**

- Doing nothing.
- A rolling deploy. It still sends the bug through every server, only more slowly.
- A bigger App Server. Capacity does not fix a bug.
:::
