---
tags:
  - AI
  - Language Models
difficulty: beginner
estimated_time: 16
prerequisites:
  - Deep-Learning.md
related:
  - Generative-AI.md
  - RAG.md
---
# Large Language Models

A large language model (LLM) is a neural model trained to predict or otherwise model sequences of tokens. A tokenizer maps text to tokens; the model uses context to assign probabilities to possible next tokens.

## Generation

At inference time, a decoding strategy selects tokens repeatedly to form an output. Temperature and sampling settings affect variation, but they do not supply factual grounding. A fluent response can still be incorrect.

The context window bounds what the model can process in one request. For current or private facts, systems often retrieve trusted material rather than relying on model parameters alone.

## Example

Given “The capital of Japan is”, a model assigns probabilities to next tokens and continues the sequence. It is not querying a guaranteed fact database unless the application explicitly connects one.

## Try it

Ask for a factual answer with and without a cited source. Compare confidence, evidence, and what would be needed to verify the result.

## Recall

:::flashcard
Q: Why can a fluent LLM answer still be wrong?
A: The model generates likely token sequences, not guaranteed verified facts; grounding and verification must be provided by the surrounding system.
:::
