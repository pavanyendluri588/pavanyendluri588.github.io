---
tags:
  - Security
  - Identity
difficulty: beginner
estimated_time: 12
related:
  - OAuth.md
  - ../MCP/Authorization.md
---
# Authentication and Authorization

Authentication establishes an identity or verifies a credential. Authorization evaluates whether that identity may perform a particular action on a resource.

## Example

A user signs in with a passkey: that is an authentication event. The application then checks whether the user's role can export a report: that is an authorization decision. A successful sign-in alone should not grant every permission.

## Practical rules

- Authenticate at a trusted boundary and protect credentials in transit and at rest.
- Check authorization for every protected operation, including object-level access.
- Grant least privilege and make permission changes auditable.
- Do not rely on client-side controls for server-side access decisions.

## Try it

Choose a file-sharing application. Write one authentication check and two authorization checks for viewing and deleting a file.
