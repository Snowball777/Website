import { validateEnquiry } from '../public/enquiry.js';

const safeHtml = value => value.replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));

function answer(req,res,status,body) {
  res.setHeader('Cache-Control','no-store');
  if (req.headers.accept?.includes('application/json')) {
    res.writeHead(status, {'Content-Type':'application/json; charset=utf-8'});
    res.end(JSON.stringify(body));
  } else {
    res.writeHead(status, {'Content-Type':'text/html; charset=utf-8'});
    res.end(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Enquiry | BLTES Group</title><link rel="stylesheet" href="/reference.css"><link rel="stylesheet" href="/styles.css"><main class="section"><div class="wrap"><h1>Enquiry</h1><p>${safeHtml(body.message)}</p><p class="actions"><a class="button ink" href="/contact/#enquiry">Back to the contact page</a></p></div></main></html>`);
  }
}

async function readForm(req) {
  const maxSize = 64 * 1024;
  if (Number(req.headers['content-length']) > maxSize) {
    // Consume native request streams so an oversized request does not interfere
    // with a later request on the same connection.
    if (req.body === undefined) for await (const chunk of req) { /* drain */ }
    return null;
  }
  // Vercel parses form bodies before invoking a Node.js function.
  if (req.body !== undefined) {
    let form;
    if (typeof req.body === 'string' || Buffer.isBuffer(req.body)) {
      form = new URLSearchParams(req.body.toString());
    } else if (req.body && typeof req.body === 'object' && !Array.isArray(req.body)) {
      form = new URLSearchParams();
      for (const [key,value] of Object.entries(req.body)) {
        if (typeof value !== 'string') return null;
        form.append(key,value);
      }
    } else return null;
    return Buffer.byteLength(form.toString()) <= maxSize ? form : null;
  }

  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size <= maxSize) chunks.push(chunk);
  }
  return size > maxSize ? null : new URLSearchParams(Buffer.concat(chunks).toString('utf8'));
}

export function createContactHandler({store,clientAddress = req => req.socket?.remoteAddress}) {
  const deliveryRates = new Map();
  return async function handleContact(req,res) {
    if (req.method !== 'POST') {
      res.setHeader('Allow','POST');
      return answer(req,res,405,{message:'Use the contact form to submit an enquiry.'});
    }
    if (req.headers['sec-fetch-site'] === 'cross-site') return answer(req,res,403,{message:'Please submit from the BLTES Group contact page.'});
    if (req.headers['content-type']?.split(';')[0] !== 'application/x-www-form-urlencoded') {
      return answer(req,res,415,{message:'Please use the enquiry form or email BLTES Group directly.'});
    }
    const form = await readForm(req);
    if (!form) return answer(req,res,413,{message:'The enquiry is too long or could not be read.'});
    const {values,errors,industry} = validateEnquiry(form);
    if (Object.keys(errors).length) return answer(req,res,422,{message:'Check the highlighted fields, then try again.',errors});
    const now = Date.now();
    for (const [address, rate] of deliveryRates) if (rate.until <= now) deliveryRates.delete(address);
    const address = clientAddress(req) || 'unknown';
    const rate = deliveryRates.get(address) ?? {used:0,until:now+60_000};
    if (rate.used >= 8 || deliveryRates.size >= 2000) {
      res.setHeader('Retry-After','60');
      return answer(req,res,429,{message:'Too many enquiries right now. Please try again in a minute.'});
    }
    rate.used++;
    deliveryRates.set(address,rate);
    try {
      await store.save(values,industry);
    } catch {
      return answer(req,res,503,{message:'Your enquiry could not be saved. Please try again.'});
    }
    return answer(req,res,200,{mode:'received',message:'Your enquiry has been received.'});
  };
}
