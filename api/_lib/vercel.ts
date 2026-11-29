import { dispatch } from './handlers.js';
import type { EndpointName } from './handlers.js';

export interface VercelRequestLike {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
  body?: unknown;
  socket?: { remoteAddress?: string };
}

export interface VercelResponseLike {
  status(code: number): VercelResponseLike;
  json(body: unknown): void;
  setHeader(name: string, value: string): void;
  end(): void;
}

function firstHeader(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function clientIp(req: VercelRequestLike): string {
  const forwarded = firstHeader(req.headers['x-forwarded-for']);
  if (forwarded) return forwarded.split(',')[0].trim();
  return req.socket?.remoteAddress ?? 'unknown';
}

function applyCors(req: VercelRequestLike, res: VercelResponseLike, allowed: string | undefined): boolean {
  const origin = firstHeader(req.headers.origin);
  if (allowed) {
    if (origin && origin !== allowed) return false;
    res.setHeader('Access-Control-Allow-Origin', allowed);
  } else if (origin) {
    // Same-origin only: echo the origin only if it matches the host.
    const host = firstHeader(req.headers.host);
    if (!host) return false;
    try {
      const originHost = new URL(origin).host;
      if (originHost !== host) return false;
      res.setHeader('Access-Control-Allow-Origin', origin);
    } catch {
      return false;
    }
  }
  res.setHeader('Vary', 'Origin');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'content-type');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  return true;
}

/**
 * Thin Vercel adapter. Keys stay in the environment; bodies are never logged.
 */
export function endpoint(name: EndpointName) {
  return async function handler(req: VercelRequestLike, res: VercelResponseLike): Promise<void> {
    const allowed = process.env.ALLOWED_ORIGIN || undefined;
    if (!applyCors(req, res, allowed)) {
      res.status(403).json({ error: 'forbidden_origin' });
      return;
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'method_not_allowed' });
      return;
    }

    let body: unknown = req.body;
    if (typeof body === 'string') {
      try {
        body = JSON.parse(body);
      } catch {
        res.status(400).json({ error: 'invalid_json' });
        return;
      }
    }
    if (body === undefined || body === null) {
      res.status(400).json({ error: 'missing_body' });
      return;
    }

    const result = await dispatch(name, body, clientIp(req), process.env);
    res.status(result.status);
    if (result.json !== undefined) res.json(result.json);
    else res.end();
  };
}
