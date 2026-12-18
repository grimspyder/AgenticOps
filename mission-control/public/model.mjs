export const lanes = [
  ['upcoming', 'Queued', ['triage', 'todo', 'ready', 'scheduled']],
  ['running', 'In flight', ['running']],
  ['review', 'In review', ['review']],
  ['blocked', 'Blocked', ['blocked']],
  ['done', 'Delivered', ['done']]
];
const day = 86400;
export function summarize(input, now = Date.now() / 1000) {
  const tasks = input.filter(t => t.status !== 'archived');
  const groups = Object.fromEntries(lanes.map(([key, , states]) => [key, tasks.filter(t => states.includes(t.status))]));
  const counts = Object.fromEntries(Object.entries(groups).map(([key, entries]) => [key, entries.length]));
  const total = tasks.length, remaining = total - counts.done;
  const dates = groups.done.map(t => t.completed_at).filter(t => Number.isFinite(t) && t <= now && t > now - 28 * day);
  const sample = dates.length;
  const weeks = Array.from({ length: 4 }, (_, i) => dates.filter(t => Math.floor((now - t) / (7 * day)) === i).length);
  const percent = total ? Math.floor(counts.done * 100 / total) : 0;
  let forecast = { state: 'learning', sample, weeks };
  if (!total) forecast.state = 'empty';
  else if (!remaining) forecast.state = 'complete';
  else if (counts.blocked) forecast.state = 'blocked';
  else if (sample >= 5 && weeks[0] > 0 && weeks.filter(Boolean).length >= 2) {
    // A heuristic pace range, not a calibrated probability. Include zero weeks since the first observed delivery.
    const observed = weeks.slice(0, weeks.findLastIndex(n => n > 0) + 1);
    const mean = sample / observed.length;
    const fast = Math.max(mean * 1.25, ...observed);
    const slow = Math.min(mean * 0.65, ...observed.filter(Boolean));
    forecast = { ...forecast, state: 'estimated', early: now + Math.max(1, Math.ceil(remaining * 7 / fast)) * day,
      late: now + Math.max(2, Math.ceil(remaining * 7 / slow)) * day };
  }
  return { groups, counts, total, remaining, percent, forecast };
}
