import { json, requireAdmin, newId, planNames, createKey, licenseExpiry, confirmOrder } from './core.js';

const log = (sql, a, action, detail) => sql`INSERT INTO audit_log(id,admin_id,admin_name,action,detail) VALUES(${newId()},${a.discord_id},${a.username},${action},${detail})`;

export async function adminRoutes(req, res, sql, p, url) {
  const a = await requireAdmin(req, res); if (!a) return;
  const [, area, id, action] = p.split('/');
  const b = req.body && typeof req.body === 'object' ? req.body : {};
  const q = (url.searchParams.get('q') || '').slice(0, 80);
  const like = `%${q}%`;
  const status = url.searchParams.get('status') || '';
  const get = req.method === 'GET', post = req.method === 'POST';

  if (get && area === 'overview') {
    const [totals] = await sql`SELECT
      COALESCE(SUM(amount) FILTER (WHERE status='paid'),0)::float AS revenue,
      COALESCE(SUM(amount) FILTER (WHERE status='paid' AND (paid_at AT TIME ZONE 'America/Sao_Paulo')::date=(NOW() AT TIME ZONE 'America/Sao_Paulo')::date),0)::float AS today,
      COALESCE(SUM(amount) FILTER (WHERE status='paid' AND paid_at>NOW()-INTERVAL '30 days'),0)::float AS "month",
      COUNT(*) FILTER (WHERE status='paid')::int paid, COUNT(*) FILTER (WHERE status='pending')::int pending, COUNT(*)::int orders FROM orders`;
    const [counts] = await sql`SELECT (SELECT COUNT(*) FROM users)::int users, (SELECT COUNT(*) FROM licenses WHERE status='active' AND (expires_at IS NULL OR expires_at>NOW()))::int licenses`;
    const days = await sql`SELECT to_char(paid_at AT TIME ZONE 'America/Sao_Paulo','DD/MM') AS day, SUM(amount)::float total FROM orders WHERE status='paid' AND paid_at>NOW()-INTERVAL '14 days' GROUP BY 1 ORDER BY MIN(paid_at)`;
    const products = await sql`SELECT product, plan, COUNT(*)::int sales, SUM(amount)::float total FROM orders WHERE status='paid' GROUP BY product,plan ORDER BY total DESC`;
    return json(res, 200, { ...totals, ...counts, days, products });
  }
  if (get && area === 'orders') return json(res, 200, { rows: await sql`SELECT o.id,u.username,o.discord_id,o.product,o.plan,o.amount,o.status,o.license_key,o.created_at,o.paid_at FROM orders o JOIN users u USING(discord_id)
    WHERE (${status}='' OR o.status=${status}) AND (u.username ILIKE ${like} OR o.discord_id ILIKE ${like} OR o.id ILIKE ${like}) ORDER BY o.created_at DESC LIMIT 500` });
  if (post && area === 'orders' && action === 'verify') {
    const [o] = await sql`SELECT * FROM orders WHERE id=${id}`;
    if (!o) return json(res, 404, { error: 'Pedido não encontrado.' });
    const result = await confirmOrder(sql, o);
    await log(sql, a, 'verificar pedido', `${id}: ${result.status}`);
    return json(res, 200, result);
  }
  if (get && area === 'users') return json(res, 200, { rows: await sql`SELECT u.discord_id,u.username,u.global_name,u.last_login,
    (SELECT COUNT(*) FROM orders o WHERE o.discord_id=u.discord_id)::int orders,
    (SELECT COALESCE(SUM(amount),0) FROM orders o WHERE o.discord_id=u.discord_id AND status='paid')::float spent,
    (SELECT COUNT(*) FROM licenses l WHERE l.discord_id=u.discord_id)::int licenses
    FROM users u WHERE u.username ILIKE ${like} OR u.global_name ILIKE ${like} OR u.discord_id ILIKE ${like} ORDER BY u.last_login DESC LIMIT 500` });
  if (get && area === 'licenses') return json(res, 200, { rows: await sql`SELECT * FROM (SELECT l.id,u.username,l.discord_id,l.product,l.plan,l.license_key,l.expires_at,l.created_at,
    CASE WHEN l.status='active' AND l.expires_at<NOW() THEN 'expired' ELSE l.status END AS status FROM licenses l JOIN users u USING(discord_id)) x
    WHERE (${status}='' OR status=${status}) AND (username ILIKE ${like} OR discord_id ILIKE ${like} OR license_key ILIKE ${like}) ORDER BY created_at DESC LIMIT 500` });
  if (post && area === 'licenses' && !id) {
    const { discordId, product, plan } = b;
    if (!['v1','v2'].includes(product) || !Object.hasOwn(planNames, plan) || !discordId) return json(res, 400, { error: 'Informe produto, plano e Discord ID.' });
    const u = await sql`SELECT 1 FROM users WHERE discord_id=${discordId}`;
    if (!u.length) return json(res, 404, { error: 'O cliente precisa entrar no site primeiro.' });
    const key = await createKey({ product, plan, note: `Manual | ${discordId}` });
    await sql`INSERT INTO licenses(id,discord_id,product,plan,license_key,expires_at) VALUES(${newId()},${discordId},${product},${plan},${key},${licenseExpiry(plan)})`;
    await log(sql, a, 'gerar chave', `${product} ${plan} para ${discordId}`);
    return json(res, 201, { key });
  }
  if (post && area === 'licenses' && ['revoke','activate','extend','hwid'].includes(action)) {
    const days = Math.trunc(Number(b.days));
    if (action === 'extend' && !(days >= 1 && days <= 3650)) return json(res, 400, { error: 'Informe de 1 a 3650 dias.' });
    if (action === 'extend') await sql`UPDATE licenses SET expires_at=GREATEST(expires_at,NOW())+make_interval(days => ${days}::int) WHERE id=${id} AND expires_at IS NOT NULL`;
    else if (action === 'hwid') await sql`UPDATE licenses SET hwid=NULL WHERE id=${id}`;
    else await sql`UPDATE licenses SET status=${action === 'revoke' ? 'revoked' : 'active'} WHERE id=${id}`;
    await log(sql, a, { revoke: 'revogar chave', activate: 'reativar chave', extend: `estender ${days} dias` }[action] || 'desvincular dispositivo', id);
    return json(res, 200, { ok: true });
  }
  if (area === 'announcements') {
    if (get) return json(res, 200, { rows: await sql`SELECT * FROM announcements ORDER BY created_at DESC LIMIT 100` });
    if (post && !id) {
      if (!b.title?.trim() || !b.body?.trim()) return json(res, 400, { error: 'Título e mensagem obrigatórios.' });
      await sql`INSERT INTO announcements(id,title,body) VALUES(${newId()},${String(b.title).slice(0,100)},${String(b.body).slice(0,2000)})`;
    } else if (post && action === 'toggle') await sql`UPDATE announcements SET active=NOT active WHERE id=${id}`;
    else if (req.method === 'DELETE' && id) await sql`DELETE FROM announcements WHERE id=${id}`;
    else return json(res, 404, { error: 'Rota não encontrada.' });
    await log(sql, a, 'anúncio', `${req.method} ${id || b.title}`);
    return json(res, 200, { ok: true });
  }
  if (get && area === 'audit') return json(res, 200, { rows: await sql`SELECT created_at,admin_name,action,detail FROM audit_log ORDER BY created_at DESC LIMIT 300` });
  return json(res, 404, { error: 'Rota não encontrada.' });
}
