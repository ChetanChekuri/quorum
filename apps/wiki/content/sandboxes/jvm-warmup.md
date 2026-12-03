A JVM starts cold and compiles code as it runs, so a new copy serves slowly for its first seconds. If the Load Balancer sends it a full share at once, it falls behind, which hurts most when an Autoscaler adds copies during a spike. See [JVM warmup under load](/incidents/jvm-warmup).

Look at the new copies: for their first 30 seconds they run at 30% speed.

## In the real world

Azul's [article on Java warmup](https://www.azul.com/blog/java-warmup-and-the-scaling-loop-problem) explains that a fresh JVM runs slowly until its hot code is compiled, and that this can feed a scaling loop under load. AWS's [target group attributes for Application Load Balancers](https://docs.aws.amazon.com/elasticloadbalancing/latest/application/edit-target-group-attributes.html) include a slow start mode that ramps up traffic to new targets.

:::Spoiler
**These pass.**

- Turn on Slow start on the [Load Balancer](/components/lb). It gives a new copy a small share first and raises it, so the cold copy is not swamped.

**These fail.**

- Doing nothing.
:::
