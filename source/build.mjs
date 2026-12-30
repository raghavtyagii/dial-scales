// Turns the design file (Main.dc.html) into a plain web page: index.html + app.js + fonts.
// Run: npm install && npm run build
import { readFileSync, writeFileSync, mkdirSync, copyFileSync } from 'node:fs';
import { parseHTML } from 'linkedom';
import esbuild from 'esbuild';

const src = readFileSync('Main.dc.html', 'utf8');
const out = process.argv[2] || '..';
const { document } = parseHTML(src.replace(/<x-dc>/, '<div id="xdc">').replace(/<\/x-dc>/, '</div>'));
const code = src.match(/<script type="text\/x-dc"[^>]*>([\s\S]*?)<\/script>/)[1];
const J = JSON.stringify, camel = s => s.replace(/-([a-z])/g, (_, c) => c.toUpperCase());
const EVENTS = Object.fromEntries('onClick onInput onChange onPointerDown onPointerMove onPointerUp onPointerCancel onMouseEnter onFocus'.split(' ').map(k => [k.toLowerCase(), k]));
const NAMES = { class: 'className', viewbox: 'viewBox', pathlength: 'pathLength' };
const styleObj = s => Object.fromEntries(s.split(/;(?![^(]*\))/).map(r => { const i = r.indexOf(':'); return i < 0 ? null : [r.slice(0, i).trim(), r.slice(i + 1).trim()]; }).filter(x => x && x[0]).map(([k, v]) => [k.startsWith('--') ? k : camel(k), v]));

// {{ a.b }} becomes a lookup: loop names are local variables, everything else comes from renderVals()
const look = (p, local) => { const [a, ...r] = p.split('.'); return (/^(true|false)$/.test(a) ? a : local.includes(a) ? a : 'v.' + a) + r.map(k => '.' + k).join(''); };
const value = (s, local) => {
  const one = s.match(/^\s*\{\{\s*([\w.$]+)\s*\}\}\s*$/);
  if (one) return look(one[1], local);
  if (!s.includes('{{')) return J(s);
  return s.split(/(\{\{\s*[\w.$]+\s*\}\})/).filter(Boolean).map(x => { const m = x.match(/^\{\{\s*([\w.$]+)\s*\}\}$/); return m ? look(m[1], local) : J(x); }).join('+').replace(/^/, '""+');
};
let styles = '';
const kids = (n, local) => [...n.childNodes].map(c => node(c, local)).filter(Boolean);
const list = a => (a.length ? ',' + a.join(',') : '');
function node(n, local) {
  if (n.nodeType === 3) {
    const t = n.nodeValue;
    if (!t.trim()) return /\n/.test(t) || !t ? null : J(t);
    return t.split(/(\{\{\s*[\w.$]+\s*\}\})/).filter(Boolean).map(x => value(x, local)).join(',');
  }
  if (n.nodeType !== 1) return null;
  const tag = n.localName;
  if (tag === 'helmet') return null;
  if (tag === 'style') { styles += n.textContent.trim() + '\n'; return null; }
  if (tag === 'sc-if') return `${value(n.getAttribute('value'), local)}?h(F,null${list(kids(n, local))}):null`;
  if (tag === 'sc-for') { const as = n.getAttribute('as'); return `${value(n.getAttribute('list'), local)}.map((${as},i)=>h(F,{key:i}${list(kids(n, [...local, as]))}))`; }
  const p = [...n.attributes].map(a => {
    const k = a.name.toLowerCase();
    if (k === 'style') return 'style:' + (a.value.includes('{{') ? `css(${value(a.value, local)})` : J(styleObj(a.value)));
    return J(EVENTS[k] || NAMES[k] || (/^aria-|^data-/.test(k) ? k : camel(a.name))) + ':' + value(a.value, local);
  });
  return `h(${J(tag)},{${p.join(',')}}${list(kids(n, local))})`;
}
const view = kids(document.getElementById('xdc'), []).join(',');

const app = `import React from 'react';
const h=React.createElement,F=React.Fragment;
const css=s=>{const o={};String(s||'').split(/;(?![^(]*\\))/).forEach(r=>{const i=r.indexOf(':');if(i<0)return;const k=r.slice(0,i).trim();if(k)o[k.startsWith('--')?k:k.replace(/-([a-z])/g,(_,c)=>c.toUpperCase())]=r.slice(i+1).trim()});return o};
class DCLogic extends React.Component{render(){const v=this.renderVals();return h(F,null,${view})}}
${code}
export default Component;`;
mkdirSync('.tmp', { recursive: true });
writeFileSync('.tmp/app.jsx', app);
writeFileSync('.tmp/client.jsx', `import React from 'react';import {hydrateRoot} from 'react-dom/client';import App from './app.jsx';hydrateRoot(document.getElementById('app'),React.createElement(App));`);
writeFileSync('.tmp/server.jsx', `import React from 'react';import {renderToString} from 'react-dom/server';import App from './app.jsx';export default ()=>renderToString(React.createElement(App));`);
const opt = { bundle: true, define: { 'process.env.NODE_ENV': '"production"' }, logLevel: 'warning' };
await esbuild.build({ ...opt, entryPoints: ['.tmp/server.jsx'], platform: 'node', format: 'cjs', outfile: '.tmp/server.cjs' });
await esbuild.build({ ...opt, entryPoints: ['.tmp/client.jsx'], minify: true, target: 'es2020', legalComments: 'eof', outfile: out + '/app.js' });
const { createRequire } = await import('node:module');
const body = createRequire(import.meta.url)('./.tmp/server.cjs').default();

mkdirSync(out + '/fonts', { recursive: true });
const W = [200, 300, 400, 500, 600];
W.forEach(w => copyFileSync(`node_modules/@fontsource/fira-sans/files/fira-sans-latin-${w}-normal.woff2`, `${out}/fonts/fira-sans-${w}.woff2`));
copyFileSync('node_modules/@fontsource/fira-sans/LICENSE', out + '/fonts/LICENSE-FiraSans.txt');
const faces = W.map(w => `@font-face{font-family:'Fira Sans';font-weight:${w};font-display:swap;src:url(fonts/fira-sans-${w}.woff2) format('woff2')}`).join('\n');
const url = 'https://raghavtyagii.github.io/dial-scales/', title = 'When Push Comes to Shove';
const about = 'With a language model, we can change its activations on purpose, keep everything else the same and see whether the rating follows.';
const v = Date.now().toString(36);
writeFileSync(out + '/index.html', `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<meta name="description" content="${about}">
<meta name="author" content="Raghav Tyagi and Manan Wadhwa">
<meta property="og:type" content="website">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${about}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${url}preview.png">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="icon.svg" type="image/svg+xml">
<link rel="preload" href="fonts/fira-sans-600.woff2" as="font" type="font/woff2" crossorigin>
<style>
${faces}
body{margin:0;background:#EEEBE5}
${styles.trim()}
</style>
</head>
<body>
<div id="app">${body}</div>
<script src="app.js?v=${v}" defer></script>
</body>
</html>
`);
writeFileSync(out + '/icon.svg', `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="7" fill="#EEEBE5"/><path d="M5 22a11 11 0 0 1 22 0Z" fill="#5F73B8"/><path d="M16 22L22.5 11" stroke="#222" stroke-width="2.6" stroke-linecap="round"/><circle cx="16" cy="22" r="2.6" fill="#222"/></svg>\n`);
console.log('built into', out);
