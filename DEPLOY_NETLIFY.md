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
| `MORGANA_SETUP_TOKEN` | Código aleatório de 32 a 128 caracteres sem espaços | Temporária. Cria a primeira conta pela tela de configuração. |
| `SUPABASE_URL` | `https://<referencia-do-projeto>.supabase.co` | Obrigatória para fotos. Use a URL do projeto. |
| `SUPABASE_BUCKET` | Nome do bucket privado criado por você, por exemplo `morgana-photos` | Obrigatória para fotos. O bucket precisa existir. |
| `SUPABASE_SERVICE_ROLE_KEY` | Chave de servidor `service_role` do mesmo projeto do Supabase | Obrigatória para fotos. Guarde como segredo. |

As três variáveis do Supabase são usadas juntas. O Supabase serve como armazenamento de arquivos. Contas e demais registros ficam no PostgreSQL do Neon. O telefone de atendimento no WhatsApp, o telefone público, o e-mail de contato, o PIX e o valor por hora são cadastrados na tela **Configurações** do Morgana.

`PORT`, `LOCAL_STORAGE_DIR`, `DEMO_DB_PORT`, `MORGANA_DEMO` e `SERVE_BUILD` pertencem ao ambiente local. A demonstração pública pode ser aberta em [morganakitnets.netlify.app/demo](https://morganakitnets.netlify.app/demo). Nenhuma variável privada deve usar o prefixo `VITE_`.

## Instalação pelo navegador

### 1. Inicialize o banco no Neon

No painel do Neon, abra o projeto e selecione a branch e o banco que o Morgana vai usar. Abra **SQL Editor**. No GitHub, abra [NEON_SQL_EDITOR.sql](NEON_SQL_EDITOR.sql), clique em **Raw** e copie o arquivo inteiro. Cole-o no editor do Neon e clique em **Run**.

A última consulta deve listar as migrações com seus nomes e datas. O script pula migrações já registradas. Use um banco dedicado ao Morgana. Se o editor indicar que já existem tabelas sem histórico, confirme a origem dessas tabelas antes de prosseguir.

### 2. Prepare o Netlify

Adicione `DATABASE_URL`, com a conexão **com pool** do mesmo banco e branch do Neon, e `APP_ORIGIN=https://morganakitnets.netlify.app`. Gere também um código aleatório de pelo menos **32 caracteres sem espaços** com seu gerenciador de senhas. Salve esse valor como a variável secreta `MORGANA_SETUP_TOKEN`, no contexto **Production** e escopo **Functions**, quando disponível.

Se for usar fotografias, no Supabase crie um bucket **privado** em **Storage**. Copie a URL do projeto, o nome do bucket e a chave de servidor legada `service_role` em **Project Settings → API Keys**. Use as variáveis `SUPABASE_URL`, `SUPABASE_BUCKET` e `SUPABASE_SERVICE_ROLE_KEY`. Os valores devem pertencer ao mesmo projeto.

Faça um novo deploy no Netlify e abra [o status da API](https://morganakitnets.netlify.app/api/health). O resultado esperado é `{"status":"ok"}`.

### 3. Crie seu login

Abra [a página de configuração inicial](https://morganakitnets.netlify.app/configurar-acesso). Informe o código salvo no Netlify, seu nome, seu e-mail e uma senha exclusiva de pelo menos 12 caracteres. O código e a senha da conta têm finalidades distintas.

Quando a conta for criada, remova `MORGANA_SETUP_TOKEN` no Netlify e faça um novo deploy. Entre na [tela de login](https://morganakitnets.netlify.app/) com o e-mail e a senha cadastrados. A criação pelo navegador se encerra assim que o banco tem um administrador.

Cadastre PIX, contatos, WhatsApp e valor por hora em **Configurações**. Crie as contas da proprietária em **Configurações** e as dos moradores em **Moradores**.

## Validar a publicação

1. No Netlify, rode um novo deploy da `main` após salvar as variáveis.
2. Abra [o status da API](https://morganakitnets.netlify.app/api/health). A resposta `{"status":"ok"}` confirma que a Function conseguiu consultar o banco migrado.
3. Entre com a conta recém-criada. Teste um cadastro, confirme a visibilidade de um anúncio e confira os escopos de uma segunda conta. Para testar fotos, envie um arquivo JPEG, PNG ou WebP de até 4 MB e confira a exibição.
4. Se houver 503 no status, confira o valor e o escopo de `DATABASE_URL`, aplique as migrações pendentes e consulte os logs da Function **api**. Se apenas alterações e login derem 403, confirme que a origem visitada coincide com `APP_ORIGIN`.

Para domínio próprio, atualize `APP_ORIGIN` para o domínio canônico de produção. Use um banco e um bucket isolados para homologação. Programe a retenção e teste a restauração do banco e das fotos em um ambiente separado antes de cadastrar dados reais.
