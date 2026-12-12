---
tags:
  - AI
  - Machine Learning
difficulty: beginner
estimated_time: 15
related:
  - Deep-Learning.md
prerequisites:
  - Artificial-Intelligence.md
---
# Machine Learning

Machine learning (ML) builds a model by adjusting its parameters using data and an objective. The trained model maps inputs to predictions or actions; training data is not a hand-written rulebook.

## Common learning setups

- **Supervised learning** uses examples paired with target labels.
- **Unsupervised learning** seeks structure without target labels.
- **Reinforcement learning** improves a policy from rewards and consequences over sequences of actions.

## Example: a classifier

A model predicts whether a support request is urgent from previously reviewed examples. A held-out test set estimates performance on examples the model did not train on; it should not be used repeatedly to tune the model.

Check for data leakage, class imbalance, changing data distributions, and the cost of false positives versus false negatives.

## Try it

For a house-price predictor, identify a target, three input features, one possible source of bias, and a sensible evaluation metric.

## Recall

:::flashcard
Q: What separates supervised learning from unsupervised learning?
A: Supervised learning trains from examples with target labels; unsupervised learning seeks structure without those target labels.
:::

## Check your understanding

:::quiz
Q: Which dataset is used to estimate performance on examples the model did not train on?
Options: Training set | Held-out test set | Feature list
Answer: Held-out test set
Explanation: A held-out test set provides an estimate of generalization when it remains separate from training and tuning.
:::
