import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = __dirname;

const DEFAULT_PORT = 8082;
let targetPort = parseInt(process.env.PORT, 10) || DEFAULT_PORT;

try {
  const { values } = parseArgs({
    options: {
      port: { type: 'string', short: 'p' },
      help: { type: 'boolean', short: 'h' }
    },
    allowPositionals: false
  });

  if (values.help) {
    console.log('使用方法:');
    console.log('  pnpm dev [--port <ポート番号>] [-p <ポート番号>]');
    console.log('例:');
    console.log('  pnpm dev --port 3000');
    console.log('  pnpm dev -p 3000\n');
    console.log('※ 位置引数は使用できません。必ず --port または -p を指定してください。');
    process.exit(0);
  }

  if (values.port) {
    const parsed = parseInt(values.port, 10);
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > 65535) {
      console.error(`エラー: ポート番号は 1 〜 65535 の整数で指定してください (指定値: "${values.port}")`);
      process.exit(1);
    }
    targetPort = parsed;
  }
} catch (err) {
  console.error(`エラー: ${err.message}\n`);
  console.log('使用方法:');
  console.log('  pnpm dev [--port <ポート番号>] [-p <ポート番号>]');
  process.exit(1);
}

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.pdf': 'application/pdf',
  '.md': 'text/markdown; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8'
};

function startServer(port) {
  const server = http.createServer((req, res) => {
    const parsedUrl = new URL(req.url, `http://${req.headers.host}`);
    let reqPath = decodeURIComponent(parsedUrl.pathname);

    if (reqPath === '/' || reqPath === '') {
      reqPath = '/index.html';
    }

    let filePath = path.join(ROOT_DIR, reqPath);

    if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) {
      filePath = path.join(filePath, 'index.html');
    }

    if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('404 Not Found');
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';

    res.writeHead(200, {
      'Content-Type': contentType,
      'Cache-Control': 'no-cache'
    });

    const stream = fs.createReadStream(filePath);
    stream.on('error', () => {
      if (!res.headersSent) {
        res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('500 Internal Server Error');
      }
    });
    stream.pipe(res);
  });

  server.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
      console.log(`ポート ${port} は使用中です。次のポート (${port + 1}) を試行します...`);
      startServer(port + 1);
    } else {
      console.error('サーバー起動エラー:', err.message);
    }
  });

  server.listen(port, () => {
    console.log('========================================');
    console.log('スライドビルダー サーバーが起動しました');
    console.log(`URL: http://localhost:${port}/`);
    console.log('停止するには Ctrl+C を押してください');
    console.log('========================================');
  });
}

startServer(targetPort);
