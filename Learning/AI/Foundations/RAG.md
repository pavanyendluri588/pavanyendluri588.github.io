---
tags:
  - AI
  - Retrieval
  - LLMs
difficulty: intermediate
estimated_time: 20
prerequisites:
  - LLMs.md
related:
  - ../MCP/Introduction.md
---
# Retrieval-Augmented Generation

Retrieval-augmented generation (RAG) retrieves relevant material at request time and supplies it to a language model as context. It can improve grounding in a chosen corpus and make sources inspectable, but it does not guarantee that retrieval or generation is correct.

## Typical pipeline

1. Split source documents into chunks and attach metadata.
2. Encode chunks for lexical or semantic retrieval and store them in an index.
3. Retrieve and optionally rerank candidates for a query.
4. Supply selected evidence to a model and return citations to source locations.

An internal policy assistant can retrieve current policy sections before answering. If retrieval selects outdated or unrelated material, a fluent answer may still be wrong.

## Evaluation

Measure retrieval relevance, answer correctness, citation support, and behavior when evidence is missing. Include ingestion permissions and source freshness.

## Try it

Write a test question whose answer is absent from the corpus. Define how the system should respond rather than inventing an answer.
