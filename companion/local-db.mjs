import {mkdir} from 'node:fs/promises';
import {dirname,join} from 'node:path';
import {homedir} from 'node:os';
// Separate local database; no public room credentials or records are read.
export async function openLocalDatabase(file=join(process.env.LOCALAPPDATA||homedir(),'.kuranty-local','rooms.sqlite')){
 if(file!==':memory:')await mkdir(dirname(file),{recursive:true,mode:0o700});
 const {DatabaseSync}=await import('node:sqlite');const db=new DatabaseSync(file);
 db.exec('CREATE TABLE IF NOT EXISTS rooms(code TEXT PRIMARY KEY, rev INTEGER NOT NULL, state TEXT NOT NULL, updated_at INTEGER NOT NULL)');
 return {
  close(){db.close()},
  prepare(sql){return {bind(...params){const statement=db.prepare(sql);return {
   async first(){return statement.get(...params)??null},
   async run(){return {meta:{changes:Number(statement.run(...params).changes)}}}
  }}}}
 };
}
