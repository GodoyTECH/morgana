# Armazenamento de imagens

Crie um bucket privado no Supabase e configure `SUPABASE_URL`, `SUPABASE_BUCKET` e `SUPABASE_SERVICE_ROLE_KEY` no ambiente das Functions. Preserve a chave no servidor. O adaptador faz chamadas HTTPS ao bucket pelo backend e mantém URLs privadas sem expor a chave na interface.

A interface aceita JPEG, PNG e WebP de até 4 MB por arquivo, com verificação do formato no backend. A interface pode selecionar várias fotografias e envia um arquivo por requisição. O painel permite consultar e ordenar fotos e remover as imagens de imóveis e anúncios. As fotos de chamados ficam preservadas como parte do histórico. O acesso público a fotos de anúncios é reavaliado em cada leitura.

Para implantar com outro provedor, implemente os métodos `put`, `get` e `remove` de `StorageProvider`, depois registre o adaptador em `storage()`. Chaves de objetos devem permanecer estáveis. Ao fazer backups ou migrar os metadados, inclua os objetos correspondentes. Se a remoção física falhar, reconcilie o objeto privado pelo identificador técnico presente no log.

A opção `LOCAL_STORAGE_DIR` permite testar a interface em desenvolvimento. Uma implantação de produção sem armazenamento configurado retorna erro claro ao tentar anexar arquivos.
