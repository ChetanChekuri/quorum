A CDN caches by a key. If the key leaves out the session cookie, one customer's account page gets cached and served to the next. See [Cached page leak](/incidents/page-leak).

Look at the [CDN](/components/cdn)'s Cache key. Logged-in pages are cached under a key that is the same for everyone.

## In the real world

Valve's [update on the Christmas 2015 issues](https://store.steampowered.com/news/19852) says a configuration error let some users see Steam Store pages generated for other users, for about 34 thousand users over roughly an hour and a half. MDN's guide to [HTTP caching](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/Caching) explains shared caches and how cache keys decide who gets which response.

:::Spoiler
**These pass.**

- Set the CDN's Cache key to include the cookie, and make both origin App Servers one size bigger. Pages stay private, and since fewer requests hit the cache, the origin needs the extra capacity.

**These fail.**

- Doing nothing.
- The cookie key alone. Privacy comes back, but the origin cannot carry the load.
- The query-string key, even with bigger servers. It still shares pages between customers.
- Bigger App Servers alone. The pages still leak.
:::
