# Armazenamento de imagens

No projeto do Supabase, abra **Storage → New bucket**. Use o nome `morgana-photos` e deixe **Public bucket** desativado. Se configurar os tipos de arquivo aceitos, permita `image/jpeg`, `image/png` e `image/webp`.

No Netlify, abra **Project configuration → Environment variables** e crie estas variáveis com o escopo **Functions** e o contexto **Production**.

| Variável | Valor |
|---|---|
| `SUPABASE_URL` | URL do projeto, como `https://seu-projeto.supabase.co` |
| `SUPABASE_BUCKET` | `morgana-photos` |
| `SUPABASE_SERVICE_ROLE_KEY` | Chave legada `service_role` em **Project Settings → API Keys** no Supabase. Marque **Contains secret values** no Netlify. |

Após salvar, gere um novo deploy no Netlify. A conexão com o Neon continua em `DATABASE_URL`. O backend acessa o bucket privado e autoriza cada leitura de imagem.

A interface aceita JPEG, PNG e WebP de até 4 MB por arquivo, com verificação do formato no backend. A interface pode selecionar várias fotografias e envia um arquivo por requisição. O painel permite consultar e ordenar fotos e remover as imagens de imóveis e anúncios. As fotos de chamados ficam preservadas como parte do histórico. O acesso público a fotos de anúncios é reavaliado em cada leitura.

Para implantar com outro provedor, implemente os métodos `put`, `get` e `remove` de `StorageProvider`, depois registre o adaptador em `storage()`. Chaves de objetos devem permanecer estáveis. Ao fazer backups ou migrar os metadados, inclua os objetos correspondentes. Se a remoção física falhar, reconcilie o objeto privado pelo identificador técnico presente no log.

A opção `LOCAL_STORAGE_DIR` permite testar a interface em desenvolvimento. Uma implantação de produção sem armazenamento configurado retorna erro claro ao tentar anexar arquivos.
