---
tags:
  - AI
  - Neural Networks
difficulty: beginner
estimated_time: 18
prerequisites:
  - Machine-Learning.md
related:
  - LLMs.md
---
# Deep Learning

Deep learning is a branch of machine learning based on neural networks with multiple layers of learned transformations. During training, an optimizer adjusts parameters to reduce a loss function.

## The training loop

1. A forward pass produces a prediction.
2. A loss function measures how far it is from a target.
3. Backpropagation computes how parameter changes affect the loss.
4. An optimizer updates parameters, and the process repeats over batches.

Depth lets networks compose simpler representations into more complex ones. It does not guarantee that a model understands a task or generalizes safely.

## Try it

Explain why training accuracy can be high while test accuracy is low. Name one technique that can reduce overfitting.

## Recall

:::flashcard
Q: What does backpropagation calculate during neural-network training?
A: Gradients that describe how parameter changes would affect the loss, allowing an optimizer to update parameters.
:::
