---
tags:
  - Security
  - OAuth
difficulty: intermediate
estimated_time: 18
related:
  - Authentication-and-Authorization.md
  - ../MCP/Authentication.md
---
# OAuth

OAuth 2.0 is an authorization framework that lets a client obtain limited access to a resource server, often with a user's approval, without receiving the user's password. OAuth tokens represent delegated authority; they are not automatically proof of identity.

## Main roles

- **Resource owner:** the party able to grant access.
- **Client:** the application requesting access.
- **Authorization server:** issues access tokens after a grant flow.
- **Resource server:** hosts the protected API.

For interactive applications, use a current recommended authorization-code flow with PKCE. Validate redirect URIs, issuer, audience, scopes, token lifetime, and deployment-specific security guidance.

OAuth is primarily about delegated authorization. OpenID Connect adds an identity layer on top of OAuth for authentication. See [Authentication and Authorization](Authentication-and-Authorization.md).

## Try it

For an application that reads a user's calendar, list the client, authorization server, resource server, requested scope, and what the user is authorizing.
