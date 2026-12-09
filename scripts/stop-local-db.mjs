import dotenv from 'dotenv';
import mariadb from 'mariadb';
import {fileURLToPath} from 'node:url';
import {resolve,sep} from 'node:path';
dotenv.config({path:new URL('../.env',import.meta.url)});
if(!['127.0.0.1','localhost'].includes(process.env.DB_HOST)||process.env.NODE_ENV==='production')throw new Error('Solo desarrollo local');
const c=await mariadb.createConnection({host:process.env.DB_HOST,port:Number(process.env.DB_PORT),user:process.env.DB_USER,password:process.env.DB_PASSWORD});
try{const rows=await c.query('SELECT @@datadir AS directory');const actual=resolve(rows[0].directory);const root=resolve(fileURLToPath(new URL('../',import.meta.url)));if(![resolve(root,'data/mariadb'),resolve(root,'tmp/mariadb-test')].includes(actual))throw new Error('No se detiene una instancia ajena al workspace');await c.query('SHUTDOWN');console.info('Instancia local del workspace detenida.');}finally{await c.end().catch(()=>{});}
