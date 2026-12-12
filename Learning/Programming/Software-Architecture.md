---
tags:
  - Programming
  - Architecture
difficulty: intermediate
estimated_time: 18
related:
  - ../AI/Agentic-AI/Multi-Agent-Systems.md
---
# Software Architecture

Software architecture is the set of important structures and decisions that shape a system: components, responsibilities, interfaces, data flow, and operational constraints. It should make change safer and expose the trade-offs that matter.

## Useful questions

- Which component owns each piece of data?
- Where are trust boundaries and failure boundaries?
- Which behavior must remain stable for other components?
- What is the simplest design that meets current quality attributes?

A static knowledge site can keep Markdown as its source of truth, generate indexes during deployment, and render documents in the browser. The generated index is a build artifact, not a second content registry.

## Try it

Draw the request path for a browser that loads an index, fetches Markdown, sanitizes rendered HTML, and records a local bookmark.
