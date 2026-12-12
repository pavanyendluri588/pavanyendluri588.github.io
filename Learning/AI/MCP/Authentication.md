# MCP: Authentication

Authentication establishes which client or user is presenting a request. For remote MCP services that use HTTP, the protocol's authorization guidance builds on established OAuth mechanisms rather than defining a new identity system.

## Practical principles

- Use a trusted identity provider and validate tokens for the intended issuer, audience, and lifetime.
- Keep credentials out of prompts, logs, source control, and tool arguments.
- Use the transport's documented authentication flow; local process connections have a different trust boundary from remote HTTP services.
- Return clear authentication errors without disclosing secrets or internal implementation details.

Authentication answers **who is making the request**. It does not by itself decide which tools or data that identity may use; see [Authorization](Authorization.md).

Protocol details evolve, so consult the current MCP authorization specification when implementing a server.