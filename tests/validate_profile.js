// The machine-readable copies of the profile, read straight from the build output (no browser needed):
//   profile.json  must be valid JSON Resume v1.0.0 (official schema, kept in specs/resume-schema.json)
//   llms.txt      must follow the llmstxt.org layout, and its relative links must exist
//   all three     must carry no email address or phone number
// Usage: node validate_profile.js [path to the built site, default ../dist]
const fs = require('fs');
const path = require('path');
const Ajv = require('ajv-draft-04');
const addFormats = require('ajv-formats');

const dist = path.resolve(process.argv[2] || path.join(__dirname, '..', 'dist'));
let failed = 0;
const verdict = (ok, pass, fail) => { if (!ok) failed += 1; console.log(ok ? 'PASS ' + pass : 'FAIL ' + fail); };

const schema = JSON.parse(fs.readFileSync(path.join(__dirname, 'specs', 'resume-schema.json'), 'utf8'));
const profile = JSON.parse(fs.readFileSync(path.join(dist, 'profile.json'), 'utf8'));
const ajv = new Ajv({ allErrors: true, strict: false });
addFormats(ajv);
verdict(ajv.validate(schema, profile), 'profile.json is valid JSON Resume v1.0.0', 'profile.json: ' + JSON.stringify(ajv.errors, null, 1));
const w = profile.work;
console.log('     work:', w.map((j) => `${j.startDate}..${j.endDate || 'now'}`).join(' | '));
// A role that has only just begun lists focus areas, not achievements, so it must not carry "highlights".
verdict(!('highlights' in w[0]), 'the current role lists focus areas, not highlights', 'the current role carries "highlights"');
// Testimonials are quotes for the page; turning them into references would publish colleagues as referees.
verdict(!('references' in profile), 'no references block', 'profile.json has a references block');

const llms = fs.readFileSync(path.join(dist, 'llms.txt'), 'utf8').split('\n');
const problems = [];
if (!/^# \S/.test(llms[0])) problems.push('first line is not an H1');
if (llms.filter((l) => /^# /.test(l)).length !== 1) problems.push('more than one H1');
const firstH2 = llms.findIndex((l) => /^## /.test(l));
if (!llms.slice(0, firstH2).some((l) => /^> \S/.test(l))) problems.push('no blockquote summary before the sections');
const base = (llms.find((l) => /^Base URL: /.test(l)) || '').slice(10).trim();
if (!/^https:\/\/.+\/$/.test(base)) problems.push('Base URL line missing or malformed');
const links = [];
llms.slice(firstH2).forEach((l) => {
  if (/^## /.test(l) || l.trim() === '') return;
  const m = /^- \[([^\]]+)\]\(([^)]+)\)(: .+)?$/.exec(l);
  if (!m) problems.push('not a file-list line under an H2: ' + l.slice(0, 60)); else links.push(m[2]);
});
for (const l of links) { if (!/^https?:/.test(l) && !fs.existsSync(path.join(dist, l))) problems.push('link target missing in the build: ' + l); }
verdict(!problems.length, `llms.txt follows the llmstxt.org layout (${links.length} links, relative ones resolve)`, 'llms.txt: ' + problems.join('; '));

const md = fs.readFileSync(path.join(dist, 'index.md'), 'utf8');
const priv = /@|gmail|\+971|tel:/i;
verdict(!(priv.test(md) || priv.test(llms.join('\n')) || priv.test(JSON.stringify(profile))), 'no email or phone in llms.txt, index.md or profile.json', 'email or phone found in a machine-readable file');
const site = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'content', 'site.json'), 'utf8'));
const titles = ((site.reading && site.reading.books) || []).map((b) => b.title);
const absent = titles.filter((title) => !md.includes(`**${title}**, `));
verdict(!absent.length, `index.md lists all ${titles.length} books of the reading list`, 'index.md is missing: ' + absent.join(', '));
console.log('     index.md:', md.split('\n').length, 'lines,', md.split(/\s+/).length, 'words; sections:', (md.match(/^## .+$/gm) || []).map((h) => h.slice(3)).join(' | '));

console.log(failed ? `\nvalidate_profile: ${failed} check(s) FAILED` : '\nvalidate_profile: all checks pass');
if (failed) process.exitCode = 1;
