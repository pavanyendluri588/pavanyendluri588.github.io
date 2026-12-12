# MCP: Discovery

Discovery is how a client learns which capabilities a connected server offers. MCP servers can list tools, resources, and prompts through protocol methods; clients should not assume that a capability exists until it has been discovered or otherwise confirmed.

## Capability lifecycle

1. The client and server initialize and negotiate protocol capabilities.
2. The client requests the relevant capability list.
3. The server may notify the client when a list changes, if that capability is supported.
4. The client refreshes its view and presents current options to the host application.

Discovery describes what is available, not whether a particular user is permitted to use it. Enforce access checks when handling each operation; see [Authorization](Authorization.md).