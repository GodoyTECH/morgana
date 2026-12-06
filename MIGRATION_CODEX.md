# Continuidade no Codex

Use o checkout já existente em `/workspace/morgana`. Cada tarefa Cloud é isolada. Rode `npm ci`, `npm test` e `npm run build` na raiz. Para inspecionar o fluxo sem credenciais externas, inicie `npm run demo` na porta 3000 e confira `/api/health`, login e `/vitrine`.

Antes de promover alterações para produção, valide o fluxo em um banco separado no Neon, com o armazenamento externo configurado e as variáveis no escopo Functions. Rode as novas migrações de forma aditiva, mantenha a versão anterior do deploy disponível e valide a possibilidade de restaurar o banco e os objetos relacionados.

Testes locais cobrem PostgreSQL e o adaptador da Function. Valide também um deploy de homologação, o fornecedor de armazenamento real, WhatsApp com o número configurado e dispositivos Android e iOS físicos quando disponíveis. Mantenha dados de teste e demonstração em bases separadas. Consulte [os módulos](docs/MODULOS.md), [segurança](SECURITY.md) e [deploy](DEPLOY_NETLIFY.md).
