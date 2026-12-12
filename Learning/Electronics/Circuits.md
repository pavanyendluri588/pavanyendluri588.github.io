---
tags:
  - Electronics
  - Circuits
difficulty: beginner
estimated_time: 16
prerequisites:
  - Ohms-Law.md
related:
  - Transistors.md
---
# Circuits

An electric circuit is an interconnected path for electrical quantities. A circuit diagram represents components and connections, not necessarily their physical placement.

## Series and parallel

In a series path, the same current passes through each element. In parallel branches, each branch shares the same voltage across its endpoints. Real circuits can combine both patterns.

## A simple loop

```mermaid
flowchart LR
  B[Battery] --> R[Resistor]
  R --> L[Load]
  L --> B
```

Use [Ohm's law](Ohms-Law.md) for a resistive element. Kirchhoff's current law expresses charge conservation at a node; Kirchhoff's voltage law expresses energy conservation around a lumped circuit loop.

## Try it

Draw a battery and two resistors in series. Mark the current direction and identify which voltage drops add to the battery voltage in an ideal loop.
