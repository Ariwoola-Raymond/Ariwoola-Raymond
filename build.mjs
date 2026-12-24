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

   For trying things out without touching the real content or ./dist:
     --content <file>          read this content file instead of content/site.json
     --out <folder>            write the site here instead of ./dist. The folder must be
                               outside the project, and new, empty or made by an earlier
                               build with this option.

   No dependencies. The script only ever writes inside the output folder
   and never deletes anything: a rebuild writes over the previous output.
   ===================================================================== */

import { readFileSync, writeFileSync, mkdirSync, readdirSync, statSync, copyFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join, resolve, sep, extname, relative, isAbsolute, parse as parsePath } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'node:http';

const ROOT = dirname(fileURLToPath(import.meta.url));

/* ---------- Command line ---------- */
const ARGS = process.argv.slice(2);
function option(name, example) {
  const at = ARGS.indexOf(name);
  if (at === -1) return null;
  const value = ARGS[at + 1];
  if (!value || value.startsWith('--')) throw new Error(`${name} needs a value, for example: ${name} ${example}`);
  return value;
}
const DEFAULT_OUT = join(ROOT, 'dist');
const CONTENT_FILE = resolve(option('--content', 'my-content.json') || join(ROOT, 'content', 'site.json'));
const OUT = resolve(option('--out', '../site-preview') || DEFAULT_OUT);
const CONTENT_NAME = relative(ROOT, CONTENT_FILE).split(sep).join('/');
// Marks a folder as made by --out, so a later build may write over it but never over anything else.
const OUT_MARKER = '.built-by-build-mjs';

/* A custom output folder is only accepted where a build cannot overwrite work:
   outside the project, and either new, empty or made by an earlier --out build. */
function checkOut() {
  if (OUT === DEFAULT_OUT) return;
  const fromRoot = relative(ROOT, OUT);
  const insideProject = fromRoot === '' || (!fromRoot.startsWith('..') && !isAbsolute(fromRoot));
  if (insideProject) throw new Error(`--out must be a folder outside the project (leave it out to build into dist/). It was: ${OUT}`);
  const toRoot = relative(OUT, ROOT);
  const containsProject = !toRoot.startsWith('..') && !isAbsolute(toRoot);
  if (containsProject || parsePath(OUT).root === OUT) throw new Error(`--out cannot be a drive or a folder that contains the project. It was: ${OUT}`);
  if (existsSync(OUT)) {
    if (!statSync(OUT).isDirectory()) throw new Error(`--out is a file, not a folder: ${OUT}`);
    const entries = readdirSync(OUT);
    if (entries.length && !entries.includes(OUT_MARKER)) throw new Error(`--out folder already holds other files: ${OUT}. Choose a new or empty folder.`);
  }
}

/* ---------- Safe writing: everything stays inside the output folder ---------- */
function insideOut(path) {
  const full = resolve(path);
  if (full !== OUT && !full.startsWith(OUT + sep)) throw new Error(`Refusing to write outside the output folder: ${full}`);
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
      if (v === undefined || v === null) throw new Error(`${name}: {{${n.expr}}} has no value in ${CONTENT_NAME}`);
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
if (!existsSync(CONTENT_FILE)) throw new Error(`Content file not found: ${CONTENT_FILE}`);
const content = JSON.parse(readFileSync(CONTENT_FILE, 'utf8'));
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
    address: { '@type': 'PostalAddress', addressLocality: content.person.city, addressCountry: content.person.countryCode },
    knowsLanguage: content.person.languages.map((l) => l.name),
    sameAs: content.person.sameAs,
    alumniOf: content.education.filter((e) => e.completedDegree).map((e) => ({ '@type': 'EducationalOrganization', name: e.school })),
    knowsAbout: content.skills.flatMap((g) => g.items.filter((i) => i.featured).map((i) => i.name)),
  },
};

const rootCtx = (data) => ({ data, root: data });

/* ---------- Reading list ----------
   content.reading.books is the whole collection, in the order the full list shows it.
   From it the build works out:
     shelf    the books marked "featured" (the first eight of them), shown in the page.
              With none marked, the first eight books.
     groups   every book under its "topic", topics in the order they first appear.
     more     true when the collection holds more than the shelf, which adds the
              "full collection" link and its dialog.
   A book's "cover" is an Open Library cover number. The picture is fetched from
   covers.openlibrary.org by the visitor's browser and laid over a cover drawn in CSS,
   so a book with no number, or a picture that fails, still shows a cover. */
