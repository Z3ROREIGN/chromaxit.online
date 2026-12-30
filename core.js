import { neon } from '@neondatabase/serverless';
import { createHmac, timingSafeEqual, randomBytes } from 'node:crypto';
export const db = () => { if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL não configurada'); return neon(process.env.DATABASE_URL); };
export const json = (res, status, data) => res.status(status).json(data);
export const cookie = (res,name,value,age=3600) => res.setHeader('Set-Cookie',`${name}=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${age}`);
const b64 = x => Buffer.from(x).toString('base64url');
export function sign(value){ const secret=process.env.SESSION_SECRET; if(!secret) throw new Error('SESSION_SECRET não configurada'); const body=b64(JSON.stringify(value)); const sig=createHmac('sha256',secret).update(body).digest('base64url'); return `${body}.${sig}`; }
export function verify(token){ try{const [body,sig]=token.split('.'); const expected=createHmac('sha256',process.env.SESSION_SECRET).update(body).digest(); const actual=Buffer.from(sig,'base64url'); if(actual.length!==expected.length||!timingSafeEqual(actual,expected)) return null; const v=JSON.parse(Buffer.from(body,'base64url').toString()); if(v.exp<Date.now()/1000)return null; return v;}catch{return null;} }
export function getSession(req){const raw=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith('cx_session='))?.slice(11); return raw?verify(raw):null;}
export function newId(){return randomBytes(16).toString('hex');}
export async function isAdmin(user){
 if(!user || !process.env.DISCORD_BOT_TOKEN || !process.env.DISCORD_GUILD_ID || !process.env.DISCORD_ADMIN_ROLE_ID) return false;
 const r=await fetch(`https://discord.com/api/v10/guilds/${process.env.DISCORD_GUILD_ID}/members/${user.discord_id}`,{headers:{Authorization:`Bot ${process.env.DISCORD_BOT_TOKEN}`}});
 if(!r.ok)return false; const m=await r.json(); return Array.isArray(m.roles)&&m.roles.includes(process.env.DISCORD_ADMIN_ROLE_ID);
}
export async function requireUser(req,res){const session=getSession(req);if(!session?.sub){json(res,401,{error:'Faça login com Discord.'});return null;}const sql=db();const rows=await sql`SELECT discord_id,username,global_name,avatar FROM users WHERE discord_id=${session.sub}`;if(!rows.length){json(res,401,{error:'Sessão inválida.'});return null;}return rows[0];}
export async function requireAdmin(req,res){const u=await requireUser(req,res);if(!u)return null;if(!await isAdmin(u)){json(res,403,{error:'Acesso restrito à equipe autorizada do Discord.'});return null;}return u;}
export const prices={v1:{'1d':5,'7d':15,'30d':30,lifetime:60},v2:{'1d':10,'7d':30,'30d':60,lifetime:120}};
export const planNames={'1d':'1 Dia','7d':'7 Dias','30d':'30 Dias',lifetime:'Vitalício'};
export function licenseExpiry(plan){if(plan==='lifetime')return null;const days={'1d':1,'7d':7,'30d':30}[plan];return new Date(Date.now()+days*86400000).toISOString();}
export async function createKey({product,plan,note}){
 const {LICENSE_API_URL:api,LICENSE_ADMIN_TOKEN:token}=process.env;
 if(!api||!token)return `CX-${product.toUpperCase()}-${randomBytes(18).toString('hex').toUpperCase().match(/.{1,6}/g).join('-')}`;
 const r=await fetch(`${api.replace(/\/$/,'')}/api/admin/keys`,{method:'POST',headers:{'content-type':'application/json',authorization:`Bearer ${token}`},body:JSON.stringify({plan,note})});
 const d=await r.json().catch(()=>({}));if(!r.ok||!d.key)throw new Error('Falha ao gerar licença na API externa');return d.key;
}
export async function issueLicense(sql,o){
 if(o.renews){
  // um único comando: o mesmo pedido nunca soma o tempo duas vezes
  const days={'1d':1,'7d':7,'30d':30}[o.plan]??0;
  await sql`WITH claim AS (UPDATE orders SET license_key=l.license_key FROM licenses l WHERE orders.id=${o.id} AND orders.license_key IS NULL AND l.id=orders.renews RETURNING orders.renews AS lid)
   UPDATE licenses SET plan=${o.plan}, expires_at=CASE WHEN ${o.plan}::text='lifetime' THEN NULL ELSE GREATEST(expires_at,NOW())+make_interval(days => ${days}::int) END FROM claim WHERE licenses.id=claim.lid`;
  const [r]=await sql`SELECT license_key FROM orders WHERE id=${o.id}`;return r.license_key;
 }
 let [l]=await sql`SELECT license_key FROM licenses WHERE order_id=${o.id}`;
 if(!l){const key=await createKey({product:o.product,plan:o.plan,note:`${o.product.toUpperCase()} | Discord ${o.discord_id} | Pedido ${o.id}`});
  await sql`INSERT INTO licenses(id,discord_id,order_id,product,plan,license_key,expires_at) VALUES(${newId()},${o.discord_id},${o.id},${o.product},${o.plan},${key},${licenseExpiry(o.plan)}) ON CONFLICT DO NOTHING`;
  [l]=await sql`SELECT license_key FROM licenses WHERE order_id=${o.id}`;}
 await sql`UPDATE orders SET license_key=${l.license_key} WHERE id=${o.id}`;return l.license_key;
}
export async function mistic(path,body){
 const auth=Buffer.from(`${process.env.MISTIC_CLIENT_ID}:${process.env.MISTIC_CLIENT_SECRET}`).toString('base64');
 const r=await fetch(`https://api.misticpay.com/api${path}`,{method:'POST',headers:{authorization:`Basic ${auth}`,'content-type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(15000)});
 const d=await r.json().catch(()=>({}));if(!r.ok)throw new Error(d.message||d.code||'Erro MisticPay');return d;
}
// Única porta de liberação: o status sempre é conferido direto na MisticPay.
export async function confirmOrder(sql,o){
 if(o.status!=='paid'){
  if(!o.mistic_transaction_id)return {status:o.status};
  const r=await mistic('/transactions/check',{transactionId:o.mistic_transaction_id});
  const state=(r.transaction||r.data?.transaction||{}).transactionState||'PENDENTE';
  if(state!=='COMPLETO'){if(['FALHA','CANCELADO','DEVOLVIDO'].includes(state))await sql`UPDATE orders SET status='failed' WHERE id=${o.id}`;return {status:state.toLowerCase()};}
  await sql`UPDATE orders SET status='paid',paid_at=NOW() WHERE id=${o.id} AND status<>'paid'`;
 }
 return {status:'paid',licenseKey:await issueLicense(sql,o)};
}
