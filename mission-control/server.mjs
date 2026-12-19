import { createServer } from 'node:http';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { readFile, realpath, mkdir, mkdtemp, rm } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { createProject, githubRepo, localCheckout } from './projects.mjs';
import { manageTask } from './manage-task.mjs';
import { goalSettings } from './settings.mjs';
import { isAbsolute } from 'node:path';
import { summarize } from './public/model.mjs';
import { taskOptions } from './task-options.mjs';
import { command as reviewCommand } from './public/review.mjs';

async function isGitRoot(path) {
  try {
    const {stdout} = await run('git', ['-C', path, 'rev-parse', '--show-toplevel'], {windowsHide:true, timeout:5000});
    const [configured, root] = await Promise.all([realpath(path), realpath(stdout.trim())]);
    return configured === root;
  } catch { return false; }
}

const run = promisify(execFile);
const executable = process.env.AGENTICOPS_HERMES || (process.platform === 'win32' ? 'hermes.exe' : 'hermes');
const port = Number(process.env.PORT || 3033);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid PORT');
const host = `127.0.0.1:${port}`;
const origin = `http://${host}`;
const profiles = ['default', 'codewright', 'scout', 'validator'];
const assets = { '/': ['index.html', 'text/html'], '/app.mjs': ['app.mjs', 'text/javascript'], '/model.mjs': ['model.mjs', 'text/javascript'], '/inspector.mjs': ['inspector.mjs', 'text/javascript'], '/review.mjs': ['review.mjs', 'text/javascript'], '/style.css': ['style.css', 'text/css'], '/inspector.css': ['inspector.css', 'text/css'], '/forecast.css': ['forecast.css', 'text/css'], '/workflow.css': ['workflow.css', 'text/css'], '/workflow.mjs': ['workflow.mjs', 'text/javascript'], '/project-settings.mjs': ['project-settings.mjs', 'text/javascript'], '/task-controls.mjs': ['task-controls.mjs', 'text/javascript'] };
const slug = /^[a-z0-9][a-z0-9_-]{0,63}$/;
const taskId = /^t_[a-f0-9]{8,64}$/;
const pending = new Map();
const reviewWrites = new Set();
const cliEnv = {...process.env, PYTHONUTF8:'1', PYTHONIOENCODING:'utf-8'};
delete cliEnv.HERMES_KANBAN_TASK;
delete cliEnv.HERMES_KANBAN_RUN_ID;
let inFlight = 0;
async function cli(args, json = true) {
  if (inFlight >= 8) throw Object.assign(new Error('Hermes is busy. Try again shortly.'), { status: 503 });
  inFlight++;
  try {
    const { stdout } = await run(executable, ['-p', 'default', 'kanban', ...args], { windowsHide: true, timeout: 25000, maxBuffer: 12 * 1024 * 1024,
      env: cliEnv });
    return json ? JSON.parse(stdout) : stdout.trim();
  } catch (err) {
    const message = err.code === 'ENOENT' ? 'Hermes CLI not found. Set AGENTICOPS_HERMES to the Hermes executable.' :
      err.killed ? 'Hermes did not respond in time.' : 'Hermes did not complete the command. Check the native board and try again.';
    console.error('Hermes CLI failure:', args.filter(x => ['boards','list','show','assignees','create','comment','assign'].includes(x)).join(' '), err.code || err.name);
    throw Object.assign(new Error(message), { status: 502 });
  } finally { inFlight--; }
}
const boardList = async () => (await cli(['boards','list','--json'])).map(({slug, name, description, total, default_workdir,created_at}) => ({slug,name,description,total,default_workdir,created_at}));
function requireValue(ok, message, status = 400) { if (!ok) throw Object.assign(new Error(message), {status}); }
function coalesce(key, load) {
  if (pending.has(key)) return pending.get(key);
  const work = load().finally(() => pending.delete(key));
  pending.set(key, work); return work;
}
let boardCache;
async function boards(force = false) {
  if (!force && boardCache && Date.now() - boardCache.at < 12000) return boardCache.data;
  return coalesce('boards', async () => {
    const data = await boardList(); boardCache = {at: Date.now(), data}; return data;
  });
}
async function body(req) {
  requireValue(req.headers['content-type']?.split(';')[0] === 'application/json', 'Expected JSON.', 415);
  const chunks = []; let bytes = 0;
  for await (const c of req) {
    bytes += c.length;
    if (bytes > 24576) { req.resume(); throw Object.assign(new Error('Request too large.'), {status:413}); }
    chunks.push(c);
  }
  let data;
  try { data = JSON.parse(Buffer.concat(chunks).toString()); } catch { requireValue(false, 'Invalid JSON.'); }
  requireValue(data && typeof data === 'object' && !Array.isArray(data), 'Expected an object.');
  return data;
}
function text(value, max, label, optional = false) {
  if (optional && value == null) return '';
  requireValue(typeof value === 'string' && value.length <= max && !value.includes('\0') && (optional || value.trim()), `Invalid ${label} (up to ${max} characters).`);
  return value.trim();
}
const repositoryRoot = resolve(process.env.AGENTICOPS_REPOS_DIR || join(homedir(), '.agenticops', 'repositories'));
const goals = goalSettings(resolve(process.env.AGENTICOPS_SETTINGS_DIR || join(homedir(), '.agenticops','project-settings')));
const projectWrites = new Set();
let creatingProject = false;
const gitEnv = {...process.env,GIT_TERMINAL_PROMPT:'0',GCM_INTERACTIVE:'never',GIT_ALLOW_PROTOCOL:'https'};
let checkingRepo = false;
async function checkRepository(input) {
  const {url} = githubRepo(input);
  requireValue(!checkingRepo,'A GitHub check is already running.',409);
  checkingRepo = true;
  try { await run('git',['ls-remote','--',url,'HEAD'], {windowsHide:true,timeout:20000,maxBuffer:1024*1024,env:gitEnv}); }
  catch(err) { requireValue(false,err.code==='ENOENT'?'Install Git on this PC, then restart AgenticOps.':'Git could not read this repository. Check the URL and connection. For private repos, sign in through your local Git credential helper, then retry.',502); }
  finally {checkingRepo=false;}
}
function localPathAllowed(path) {
  return isAbsolute(path) && (process.platform!=='win32' || /^[a-z]:[/\\]/i.test(path));
}
async function verifyCheckout(input) {
  return localCheckout(input,async path=>{
    if(!localPathAllowed(path) || !await isGitRoot(path)) return null;
    const resolved=await realpath(path);
    return localPathAllowed(resolved) ? resolved : null;
  });
}
async function clearBoardCache(){await pending.get('boards')?.catch(()=>{});boardCache=undefined;}

