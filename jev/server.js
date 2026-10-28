import http from 'node:http';
import path from 'node:path';
import { readFile } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';
import { fileURLToPath } from 'node:url';

import presets from './src/presets.js';
import { decide, engineStatus, EngineError } from './src/engines/index.js';
import { validateRequest, ValidationError } from './src/normalize.js';

const ROOT = path.dirname(fileURLToPath(import.meta.url));

// .env 优先于系统环境变量，避免机器上遗留的同名变量静默覆盖项目配置
try {
  const fileEnv = parseEnv(readFileSync(path.join(ROOT, '.env'), 'utf8'));
  for (const [key, value] of Object.entries(fileEnv)) {
    if (process.env[key] !== undefined && process.env[key] !== value) {
      console.warn(`[env] .env 中的 ${key} 覆盖了系统环境变量`);
    }
    process.env[key] = value;
  }
} catch (error) {
  if (error.code !== 'ENOENT') {
    console.warn('[env] 读取 .env 失败：', error.message);
  }
}

const PUBLIC_DIR = path.join(ROOT, 'public');
const PORT = Number(process.env.PORT || 5178);
const HOST = process.env.HOST || '127.0.0.1';
const MAX_BODY_BYTES = 512 * 1024;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(new ValidationError('请求体过大（上限 512KB）'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

async function handleDecide(req, res) {
  let body;
  try {
    const raw = await readBody(req);
    if (!raw.trim()) throw new ValidationError('请求体为空');
    try {
      body = JSON.parse(raw);
    } catch {
      throw new ValidationError('请求体不是合法 JSON');
    }

    const request = validateRequest(body);
    const startedAt = Date.now();
    const outcome = await decide(request);
    sendJson(res, 200, {
      ok: true,
      requestId: `req_${startedAt.toString(36)}_${Math.random().toString(36).slice(2, 8)}`,
      engine: outcome.engine,
      calibrated: outcome.calibrated,
      fellBack: outcome.fellBack || false,
      fallbackReason: outcome.fallbackReason || null,
      latencyMs: outcome.latencyMs,
      threshold: request.threshold,
      state: request.state,
      results: outcome.results,
    });
  } catch (error) {
    if (error instanceof ValidationError) {
      sendJson(res, 400, { ok: false, error: error.message, details: error.details || [] });
      return;
    }
    if (error instanceof EngineError) {
      sendJson(res, 502, { ok: false, error: error.message });
      return;
    }
    console.error('[decide] unexpected error:', error);
    sendJson(res, 500, { ok: false, error: '决策执行失败，请查看服务端日志' });
  }
}

async function serveStatic(req, res) {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  let pathname;
  try {
    pathname = decodeURIComponent(url.pathname);
  } catch {
    res.writeHead(400).end('Bad Request');
    return;
  }

  const relative = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
  const filePath = path.resolve(PUBLIC_DIR, relative);
  if (filePath !== PUBLIC_DIR && !filePath.startsWith(PUBLIC_DIR + path.sep)) {
    res.writeHead(403).end('Forbidden');
    return;
  }

  try {
    const data = await readFile(filePath);
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Content-Length': data.length,
      'Cache-Control': 'no-cache',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
    });
    if (req.method === 'HEAD') {
      res.end();
      return;
    }
    res.end(data);
  } catch (error) {
    if (error.code === 'ENOENT') {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Not Found');
    } else {
      console.error('[static] error:', error);
      res.writeHead(500).end('Internal Server Error');
    }
  }
}

const server = http.createServer(async (req, res) => {
  let pathname;
  try {
    pathname = new URL(req.url, `http://${req.headers.host || 'localhost'}`).pathname;
  } catch {
    sendJson(res, 400, { ok: false, error: '非法请求路径' });
    return;
  }

  if (pathname === '/api/decide') {
    if (req.method !== 'POST') {
      sendJson(res, 405, { ok: false, error: '仅支持 POST' });
      return;
    }
    await handleDecide(req, res);
    return;
  }

  if (pathname === '/api/health') {
    sendJson(res, 200, {
      ok: true,
      service: 'jev-decision-lab',
      uptimeSec: Math.round(process.uptime()),
      engines: engineStatus(),
    });
    return;
  }

  if (pathname === '/api/presets') {
    sendJson(res, 200, { ok: true, presets });
    return;
  }

  if (!['GET', 'HEAD'].includes(req.method)) {
    sendJson(res, 405, { ok: false, error: '仅支持 GET' });
    return;
  }

  await serveStatic(req, res);
});

server.listen(PORT, HOST, () => {
  const status = engineStatus();
  console.log(`JEV 决策试验台已启动: http://${HOST}:${PORT}`);
  console.log(`默认引擎: ${process.env.DECISION_ENGINE || 'auto'} | TypeSafe Key: ${status.typesafe.available ? '已配置' : '未配置（自动使用本地引擎）'}`);
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    server.close(() => process.exit(0));
  });
}
