import test from 'node:test';
import assert from 'node:assert/strict';
import { githubRepo, projectInput, localCheckout, createProject } from './projects.mjs';

test('local checkout trims quotes, preserves spaces, and does not create on validation failure', async () => {
  const path='C:/GitHub Repos/My Project';
  assert.equal(await localCheckout(` "${path}" `, async value => {assert.equal(value,path);return value;}),path);
  await assert.rejects(localCheckout('C:/wrong',async()=>null),{status:400});
  await assert.rejects(createProject({kind:'local',name:'Local',localPath:'bad'}, {list:async()=>[],validateLocal:value=>localCheckout(value,async()=>null),create:async()=>assert.fail('Should not create')}),{status:400});
});

test('accepts GitHub links and owner/repo; rejects other hosts and extra URL parts', () => {
  for (const input of ['  OpenAI/whisper  ', 'https://github.com/OpenAI/whisper.git/', 'github.com/OpenAI/whisper']) assert.equal(githubRepo(input).url, 'https://github.com/OpenAI/whisper.git');
  for (const input of ['https://github.com.evil/x/y','https://a@github.com/o/r','file:///x/y','https://github.com/o/r/issues','o/..','o/.','https://github.com/o/r?x=1','o/r%23','-o/r']) assert.throws(() => githubRepo(input), {status:400});
});
test('derives names and slugs without asking for CLI identifiers', () => {
  assert.deepEqual(projectInput({kind:'blank', name:' Café Board ', description:' What next? '}), {name:'Café Board', slug:'cafe-board', description:'What next?', repo:null});
  assert.equal(projectInput({kind:'github', repo:'acme/cool_app'}).name, 'cool_app');
  assert.throws(() => projectInput({kind:'blank', name:'   '}), {status:400});
});
test('does not clone on duplicate and does not create a board when cloning fails', async () => {
  const data = {kind:'github', repo:'acme/repo'};
  let calls=[];
  const fn = {list:async()=>[{slug:'repo'}], clone:async()=>{calls.push('clone');throw Error('clone failed');}, create:async()=>calls.push('create')};
  await assert.rejects(createProject(data, fn), {status:409});
  assert.deepEqual(calls, []);
  fn.list = async()=>[];
  await assert.rejects(createProject(data, fn), /clone failed/);
  assert.deepEqual(calls, ['clone']);
});
test('uses the cloned path for native board creation and returns the readback', async () => {
  const record = {slug:'repo',default_workdir:'/managed/repo'};
  let current=[];
  const actual = await createProject({kind:'github',repo:'acme/repo'}, {list:async()=>current, clone:async()=>record.default_workdir, create:async(p,path)=>{assert.equal(path,record.default_workdir);assert.equal(p.slug,record.slug);current=[record];}});
  assert.equal(actual,record);
});
