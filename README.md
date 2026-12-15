# Morgana Kitnets

Plataforma de gestão de imóveis, locações, moradores, cobranças e manutenção. O mesmo PostgreSQL atende ao painel, ao portal do morador e à vitrine pública.

## Comece pelo seu perfil

| Perfil | Onde abrir | O que pode fazer |
| --- | --- | --- |
| Gestão | `/app/gestao/` | Administrar imóveis, locações, moradores, cobranças, manutenção, horas, descontos, relatórios e configuração. |
| Proprietária | `/app/gestao/` | Consultar a operação e gerenciar descontos. A Gestão pode conceder permissões adicionais para imóveis, manutenção e configurações. |
| Zelador | `/app/zelador/` | Registrar e corrigir as próprias horas encerradas, lançar adiantamentos, atender chamados e consultar o calendário. |
| Limpeza | `/app/limpeza/` | Registrar e corrigir as próprias horas, lançar adiantamentos, atender chamados e consultar o calendário. Toda a remuneração bruta vai para a parte pessoal. |
| Morador | `/app/morador/` | Consultar a própria locação, copiar dados PIX e acompanhar solicitações da própria unidade. |
| Visitante | `/vitrine` | Pesquisar anúncios de unidades disponíveis e consultar os contatos cadastrados. |

## Fechamento de horas e descontos

O aluguel do zelador é calculado sobre o **valor bruto das horas**, pelo percentual vigente no registro, até **R$ 1.100,00 por mês**. Ao atingir o teto ou quando a Gestão confirma a quitação em **Controle de horas**, todo o valor das horas seguintes daquele mês vai para a parte pessoal. A contagem começa do zero no mês seguinte. Para a Limpeza, todo o valor bruto vai para a parte pessoal desde a primeira hora.

A parte pessoal absorve descontos e adiantamentos. Se os descontos passarem da parte pessoal, o **Pagamento pessoal** fica negativo. Com R$ 200,00 de horas, 50% para aluguel e R$ 120,00 de descontos, o aluguel fica em R$ 100,00 e o pagamento pessoal em **−R$ 20,00**, enquanto houver saldo a destinar ao aluguel naquele mês.

Em **Controle de horas** e **Relatórios**, use **Todos os meses** para somar períodos. O relatório aplica o teto separadamente a cada mês, mesmo ao filtrar apenas um dia. Sessões que atravessam a meia-noite pertencem à data de início.

Se o total de descontos estiver zerado, confirme o zelador e a data de referência. Um fechamento antigo pode estar salvo apenas no histórico. Em **Gestão → Descontos**, use **Importar descontos do fechamento** se ele estiver disponível. Confirme que a aba mostra as linhas e o total depois da importação. Confira também se o banco consultado pelo site é o mesmo banco e branch do SQL Editor do Neon.

## Tutoriais por função

<!-- TUTORIAIS:INICIO -->

No primeiro acesso, o aviso **Ver tutoriais** abre a central do seu perfil. Depois, use **Tutoriais** no menu ou **Como usar** na própria tela ou formulário. As imagens são capturas das respectivas seções da demonstração com dados fictícios.

