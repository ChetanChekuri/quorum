GPU capacity can run out. A provider may reclaim a node and have no replacement for weeks, and a feature that depends on one GPU goes dark. See [GPU shortage](/incidents/gpu-shortage).

Look at the one [GPU Node](/components/gpu) behind the App Servers. When it goes, nothing answers the AI prompts.

## In the real world

WIRED's report on [Nvidia chip shortages](https://www.wired.com/story/nvidia-chip-shortages-leave-ai-startups-scrambling-for-computing-power) describes AI startups delaying launches and trimming profits because they could not get GPUs. SemiAnalysis's [study of AI capacity constraints](https://semianalysis.com/2023/07/05/ai-capacity-constraints-cowos-and/) looks at the supply chain behind it.

:::Spoiler
**These pass.**

- Place an [LLM API](/components/llm) and link both App Servers to it. It is the fallback when the GPU is gone.
- Or place a second GPU Node, three sizes up on an A100, and link both App Servers to it.

**These fail.**

- Doing nothing.
- A bigger GPU Node. It is the node that gets reclaimed.
:::
