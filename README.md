# Chroma Xit — Loja + Painel Administrativo

Projeto preparado para Vercel (frontend estático + funções Node.js), PostgreSQL/Neon, autenticação Discord, checkout PIX MisticPay e área administrativa autorizada por cargo no servidor Discord.

## O que está incluído

- Loja responsiva inspirada nas referências enviadas, com V1/V2 e planos de 1, 7, 30 dias e vitalício.
- Valores iniciais conforme `config.py` e imagens: V1 R$ 5/15/30/60; V2 R$ 10/30/60/120. Os preços ficam centralizados em `core.js`.
- OAuth2 Discord (identify), sessão assinada em cookie HttpOnly/Secure/SameSite.
- Checagem de cargo administrativo diretamente na API do Discord, no servidor `1583537560565579899` e cargo `1583538162653855844`.
- Checkout MisticPay, PIX copia-e-cola/QR, consulta de pagamento e webhook com caminho secreto.
- Área do cliente com pedidos e licenças.
- Painel admin com métricas, pedidos, clientes, licenças, geração manual/revogação de chaves e anúncios.
- Integração opcional com a License API existente (`LICENSE_API_URL` + `LICENSE_ADMIN_TOKEN`). Se não configurada, a loja gera e guarda chaves próprias `CX-...`.

## Modo manutenção

Defina `MAINTENANCE=1` nas variáveis da Vercel e faça um redeploy: a loja passa a redirecionar para `/manutencao` e novas compras são bloqueadas. Volte para `0` (ou apague) e faça outro redeploy para reabrir. O link do Discord da página de manutenção fica em `manutencao.html` e `manutencao.js`; o tempo da barra, em `TEMPO_CARREGAMENTO` (`carregamento.js`).

## Painel administrativo (`/admin`)

Acesso só para quem tem o cargo definido em `DISCORD_ADMIN_ROLE_ID`. Inclui visão geral com faturamento, pedidos (busca, filtro, verificação na MisticPay), clientes, chaves (revogar, reativar, estender), geração manual, anúncios, registro de ações e exportação CSV.

**Atualizando um banco existente:** rode o `schema.sql` novamente antes do deploy (cria a tabela `audit_log` sem apagar dados).

Com a License API externa, revogar, reativar e estender alteram só o registro da loja, não a API externa.

## Área do cliente (`/conta`)

Tempo restante em tempo real, cópia da chave, histórico, retomada de PIX pendente, troca de dispositivo (1 vez a cada 24h) e renovação (soma o tempo à mesma chave; indisponível com `LICENSE_API_URL`).

## Validar chave no seu aplicativo

`POST https://SEU-DOMINIO/api/license/validate` com `{"key":"CX-...","hwid":"id-do-computador"}`. A primeira validação vincula o dispositivo. Resposta: `valid`, `product`, `plan`, `expiresAt`, `secondsLeft`, ou `reason`. Vale para as chaves guardadas na loja. Configure um limite de requisições no Firewall da Vercel.

**Atualização:** rode o `schema.sql` de novo antes do deploy.

## Deploy na Vercel

1. Suba este projeto para um repositório privado no GitHub e importe-o na Vercel.
2. Crie um banco PostgreSQL (Neon ou Vercel Postgres) e copie a connection string para `DATABASE_URL`.
3. Execute o conteúdo de `schema.sql` no SQL Editor do banco (pode ser repetido sem apagar dados).
4. Crie uma aplicação no [Discord Developer Portal](https://discord.com/developers/applications):
   - OAuth2 Redirect URL: `https://SEU-DOMINIO/api/auth/callback`
   - Escopo usado: `identify`.
   - Crie/adicione um bot ao servidor e habilite-o com permissão de consultar membros. Copie o Bot Token para `DISCORD_BOT_TOKEN`.
5. Na Vercel, configure todas as variáveis do `.env.example` (Production, Preview se necessário e Development). Gere `SESSION_SECRET` e `MISTIC_WEBHOOK_SECRET` com valores aleatórios longos.
6. No painel MisticPay, crie uma Access Key `pk_...` / `sk_...` com os escopos `TRANSACTION_CREATE` e `TRANSACTION_READ`. Cadastre como `MISTIC_CLIENT_ID` e `MISTIC_CLIENT_SECRET`.
7. Defina `APP_URL` e `DISCORD_REDIRECT_URI` com seu domínio real, faça deploy e teste com uma compra de baixo valor.

### Variáveis obrigatórias

`DATABASE_URL`, `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET`, `DISCORD_REDIRECT_URI`, `DISCORD_BOT_TOKEN`, `DISCORD_GUILD_ID`, `DISCORD_ADMIN_ROLE_ID`, `SESSION_SECRET`, `MISTIC_CLIENT_ID`, `MISTIC_CLIENT_SECRET`, `MISTIC_WEBHOOK_SECRET`, `APP_URL`.

### Licenças

Para continuar usando sua API BSKeys/License API, configure `LICENSE_API_URL` e `LICENSE_ADMIN_TOKEN`. A aplicação chama `POST /api/admin/keys` no backend depois de confirmar o pagamento. O token administrativo nunca vai para o navegador. Sem essas variáveis, é usado o gerador interno da loja. Não configure os dois geradores ao mesmo tempo sem decidir qual será a fonte oficial das licenças do seu aplicativo.

## MisticPay / webhook

A URL que deve ser cadastrada/enviada à MisticPay é:

`https://SEU-DOMINIO/api/webhook/SEU_MISTIC_WEBHOOK_SECRET`

O endpoint valida o segredo imprevisível no caminho e trata o mesmo evento sem emitir uma segunda licença quando o pedido já está pago. A documentação pública consultada descreve o payload e a entrega repetida, mas não documenta uma assinatura HMAC do webhook; por isso o segredo no caminho é uma camada adicional. O botão “Já paguei” também consulta `/api/transactions/check` no servidor, sem confiar somente no webhook.

## Observações importantes

- A MisticPay informa que não oferece sandbox; teste com valor baixo em produção.
- O CPF do pagador é exigido pela rota de criação de transação descrita na documentação MisticPay. Ele é enviado somente ao provedor no momento de criar a cobrança; não é persistido nesta aplicação.
- O banco é obrigatório para sessões, clientes, pedidos, anúncios e licenças. Não há armazenamento em memória como fallback.
- O painel admin não confia em IDs enviados pelo frontend: o backend consulta o membro do Discord e verifica o cargo em cada endpoint administrativo.
- O projeto não contém nenhum token ou segredo real do `config.py`. Use somente variáveis secretas na Vercel. Revogue os segredos que foram enviados em arquivos compartilhados.
- O webhook e o endpoint de consulta de pagamento emitem a chave após confirmação. Para uma integração de licença externa, a API externa deve estar disponível e aceitar o token administrativo.

## Desenvolvimento local

```bash
cp .env.example .env.local
npm install
npx vercel@latest dev
```

Configure o banco e rode `schema.sql` antes de testar. Para OAuth local, use a URL de callback que estiver configurada no Discord e em `DISCORD_REDIRECT_URI`.

## Endpoint para aplicativo Android (Chroma Xit)

O endpoint `POST /api/license/validate` valida chaves da tabela `licenses`, faz o primeiro vínculo do HWID e recusa uso em outro dispositivo. Aceita `{"key":"...","hwid":"..."}` e, por compatibilidade de nomes, `{"licenseKey":"...","deviceId":"..."}`. Também há alias `POST /api/v1/license/validate`.

**Atenção:** isso habilita a validação da licença, não a distribuição do payload do aplicativo Astryx.
