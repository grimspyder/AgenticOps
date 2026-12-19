import test from 'node:test';
import assert from 'node:assert/strict';
import { actions, revision, command } from './public/review.mjs';
const state=(status, assignee=null, implementer=null)=>({task:{id:'t_12345678',status,assignee}, latest_summary:'Build and tests passed.', events:status==='review'?[{kind:'review_requested',run_id:4,created_at:42,payload:{implementer}}]:[]});

test('operator controls respect native states and implementer routing',()=>{
  assert.deepEqual(actions(state('ready')), ['submit']);
  assert.deepEqual(actions(state('ready','codewright')), ['validator']);
  assert.deepEqual(actions(state('ready','validator')), []);
  assert.deepEqual(actions(state('review')), ['approve','changes']);
  assert.deepEqual(actions(state('review','validator','codewright')), ['approve','changes']);
  assert.deepEqual(actions(state('review','validator')), ['approve']);
  for(const s of ['running','done','blocked','todo']) assert.deepEqual(actions(state(s,'codewright')), []);
});
test('approvals preserve original evidence and do not force worker completion',()=>{
 const s=state('review');
 const args=command(s,'approve','Independently passed.',revision(s));
 assert.equal(args[0],'complete'); assert.equal(args.includes('--force'),false);
 assert.ok(args[1].includes('Independently passed.')); assert.ok(args[1].includes('Build and tests passed.'));
});
test('requires fresh revision and nonempty notes; uses reopen-review for waiting review',()=>{
 const s=state('review');
 assert.throws(()=>command(s,'approve','OK',revision(state('ready'))),{status:409});
 assert.throws(()=>command(s,'changes','  ',revision(s)),{status:400});
 assert.deepEqual(command(s,'changes','Add tests',revision(s)),['reopen-review','--reason=Add tests','t_12345678']);
 const ready=state('ready','codewright');
 assert.deepEqual(command(ready,'validator','Tests passed',revision(ready)),['request-review','--summary=Tests passed','--reviewer=validator','t_12345678']);
});
