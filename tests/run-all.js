// Runs the tests one after another and prints a summary.
//   node run-all.js                    every test
//   node run-all.js site_test axe      only the ones named
//
// With no BASE set, it builds the site and serves it on a spare port for the length of the run.
// It also builds a second copy of the site with a long reading list (see fixture.js), because the
// "full collection" dialog only appears when the list is longer than the shelf. That copy goes to
// the system temp folder; the real content file and dist/ are not touched by it.
const { spawn, spawnSync } = require('child_process');
const fs = require('fs');
const http = require('http');
const https = require('https');
const net = require('net');
const os = require('os');
const path = require('path');
const { longReadingList } = require('./fixture');

const ROOT = path.resolve(__dirname, '..');
const OUT = path.resolve(process.env.OUT || path.join(__dirname, 'output'));
// [name, file, extra settings]. reading_test runs twice: once with every cover loading, once with every cover failing.
const ALL = [
  ['validate_profile', 'validate_profile.js', {}],
  ['contrast', 'contrast.js', {}],
  ['site_test', 'site_test.js', {}],
  ['interact', 'interact.js', {}],
  ['modes', 'modes.js', {}],
  ['axe', 'axe.js', {}],
  ['sv_checks', 'sv_checks.js', {}],
  ['palette_test', 'palette_test.js', {}],
  ['keyboard', 'keyboard.js', {}],
  ['reading_test', 'reading_test.js', { COVERS: process.env.COVERS || 'ok' }],
  ['reading_test_no_covers', 'reading_test.js', { COVERS: 'missing' }],
];

const wanted = process.argv.slice(2).map((n) => n.replace(/\.js$/, ''));
const unknown = wanted.filter((n) => !ALL.some(([name]) => name === n));
if (unknown.length) { console.error(`Unknown test: ${unknown.join(', ')}. Choose from: ${ALL.map(([name]) => name).join(', ')}`); process.exit(1); }
const tests = wanted.length ? ALL.filter(([name]) => wanted.includes(name)) : ALL;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const freePort = () => new Promise((resolve, reject) => {
  const s = net.createServer();
  s.once('error', reject);
  s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => resolve(port)); });
});
const answers = (url) => new Promise((resolve) => {
  // BASE may be the live site, which is served over https.
  const req = (url.startsWith('https:') ? https : http).get(url, (res) => { res.resume(); resolve(res.statusCode === 200); });
  req.on('error', () => resolve(false));
  req.setTimeout(url.startsWith('https:') ? 8000 : 1500, () => { req.destroy(); resolve(false); });
});

const servers = [];
/* Builds with build.mjs and serves the result on a spare port. Returns the address. */
async function buildAndServe(extraArgs, what) {
  const port = await freePort();
  const base = `http://127.0.0.1:${port}`;
  const child = spawn(process.execPath, [path.join(ROOT, 'build.mjs'), ...extraArgs, '--serve', String(port)], { cwd: ROOT, stdio: ['ignore', 'pipe', 'inherit'] });
  child.stdout.resume();
  servers.push(child);
  for (let i = 0; i < 60 && !(await answers(base + '/')); i += 1) await sleep(250);
  if (!(await answers(base + '/'))) throw new Error(`${what}: the build or its preview did not start.`);
  console.log(`${what}: built and serving at ${base} for this run.`);
  return base;
}
const stopServers = () => servers.forEach((child) => child.kill());   // stops only the previews this script started

(async () => {
  let base = process.env.BASE;
  let baseMany = process.env.BASE_MANY || '';
  try {
    if (base) {
      if (!(await answers(base.replace(/\/+$/, '') + '/'))) throw new Error(`Nothing answers at ${base}. Start the preview first (node build.mjs --serve), or leave BASE unset.`);
    } else {
      base = await buildAndServe([], 'The site');
    }
    if (!baseMany && tests.some(([, file]) => file === 'reading_test.js')) {
      const content = JSON.parse(fs.readFileSync(path.join(ROOT, 'content', 'site.json'), 'utf8'));
      if (content.reading && Array.isArray(content.reading.books) && content.reading.books.length) {
        fs.mkdirSync(OUT, { recursive: true });
        const many = path.join(OUT, 'reading-many.json');
        fs.writeFileSync(many, JSON.stringify(longReadingList(content), null, 2));
        baseMany = await buildAndServe(['--content', many, '--out', path.join(os.tmpdir(), 'site-tests-reading-many')], 'The long reading list');
      }
    }
  } catch (e) {
    console.error(e.message);
    stopServers();
    process.exit(1);
  }

  const results = [];
  for (const [name, file, settings] of tests) {
    console.log(`\n=========== ${name} ===========`);
    const run = spawnSync(process.execPath, [path.join(__dirname, file)], { cwd: __dirname, stdio: 'inherit', env: { ...process.env, BASE: base, BASE_MANY: baseMany, ...settings } });
    results.push([name, run.status]);
  }
  stopServers();

  console.log('\n=========== summary ===========');
  results.forEach(([name, status]) => console.log(`${status === 0 ? 'pass' : 'FAIL'}  ${name}`));
  const bad = results.filter(([, status]) => status !== 0).length;
  console.log(bad ? `\n${bad} of ${results.length} test runs FAILED` : `\nall ${results.length} test runs pass`);
  process.exit(bad ? 1 : 0);
})();
