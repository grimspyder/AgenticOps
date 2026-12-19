import test from 'node:test';
import assert from 'node:assert/strict';
import {filterTasks,managementActions,nextAction,pullLinks} from './public/workflow.mjs';
import {manageTask} from './manage-task.mjs';
const detail=(status,props={})=>({task:{id:'t_deadbeef',status},...props});
test('search is accent tolerant and combines stage, assignee and brief',()=>{
 const data=[{title:'Café setup',body:'check login',status:'ready',assignee:'scout'},{title:'Cafe setup',status:'done'},{title:'Cafe setup',status:'archived'}];
 assert.deepEqual(filterTasks(data,'cafe scout','upcoming'),[data[0]]);
 assert.deepEqual(filterTasks(data,'cafe','done'),[data[1]]);
});
test('links only explicit HTTPS GitHub pull request URLs from result text',()=>{
 assert.deepEqual(pullLinks('PR: https://github.com/x/y/pull/42. https://evil.tld/pull/8 https://github.com/x/y/issues/42'),['https://github.com/x/y/pull/42']);
});
test('shows no mutating actions for live work, and protects dependency parents',()=>{
 for(const d of [detail('running'),detail('review'),detail('ready',{runs:[{status:'running'}]})]) assert.deepEqual(managementActions(d),[]);
 assert.ok(!managementActions(detail('ready',{children:['t_abcd1234']})).includes('archive'));
 assert.match(nextAction({status:'blocked'}),/fix the cause/);
});
test('task action commands preserve native status guards, never force or reclaim',()=>{
 assert.deepEqual(manageTask(detail('blocked'),{op:'resume',reason:'Has access'}),['unblock','--reason=Has access','t_deadbeef']);
 assert.deepEqual(manageTask(detail('ready'),{op:'assign',profile:'none'}),['reassign','t_deadbeef','none']);
 assert.throws(()=>manageTask(detail('running'),{op:'assign',profile:'scout'}),{status:409});
 assert.throws(()=>manageTask(detail('ready'),{op:'assign',profile:'--reclaim'}),{status:400});
});
