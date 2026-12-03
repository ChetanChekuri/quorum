A dependency publishes a malicious version, a deploy installs it, and the code runs inside your servers and sends data out. Defences are pinned versions and lockfiles. See [Supply-chain compromise](/incidents/supply-chain).

Look at the App Servers' outbound traffic and the incident banner. The package is in production now.

## In the real world

The [event-stream incident](https://github.com/dominictarr/event-stream/issues/116) was reported in an npm package that a new maintainer had taken over and changed. The [oss-security post on xz/liblzma](https://www.openwall.com/lists/oss-security/2024/03/29/4) reports a backdoor in upstream releases that led to SSH server compromise. npm's docs on [package-lock.json](https://docs.npmjs.com/cli/v10/configuring-npm/package-lock-json) describe how installs are pinned.

:::Spoiler
**These pass.**

- Use Pin and redeploy from the incident banner. It pins the package to its last good version and ships it, which gets the malicious one out of production.

**These fail.**

- Doing nothing.
- Bigger App Servers. They would only run the bad package faster.
:::
