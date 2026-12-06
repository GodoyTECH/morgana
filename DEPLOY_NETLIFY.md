# Morgana Kitnets no Netlify

O site deste projeto é `https://morganakitnets.netlify.app`. A demonstração pública em `/demo` funciona com o repositório conectado, build concluído e a Function `api` publicada. Ela usa dados fictícios e dispensa todas as variáveis de banco e armazenamento abaixo.

## Configurações do site

No Netlify, conecte este repositório em **Project configuration → Build & deploy → Continuous deployment**.

| Campo | Valor |
| --- | --- |
| Repositório | `GodoyTECH/morgana` |
| Branch de produção | `main` |
| Diretório base | Raiz do repositório, campo em branco |
| Diretório do pacote | Em branco |
| Comando de build | `npm run build` |
| Diretório de publicação | `dist` |
| Diretório das Functions | `backend/functions` |
| Versão do Node no build | `24`, definida em `netlify.toml` e `.node-version` |
| Empacotador das Functions | `esbuild`, definido em `netlify.toml` |

O `netlify.toml` também configura as rotas `/api/*`, a navegação da SPA e os cabeçalhos HTTP. Se houver ajustes conflitantes na interface do Netlify, confira a configuração efetiva no detalhe do deploy.

## Variáveis de produção

Em **Project configuration → Environment variables**, adicione as variáveis abaixo. Use o contexto **Production**. Se a interface permitir escolher o escopo, selecione **Functions**. Se o plano usar um escopo único, evite definir `NODE_ENV=production` globalmente no build, pois o npm pode omitir dependências de desenvolvimento. A Function do Morgana ativa as proteções de produção por padrão.

| Variável | Valor no seu site | Uso |
| --- | --- | --- |
| `APP_ORIGIN` | `https://morganakitnets.netlify.app` | Obrigatória para alterações e login na gestão. Use a origem real, sem barra final. |
| `DATABASE_URL` | URL do endpoint com pool do **Neon**, copiada do painel do banco | Obrigatória para contas e dados reais. Guarde como segredo. |
| `SUPABASE_URL` | `https://<referencia-do-projeto>.supabase.co` | Obrigatória para fotos. Use a URL do projeto. |
| `SUPABASE_BUCKET` | Nome do bucket privado criado por você, por exemplo `morgana-photos` | Obrigatória para fotos. O bucket precisa existir. |
| `SUPABASE_SERVICE_ROLE_KEY` | Chave de servidor `service_role` do mesmo projeto do Supabase | Obrigatória para fotos. Guarde como segredo. |

As três variáveis do Supabase são usadas juntas. O Supabase serve como armazenamento de arquivos. Contas e demais registros ficam no PostgreSQL do Neon. O telefone de atendimento no WhatsApp, o telefone público, o e-mail de contato, o PIX e o valor por hora são cadastrados na tela **Configurações** do Morgana.

`PORT`, `LOCAL_STORAGE_DIR`, `DEMO_DB_PORT`, `MORGANA_DEMO` e `SERVE_BUILD` pertencem ao ambiente local. A demonstração pública pode ser aberta em [morganakitnets.netlify.app/demo](https://morganakitnets.netlify.app/demo). Nenhuma variável privada deve usar o prefixo `VITE_`.

## Criar o banco e a primeira conta

1. No Neon, crie ou escolha o banco de produção. Obtenha uma conexão **direta** com TLS e permissão de migração. Consulte [NEON_SETUP.md](NEON_SETUP.md).
2. Num terminal confiável, na raiz do repositório, rode `npm ci`. Crie um arquivo local `.env` com `DATABASE_URL` apontando para a conexão **direta**. O Git ignora esse arquivo.
3. Rode `npm run migrate`. O migrador instala as tabelas e aplica somente as versões pendentes.
4. Crie a conta inicial com uma senha exclusiva de pelo menos 12 caracteres. No Bash, use os comandos abaixo, trocando o e-mail pelo seu.

```bash
read -rs morgana_initial_password
printf '%s' "$morgana_initial_password" | npm run create-user -- admin admin@exemplo.com "Administração"
unset morgana_initial_password
```

No PowerShell, uma opção é usar a entrada segura do terminal.

```powershell
$MorganaPassword = Read-Host "Senha temporária do Morgana" -AsSecureString
([System.Net.NetworkCredential]::new('', $MorganaPassword).Password) | npm.cmd run create-user -- admin admin@exemplo.com "Administração"
Remove-Variable MorganaPassword
```

A aplicação exige a troca da senha no primeiro acesso. Crie contas da proprietária em **Configurações** e contas de moradores nas fichas de **Moradores**.

## Validar a publicação

1. No Netlify, rode um novo deploy da `main` após salvar as variáveis.
2. Abra [o status da API](https://morganakitnets.netlify.app/api/health). A resposta `{"status":"ok"}` confirma que a Function conseguiu consultar o banco migrado.
3. Entre com a conta recém-criada. Teste um cadastro, confirme a visibilidade de um anúncio e confira os escopos de uma segunda conta. Para testar fotos, envie um arquivo JPEG, PNG ou WebP de até 4 MB e confira a exibição.
4. Se houver 503 no status, confira o valor e o escopo de `DATABASE_URL`, aplique as migrações pendentes e consulte os logs da Function **api**. Se apenas alterações e login derem 403, confirme que a origem visitada coincide com `APP_ORIGIN`.

Para domínio próprio, atualize `APP_ORIGIN` para o domínio canônico de produção. Use um banco e um bucket isolados para homologação. Programe a retenção e teste a restauração do banco e das fotos em um ambiente separado antes de cadastrar dados reais.
