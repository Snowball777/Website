import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { test } from 'node:test';
import { createContactHandler } from '../src/contact-handler.mjs';
import { createVercelEnquiryStore } from '../src/vercel-enquiry-store.mjs';
import deployment from '../api/contact.mjs';
import { readFile } from 'node:fs/promises';

const valid = {name:'Preview Tester',company:'Example Engineering',email:'tester@example.invalid',telephone:'+27 00 000 0000',industry:'chemical',subject:'Test enquiry',message:'Synthetic example request.'};
async function start(t,handler,parseBody = false) {
  const server = createServer(async (req,res) => {
    if (parseBody && req.method === 'POST') {
      const chunks=[];
      for await (const chunk of req) chunks.push(chunk);
      req.body=Object.fromEntries(new URLSearchParams(Buffer.concat(chunks).toString('utf8')));
    }
    await handler(req,res);
  });
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(() => new Promise((resolve,reject) => server.close(error=>error ? reject(error) : resolve())));
  return 'http://127.0.0.1:'+server.address().port;
}
const post = (url,data = valid,extra = {}) => fetch(url+'/api/contact',{
  method:'POST',headers:{Accept:'application/json',...extra},body:new URLSearchParams(data)
});

test('Vercel config publishes the built pages and keeps the function separate',async () => {
  const config=JSON.parse(await readFile(new URL('../vercel.json',import.meta.url)));
  assert.equal(config.buildCommand,'npm run build');
  assert.equal(config.outputDirectory,'dist');
  for (const file of ['index.html','about/index.html','services/index.html','products/index.html','brands/index.html','industries/index.html','team/index.html','contact/index.html']) {
    const html=await readFile(new URL('../dist/'+file,import.meta.url),'utf8');
    assert.match(html,/<h1[\s>]/i,file);
  }
  assert.ok((await readFile(new URL('../api/contact.mjs',import.meta.url))).length>0);
});

test('Vercel route reports unavailable when storage is not configured, without sending email',async t => {
  const url=await start(t,deployment,true);
  const response=await post(url);
  assert.equal(response.status,503);
  assert.match((await response.json()).message,/could not be saved/);
  assert.equal((await fetch(url+'/api/contact')).status,405);
});

test('Vercel contact accepts parsed form bodies and saves only after durable confirmation',async t => {
  let calls=0;
  const store=createVercelEnquiryStore({
    url:'https://example.invalid',token:'synthetic-token',
    request:async (url,options) => {
      calls++;
      assert.equal(url.toString(),'https://example.invalid/');
      assert.equal(options.headers.Authorization,'Bearer synthetic-token');
      const [command,key,encoded] = JSON.parse(options.body);
      assert.equal(command,'LPUSH');
      assert.equal(key,'bltes:enquiries');
      const enquiry=JSON.parse(encoded);
      assert.equal(enquiry.email,valid.email);
      assert.equal(enquiry.industry,'Chemical');
      assert.equal(enquiry.message,valid.message);
      assert.ok(enquiry.received_at);
      return new Response(JSON.stringify({result:1}),{status:200});
    }
  });
  const url=await start(t,createContactHandler({store}),true);
  assert.equal((await post(url,{...valid,email:'invalid'})).status,422);
  assert.equal(calls,0);
  const response=await post(url);
  assert.equal(response.status,200);
  assert.deepEqual(await response.json(),{mode:'received',message:'Your enquiry has been received.'});
  assert.equal(calls,1);
});

test('Vercel contact fails safely if the provider fails or does not confirm a write',async t => {
  for (const request of [
    async () => new Response(JSON.stringify({error:'private error'}),{status:200}),
    async () => new Response('',{status:500}),
    async () => {throw new Error('private network error');}
  ]) {
    const store=createVercelEnquiryStore({url:'https://example.invalid',token:'synthetic-token',request});
    const url=await start(t,createContactHandler({store}),true);
    const response=await post(url);
    assert.equal(response.status,503);
    assert.doesNotMatch((await response.json()).message,/private|token/);
  }
  const insecure=createVercelEnquiryStore({url:'http://example.invalid',token:'synthetic-token',request:()=>{throw new Error('must not be called');}});
  await assert.rejects(insecure.save(valid,'Chemical'),/secure REST endpoint/);
});

test('Vercel enquiry store can read saved records for an authorised operator',async () => {
  const store=createVercelEnquiryStore({
    url:'https://example.invalid',token:'synthetic-token',
    request:async (url,options) => {
      assert.deepEqual(JSON.parse(options.body),['LRANGE','bltes:enquiries','0','-1']);
      return new Response(JSON.stringify({result:[JSON.stringify({subject:'Example enquiry'})]}),{status:200});
    }
  });
  assert.deepEqual(await store.list(),[{subject:'Example enquiry'}]);
});
