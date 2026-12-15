# Arquitetura

React, TypeScript e Vite renderizam os painéis de cada perfil e a vitrine. `src/services.ts` centraliza as chamadas ao backend. Os componentes de formulário, tabelas, estados vazios e navegação são compartilhados. A PWA registra um service worker que armazena somente fontes e bundles estáticos versionados.

A API REST em `backend/app.mjs` usa Express e valida entradas com Zod. A mesma aplicação HTTP roda integrada ao Vite no desenvolvimento e pelo adaptador `backend/functions/api.mjs` no Netlify. As regras de domínio estão nos modelos, nas rotas e nas restrições SQL. O navegador recebe dados pelo prefixo `/api/` na mesma origem.

A vitrine usa projeções públicas específicas do banco. Nenhuma consulta administrativa é reaproveitada como resposta pública. O portal resolve cadastro e locação pela sessão autenticada. As fotos usam endpoints autorizados, com acesso ao provedor feito pelo servidor.

O PostgreSQL é a fonte dos registros, do estado de autenticação, dos relacionamentos e dos dados usados pelos painéis. `StorageProvider` é a fronteira para provedores de objetos. O disco local é usado para testes e demonstração. Em produção, o adaptador implementado usa um bucket privado Supabase.