const SHELF_SIZE = 8;
function readingBlock() {
  const r = content.reading;
  if (!r || !Array.isArray(r.books) || !r.books.length) return { books: [] };
  const books = r.books.map((b, i) => {
    const where = `${CONTENT_NAME} reading.books[${i}]${b && b.title ? ` ("${b.title}")` : ''}`;
    if (!b || !b.title || !b.author) throw new Error(`${where}: every book needs a "title" and an "author".`);
    const book = { ...b };
    if (b.cover !== undefined && b.cover !== null && b.cover !== '') {
      // Digits only: the number goes into a web address inside a style attribute.
      if (!/^[1-9]\d{0,11}$/.test(String(b.cover))) throw new Error(`${where}: "cover" must be an Open Library cover number such as 7889800. It was: ${b.cover}`);
      book.coverUrl = `https://covers.openlibrary.org/b/id/${b.cover}-L.jpg?default=false`;
      book.coverUrlSmall = `https://covers.openlibrary.org/b/id/${b.cover}-M.jpg?default=false`;
    }
    if (b.isbn !== undefined && b.isbn !== null && b.isbn !== '') {
      const isbn = String(b.isbn).replace(/[\s-]/g, '').toUpperCase();
      if (!/^(\d{9}[\dX]|\d{13})$/.test(isbn)) throw new Error(`${where}: "isbn" must have 10 or 13 digits. It was: ${b.isbn}`);
      book.isbn = isbn;
      book.bookUrl = `https://openlibrary.org/isbn/${isbn}`;
    }
    if (b.ol !== undefined && b.ol !== null && b.ol !== '') {
      // An Open Library work key names the book itself, not one edition of it.
      if (!/^OL[1-9]\d{0,11}W$/.test(String(b.ol))) throw new Error(`${where}: "ol" must be an Open Library work key such as OL1968368W. It was: ${b.ol}`);
      if (!book.bookUrl) book.bookUrl = `https://openlibrary.org/works/${b.ol}`;
    }
    return book;
  });

  const featured = books.filter((b) => b.featured);
  if (featured.length > SHELF_SIZE) console.warn(`Note: ${featured.length} books are marked "featured". The shelf shows the first ${SHELF_SIZE}; the rest stay in the full collection.`);
  const shelf = (featured.length ? featured : books).slice(0, SHELF_SIZE);

  const anyTopic = books.some((b) => b.topic);
  const groups = [];
  const loose = { topic: r.otherTopic || 'More', books: [] };
  books.forEach((b) => {
    if (anyTopic && !b.topic) { loose.books.push(b); return; }
    const topic = anyTopic ? b.topic : '';
    let group = groups.find((g) => g.topic === topic);
    if (!group) { group = { topic, books: [] }; groups.push(group); }
    group.books.push(b);
  });
  if (loose.books.length) groups.push(loose);
  groups.forEach((g, i) => { g.count = g.books.length; g.id = `reading-topic-${i + 1}`; });

  return {
    ...r,
    books,
    shelf,
    groups,
    count: books.length,
    more: books.length > shelf.length,
    hasTopics: anyTopic,
    hasCovers: books.some((b) => b.coverUrl),
  };
}
const reading = readingBlock();

/* ---------- Machine-readable copies of the profile ----------
   /llms.txt      a short guide for AI assistants, in the llmstxt.org format
   /index.md      the whole profile in Markdown: the page's plain-text twin
   /profile.json  the same facts as JSON Resume (jsonresume.org)
   All three are written from content/site.json, so they cannot drift from the pages. */
const MONTHS = { Jan: '01', Feb: '02', Mar: '03', Apr: '04', May: '05', Jun: '06', Jul: '07', Aug: '08', Sep: '09', Oct: '10', Nov: '11', Dec: '12' };
function isoMonth(text, where) {
  const m = /^([A-Z][a-z]{2}) (\d{4})$/.exec(String(text).trim());
  if (!m || !MONTHS[m[1]]) throw new Error(`${where}: cannot read the date "${text}". Write it like "Nov 2026".`);
  return `${m[2]}-${MONTHS[m[1]]}`;
}
const isOpenEnded = (end) => /^present$/i.test(String(end).trim());
const period = (r) => `${r.start} to ${isOpenEnded(r.end) ? 'present' : r.end}`;
const summaryLine = () => `${content.positioning.metaDescription} Based in ${content.person.location}.`;

