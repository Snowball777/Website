import { createContactHandler } from '../src/contact-handler.mjs';
import { createVercelEnquiryStore } from '../src/vercel-enquiry-store.mjs';

const store = createVercelEnquiryStore({
  url:process.env.UPSTASH_REDIS_REST_URL,
  token:process.env.UPSTASH_REDIS_REST_TOKEN
});
const handleContact = createContactHandler({
  store,
  clientAddress:req => req.headers['x-forwarded-for']?.split(',')[0]?.trim() || req.socket?.remoteAddress
});

export default async function handler(req,res) {
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('Referrer-Policy','strict-origin-when-cross-origin');
  try {
    await handleContact(req,res);
  } catch {
    if (!res.headersSent) res.writeHead(500,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});
    res.end(JSON.stringify({message:'The website could not complete this request.'}));
  }
}
