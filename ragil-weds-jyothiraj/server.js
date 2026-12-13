/*
 * Local server for the Anagha & Vishnu wedding invitation clone.
 *
 * Serves the static site and implements the same /api/send-wishes endpoint the
 * original invitation used, so "Send Wish" and "Send Greetings" both work.
 * Wishes are stored in wishes.json next to this file.
 *
 * config.json is the single source of truth for everything editable on the
 * page. It is injected into every served HTML document, so the page always
 * renders the current config and a browser never serves a stale copy.
 *
 *   node server.js           -> http://localhost:3005
 *   PORT=8080 node server.js -> http://localhost:8080
 */

const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = __dirname;
const PORT = Number(process.env.PORT) || 3005;
const WISHES_FILE = path.join(ROOT, 'wishes.json');
const CONFIG_FILE = path.join(ROOT, 'config.json');
const CONFIG_MARKER = '<!--CONFIG-->';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.mp3': 'audio/mpeg',
  '.mp4': 'video/mp4',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.txt': 'text/plain; charset=utf-8',
  '.webp': 'image/webp'
};

function readWishes() {
  try {
    return JSON.parse(fs.readFileSync(WISHES_FILE, 'utf8'));
  } catch {
    return [];
  }
}

function writeWishes(wishes) {
  fs.writeFileSync(WISHES_FILE, JSON.stringify(wishes, null, 2));
}

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body)
  });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > 1e6) {
        reject(new Error('Payload too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

/* The config, as a JSON string that is safe to embed in a <script> block. */
function readConfigJson() {
  try {
    const raw = fs.readFileSync(CONFIG_FILE, 'utf8');
    return JSON.stringify(JSON.parse(raw)).replace(/</g, '\\u003c');
  } catch {
    return null;
  }
}

/*
 * Puts the config in front of config.js, so the page knows the theme and the
 * countdown date before the body is parsed (no flash of default values).
 * A broken or missing config.json simply leaves the markup's own values in
 * place.
 */
function injectConfig(html) {
  const json = readConfigJson();
  if (!json) return html;

  const script = `<script>window.__INVITATION_CONFIG__=${json};</script>\n`;

  if (html.includes(CONFIG_MARKER)) {
    return html.replace(CONFIG_MARKER, () => script + CONFIG_MARKER);
  }

  const headClose = html.toLowerCase().indexOf('</head>');
  if (headClose >= 0) {
    return html.slice(0, headClose) + script + html.slice(headClose);
  }

  return script + html;
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);

  if (url.pathname === '/api/send-wishes') {
    if (req.method !== 'POST') {
      return sendJson(res, 405, { status: false, message: 'Method not allowed.' });
    }
    try {
      const raw = await readBody(req);
      const data = JSON.parse(raw || '{}');
      const name = String(data.name || '').trim();
      const message = String(data.message || '').trim();
      const email = data.email ? String(data.email).trim() : null;

      if (!name) return sendJson(res, 400, { status: false, message: 'Please enter your name.' });
      if (!message) return sendJson(res, 400, { status: false, message: 'Please write a message.' });

      const wishes = readWishes();
      wishes.push({
        id: wishes.length + 1,
        name,
        email,
        message,
        invitation_id: data.invitation_id || 360,
        created_at: new Date().toISOString()
      });
      writeWishes(wishes);

      return sendJson(res, 200, {
        status: true,
        message: `Thank you, ${name}! Your wishes have been received.`
      });
    } catch {
      return sendJson(res, 400, { status: false, message: 'Something went wrong. Please try again.' });
    }
  }

  if (url.pathname === '/api/wishes') {
    return sendJson(res, 200, { status: true, wishes: readWishes() });
  }

  // Static file serving
  let pathname = decodeURIComponent(url.pathname);
  if (pathname === '/') pathname = '/index.html';

  const filePath = path.join(ROOT, pathname);
  if (!filePath.startsWith(ROOT)) {
    res.writeHead(403).end('Forbidden');
    return;
  }

  fs.stat(filePath, (err, stat) => {
    if (err || !stat.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Not found');
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    const type = MIME[ext] || 'application/octet-stream';

    /* HTML documents get the current config injected into them. */
    if (ext === '.html') {
      fs.readFile(filePath, 'utf8', (readErr, html) => {
        if (readErr) {
          res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Server error');
          return;
        }
        const body = Buffer.from(injectConfig(html), 'utf8');
        res.writeHead(200, {
          'Content-Type': type,
          'Content-Length': body.length,
          'Cache-Control': 'no-cache'
        });
        res.end(body);
      });
      return;
    }

    const headers = { 'Content-Type': type, 'Content-Length': stat.size };
    if (type.startsWith('audio/') || type.startsWith('video/')) {
      headers['Accept-Ranges'] = 'bytes';
    }
    /* The config is read fresh on every page load, never from the cache. */
    if (path.basename(filePath) === 'config.json') {
      headers['Cache-Control'] = 'no-store';
    }
    res.writeHead(200, headers);
    fs.createReadStream(filePath).pipe(res);
  });
});

server.listen(PORT, () => {
  console.log(`Invitation running at http://localhost:${PORT}`);
});
