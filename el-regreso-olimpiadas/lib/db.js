import {Pool} from '@neondatabase/serverless';
let pool;
export function db(){
  if (!pool) {
    if (!process.env.DATABASE_URL) throw new Error('Base de datos pendiente de configuración.');
    pool=new Pool({connectionString:process.env.DATABASE_URL,max:3});
  }
  return pool;
}
export async function transaction(fn) {
  const c=await db().connect();
  try {await c.query('BEGIN'); const result=await fn(c); await c.query('COMMIT');return result;}
  catch(e){await c.query('ROLLBACK');throw e;} finally{c.release();}
}
