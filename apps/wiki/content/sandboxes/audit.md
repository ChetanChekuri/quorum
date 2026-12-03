A SOC 2 audit asks you to prove you can recover from losing a region, with a scripted drill. If the auditor finds a gap later, the drill you passed no longer counts and you must pass it again.

Look at the region switcher and the drill control. Everything starts in one region.

## In the real world

A SOC 2 report is an auditor's opinion on how a company runs its controls, and the [AICPA's overview of SOC](https://www.aicpa-cima.com/topic/audit-assurance/audit-and-assurance-greater-than-soc-2) explains what the suite covers. Recovery objectives are what an auditor asks you to show, and AWS's [disaster recovery whitepaper](https://docs.aws.amazon.com/whitepapers/latest/disaster-recovery-workloads-on-aws/disaster-recovery-workloads-on-aws.html) lays out the strategies from backup-and-restore to multi-site.

:::Spoiler
**These pass.**

- Open a second region with an App Server in it, linked to the data stores, with its own Users link. Turn on Spread on the Wide-column Store so the data has a copy there. Then run the drill, and run it again after the audit finding.

**These fail.**

- Never running the drill.
- A drill with one region.
- A second region where the data stays home.
- Not re-running the drill after the finding.
- Switching Spread off after the first pass.
:::
