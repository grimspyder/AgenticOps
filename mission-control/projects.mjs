const fail = (status,message) => { throw Object.assign(new Error(message), {status}); };

export function githubRepo(value) {
  const input = typeof value === 'string' ? value.trim() : '';
  const match = /^(?:(?:https:\/\/)?github\.com\/)?([a-z\d][a-z\d-]{0,38})\/([a-z\d_.-]{1,104})\/?$/i.exec(input);
  const repo = match?.[2].replace(/\.git$/i,'');
  if (!repo || repo.length > 100 || repo === '.' || repo === '..') fail(400,'Enter a GitHub repo URL or owner/repo, without a branch or issue link.');
  return {name:repo,url:`https://github.com/${match[1]}/${repo}.git`};
}

function trimmed(value,max,label) {
  if (value == null) return '';
  if (typeof value !== 'string' || value.length > max || /[\x00-\x1f]/.test(value)) fail(400,`Enter a valid ${label} of up to ${max} characters.`);
  return value.trim();
}

export function projectInput(data) {
  if (!['blank','github','local'].includes(data.kind)) fail(400,'Choose how to start your project.');
  const repo = data.kind === 'github' ? githubRepo(data.repo) : null;
  const name = trimmed(data.name,100,'project name') || repo?.name;
  if (!name) fail(400,'Enter a project name.');
  const slug = name.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,64).replace(/-+$/,'') || 'project';
  return {name,slug,description:trimmed(data.description,300,'project goal'),repo};
}

export async function localCheckout(input,validate){
  let path=trimmed(input,1500,'local folder path');
  if ((path.startsWith('"')&&path.endsWith('"')) || (path.startsWith("'")&&path.endsWith("'"))) path=path.slice(1,-1);
  if(!path) fail(400,'Enter the folder path for an existing Git checkout.');
  const resolved=await validate(path);
  if(!resolved) fail(400,'Choose the root folder of an existing Git checkout on this PC (not a subfolder).');
  return resolved;
}

export async function createProject(data,{list,clone,create,validateLocal}) {
  const project = projectInput(data);
  const checkName = async () => {
    if ((await list()).some(b=>b.slug === project.slug)) fail(409,'That project name is already in use. Choose a different name.');
  };
  await checkName();
  const checkout = project.repo ? await clone(project.repo.url,project.slug) : data.kind==='local' ? await validateLocal(data.localPath) : null;
  if (checkout) await checkName();
  try { await create(project,checkout); }
  catch (err) {
    if ((await list()).some(b=>b.slug === project.slug)) fail(409,'That project name is already in use or the project was just created. Refresh the project list.');
    throw err;
  }
  const board = (await list()).find(b=>b.slug === project.slug);
  if (!board) fail(502,'Hermes did not list the new project. Refresh before retrying.');
  return board;
}
