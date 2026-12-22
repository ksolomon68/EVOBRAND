const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn, spawnSync } = require('node:child_process');

const api = path.join(__dirname, '../..');

// Runs the real worker with a fake database and converter.
function runWorker(query, { convertMs = 0, end = 'async () => {}', idle = 400 } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'video-worker-'));
  const preload = path.join(dir, 'preload.js');
  fs.writeFileSync(preload, `
    const stub = (file, exports) => { const id = require.resolve(${JSON.stringify(__dirname + '/')} + file); require.cache[id] = { id, filename: id, loaded: true, exports }; };
    setInterval(() => {}, 1000); // an open database socket keeps the process alive
    const query = ${query};
    stub('../db/connection.js', { query, getConnection: async () => ({ query, release() {} }), end: ${end} });
    stub('schema.js', { ensureVideoSchema: async () => {} });
    stub('process.js', { processVideo: () => new Promise(r => setTimeout(() => r({ duration: 1, bytes: 1 }), ${convertMs})) });
  `);
  const result = spawnSync(process.execPath, ['-r', preload, path.join(__dirname, 'worker.js'), '--once'], {
    env: { ...process.env, VIDEO_WORKER_IDLE_MS: String(idle) }, encoding: 'utf8', timeout: 10000,
  });
  fs.rmSync(dir, { recursive: true });
  return result;
}
const answers = (job) => `async (sql) => { if (/status='ready'/.test(sql)) console.log('READY'); return /GET_LOCK/.test(sql) ? [[{ acquired: 1 }]] : /SELECT \\*/.test(sql) ? [[${job}]] : [{}]; }`;

test('worker exits when there is nothing to do', () => {
  assert.equal(runWorker(answers('')).status, 0);
});

test('worker stops when the database never answers, or never closes', () => {
  const hung = runWorker('() => new Promise(() => {})');
  assert.equal(hung.status, 1);
  assert.match(hung.stderr, /did not respond/);
  assert.equal(runWorker(answers(''), { end: '() => new Promise(() => {})' }).status, 1);
});

test('a conversion longer than the database limit still finishes', () => {
  const done = runWorker(answers("{ id: 'a', gif_start: 0, gif_duration: 3 }"), { convertMs: 1200 });
  assert.equal(done.status, 0);
  assert.match(done.stdout, /READY/);
});

test('the cron script runs one worker at a time and stops one that overruns', async (t) => {
  if (['flock', 'timeout'].some(c => spawnSync('sh', ['-c', `command -v ${c}`]).status)) return t.skip('flock/timeout unavailable');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'video-cron-'));
  fs.mkdirSync(path.join(dir, 'scripts'));
  fs.mkdirSync(path.join(dir, 'bin'));
  fs.copyFileSync(path.join(api, 'scripts/run-video-worker.sh'), path.join(dir, 'scripts/run.sh'));
  fs.writeFileSync(path.join(dir, 'bin/node'), '#!/bin/sh\necho started >> starts\nexec sleep 30\n', { mode: 0o755 });
  const run = () => new Promise(resolve => {
    const began = Date.now();
    spawn('/bin/bash', [path.join(dir, 'scripts/run.sh')], { stdio: 'ignore', env: { ...process.env, HOME: dir, PATH: `${dir}/bin:${process.env.PATH}`, VIDEO_WORKER_MAX_SECONDS: '2' } })
      .on('exit', code => resolve({ code, ms: Date.now() - began }));
  });
  const starts = () => fs.readFileSync(path.join(dir, 'starts'), 'utf8').trim().split('\n').length;
  try {
    const first = run();
    await new Promise(resolve => setTimeout(resolve, 700));
    assert.equal((await run()).code, 0);
    assert.equal(starts(), 1, 'second run steps aside');
    const stopped = await first;
    assert.equal(stopped.code, 124);
    assert.ok(stopped.ms < 10000);
    assert.equal((await run()).code, 124);
    assert.equal(starts(), 2, 'lock is free again');
  } finally {
    fs.rmSync(dir, { recursive: true });
  }
});
