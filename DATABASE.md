# PostgreSQL

A criação inicial está em `schema.sql` e em `database/migrations/001_initial.sql`. Rode o migrador, que usa um bloqueio transacional e aplica apenas arquivos pendentes registrados em `schema_migrations`. A extensão `btree_gist` sustenta as restrições de sobreposição em locações.

| Área | Tabelas |
| --- | --- |
| Acesso | `roles`, `users`, `user_permissions`, `sessions`, `login_limits` |
| Imóveis | `properties`, `units`, `residents`, `leases`, `listings` |
| Aluguéis | `rental_charges`, `rental_payments`, `pix_settings` |
| Manutenção | `maintenance_tickets`, `ticket_history`, `ticket_attachments` |
| Fotografias | `media`, `property_photos`, `listing_photos` |
| Trabalho | `work_sessions`, `work_days`, `work_settings`, `work_discounts`, `work_rent_settlements` |
| Administração | `app_settings`, `activity_logs` |

As chaves UUID, as chaves estrangeiras e as restrições preservam os vínculos. As datas de competência usam `date`. Eventos usam `timestamptz` e o dia operacional usa `America/Sao_Paulo`. Valores monetários usam `numeric`. A API calcula saldos e arredonda em centavos.

A cobrança registra valor, taxas e desconto próprios. Confirmar um pagamento bloqueia a cobrança na transação e verifica o saldo antes da inserção. Receber parcialmente preserva o valor em aberto.

Cada sessão registra o valor por hora vigente no início. O percentual do zelador fica registrado por dia de referência. O relatório calcula a parte do aluguel sobre o bruto das sessões até R$ 1.100,00 por profissional e mês. O cálculo considera as sessões desde o primeiro dia do mês antes de aplicar o filtro do relatório. Sessões que atravessam a meia-noite pertencem ao dia em que começaram. Cada desconto ativo reduz o pagamento pessoal, que conserva o sinal negativo quando fica devedor. Descontos excluídos são arquivados.

A trilha de auditoria registra as principais mutações e preserva identificadores, horário e autor. Backups dos objetos devem acompanhar backups do banco, pois o banco guarda somente metadados de fotos.

As migrações seguintes registram o contexto dos chamados e indexam os recebimentos por data. Para chamados antigos, o primeiro preenchimento usa o cadastro conhecido no momento da migração. Novos chamados guardam morador, telefone e endereço da abertura. As cobranças vencidas no período e os pagamentos recebidos no período são consultados separadamente.

A migração `005_maintenance_work_hours.sql` associa os atendimentos ao cronômetro existente. O próprio **Iniciar atendimento** abre a sessão quando o profissional está sem outra sessão. Se já houver uma sessão comum, ela continua contando. Pausar, cancelar ou concluir o chamado fecha a sessão que aquele atendimento abriu. Cada retomada abre uma nova sessão. Os lançamentos detalham a origem e o protocolo.

Um chamado antigo concluído pode receber horas pelo botão **Lançar horas do serviço**. O relatório soma somente trechos ainda não cobertos por sessões do mesmo profissional. Para ativar no Neon, execute o arquivo [NEON_SQL_EDITOR.sql](NEON_SQL_EDITOR.sql), que aplica as migrações pendentes.

A migração `006_work_rent_and_cleaning.sql` cria o perfil `cleaner` e a tabela `work_rent_settlements`. A Limpeza recebe o valor integral das horas na parte pessoal. A quitação confirmada pela Gestão registra o mês, o instante e o responsável. Depois desse registro, as sessões encerradas ou lançadas no mesmo mês passam integralmente à parte pessoal. O mês seguinte tem contagem própria.