async function cloneRepository(url, projectSlug) {
  let directory;
  try {
    await mkdir(repositoryRoot,{recursive:true});
    directory = await mkdtemp(join(repositoryRoot,`${projectSlug}-`));
  } catch { requireValue(false,'Could not create the local checkout folder. Check write access to the AgenticOps repositories folder.',502); }
  const checkout = join(directory,'checkout');
  try {
    await run('git',['-c','core.hooksPath=/dev/null','clone','--template=','--no-recurse-submodules','--',url,checkout],{
      windowsHide:true, timeout:120000, maxBuffer:1024*1024,
      env:gitEnv,
    });
    return checkout;
  } catch (err) {
    await rm(directory,{recursive:true,force:true}).catch(() => {});
    requireValue(false,err.code==='ENOENT' ? 'Git is not installed or not on PATH.' : err.killed ? 'The repository download timed out. Try again or check your connection.' : 'Could not download the repository. Check the address and your connection. For private repositories, Git on this PC must already have access.',502);
  }
}
const server = createServer(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Content-Security-Policy', "default-src 'self'; frame-ancestors 'self'; base-uri 'none'; form-action 'self'");
  function send(status, data, type = 'application/json') {
    res.writeHead(status, {'Content-Type': `${type}; charset=utf-8`});
    res.end(type === 'application/json' ? JSON.stringify(data) : data);
  }
  try {
    requireValue(req.headers.host === host, 'Open the configured local URL.', 403);
    const url = new URL(req.url, origin);
    const path = url.pathname;
    if (req.method === 'GET' && Object.hasOwn(assets, path)) {
      const [file, type] = assets[path]; return send(200, await readFile(new URL(`./public/${file}`, import.meta.url)), type);
    }
    if (req.method === 'GET' && path === '/api/health') return send(200, {status:'ok'});
    if (req.method === 'GET' && path === '/api/boards') return send(200, await boards(url.searchParams.get('refresh') === '1'));
    if (req.method === 'POST') {
      requireValue(req.headers['x-agenticops'] === 'local' && (!req.headers.origin || req.headers.origin === origin) && req.headers['sec-fetch-site'] !== 'cross-site', 'Cross-origin writes are not allowed.', 403);
    }
    if (req.method === 'POST' && path === '/api/repository-check') {
      const data = await body(req); await checkRepository(data.repo); return send(200,{ok:true});
    }
    const configMatch = path.match(/^\/api\/boards\/([^/]+)\/(settings|profiles)$/);
    if (configMatch) {
      const [,board, resource] = configMatch;
      requireValue(slug.test(board),'Invalid project.');
      const info = (await boards(resource==='settings')).find(x=>x.slug===board);
      requireValue(info,'Project not found.',404);
      const prefix = ['--board',board];
      if (resource==='profiles' && req.method==='GET') {
        const records=await cli([...prefix,'assignees','--json']);
        return send(200,records.filter(x=>x.on_disk).map(({name})=>name));
      }
      if (resource==='settings' && req.method==='GET') return send(200,{...info,goal:await goals.read(info)});
      if (resource==='settings' && req.method==='POST') {
        const data=await body(req);
        requireValue(!projectWrites.has(board),'This project is already being updated.',409);
        projectWrites.add(board);
        try {
          let expectedWorkspace;
          if(data.op==='details') {
            const name=text(data.name,100,'project name'), goal=text(data.goal,300,'project goal',true);
            if(name!==info.name) await cli(['boards','rename','--',board,name],false);
            const renamed=(await boardList()).find(b=>b.slug===board);
            requireValue(renamed?.name===name,'Hermes did not confirm the project name. Reload settings and try again.',502);
            if(goal!==await goals.read(renamed)) await goals.save(renamed,goal);
          } else if (data.op==='workspace' || data.op==='archive') {
            const checkIdle=async()=>requireValue(!(await cli([...prefix,'list','--json'])).some(t=>t.status==='running'||t.status==='review'||(t.assignee&&['ready','todo','scheduled'].includes(t.status))),'Finish or unassign outstanding agent work before changing the workspace or archiving.',409);
            await checkIdle();
            if(data.op==='archive') {
              requireValue(board!=='default','The Default project cannot be archived.',409);
              requireValue(data.confirm===info.name,'Type the project name to confirm.');
              await cli(['boards','rm','--',board],false);
              await clearBoardCache();
              requireValue(!(await boardList()).some(b=>b.slug===board),'Hermes did not archive the project. Refresh before retrying.',502);
              return send(200,{archived:true});
            }
            requireValue(['blank','github','local'].includes(data.kind),'Choose a repository source.');
            const checkout=data.kind==='local' ? await verifyCheckout(data.localPath) : data.kind==='github' ? await cloneRepository(githubRepo(data.repo).url,board) : null;
            await checkIdle();
            expectedWorkspace=checkout;
            // The installed CLI passes an omitted argument as None (leave unchanged); empty clears it.
            await cli(['boards','set-default-workdir','--',board,checkout ?? ''],false);
          } else requireValue(false,'Choose a project action.');
          await clearBoardCache();
          const updated=(await boards(true)).find(b=>b.slug===board);
          requireValue(updated,'Project not found after update.',404);
          requireValue(data.op!=='workspace'||(updated.default_workdir||null)===expectedWorkspace,'Hermes did not confirm the repository change. Reload settings and try again.',502);
          return send(200,{...updated,goal:await goals.read(updated)});
        } finally {projectWrites.delete(board);}
      }
    }
    if (req.method === 'POST' && path === '/api/boards') {
      const data = await body(req);
      requireValue(!creatingProject,'A project is already being added. Wait for it to finish.',409);
      creatingProject = true;
      try {
        const board = await createProject(data,{
          list:boardList, clone:cloneRepository, validateLocal:verifyCheckout,
          create:({name,slug,description},checkout) => cli(['boards','create',`--name=${name}`,
            `--description=${description}`,...(checkout ? [`--default-workdir=${checkout}`] : []),'--',slug],false),
        });
        await pending.get('boards')?.catch(()=>{});
        boardCache = undefined;
        return send(201,board);
      } finally { creatingProject = false; }
    }
    const match = path.match(/^\/api\/boards\/([^/]+)(?:\/tasks(?:\/([^/]+)(?:\/(comment|assign|log|review|manage))?)?)?$/);
    if (!match) return send(404, {error:'Not found.'});
    const [, board, id, action] = match;
    requireValue(slug.test(board) && (!id || taskId.test(id)), 'Invalid board or task identifier.');
    const info = (await boards()).find(b => b.slug === board);
    requireValue(info, 'Board not found.', 404);
    const prefix = ['--board', board];
    if (req.method === 'GET' && !id && !path.endsWith('/tasks')) {
      const data = await coalesce(`snapshot:${board}`, async () => {
        const tasks = await cli([...prefix, 'list', '--json']);
        const { counts, total, remaining, percent, forecast } = summarize(tasks);
        return { board:{...info,goal:await goals.read(info)}, tasks, counts, total, remaining, percent, forecast, syncedAt:Date.now() };
      });
      return send(200, data);
    }
    if (req.method === 'GET' && id && !action) return send(200, await coalesce(`task:${board}:${id}`, () => cli([...prefix, 'show', id, '--json'])));
    if (req.method === 'GET' && id && action === 'log') {
      const detail = await cli([...prefix, 'show', id, '--json']);
      if (!detail.runs?.length) return send(200, {available:false, output:'No worker run has been recorded for this task yet.', syncedAt:Date.now()});
      const output = await coalesce(`log:${board}:${id}`, () => cli([...prefix, 'log', id, '--tail', '12000'], false));
      return send(200, {available:!!output, output:output || 'No worker output is available yet.', syncedAt:Date.now()});
    }
    if (req.method === 'POST' && !id && path.endsWith('/tasks')) {
      const data = await body(req);
      const title = text(data.title, 140, 'task title');
      const notes = text(data.notes, 6000, 'brief', true);
      const key = text(data.key, 64, 'request ID');
      requireValue(/^[a-f0-9-]{36}$/.test(key), 'Invalid request ID.');
      const currentBoard = (await boards(true)).find(b => b.slug === board);
      requireValue(currentBoard, 'Board not found.', 404);
      const options = await taskOptions(data, currentBoard, isGitRoot);
      if (data.parent) {
        const tasks = await cli([...prefix, 'list', '--json']);
        requireValue(tasks.some(t => t.id === data.parent && t.status !== 'archived'), 'Dependency is not available on this board.', 409);
      }
      const result = await cli([...prefix, 'create', '--json', ...options, `--body=${notes}`, `--idempotency-key=agenticops-${key}`, '--', title]);
      return send(201, result);
    }
    if (req.method === 'POST' && id && action === 'manage') {
      const data = await body(req), key = `${board}:${id}`;
      requireValue(!reviewWrites.has(key),'Another action is already in progress for this task.',409);
      reviewWrites.add(key);
      try {
        if(data.op==='assign' && data.profile!=='none') {
          const known=await cli([...prefix,'assignees','--json']);
          requireValue(known.some(x=>x.name===data.profile && x.on_disk),'This worker is not installed in Hermes.',409);
        }
        const current=await cli([...prefix,'show',id,'--json']);
        if(data.op==='edit') requireValue(current.task.title===data.previousTitle && (current.task.body||'')===data.previousNotes,'This task was edited since you opened it. Refresh first.',409);
        await cli([...prefix,...manageTask(current,data)],false);
        return send(200,await cli([...prefix,'show',id,'--json']));
      } finally {reviewWrites.delete(key);}
    }
    if (req.method === 'POST' && id && action === 'review') {
      const data = await body(req);
      const key = `${board}:${id}`;
      requireValue(!reviewWrites.has(key), 'A review action is already in progress.', 409);
      reviewWrites.add(key);
      try {
        if (data.action === 'validator') {
          const known = await cli([...prefix,'assignees','--json']);
          requireValue(known.some(x => x.name === 'validator' && x.on_disk), 'Validator is not installed.', 409);
        }
        const current = await cli([...prefix,'show',id,'--json']);
        const args = reviewCommand(current, data.action, data.note, data.revision);
        await cli([...prefix,...args], false);
        const updated = await cli([...prefix,'show',id,'--json']);
        return send(200, updated);
      } finally { reviewWrites.delete(key); }
    }
    if (req.method === 'POST' && id && ['comment','assign'].includes(action)) {
      const data = await body(req);
      if (action === 'comment') await cli([...prefix, 'comment', '--author', 'operator', '--', id, text(data.text, 2400, 'comment')], false);
      else {
        const name = data.profile;
        requireValue(profiles.includes(name), 'Select a worker profile.');
        const {task} = await cli([...prefix, 'show', id, '--json']);
        requireValue(['ready','todo'].includes(task.status) && !task.assignee, 'Only unassigned queued tasks can be assigned here.', 409);
        const known = await cli([...prefix,'assignees','--json']);
        requireValue(known.some(x => x.name === name && x.on_disk), 'That Hermes profile is not installed.', 409);
        await cli([...prefix, 'assign', id, name], false);
      }
      return send(200, {ok:true});
    }
    return send(404, {error:'Not found.'});
  } catch (e) {
    if (!e.status) console.error(e.name);
    if (!res.headersSent && !res.destroyed) send(e.status || 500, {error:e.status ? e.message : 'Unexpected server error.'});
  }
});
server.listen(port, '127.0.0.1', () => console.log(`AgenticOps Mission Control — ${origin}`));
