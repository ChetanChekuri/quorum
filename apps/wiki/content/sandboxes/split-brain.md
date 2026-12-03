When a network partition cuts a cluster in two, each half can keep serving its own clients, and messages sent on one side never reach the other. See [Split brain](/incidents/split-brain). Real clusters rejoin by restarting the node that lost the vote.

Look at the clustered Erlang [Realtime Hub](/components/ws): delivery drops by half after the partition.

## In the real world

RabbitMQ's documentation on [clustering and network partitions](https://www.rabbitmq.com/docs/partitions) describes how a cluster behaves when nodes lose contact and what its partition handling modes trade away. GitHub's [October 2018 post-incident analysis](https://github.blog/news-insights/company-news/oct21-post-incident-analysis/) shows two sites holding diverging data after a 43-second network loss.

:::Spoiler
**These pass.**

- Restart the Hub. The cluster rejoins and messages flow again.

**These fail.**

- Doing nothing. The split never rejoins.
- Restarting an App Server. It is not the Hub, so nothing rejoins.
:::
