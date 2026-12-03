A cloud provider drops support for an old Kubernetes version and upgrades the Cluster for you. Pods that use removed APIs crash-loop. See [Forced cluster upgrade](/incidents/cluster-upgrade).

Look at the [Kubernetes Cluster](/components/cluster) that the App Servers run on. You have 40 seconds to be serving again once it breaks, so the work is to get traffic off the broken Pods, not to repair them.

## In the real world

Kubernetes keeps a [deprecated API migration guide](https://kubernetes.io/docs/reference/using-api/deprecation-guide/) because each release removes APIs that manifests may still use. Reddit's [Pi-Day outage write-up](https://www.reddit.com/r/RedditEng/comments/11xx5o0/you_broke_reddit_the_piday_outage/) describes a 314-minute outage during a cluster upgrade, and says Kubernetes has no supported downgrade procedure, so reverting was not an easy way out.

:::Spoiler
**These pass.**

- Place a fresh Cluster and move the App Servers' Links to it.
- Or unlink the App Servers from the Cluster, so they run without it.

**These fail.**

- Doing nothing.
- Bigger App Servers.
:::
