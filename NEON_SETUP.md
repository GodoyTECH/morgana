# Banco Neon

1. Crie um projeto PostgreSQL e uma branch exclusiva para homologação.
2. Obtenha a URL com TLS do Neon. Use uma conexão direta com permissão para migrações e extensão `btree_gist`. Mantenha a verificação TLS usando `sslmode=verify-full` ou a configuração de confiança oficial do ambiente.
3. Defina `DATABASE_URL` em um ambiente de administração confiável. Rode `npm ci` e `npm run migrate` na raiz.
4. Para a Function, use a URL do endpoint com pool do Neon e uma credencial de aplicação com privilégios limitados às tabelas e sequências necessárias. Use uma conta separada para DDL.
5. Provisionar as contas internas segue o [README](README.md). Teste o login, confirme a associação de um morador à unidade e verifique `/api/health`.

Defina a retenção e recuperação de acordo com seu plano do Neon. Para verificar restauração, recupere primeiro em uma branch separada e consulte totais, sessões, cobranças e referências de imagens.
