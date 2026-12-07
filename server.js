/**
 * Local & lightweight production server for La SAGRA Restaurant
 * Usage: node server.js
 */
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT_DIR = path.resolve(__dirname);

try {
  const envPath = path.join(ROOT_DIR, '.env');
  if (fs.existsSync(envPath) && typeof process.loadEnvFile === 'function') {
    process.loadEnvFile(envPath);
  }
} catch (err) {
  // Ignore missing or unreadable .env
}

const PORT = process.env.PORT || 3000;
const MAX_BODY_BYTES = 32 * 1024;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff'
};

function sendJson(res, statusCode, payload) {
  res.writeHead(statusCode, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(payload));
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    let size = 0;

    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(new Error('PAYLOAD_TOO_LARGE'));
        req.destroy();
        return;
      }
      raw += chunk.toString('utf8');
    });

    req.on('end', () => {
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch (err) {
        reject(new Error('INVALID_JSON'));
      }
    });

    req.on('error', reject);
  });
}

async function handleBookingWebhook(req, res) {
  let body;
  try {
    body = await readJsonBody(req);
  } catch (err) {
    const code = err.message === 'PAYLOAD_TOO_LARGE' ? 413 : 400;
    sendJson(res, code, { ok: false, error: err.message });
    return;
  }

  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const phone = typeof body.phone === 'string' ? body.phone.trim() : '';
  const code = typeof body.code === 'string' ? body.code.trim() : '';

  if (!name || !phone || !code) {
    sendJson(res, 400, { ok: false, error: 'Missing required booking fields' });
    return;
  }

  const botToken = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;

  if (!botToken || !chatId) {
    sendJson(res, 200, { ok: true, delivered: 'local-only' });
    return;
  }

  const lines = [
    `La SAGRA — Новая заявка ${code}`,
    `Формат: ${body.visitTypeLabel || body.visitType || 'Резерв'}`,
    `Гость: ${name}`,
    `Телефон: ${phone}`,
    `Дата и время: ${body.date || '-'} · ${body.time || '-'}`,
    body.guests ? `Гостей: ${body.guests}` : '',
    body.zone ? `Зал: ${body.zone}` : '',
    body.deliveryMode ? `Получение: ${body.deliveryMode}` : '',
    body.address ? `Адрес: ${body.address}` : '',
    body.preorderText ? `\nПредзаказ:\n${body.preorderText}` : '',
    body.notes ? `\nПожелания: ${body.notes}` : ''
  ].filter(Boolean).join('\n');

  try {
    const tgRes = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text: lines
      })
    });

    if (!tgRes.ok) {
      sendJson(res, 502, { ok: false, error: 'Telegram delivery failed' });
      return;
    }

    sendJson(res, 200, { ok: true, delivered: 'telegram' });
  } catch (err) {
    sendJson(res, 502, { ok: false, error: 'Telegram request error' });
  }
}

const server = http.createServer((req, res) => {
  let cleanUrl;
  try {
    cleanUrl = decodeURIComponent((req.url || '/').split('?')[0]);
  } catch (err) {
    res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('400 Bad Request');
    return;
  }

  if (req.method === 'POST' && cleanUrl === '/api/booking') {
    handleBookingWebhook(req, res);
    return;
  }

  const normalizedRel = cleanUrl === '/'
    ? 'index.html'
    : cleanUrl === '/favicon.ico'
    ? 'assets/favicon.svg'
    : cleanUrl.replace(/^\/+/, '');
  const filePath = path.resolve(ROOT_DIR, normalizedRel);

  if (filePath !== ROOT_DIR && !filePath.startsWith(ROOT_DIR + path.sep)) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('403 Forbidden');
    return;
  }

  fs.stat(filePath, (err, stats) => {
    if (err || !stats.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('404 Not Found');
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';

    res.writeHead(200, { 'Content-Type': contentType });
    fs.createReadStream(filePath).pipe(res);
  });
});

server.listen(PORT, () => {
  console.log(`✨ La SAGRA Restaurant website running at: http://localhost:${PORT}`);
});
