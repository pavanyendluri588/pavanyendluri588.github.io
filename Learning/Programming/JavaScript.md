---
tags:
  - Programming
  - JavaScript
difficulty: beginner
estimated_time: 15
related:
  - Algorithms.md
  - Software-Architecture.md
---
# JavaScript

JavaScript is used in browsers and server runtimes. In a browser it can respond to user events, update the DOM, and request static or remote data.

## Asynchronous work

Promises represent work that may finish later. `async` and `await` provide syntax for composing promise-based operations while keeping error handling explicit.

```js
async function loadNote(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Request failed: ${response.status}`);
  return response.text();
}
```

## Try it

Modify the example to parse JSON and explain why checking `response.ok` is useful before reading a response body.
