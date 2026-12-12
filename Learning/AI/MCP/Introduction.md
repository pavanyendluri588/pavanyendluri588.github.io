# MCP: Introduction

MCP separates an AI application from the services that provide context or perform actions. A **host** is the user-facing AI application, a **client** manages a connection, and a **server** exposes capabilities.

## Server capabilities

- **Tools** are callable operations, typically with structured input and output.
- **Resources** are addressable data that a client can read.
- **Prompts** are reusable prompt templates offered by a server.

The protocol uses JSON-RPC messages and supports initialization, capability negotiation, and notifications. Transports define how those messages move; commonly used options include standard input/output for local processes and HTTP-based transport for remote services.

MCP standardizes the connection contract, not the trustworthiness of a server. Hosts still need to make tool access understandable to users and enforce their own safety and access policies.

## Related notes

- [Discovery](Discovery.md)
- [Authentication](Authentication.md)
- [Authorization](Authorization.md)