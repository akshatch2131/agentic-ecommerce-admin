# Brand Onboarding Setup Prompt & Workflow

Use this reusable prompt and CLI workflow to onboard any D2C brand (or local spreadsheet) into the **Agentic E-Commerce Admin & Inventory Management System**.

---

## Reusable Setup Prompt

```text
Onboard a new D2C brand into the Agentic E-Commerce Admin system:
1. Pull the product catalog from https://<BRAND_DOMAIN>/products.json (or import from <OPTIONAL_XLSX_PATH>).
2. Upsert the mapped products into MongoDB via backend/scripts/setup-brand.js.
3. Export a Shopify-importable CSV to sample-data/shopify-export.csv.
4. Generate agent-config.json with all scoped /api/agent/* endpoints and issue a fresh AgentClient API key.
5. Verify the catalog in /api/agent/catalog and /api/agent/openapi.json, then report what steps remain manual (Shopify store import / Admin API keys).
```

---

## Step-by-Step Workflow

### 1. Run the Automated Brand Setup Script
From the repository root:

```bash
# Option A: Pull from a Shopify storefront's /products.json (falls back to sample-data/products.json)
node backend/scripts/setup-brand.js --brand blackberrys.com

# Option B: Import from an Excel or CSV inventory sheet
node backend/scripts/setup-brand.js --brand custombrand.com --file sample-data/inventory.xlsx
```

### 2. What Is Automated vs. Manual (Honest Scope)

| Step | Status | Details |
| :--- | :--- | :--- |
| Catalog pull / Excel parse | **Automated** | Fetches paginated `/products.json` (or reads `--file`) and maps SKUs, prices, categories, and variants. |
| MongoDB upsert | **Automated** | Upserts all products by `sku` into the `products` collection. |
| Shopify CSV export | **Automated** | Writes standard Shopify product columns to `sample-data/shopify-export.csv`. |
| Agent JSON config & key | **Automated** | Writes `agent-config.json` and inserts a hashed `AgentClient` key (plaintext printed once). |
| Creating/syncing a real Shopify store | **Manual** | You must create your Shopify store (or Partner dev store) and import `sample-data/shopify-export.csv` in **Shopify Admin -> Products -> Import**, or wire `SHOPIFY_STORE_URL` + `SHOPIFY_ADMIN_TOKEN` into an Admin API sync script. |
