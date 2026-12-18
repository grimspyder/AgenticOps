export function handoff(detail) {
  return detail?.task?.result || detail?.latest_summary || null;
}
export function latestRun(runs) {
  return [...(runs || [])].sort((a,b) => (b.started_at || 0) - (a.started_at || 0) || (b.id || 0) - (a.id || 0))[0] || null;
}
export function runStatus(run) {
  if (!run) return 'No worker run recorded';
  if (run.outcome) return run.outcome.replaceAll('_',' ').replace(/^./, c => c.toUpperCase());
  if (run.status === 'running') return 'Run in progress';
  return (run.status || 'Unknown').replaceAll('_',' ').replace(/^./, c => c.toUpperCase());
}
