# Segurança

- Nunca comite `.env`, tokens Discord, chaves MisticPay, `SESSION_SECRET`, `MISTIC_WEBHOOK_SECRET` ou `LICENSE_ADMIN_TOKEN`.
- Rotacione imediatamente qualquer segredo que tenha sido enviado em chat, issue ou repositório.
- O painel admin verifica o cargo via Discord API no backend em cada rota.
- O webhook deve usar um segredo aleatório longo no path e HTTPS.
- Configure limites de uso/WAF na Vercel e monitore falhas de autenticação/pagamento.
- Restrinja acesso ao banco e faça backups periódicos.
