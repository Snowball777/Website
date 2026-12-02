import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { createEnquiryStore, enquiryPath } from './enquiry-store.mjs';
import { createContactHandler } from './contact-handler.mjs';

const dist = new URL('../dist/', import.meta.url);
const types = {
  html:'text/html; charset=utf-8', css:'text/css; charset=utf-8', js:'text/javascript; charset=utf-8',
  webp:'image/webp', png:'image/png', svg:'image/svg+xml', woff2:'font/woff2', txt:'text/plain; charset=utf-8'
};
export function createSiteServer({store = createEnquiryStore(':memory:')} = {}) {
  const handleContact = createContactHandler({store});
  const server = createServer(async (req,res) => {
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Referrer-Policy','strict-origin-when-cross-origin');
    try {
      const {pathname} = new URL(req.url,'http://localhost');
      if (pathname === '/api/contact') return await handleContact(req,res);

      if (req.method !== 'GET' && req.method !== 'HEAD') {
        res.writeHead(405,{'Allow':'GET, HEAD'}).end();
        return;
      }
      let code = 200, file;
      const asset = /^\/assets\/(?:valve-scene-[a-f0-9]{12}\.js|three-license\.txt)$/.test(pathname) || /^\/(?:media|fonts)\/[A-Za-z0-9._-]+$/.test(pathname) || ['/styles.css','/reference.css','/site.js','/enquiry.js'].includes(pathname);
      if (asset) file = pathname.slice(1);
      else if (/^\/(?:[a-z-]+\/?)?$/.test(pathname)) file = pathname.slice(1).replace(/\/$/,'') + '/index.html';
      if (file?.startsWith('/')) file = file.slice(1);
      let content;
      if (file) {
        try { content = await readFile(new URL(file,dist)); }
        catch (err) { if (!['ENOENT','EISDIR','ENOTDIR'].includes(err.code)) throw err; }
      }
      if (!content) {
        code = 404;
        file = '404.html';
        content = await readFile(new URL(file,dist));
      }
      res.writeHead(code,{'Content-Type':types[file.split('.').pop()] ?? 'application/octet-stream',
        'Cache-Control':asset && code === 200 && pathname !== '/enquiry.js' ? 'public, max-age=3600' : 'no-cache'});
      res.end(req.method === 'HEAD' ? undefined : content);
    } catch {
      if (!res.headersSent) res.writeHead(500,{'Content-Type':'text/plain; charset=utf-8'});
      res.end('The website could not complete this request.');
    }
  });
  server.once('close',() => store.close());
  return server;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT || 3000);
  const store = createEnquiryStore(enquiryPath());
  createSiteServer({store}).listen(port,'0.0.0.0', () => console.log(`BLTES Group website listening on port ${port}`));
}
