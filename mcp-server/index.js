import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import express from 'express';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { registerAllTools } from './tools/index.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../.env') });

function buildServer() {
  const server = new McpServer({
    name: 'agentic-ecom-mcp',
    version: '1.0.0',
  });
  registerAllTools(server);
  return server;
}

async function startStdio() {
  const server = buildServer();
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error('MCP Server running over stdio');
}

function startHttp() {
  const app = express();
  app.use(express.json());

  app.get('/health', (req, res) => {
    res.json({ ok: true, service: 'agentic-ecom-mcp', transport: 'streamable-http' });
  });

  // Bearer token protection for hosted Streamable HTTP endpoint
  const expectedToken = (process.env.MCP_HTTP_TOKEN || '').trim();
  const checkBearer = (req, res, next) => {
    if (!expectedToken) return next();
    const auth = req.headers.authorization || '';
    const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
    if (token !== expectedToken) {
      return res.status(401).json({ error: 'Unauthorized MCP HTTP request' });
    }
    return next();
  };

  app.post('/mcp', checkBearer, async (req, res) => {
    try {
      const server = buildServer();
      const transport = new StreamableHTTPServerTransport({
        sessionIdGenerator: undefined,
      });
      res.on('close', () => {
        transport.close().catch(() => {});
        server.close().catch(() => {});
      });
      await server.connect(transport);
      await transport.handleRequest(req, res, req.body);
    } catch (err) {
      console.error('MCP HTTP error:', err);
      if (!res.headersSent) {
        res.status(500).json({ error: err.message });
      }
    }
  });

  // Use MCP_PORT locally (so shared root .env PORT=5001 doesn't collide); respect Render's PORT in prod
  const port = process.env.MCP_PORT || (process.env.RENDER ? process.env.PORT : 5002);
  app.listen(port, () => {
    console.log(`MCP Server (Streamable HTTP) listening on http://localhost:${port}/mcp`);
  });
}

const useHttp =
  process.argv.includes('--transport=http') || process.env.MCP_TRANSPORT === 'http';

if (useHttp) {
  startHttp();
} else {
  startStdio().catch((err) => {
    console.error('Failed to start MCP stdio server:', err);
    process.exit(1);
  });
}
