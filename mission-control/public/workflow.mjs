const groups = { upcoming:['ready','todo','triage','scheduled'], running:['running'], review:['review'], blocked:['blocked'], done:['done'] };
const words = value => String(value ?? '').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
export function filterTasks(tasks, query='', stage='') {
  const terms=words(query).trim().split(/\s+/).filter(Boolean);
  return tasks.filter(t=>t.status!=='archived' && (!stage || groups[stage]?.includes(t.status)) && terms.every(term=>words([t.title,t.body,t.assignee,t.id].join(' ')).includes(term)));
}
const actionByStage = { ready:['edit','assign','block','archive'], todo:['edit','assign','block','archive'], triage:['edit','archive'], scheduled:['edit','resume','archive'], blocked:['edit','assign','resume','archive'], done:['archive'] };
export function managementActions(detail) {
  if (detail.runs?.some(r=>r.status==='running' && !r.ended_at)) return [];
  const actions=actionByStage[detail.task.status] || [];
  return actions.filter(a=>a!=='archive' || !detail.children?.length);
}
export function nextAction(t) {
  switch(t.status) {
    case 'ready': return t.assignee ? 'Assigned and waiting for Hermes to start it. Check the run below for evidence of activity.' : 'Assign an agent when you’re ready, or leave it unassigned as a plan.';
    case 'todo': return 'This task can start after its prerequisites finish. Open a prerequisite below to see its progress.';
    case 'running': return 'Hermes has recorded an active run. Check the last worker update below; task notes aren’t live commands.';
    case 'scheduled': return 'This task is scheduled for later. Use Resume now if it no longer needs to wait.';
    case 'blocked': return 'Read the blocker below, fix the cause, then resume the task. Assigned work may start again.';
    case 'review': return 'Read the latest result, then approve or request changes if a reviewer isn’t already working on it.';
    case 'done': return 'The task is complete on this board. Check the result and verify any GitHub merge separately.';
    case 'triage': return 'This task needs a coordinator decision in Hermes before it can be queued.';
    case 'archived': return 'This task is archived and no longer counts toward project progress.';
    default: return 'Check the task history for the latest status recorded by Hermes.';
  }
}
export function pullLinks(text) {
  return [...new Set(String(text||'').match(/https:\/\/github\.com\/[a-z0-9][a-z0-9-]*\/[a-z0-9_.-]+\/pull\/[1-9]\d*\b/gi)||[])].slice(0,5);
}
