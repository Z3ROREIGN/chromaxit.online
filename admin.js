const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>`&#${c.charCodeAt(0)};`);
const brl=n=>Number(n).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const date=v=>v?new Date(v).toLocaleString('pt-BR'):'—';
const names={pending:'Pendente',paid:'Pago',failed:'Falhou',active:'Ativa',revoked:'Revogada',expired:'Expirada'};
const badge=s=>`<span class="${s==='active'?'active-s':esc(s)}">${names[s]||esc(s)}</span>`;
let section='overview',rows=[];
async function api(path,opts={}){const r=await fetch('/api/'+path,{...opts,headers:{'content-type':'application/json'}});const d=await r.json().catch(()=>({}));if(!r.ok)throw new Error(d.error||'Falha na solicitação');return d}
function toast(s){$('toast').textContent=s;$('toast').classList.add('show');setTimeout(()=>$('toast').classList.remove('show'),3000)}
const btn=(act,id,label)=>`<button class="act" data-act="${act}" data-id="${esc(id)}">${label}</button>`;
const table=(head,body)=>body.length?`<div class="scroll"><table><tr>${head.map(h=>`<th>${h}</th>`).join('')}</tr>${body.map(r=>`<tr>${r.map(c=>`<td>${c}</td>`).join('')}</tr>`).join('')}</table></div>`:'<p class="muted">Nada encontrado.</p>';
const filter=opts=>`<form class="bar" id="search"><input name="q" placeholder="Buscar nome, ID ou código">${opts?`<select name="status"><option value="">Todos os status</option>${opts.map(o=>`<option value="${o}">${names[o]}</option>`).join('')}</select>`:''}<button class="act">Filtrar</button><button type="button" class="act" data-act="csv">Exportar CSV</button></form>`;
const sections={
 overview:{label:'Visão geral',async load(){const d=await api('admin/overview');const max=Math.max(1,...d.days.map(x=>x.total));
  const cards=[['Faturamento total',brl(d.revenue)],['Hoje',brl(d.today)],['Últimos 30 dias',brl(d.month)],['Ticket médio',brl(d.paid?d.revenue/d.paid:0)],['Pedidos pagos',`${d.paid} de ${d.orders}`],['Pendentes',d.pending],['Clientes',d.users],['Chaves ativas',d.licenses]];
  $('view').innerHTML=`<div class="cards">${cards.map(([k,v])=>`<div class="card">${k}<b>${v}</b></div>`).join('')}</div><div class="card">Vendas por dia (14 dias)<div class="bars">${d.days.map(x=>`<div style="height:${x.total/max*100}%" title="${x.day}: ${brl(x.total)}"></div>`).join('')}</div><p class="muted">${d.days.map(x=>`${x.day}: ${brl(x.total)}`).join(' · ')||'Sem vendas no período.'}</p></div>`+table(['Produto','Plano','Vendas','Total'],d.products.map(x=>[esc(x.product.toUpperCase()),esc(x.plan),x.sales,brl(x.total)]))}},
 orders:{label:'Pedidos',status:['pending','paid','failed'],draw:()=>table(['Data','Cliente','Plano','Valor','Status','Chave',''],rows.map(o=>[date(o.created_at),esc(o.username),esc(`${o.product.toUpperCase()} ${o.plan}`),brl(o.amount),badge(o.status),esc(o.license_key||'—'),btn('verify',o.id,'Verificar')]))},
 users:{label:'Clientes',draw:()=>table(['Cliente','Discord ID','Pedidos','Gasto','Chaves','Último acesso',''],rows.map(u=>[esc(u.global_name||u.username),esc(u.discord_id),u.orders,brl(u.spent),u.licenses,date(u.last_login),btn('give',u.discord_id,'Dar chave')]))},
 licenses:{label:'Chaves',status:['active','expired','revoked'],draw:()=>table(['Chave','Cliente','Plano','Status','Expira','Ações'],rows.map(l=>[esc(l.license_key),esc(l.username),esc(`${l.product.toUpperCase()} ${l.plan}`),badge(l.status),l.expires_at?date(l.expires_at):'Vitalício',btn('copy',l.license_key,'Copiar')+' '+btn('hwid',l.id,'Reset HWID')+' '+(l.status==='revoked'?btn('activate',l.id,'Reativar'):btn('revoke',l.id,'Revogar'))+(l.expires_at?' '+btn('extend',l.id,'+ Dias'):'')]))},
 generate:{label:'Gerar chave',async load(id=''){$('view').innerHTML=`<form class="bar" id="gen"><input name="discordId" placeholder="Discord ID do cliente" value="${esc(id)}" required><select name="product"><option value="v1">V1</option><option value="v2">V2</option></select><select name="plan"><option value="1d">1 Dia</option><option value="7d">7 Dias</option><option value="30d">30 Dias</option><option value="lifetime">Vitalício</option></select><button class="act">Gerar</button></form><p id="out"></p>`}},
 announcements:{label:'Anúncios',draw:()=>table(['Título','Mensagem','Status','Ações'],rows.map(a=>[esc(a.title),esc(a.body),a.active?'Ativo':'Pausado',btn('toggle',a.id,a.active?'Pausar':'Ativar')+' '+btn('delete',a.id,'Excluir')])),tools:'<form class="bar" id="ad"><input name="title" placeholder="Título" maxlength="100" required><input name="body" placeholder="Mensagem" maxlength="2000" required><button class="act">Publicar</button></form>'},
 audit:{label:'Registro de ações',draw:()=>table(['Data','Admin','Ação','Detalhe'],rows.map(x=>[date(x.created_at),esc(x.admin_name),esc(x.action),esc(x.detail)]))}
};
async function fetchRows(query=''){rows=(await api(`admin/${section}?${query}`)).rows;$('view').innerHTML=sections[section].draw()}
async function open(name,arg){section=name;const s=sections[name];$('title').textContent=s.label;document.querySelectorAll('#menu button').forEach(b=>b.classList.toggle('active',b.dataset.s===name));
 $('tools').innerHTML=s.tools||(s.draw&&name!=='audit'?filter(s.status):'');$('view').innerHTML='<p class="muted">Carregando…</p>';
 try{await(s.load?s.load(arg):fetchRows())}catch(e){$('view').textContent=e.message}}
