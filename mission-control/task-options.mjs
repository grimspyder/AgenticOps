import { isAbsolute } from 'node:path';

const fail = (message, status = 400) => { throw Object.assign(new Error(message), {status}); };
export const isTaskId = value => typeof value === 'string' && /^t_[a-f0-9]{8,64}$/.test(value);

export async function taskOptions(data, board, git) {
  const workspace = data.workspace ?? 'scratch';
  const parent = data.parent ?? '';
  if (parent !== '' && !isTaskId(parent)) fail('Choose a valid dependency task.');
  if (workspace !== 'worktree' && workspace !== 'scratch') fail('Choose scratch or a board Git worktree.');
  const path = board.default_workdir;
  if (workspace === 'worktree' && !(typeof path === 'string' && isAbsolute(path) && await git(path))) {
    fail('This board needs a valid Git repository configured in Hermes before creating worktree tasks.', 409);
  }
  return [`--workspace=${workspace === 'worktree' ? `worktree:${path}` : 'scratch'}`, ...(parent ? [`--parent=${parent}`] : [])];
}
