# Authentication & RBAC

## 1. Human Roles Matrix

| Capability | `admin` | `inventory_manager` | `analyst` |
| :--- | :---: | :---: | :---: |
| View Dashboard & Sales | Yes | Yes | Yes |
| List / Search Products & Inventory | Yes | Yes | Yes |
| Download Inventory / Sales (`.xlsx` / `.csv`) | Yes | Yes | Yes |
| Create / Update / Delete Products | Yes | Yes | No (`403`) |
| Update Inventory Stock | Yes | Yes | No (`403`) |
| Upload Inventory / Sales Spreadsheets | Yes | Yes | No (`403`) |
| Prompt Console: Read & Dashboards | Yes | Yes | Yes |
| Prompt Console: Mutate / Upload | Yes | Yes | Blocked |
| Manage Users (`/api/users`) | Yes | No (`403`) | No (`403`) |
| Manage Agent Keys (`/api/agent-clients`) | Yes | No (`403`) | No (`403`) |
| View Audit Logs (`/api/audit-logs`) | Yes | No (`403`) | No (`403`) |

## 2. Human Login Flow
1. Client posts `{ email, password }` to `POST /api/auth/login`.
2. Backend verifies password against `User.passwordHash` (`bcryptjs`) and issues a 12-hour JWT signed with `JWT_SECRET`.
3. Protected routes run `verifyToken` followed by `allowRoles(...roles)`.

## 3. Agent Token Flow
1. Admin generates an `AgentClient` key (`ag_...`) in the UI or via `seed.js`. Only the SHA-256 hash (`apiKeyHash`) is saved in MongoDB; plaintext is shown once.
2. External agent exchanges `{ apiKey }` at `POST /api/agent/auth/login`.
3. Backend returns a 1-hour JWT signed with `AGENT_JWT_SECRET` (kept separate from human `JWT_SECRET`) containing `clientId` and `scopes[]`.
4. Agent routes run `verifyAgent` (also checks `client.active === true`) and `requireScope(scope)`. Missing scopes return `403 INSUFFICIENT_SCOPE`.

## 4. MCP Server Auth
- **Outbound to Backend:** `mcp-server/auth.js` logs in with `AGENT_API_KEY`, caches the 1-hour JWT in memory, and refreshes before expiry or on `401`. The backend reads `AgentClient.actorType === "mcp"` directly from MongoDB so clients cannot spoof `actorType` via headers.
- **Inbound to Hosted HTTP (`/mcp`):** Validates `Authorization: Bearer <MCP_HTTP_TOKEN>`.
