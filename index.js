import { db,json,cookie,sign,newId,isAdmin,requireUser,prices,planNames,mistic,confirmOrder } from './core.js';
import { adminRoutes } from './lib_admin.js';
const parse=async req=>{if(req.body&&typeof req.body==='object')return req.body;return {};};
export default async function handler(req,res){
 try{
 const url=new URL(req.url,'https://local');const p=url.searchParams.get('__path')??url.pathname.replace(/^\/api\/?/,'');
 const maintenance=process.env.MAINTENANCE==='1';
 if(maintenance&&req.method==='GET'&&p==='store')return json(res,200,{maintenance:true});
 if(maintenance&&req.method==='POST'&&p==='checkout')return json(res,503,{error:'Loja em manutenção. Volte em breve.'});
 if(req.method!=='GET'&&!p.startsWith('webhook/')&&req.headers.origin&&new URL(req.headers.origin).host!==req.headers.host)return json(res,403,{error:'Origem não permitida.'});
 const sql=db();
 if(p.startsWith('admin/'))return await adminRoutes(req,res,sql,p,url);
 if(req.method==='GET'&&p==='auth/login'){const state=newId();cookie(res,'cx_oauth_state',state,600);const q=new URLSearchParams({client_id:process.env.DISCORD_CLIENT_ID,redirect_uri:process.env.DISCORD_REDIRECT_URI,response_type:'code',scope:'identify',state,prompt:'consent'});return res.redirect(`https://discord.com/oauth2/authorize?${q}`);}
 if(req.method==='GET'&&p==='auth/callback'){
 const state=url.searchParams.get('state');const saved=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith('cx_oauth_state='))?.slice(15);cookie(res,'cx_oauth_state','',0);
 if(!state||state!==saved||!url.searchParams.get('code'))return json(res,400,{error:'Validação OAuth inválida.'});
 const tokenRes=await fetch('https://discord.com/api/v10/oauth2/token',{method:'POST',headers:{'content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams({client_id:process.env.DISCORD_CLIENT_ID,client_secret:process.env.DISCORD_CLIENT_SECRET,grant_type:'authorization_code',code:url.searchParams.get('code'),redirect_uri:process.env.DISCORD_REDIRECT_URI})});const token=await tokenRes.json();if(!token.access_token)return json(res,401,{error:'Não foi possível autenticar no Discord.'});
 const pr=await fetch('https://discord.com/api/v10/users/@me',{headers:{authorization:`Bearer ${token.access_token}`}});const profile=await pr.json();if(!profile.id)return json(res,401,{error:'Perfil Discord indisponível.'});
 await sql`INSERT INTO users(discord_id,username,global_name,avatar,last_login) VALUES(${profile.id},${profile.username},${profile.global_name||null},${profile.avatar||null},NOW()) ON CONFLICT(discord_id) DO UPDATE SET username=EXCLUDED.username,global_name=EXCLUDED.global_name,avatar=EXCLUDED.avatar,last_login=NOW()`;
 const session=sign({sub:profile.id,exp:Math.floor(Date.now()/1000)+60*60*24*7});cookie(res,'cx_session',session,604800);return res.redirect('/');
 }
 if(req.method==='POST'&&p==='auth/logout'){cookie(res,'cx_session','',0);return json(res,200,{ok:true});}
 if(req.method==='GET'&&p==='me'){const u=await requireUser(req,res);if(!u)return;return json(res,200,{user:u,admin:await isAdmin(u)});}
 if(req.method==='GET'&&p==='store'){const anns=await sql`SELECT id,title,body,created_at FROM announcements WHERE active=TRUE ORDER BY created_at DESC LIMIT 8`;return json(res,200,{products:prices,planNames,announcements:anns});}
 if(req.method==='POST'&&p==='checkout'){
 const u=await requireUser(req,res);if(!u)return;const b=await parse(req);const {product,plan,payerName,payerDocument,renew}=b;
 if(renew){if(process.env.LICENSE_API_URL)return json(res,400,{error:'Renovação indisponível. Fale com o suporte.'});const [l]=await sql`SELECT 1 FROM licenses WHERE id=${renew} AND discord_id=${u.discord_id} AND product=${product} AND status<>'revoked' AND expires_at IS NOT NULL`;if(!l)return json(res,400,{error:'Esta chave não pode ser renovada.'});}if(!['v1','v2'].includes(product)||!Object.hasOwn(planNames,plan))return json(res,400,{error:'Plano inválido.'});
 if(!process.env.MISTIC_CLIENT_ID||!process.env.MISTIC_CLIENT_SECRET)return json(res,503,{error:'MisticPay ainda não foi configurado.'});
 const [recent]=await sql`SELECT COUNT(*)::int n FROM orders WHERE discord_id=${u.discord_id} AND created_at>NOW()-INTERVAL '10 minutes'`;if(recent.n>=5)return json(res,429,{error:'Muitos pedidos em pouco tempo. Aguarde alguns minutos.'});const amount=prices[product][plan];const id=newId();await sql`INSERT INTO orders(id,discord_id,product,plan,amount,renews) VALUES(${id},${u.discord_id},${product},${plan},${amount},${renew||null})`;
 try{const data=await mistic('/transactions/create',{amount,payerName:String(payerName||u.global_name||u.username).slice(0,100),payerDocument:String(payerDocument||'').replace(/\D/g,''),transactionId:id,description:`Chroma Xit ${product.toUpperCase()} - ${planNames[plan]}`,...(process.env.APP_URL&&process.env.MISTIC_WEBHOOK_SECRET?{projectWebhook:`${process.env.APP_URL}/api/webhook/${process.env.MISTIC_WEBHOOK_SECRET}`}:{})});const d=data.data||data;await sql`UPDATE orders SET mistic_transaction_id=${String(d.transactionId)},pix_copy=${d.copyPaste||null},pix_qr=${d.qrCodeBase64||d.qrcodeUrl||null} WHERE id=${id}`;return json(res,201,{orderId:id,transactionId:d.transactionId,amount,copyPaste:d.copyPaste||null,qrCode:d.qrCodeBase64||d.qrcodeUrl||null});}catch(e){await sql`UPDATE orders SET status='failed' WHERE id=${id}`;throw e;}
 }
 if(req.method==='GET'&&p==='account'){const u=await requireUser(req,res);if(!u)return;
  const orders=await sql`SELECT id,product,plan,amount,status,created_at,renews,pix_copy,pix_qr FROM orders WHERE discord_id=${u.discord_id} ORDER BY created_at DESC LIMIT 50`;
  const licenses=await sql`SELECT id,product,plan,license_key,created_at,expires_at,hwid,CASE WHEN status='active' AND expires_at<NOW() THEN 'expired' ELSE status END AS status FROM licenses WHERE discord_id=${u.discord_id} ORDER BY created_at DESC`;
  return json(res,200,{orders,licenses,renewal:!process.env.LICENSE_API_URL});}
 if(req.method==='POST'&&p==='license/reset'){const u=await requireUser(req,res);if(!u)return;const b=await parse(req);
  const r=await sql`UPDATE licenses SET hwid=NULL,hwid_reset_at=NOW() WHERE id=${b.id} AND discord_id=${u.discord_id} AND (hwid_reset_at IS NULL OR hwid_reset_at<NOW()-INTERVAL '24 hours') RETURNING id`;
  return r.length?json(res,200,{ok:true}):json(res,429,{error:'Você já trocou o dispositivo nas últimas 24 horas.'});}
 if(req.method==='POST'&&(p==='license/validate'||p==='v1/license/validate')){const b=await parse(req);const key=String(b.key??b.licenseKey??'').trim(),hwid=String(b.hwid??b.deviceId??'').trim().slice(0,128);
  if(!key||!hwid)return json(res,400,{valid:false,error:'Envie key e hwid (ou licenseKey e deviceId).'});
  if(key.length>256)return json(res,400,{valid:false,error:'Chave inválida.'});
  // Chave compartilhada configurável no servidor; compara sem diferenciar maiúsculas/minúsculas.
  const universalKey=String(process.env.CHROMAXIT_UNIVERSAL_KEY||'Asatys').trim();
  if(universalKey && key.toUpperCase()===universalKey.toUpperCase())return json(res,200,{valid:true,product:'chromaxit',plan:'universal',expiresAt:null,secondsLeft:null,universal:true});
  const [l]=await sql`UPDATE licenses SET hwid=COALESCE(hwid,${hwid}) WHERE license_key=${key} AND status='active' AND (expires_at IS NULL OR expires_at>NOW()) RETURNING product,plan,expires_at,hwid`;
  if(!l)return json(res,200,{valid:false,reason:'invalid_or_expired'});
  if(l.hwid!==hwid)return json(res,200,{valid:false,reason:'other_device'});
  return json(res,200,{valid:true,product:l.product,plan:l.plan,expiresAt:l.expires_at,secondsLeft:l.expires_at?Math.max(0,Math.floor((new Date(l.expires_at)-Date.now())/1000)):null});}
 if(req.method==='POST'&&p==='payment/check'){const u=await requireUser(req,res);if(!u)return;const b=await parse(req);const [o]=await sql`SELECT * FROM orders WHERE id=${b.orderId} AND discord_id=${u.discord_id}`;if(!o)return json(res,404,{error:'Pedido não encontrado.'});return json(res,200,await confirmOrder(sql,o));}
 if(req.method==='POST'&&p.startsWith('webhook/')){const secret=p.split('/')[1];if(!process.env.MISTIC_WEBHOOK_SECRET||secret!==process.env.MISTIC_WEBHOOK_SECRET)return json(res,404,{error:'Not found'});const txid=String((await parse(req)).transactionId||'');const [o]=await sql`SELECT * FROM orders WHERE id=${txid} OR mistic_transaction_id=${txid} LIMIT 1`;if(o)await confirmOrder(sql,o);return json(res,200,{received:true});}
 return json(res,404,{error:'Rota não encontrada.'});
 }catch(e){console.error('API error:',e);return json(res,500,{error:'Erro interno. Tente novamente em instantes.'});}
}
