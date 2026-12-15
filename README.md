# Agentic E-Commerce Admin & Inventory Management System

An agentic D2C e-commerce admin panel, prompt-driven operations console, scoped Agent JSON API, and MCP server built for the Blackberrys catalog (with automatic fallback for any Shopify storefront or local `sample-data/products.json`). There is no customer storefront—only the internal Admin UI, Backend API, Agent JSON layer, and MCP server.

## Live Link Placeholders
- **Admin App (Vercel):** `https://<your-vercel-app>.vercel.app`
- **Agentic JSON Base URL (Render):** `https://<your-backend-service>.onrender.com/api/agent`
- **OpenAPI Spec:** `https://<your-backend-service>.onrender.com/api/agent/openapi.json`
- **MCP Server URL (Render Streamable HTTP):** `https://<your-mcp-service>.onrender.com/mcp`

## Tech Stack
- **Frontend:** React (Vite), React Router, Axios, Recharts, plain CSS
- **Backend:** Node.js, Express, MongoDB + Mongoose, `helmet`, `cors`, `express-rate-limit`, `zod`
- **Auth:** Human JWT + `bcryptjs`; Agent SHA-256 API keys exchanged for 1h JWT (`AGENT_JWT_SECRET`)
- **Spreadsheets:** `multer`, `xlsx` (SheetJS), `csv-parse`
- **LLM Prompt Layer:** `@google/generative-ai` (Gemini tool calling, swappable via `LLM_PROVIDER` in `backend/utils/llm.js`, with deterministic keyword fallback)
- **MCP Server:** `@modelcontextprotocol/sdk` (`stdio` + Streamable HTTP)

## Project Structure
```text
.
├── backend/
│   ├── controllers/        # Auth, users, products, inventory, sales, excel, prompt, agent, audit
│   ├── middleware/         # verifyToken, allowRoles, verifyAgent, requireScope, rate limiter
│   ├── migrations/         # Schema & index evolution notes (README.md)
│   ├── models/             # User, Product, Sale, AgentClient, AuditLog, PendingAction
│   ├── routes/             # Express route definitions
│   ├── scripts/            # seed.js, setup-brand.js
│   ├── utils/              # db.js, llm.js, promptTools.js, audit.js, shopifyMapper.js, sampleFiles.js
│   ├── server.js
│   └── package.json
├── frontend/
│   ├── src/
│   │   ├── components/     # Layout.jsx
│   │   ├── context/        # AuthContext.jsx
│   │   ├── pages/          # Login, Dashboard, Products, Inventory, Sales, UploadDownload, PromptConsole, AgentSite, Users, AgentKeys, AuditLogs
│   │   ├── utils/          # api.js, chartHelpers.js
│   │   ├── App.jsx
│   │   ├── main.jsx
│   │   └── styles.css
│   ├── vercel.json
│   ├── vite.config.js
│   └── package.json
├── mcp-server/
│   ├── tools/              # 6 MCP tools wrapping /api/agent/*
│   ├── auth.js             # Agent JWT login, caching, refresh, 401/403/429 error mapping
│   ├── index.js            # stdio + Streamable HTTP transport entry point
│   ├── mcp.json            # Sample client config
│   ├── README.md
│   └── package.json
├── sample-data/            # inventory.xlsx, sales.csv, products.json, shopify-export.csv
├── docs/                   # architecture.md, auth-rbac.md, setup-prompt.md, demo-script.md
├── .env.example
├── .gitignore
└── README.md
```

---

## Local Setup

### 1. Environment Variables
Create per-service `.env` files from `.env.example` (or a root `.env`):
- `backend/.env`: `PORT=5001`, `MONGO_URI`, `JWT_SECRET`, `AGENT_JWT_SECRET`, `LLM_PROVIDER=gemini`, `LLM_API_KEY`, `FRONTEND_URL=http://localhost:5173`, `BACKEND_URL=http://localhost:5001`, `BRAND_DOMAIN=blackberrys.com`
- `frontend/.env`: `VITE_API_URL=http://localhost:5001`
- `mcp-server/.env`: `BACKEND_URL=http://localhost:5001`, `AGENT_API_KEY=<mcp-agent-key-from-seed>`, `MCP_HTTP_TOKEN=<bearer-token>`, `MCP_PORT=5002`

