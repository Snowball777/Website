import { build } from 'esbuild';
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const out = root + 'dist';
const indexable = process.env.BLTES_INDEXABLE === '1';
const load = name => readFile(new URL('./pages/' + name,import.meta.url),'utf8');
const [metadata,sources,header,mobile,footer,background] = await Promise.all([
  load('metadata.json').then(JSON.parse), load('photo-sources.json').then(JSON.parse),
  ...['header','mobile-menu','footer','background'].map(name => load(name+'.html'))
]);
const sheets = await Promise.all(Array.from({length:9}, (_,i) => readFile(root + 'public/media/valve-sheet-' + i + '.webp')));
const frameHash = sheets.reduce((hash,sheet) => hash.update(sheet),createHash('sha256')).digest('hex').slice(0,12);
const cache = Object.fromEntries(await Promise.all(['reference.css','styles.css','site.js'].map(async name => {
  const hash = createHash('sha256').update(await readFile(root + 'public/' + name)).digest('hex').slice(0,12);
  return [name, `/${name}?v=${hash}`];
})));
const active = (markup,slug) => markup.replaceAll(/<a\b[^>]*\bdata-page-link=""[^>]*>/g,tag =>
  tag.includes(`href="/${slug ? slug+'/' : ''}"`) ? tag.replace('data-page-link=""','data-status="active" aria-current="page"') : tag
);
const escape = value => value.replace(/[&<>"]/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[char]));

function document(title,description,slug,body) {
  return `<!doctype html>
<html lang="en-ZA"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escape(title)}</title><meta name="description" content="${escape(description)}"><meta name="theme-color" content="#031119">${indexable && slug !== null ? '' : '<meta name="robots" content="noindex, nofollow">'}
<link rel="icon" href="/media/favicon.png"><link rel="stylesheet" href="${cache['reference.css']}"><link rel="stylesheet" href="${cache['styles.css']}"><script type="module" src="${cache['site.js']}"></script>
</head><body><a class="skip-link" href="#main">Skip to content</a>
<div class="scroll-progress" aria-hidden="true"></div><div class="cursor-glow" aria-hidden="true"></div><div class="relative isolate flex min-h-screen flex-col overflow-x-clip">${background}${active(header,slug)}${active(mobile,slug)}<main id="main" tabindex="-1" class="flex-1">${body}</main>${active(footer,slug)}</div>
</body></html>`;
}

const simple = (heading,body) => `<section class="simple-page"><div class="page-wrap"><h1>${heading}</h1>${body}</div></section>`;
const credits = simple('Photo credits',`<p>Industrial photography follows the <a href="https://bltesgroup.onhercules.app/">BLTES Group design reference</a>. The images illustrate operating environments and equipment.</p><p>The valve sequence is a conceptual illustration. The BLTES Group Global emblem comes from the supplied design reference; the <a href="https://www.bltes.co.za/">existing BLTES website</a> supplied the original machinery reference.</p><details><summary>View photo sources on Unsplash</summary><ul>${Object.entries(sources).map(([name,url],i)=>`<li><a href="${url}">Photo ${i+1}<span class="sr-only"> (${name})</span></a></li>`).join('')}</ul></details>`);

await rm(out,{recursive:true,force:true});
await cp(root + 'public',out,{recursive:true});
const {outputFiles:[scene]} = await build({
  entryPoints:[root + 'src/valve-scene.js'],bundle:true,format:'esm',target:'es2020',
  minify:true,legalComments:'inline',write:false
});
const sceneHash = createHash('sha256').update(scene.contents).digest('hex').slice(0,12);
const scenePath = `/assets/valve-scene-${sceneHash}.js`;
await mkdir(out+'/assets',{recursive:true});
await writeFile(out+scenePath,scene.contents);
await cp(root+'node_modules/three/LICENSE',out+'/assets/three-license.txt');
for (const [slug,[title,description]] of Object.entries(metadata)) {
  const dir = out + (slug ? '/' + slug : '');
  await mkdir(dir,{recursive:true});
  const body = await load((slug||'index')+'.html');
  await writeFile(dir+'/index.html',document(title,description,slug,slug ? body : body.replace('data-assembly=""',`data-assembly="" data-frame-version="${frameHash}" data-scene-src="${scenePath}"`)));
}
await mkdir(out+'/photo-credits',{recursive:true});
await writeFile(out+'/photo-credits/index.html',document('Photography Credits | BLTES Group','Image sources and design references for the BLTES Group website.','photo-credits',credits));
await writeFile(out+'/404.html', document('Page not found | BLTES Group','The requested page could not be found.',null,
  simple('This page is unavailable.','<p><a href="/">Return to the homepage</a></p>')));
