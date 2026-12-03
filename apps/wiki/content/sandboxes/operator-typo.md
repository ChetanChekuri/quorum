A command meant to remove one Node matches the whole Component, and most of its Nodes go with it. See [Operator typo](/incidents/operator-typo).

Real teams guard against this with confirmation prompts and by scoping commands to one target. Look at the Board: most of the Database's Nodes are gone, and the App Servers still point at them. You have 40 seconds to be serving again.

## In the real world

Amazon's [summary of the February 2017 S3 disruption](https://aws.amazon.com/message/41926/) says an authorized team member running a playbook command meant to remove a small number of servers entered an input incorrectly, so a larger set was removed than intended. It also describes the changes made so the tool removes capacity more slowly.

:::Spoiler
**These pass.**

- Place a new Database, size it up three steps, and link every App Server to it in place of the old one.

**These fail.**

- Doing nothing.
- Bigger App Servers. The data tier is what is missing.
:::
