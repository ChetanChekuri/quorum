gevent monkey patches Python's standard library so blocking calls yield to a hub. A library that does not survive the patch blocks the hub instead, and the requests that touch it fail. See [Library incompatibility](/incidents/gevent-compat).

Look at which App Server shows the errors, and at which request kinds fail. The incident names one of the two. The other server runs the same code and stays healthy, so the fault is in the process, not the Design.

## In the real world

The gevent docs on [monkey patching](https://www.gevent.org/api/gevent.monkey.html) list what gets replaced and warn that patching must happen early and can fail for libraries that do their own I/O. The [introduction](https://www.gevent.org/intro.html) explains the cooperative model behind it, which is why one blocking call stalls the others.

:::Spoiler
**These pass.**

- Restart the App Server that the incident names. In the game this clears the fault.

**These fail.**

- Doing nothing.
- Restarting the other server.
:::
