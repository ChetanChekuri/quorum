A process that leaks memory grows until the kernel kills it, which drops the requests it held. See [Memory leak](/incidents/leak). Real teams recycle workers after a fixed number of requests, so no worker lives long enough to hit the limit.

Look at the memory of the leaking [App Server](/components/server) in its card. The incident names the Node.

## In the real world

Gunicorn's [settings reference](https://docs.gunicorn.org/en/stable/settings.html) describes `max_requests` as a simple way to limit the damage of memory leaks, by restarting a worker after a set number of requests. AWS's [summary of its October 2012 event](https://aws.amazon.com/message/680342/) says a latent memory leak in a reporting agent on storage servers was triggered and set off a large surge of recovery work.

:::Spoiler
**These pass.**

- Turn on Recycle workers on the leaking Node. A recycled worker never grows large enough to be killed.

**These fail.**

- Doing nothing.
- Restarting the Node. It frees the memory, but the leak starts again.
- Adding a spare server, or making the existing ones bigger. The leaking process still dies.
:::
