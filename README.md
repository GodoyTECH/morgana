# Morgana Kitnets

Plataforma de gestão de imóveis, locações, moradores, cobranças e manutenção. O mesmo PostgreSQL atende ao painel, ao portal do morador e à vitrine pública.

## Demonstração local

Requer Node.js 22.12 ou superior e npm. No Codex Cloud, use o checkout existente em `/workspace/morgana`.

```bash
npm ci
npm run demo
```

Abra o aplicativo na porta 3000. A tela de login da demonstração oferece atalhos para Administração, Proprietária e Moradora. A vitrine fica em `/vitrine`. Imóveis, fotos, contas e valores de exemplo são carregados exclusivamente nesse modo, em um PostgreSQL local em `.morgana/`. A pasta é ignorada no Git. Use apenas dados simulados na demonstração.

## Instalação no Netlify pelo navegador

Use o [guia de implantação](DEPLOY_NETLIFY.md#instalação-pelo-navegador) para preparar o banco no Neon SQL Editor e criar a primeira conta de administração no site.

## Desenvolvimento com seu PostgreSQL

1. Copie `.env.example` para `.env` e configure `DATABASE_URL`.
2. Execute `npm run migrate`.
3. Crie a conta inicial com uma senha entregue via entrada padrão. Exemplo para Bash

```bash
read -rs morgana_initial_password
printf '%s' "$morgana_initial_password" | npm run create-user -- admin admin@exemplo.com "Administração"
unset morgana_initial_password
```

4. Execute `npm run dev`. A senha temporária deve ser redefinida no primeiro acesso. Para recuperar a conta interna, execute a mesma operação autenticada no banco com o argumento final `--reset`.

## Validação

- `npm test` usa um PostgreSQL isolado e verifica permissões, registros, valores e persistência.
- `npm run build` valida os tipos e gera `dist/`.
- `MORGANA_BROWSER=/usr/bin/chromium npm run test:browser` executa os fluxos de navegação contra a demonstração em execução. O navegador embutido do Playwright pode ser instalado com `npx playwright install chromium`.
- Os testes de navegador usam dados da demonstração e podem registrar uma sessão de trabalho curta.

## Operação e implantação

- [Módulos e fluxos](docs/MODULOS.md)
- [Arquitetura](ARCHITECTURE.md)
- [Banco e regras](DATABASE.md)
- [Deploy no Netlify](DEPLOY_NETLIFY.md)
- [Configuração do Neon](NEON_SETUP.md)
- [Armazenamento de fotos](STORAGE_SETUP.md)
- [Segurança e privacidade](SECURITY.md)
- [Continuidade no Codex](MIGRATION_CODEX.md)

## Demonstração pública sem banco

A rota `/demo` mostra o painel em modo de consulta e carrega os dados fictícios em uma única requisição `GET /api/demo`. Essa rota funciona em um deploy no Netlify sem configurar o PostgreSQL, sem cadastro e sem senha.

## Instalar no celular

Entre com sua conta no portal e toque em **Instalar app** no topo. A instalação usa um nome, ícone e endereço para cada perfil

| Perfil | Atalho | Endereço inicial |
| --- | --- | --- |
| Gestão e proprietária | Gestão | `/app/gestao/` |
| Zelador | Zelador | `/app/zelador/` |
| Morador | Morador | `/app/morador/` |

No Chrome do Android, use **Instalar agora** quando o navegador oferecer o diálogo. No Safari do iPhone, use **Compartilhar → Adicionar à Tela de Início**. Para adicionar outro atalho, abra a URL dele no navegador e entre com uma conta desse perfil. Cada aplicativo tem uma sessão própria. No primeiro uso pela tela inicial, o iPhone pode pedir login novamente.

O funcionamento exige HTTPS no site publicado e conexão com a API para consultar ou alterar dados.
