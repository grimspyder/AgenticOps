export const lanes = [
  ['upcoming', 'Queued', ['triage', 'todo', 'ready', 'scheduled']],
  ['running', 'In flight', ['running']],
  ['review', 'In review', ['review']],
  ['blocked', 'Blocked', ['blocked']],
  ['done', 'Delivered', ['done']]
];
const day = 86400;
const week = 7 * day;

function forecastFor(tasks, remaining, blocked, now) {
  // Rolling seven-day buckets, oldest first. Reconstruct activity only for cards still in scope.
  const activity = Array.from({length:4}, (_, i)=>({since:now-(4-i)*week, until:now-(3-i)*week, added:0, delivered:0}));
  const inPast = value => Number.isFinite(value) && value > 0 && value <= now;
  const bucket = value => inPast(value) ? activity[3-Math.floor((now-value)/week)] : null;
  let firstCreated = Infinity, scheduleFloor = null;
  for (const t of tasks) {
    if (inPast(t.created_at)) firstCreated = Math.min(firstCreated,t.created_at);
    const created = bucket(t.created_at);
    if (created) created.added++;
    if (t.status === 'done') {
      const done = bucket(t.completed_at);
      if (done) done.delivered++;
    }
    if (t.status === 'scheduled' && Number.isFinite(t.scheduled_until) && t.scheduled_until > now) {
      scheduleFloor = Math.max(scheduleFloor || 0,t.scheduled_until);
    }
  }
  const weeks = activity.map(b=>b.delivered).reverse();
  const sample = weeks.reduce((total,n)=>total+n,0);
  const activeWeeks = weeks.filter(Boolean).length;
  const recent = activity.slice(-2).reduce((sum,b)=>({added:sum.added+b.added,delivered:sum.delivered+b.delivered}),{added:0,delivered:0});
  recent.net = recent.delivered-recent.added;
  const f = {state:'learning', sample, activity, recent, activeWeeks, scheduleFloor};
  if (!tasks.length) f.state = 'empty';
  else if (!remaining) f.state = 'complete';
  else if (blocked) f.state = 'blocked';
  else if (sample >= 5 && !weeks[0]) f.state = 'stalled';
  else if (sample >= 5 && activeWeeks >= 2 && now-firstCreated >= 2*week && recent.added > 0 && recent.net <= 0) f.state = 'scope-growing';
  else if (sample >= 5 && activeWeeks >= 2) {
    // Keep quiet weeks since the first observed delivery in the baseline.
    const observed = weeks.slice(0, weeks.findLastIndex(n=>n>0)+1);
    const mean = sample / observed.length;
    const fast = Math.max(mean*1.25,...observed);
    const slow = Math.min(mean*0.65,...observed.filter(Boolean));
    const project = pace => now + Math.max(1,Math.ceil(remaining*7/pace))*day;
    // A scheduled card cannot finish by the time it merely becomes eligible.
    const earliest = Math.max(project(fast),scheduleFloor === null ? 0 : scheduleFloor+day);
    const late = Math.max(project(slow),earliest+day);
    return {...f,state:'estimated',rate:{mean,fast,slow},early:earliest,late};
  }
  return f;
}

export function summarize(input, now = Date.now() / 1000) {
  const tasks = input.filter(t => t.status !== 'archived');
  const groups = Object.fromEntries(lanes.map(([key, , states]) => [key, tasks.filter(t => states.includes(t.status))]));
  const counts = Object.fromEntries(Object.entries(groups).map(([key, entries]) => [key, entries.length]));
  const total = tasks.length, remaining = total - counts.done;
  const percent = total ? Math.floor(counts.done * 100 / total) : 0;
  const forecast = forecastFor(tasks,remaining,counts.blocked,now);
  return { groups, counts, total, remaining, percent, forecast };
}
