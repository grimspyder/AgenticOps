import {managementActions} from '/workflow.mjs';

export function taskControls(d,profiles,roster,escape){
 const t=d.task, actions=managementActions(d);
 if (!actions.length) return ['running','review','archived'].includes(t.status) ? `<p class="micro action-hint">${t.status==='running'?'Editing, reassignment and archiving are not available here while a worker is running.':t.status==='review'?'Use the review controls above to decide what happens next.':'This task is archived.'}</p>`:'';
 const form=(op,content,label)=>`<form data-manage="${op}">${content}<button type="submit">${label}</button><p class="error" role="alert" hidden></p></form>`;
 const options=(profiles||[]).map(name=>{const worker=roster.find(row=>row[0]===name);return `<option value="${escape(name)}"${name===t.assignee?' selected':''}>${escape(worker?`${worker[2]} · ${worker[3]}`:name)}</option>`;}).join('');
 const assign=actions.includes('assign') ? `<section class="task-section manage-task"><h3>${t.assignee?'Change worker':'Assign a worker'}</h3><p>${profiles===null?'Could not load installed workers. Refresh details to retry.':!profiles.length?'No workers were reported as installed by Hermes.':'Only installed Hermes profiles are listed. Assigning ready work may start an agent immediately.'}</p>${(options||t.assignee)?form('assign',`<label>Worker<select name="profile"><option value="none">Unassigned</option>${t.assignee&&!profiles?.includes(t.assignee)?`<option value="" selected disabled>${escape(t.assignee)} · not installed</option>`:''}${options}</select></label>`,t.assignee?'Save worker':'Assign worker'):''}</section>`:'';
 const edit=actions.includes('edit')?`<details><summary>Edit task title or brief</summary>${form('edit',`<label>Task title<input name="title" value="${escape(t.title)}" maxlength="140" required></label><label>Brief<textarea name="notes" maxlength="6000" rows="3">${escape(t.body||'')}</textarea></label>`, 'Save task')}</details>`:'';
 const change=actions.includes('resume')?`<details><summary>${t.status==='scheduled'?'Resume now':'Resume blocked task'}</summary>${form('resume','<label>What changed?<input name="reason" maxlength="1800" required></label>','Resume task')}</details>`:actions.includes('block')?`<details><summary>Mark blocked</summary>${form('block','<label>What is preventing this task from starting?<input name="reason" maxlength="1800" required></label>','Mark blocked')}</details>`:'';
 const archive=actions.includes('archive')?`<details><summary>Archive task</summary><p>Removes it from the active board without deleting its history. Hermes may clean up its workspace.</p>${form('archive','','Archive task')}</details>`:d.children?.length?'<p class="micro action-hint">Archiving is unavailable because other tasks depend on this one.</p>':'';
 return `${assign}${edit||change||archive?`<div class="task-section manage-task"><h3>Manage task</h3>${edit}${change}${archive}</div>`:''}`;
}

export async function submitManagement(event,{api,board,id,detail,onUpdate}){
 const form=event.target, op=form.dataset.manage;
 if(!op)return;
 event.preventDefault();
 const data={...Object.fromEntries(new FormData(form)),op};
 if(op==='edit'){ data.previousTitle=detail.task.title;data.previousNotes=detail.task.body||''; }
 if(op==='assign' && (data.profile==='none'? !detail.task.assignee:data.profile===detail.task.assignee))return;
 const cautions={block:'Mark this task blocked? If a blocker repeats, Hermes may send the task to triage and process it automatically depending on your settings.',archive:'Archive this task? Hermes may clean up its workspace, and could stop a run if one starts before the archive.',resume:'Resume this task? An assigned worker may start immediately.',assign:data.profile!=='none'?'Save this assignment? An agent may start immediately if the task is ready.':null};
 if(cautions[op]&&!confirm(cautions[op]))return;
 const error=form.querySelector('[role=alert]'),button=form.querySelector('button');
 error.hidden=true;button.disabled=true;
 try{const updated=await api(`/api/boards/${encodeURIComponent(board)}/tasks/${encodeURIComponent(id)}/manage`,{method:'POST',body:JSON.stringify(data)});await onUpdate(updated);}
 catch(e){error.textContent=e.message;error.hidden=false;}
 finally{button.disabled=false;}
}
