import assert from 'node:assert/strict';
import { once } from 'node:events';
import { test } from 'node:test';
import { createSiteServer } from '../src/server.mjs';
import { createEnquiryStore } from '../src/enquiry-store.mjs';
import { DatabaseSync } from 'node:sqlite';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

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

test('valid enquiries persist across server restarts without sending email',async t => {
  const directory = await mkdtemp(join(tmpdir(),'bltes-enquiries-'));
  const path = join(directory,'enquiries.sqlite');
  t.after(() => rm(directory,{recursive:true,force:true}));
  async function withServer(fn) {
    const server = createSiteServer({store:createEnquiryStore(path)});
    server.listen(0,'127.0.0.1');
    await once(server,'listening');
    try { return await fn('http://127.0.0.1:'+server.address().port); }
    finally { await new Promise((resolve,reject) => server.close(error => error ? reject(error) : resolve())); }
  }
  await withServer(async url => {
    const result = await submit(url);
    assert.equal(result.status,200);
    assert.equal(result.headers.get('cache-control'),'no-store');
    assert.deepEqual(await result.json(),{mode:'received',message:'Your enquiry has been received.'});
    assert.equal((await fetch(url+'/.data/enquiries.sqlite')).status,404);
  });
  await withServer(async url => {
    const db = new DatabaseSync(path,{readOnly:true});
    const row = db.prepare('SELECT * FROM enquiries').get();
    db.close();
    assert.equal(row.name,sample.name);
    assert.equal(row.email,sample.email);
    assert.equal(row.industry,'Chemical');
    assert.equal(row.message,sample.message);
    assert.ok(row.received_at);
  });
});

test('reference form rules reject invalid details and preserve the phone alias',async t => {
  const saved = [];
  const url = await start(t,{store:{save:(values,industry) => saved.push({values,industry}),close(){}}});
  const invalid = await submit(url,{...sample,name:'a',telephone:'letters',email:'invalid',industry:'',subject:'xx',message:'too short'});
  assert.equal(invalid.status,422);
  const {errors} = await invalid.json();
  assert.deepEqual(Object.keys(errors),['name','email','telephone','industry','subject','message']);
  assert.equal(errors.industry,'Please select an industry');
  assert.equal(errors.message,'Please tell us a little more about your requirement');
  assert.equal((await submit(url,{...sample,subject:'Hello\r\nBcc: wrong@example.com'})).status,422);
  assert.equal((await submit(url,{...sample,message:'é'.repeat(5100)})).status,422);
  assert.equal((await submit(url,{...sample,message:'é'.repeat(12000)})).status,413);
  assert.equal(saved.length,0);
  const {telephone,...reference} = sample;
  const response = await submit(url,{...reference,phone:telephone,industry:'Industrial processing',message:'é'.repeat(5000)});
  assert.equal(response.status,200);
  assert.equal(saved[0].industry,'Industrial processing');
  assert.equal(saved[0].values.telephone,telephone);
});

test('failed writes never claim the enquiry was received',async t => {
  const url = await start(t,{store:{save(){throw new Error('private storage error');},close(){}}});
  const response = await submit(url);
  assert.equal(response.status,503);
  const body = await response.json();
  assert.match(body.message,/could not be saved/);
  assert.doesNotMatch(body.message,/private storage error/);
});

test('limits repeated submissions and rejects cross-site requests',async t => {
  const url = await start(t);
  const crossSite = await fetch(url+'/api/contact',{method:'POST',headers:{'Sec-Fetch-Site':'cross-site',Accept:'application/json'},body:new URLSearchParams(sample)});
  assert.equal(crossSite.status,403);
  for (let i=0; i<8; i++) assert.equal((await submit(url)).status,200);
  assert.equal((await submit(url)).status,429);
});

test('the home assembly has a static fallback and serves all nine local WebP frame sheets',async t => {
  const url = await start(t);
  const home = await (await fetch(url+'/')).text();
  assert.match(home,/<figure[^>]*aria-label="Conceptual 3D rendering/);
  const scene = home.match(/data-scene-src="([^"]+)"/)?.[1];
  assert.match(scene,/^\/assets\/valve-scene-[a-f0-9]{12}\.js$/);
  assert.ok(!home.match(/<(?:script|link)[^>]+valve-scene-/),'the 3D bundle must not load on page entry');
  const bundle = await fetch(url+scene);
  assert.equal(bundle.status,200);
  assert.match(bundle.headers.get('content-type'),/javascript/);
  assert.ok((await bundle.arrayBuffer()).byteLength < 650_000);
  assert.match(home,/data-marquee/);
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
