import test from 'node:test';
import assert from 'node:assert/strict';
import { summarize } from './public/model.mjs';
const day = 86400, now = 2000000000;
const task = (status, extra = {}) => ({ status, ...extra });

test('review is not delivered; archived tasks are outside scope', () => {
  const r = summarize([task('review'), task('done'), task('archived'), task('scheduled')], now);
  assert.equal(r.total, 3);
  assert.equal(r.percent, 33);
  assert.equal(r.counts.review, 1);
  assert.equal(r.counts.upcoming, 1);
  assert.equal(r.forecast.state, 'learning');
});
test('enough recent completions produce a range, not a guarantee', () => {
  const done = [2, 4, 7, 9, 11, 13].map(n => task('done', { completed_at: now - n * day }));
  const r = summarize([...done, task('ready'), task('running'), task('review')], now).forecast;
  assert.equal(r.state, 'estimated');
  assert.equal(r.sample, 6);
  assert.ok(r.early > now && r.late >= r.early);
});
test('blocked work suppresses the finish range, even with history', () => {
  const done = [1, 3, 5, 8, 9, 12].map(n => task('done', { completed_at: now - n * day }));
  assert.equal(summarize([...done, task('blocked')], now).forecast.state, 'blocked');
});
test('old or future timestamps cannot invent momentum', () => {
  const done = [32, 34, 37, 39, -1, -2].map(n => task('done', { completed_at: now - n * day }));
  assert.equal(summarize([...done, task('todo')], now).forecast.state, 'learning');
  assert.equal(summarize(done, now).forecast.state, 'complete');
  assert.equal(summarize([], now).forecast.state, 'empty');
});

test('weekly activity reconstructs only current scope and includes empty weeks', () => {
  const input = [
    task('done',{created_at:now-23*day,completed_at:now-3*day}),
    task('ready',{created_at:now-1*day}),
    task('review',{created_at:now-14*day,completed_at:now-1*day}),
    task('archived',{created_at:now-2*day,completed_at:now-2*day}),
    task('ready',{created_at:now+day}),
  ];
  const f = summarize(input, now).forecast;
  assert.deepEqual(f.activity.map(x=>[x.added,x.delivered]), [[1,0],[1,0],[0,0],[1,1]]);
  assert.equal(f.recent.added, 1);
  assert.equal(f.recent.delivered, 1);
});

test('a mature board with more additions than deliveries has no finish date', () => {
  const done = [1,2,4,8,10,12].map(n => task('done', {created_at:now-23*day,completed_at:now-n*day}));
  const open = Array.from({length:6},(_,i)=>task('ready',{created_at:now-i*day}));
  const f = summarize([...done,...open],now).forecast;
  assert.equal(f.state,'scope-growing'); assert.equal(f.early,undefined);
  assert.equal(f.recent.net,0);
});

test('shows a fixed-scope estimate when scope is shrinking', () => {
  const done = [1,2,4,8,10,12].map(n => task('done',{created_at:now-25*day,completed_at:now-n*day}));
  const f = summarize([...done,task('ready',{created_at:now-day})],now).forecast;
  assert.equal(f.state,'estimated'); assert.equal(f.recent.net,5);
  assert.ok(f.rate.slow>0 && f.rate.fast>=f.rate.slow);
});

test('distinguishes stalled delivery from a small sample and respects scheduled work', () => {
  const done = [1,2,4,8,10,12].map(n=>task('done',{created_at:now-26*day,completed_at:now-n*day}));
  const f = summarize([...done,task('scheduled',{scheduled_until:now+20*day})],now).forecast;
  assert.equal(f.state,'estimated'); assert.ok(f.early>=now+20*day); assert.ok(f.late>=f.early);
  const stale = done.map(t=>({...t,completed_at:t.completed_at-7*day}));
  assert.equal(summarize([...stale,task('ready')],now).forecast.state,'stalled');
});
