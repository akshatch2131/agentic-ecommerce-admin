# Agentic E-Commerce MCP Server

Exposes 6 MCP tools over **stdio** (local Claude Desktop / Antigravity) and **Streamable HTTP** (hosted on Render). It never touches MongoDB directly—every call authenticates with `AGENT_API_KEY` against `/api/agent/auth/login`, caches the 1-hour JWT, refreshes automatically on expiry, and hits `/api/agent/*`.

## Tools
- `list_products` (`q`, `category`, `page`, `limit`)
- `get_product` (`sku`)
- `get_inventory` (`lowStock`)
- `update_stock` (`sku`, `delta`, `newStock`, `reason`)
- `get_sales_summary` (`from`, `to`, `groupBy`)
- `low_stock_report`

## Run Locally (stdio)
```bash
BACKEND_URL=http://localhost:5001 AGENT_API_KEY=ag_rw_... node mcp-server/index.js
```

## Run Hosted / Streamable HTTP
```bash
MCP_PORT=5002 MCP_HTTP_TOKEN=dev_mcp_http_token_change_in_prod npm --prefix mcp-server run start:http
```

## Test with MCP Inspector
```bash
npx @modelcontextprotocol/inspector node /absolute/path/to/Akshat_Project/mcp-server/index.js
```
Or point MCP Inspector (`Streamable HTTP`) to `http://localhost:5002/mcp` with `Authorization: Bearer <MCP_HTTP_TOKEN>`.