- [Entrar na plataforma](#tutorial-login)
- [Criar a primeira conta](#tutorial-first-access)
- [Recuperar o acesso da Gestão](#tutorial-recovery)
- [Visão geral](#tutorial-dashboard)
- [Cadastrar e consultar imóveis](#tutorial-properties)
- [Cadastrar e consultar unidades](#tutorial-units)
- [Cadastrar moradores e liberar acesso](#tutorial-residents)
- [Criar, editar e encerrar locações](#tutorial-leases)
- [Gerenciar cobranças de aluguel](#tutorial-rentals)
- [Confirmar recebimentos](#tutorial-payment)
- [Publicar anúncios](#tutorial-listings)
- [Enviar e organizar fotografias do anúncio](#tutorial-photos)
- [Adicionar fotografias do imóvel](#tutorial-property-photos)
- [Acompanhar chamados de manutenção](#tutorial-maintenance)
- [Registrar e concluir um atendimento](#tutorial-service)
- [Controlar e corrigir horas trabalhadas](#tutorial-hours)
- [Consultar o calendário de trabalho](#tutorial-calendar)
- [Registrar descontos e adiantamentos](#tutorial-discounts)
- [Importar descontos de um fechamento](#tutorial-closing)
- [Consultar e exportar relatórios](#tutorial-reports)
- [Auditar lançamentos do zelador](#tutorial-history)
- [Configurar remuneração, contatos e acessos](#tutorial-settings)
- [Consultar aluguel e PIX](#tutorial-resident)
- [Solicitar manutenção pelo portal](#tutorial-support)
- [Buscar uma kitnet](#tutorial-catalog)
- [Instalar a Morgana no celular](#tutorial-install)
- [Gerenciar a própria conta](#tutorial-account)
- [Consultar notificações da Gestão](#tutorial-alerts)
- [Consultar privacidade e contato](#tutorial-privacy)
- [Acompanhar o teto mensal do aluguel](#tutorial-monthly-rent)
- [Registrar e conferir horas da Limpeza](#tutorial-cleaning-hours)

<a id="tutorial-login"></a>
### Entrar na plataforma

**Onde acessar** · Tela de login

<details>
<summary>Ver passos e imagens</summary>

1. **Escolha o acesso do seu perfil**. Abra a Gestão, o Zelador ou o Portal do Morador. Use o e-mail e a senha da conta cadastrada.
2. **Conclua o primeiro acesso**. Se recebeu uma senha temporária, entre com ela e defina uma senha própria quando o sistema solicitar.
3. **Verifique uma falha de acesso**. Confira o e-mail e o perfil do aplicativo. Se aparecer uma referência de erro, informe-a à Gestão para que ela consulte o registro da Function.

![Entrar na plataforma na Morgana](public/tutorials/login.webp)

</details>

<a id="tutorial-first-access"></a>
### Criar a primeira conta

**Onde acessar** · Configuração inicial em /configurar-acesso

<details>
<summary>Ver passos e imagens</summary>

1. **Prepare o banco e o site**. Aplique o SQL de instalação no Neon. Configure DATABASE_URL, APP_ORIGIN e o código temporário MORGANA_SETUP_TOKEN no Netlify.
2. **Cadastre a Gestão**. Preencha o código de instalação, o nome, o e-mail e uma senha própria com pelo menos 12 caracteres. Use Criar minha conta.
3. **Finalize a configuração**. Remova o código de instalação das variáveis do Netlify e faça um novo deploy. Entre na Gestão com a conta que acabou de cadastrar.

![Criar a primeira conta na Morgana](public/tutorials/first-access.webp)

</details>

<a id="tutorial-recovery"></a>
### Recuperar o acesso da Gestão

**Onde acessar** · Tela de login → Recuperar acesso da gestão

<details>
<summary>Ver passos e imagens</summary>

1. **Gere um código atual**. Use o procedimento ACESSOS_NEON.sql no SQL Editor do banco conectado ao site. Copie o código de recuperação da conta da Gestão.
2. **Defina a nova senha**. Use o código em até 30 minutos. Digite e confirme uma senha com pelo menos 12 caracteres. Toque em Salvar nova senha.
3. **Entre novamente**. Acesse o site com a nova senha. O código é de uso único, e o sistema revoga as sessões antigas.

![Recuperar o acesso da Gestão na Morgana](public/tutorials/recovery.webp)

</details>

<a id="tutorial-dashboard"></a>
### Visão geral

**Onde acessar** · Gestão → Visão geral

<details>
<summary>Ver passos e imagens</summary>

1. **Leia os indicadores**. Use Competência e Imóvel para consultar ocupação, recebimentos e pendências da gestão.
2. **Confira o total de horas**. Em Horas trabalhadas, escolha Todos os meses ou Mês da competência e selecione um profissional. Confira o bruto, os descontos e o líquido.
3. **Abra o detalhamento**. Use Ver horas para abrir as sessões com os filtros escolhidos. Nos Chamados recentes, abra o protocolo para consultar o atendimento.

![Visão geral na Morgana](public/tutorials/dashboard.webp)

</details>

<a id="tutorial-properties"></a>
### Cadastrar e consultar imóveis

**Onde acessar** · Gestão → Imóveis

<details>
<summary>Ver passos e imagens</summary>

1. **Cadastre um imóvel**. Escolha Novo imóvel e informe o nome, o endereço e a cidade. Marque Imóvel ativo e salve. [Ver imagem da etapa](public/tutorials/property-form.webp)
2. **Atualize o cadastro**. Use Pesquisar imóveis para localizar o registro. Abra Editar para atualizar os dados com permissão de imóveis.
3. **Adicione fotos e unidades**. Abra o ícone Fotografias no cartão para enviar imagens. Em Unidades, vincule as kitnets ao imóvel cadastrado. [Ver imagem da etapa](public/tutorials/photos.webp)

![Cadastrar e consultar imóveis na Morgana](public/tutorials/properties.webp)

</details>

<a id="tutorial-units"></a>
### Cadastrar e consultar unidades

**Onde acessar** · Gestão → Unidades

<details>
<summary>Ver passos e imagens</summary>

1. **Vincule a unidade**. Selecione Nova unidade e escolha o imóvel. Informe a identificação e as características da kitnet. [Ver imagem da etapa](public/tutorials/unit-form.webp)
2. **Defina situação e valores**. Preencha aluguel, taxas, dia do vencimento e situação. Salve e confira a linha da unidade na lista.
3. **Acompanhe a disponibilidade**. Use o filtro Situação. As locações controlam a ocupação, e a vitrine exibe anúncios publicados de unidades disponíveis em imóveis ativos.

![Cadastrar e consultar unidades na Morgana](public/tutorials/units.webp)

</details>

<a id="tutorial-residents"></a>
### Cadastrar moradores e liberar acesso

**Onde acessar** · Gestão → Moradores

<details>
<summary>Ver passos e imagens</summary>

1. **Cadastre o morador**. Escolha Novo morador e informe nome, telefone e e-mail. Mantenha Cadastro ativo marcado quando o morador estiver habilitado.
2. **Vincule uma locação**. Em Locações, associe o morador à unidade disponível. O acesso ao portal usa o vínculo de uma locação ativa.
3. **Configure o acesso**. Abra o ícone de chave na linha do morador. Defina o e-mail de acesso e uma senha temporária. Entregue a senha por um canal seguro para que o morador a troque no primeiro login. [Ver imagem da etapa](public/tutorials/resident-access.webp)

![Cadastrar moradores e liberar acesso na Morgana](public/tutorials/residents.webp)

</details>

<a id="tutorial-leases"></a>
### Criar, editar e encerrar locações

**Onde acessar** · Gestão → Locações

<details>
<summary>Ver passos e imagens</summary>

1. **Crie uma locação**. Use Nova locação, selecione o morador e a unidade. Preencha o início, o valor e o dia de vencimento. Confira e salve. [Ver imagem da etapa](public/tutorials/lease-form.webp)
2. **Edite a locação vigente**. Encontre o contrato e use Editar. Consulte os dados da unidade e do morador na mesma linha.
3. **Encerre o vínculo**. Use Encerrar e informe a data efetiva. A Gestão mantém o histórico e o acesso do morador ao portal é revogado. [Ver imagem da etapa](public/tutorials/lease-close.webp)

![Criar, editar e encerrar locações na Morgana](public/tutorials/leases.webp)

</details>

<a id="tutorial-rentals"></a>
### Gerenciar cobranças de aluguel

**Onde acessar** · Gestão → Aluguéis

<details>
<summary>Ver passos e imagens</summary>

1. **Gere uma cobrança**. Use Nova cobrança, escolha a locação e informe a competência. Os valores padrão vêm da locação e da unidade. Confira os adicionais, descontos e vencimento. [Ver imagem da etapa](public/tutorials/rental-form.webp)
2. **Encontre e revise a cobrança**. Use os filtros de competência, imóvel, unidade e situação. No detalhe da cobrança, use Editar cobrança para corrigir os campos permitidos.
3. **Confira um recebimento**. No registro do morador, abra Registrar pagamento ou Detalhes. Confira o saldo e a lista de pagamentos confirmados. [Ver imagem da etapa](public/tutorials/payment.webp)

![Gerenciar cobranças de aluguel na Morgana](public/tutorials/rentals.webp)

</details>

<a id="tutorial-payment"></a>
### Confirmar recebimentos

**Onde acessar** · Gestão → Aluguéis → Registrar pagamento

<details>
<summary>Ver passos e imagens</summary>

1. **Abra a cobrança certa**. Confirme o nome do morador e o saldo em aberto no detalhe da cobrança.
2. **Informe o valor confirmado**. Informe o valor recebido, a data do pagamento e uma observação quando necessário. Use Confirmar pagamento.
3. **Confira o novo saldo**. Um valor abaixo do saldo gera pagamento parcial. Ao receber o saldo integral, a situação passa a Pago. O histórico mostra data, valor e responsável por cada confirmação. [Ver imagem da etapa](public/tutorials/payment-partial.webp)

![Confirmar recebimentos na Morgana](public/tutorials/payment.webp)

</details>

<a id="tutorial-listings"></a>
### Publicar anúncios

**Onde acessar** · Gestão → Anúncios

<details>
<summary>Ver passos e imagens</summary>

1. **Cadastre um anúncio**. Use Novo anúncio e selecione a unidade. Informe título e descrição. Preencha o preço anunciado quando for diferente do aluguel cadastrado. [Ver imagem da etapa](public/tutorials/listing-form.webp)
2. **Prepare a publicação**. Use o ícone Fotografias para enviar e ordenar imagens. Defina se o bairro deve aparecer e marque Publicar na vitrine. [Ver imagem da etapa](public/tutorials/photos.webp)
3. **Confira a vitrine**. Abra a vitrine e localize o anúncio. Para aparecer, ele precisa estar publicado e a unidade precisa estar disponível em um imóvel ativo. [Ver imagem da etapa](public/tutorials/catalog.webp)

![Publicar anúncios na Morgana](public/tutorials/listings.webp)

</details>

<a id="tutorial-photos"></a>
### Enviar e organizar fotografias do anúncio

**Onde acessar** · Gestão → Anúncios → Fotografias

<details>
<summary>Ver passos e imagens</summary>

1. **Escolha as imagens**. Toque em Adicionar fotos. Selecione arquivos JPEG, PNG ou WebP com até 4 MB por imagem.
2. **Confira e envie**. Confira as miniaturas, remova as que não deseja e toque em Enviar. Aguarde a confirmação antes de fechar.
3. **Organize a galeria**. Use Ordem para posicionar cada imagem no anúncio. Confira o resultado na vitrine depois de publicar o anúncio.

![Enviar e organizar fotografias do anúncio na Morgana](public/tutorials/photos.webp)

</details>

<a id="tutorial-property-photos"></a>
### Adicionar fotografias do imóvel

**Onde acessar** · Gestão → Imóveis → Fotografias

<details>
<summary>Ver passos e imagens</summary>

1. **Abra as fotografias do imóvel**. Em Imóveis, use o botão de câmera na linha do imóvel para abrir a galeria dele.
2. **Envie e organize os arquivos**. Toque em Adicionar fotos, confira as miniaturas e envie os arquivos. Use Ordem para posicionar cada foto na galeria do imóvel.

![Adicionar fotografias do imóvel na Morgana](public/tutorials/property-photos.webp)

</details>

<a id="tutorial-maintenance"></a>
### Acompanhar chamados de manutenção

**Onde acessar** · Gestão, Zelador ou Limpeza → Manutenção

<details>
<summary>Ver passos e imagens</summary>

1. **Encontre o chamado**. Use Situação e alterne entre Lista e Quadro. Abra Detalhes para ver local, prioridade, responsável e histórico.
2. **Abra uma solicitação**. Use Novo chamado, selecione o morador e a unidade, descreva o problema e confira o protocolo gerado.
3. **Atenda e conclua**. Em Detalhes, use Iniciar atendimento, anexe evidências e selecione Finalizar serviço. O Controle de horas recebe as sessões vinculadas ao atendimento. [Ver imagem da etapa](public/tutorials/service.webp)

![Acompanhar chamados de manutenção na Morgana](public/tutorials/maintenance.webp)

</details>

<a id="tutorial-service"></a>
### Registrar e concluir um atendimento

**Onde acessar** · Manutenção → Detalhes do chamado

<details>
<summary>Ver passos e imagens</summary>

1. **Inicie o atendimento**. Use Iniciar atendimento para registrar o início. Se já há uma sessão do cronômetro aberta, esse tempo continua sendo contabilizado uma única vez.
2. **Registre a situação e as evidências**. Use Alterar situação quando o serviço precisar aguardar. Em Fotografias, escolha Antes ou Depois e envie as evidências correspondentes. [Ver imagem da etapa](public/tutorials/service-photos.webp)
3. **Confirme a conclusão**. Use Finalizar serviço. Preencha Serviço executado e Resultado, registre materiais e observações se necessário e use Confirmar conclusão.
4. **Corrija horas ou tarifa**. Para um chamado concluído sem sessão, use Lançar horas do serviço. Quem pode alterar configurações também pode editar o valor por hora já registrado no chamado.

![Registrar e concluir um atendimento na Morgana](public/tutorials/service.webp)

</details>

<a id="tutorial-hours"></a>
### Controlar e corrigir horas trabalhadas

**Onde acessar** · Controle de horas da Gestão ou do Zelador

<details>
<summary>Ver passos e imagens</summary>

1. **Use o cronômetro**. Toque em Iniciar trabalho no começo da atividade e Finalizar trabalho no fim. Atendimentos e cronômetro entram no mesmo total. [Ver imagem da etapa](public/tutorials/hours-clock.webp)
2. **Veja todos os dias**. Use Todos os meses e Todos os dias para o acumulado. Abra Índice por dia ou use o filtro de dia para conferir um lançamento específico. [Ver imagem da etapa](public/tutorials/hours-index.webp)
3. **Edite uma sessão concluída**. Na sessão, use Editar sessão. Corrija o início, o fim e o valor por hora. O Zelador edita as próprias horas, e a Gestão também pode corrigir registros da equipe. [Ver imagem da etapa](public/tutorials/hours-edit.webp)
4. **Registre um adiantamento**. Use Novo desconto e informe a data e o valor. O adiantamento entra uma vez no total de descontos da remuneração. [Ver imagem da etapa](public/tutorials/hours-discount.webp)
5. **Entenda o pagamento pessoal**. Cada mês tem um limite de R$ 1.100,00 de aluguel para o Zelador. As horas acima do limite entram na parte pessoal, de onde saem os descontos. [Ver imagem da etapa](public/tutorials/hours.webp)

![Controlar e corrigir horas trabalhadas na Morgana](public/tutorials/hours.webp)

</details>

<a id="tutorial-calendar"></a>
### Consultar o calendário de trabalho

**Onde acessar** · Gestão, Zelador ou Limpeza → Calendário

<details>
<summary>Ver passos e imagens</summary>

1. **Escolha mês e ano**. Use as setas para navegar e o seletor de mês para ir direto a um período.
2. **Abra um dia**. As marcas do calendário sinalizam trabalho, desconto e manutenção concluída. Selecione um dia para ver os totais e as atividades.
3. **Confira o histórico completo**. Para somar vários meses, use Todos os meses em Controle de horas ou em Relatórios.

![Consultar o calendário de trabalho na Morgana](public/tutorials/calendar.webp)

</details>

<a id="tutorial-discounts"></a>
### Registrar descontos e adiantamentos

**Onde acessar** · Gestão → Descontos

<details>
<summary>Ver passos e imagens</summary>

1. **Lance o desconto**. Use Novo desconto. Escolha o zelador, a data, o valor e o motivo. Para um valor recebido antecipadamente, use Adiantamento como motivo.
2. **Importe um fechamento anterior**. Use Importar descontos do fechamento e selecione o fechamento disponível. O sistema usa a data final como referência e verifica lançamentos que podem coincidir. [Ver imagem da etapa](public/tutorials/closing.webp)
3. **Confira o total**. Selecione o zelador e Todos os meses e Todos os dias para ver o acumulado. O desconto reduz a parte pessoal e pode deixá-la negativa. Use Editar para corrigir o registro. A exclusão retira o valor do cálculo e mantém a auditoria.

![Registrar descontos e adiantamentos na Morgana](public/tutorials/discounts.webp)

</details>

<a id="tutorial-closing"></a>
### Importar descontos de um fechamento

**Onde acessar** · Gestão → Descontos → Importar descontos do fechamento

<details>
<summary>Ver passos e imagens</summary>

1. **Selecione o fechamento**. Escolha o registro que identifica o zelador, as datas e o total do período. Os fechamentos disponíveis vêm do histórico do banco.
2. **Confira e importe**. Use Importar descontos. Os valores entram na data final do fechamento. Se houver aviso de desconto coincidente, confira o lançamento existente antes de repetir.
3. **Verifique o total**. Abra Todos os meses e Todos os dias e selecione o zelador. Compare o total de Descontos com a soma das linhas do fechamento.

![Importar descontos de um fechamento na Morgana](public/tutorials/closing.webp)

</details>

<a id="tutorial-reports"></a>
### Consultar e exportar relatórios

**Onde acessar** · Gestão → Relatórios

<details>
<summary>Ver passos e imagens</summary>

1. **Escolha o tipo de relatório**. Selecione Horas trabalhadas, Financeiro ou Manutenção.
2. **Ajuste o período**. Use Todos os meses para o histórico completo ou selecione um intervalo. Em Horas trabalhadas, filtre por profissional e confira bruto, aluguel e pagamento pessoal, inclusive quando estiver negativo.
3. **Compartilhe os dados**. Use Exportar CSV para abrir em uma planilha. Use Copiar para WhatsApp para copiar o texto e revisá-lo antes de enviar.

![Consultar e exportar relatórios na Morgana](public/tutorials/reports.webp)

</details>

<a id="tutorial-history"></a>
### Auditar lançamentos do zelador

**Onde acessar** · Gestão → Zelador

<details>
<summary>Ver passos e imagens</summary>

1. **Filtre a equipe**. Em Toda a equipe, escolha um profissional para consultar os registros dele.
2. **Confira autor e alterações**. Cada lançamento mostra a hora do registro, o responsável e os detalhes. Na edição de sessão, compare o início, o fim e a tarifa de Antes e Depois.
3. **Abra a sessão original**. Use Ver sessões para ir ao Controle de horas e localizar o lançamento que você precisa consultar ou corrigir.

![Auditar lançamentos do zelador na Morgana](public/tutorials/history.webp)

</details>

<a id="tutorial-settings"></a>
### Configurar remuneração, contatos e acessos

**Onde acessar** · Gestão → Configurações

<details>
<summary>Ver passos e imagens</summary>

1. **Defina a remuneração**. Informe o valor por hora e o percentual do bruto destinado ao aluguel do Zelador. O teto é de R$ 1.100,00 por mês. A Limpeza recebe a remuneração sem esse repasse.
2. **Configure os pontos de contato**. Cadastre o WhatsApp do zelador e os contatos da vitrine. Em Dados PIX, informe a chave, o favorecido, o banco e as instruções para o morador.
3. **Gerencie a equipe**. Use Nova conta para cadastrar Zelador ou Limpeza. Use Gerenciar para redefinir uma senha temporária ou atualizar as permissões de uma conta da Proprietária. [Ver imagem da etapa](public/tutorials/staff-form.webp)
4. **Altere sua senha**. Na seção Minha senha, preencha a senha atual e a nova senha. Use Alterar senha.

![Configurar remuneração, contatos e acessos na Morgana](public/tutorials/settings.webp)

</details>

<a id="tutorial-resident"></a>
### Consultar aluguel e PIX

**Onde acessar** · Portal do Morador → Minha unidade

<details>
<summary>Ver passos e imagens</summary>

1. **Confira o aluguel**. Em Meu aluguel, consulte saldo, vencimento e situação. Veja as cobranças da locação em Histórico de aluguéis.
2. **Copie os dados PIX**. Confira favorecido e dados fornecidos pela Gestão. Use Copiar chave e revise os dados no seu banco antes de pagar.
3. **Acompanhe o pagamento**. Após a Gestão registrar o recebimento, confira a situação atualizada no histórico. Use Meu suporte para acompanhar chamados.

![Consultar aluguel e PIX na Morgana](public/tutorials/resident.webp)

</details>

<a id="tutorial-support"></a>
### Solicitar manutenção pelo portal

**Onde acessar** · Portal do Morador → Meu suporte

<details>
<summary>Ver passos e imagens</summary>

1. **Descreva a solicitação**. Use Solicitar manutenção. Selecione categoria e prioridade e descreva o local e o problema. A unidade vem da sua locação ativa.
2. **Adicione uma imagem, se necessário**. Use Adicionar foto, confira a imagem e toque em Registrar chamado. Guarde o protocolo exibido.
3. **Acompanhe a resposta**. Abra Detalhes para ver situação, histórico, fotos e resultado. Se a tela oferecer WhatsApp, confira a mensagem antes de enviá-la.

![Solicitar manutenção pelo portal na Morgana](public/tutorials/support.webp)

</details>

<a id="tutorial-catalog"></a>
### Buscar uma kitnet

**Onde acessar** · Vitrine pública

<details>
<summary>Ver passos e imagens</summary>

1. **Filtre as unidades**. Use Explorar kitnets. Pesquise por bairro ou característica e filtre por cidade e faixa de preço.
2. **Abra o anúncio**. Toque em Ver detalhes para consultar preço, características e fotos disponíveis.
3. **Consulte a administração**. Quando houver contato cadastrado, use WhatsApp ou e-mail no detalhe do anúncio para perguntar sobre disponibilidade.

![Buscar uma kitnet na Morgana](public/tutorials/catalog.webp)

</details>

<a id="tutorial-install"></a>
### Instalar a Morgana no celular

**Onde acessar** · Cabeçalho do painel → Instalar app

<details>
<summary>Ver passos e imagens</summary>

1. **Abra o app do seu perfil**. Entre na Gestão, no Zelador ou no Portal do Morador. Toque em Instalar app para abrir as opções do perfil correto.
2. **Adicione o atalho**. No Chrome do Android, confirme Instalar agora ou use o menu do navegador. No Safari do iPhone, abra Compartilhar e escolha Adicionar à Tela de Início.
3. **Use o atalho no dia a dia**. Abra o ícone instalado e faça login se for solicitado. Cada perfil tem um atalho e uma sessão própria.

![Instalar a Morgana no celular na Morgana](public/tutorials/install.webp)

</details>

<a id="tutorial-account"></a>
### Gerenciar a própria conta

**Onde acessar** · Cabeçalho do painel → Minha conta

<details>
<summary>Ver passos e imagens</summary>

1. **Abra o seu perfil**. Toque no ícone da sua conta e confira o nome, o e-mail e o perfil exibido.
2. **Altere a senha**. Preencha a senha atual e a nova senha. Use Alterar senha para confirmar.
3. **Saia da conta no fim do uso**. Toque em Sair da conta quando terminar, especialmente em aparelhos compartilhados.

![Gerenciar a própria conta na Morgana](public/tutorials/account.webp)

</details>

<a id="tutorial-alerts"></a>
### Consultar notificações da Gestão

**Onde acessar** · Cabeçalho da Gestão → Notificações

<details>
<summary>Ver passos e imagens</summary>

1. **Veja as atualizações**. Toque no sino para consultar cobranças próximas ou atrasadas, chamados, descontos e unidades disponíveis.
2. **Abra o item relacionado**. Toque em um item para abrir a respectiva área. Use os filtros dessa tela para detalhar a consulta.

![Consultar notificações da Gestão na Morgana](public/tutorials/alerts.webp)

</details>

<a id="tutorial-privacy"></a>
### Consultar privacidade e contato

**Onde acessar** · Login ou vitrine → Política de privacidade

<details>
<summary>Ver passos e imagens</summary>

1. **Consulte como os dados são usados**. Abra a página de privacidade para ver as informações sobre cadastro, locação, pagamentos e manutenção.
2. **Fale com a administração**. Use o e-mail mostrado na página, quando cadastrado, ou o contato fornecido na locação para assuntos sobre seus dados.

![Consultar privacidade e contato na Morgana](public/tutorials/privacy.webp)

</details>

<a id="tutorial-monthly-rent"></a>
### Acompanhar o teto mensal do aluguel

**Onde acessar** · Controle de horas → Aluguel mensal do zelador

<details>
<summary>Ver passos e imagens</summary>

1. **Confira o mês**. Selecione um mês no Controle de horas. A parte do aluguel é calculada sobre o bruto do Zelador até R$ 1.100,00 por mês.
2. **Confira o saldo do mês**. Quando a meta é atingida, as próximas horas entram integralmente na parte pessoal. Um novo mês começa com uma nova meta.
3. **Registre um aluguel já quitado**. Na Gestão, use Registrar aluguel pago quando esse mês já foi quitado por fora. O sistema mantém o que já foi destinado pelas horas e congela novos repasses daquele mês. [Ver imagem da etapa](public/tutorials/monthly-rent-confirm.webp)

![Acompanhar o teto mensal do aluguel na Morgana](public/tutorials/monthly-rent.webp)

</details>

<a id="tutorial-cleaning-hours"></a>
### Registrar e conferir horas da Limpeza

**Onde acessar** · Limpeza → Controle de horas

<details>
<summary>Ver passos e imagens</summary>

1. **Inicie e finalize a jornada**. Use Iniciar trabalho quando começar e Finalizar trabalho ao encerrar. Os atendimentos também podem registrar horas. [Ver imagem da etapa](public/tutorials/cleaning-clock.webp)
2. **Confira o valor da jornada**. Todo o bruto das horas vai para o pagamento pessoal. Adiantamentos e descontos reduzem apenas esse pagamento. [Ver imagem da etapa](public/tutorials/cleaning-hours.webp)
3. **Ajuste um registro, se precisar**. Abra Editar sessão para corrigir o início, o fim ou o valor por hora. O histórico da Gestão registra a alteração. [Ver imagem da etapa](public/tutorials/cleaning-edit.webp)

![Registrar e conferir horas da Limpeza na Morgana](public/tutorials/cleaning-hours.webp)

</details>

<!-- TUTORIAIS:FIM -->

## Demonstração local

Requer Node.js 22.12 ou superior e npm. No Codex Cloud, use o checkout existente em `/workspace/morgana`.

```bash
npm ci
npm run demo
```

Abra o aplicativo na porta 3000. A tela de login da demonstração oferece atalhos para Administração, Zelador, Limpeza e Moradora. A vitrine fica em `/vitrine`. Imóveis, fotos, contas e valores de exemplo são carregados exclusivamente nesse modo, em um PostgreSQL local em `.morgana/`. A pasta é ignorada no Git. Use apenas dados simulados na demonstração.

## Instalação no Netlify pelo navegador

1. No Neon, abra o SQL Editor do projeto e banco de produção. Execute o arquivo `NEON_SQL_EDITOR.sql` completo e confira a lista de migrações ao final.
2. No Netlify, conecte `GodoyTECH/morgana` à branch `main`. Use a raiz do repositório, o build `npm run build`, a publicação em `dist` e as Functions em `backend/functions`. O `netlify.toml` define essas opções e a versão do Node.
3. Em **Environment variables**, configure os valores abaixo no contexto **Production** e no escopo **Functions**. Copie a conexão com pool da mesma branch e do mesmo banco onde executou o SQL.
4. Faça um deploy e abra `/configurar-acesso` com o código temporário para criar a primeira conta de Gestão. Depois remova `MORGANA_SETUP_TOKEN` e faça um novo deploy.
5. Para enviar fotos, crie um bucket privado no Supabase e configure as três variáveis de armazenamento. Faça um deploy para aplicar as variáveis e use uma imagem de teste em **Anúncios → Fotografias**.

| Variável | O que informar |
| --- | --- |
| `APP_ORIGIN` | Origem publicada, por exemplo `https://morganakitnets.netlify.app`, sem barra final. |
| `DATABASE_URL` | Conexão com pool do Neon, marcada como segredo. |
| `MORGANA_SETUP_TOKEN` | Código temporário de 32 a 128 caracteres sem espaços, marcado como segredo. |
| `SUPABASE_URL` | URL HTTPS do projeto Supabase. |
| `SUPABASE_BUCKET` | Nome do bucket privado, por exemplo `morgana-photos`. |
| `SUPABASE_SERVICE_ROLE_KEY` | Chave legada `service_role` do projeto Supabase, marcada como segredo. |

Abra o último deploy em **Netlify → Deploys** para conferir se a publicação usa o commit esperado. Use a rota pública `/vitrine` para verificar a integração com o banco e a demonstração `/demo` para conferir a interface com dados fictícios. Os procedimentos de recuperação e diagnóstico de login estão no [guia de implantação](DEPLOY_NETLIFY.md#instalação-pelo-navegador).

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
- `npm run test:tutorials` abre os tutoriais em uma demonstração isolada e confirma pagamentos parciais e o saldo pessoal negativo.
- `npm run docs:check` verifica o README e as imagens. Após editar `src/tutorials.json`, use `npm run docs:update` para atualizar esta página. Para recapturar as imagens, execute `npm run test:tutorials -- --capture` com Chromium e ImageMagick disponíveis.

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

Entre com sua conta no portal e toque em **Instalar app** no topo. A instalação usa o nome, o ícone e o endereço do perfil.

| Perfil | Atalho | Endereço inicial |
| --- | --- | --- |
| Gestão e proprietária | Gestão | `/app/gestao/` |
| Zelador | Zelador | `/app/zelador/` |
| Limpeza | Limpeza | `/app/limpeza/` |
| Morador | Morador | `/app/morador/` |

No Chrome do Android, use **Instalar agora** quando o navegador oferecer o diálogo. No Safari do iPhone, use **Compartilhar → Adicionar à Tela de Início**. Para adicionar outro atalho, abra a URL dele no navegador e entre com uma conta desse perfil. Cada aplicativo tem uma sessão própria. No primeiro uso pela tela inicial, o iPhone pode pedir login novamente.

O funcionamento exige HTTPS no site publicado e conexão com a API para consultar ou alterar dados.