function jsonResume() {
  const p = content.person;
  const degrees = content.education.filter((e) => !e.course);
  const courses = content.education.filter((e) => e.course);
  degrees.forEach((e) => {
    if (!e.studyType || !e.area) throw new Error(`${CONTENT_NAME} education "${e.degree}": add "studyType" and "area", or mark it "course": true.`);
  });
  return {
    $schema: 'https://raw.githubusercontent.com/jsonresume/resume-schema/v1.0.0/schema.json',
    basics: {
      name: p.name,
      label: content.positioning.title,
      url: site.url,
      summary: `${content.about.lead} ${content.about.focus}`,
      location: { city: p.city, countryCode: p.countryCode },
      profiles: [{ network: 'LinkedIn', username: p.linkedin.url.replace(/\/+$/, '').split('/').pop(), url: p.linkedin.url }],
    },
    work: content.roles.map((r, i) => {
      const where = `${CONTENT_NAME} roles[${i}] (${r.title})`;
      const job = { name: r.org, position: r.title, location: r.place, startDate: isoMonth(r.start, where) };
      if (!isOpenEnded(r.end)) job.endDate = isoMonth(r.end, where);
      if (r.current) {
        // A role that has only just begun lists areas of responsibility. Readers treat
        // "highlights" as achievements, so the focus areas stay inside the summary.
        job.summary = `${r.summary} Focus areas: ${r.highlights.join('; ')}.`;
      } else {
        job.summary = (r.concurrent ? 'Concurrent role. ' : '') + r.summary;
        job.highlights = r.highlights;
      }
      return job;
    }),
    education: degrees.map((e) => ({ institution: e.school, area: e.area, studyType: e.active ? `${e.studyType} (in progress)` : e.studyType })),
    certificates: [...courses.map((e) => ({ name: e.degree, issuer: e.school })), ...content.certifications.map((name) => ({ name }))],
    awards: content.awards.map((title) => ({ title })),
    skills: content.skills.map((g) => ({ name: g.title, keywords: g.items.map((i) => i.name) })),
    languages: p.languages.map((l) => ({ language: l.name, fluency: l.level })),
    projects: [
      ...content.initiatives.map((i) => ({ name: i.title, description: i.desc, keywords: i.tags, type: 'Work programme' })),
      ...content.builds.map((b) => ({ name: b.title, description: b.desc, keywords: b.tags, type: 'Personal project', ...(b.url ? { url: b.url } : {}) })),
    ],
    meta: { canonical: `${site.url}profile.json`, version: 'v1.0.0', lastModified: new Date().toISOString().slice(0, 19) },
  };
}

function llmsTxt() {
  const l = content.llms;
  return [
    `# ${content.person.name}`,
    '',
    `> ${summaryLine()}`,
    '',
    `Base URL: ${site.url}`,
    '',
    l.intro,
    '',
    'Important notes:',
    '',
    ...l.notes.map((n) => `- ${n}`),
    '',
    '## Profile',
    '',
    '- [Full profile](index.md): Career history, AI and digital leadership principles, skills, selected work, personal builds and education, in Markdown.',
    '- [Structured profile](profile.json): The same facts in JSON Resume format.',
    '',
    '## Contact',
    '',
    `- [LinkedIn](${content.person.linkedin.url}): The way to get in touch.`,
    '',
  ].join('\n');
}

