import {managementActions} from './public/workflow.mjs';
const fail=(status,message)=>{throw Object.assign(new Error(message),{status});};
const text=(value, max, label, optional=false)=>{
 if(typeof value!=='string' || value.length>max || value.includes('\0') || (!optional && !value.trim())) fail(400,`Enter ${label} (${max} characters maximum).`);
 return value.trim();
};
export function manageTask(detail,data){
 if(!managementActions(detail).includes(data.op)) fail(409,'That action is not available for this task now. Refresh its details first.');
 const {id}=detail.task;
 switch(data.op){
  case 'edit': return ['edit',`--title=${text(data.title,140,'a task title')}`,`--body=${text(data.notes,6000,'a task brief',true)}`,id];
  case 'assign': {
   if(typeof data.profile!=='string'||!/^[a-z0-9][a-z0-9_-]{0,63}$/i.test(data.profile)) fail(400,'Choose a worker or Unassigned.');
   return ['reassign',id,data.profile];
  }
  case 'block': return ['block','--kind=needs_input','--',id,text(data.reason,1800,'the reason for blocking')];
  case 'resume': return ['unblock',`--reason=${text(data.reason,1800,'the reason for resuming')}`,id];
  case 'archive': return ['archive',id];
 }
}
