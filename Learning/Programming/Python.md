---
tags:
  - Programming
  - Python
difficulty: beginner
estimated_time: 15
related:
  - Algorithms.md
  - Data-Structures.md
---
# Python

Python is a general-purpose language with readable syntax and a broad standard library. Programs are organized from expressions, statements, functions, and modules.

## Small example

```python
def mean(values):
  if not values:
    raise ValueError("values must not be empty")
  return sum(values) / len(values)

print(mean([2, 4, 6]))
```

The explicit empty-input check defines behavior for an important edge case. Type hints, tests, and clear interfaces become increasingly useful as a program grows.

## Try it

Write a function that returns the largest value in a non-empty list. Decide what it should do with an empty list and test both cases.
