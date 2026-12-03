A user on a slow connection holds an App Server slot for as long as the upload takes. Enough of them and the slots run out for everyone. The usual answer is to accept the file fast and hand the processing to a background worker.

Look at how many slots the uploads hold on the [App Server](/components/server)s. Later, one upload fails every time it is processed and keeps coming back as a [poison message](/incidents/poison).

## In the real world

Cloudflare's [explainer on Slowloris](https://www.cloudflare.com/learning/ddos/ddos-attack-tools/slowloris/) shows how slow connections held open can exhaust a server's connection slots without much traffic. Heroku's [request timeout documentation](https://devcenter.heroku.com/articles/request-timeout) describes the limit on how long a web request may run and why long work belongs in the background.

:::Spoiler
**These pass.**

- Place a [Queue](/components/queue) and a [Worker](/components/worker). Link both App Servers to the Queue, the Queue to the Worker, and the Worker to Object Storage and the Database.
- Turn on the Queue's dead-letter queue, so a task that keeps failing moves aside instead of blocking the Queue.

**These fail.**

- Doing nothing.
- A Queue with no dead-letter queue. It passes the first two objectives, then the poison message keeps the depth above 500.
- Raising the App Servers' workers to 40. More slots do not take the uploads off them.
:::
