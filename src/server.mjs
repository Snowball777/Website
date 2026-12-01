import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import nodemailer from 'nodemailer';
import { validateEnquiry } from '../public/enquiry.js';

const dist = new URL('../dist/', import.meta.url);
const recipient = 'sales@bltes.co.za';
const types = {
  html:'text/html; charset=utf-8', css:'text/css; charset=utf-8', js:'text/javascript; charset=utf-8',
  webp:'image/webp', png:'image/png', svg:'image/svg+xml', woff2:'font/woff2', txt:'text/plain; charset=utf-8'
};
const safeHtml = value => value.replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));

function answer(req,res,status,body) {
  res.setHeader('Cache-Control','no-store');
  if (req.headers.accept?.includes('application/json')) {
    res.writeHead(status, {'Content-Type':'application/json; charset=utf-8'});
    res.end(JSON.stringify(body));
  } else {
    res.writeHead(status, {'Content-Type':types.html});
    res.end(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Enquiry | BLTES Group</title><link rel="stylesheet" href="/reference.css"><link rel="stylesheet" href="/styles.css"><main class="section"><div class="wrap"><h1>Enquiry</h1><p>${safeHtml(body.message)}</p><p class="actions">${body.draft ? `<a class="button primary" href="${safeHtml(body.draft)}">Open email draft</a> ` : ''}<a class="button ink" href="/contact/#enquiry">Back to the contact page</a></p></div></main></html>`);
  }
}

async function readForm(req) {
  // Drain oversized requests without keeping their body in memory.
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size <= 64 * 1024) chunks.push(chunk);
  }
  if (size > 64 * 1024) return null;
  return new URLSearchParams(Buffer.concat(chunks).toString('utf8'));
}

export function createSiteServer({transport, from, contactTo = recipient} = {}) {
  const deliveryRates = new Map();
  return createServer(async (req,res) => {
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Referrer-Policy','strict-origin-when-cross-origin');
    try {
      const {pathname} = new URL(req.url,'http://localhost');
      if (pathname === '/api/contact') {
        if (req.method !== 'POST') {
          res.setHeader('Allow','POST');
          return answer(req,res,405,{message:'Use the contact form to submit an enquiry.'});
        }
        if (req.headers['sec-fetch-site'] === 'cross-site') return answer(req,res,403,{message:'Please submit from the BLTES Group contact page.'});
        if (req.headers['content-type']?.split(';')[0] !== 'application/x-www-form-urlencoded') {
          return answer(req,res,415,{message:'Please use the enquiry form or email BLTES Group directly.'});
        }
        const form = await readForm(req);
        if (!form) return answer(req,res,413,{message:'The enquiry is too long. Please shorten your message.'});
        const {values,errors,industry} = validateEnquiry(form);
        if (Object.keys(errors).length) return answer(req,res,422,{
          message:'Check the highlighted fields, then try again.', errors
        });
        const lines = [
          'Name: ' + values.name, 'Company: ' + (values.company || '—'), 'Email: ' + values.email,
          'Telephone: ' + (values.telephone || '—'), 'Industry: ' + industry, '', values.message
        ];
        const entry = {replyTo:{address:values.email},subject:values.subject,text:lines.join('\r\n')};
        if (!transport) {
          const subject = encodeURIComponent(entry.subject.toWellFormed());
          const body = encodeURIComponent(entry.text.toWellFormed());
          return answer(req,res,200,{mode:'draft', message:'Your enquiry is ready. Open the email draft, then send it from your email app.',draft:`mailto:${recipient}?subject=${subject}&body=${body}`});
        }
        const now = Date.now();
        for (const [address, rate] of deliveryRates) if (rate.until <= now) deliveryRates.delete(address);
        const address = req.socket.remoteAddress;
        const rate = deliveryRates.get(address) ?? {used:0,until:now+60_000};
        if (rate.used >= 8 || deliveryRates.size >= 2000) {
          res.setHeader('Retry-After','60');
          return answer(req,res,429,{message:'Too many enquiries right now. Try again in a minute or email sales@bltes.co.za.'});
        }
        rate.used++;
        deliveryRates.set(address,rate);
        try {
          const receipt = await transport.sendMail({from,to:contactTo,...entry});
          if (!receipt.accepted?.length) throw new Error('Enquiry recipient declined');
        } catch {
          return answer(req,res,502,{message:'Your enquiry could not be sent. Please try again or email sales@bltes.co.za.'});
        }
        return answer(req,res,200,{mode:'sent',message:'Thank you. Your enquiry was sent to the BLTES Group team.'});
      }

      if (req.method !== 'GET' && req.method !== 'HEAD') {
        res.writeHead(405,{'Allow':'GET, HEAD'}).end();
        return;
      }
      let code = 200, file;
      const asset = /^\/(?:media|fonts)\/[A-Za-z0-9._-]+$/.test(pathname) || ['/styles.css','/reference.css','/site.js','/enquiry.js'].includes(pathname);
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
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const preview = process.argv.includes('--preview');
  const {SMTP_URL, CONTACT_FROM} = preview ? {} : process.env;
  if (Boolean(SMTP_URL) !== Boolean(CONTACT_FROM)) throw new Error('Set both SMTP_URL and CONTACT_FROM to enable enquiry delivery.');
  let transport;
  if (SMTP_URL) {
    let smtp;
    try { smtp = new URL(SMTP_URL); }
    catch { throw new Error('SMTP_URL must be a valid SMTP connection URL.'); }
    if (!['smtp:','smtps:'].includes(smtp.protocol) || !smtp.hostname) throw new Error('SMTP_URL must use smtp:// or smtps://.');
    const auth = smtp.username || smtp.password ? {user:decodeURIComponent(smtp.username),pass:decodeURIComponent(smtp.password)} : undefined;
    const secure = smtp.protocol === 'smtps:';
    transport = nodemailer.createTransport({
      host:smtp.hostname.replace(/^\[|\]$/g,''), port:smtp.port ? Number(smtp.port) : (secure ? 465 : 587),
      auth, secure, requireTLS:!secure, connectionTimeout:8000,greetingTimeout:8000,socketTimeout:12000,
      disableFileAccess:true, disableUrlAccess:true
    });
  }
  const port = Number(process.env.PORT || 3000);
  createSiteServer({transport,from:CONTACT_FROM}).listen(port,'0.0.0.0', () => console.log(`BLTES Group preview listening on port ${port}`));
}
