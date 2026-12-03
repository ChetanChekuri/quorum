A new JVM server starts slowly: it compiles hot code as it goes, so its first requests are slow. A spike that adds copies hands them traffic while they are cold. In the game that is the gap between asking for capacity and having it.

Look at the Tomcat [App Server](/components/server)'s speed when load rises. A [spike](/incidents/spike) at 4× arrives in the second objective, and the third wants the Burn back down.

## In the real world

Azul's [article on Java warmup](https://www.azul.com/blog/java-warmup-and-the-scaling-loop-problem) describes the loop where fresh JVMs are slow, load rises, and the autoscaler adds more fresh JVMs. Pokémon GO's 2016 launch drew [50 times the traffic Niantic had expected](https://www.theguardian.com/technology/2016/sep/30/pokemon-go-traffic-google), which shows how far a forecast can miss.

:::Spoiler
**These pass.**

- Place an [Autoscaler](/components/autoscaler) linked from the App Server and a [Kubernetes Cluster](/components/cluster), with min copies 2 by day.
- When the spike is over, set min copies to 1 so the spare copy stops costing Burn.

**These fail.**

- Doing nothing.
- Keeping min copies at 2 at night. It rides out the spike but breaks the Burn cap.
- A bigger App Server. It stops at the same Burn cap.
- An Autoscaler with no Cluster and one minimum copy. The test shows it recovers more slowly than the spare-copy version.
:::
