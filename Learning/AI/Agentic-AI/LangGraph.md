# LangGraph

LangGraph is a framework for building stateful, multi-step applications around language models. A graph makes control flow explicit: nodes perform work, edges choose what happens next, and shared state carries information between steps.

## Core model

- **State** is the data passed through a run. Updates from nodes are combined according to the graph's state schema.
- **Nodes** are functions that read state and return updates. They can call a model, validate data, or invoke a tool.
- **Edges** connect nodes. Conditional edges route execution based on the current state.
- **Persistence** saves checkpoints so a run can resume, support human review, or preserve conversation history.

## Why use a graph?

An explicit graph is useful when a workflow needs loops, branching, retries, or human approval. A simple linear chain is often easier for a fixed sequence; a graph earns its keep when control flow is part of the application.

## Related notes

- [Agentic AI](index.md)
- [Multi-Agent Systems](Multi-Agent-Systems.md)