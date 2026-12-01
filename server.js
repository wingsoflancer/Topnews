// Top News — zero-dependency Node server (Node 18+)
// Aggregates RSS/Atom feeds and serves a simple frontend.

const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = process.env.PORT || 3000;
const CACHE_MS = 5 * 60 * 1000; // refresh feeds at most every 5 minutes

const FEEDS = {
  top: [
    { source: 'BBC News', url: 'https://feeds.bbci.co.uk/news/rss.xml' },
    { source: 'New York Times', url: 'https://rss.nytimes.com/services/xml/rss/nyt/HomePage.xml' },
    { source: 'NPR', url: 'https://feeds.npr.org/1001/rss.xml' },
  ],
  world: [
    { source: 'BBC News', url: 'https://feeds.bbci.co.uk/news/world/rss.xml' },
    { source: 'New York Times', url: 'https://rss.nytimes.com/services/xml/rss/nyt/World.xml' },
    { source: 'Al Jazeera', url: 'https://www.aljazeera.com/xml/rss/all.xml' },
  ],
  technology: [
    { source: 'BBC News', url: 'https://feeds.bbci.co.uk/news/technology/rss.xml' },
    { source: 'Ars Technica', url: 'https://feeds.arstechnica.com/arstechnica/index' },
    { source: 'The Verge', url: 'https://www.theverge.com/rss/index.xml' },
  ],
  business: [
    { source: 'BBC News', url: 'https://feeds.bbci.co.uk/news/business/rss.xml' },
    { source: 'New York Times', url: 'https://rss.nytimes.com/services/xml/rss/nyt/Business.xml' },
  ],
  science: [
    { source: 'BBC News', url: 'https://feeds.bbci.co.uk/news/science_and_environment/rss.xml' },
    { source: 'New York Times', url: 'https://rss.nytimes.com/services/xml/rss/nyt/Science.xml' },
    { source: 'NASA', url:'https://www.nasa.gov/feed/'},
  ],
  sports: [
    { source: 'BBC Sport', url: 'https://feeds.bbci.co.uk/sport/rss.xml' },
    { source: 'New York Times', url: 'https://rss.nytimes.com/services/xml/rss/nyt/Sports.xml' },
  ],
};

const cache = new Map(); // category -> { time, items }

// ---------- Feed parsing ----------

function decodeEntities(str) {
  return str
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&');
}

function stripHtml(str) {
  return decodeEntities(decodeEntities(str).replace(/<[^>]*>/g, ' '))
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tag(block, name) {
  const m = block.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, 'i'));
  return m ? m[1] : '';
}

function attr(block, tagName, attrName) {
  const re = new RegExp(`<${tagName}\\b[^>]*\\b${attrName}=["']([^"']+)["']`, 'i');
  const m = block.match(re);
  return m ? decodeEntities(m[1]) : '';
}

