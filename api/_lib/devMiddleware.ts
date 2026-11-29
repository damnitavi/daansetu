import type { IncomingMessage, ServerResponse } from 'node:http';
import { dispatch, isEndpoint } from './handlers.js';

const MAX_JSON_BYTES = 6_000_000;

/**
 * Local-only stand-in for the serverless functions, mounted at /api by Vite.
 * It exists so the LLM and cloud-speech paths can be tested without deploying;
 * it is never part of the client bundle.
 */
export function apiDevMiddleware(env: Record<string, string>) {
  return (req: IncomingMessage, res: ServerResponse, next: (error?: unknown) => void): void => {
    const url = req.url ?? '/';
    const name = url.replace(/^\//, '').split('?')[0];
    if (!name) {
      next();
      return;
    }
    if (!isEndpoint(name)) {
      res.statusCode = 404;
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify({ error: 'not_found' }));
      return;
    }
    if (req.method !== 'POST') {
      res.statusCode = 405;
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify({ error: 'method_not_allowed' }));
      return;
    }

    let size = 0;
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer) => {
      size += chunk.length;
      if (size > MAX_JSON_BYTES) {
        res.statusCode = 413;
        res.setHeader('content-type', 'application/json');
        res.end(JSON.stringify({ error: 'too_large' }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (res.writableEnded) return;
      let body: unknown;
      try {
        body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
      } catch {
        res.statusCode = 400;
        res.setHeader('content-type', 'application/json');
        res.end(JSON.stringify({ error: 'invalid_json' }));
        return;
      }
      const ip = req.socket.remoteAddress ?? 'local';
      res.setHeader('cache-control', 'no-store');
      void dispatch(name, body, ip, env)
        .then((result) => {
          res.statusCode = result.status;
          res.setHeader('content-type', 'application/json');
          res.end(JSON.stringify(result.json ?? {}));
        })
        .catch(() => {
          res.statusCode = 500;
          res.setHeader('content-type', 'application/json');
          res.end(JSON.stringify({ error: 'server_error' }));
        });
    });
    req.on('error', () => {
      if (!res.writableEnded) {
        res.statusCode = 500;
        res.end();
      }
    });
  };
}
