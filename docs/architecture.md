# System Architecture

This system separates human administration, natural-language tool orchestration, scoped external agent APIs, and MCP client integration while keeping MongoDB behind a single backend boundary.

```mermaid
flowchart LR
  subgraph Clients
    UI["React Admin UI<br/>(Vite + Recharts)"]
    EXT["External AI Agent<br/>(REST + OpenAPI)"]
    MCPClient["Claude Desktop /<br/>MCP Inspector"]
  end

  subgraph Services
    MCP["MCP Server<br/>(stdio & Streamable HTTP)"]
    API["Express Backend<br/>(Auth, RBAC, Excel, Prompt, Agent JSON)"]
    LLM["LLM Provider<br/>(Gemini / Keyword Fallback)"]
  end

  DB[("MongoDB Atlas<br/>Products, Sales, Users,<br/>AgentClients, AuditLogs, PendingActions")]

  UI -- "Human JWT + REST / Upload" --> API
  API -- "Tool selection only (no DB queries)" --> LLM
  EXT -- "API Key -> 1h Agent JWT" --> API
  MCPClient -- "stdio / Bearer HTTP" --> MCP
  MCP -- "Agent JWT + X-Actor-Type: mcp" --> API
  API -- "Mongoose + Zod validation" --> DB
```

## Key Boundaries
1. **Admin UI (`frontend/`)**: Role-aware React SPA for `admin`, `inventory_manager`, and `analyst`. Communicates strictly with `/api/*` using a human JWT.
2. **Prompt Layer (`backend/utils/llm.js`, `promptTools.js`)**: The LLM only picks a named tool + JSON args; the backend validates arguments with `zod`, enforces the caller's role, stores `PendingAction` records for destructive deletes, and runs pre-written Mongoose aggregations for dashboards.
3. **Agent JSON Layer (`backend/routes/agentRoutes.js`)**: Separate `AGENT_JWT_SECRET`, API-key-to-JWT exchange, OAuth-style scopes, rate limiting (`express-rate-limit`), OpenAPI discovery (`/api/agent/openapi.json`), and a uniform `{ success, data, meta, error }` envelope.
4. **MCP Server (`mcp-server/`)**: Stateless adapter over `/api/agent/*` supporting both local `stdio` and hosted `Streamable HTTP`. Never connects to MongoDB directly.
