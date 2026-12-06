# Segurança e privacidade

- A senha é validada no backend e armazenada com bcrypt, custo 12. Sessões usam tokens aleatórios, dos quais o banco conserva o hash, com validade de 12 horas. Em produção o cookie tem prefixo `__Host-`, `Secure`, `HttpOnly` e `SameSite=Lax`.
- As requisições de escrita passam por verificação de origem e tipo. O login tem limites persistentes por conta e IP. A API valida payloads com Zod, usa parâmetros SQL e mantém as páginas autenticadas e resultados da API fora do cache do service worker.
- A administração tem permissão operacional completa. A proprietária consulta a gestão e pode registrar descontos. Alterações em locação, manutenção e configurações dependem das permissões adicionais atribuídas pela administração. O morador acessa sua própria locação e seus chamados, vinculados no servidor.
- Ao encerrar a locação, as sessões do morador são revogadas. A redefinição administrativa emite uma senha temporária entregue por um canal seguro e exige alteração no primeiro acesso. A conta administrativa pode ser recuperada pela CLI, com acesso ao banco. O envio de e-mail para recuperação depende de integração futura.
- A vitrine só serve unidades publicadas, disponíveis e de imóveis ativos. O endereço completo e os dados dos moradores são omitidos. As fotos de manutenção são privadas e todos os uploads têm tamanho e formato limitados.
- O WhatsApp abre uma mensagem preenchida após a persistência do chamado. O morador deve confirmar o envio. Pagamentos têm confirmação administrativa.
- A política inicial está em `/privacidade`. Antes de utilizar dados reais, a organização deve preencher seu contato, validar a política e definir prazos de retenção, bases legais, tratamento de solicitações e restauração de backups conforme sua operação.
