# Multi-Agent Systems

A multi-agent system assigns work to multiple model-driven actors, often with different tools or responsibilities. The design question is not simply how many agents to create, but whether separating responsibilities improves reliability enough to justify the extra coordination.

## Common patterns

- **Coordinator and specialists:** a coordinator routes tasks and combines specialist results.
- **Handoff:** one agent transfers control and a bounded task to another.
- **Parallel review:** independent agents examine the same material, followed by a synthesis step.

## Design considerations

Define what each agent may do, what information it receives, and how its result is checked. Keep shared state small and structured. Set limits on turns, tool calls, and elapsed time so a stalled handoff cannot run indefinitely.

## Related notes

- [LangGraph](LangGraph.md)
- [Agent2Agent](../A2A/index.md)