# A2A: Authentication

An A2A deployment must establish trust at its service boundary before exchanging task data. The protocol's discovery and message formats do not remove the need for deployment-level identity, transport security, and authorization policy.

## Operational checklist

- Use HTTPS for network communication.
- Authenticate the calling service using a mechanism supported by both parties.
- Validate identity and permissions on every protected operation.
- Avoid putting long-lived secrets in agent messages or capability descriptions.
- Document how credentials are issued, rotated, and revoked.

The exact authentication mechanism depends on the deployment and current protocol guidance. Keep identity checks separate from the agent's natural-language reasoning.