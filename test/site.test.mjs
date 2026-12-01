import assert from 'node:assert/strict';
import { once } from 'node:events';
import { test } from 'node:test';
import { createSiteServer } from '../src/server.mjs';

async function start(t, options) {
  const server = createSiteServer(options);
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(() => new Promise((resolve,reject) => server.close(error => error ? reject(error) : resolve())));
  return 'http://127.0.0.1:' + server.address().port;
}

const sample = {name:'Preview Tester',company:'Example Engineering',email:'tester@example.com',telephone:'+27 00 000 0000',industry:'chemical',subject:'PFA / PTFE & sampling',message:'First line\nSecond line'};
const submit = (url, data=sample) => fetch(url + '/api/contact',{method:'POST',headers:{Accept:'application/json'},body:new URLSearchParams(data)});

test('each page is addressable with distinct metadata and valid local asset and anchor references',async t => {
  const url = await start(t);
  const routes = ['','about/','services/','products/','brands/','industries/','team/','contact/','photo-credits/'];
  const pages = new Map();
  const titles = new Set();
  const descriptions = new Set();
  for (const route of routes) {
    const result = await fetch(url+'/'+route);
    assert.equal(result.status,200,route);
    const html = await result.text();
    pages.set('/'+route,html);
    titles.add(html.match(/<title>([^<]+)<\/title>/)?.[1]);
    descriptions.add(html.match(/name="description" content="([^"]+)"/)?.[1]);
    assert.equal((html.match(/<h1\b/g) ?? []).length,1,route);
  }
  assert.equal(titles.size,routes.length);
  assert.equal(descriptions.size,routes.length);
  const assets = new Set();
  for (const [route, html] of pages) {
    for (const [, ref] of html.matchAll(/(?:href|src|srcset)="(\/[^"]*|#[^"]+)"/g)) {
      const target = new URL(ref,url+route);
      if (pages.has(target.pathname)) {
        if (target.hash) assert.ok(pages.get(target.pathname).includes(`id="${target.hash.slice(1)}"`),ref);
      } else {
        assets.add(target.pathname);
      }
    }
  }
  await Promise.all([...assets].map(async asset => {
    const response = await fetch(url+asset,{method:'HEAD'});
    assert.equal(response.status,200,asset);
  }));
  assert.equal((await fetch(url+'/unknown/')).status,404);
});

test('preview returns an email draft that includes the enquiry and makes no delivery claim',async t => {
  const url = await start(t);
  const response = await submit(url);
  assert.equal(response.status,200);
  assert.equal(response.headers.get('cache-control'),'no-store');
  const result = await response.json();
  assert.equal(result.mode,'draft');
  const mail = new URL(result.draft);
  assert.equal(mail.pathname,'sales@bltes.co.za');
  assert.equal(mail.searchParams.get('subject'),sample.subject);
  assert.match(mail.searchParams.get('body'),/Industry: Chemical/);
  assert.match(mail.searchParams.get('body'),/First line\nSecond line/);
});

test('configured delivery sends to BLTES with the visitor as reply-to and rejects invalid details',async t => {
  const delivered = [];
  const url = await start(t,{
    from:'site@example.com',
    transport:{sendMail:async options => { delivered.push(options); return {accepted:[options.to]}; }}
  });
  assert.equal((await submit(url,{...sample,email:'not-an-email'})).status,422);
  assert.equal((await submit(url,{...sample,subject:'Hello\r\nBcc: wrong@example.com'})).status,422);
  assert.equal((await submit(url,{...sample,message:'é'.repeat(5100)})).status,422);
  assert.equal((await submit(url,{...sample,message:'é'.repeat(12000)})).status,413);
  assert.deepEqual(delivered,[]);
  const response = await submit(url);
  assert.equal(response.status,200);
  assert.equal((await response.json()).mode,'sent');
  assert.equal(delivered[0].from,'site@example.com');
  assert.equal(delivered[0].to,'sales@bltes.co.za');
  assert.deepEqual(delivered[0].replyTo,{address:sample.email});
});

test('the contact endpoint enforces the reference form rules and accepts its displayed industry choices',async t => {
  const url = await start(t);
  const invalid = await submit(url,{...sample,name:'a',telephone:'letters',email:'invalid',industry:'',subject:'xx',message:'too short'});
  assert.equal(invalid.status,422);
  const {errors} = await invalid.json();
  assert.deepEqual(Object.keys(errors),['name','email','telephone','industry','subject','message']);
  assert.equal(errors.industry,'Please select an industry');
  assert.equal(errors.message,'Please tell us a little more about your requirement');
  const local = await submit(url,{...sample,industry:'industrial'});
  assert.equal(local.status,200);
  const {telephone,...reference} = sample;
  const response = await submit(url,{...reference,phone:telephone,industry:'Industrial processing',message:'é'.repeat(5000)});
  assert.equal(response.status,200);
  const draft = new URL((await response.json()).draft);
  assert.match(draft.searchParams.get('body'),/Industry: Industrial processing/);
  assert.ok(draft.searchParams.get('body').includes('Telephone: '+telephone));
});

test('delivery failures are surfaced without exposing transport details',async t => {
  const url = await start(t,{from:'site@example.com',transport:{sendMail:async () => {throw new Error('private upstream error');}}});
  const response = await submit(url);
  assert.equal(response.status,502);
  const body = await response.json();
  assert.match(body.message,/could not be sent/);
  assert.doesNotMatch(body.message,/private upstream error/);
});

test('the home assembly has a static fallback and serves all nine local WebP frame sheets',async t => {
  const url = await start(t);
  const home = await (await fetch(url+'/')).text();
  assert.match(home,/<figure[^>]*aria-label="Conceptual 3D rendering/);
  assert.match(home,/src="\/media\/valve-poster\.webp"/);
  assert.match(home,/<canvas[^>]*hidden=""/);
  const sizes = await Promise.all(Array.from({length:9},async (_,index) => {
    const response = await fetch(url+'/media/valve-sheet-'+index+'.webp');
    assert.equal(response.status,200);
    assert.equal(response.headers.get('content-type'),'image/webp');
    const bytes = Buffer.from(await response.arrayBuffer());
    assert.equal(bytes.toString('ascii',8,12),'WEBP');
    return bytes.length;
  }));
  assert.ok(sizes.reduce((total,size) => total+size,0) < 1_120_000,'keep the full mobile sequence near or under 1 MiB');
});
