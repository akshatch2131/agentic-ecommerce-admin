# Database Schema & Migrations Notes

This project uses MongoDB with Mongoose schemas (schema-on-write via Mongoose rather than SQL DDL migrations).

## Collections & Key Indexes
- `users`: unique index on `email`, role enum `["admin", "inventory_manager", "analyst"]`.
- `products`: unique index on `sku` (uppercased), text index on `title`, `sku`, `category`.
- `sales`: indexes on `productSku` and `date` for fast time-series and SKU aggregations.
- `agentclients`: unique index on `apiKeyHash` (SHA-256 hash of plaintext API key).
- `auditlogs`: index on `createdAt` for descending log queries.
- `pendingactions`: TTL index on `expiresAt` (`expireAfterSeconds: 0`) so unconfirmed delete/bulk prompts expire automatically.

## Schema Evolution Guidelines
1. Add new optional fields with sensible defaults directly in `backend/models/*.js` so existing documents remain valid.
2. When introducing a new unique index or backfill, run a one-off Node script in `backend/scripts/` and call `Model.syncIndexes()`.
3. To reset local/demo data cleanly, run:
   ```bash
   npm --prefix backend run seed
   ```
   `seed.js` upserts products by `sku` and replaces demo `Sale`, `User`, and `AgentClient` records idempotently.