### 2. Install & Seed
```bash
npm --prefix backend install
npm --prefix frontend install
npm --prefix mcp-server install

# Seed products, 6 months of sales, 3 demo users, 3 agent keys, and sample xlsx/csv files
npm --prefix backend run seed
```

### 3. Run All 3 Services Locally
```bash
# Terminal 1: Backend API (http://localhost:5001)
npm --prefix backend start

# Terminal 2: Admin Frontend (http://localhost:5173)
npm --prefix frontend run dev

# Terminal 3 (optional): MCP Server over Streamable HTTP (http://localhost:5002/mcp)
npm --prefix mcp-server run start:http
# Or local stdio transport:
node mcp-server/index.js
```

---

## Test Credentials

### Human Accounts (created by `seed.js`)
| Role | Email | Password | Permissions |
| :--- | :--- | :--- | :--- |
| `admin` | `admin@blackberrys-demo.com` | `Admin@123` | Full access (products, inventory, sales, Excel, prompts, users, agent keys, audit logs) |
| `inventory_manager` | `manager@blackberrys-demo.com` | `Manager@123` | Products CRUD, inventory updates, Excel upload/download, sales view, prompt edits |
| `analyst` | `analyst@blackberrys-demo.com` | `Analyst@123` | Read-only catalog/inventory/sales, dashboards, Excel/CSV downloads; mutations blocked (`403`) |

### Agent API Keys (printed once by `npm --prefix backend run seed`)
| Client Name | Key Format | Scopes |
| :--- | :--- | :--- |
| `Demo Read-Write Agent` | `ag_rw_<printed-by-seed>` | `read:catalog`, `read:inventory`, `write:inventory`, `read:sales`, `read:admin` |
| `Demo Read-Only Agent` | `ag_ro_<printed-by-seed>` | `read:catalog`, `read:inventory`, `read:sales` |
| `Demo MCP Agent` | `ag_mcp_<printed-by-seed>` | `read:catalog`, `read:inventory`, `write:inventory`, `read:sales`, `read:admin` (`actorType: mcp`) |

> Never commit real keys. Re-run `npm --prefix backend run seed` (or create a new key in **Admin -> Agent Keys**) to obtain fresh keys.

---

## 10 Example Prompts (Prompt Console)
1. `Show low stock products`
2. `List products in Formal Shirts`
3. `Get product BB-SHRT-001-38`
4. `Create product called Merino Scarf sku BB-SCARF-01 price 1495 stock 18`
5. `Update product BB-SCARF-01 price to 1595`
6. `Update stock for BB-SHRT-001-38 to 25`
7. `Delete product BB-SCARF-01` *(returns Confirm / Cancel `PendingAction`)*
8. `Upload inventory file` *(opens file picker for `/api/upload/inventory`)*
9. `Download low stock inventory as excel` *(returns authenticated download button)*
10. `Build dashboard for top products as bar chart` *(also try `sales by month`, `sales by category`, `stock by category`)*

---

## Curl Examples for Agent Endpoints

