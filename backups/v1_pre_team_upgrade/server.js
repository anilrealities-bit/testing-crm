const http = require('http');
const fs = require('fs');
const path = require('path');
const url = require('url');

const PORT = 3000;
const ROOT_DIR = path.resolve(__dirname, '..');
const WEB_DIR = path.resolve(__dirname);
const PUBLIC_DIR = path.resolve(ROOT_DIR, 'public');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.jpeg': 'image/jpeg',
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.apk': 'application/vnd.android.package-archive'
};

function safeServeFile(filePath, res, headers) {
  try {
    const stream = fs.createReadStream(filePath);
    stream.on('error', (err) => {
      console.warn('Stream read notice:', err.message);
      if (!res.headersSent) {
        res.writeHead(500, { 'Content-Type': 'text/plain' });
      }
      res.end();
    });
    res.writeHead(200, headers);
    stream.pipe(res);
  } catch (err) {
    if (!res.headersSent) {
      res.writeHead(500, { 'Content-Type': 'text/plain' });
    }
    res.end('Internal Server Error');
  }
}

const server = http.createServer((req, res) => {
  try {
    const parsedUrl = url.parse(req.url || '/');
    let pathname = '/';
    try {
      pathname = decodeURIComponent(parsedUrl.pathname || '/');
    } catch (e) {
      pathname = parsedUrl.pathname || '/';
    }

    // Security headers for modern mobile Safari
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Access-Control-Allow-Origin', '*');

    // Handle health check
    if (pathname === '/api/health') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ status: 'ok', brand: 'Bombay Nest Realities', mode: 'web_preview' }));
      return;
    }

    // Backend permission enforcement for bulk delete operations
    if (pathname === '/api/bulk-delete' && req.method === 'POST') {
      let body = '';
      req.on('data', chunk => { body += chunk; });
      req.on('end', () => {
        try {
          const payload = JSON.parse(body || '{}');
          const role = String(payload.role || '').toLowerCase().trim();
          const managerBulkEnabled = false; // Manager bulk-delete disabled by default
          const isAllowed = (role === 'root_admin' || role === 'admin' || (role === 'manager' && managerBulkEnabled));
          if (!isAllowed) {
            res.writeHead(403, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({
              ok: false,
              error: 'FORBIDDEN: Bulk deletion is restricted to Root Admin and Admin accounts. Manager and Associate bulk-delete permissions are disabled.'
            }));
            return;
          }
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({
            ok: true,
            module: payload.module || 'unknown',
            deletedCount: Array.isArray(payload.ids) ? payload.ids.length : 0
          }));
        } catch (err) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ ok: false, error: 'Invalid request payload' }));
        }
      });
      return;
    }

    // Handle manifest
    if (pathname === '/manifest.json') {
      const manifestPath = path.join(WEB_DIR, 'manifest.json');
      if (fs.existsSync(manifestPath)) {
        safeServeFile(manifestPath, res, { 'Content-Type': 'application/manifest+json' });
        return;
      }
    }

    // Handle direct production signed release APK download
    const isApkDownload = pathname.endsWith('.apk') || pathname.startsWith('/download/');
    if (isApkDownload) {
      const candidatePaths = [
        path.resolve(PUBLIC_DIR, 'bombay-nest-crm-release.apk'),
        path.resolve(ROOT_DIR, 'app/build/outputs/apk/release/app-release.apk'),
        path.resolve(WEB_DIR, 'bombay-nest-crm-release.apk'),
        path.resolve(PUBLIC_DIR, 'bombay-nest-realities-crm-v1.apk'),
        path.resolve(ROOT_DIR, '.build-outputs/bombay-nest-crm-release.apk'),
        path.resolve(ROOT_DIR, 'app/build/outputs/apk/debug/app-debug.apk'),
        path.resolve(ROOT_DIR, '.build-outputs/app-debug.apk')
      ];

      let foundApk = candidatePaths.find(p => fs.existsSync(p));
      if (foundApk) {
        const stat = fs.statSync(foundApk);
        const filename = pathname.includes('debug') ? 'bombay-nest-realities-crm-v1-debug.apk' : 'bombay-nest-crm-release.apk';
        safeServeFile(foundApk, res, {
          'Content-Type': 'application/vnd.android.package-archive',
          'Content-Disposition': `attachment; filename="${filename}"`,
          'Content-Length': stat.size,
          'Cache-Control': 'no-cache, no-store, must-revalidate',
          'Pragma': 'no-cache',
          'Expires': '0'
        });
        return;
      }
    }

    // Handle assets from /assets/ or /public/assets/
    if (pathname.startsWith('/assets/')) {
      const relativeAsset = pathname.replace(/^\/assets\//, '');
      const assetPath = path.join(PUBLIC_DIR, 'assets', relativeAsset);
      if (fs.existsSync(assetPath) && fs.statSync(assetPath).isFile()) {
        const ext = path.extname(assetPath).toLowerCase();
        const contentType = MIME_TYPES[ext] || 'application/octet-stream';
        safeServeFile(assetPath, res, {
          'Content-Type': contentType,
          'Cache-Control': 'public, max-age=86400'
        });
        return;
      }
    }

    // Check if requesting a direct file in web/
    if (pathname !== '/' && pathname.length > 1) {
      const directFile = path.join(WEB_DIR, pathname.replace(/^\//, ''));
      if (fs.existsSync(directFile) && fs.statSync(directFile).isFile()) {
        const ext = path.extname(directFile).toLowerCase();
        const contentType = MIME_TYPES[ext] || 'application/octet-stream';
        safeServeFile(directFile, res, {
          'Content-Type': contentType,
          'Cache-Control': 'no-cache, no-store, must-revalidate'
        });
        return;
      }
    }

    // Default SPA fallback: serve web/index.html
    const indexPath = path.join(WEB_DIR, 'index.html');
    if (fs.existsSync(indexPath)) {
      safeServeFile(indexPath, res, {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-cache, no-store, must-revalidate'
      });
    } else {
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      res.end('Not Found');
    }
  } catch (err) {
    console.warn('Request handler error:', err.message);
    if (!res.headersSent) {
      res.writeHead(500, { 'Content-Type': 'text/plain' });
    }
    res.end('Internal Server Error');
  }
});

process.on('uncaughtException', (err) => {
  console.warn('Uncaught exception handled safely:', err.message);
});

process.on('unhandledRejection', (err) => {
  console.warn('Unhandled rejection handled safely:', err);
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Bombay Nest Realities Web Preview server running on http://0.0.0.0:${PORT}`);
});
