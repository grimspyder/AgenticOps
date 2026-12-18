const reviewEvent = d => (d.events || []).findLast(e => e.kind === 'review_requested');
const fail = (status, message) => {throw Object.assign(new Error(message), {status});};

export function actions(d) {
  const {status, assignee} = d.task;
  if ((d.runs || []).some(r=>r.status==='running' && !r.ended_at)) return [];
  if (status === 'ready') return assignee ? (assignee === 'validator' ? [] : ['validator']) : ['submit'];
  if (status !== 'review') return [];
  return !assignee || reviewEvent(d)?.payload?.implementer ? ['approve','changes'] : ['approve'];
}

export function revision(d) {
  const last = d.events?.at(-1);
  return JSON.stringify([d.task.id,d.task.status,d.task.assignee,d.events?.length || 0,last?.kind,last?.created_at,last?.run_id]);
}

export function command(d, action, note, seen) {
  if (seen !== revision(d) || !actions(d).includes(action)) fail(409,'This task changed or is no longer available for that review action. Refresh details and try again.');
  note = typeof note === 'string' ? note.trim() : '';
  if (!note || note.length > 1800 || note.includes('\0')) fail(400,'Enter a review note of 1–1,800 characters.');
  const id = d.task.id;
  if (action === 'approve') {
    const evidence = d.latest_summary || d.task.result || reviewEvent(d)?.payload?.summary;
    const summary = `Operator approved: ${note}${evidence ? `\n\nImplementation handoff:\n${evidence.slice(0,6000)}` : ''}`;
    return ['complete', `--summary=${summary}`, '--metadata={"approval":"manual","source_status":"review"}', id];
  }
  if (action === 'changes') return ['reopen-review', `--reason=${note}`, id];
  return ['request-review', `--summary=${note}`, ...(action === 'validator' ? ['--reviewer=validator'] : []), id];
}
