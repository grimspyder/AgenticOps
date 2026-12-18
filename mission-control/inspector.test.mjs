import test from 'node:test';
import assert from 'node:assert/strict';
import { handoff, latestRun, runStatus } from './public/inspector.mjs';

test('native latest_summary is shown when task.result is null', () => {
  assert.equal(handoff({task:{result:null}, latest_summary:'Worker delivered a report.'}), 'Worker delivered a report.');
  assert.equal(handoff({task:{result:'Stored result'}, latest_summary:'other'}), 'Stored result');
});
test('newest run chosen by real start time, independent of CLI order', () => {
  const runs = [{id:3,started_at:300},{id:1,started_at:100},{id:2,started_at:200}];
  assert.equal(latestRun(runs).id, 3);
  assert.equal(latestRun([]), null);
});
test('worker status is not presence, handles outcomes explicitly', () => {
  assert.equal(runStatus({status:'running',profile:'scout'}), 'Run in progress');
  assert.equal(runStatus({status:'done',outcome:'completed'}), 'Completed');
  assert.equal(runStatus({status:'blocked',outcome:'crashed'}), 'Crashed');
  assert.equal(runStatus(null), 'No worker run recorded');
});
