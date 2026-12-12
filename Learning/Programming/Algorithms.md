---
tags:
  - Programming
  - Algorithms
difficulty: beginner
estimated_time: 15
related:
  - Data-Structures.md
  - ../Mathematics/Algebra.md
---
# Algorithms

An algorithm is a finite procedure for solving a class of problems. Analyze both correctness and resource use; a fast procedure that returns the wrong result is not a solution.

## Linear search

```python
def find_index(values, target):
    for index, value in enumerate(values):
        if value == target:
            return index
    return -1
```

In the worst case, linear search checks every item, so time grows proportionally to input length: $O(n)$. If data is sorted and random access is available, binary search reduces comparisons to $O(\\log n)$.

## Try it

For a list of 1000 items, compare the maximum checks needed by linear and binary search. State the assumptions binary search needs.
