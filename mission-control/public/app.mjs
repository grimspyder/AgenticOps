import { summarize, lanes } from '/model.mjs';
import { handoff, latestRun, runStatus } from '/inspector.mjs';
import { actions as reviewActions, revision as reviewRevision } from '/review.mjs';
const $ = (s, root = document) => root.querySelector(s);
const escape = x => String(x ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const label = x => ({triage:'Triage',todo:'Waiting on dependencies',ready:'Ready',scheduled:'Scheduled',running:'In flight',review:'In review',blocked:'Blocked',done:'Delivered'}[x] || x);
const roster = [['default','FX','Felix','Coordinator'],['codewright','CW','CodeWright','Engineering'],['scout','SC','Scout','Research'],['validator','VA','Validator','Verification']];
let preferredProject;
try { preferredProject=localStorage.getItem('agenticops.project'); } catch {}
const state = {board:preferredProject || null, boards:[], tasks:[], selected:null, snapshot:null, loading:false, revision:0, timer:null, key:crypto.randomUUID(), logTimer:null, logLoading:false};
const date = seconds => new Intl.DateTimeFormat(undefined,{month:'short',day:'numeric',year:'numeric'}).format(new Date(seconds * 1000));
function relative(seconds) {
  if (!seconds) return 'Time unavailable';
  const delta = Math.max(0,Math.floor(Date.now()/1000 - seconds));
  if (delta < 60) return 'just now'; if (delta < 3600) return `${Math.floor(delta/60)}m ago`; if (delta < 86400) return `${Math.floor(delta/3600)}h ago`; return `${Math.floor(delta/86400)}d ago`;
}
async function api(path, options = {}) {
  const response = await fetch(path, {...options, cache:'no-store', headers:{ ...(options.body ? {'Content-Type':'application/json','X-AgenticOps':'local'} : {}), ...(options.headers||{}) }});
  let json; try { json = await response.json(); } catch { throw new Error('The server returned an unreadable response.'); }
  if (!response.ok) throw new Error(json.error || 'Request failed.'); return json;
}
function sync(text, error = false) { $('#sync').dataset.state = error ? 'error' : 'ok'; $('#sync-text').textContent = text; }
function notice(text) { $('#notice').hidden = !text; $('#notice').textContent = text || ''; }
function optionHTML() { return state.boards.map(b => `<option value="${escape(b.slug)}" ${b.slug === state.board ? 'selected' : ''}>${escape(b.name || b.slug)}</option>`).join(''); }
function renderForecast(f, remaining) {
  const labels = {
    empty:['No scope yet','Add tasks to start tracking delivery.'],
    complete:['Scope delivered','Every task in the current scope is done.'],
    blocked:['Paused · blocked work','Resolve blocked tasks before relying on a finish date.'],
    stalled:['Paused · no recent delivery','Nothing was delivered in the last seven days. The older pace may no longer apply.'],
    'scope-growing':['Paused · scope not shrinking','In the last 14 days, new work matched or outpaced deliveries. Cut or freeze scope to make a finish date useful.'],
    learning:['Not enough history',`${f.sample} delivered in ${f.activeWeeks} of the last 4 weeks. Need at least 5 deliveries across 2 weeks.`],
  };
  const copy = f.state==='estimated' ? [`${date(f.early)} – ${date(f.late)}`,`Current scope only · ${remaining} left · based on ${f.sample} recent deliveries.`] : labels[f.state];
  [$('#forecast').textContent,$('#forecast-note').textContent] = copy;
  $('#forecast').dataset.state = f.state;
  $('#forecast-pace').textContent = f.rate ? `Modeled pace: ${f.rate.slow.toFixed(1)}–${f.rate.fast.toFixed(1)} tasks per week.${f.scheduleFloor ? ` The window also respects a task scheduled for ${date(f.scheduleFloor)}.` : ''}` : '';
  $('#scope-note').textContent = `${f.recent.added} added · ${f.recent.delivered} delivered in the last 14 days`;
  const max = Math.max(1,...f.activity.flatMap(b=>[b.added,b.delivered]));
  $('#history-weeks').innerHTML = f.activity.map(({added,delivered},i) => {
    const height = n => n ? Math.max(2,Math.round(n/max*45)) : 0;
    const a = height(added), d = height(delivered);
    return `<li><span class="micro">${['22–28 days ago','15–21 days ago','8–14 days ago','Last 7 days'][i]}</span><div class="history-pair"><svg viewBox="0 0 46 50" aria-hidden="true" preserveAspectRatio="xMidYMax meet"><path d="M0 49 H46" class="history-base"/><rect x="4" y="${49-a}" width="16" height="${a}" rx="2" class="bar-added"/><rect x="26" y="${49-d}" width="16" height="${d}" rx="2" class="bar-done"/></svg><small>${added} added<br>${delivered} delivered</small></div></li>`;
  }).join('');
}
function render(snapshot) {
  state.snapshot = snapshot; state.tasks = snapshot.tasks;
  $('#new-task').disabled = false;
  const {groups,counts,total,remaining,percent,forecast} = summarize(state.tasks, snapshot.syncedAt / 1000);
  document.title = `${snapshot.board.name} — AgenticOps`;
  $('#mission').textContent = snapshot.board.name;
  $('#direction').textContent = snapshot.board.description || 'A shared view of your project’s work, direction and delivery.';
  $('#summary').textContent = !total ? 'No work has been added to this board yet.' : `${counts.running} IN FLIGHT   /   ${counts.review} IN REVIEW   /   ${counts.blocked} BLOCKED`;
  $('#percent').textContent = `${percent}%`; $('#progress').value = percent;
  $('#scope').textContent = `${counts.done} delivered of ${total} current tasks · ${remaining} remaining`;
  renderForecast(forecast, remaining);
  let attention = [...groups.blocked,...groups.review,...groups.running,...groups.upcoming].slice(0,2);
  $('#focus').innerHTML = attention.length ? attention.map(t => `<button class="focus-button" data-task="${escape(t.id)}"><span class="micro">${escape(label(t.status).toUpperCase())}</span><strong>${escape(t.title)} →</strong></button>`).join('') : `<p>${total ? 'All current work is delivered.' : 'Create a task to define the next outcome.'}</p>`;
  $('#lanes').innerHTML = lanes.map(([key,title]) => `<section class="lane" aria-label="${title}"><h3><span class="status-dot tone-${key}"></span>${title}<b>${groups[key].length}</b></h3>${groups[key].length ? groups[key].map(t => `<button class="card" data-task="${escape(t.id)}"><span class="micro">${escape(label(t.status))}</span><strong>${escape(t.title)}</strong><span class="micro">${escape(t.assignee || 'Unassigned')}</span></button>`).join('') : '<p class="empty">Nothing here</p>'}</section>`).join('');
  $('#crew').innerHTML = roster.map(([id, initials, name, role]) => { const running = state.tasks.filter(t => t.assignee === id && t.status === 'running'); const review = state.tasks.filter(t => t.assignee === id && t.status === 'review'); const blocked = state.tasks.filter(t => t.assignee === id && t.status === 'blocked'); const activity = running[0] ? `In flight: ${running[0].title}` : blocked[0] ? `Blocked: ${blocked[0].title}` : review[0] ? `In review: ${review[0].title}` : 'No active task on this board'; return `<article class="crew-card"><div><span class="monogram">${initials}</span><span><strong>${name}</strong><br><span class="micro">${role}</span></span></div><p class="micro">${escape(activity)}</p></article>`; }).join('');
}
async function loadBoards(force = false) {
  state.boards = await api(`/api/boards${force ? '?refresh=1' : ''}`);
  if (!state.boards.length) { $('#boards').innerHTML = '<option>No projects yet</option>'; $('#boards').disabled=true; $('#direction').textContent = 'Select Add project to get started.'; sync('No projects found'); return; }
  const next = state.boards.some(b=>b.slug===state.board) ? state.board : state.boards.find(b=>b.slug==='agenticops')?.slug || state.boards[0].slug;
  if (next!==state.board) selectProject(next);
  $('#boards').innerHTML = optionHTML(); $('#boards').disabled = false;
  await load();
}
async function load() {
  if (!state.board || state.loading) return;
  const board = state.board, revision = ++state.revision; state.loading = true;
  try { const data = await api(`/api/boards/${encodeURIComponent(board)}`); if (state.board !== board || revision !== state.revision) return; render(data); notice(''); sync(`LIVE BOARD · synced ${new Date(data.syncedAt).toLocaleTimeString([], {hour:'numeric',minute:'2-digit',second:'2-digit'})} · refreshes every 30s`); }
  catch(e){ if(state.board===board) { notice(`Could not refresh: ${e.message} ${state.snapshot ? 'Showing the last successful snapshot.' : ''}`); sync('Disconnected · board data may be stale',true); } }
  finally { state.loading = false; if(state.board!==board) load(); }
}
const reviewLabels = {submit:'Queue human review', validator:'Send to Validator', approve:'Approve & deliver', changes:'Request changes'};
const reviewConfirm = {validator:'Send to Validator? Hermes may start a review run immediately.', approve:'Approve this task and mark it delivered?', changes:'Return this task for changes? Assigned work may resume immediately.'};
function reviewHTML(d) {
  const allowed = reviewActions(d);
  const claim = d.events?.findLast(e=>e.kind==='claimed');
  if (!allowed.length) return d.task.status==='running' && claim?.payload?.source_status==='review'
    ? '<div class="task-section review-panel"><h3>Review in progress</h3><p>Hermes has assigned this review to an active worker. Its claim cannot be overridden here.</p></div>' : '';
  const reviewing = d.task.status === 'review';
  const hint = reviewing ? 'Check the handoff and record your verdict. Approval marks this task delivered.'
    : allowed.includes('validator') ? 'Send evidence to Validator. Hermes may start an automated review immediately.'
    : 'Add your verification evidence, then queue this task for manual review.';
  return `<section class="task-section review-panel" aria-labelledby="review-title"><h3 id="review-title">${reviewing ? 'Review decision' : 'Review handoff'}</h3><p>${hint}</p><form id="review-form" data-revision="${escape(reviewRevision(d))}"><label for="review-note">${reviewing ? 'Decision note' : 'Verification evidence'}</label><textarea id="review-note" name="note" rows="3" maxlength="1800" required placeholder="${reviewing ? 'What passed, or what needs to change?' : 'What was delivered, and how was it checked?'}"></textarea><div class="review-buttons">${allowed.map(a=>`<button type="submit" name="action" value="${a}"${a==='changes'?'':' class="primary"'}>${reviewLabels[a]}</button>`).join('')}</div><p class="error" id="review-error" role="alert" hidden></p></form></section>`;
}
function detailHTML(d) {
  const t=d.task, comments = d.comments || [], events = d.events || [], runs = d.runs || [];
  const orderedRuns = [...runs].sort((a,b)=>(b.started_at || 0)-(a.started_at || 0) || (b.id || 0)-(a.id || 0));
  const run = latestRun(runs);
  const summary = handoff(d);
  const heartbeat = [...events].reverse().find(e=>e.kind === 'heartbeat');
  const runList = orderedRuns.slice(0,4).map(r=>`<li><p>${escape(runStatus(r))} · ${escape(r.profile || 'No worker profile')}</p><span class="micro">${r.started_at ? `Started ${relative(r.started_at)}` : 'Start time unavailable'}${r.ended_at ? ` · ended ${relative(r.ended_at)}` : ''}</span>${r.error ? `<p class="error">${escape(r.error)}</p>`:''}</li>`).join('');
  const runPanel = `<div class="task-section"><div class="inspector-bar"><h3>Worker run</h3><button type="button" id="refresh-task">Refresh details</button></div><p><strong>${escape(runStatus(run))}</strong>${run?.profile ? ` · ${escape(run.profile)}` : ''}</p><p class="micro">${heartbeat ? `Last recorded heartbeat ${relative(heartbeat.created_at)} · ` : ''}Status is recorded by Hermes, not a live presence guarantee.</p>${runList ? `<ul class="timeline">${runList}</ul>`:''}<details id="worker-output"><summary>Worker output</summary><p class="micro">Last 12 KB from the native worker log. Output can contain private information.</p><p class="micro" id="log-status">Open to load output.</p><pre id="log-output"></pre><button type="button" id="refresh-log">Refresh output</button></details></div>`;
  const parentList = (d.parents || []).map(x => {
    const known = state.tasks.find(t => t.id === (x.id || x));
    return `<li>${escape(known?.title || x.title || x.id || x)}${known ? ` · ${escape(label(known.status))}` : ''}</li>`;
  }).join('');
  const workspace = t.workspace_kind === 'worktree' ? `Git worktree${t.branch_name ? ` · ${t.branch_name}` : ''}` : t.workspace_kind === 'scratch' ? 'Temporary scratch workspace' : t.workspace_kind || 'Workspace not recorded';
  const links = parentList ? `<div class="task-section"><h3>Dependencies</h3><ul>${parentList}</ul></div>` : '';
  const assign = !t.assignee && ['ready','todo'].includes(t.status) ? `<div class="task-section"><h3>Assign a worker</h3><p>Assigning a ready task can start an agent through your Hermes dispatcher.</p><form id="assign-form"><label>Profile <select name="profile">${roster.map(([id,,name])=>`<option value="${id}">${name}</option>`).join('')}</select></label><button type="submit">Assign</button></form></div>` : '';
  const messages = comments.slice(-8).reverse().map(c=>`<li><p>${escape(c.body || c.text || c.content || '')}</p><span class="micro">${escape(c.author || 'Worker')} · ${relative(c.created_at)}</span></li>`).join('');
  const eventList = events.slice(-6).reverse().map(e=>`<li><span>${escape((e.kind || 'update').replaceAll('_',' '))}</span> <span class="micro">${relative(e.created_at)}</span></li>`).join('');
  return `<h2 id="task-heading">${escape(t.title)}</h2><p class="micro">${escape(label(t.status))} · ${escape(t.assignee || 'Unassigned')} · ${escape(t.id)}</p><div class="task-section"><h3>Objective</h3><p>${escape(t.body || 'No brief provided.')}</p><p class="micro">${escape(workspace)}</p></div>${summary ? `<div class="task-section result"><h3>Latest handoff</h3><p>${escape(summary)}</p></div>`:''}${links}${reviewHTML(d)}${runPanel}${assign}<div class="task-section"><h3>Updates</h3>${messages ? `<ul class="timeline">${messages}</ul>`:'<p>No task updates yet.</p>'}<form id="comment-form"><label for="comment">Add context</label><textarea id="comment" name="comment" maxlength="2400" rows="2" placeholder="Share a decision, question, or update" required></textarea><button type="submit">Post update</button></form></div><div class="task-section"><h3>Recent activity</h3>${eventList ? `<ul class="timeline">${eventList}</ul>`:'<p>No events recorded.</p>'}</div><p id="detail-error" class="error" role="alert" hidden></p>`;
}
async function openTask(id) {
  state.selected = id; const board=state.board; const dialog=$('#detail');
  $('#task-detail').innerHTML = '<h2 id="task-heading">Loading task…</h2>';
  if (!dialog.open) dialog.showModal();
  try { const d=await api(`/api/boards/${encodeURIComponent(board)}/tasks/${encodeURIComponent(id)}`); if(state.selected!==id || state.board!==board || !dialog.open) return; $('#task-detail').innerHTML=detailHTML(d); }
  catch(e){ $('#task-detail').innerHTML=`<h2 id="task-heading">Task unavailable</h2><p class="error">${escape(e.message)}</p>`; }
}
async function loadLog() {
  const id = state.selected, board = state.board, pane = $('#worker-output');
  if (!id || !pane?.open || state.logLoading) return;
  state.logLoading = true;
  const status = $('#log-status'), output = $('#log-output');
  status.textContent = 'Loading worker output…';
  try {
    const result = await api(`/api/boards/${encodeURIComponent(board)}/tasks/${encodeURIComponent(id)}/log`);
    if (state.selected !== id || state.board !== board || pane !== $('#worker-output')) return;
    output.textContent = result.output;
    status.textContent = `Checked ${new Date(result.syncedAt).toLocaleTimeString()} · refreshes every 15 seconds while open`;
  } catch (error) {
    if (pane === $('#worker-output')) status.textContent = `Could not load worker output: ${error.message}`;
  } finally { state.logLoading = false; }
}
document.addEventListener('toggle', event => { if (event.target.id === 'worker-output' && event.target.open) loadLog(); }, true);
document.addEventListener('click', event=>{
  const task=event.target.closest('[data-task]'); if(task) openTask(task.dataset.task);
  const close=event.target.closest('.close'); if(close) close.closest('dialog').close();
  if(event.target.id === 'refresh-log') loadLog();
  if(event.target.id === 'refresh-task' && state.selected) {
    if ($('#comment')?.value.trim() && !confirm('Refresh details and discard your unsent update?')) return;
    openTask(state.selected);
  }
});
$('#detail').addEventListener('close',()=>{state.selected=null;});
function selectProject(slug) {
  state.board=slug; state.revision++; state.snapshot=null; state.tasks=[];
  try { localStorage.setItem('agenticops.project',slug); } catch {}
  $('#new-task').disabled=true; $('#lanes').replaceChildren(); $('#focus').textContent='Loading project…';
  if($('#detail').open) $('#detail').close();
}
$('#boards').addEventListener('change',e=>{selectProject(e.target.value);load();});
$('#refresh').addEventListener('click',()=>loadBoards(true).catch(reportConnectionError));
const projectDialog = $('#project-dialog'), projectForm = $('#project-form');
function updateProjectForm() {
  const github = projectForm.elements.kind.value === 'github';
  $('#github-fields').hidden = !github;
  projectForm.elements.repo.disabled = !github;
  projectForm.elements.repo.required = github;
  projectForm.elements.name.required = !github;
  $('#project-name-label').textContent = github ? 'Project name (optional, defaults to the repo name)' : 'Project name';
  $('button[type=submit]',projectForm).textContent = github ? 'Add GitHub project' : 'Create project';
}
projectForm.elements.kind.addEventListener('change',updateProjectForm);
$('#add-project').addEventListener('click',()=>{
  $('#project-error').hidden=true; updateProjectForm(); projectDialog.showModal();
});
projectDialog.addEventListener('cancel',e=>{if(projectForm.ariaBusy==='true') e.preventDefault();});
projectForm.addEventListener('submit',async e=>{
  e.preventDefault();
  const data=Object.fromEntries(new FormData(projectForm));
  const button=$('button[type=submit]',projectForm), close=$('.close',projectDialog), status=$('#project-status'), error=$('#project-error');
  const inputs=[...projectForm.querySelectorAll('input,select')];
  button.disabled=close.disabled=true; inputs.forEach(el=>el.disabled=true); projectForm.ariaBusy='true';
  error.hidden=true; status.hidden=false; status.textContent=data.kind==='github'?'Downloading the repository and creating your project…':'Creating your project…';
  try {
    const board=await api('/api/boards',{method:'POST',body:JSON.stringify(data)});
    state.boards=[...state.boards.filter(b=>b.slug!==board.slug),board];
    selectProject(board.slug); $('#boards').innerHTML=optionHTML(); $('#boards').disabled=false;
    projectForm.reset(); projectDialog.close();
    await load();
    if(!$('#new-task').disabled) $('#new-task').focus();
  } catch(e) {error.textContent=e.message;error.hidden=false;}
  finally {button.disabled=close.disabled=false;inputs.forEach(el=>el.disabled=false);updateProjectForm();status.hidden=true;projectForm.ariaBusy='false';}
});
const workspaceField = $('#create-form select[name=workspace]');
function updateWorkspaceHint() {
  const repo = state.snapshot?.board?.default_workdir;
  $('#workspace-hint').textContent = workspaceField.value === 'worktree'
    ? `Hermes creates a separate branch and checkout for ${repo}. Commit changes you want to keep; Hermes may clean up the checkout after completion. Nothing is merged automatically.`
    : `Scratch files may be deleted when the task completes.${repo ? '' : ' Configure a Git repository on this board to enable worktrees.'}`;
}
workspaceField.addEventListener('change', updateWorkspaceHint);
$('#new-task').addEventListener('click',()=>{
  if (!state.snapshot || state.snapshot.board.slug !== state.board) return;
  const repo = state.snapshot.board.default_workdir;
  workspaceField.options[1].disabled = !repo;
  if (!repo) workspaceField.value = 'scratch';
  $('#create-form select[name=parent]').innerHTML = '<option value="">No dependency</option>' + state.tasks.filter(t=>!['done','archived'].includes(t.status)).map(t=>`<option value="${escape(t.id)}">${escape(t.title)} · ${escape(label(t.status))}</option>`).join('');
  updateWorkspaceHint(); $('#create-error').hidden=true; $('#create').showModal();
});
$('#create-form').addEventListener('submit', async e => {
  e.preventDefault();
  const form = e.currentTarget, button = $('button[type=submit]', form), data = new FormData(form), board = state.board;
  button.disabled = true;
  try {
    const payload = {title:data.get('title'), notes:data.get('notes'), workspace:data.get('workspace'), parent:data.get('parent'), key:state.key};
    const task = await api(`/api/boards/${encodeURIComponent(board)}/tasks`, {method:'POST',body:JSON.stringify(payload)});
    state.key = crypto.randomUUID(); form.reset(); $('#create').close();
    await load();
    if (state.board === board) await openTask(task.id);
  } catch(err) { $('#create-error').textContent=err.message; $('#create-error').hidden=false; }
  finally { button.disabled=false; }
});
$('#task-detail').addEventListener('submit', async e => {
  if (e.target.id !== 'review-form') return;
  e.preventDefault();
  const form=e.target, id=state.selected, board=state.board, action=e.submitter?.value;
  const buttons=[...form.querySelectorAll('button')], err=$('#review-error',form);
  if (!Object.hasOwn(reviewLabels,action) || (reviewConfirm[action] && !confirm(reviewConfirm[action]))) return;
  const payload={action,note:new FormData(form).get('note'),revision:form.dataset.revision};
  buttons.forEach(b=>b.disabled=true); err.hidden=true;
  try {
    const updated=await api(`/api/boards/${encodeURIComponent(board)}/tasks/${encodeURIComponent(id)}/review`,{method:'POST',body:JSON.stringify(payload)});
    if (state.selected===id && state.board===board && form.isConnected) {
      $('#task-detail').innerHTML=detailHTML(updated);
      $('#task-heading').setAttribute('tabindex','-1'); $('#task-heading').focus();
    }
    await load();
  } catch(e) {err.textContent=e.message; err.hidden=false;}
  finally {buttons.forEach(b=>b.disabled=false);}
});
$('#task-detail').addEventListener('submit',async e=>{if(!['comment-form','assign-form'].includes(e.target.id)) return; e.preventDefault(); const form=e.target, id=state.selected, board=state.board; const b=$('button[type=submit]',form), err=$('#detail-error'); b.disabled=true; err.hidden=true; try{if(form.id==='comment-form'){await api(`/api/boards/${encodeURIComponent(board)}/tasks/${encodeURIComponent(id)}/comment`,{method:'POST',body:JSON.stringify({text:new FormData(form).get('comment')})});}else if(form.id==='assign-form'){if(!confirm('Assign this task? Hermes may dispatch a worker immediately if it is ready.')) return; await api(`/api/boards/${encodeURIComponent(board)}/tasks/${encodeURIComponent(id)}/assign`,{method:'POST',body:JSON.stringify({profile:new FormData(form).get('profile')})});} await load(); if(state.selected===id) await openTask(id);}catch(e){err.hidden=false;err.textContent=e.message;}finally{b.disabled=false;}});
function reportConnectionError(e) { notice(`Could not load projects: ${e.message}`);sync('Hermes unavailable',true); }
loadBoards().catch(reportConnectionError);
state.timer=setInterval(()=>{if(!document.hidden) load();},30000);
state.logTimer=setInterval(()=>{if(!document.hidden && $('#detail').open && $('#worker-output')?.open) loadLog();},15000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden) load();});
