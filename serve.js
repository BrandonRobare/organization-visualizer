/* Optional tiny static server — the app also runs by just opening index.html.
 * Usage:  node serve.js   then open http://localhost:5577
 * No dependencies. Serves this folder only. */
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = __dirname;
const PORT = process.env.PORT || 5577;
const TYPES = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2'
};
http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]);
  if (p === '/') p = '/index.html';
  const file = path.join(ROOT, p);
  if (!path.resolve(file).startsWith(path.resolve(ROOT))) { res.writeHead(403); return res.end('forbidden'); }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); return res.end('not found'); }
    res.writeHead(200, { 'content-type': TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream', 'cache-control': 'no-store' });
    res.end(data);
  });
}).listen(PORT, () => console.log('Organization Visualizer → http://localhost:' + PORT));
