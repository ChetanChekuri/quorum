A partner's network uses a smaller packet size than yours, so large uploads do not fit and time out on their way in. Retrying sends the same packet again. See [MTU mismatch](/incidents/mtu).

Look at the errors on uploads from the partner. Small requests still work.

## In the real world

RFC 1191 defines [path MTU discovery](https://www.rfc-editor.org/rfc/rfc1191), and RFC 2923 collects the [TCP problems with it](https://www.rfc-editor.org/rfc/rfc2923.html), including connections that hang when the needed ICMP message is filtered. Cloudflare's [Path MTU discovery in practice](https://blog.cloudflare.com/path-mtu-discovery-in-practice) shows what this looks like at a large edge network.

:::Spoiler
**These pass.**

- Use Clamp packet size on the incident. It makes the packets fit the smaller limit.

**These fail.**

- Doing nothing.
- Bigger App Servers. The packets never reach them.
- A 5-second timeout with naive retries on the storage Links. The same large packet is dropped each time.
:::