function profileMarkdown() {
  const c = content;
  const p = c.person;
  const out = [];
  const add = (...lines) => out.push(...lines);

  add(`# ${p.name}`, '', `> ${summaryLine()}`, '');
  add(`- **Now:** ${current.title}, ${current.org} (${period(current)})`);
  add(`- **Based in:** ${p.location}`);
  add(`- **Contact:** [LinkedIn](${p.linkedin.url})`, '');

  add('## About', '', c.about.lead, '', c.about.focus, '', c.about.builder, '');

  add('## Career', '', c.careerIntro, '');
  c.roles.forEach((r) => {
    add(`### ${r.title}, ${r.org}`, '', `${period(r)} · ${r.place}${r.concurrent ? ' · concurrent role' : ''}`, '', r.summary, '');
    add(r.current ? 'Focus areas (the role is recent, so these are areas of responsibility, not results):' : 'Highlights:', '');
    r.highlights.forEach((h) => add(`- ${h}`));
    add('');
  });

  add(`## ${c.ai.kicker}`, '', `**${c.ai.title}**`, '', c.ai.lead, '');
  add(`### ${c.ai.principlesTitle}`, '');
  c.ai.principles.forEach((x, i) => add(`${i + 1}. **${x.title}** ${x.text}`));
  add('', `### ${c.ai.stackTitle}`, '', c.ai.stackNote, '');
  c.ai.stack.forEach((x) => add(`- **${x.layer}:** ${x.items.join('; ')}`));
  add('');

  add('## Skills', '');
  c.skills.forEach((g) => add(`- **${g.title}:** ${g.items.map((i) => i.name).join(', ')}`));
  add('');

  add('## Selected work', '');
  c.initiatives.forEach((i) => add(`- **${i.title}:** ${i.desc} Areas: ${i.tags.join(', ')}.`));
  add('');

  add('## Personal builds', '');
  c.builds.forEach((b) => add(`- **${b.title}:** ${b.desc}${b.url ? ` [${b.linkLabel}](${b.url})` : ''}`));
  add('');

  const pe = c.peopleExperience;
  add(`## ${pe.kicker}`, '', `**${pe.title}**`, '', pe.lead, '');
  pe.cards.forEach((x) => add(`- **${x.title}:** ${x.text}`));
  add('', `**${pe.practice.title}:** ${pe.practice.text}`, '');
  add(`Read and applied: ${pe.practice.applied.join(', ')}. Currently building on: ${pe.practice.building.join(', ')}.`, '');

  if (reading.books.length) {
    add(`## ${reading.kicker}`, '', `**${reading.title}**`, '', reading.lead, '');
    reading.groups.forEach((g) => {
      if (g.topic) add(`### ${g.topic}`, '');
      g.books.forEach((b) => add(`- **${b.title}**, ${b.author}${b.line ? `: ${b.line}` : ''}`));
      add('');
    });
  }

  add('## Career in numbers', '');
  c.metrics.forEach((m) => add(`- ${m.display} ${m.label}${m.context ? ` (${m.context})` : ''}`));
  add('');

  add('## Education and credentials', '');
  c.education.forEach((e) => add(`- ${e.degree}, ${e.school} (${e.status.toLowerCase()})`));
  add('', `Certifications: ${c.certifications.join('; ')}.`, '', `Honors and awards: ${c.awards.join('; ')}.`, '');

  add('## What colleagues say', '');
  c.testimonials.forEach((t) => add(`> ${t.quote}`, `> (${t.author}, ${t.org})`, ''));

  add('## Languages', '');
  p.languages.forEach((l) => add(`- ${l.name}: ${l.level}`));
  add('', '---', '', `This is the Markdown copy of ${site.url}`, '');
  return out.join('\n');
}

