// Node's own SQLite. A native module such as better-sqlite3 needs an install
// script, and npm 12 doesn't run those for `npx @dupes/cli`.
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import { SQLiteSyncDialect } from 'drizzle-orm/sqlite-core';
import { query, migrations, type Storage } from './storage.ts';
export function openStorage(path: string,schema:readonly string[]=migrations): Storage {
  const sqlite = new DatabaseSync(path);
  sqlite.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000');
  const dialect = new SQLiteSyncDialect();
  const prepare = (s: string,v: unknown[] = []) => {
    const compiled = dialect.sqlToQuery(query(s,v));
    return {statement:sqlite.prepare(compiled.sql),params:compiled.params as SQLInputValue[]};
  };
  const transaction = (work: () => void) => {
    sqlite.exec('BEGIN');
    try {work();sqlite.exec('COMMIT');}
    catch(error) {try{sqlite.exec('ROLLBACK');}catch{/* SQLite already rolled back */}throw error;}
  };
  transaction(()=>schema.forEach(m=>sqlite.exec(m)));
  // node:sqlite rows have no prototype; copy them into ordinary objects.
  return {
    async all<T>(s: string,v: unknown[] = []) {const {statement,params}=prepare(s,v);return statement.all(...params).map(row=>({...row})) as T[];},
    async get<T>(s: string,v: unknown[] = []) {const {statement,params}=prepare(s,v),row=statement.get(...params);return row&&{...row} as T | undefined;},
    async run(s,v=[]) {const {statement,params}=prepare(s,v);statement.run(...params);},
    async batch(statements) {transaction(()=>statements.forEach(s=>{const {statement,params}=prepare(s.text,s.values);statement.run(...params);}));}
  };
}
