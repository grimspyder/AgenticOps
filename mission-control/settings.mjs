import {readFile,writeFile,mkdir,rename,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';

// Presentation-only override. Hermes owns board names, workdirs, tasks and all execution history.
export function goalSettings(directory){
 const filename=board=>join(directory,`${board.slug}-${Number.isSafeInteger(board.created_at)?board.created_at:'default'}.json`);
 return {
  async read(board){
   try {const goal=JSON.parse(await readFile(filename(board),'utf8')); return typeof goal==='string'?goal:board.description;}
   catch(err){if(err.code==='ENOENT')return board.description;throw err;}
  },
  async save(board,goal){
   await mkdir(directory,{recursive:true});
   const path=filename(board), temp=`${path}.${randomUUID()}.tmp`;
   try {await writeFile(temp,JSON.stringify(goal),{flag:'wx'});await rename(temp,path);}
   finally {await rm(temp,{force:true});}
  },
 };
}
