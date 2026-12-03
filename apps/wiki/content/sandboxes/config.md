A config change that reaches every server at once can crash them all at once. Staged rollouts exist because of this. See [Bad config push](/incidents/config).

Look at the App Servers: they went down together, right after the push. Two servers behind a Load Balancer give no safety here, because both took the same change at the same moment.

## In the real world

Cloudflare's [18 November 2025 post-mortem](https://blog.cloudflare.com/18-november-2025-outage/) records a change deployed at 11:05 UTC whose effects reached customer traffic at 11:28, and the investigation first chased the wrong cause. Google's [canarying chapter](https://sre.google/workbook/canarying-releases/) explains why a change should meet a small slice of traffic before it meets all of it.

:::Spoiler
**These pass.**

- Roll the config back from the incident banner. The previous config comes back and the servers recover.

**These fail.**

- Doing nothing.
- Bigger App Servers. The crash is the config, so more capacity does not stop it.
:::
