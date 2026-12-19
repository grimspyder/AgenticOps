import test from 'node:test';
import assert from 'node:assert/strict';
import { taskOptions } from './task-options.mjs';

import { resolve } from 'node:path';
const repo = resolve('GitHub Repos', 'AgenticOps');
const git = async path => path === repo;
const parent = 't_12345678';
const board = { default_workdir:repo };

test('legacy requests explicitly use scratch without inheriting a project', async () => {
  assert.deepEqual(await taskOptions({}, board, git), ['--workspace=scratch']);
});
test('worktree only uses the native board path and accepts a dependency', async () => {
  assert.deepEqual(await taskOptions({workspace:'worktree', parent}, board, git),
    [`--workspace=worktree:${repo}`, `--parent=${parent}`]);
});
test('rejects missing and non-Git workdirs and browser-supplied paths', async () => {
  for (const [data, info] of [[{workspace:'worktree'}, {}],[{workspace:'worktree'}, {default_workdir:'C:/Users/yocom'}], [{workspace:'worktree:C:/elsewhere'}, board]]) {
    await assert.rejects(taskOptions(data, info, git), {status:data.workspace === 'worktree' ? 409 : 400});
  }
});
test('rejects malformed dependency ids before reaching the CLI', async () => {
  await assert.rejects(taskOptions({parent:'--other'}, board, git), {status:400});
});