function findImage(block) {
  return (
    attr(block, 'media:thumbnail', 'url') ||
    attr(block, 'media:content', 'url') ||
    (/type=["']image/i.test(block) ? attr(block, 'enclosure', 'url') : '') ||
    (decodeEntities(block).match(/<img[^>]+src=["']([^"']+)["']/i) || [])[1] ||
    ''
  );
}

function parseFeed(xml, source) {
  const items = [];
  const isAtom = /<feed[\s>]/i.test(xml) && !/<rss[\s>]/i.test(xml);
  const blocks = xml.match(isAtom ? /<entry[\s>][\s\S]*?<\/entry>/gi : /<item[\s>][\s\S]*?<\/item>/gi) || [];

  for (const block of blocks) {
    const title = stripHtml(tag(block, 'title'));
    let link = isAtom
      ? attr(block, 'link(?=[^>]*rel=["\']alternate["\'])', 'href') || attr(block, 'link', 'href')
      : decodeEntities(tag(block, 'link')).trim();
    if (!link) link = decodeEntities(tag(block, 'guid')).trim();
    if (!title || !/^https?:\/\//i.test(link)) continue;

    const dateStr = tag(block, 'pubDate') || tag(block, 'published') || tag(block, 'updated') || tag(block, 'dc:date');
    const date = dateStr ? new Date(decodeEntities(dateStr).trim()) : null;

    let summary = stripHtml(tag(block, 'description') || tag(block, 'summary') || tag(block, 'content'));
    if (summary.length > 240) summary = summary.slice(0, 237).replace(/\s+\S*$/, '') + '…';

    items.push({
      title,
      link,
      summary,
      image: findImage(block),
      source,
      date: date && !isNaN(date) ? date.toISOString() : null,
    });
  }
  return items;
}

async function fetchFeed({ source, url }) {
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': 'TopNewsApp/1.0 (+RSS reader)' },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return parseFeed(await res.text(), source);
  } catch (err) {
    console.warn(`[feed] ${source} (${url}) failed: ${err.message}`);
    return [];
  }
}

async function getNews(category) {
  const cached = cache.get(category);
  if (cached && Date.now() - cached.time < CACHE_MS) return cached.items;

  const results = await Promise.all(FEEDS[category].map(fetchFeed));
  const seen = new Set();
  const items = results
    .flat()
    .filter((it) => {
      const key = it.link.split('?')[0];
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .sort((a, b) => (b.date || '').localeCompare(a.date || ''))
    .slice(0, 60);

  if (items.length) cache.set(category, { time: Date.now(), items });
  return items;
}

// ---------- HTTP server ----------

const DEV = process.argv.includes('--dev');
const DIST_DIR = path.join(__dirname, 'dist');
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.png': 'image/png',
  '.json': 'application/json',
};

// Serves the built React app from dist/, falling back to index.html for client-side routes.
function serveStatic(req, res, pathname) {
  const filePath = path.normalize(path.join(DIST_DIR, pathname));
  if (!filePath.startsWith(DIST_DIR)) {
    res.writeHead(403);
    return res.end('Forbidden');
  }
  fs.readFile(filePath, (err, data) => {
    if (!err) {
      const headers = { 'Content-Type': MIME[path.extname(filePath)] || 'application/octet-stream' };
      if (pathname.startsWith('/assets/')) headers['Cache-Control'] = 'public, max-age=31536000, immutable';
      res.writeHead(200, headers);
      return res.end(data);
    }
    fs.readFile(path.join(DIST_DIR, 'index.html'), (err2, html) => {
      if (err2) {
        res.writeHead(500, { 'Content-Type': 'text/plain' });
        return res.end('Frontend not built. Run "npm run build" first, or use "npm run dev".');
      }
      res.writeHead(200, { 'Content-Type': MIME['.html'] });
      res.end(html);
    });
  });
}

let vite; // Vite dev server (middleware mode) when running with --dev

function sendJson(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(data));
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);

  if (url.pathname === '/api/categories') {
    return sendJson(res, 200, Object.keys(FEEDS));
  }

  if (url.pathname === '/api/news') {
    const category = url.searchParams.get('category') || 'top';
    if (!FEEDS[category]) return sendJson(res, 400, { error: 'Unknown category' });
    try {
      const items = await getNews(category);
      return sendJson(res, 200, { category, updated: new Date().toISOString(), items });
    } catch (err) {
      return sendJson(res, 500, { error: err.message });
    }
  }

  // Frontend
  if (vite) {
    return vite.middlewares(req, res, () => {
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      res.end('Not found');
    });
  }
  serveStatic(req, res, url.pathname === '/' ? '/index.html' : url.pathname);
});

async function start() {
  if (DEV) {
    const { createServer } = await import('vite');
    vite = await createServer({
      server: { middlewareMode: true, hmr: { server } },
      appType: 'spa',
    });
  }
  server.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
      console.error(`\nPort ${PORT} is already in use - another Top News server is probably still running.`);
      console.error(`Close that terminal (or stop it with Ctrl+C), or start on another port: set PORT=3001\n`);
      process.exit(1);
    }
    throw err;
  });
  server.listen(PORT, () => {
    console.log(`Top News (${DEV ? 'development' : 'production'}) running at http://localhost:${PORT}`);
  });
}

start();
