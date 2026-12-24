// Runs the tests one after another and prints a summary.
//   node run-all.js                    every test
//   node run-all.js site_test axe      only the ones named
// With no BASE set, it builds the site and serves it on a spare port for the length of the run.
const { spawn, spawnSync } = require('child_process');
const http = require('http');
const net = require('net');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const ALL = ['validate_profile', 'contrast', 'site_test', 'interact', 'modes', 'axe', 'sv_checks', 'palette_test'];

const wanted = process.argv.slice(2).map((n) => n.replace(/\.js$/, ''));
const unknown = wanted.filter((n) => !ALL.includes(n));
if (unknown.length) { console.error(`Unknown test: ${unknown.join(', ')}. Choose from: ${ALL.join(', ')}`); process.exit(1); }
const tests = wanted.length ? ALL.filter((n) => wanted.includes(n)) : ALL;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const freePort = () => new Promise((resolve, reject) => {
  const s = net.createServer();
  s.once('error', reject);
  s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => resolve(port)); });
});
const answers = (url) => new Promise((resolve) => {
  const req = http.get(url, (res) => { res.resume(); resolve(res.statusCode === 200); });
  req.on('error', () => resolve(false));
  req.setTimeout(1500, () => { req.destroy(); resolve(false); });
});

(async () => {
  let base = process.env.BASE;
  let server = null;
  if (base) {
    if (!(await answers(base.replace(/\/+$/, '') + '/'))) {
      console.error(`Nothing answers at ${base}. Start the preview first (node build.mjs --serve), or leave BASE unset.`);
      process.exit(1);
    }
  } else {
    const port = await freePort();
    base = `http://127.0.0.1:${port}`;
    server = spawn(process.execPath, [path.join(ROOT, 'build.mjs'), '--serve', String(port)], { cwd: ROOT, stdio: ['ignore', 'pipe', 'inherit'] });
    server.stdout.resume();
    for (let i = 0; i < 60 && !(await answers(base + '/')); i += 1) await sleep(250);
    if (!(await answers(base + '/'))) { console.error('The build or the preview server did not start.'); server.kill(); process.exit(1); }
    console.log(`Built the site and serving it at ${base} for this run.`);
  }

  const results = [];
  for (const name of tests) {
    console.log(`\n=========== ${name} ===========`);
    const run = spawnSync(process.execPath, [path.join(__dirname, name + '.js')], { cwd: __dirname, stdio: 'inherit', env: { ...process.env, BASE: base } });
    results.push([name, run.status]);
  }
  if (server) server.kill();   // stops only the preview this script started

  console.log('\n=========== summary ===========');
  results.forEach(([name, status]) => console.log(`${status === 0 ? 'pass' : 'FAIL'}  ${name}`));
  const bad = results.filter(([, status]) => status !== 0).length;
  console.log(bad ? `\n${bad} of ${results.length} test files FAILED` : `\nall ${results.length} test files pass`);
  process.exit(bad ? 1 : 0);
})();
