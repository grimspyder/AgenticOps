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
