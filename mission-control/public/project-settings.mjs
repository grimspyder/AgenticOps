const $=(s,root=document)=>root.querySelector(s);
export function workspaceFields(form){
 const kind=form.elements.kind.value;
 for(const [key,input] of [['github','repo'],['local','localPath']]){
  const section=$(`[data-source=${key}]`,form);
  if(section) {section.hidden=kind!==key;form.elements[input].disabled=kind!==key;form.elements[input].required=kind===key;}
 }
}
export function checkAccess(form,api){
 const button=$('[data-check-repo]',form), result=$('[data-repo-status]',form);
 if(!button)return;
 button.addEventListener('click',async()=>{
  const value=form.elements.repo.value;
  if(!form.elements.repo.reportValidity())return;
  button.disabled=true;result.textContent='Checking access…';
  try{await api('/api/repository-check',{method:'POST',body:JSON.stringify({repo:value})});result.textContent=form.elements.repo.value===value?'This PC can read the repository. No files were downloaded.':'';}
  catch(e){result.textContent=form.elements.repo.value===value?e.message:'';}
  finally{button.disabled=false;}
 });
 form.elements.repo.addEventListener('input',()=>{result.textContent='';});
}
export function setupSettings({api,getBoard,onChange}){
 const dialog=$('#settings-dialog'), details=$('#project-details-form'), workspace=$('#project-workspace-form'), archive=$('#archive-project-form');
 const forms=[details,workspace,archive], status=$('#settings-status'), error=$('#settings-error');
 let board, current, busy=false, generation=0;
 const setBusy=value=>{
  busy=value;
  forms.flatMap(f=>[...f.querySelectorAll('button,input,select')]).forEach(el=>el.disabled=value);
  $('.close',dialog).disabled=value;
  if(!value) workspaceFields(workspace);
 };
 function render(info){
  current=info;details.elements.name.value=info.name;details.elements.goal.value=info.goal??info.description??'';
  $('#current-workspace').textContent=info.default_workdir||'No repository connected. You can still run tasks that only need a written result.';
  archive.hidden=info.slug==='default';$('#archive-default').hidden=info.slug!=='default';
 }
 $('#project-settings').addEventListener('click',async()=>{
  board=getBoard();if(!board)return;
  const request=++generation;
  for(const form of forms)form.reset(); workspaceFields(workspace);error.textContent='';status.textContent='Loading project…';
  $('#settings-fields').hidden=true;dialog.showModal();
  try{
   const info=await api(`/api/boards/${encodeURIComponent(board)}/settings`);
   if(request!==generation||!dialog.open)return;
   render(info);$('#settings-fields').hidden=false;status.textContent='';
  }catch(e){if(request===generation){status.textContent='';error.textContent=e.message;}}
 });
 workspace.elements.kind.addEventListener('change',()=>workspaceFields(workspace));
 checkAccess(workspace,api);
 dialog.addEventListener('cancel',e=>{if(busy)e.preventDefault();});
 for (const [op,form] of [['details',details],['workspace',workspace],['archive',archive]]) form.addEventListener('submit',async e=>{
  e.preventDefault();if(busy||!current)return;
  const data=Object.fromEntries(new FormData(form));
  if(op==='workspace'&&!confirm('Change the repository for future coding tasks? Existing task workspaces will not move.'))return;
  if(op==='archive'&&!confirm('Archive this project and hide its tasks? The repository itself will not be deleted.'))return;
  error.textContent='';status.textContent=op==='workspace'&&data.kind==='github'?'Downloading the repository…':'Saving changes…';setBusy(true);
  try{
   const updated=await api(`/api/boards/${encodeURIComponent(board)}/settings`,{method:'POST',body:JSON.stringify({...data,op})});
   if(updated.archived)dialog.close();
   else if(op==='workspace') {current=updated;$('#current-workspace').textContent=updated.default_workdir||'No repository connected. You can still run tasks that only need a written result.';workspace.reset();}
   else render(updated);
   await onChange();status.textContent=updated.archived?'':'Saved.';
  }catch(e){status.textContent='';error.textContent=e.message;error.focus();}
  finally{setBusy(false);}
 });
}