```bash
BASE="http://localhost:5001"

# 1. Exchange API Key for 1-hour Agent JWT
TOKEN=$(curl -s -X POST "$BASE/api/agent/auth/login" \
  -H "Content-Type: application/json" \
  -d '{"apiKey":"<YOUR_AGENT_API_KEY>"}' | node -e "let d='';process.stdin.on('data',c=>d+=c);process.stdin.on('end',()=>console.log(JSON.parse(d).token))")

# 2. Discover OpenAPI Spec
curl -s "$BASE/api/agent/openapi.json"

# 3. Search Catalog (read:catalog)
curl -s "$BASE/api/agent/catalog?q=Shirt&limit=5" -H "Authorization: Bearer $TOKEN"

# 4. Get Product by SKU (read:catalog)
curl -s "$BASE/api/agent/products/BB-SHRT-001-38" -H "Authorization: Bearer $TOKEN"

# 5. List Low Stock Inventory (read:inventory)
curl -s "$BASE/api/agent/inventory?lowStock=true" -H "Authorization: Bearer $TOKEN"

# 6. Update Inventory Stock (write:inventory — returns 403 for Read-Only Agent)
curl -s -X POST "$BASE/api/agent/inventory/update" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"sku":"BB-SHRT-001-38","delta":2,"reason":"Restock via curl"}'

# 7. Sales Summary (read:sales)
curl -s "$BASE/api/agent/sales/summary?groupBy=channel" -H "Authorization: Bearer $TOKEN"

# 8. Admin System Info (read:admin — returns 403 for Read-Only Agent)
curl -s "$BASE/api/agent/admin/info" -H "Authorization: Bearer $TOKEN"
```

---

## Documentation
- [Architecture & Mermaid Diagram](docs/architecture.md)
- [Auth & RBAC Matrix](docs/auth-rbac.md)
- [Brand Setup Prompt & Workflow](docs/setup-prompt.md)
- [5-Minute Demo Script](docs/demo-script.md)
- [MCP Server Guide](mcp-server/README.md)

---

## Deployment (Atlas + Render + Vercel)
1. **MongoDB Atlas:** Create a free M0 cluster, whitelist Render IPs (`0.0.0.0/0` for assessment), and copy the SRV URI into `MONGO_URI`.
2. **Backend on Render:**
   - Root Directory: `backend`
   - Build Command: `npm install`
   - Start Command: `npm start`
   - Env Vars: `MONGO_URI`, `JWT_SECRET`, `AGENT_JWT_SECRET`, `LLM_PROVIDER=gemini`, `LLM_API_KEY`, `FRONTEND_URL=https://<your-vercel-app>.vercel.app`, `BACKEND_URL=https://<your-backend>.onrender.com`, `BRAND_DOMAIN=blackberrys.com`.
3. **MCP Server on Render (optional hosted HTTP):**
   - Root Directory: `mcp-server`
   - Build Command: `npm install`
   - Start Command: `npm run start:http`
   - Env Vars: `BACKEND_URL=https://<your-backend>.onrender.com`, `AGENT_API_KEY=<mcp-agent-key-from-seed>`, `MCP_HTTP_TOKEN=<strong-token>`, `MCP_TRANSPORT=http`.
4. **Frontend on Vercel:**
   - Root Directory: `frontend`
   - Framework Preset: Vite (`npm run build`, output `dist`)
   - Env Var: `VITE_API_URL=https://<your-backend>.onrender.com`
   - `frontend/vercel.json` handles SPA client-side routing rewrites.
5. **CORS:** Set `FRONTEND_URL` on Render to your exact Vercel URL (comma-separated if multiple origins are needed).

---

## Known Limitations / Future Work
- **Rate Limiter Store:** `express-rate-limit` uses in-memory storage; multi-instance horizontal scaling would need Redis.
- **Keyword Fallback vs. Live LLM:** Without `LLM_API_KEY`, the prompt console uses a deterministic regex/keyword parser which handles standard commands cleanly but is less flexible than live Gemini function calling.
- **Pinned Dashboards:** Pinned prompt charts are stored in browser `sessionStorage` per session rather than persisted to MongoDB.
- **Shopify Sync:** `setup-brand.js` exports a Shopify-importable CSV (`sample-data/shopify-export.csv`); automated two-way sync to a live Shopify Admin store requires configuring `SHOPIFY_STORE_URL` and `SHOPIFY_ADMIN_TOKEN`.
