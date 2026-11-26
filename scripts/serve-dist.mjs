import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const distDir = path.resolve(__dirname, '..', 'dist');

const args = process.argv.slice(2);
let initialPort = 4173;
let shouldOpen = false;
for (let i = 0; i < args.length; i += 1) {
  if (args[i] === '--port' && args[i + 1]) {
    const parsed = Number.parseInt(args[i + 1], 10);
    if (Number.isFinite(parsed) && parsed > 0) {
      initialPort = parsed;
    }
  } else if (args[i] === '--open') {
    shouldOpen = true;
  }
}

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.json': 'application/json; charset=utf-8',
  '.ico': 'image/x-icon'
};

if (!fs.existsSync(distDir)) {
  console.error(`[错误] 未找到构建产物目录: ${distDir}`);
  console.error('请先在项目根目录运行 npm run build。');
  process.exit(1);
}

const server = http.createServer((req, res) => {
  const host = req.headers.host || `127.0.0.1:${initialPort}`;
  const reqUrl = new URL(req.url || '/', `http://${host}`);
  let relPath = decodeURIComponent(reqUrl.pathname);
  if (relPath === '/' || relPath === '') {
    relPath = '/index.html';
  }

  const safePath = path.normalize(relPath).replace(/^(\.\.[/\\])+/, '');
  let targetPath = path.join(distDir, safePath);

  if (!targetPath.startsWith(distDir)) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('403 Forbidden');
    return;
  }

  if (!fs.existsSync(targetPath) || fs.statSync(targetPath).isDirectory()) {
    targetPath = path.join(distDir, 'index.html');
  }

  const ext = path.extname(targetPath).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';

  fs.readFile(targetPath, (err, data) => {
    if (err) {
      res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('500 Internal Server Error');
      return;
    }
    res.writeHead(200, {
      'Content-Type': contentType,
      'Cache-Control': 'no-cache'
    });
    res.end(data);
  });
});

let currentPort = initialPort;
const maxPort = initialPort + 10;

function openDefaultBrowser(url) {
  if (process.platform === 'win32') {
    const child = spawn('cmd.exe', ['/c', 'start', '', url], {
      detached: true,
      stdio: 'ignore'
    });
    child.unref();
  }
}

server.on('error', (err) => {
  if (err && err.code === 'EADDRINUSE' && currentPort < maxPort) {
    currentPort += 1;
    server.listen(currentPort, '127.0.0.1');
    return;
  }
  console.error('[错误] 启动本地服务失败:', err.message);
  process.exit(1);
});

server.on('listening', () => {
  const url = `http://127.0.0.1:${currentPort}`;
  console.log('NMEL 模拟电机系统教学实验台已启动（离线静态模式）');
  console.log(`访问地址: ${url}`);
  console.log('请保持此窗口打开，按 Ctrl+C 或关闭窗口可停止服务。');
  if (shouldOpen) {
    openDefaultBrowser(url);
  }
});

server.listen(currentPort, '127.0.0.1');
