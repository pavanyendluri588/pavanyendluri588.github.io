---
tags:
  - Electronics
  - Semiconductors
difficulty: intermediate
estimated_time: 16
prerequisites:
  - Semiconductors.md
related:
  - Circuits.md
---
# Transistors

A transistor is a semiconductor device used to control current or voltage. In digital circuits, transistors are arranged to implement switching behavior; in analog circuits, they can amplify signals within an operating region.

## MOSFET intuition

A metal-oxide-semiconductor field-effect transistor uses an electric field at the gate to control a conductive channel between source and drain. A small gate signal can control a larger channel current, within the device's limits.

## Switching model

A simple digital abstraction treats a transistor as on or off. Real devices have finite switching time, leakage, capacitance, and power dissipation. Those details matter in fast or power-efficient circuits.

## Try it

Sketch a transistor-controlled lamp circuit. Identify the control input, switched path, and a safe current-limiting element.
