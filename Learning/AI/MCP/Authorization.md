# MCP: Authorization

Authorization decides what an authenticated identity is allowed to do. Treat every tool call and resource read as an operation that needs an explicit policy, rather than assuming that a valid connection implies unrestricted access.

## Build a narrow policy

- Grant only the capabilities required for the task.
- Validate tool inputs on the server, even if the client presents a schema.
- Scope access to the relevant user, tenant, and resource.
- Require confirmation for consequential actions where appropriate.
- Record useful audit events without logging tokens or sensitive payloads.

Authentication establishes identity; authorization evaluates permissions for a requested action. The distinction is especially important when one MCP server exposes tools with different levels of impact.

See [Authentication](Authentication.md) and [Discovery](Discovery.md).