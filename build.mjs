#!/usr/bin/env node
/* =====================================================================
   build.mjs — builds raymondariwoola.com into ./dist

   One content file (content/site.json) fills every theme. Each theme's
   index.html is a template: {{name}} prints a value from the content
   file, {{#each list}}…{{/each}} repeats a block, {{#if x}}…{{/if}}
   shows a block conditionally and {{> name}} inserts a shared snippet
   from content/partials/. Inside a loop, names refer to the current
   item; write {{@root.name}} there to reach page-level content.

     node build.mjs            build everything into ./dist
     node build.mjs --serve    build, then preview at http://127.0.0.1:8765
     node build.mjs --resume   also write the printable CV to dist/resume-print.html

   No dependencies. The script only ever writes inside ./dist and never
   deletes anything: a rebuild writes over the previous output.
   ===================================================================== */

import { readFileSync, writeFileSync, mkdirSync, readdirSync, statSync, copyFileSync, existsSync } from 'node:fs';
import { dirname, join, resolve, sep, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'node:http';

const ROOT = dirname(fileURLToPath(import.meta.url));
const OUT = join(ROOT, 'dist');

/* ---------- Safe writing: everything stays inside ./dist ---------- */
function insideOut(path) {
  const full = resolve(path);
  if (full !== OUT && !full.startsWith(OUT + sep)) throw new Error(`Refusing to write outside dist: ${full}`);
  return full;
}
function write(path, text) {
  const full = insideOut(path);
  mkdirSync(dirname(full), { recursive: true });
  writeFileSync(full, text);
}
function copy(from, to) {
  const full = insideOut(to);
  mkdirSync(dirname(full), { recursive: true });
  copyFileSync(from, full);
}

/* ---------- Template engine ---------- */
const TAG = /\{\{\{([\s\S]+?)\}\}\}|\{\{([\s\S]+?)\}\}/g;
const isBlockTag = (t) => /^[#/!>]/.test(t) || t === 'else';

function parse(src, name) {
  const root = { type: 'root', children: [], alt: [], inElse: false };
  const stack = [root];
  const sink = () => { const top = stack[stack.length - 1]; return top.inElse ? top.alt : top.children; };
  let last = 0;
  let m;
  TAG.lastIndex = 0;
  while ((m = TAG.exec(src))) {
    let textEnd = m.index;
    let resume = TAG.lastIndex;
    const tag = m[1] === undefined ? m[2].trim() : null;

    // A block tag alone on its line takes the whole line with it, so the output has no blank lines.
    if (tag !== null && isBlockTag(tag)) {
      const lineStart = src.lastIndexOf('\n', m.index - 1) + 1;
      const nl = src.indexOf('\n', TAG.lastIndex);
      const lineEnd = nl === -1 ? src.length : nl;
      if (lineStart >= last && /^[ \t]*$/.test(src.slice(lineStart, m.index)) && /^[ \t\r]*$/.test(src.slice(TAG.lastIndex, lineEnd))) {
        textEnd = lineStart;
        resume = nl === -1 ? src.length : nl + 1;
      }
    }
    if (textEnd > last) sink().push({ type: 'text', value: src.slice(last, textEnd) });
    last = resume;
    TAG.lastIndex = resume;

    if (tag === null) { sink().push({ type: 'var', expr: m[1].trim(), raw: true }); continue; }
    if (tag.startsWith('!')) continue;
    if (tag.startsWith('>')) { sink().push({ type: 'partial', name: tag.slice(1).trim() }); continue; }
    if (tag.startsWith('#')) {
      const [kind, ...rest] = tag.slice(1).trim().split(/\s+/);
      if (!['each', 'if', 'unless'].includes(kind)) throw new Error(`${name}: unknown block {{#${kind}}}`);
      const node = { type: kind, expr: rest.join(' '), children: [], alt: [], inElse: false };
      sink().push(node);
      stack.push(node);
      continue;
    }
    if (tag === 'else') { stack[stack.length - 1].inElse = true; continue; }
    if (tag.startsWith('/')) {
      const kind = tag.slice(1).trim();
      const top = stack[stack.length - 1];
      if (stack.length < 2 || top.type !== kind) throw new Error(`${name}: {{/${kind}}} does not match {{#${top.type}}}`);
      stack.pop();
      continue;
    }
    sink().push({ type: 'var', expr: tag, raw: false });
  }
  if (last < src.length) sink().push({ type: 'text', value: src.slice(last) });
  if (stack.length !== 1) throw new Error(`${name}: {{#${stack[stack.length - 1].type}}} is never closed`);
  return root;
}

const esc = (v) => String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function dig(obj, path) {
  let v = obj;
  for (const key of path.split('.')) {
    if (v === null || v === undefined) return undefined;
    v = v[key];
  }
  return v;
}

function lookup(expr, ctx) {
  let c = ctx;
  let path = expr;
  while (path.startsWith('../')) { c = c.parent || c; path = path.slice(3); }
  if (path === 'this' || path === '.') return c.data;
  if (path.startsWith('@') && !path.startsWith('@root.')) {
    let loop = c;
    while (loop && loop.index === undefined) loop = loop.parent;
    if (!loop) return undefined;
    if (path === '@index') return loop.index;
    if (path === '@number') return loop.index + 1;
    if (path === '@num2') return String(loop.index + 1).padStart(2, '0');
    if (path === '@first') return loop.index === 0;
    if (path === '@last') return loop.index === loop.len - 1;
    return undefined;
  }
  if (path.startsWith('@root.')) return dig(c.root, path.slice(6));
  if (path.startsWith('this.')) path = path.slice(5);
  // Inside a loop a name means a field of the current item, nothing else.
  // Use @root.name to reach page-level content from inside a loop.
  return dig(c.data, path);
}

const truthy = (v) => !!v && !(Array.isArray(v) && v.length === 0);

const partialCache = new Map();
function partial(name) {
  if (!partialCache.has(name)) {
    const file = join(ROOT, 'content', 'partials', `${name}.html`);
    if (!existsSync(file)) throw new Error(`Missing partial: content/partials/${name}.html`);
    partialCache.set(name, parse(readFileSync(file, 'utf8'), `partial ${name}`));
  }
  return partialCache.get(name);
}

function render(nodes, ctx, name) {
  let out = '';
  for (const n of nodes) {
    if (n.type === 'text') { out += n.value; continue; }
    if (n.type === 'partial') { out += render(partial(n.name).children, ctx, `partial ${n.name}`); continue; }
    const v = lookup(n.expr, ctx);
    if (n.type === 'var') {
      if (v === undefined || v === null) throw new Error(`${name}: {{${n.expr}}} has no value in content/site.json`);
      out += n.raw ? String(v) : esc(v);
    } else if (n.type === 'each') {
      const list = Array.isArray(v) ? v : [];
      list.forEach((item, index) => { out += render(n.children, { data: item, parent: ctx, root: ctx.root, index, len: list.length }, name); });
      if (!list.length) out += render(n.alt, ctx, name);
    } else if (n.type === 'if') {
      out += render(truthy(v) ? n.children : n.alt, ctx, name);
    } else if (n.type === 'unless') {
      out += render(truthy(v) ? n.alt : n.children, ctx, name);
    }
  }
  return out;
}

/* ---------- Content ---------- */
const content = JSON.parse(readFileSync(join(ROOT, 'content', 'site.json'), 'utf8'));
const site = content.site;
const current = content.roles.find((r) => r.current) || content.roles[0];

// Structured data for search engines and AI assistants (schema.org Person).
const jsonld = {
  '@context': 'https://schema.org',
  '@type': 'ProfilePage',
  url: site.url,
  mainEntity: {
    '@type': 'Person',
    name: content.person.name,
    url: site.url,
    jobTitle: current.title,
    worksFor: { '@type': 'Organization', name: current.org },
    description: content.positioning.metaDescription,
    address: { '@type': 'PostalAddress', addressLocality: 'Dubai', addressCountry: 'AE' },
    knowsLanguage: content.person.languages.map((l) => l.name),
    sameAs: content.person.sameAs,
    alumniOf: content.education.filter((e) => e.completedDegree).map((e) => ({ '@type': 'EducationalOrganization', name: e.school })),
    knowsAbout: content.skills.flatMap((g) => g.items.filter((i) => i.featured).map((i) => i.name)),
  },
};

const rootCtx = (data) => ({ data, root: data });

function pageData(theme, isRoot) {
  return {
    ...content,
    current,
    canonical: site.url,
    jsonld: JSON.stringify(jsonld, null, 2).replace(/</g, '\\u003c'),
    build: { year: new Date().getFullYear() },
    page: { isRoot },
    // theme.path is the prefix that reaches the theme's own files (style.css, script.js) from this page
    theme: { slug: theme.slug, name: theme.name, path: isRoot ? `${theme.slug}/` : '' },
    themes: site.themes.map((t) => ({
      ...t,
      href: t.slug === site.defaultTheme ? '/' : `/${t.slug}/`,
      active: t.slug === theme.slug,
    })),
  };
}

/* ---------- Build ---------- */
function copyDir(from, to, skip = []) {
  let n = 0;
  for (const entry of readdirSync(from)) {
    if (skip.includes(entry)) continue;
    const src = join(from, entry);
    if (statSync(src).isDirectory()) n += copyDir(src, join(to, entry));
    else { copy(src, join(to, entry)); n += 1; }
  }
  return n;
}

function build() {
  const report = [];
  for (const theme of site.themes) {
    const dir = join(ROOT, theme.slug);
    const file = join(dir, 'index.html');
    const tree = parse(readFileSync(file, 'utf8'), `${theme.slug}/index.html`);
    write(join(OUT, theme.slug, 'index.html'), render(tree.children, rootCtx(pageData(theme, false)), `${theme.slug}/index.html`));
    copyDir(dir, join(OUT, theme.slug), ['index.html']);
    report.push(`/${theme.slug}/`);

    // The default theme is also the home page, served straight from the site root.
    if (theme.slug === site.defaultTheme) {
      write(join(OUT, 'index.html'), render(tree.children, rootCtx(pageData(theme, true)), `${theme.slug}/index.html (home)`));
      report.unshift('/ (home: ' + theme.name + ')');
    }
  }

  for (const extra of site.pages || []) {
    const file = join(ROOT, extra.slug, 'index.html');
    const tree = parse(readFileSync(file, 'utf8'), `${extra.slug}/index.html`);
    write(join(OUT, extra.slug, 'index.html'), render(tree.children, rootCtx(pageData({ slug: extra.slug, name: extra.name }, false)), `${extra.slug}/index.html`));
    copyDir(join(ROOT, extra.slug), join(OUT, extra.slug), ['index.html']);
    report.push(`/${extra.slug}/`);
  }

  const assets = copyDir(join(ROOT, 'assets'), join(OUT, 'assets'), site.unpublishedAssets || []);
  if (existsSync(join(ROOT, 'CNAME'))) copy(join(ROOT, 'CNAME'), join(OUT, 'CNAME'));

  console.log(`Built ${report.length} page(s) into dist/:`);
  report.forEach((r) => console.log('  ' + r));
  console.log(`Copied ${assets} asset file(s).`);
}

/* ---------- Local preview ---------- */
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml', '.pdf': 'application/pdf', '.ico': 'image/x-icon' };
function serve(port) {
  createServer((req, res) => {
    let path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (path.endsWith('/')) path += 'index.html';
    const file = resolve(join(OUT, path));
    if (!file.startsWith(OUT + sep) || !existsSync(file) || statSync(file).isDirectory()) {
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      res.end('Not found');
      return;
    }
    res.writeHead(200, { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(readFileSync(file));
  }).listen(port, '127.0.0.1', () => console.log(`Preview: http://127.0.0.1:${port}/  (Ctrl+C to stop)`));
}

build();

// The printable CV is only written on request, so it is never published as a web page.
if (process.argv.includes('--resume')) {
  const tree = parse(readFileSync(join(ROOT, 'content', 'resume.html'), 'utf8'), 'content/resume.html');
  write(join(OUT, 'resume-print.html'), render(tree.children, rootCtx(pageData(site.themes[0], false)), 'content/resume.html'));
  console.log('Wrote dist/resume-print.html. To turn it into the PDF, run Chrome like this:');
  console.log('  chrome --headless --no-pdf-header-footer --print-to-pdf=assets/Raymond-Ariwoola-Resume.pdf dist/resume-print.html');
}

const serveAt = process.argv.indexOf('--serve');
if (serveAt !== -1) serve(Number(process.argv[serveAt + 1]) || 8765);
