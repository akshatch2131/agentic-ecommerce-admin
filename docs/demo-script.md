# 5-Minute Live Demo Script

Run `npm --prefix backend run seed` beforehand and keep the printed Read-Write & Read-Only Agent API keys handy.

## 1. Admin Login & Overview (0:30)
1. Open the Admin UI (`http://localhost:5173/login`), click the **Admin** quick-fill button (`admin@blackberrys-demo.com` / `Admin@123`), and sign in.
2. Briefly point out KPIs, monthly revenue trend, channel chart, and top products on **Dashboard**.

## 2. Excel Upload with Row-Level Error (0:50)
1. Navigate to **Upload / Download**.
2. Upload a CSV/XLSX containing one valid row and one invalid row (e.g., negative price or non-integer stock).
3. Show the summary badge counts (`inserted`, `updated`, `failed`) and the row-level validation error table.
4. Click **Low Stock Inventory (.xlsx)** to show authenticated Excel export.

## 3. Prompt Console CRUD + Delete Confirmation + Dashboard (1:15)
1. Navigate to **Prompt Console**.
2. Run: `Create product called Merino Scarf sku BB-SCARF-01 price 1495 stock 18` -> product created.
3. Run: `Delete product BB-SCARF-01` -> point out the **PendingAction** card with **Confirm Delete / Cancel**, then click **Confirm Delete**.
4. Run: `Build dashboard for top products as bar chart` -> Recharts bar chart renders; click **Pin Dashboard** to save it in-session.

## 4. Analyst RBAC Block (0:45)
1. Click **Sign Out**, choose **Analyst** quick-fill (`analyst@blackberrys-demo.com` / `Analyst@123`), and sign in.
2. Show that Admin links and Edit/Delete/Upload buttons are hidden.
3. Open **Prompt Console** and run `Create product called Blocked Item sku BLK-1 price 500` -> blocked with `"Analysts can't modify products or inventory."`.

## 5. Agent Login, Scoped JSON, and 403 Scope Block via curl (0:55)
```bash
# 1. Read-Write Agent login & update stock (200)
RW_TOKEN=$(curl -s -X POST http://localhost:5001/api/agent/auth/login \
  -H "Content-Type: application/json" \
  -d '{"apiKey":"<READ_WRITE_API_KEY>"}' | node -e "let d='';process.stdin.on('data',c=>d+=c);process.stdin.on('end',()=>console.log(JSON.parse(d).token))")

curl -s -X POST http://localhost:5001/api/agent/inventory/update \
  -H "Authorization: Bearer $RW_TOKEN" -H "Content-Type: application/json" \
  -d '{"sku":"BB-SHRT-001-38","delta":3,"reason":"Demo restock"}'

# 2. Read-Only Agent blocked on write (403 INSUFFICIENT_SCOPE)
RO_TOKEN=$(curl -s -X POST http://localhost:5001/api/agent/auth/login \
  -H "Content-Type: application/json" \
  -d '{"apiKey":"<READ_ONLY_API_KEY>"}' | node -e "let d='';process.stdin.on('data',c=>d+=c);process.stdin.on('end',()=>console.log(JSON.parse(d).token))")

curl -s -X POST http://localhost:5001/api/agent/inventory/update \
  -H "Authorization: Bearer $RO_TOKEN" -H "Content-Type: application/json" \
  -d '{"sku":"BB-SHRT-001-38","delta":3}'
```

## 6. MCP Server Tool Call & Audit Log (0:45)
1. Run `npx @modelcontextprotocol/inspector node mcp-server/index.js` (or invoke `low_stock_report` / `get_sales_summary` via MCP client).
2. Log back in as Admin -> open **Audit Logs** -> filter by `human`, `agent`, and `mcp` to show full traceability across all three actor types.
