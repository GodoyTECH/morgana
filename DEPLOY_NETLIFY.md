# Deploy no Netlify

1. Envie o código para o seu repositório e conecte-o ao Netlify.
2. Use a raiz como diretório base. `netlify.toml` declara o comando `npm run build`, publica `dist`, empacota as Functions e direciona a SPA e a API.
3. Crie e migre o banco conforme [NEON_SETUP.md](NEON_SETUP.md). Cadastre a conta de administração com a CLI nas instruções do [README](README.md).
4. Cadastre no Netlify, no escopo Functions, `NODE_ENV=production`, `APP_ORIGIN=https://seu-dominio` e `DATABASE_URL`. `APP_ORIGIN` deve ser a origem exata usada pelos visitantes, sem barra no final. Defina valores próprios para ambientes de teste e produção.
5. Configure [o armazenamento privado](STORAGE_SETUP.md) para habilitar anexos e fotos. Cadastre o WhatsApp de atendimento, o contato público e a chave PIX no painel.
6. Faça o deploy e confira o resultado de `GET /api/health`. Em seguida valide login via HTTPS, sessão, um cadastro de teste, visibilidade da vitrine e fotos privadas com uma segunda conta. Use uma branch e um banco isolados para dados de validação.

A aplicação da Function transforma falhas em respostas sem detalhes do banco. Use os logs do Netlify para diagnosticar falhas. Variáveis privadas são lidas somente pelo backend.

A validação automatizada roda o adaptador no ambiente local. Um deploy real depende da configuração do usuário no Netlify, Neon e armazenamento.