function pageData(theme, isRoot) {
  return {
    ...content,
    reading,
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

/* ---------- Content Security Policy ----------
   Every page carries a policy that tells the browser what it may load and run:
   the site's own files, the web fonts, book covers from Open Library (which hands
   them on from the Internet Archive) and the Cloudflare analytics script. A page's
   own inline script is allowed by its fingerprint, worked out here from the built
   page, so a script that was not written into the page cannot run.
   GitHub Pages cannot send the policy as a header, so it goes in a meta tag right
   after the charset: a policy only governs what comes after it.
   To let pages load something from a new place, add its address to the right line. */
function securityPolicy(html) {
  const prints = new Set();
  for (const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
    const [, attrs, body] = m;
    if (/\bsrc\s*=/i.test(attrs) || /type\s*=\s*["']?application\/(ld\+)?json/i.test(attrs) || !body.trim()) continue;
    // A browser reads every line end as a plain line feed before it checks a fingerprint.
    prints.add(`'sha256-${createHash('sha256').update(body.replace(/\r\n?/g, '\n'), 'utf8').digest('base64')}'`);
  }
  return [
    "default-src 'self'",
    ["script-src 'self'", ...prints, 'https://static.cloudflareinsights.com'].join(' '),
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com",
    "img-src 'self' data: https://covers.openlibrary.org https://archive.org https://*.archive.org",
    "connect-src 'self' https://cloudflareinsights.com https://*.cloudflareinsights.com",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'none'",
  ].join('; ');
}
function withSecurityPolicy(html, name) {
  const found = /<meta\s+charset=[^>]*>/i.exec(html);
  if (!found) throw new Error(`${name}: no <meta charset> tag to put the security policy after.`);
  const end = found.index + found[0].length;
  const indent = (/[ \t]*$/.exec(html.slice(0, found.index)) || [''])[0];
  const newline = html.includes('\r\n') ? '\r\n' : '\n';
  return `${html.slice(0, end)}${newline}${indent}<meta http-equiv="Content-Security-Policy" content="${securityPolicy(html)}">${html.slice(end)}`;
}

function build() {
  checkOut();
  const report = [];
  for (const theme of site.themes) {
    const dir = join(ROOT, theme.slug);
    const file = join(dir, 'index.html');
    const tree = parse(readFileSync(file, 'utf8'), `${theme.slug}/index.html`);
    write(join(OUT, theme.slug, 'index.html'), withSecurityPolicy(render(tree.children, rootCtx(pageData(theme, false)), `${theme.slug}/index.html`), `${theme.slug}/index.html`));
    copyDir(dir, join(OUT, theme.slug), ['index.html']);
    report.push(`/${theme.slug}/`);

    // The default theme is also the home page, served straight from the site root.
    if (theme.slug === site.defaultTheme) {
      write(join(OUT, 'index.html'), withSecurityPolicy(render(tree.children, rootCtx(pageData(theme, true)), `${theme.slug}/index.html (home)`), 'index.html (home)'));
      report.unshift('/ (home: ' + theme.name + ')');
    }
  }

  for (const extra of site.pages || []) {
    const file = join(ROOT, extra.slug, 'index.html');
    const tree = parse(readFileSync(file, 'utf8'), `${extra.slug}/index.html`);
    write(join(OUT, extra.slug, 'index.html'), withSecurityPolicy(render(tree.children, rootCtx(pageData({ slug: extra.slug, name: extra.name }, false)), `${extra.slug}/index.html`), `${extra.slug}/index.html`));
    copyDir(join(ROOT, extra.slug), join(OUT, extra.slug), ['index.html']);
    report.push(`/${extra.slug}/`);
  }

  // The page GitHub Pages shows for any address that does not exist.
  const lost = 'content/not-found.html';
  const home = site.themes.find((t) => t.slug === site.defaultTheme) || site.themes[0];
  write(join(OUT, '404.html'), withSecurityPolicy(render(parse(readFileSync(join(ROOT, 'content', 'not-found.html'), 'utf8'), lost).children, rootCtx(pageData(home, true)), lost), '404.html'));
  report.push('/404.html (shown for any address that does not exist)');

  write(join(OUT, 'llms.txt'), llmsTxt());
  write(join(OUT, 'index.md'), profileMarkdown());
  write(join(OUT, 'profile.json'), JSON.stringify(jsonResume(), null, 2) + '\n');
  report.push('/llms.txt, /index.md and /profile.json (the profile for AI assistants)');

  const assets = copyDir(join(ROOT, 'assets'), join(OUT, 'assets'), site.unpublishedAssets || []);
  if (existsSync(join(ROOT, 'CNAME'))) copy(join(ROOT, 'CNAME'), join(OUT, 'CNAME'));
  if (OUT !== DEFAULT_OUT) write(join(OUT, OUT_MARKER), 'Made by build.mjs --out. A later build with the same --out may write over this folder.\n');

  console.log(OUT === DEFAULT_OUT ? 'Built into dist/:' : `Built into ${OUT}:`);
  if (CONTENT_FILE !== join(ROOT, 'content', 'site.json')) console.log(`  (content read from ${CONTENT_FILE})`);
  report.forEach((r) => console.log('  ' + r));
  console.log(`Copied ${assets} asset file(s).`);
}

/* ---------- Local preview ---------- */
const TYPES = { '.txt': 'text/plain; charset=utf-8', '.md': 'text/markdown; charset=utf-8', '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml', '.pdf': 'application/pdf', '.ico': 'image/x-icon' };
function serve(port) {
  createServer((req, res) => {
    let path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (path.endsWith('/')) path += 'index.html';
    const file = resolve(join(OUT, path));
    if (!file.startsWith(OUT + sep) || !existsSync(file) || statSync(file).isDirectory()) {
      // As GitHub Pages does: an address that does not exist gets the "not found" page.
      const lost = join(OUT, '404.html');
      const hasPage = existsSync(lost);
      res.writeHead(404, { 'Content-Type': hasPage ? 'text/html; charset=utf-8' : 'text/plain', 'Cache-Control': 'no-store' });
      res.end(hasPage ? readFileSync(lost) : 'Not found');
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
  const printable = OUT === DEFAULT_OUT ? 'dist/resume-print.html' : join(OUT, 'resume-print.html');
  console.log(`Wrote ${printable}. To turn it into the PDF, run Chrome like this:`);
  console.log(`  chrome --headless --no-pdf-header-footer --print-to-pdf=assets/Raymond-Ariwoola-Resume.pdf ${printable}`);
}

const serveAt = process.argv.indexOf('--serve');
if (serveAt !== -1) serve(Number(process.argv[serveAt + 1]) || 8765);