function csv(){if(!rows.length)return;const cols=Object.keys(rows[0]);const cell=v=>{let s=String(v??'');if(/^[=+\-@]/.test(s))s="'"+s;return `"${s.replace(/"/g,'""')}"`};
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\ufeff'+[cols,...rows.map(r=>cols.map(c=>r[c]))].map(r=>r.map(cell).join(';')).join('\n')],{type:'text/csv'}));a.download=`${section}.csv`;a.click()}
document.addEventListener('submit',async e=>{e.preventDefault();const f=Object.fromEntries(new FormData(e.target));const button=e.target.querySelector('button');button.disabled=true;
 try{if(e.target.id==='search')await fetchRows(new URLSearchParams(f));
  if(e.target.id==='gen'){const d=await api('admin/licenses',{method:'POST',body:JSON.stringify(f)});$('out').textContent=`Chave gerada: ${d.key}`}
  if(e.target.id==='ad'){await api('admin/announcements',{method:'POST',body:JSON.stringify(f)});toast('Anúncio publicado.');await open('announcements')}}catch(x){toast(x.message)}button.disabled=false});
document.addEventListener('click',async e=>{const b=e.target.closest('[data-act],[data-s]');if(!b)return;if(b.dataset.s)return open(b.dataset.s);const{act,id}=b.dataset;
 try{if(act==='csv')return csv();if(act==='copy'){await navigator.clipboard.writeText(id);return toast('Chave copiada.')}if(act==='give')return open('generate',id);
  let body,path=`admin/${section}/${id}/${act}`,method='POST';
  if(act==='extend'){const days=prompt('Quantos dias adicionar?','7');if(!days)return;body=JSON.stringify({days})}
  if(['revoke','delete'].includes(act)&&!confirm('Confirmar esta ação?'))return;
  if(act==='delete'){path=`admin/announcements/${id}`;method='DELETE'}
  b.disabled=true;const d=await api(path,{method,body});toast(act==='verify'?`Status: ${names[d.status]||d.status}`:'Feito.');await fetchRows($('search')?new URLSearchParams(new FormData($('search'))):'')}catch(x){toast(x.message);b.disabled=false}});
(async()=>{try{const d=await api('me');if(!d.admin)throw new Error('Sua conta não tem o cargo de administrador.');$('who').textContent=d.user.global_name||d.user.username;
 $('menu').innerHTML=Object.entries(sections).map(([k,s])=>`<button data-s="${k}">${s.label}</button>`).join('');open('overview')}
 catch(e){$('title').textContent='Acesso restrito';$('view').innerHTML=`<p>${esc(e.message)}</p><p><a class="discord-btn" href="/api/auth/login">Entrar com Discord</a></p>`}})();
