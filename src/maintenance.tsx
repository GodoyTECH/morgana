import { TutorialButton } from './tutorial';
import { useState } from 'react';
import { ClipboardList, Copy, ExternalLink, LayoutGrid, List, Plus, Wrench } from 'lucide-react';
import { api, brl, copy, dateLabel, duration, hour, localClock } from './services';
import { PhotoPicker } from './photo-picker';
import { Badge, can, DataTable, Empty, ErrorNotice, Form, Info, isWorkOperator, Loading, Modal, options, PageTitle, Select, Success, type Field, type RecordData, type User, useData } from './ui';
import { MediaGallery } from './records';

const categories=['Elétrica','Hidráulica','Chuveiro','Encanamento','Vazamento','Tomada','Iluminação','Portas e fechaduras','Estrutura','Limpeza','Outros'];
export const ticketStates=['Aberto','Em análise','Aguardando atendimento','Em andamento','Aguardando material','Concluído','Cancelado'];
const formFields:Field[]=[
  {key:'category',label:'Categoria',type:'select',options:options(categories),required:true},
  {key:'priority',label:'Prioridade',type:'select',options:options(['Normal','Alta','Urgente']),required:true},
  {key:'location',label:'Local do problema',required:true},
  {key:'description',label:'Descreva o problema',type:'textarea',required:true,wide:true}
];
export function NewTicket({resident,profile,onClose,saved}:{resident:boolean;profile?:RecordData;onClose:()=>void;saved:()=>void}) {
  const [created,setCreated]=useState<RecordData|null>(null),[files,setFiles]=useState<File[]>([]),[failure,setFailure]=useState('');
  const staffList=useData<RecordData[]>(resident?null:'/maintenance/occupants');
  const fields=resident?formFields:[{key:'resident_id',label:'Morador e unidade',type:'select',options:(Array.isArray(staffList.data)?staffList.data:[]).filter(row=>row.unit_name).map(row=>({value:row.id,label:row.name+' · '+row.unit_name})),required:true} as Field,...formFields];
  return <Modal help={<TutorialButton topic={resident?'support':'maintenance'}/>} title={created?'Chamado registrado':'Novo chamado'} onClose={onClose}>
    {created?<><Success message={'Protocolo '+created.ticket.protocol+' registrado.'}/><ErrorNotice message={failure}/>{created.whatsapp?
      <><p>Confirme o envio no WhatsApp para avisar o zelador.</p><a className="btn primary" href={created.whatsapp} target="_blank" rel="noreferrer">Abrir WhatsApp <ExternalLink size={16}/></a></>:
      <Info>O zelador ainda não configurou um número de WhatsApp. O chamado está disponível no sistema.</Info>}<button className="btn secondary followup" onClick={onClose}>Fechar</button></>:
    <><ErrorNotice message={staffList.error}/>{profile&&<Info>Unidade confirmada: {profile.property_name} · {profile.unit_name}</Info>}
      <Form fields={fields} initial={{priority:'Normal'}} button="Registrar chamado" after={<div className="photo-field"><PhotoPicker files={files} onChange={setFiles}/></div>} onSave={async value=>{
        const chat=resident?window.open('about:blank','_blank'):null;
        if(chat)chat.opener=null;
        try {
          const response=await api<RecordData>('/tickets','POST',value);
          if(files[0]){
            const payload=new FormData();payload.append('phase','Solicitação');payload.append('photo',files[0]);
            try{await api('/media/ticket/'+response.ticket.id,'POST',payload);}catch(error){setFailure('Chamado salvo. Fotografia pendente: '+(error as Error).message);}
          }
          if(chat && response.whatsapp)chat.location.replace(response.whatsapp);
          else chat?.close();
          setCreated(response);saved();
        } catch(error) {
          chat?.close();
          throw error;
        }
      }}/></>}
  </Modal>;
}
const serviceFields:Field[]=[
  {key:'work_start',label:'Início do serviço',type:'datetime-local',step:1,required:true},
  {key:'work_end',label:'Fim do serviço',type:'datetime-local',step:1,required:true}
];
const serviceRate:Field={key:'hourly_rate',label:'Valor por hora do chamado (R$)',type:'number',min:0,max:9999999999.99,step:.01,wide:true};

export function TicketDetail({id,user,onClose,saved}:{id:string;user:User;onClose:()=>void;saved:()=>void}) {
  const source=useData<RecordData>('/tickets/'+id);
  const [failure,setFailure]=useState(''),[mode,setMode]=useState(''),[busy,setBusy]=useState(false),[notice,setNotice]=useState('');
  const ticket=source.data?.ticket;
  const editable=can(user,'manage_maintenance')&&ticket&&!['Cancelado','Concluído'].includes(ticket.status);
  const resident=user.role==='resident';
  const work=source.data?.work;
  const canAdjustRate=can(user,'manage_settings');
  const canRecordHours=source.data?.workHoursAvailable && (!isWorkOperator(user)||!ticket?.assigned_to||ticket.assigned_to===user.id);
  const serviceDefaults={
    work_start:ticket?.started_at?localClock(ticket.started_at):'',
    work_end:localClock(ticket?.closed_at||new Date())
  };
  async function change(value:RecordData) {
    const updated=await api<RecordData>('/tickets/'+id,'PATCH',value);
    setNotice(updated.work_timer==='started'?'Cronômetro iniciado no Controle de horas.':
      updated.work_timer==='already_running'?'A sessão já em andamento continua contabilizando o tempo.':'');
    source.reload();saved();setMode('');
  }
  async function start() {
    setBusy(true);setFailure('');
    try{await change({status:'Em andamento'});}catch(error){setFailure((error as Error).message);}finally{setBusy(false);}
  }
  return <Modal help={<TutorialButton topic={resident?'support':'service'}/>} title={ticket?ticket.protocol+' · '+ticket.category:'Detalhes do chamado'} onClose={onClose}>
    <ErrorNotice message={source.error||failure}/><Success message={notice}/>{!ticket&&!source.error&&<Loading/>}
    {ticket&&<><div className="ticket-badges"><Badge value={ticket.status}/><Badge value={ticket.priority}/></div>
      <h3>{ticket.description}</h3><dl className="detail-list">
        <div><dt>Unidade</dt><dd>{ticket.property_name} · {ticket.unit_name}</dd></div><div><dt>Local</dt><dd>{ticket.location}</dd></div>
        {!resident&&<><div><dt>Morador</dt><dd>{ticket.resident_name} · {ticket.phone}</dd></div><div><dt>Endereço</dt><dd>{ticket.address}</dd></div></>}
        <div><dt>Abertura</dt><dd>{dateLabel(ticket.created_at)} às {hour(ticket.created_at)}</dd></div><div><dt>Responsável</dt><dd>{ticket.assignee||'A definir'}</dd></div>
        {ticket.started_at&&<div><dt>Início</dt><dd>{dateLabel(ticket.started_at)} às {hour(ticket.started_at)}</dd></div>}
        {ticket.closed_at&&<div><dt>Encerramento</dt><dd>{dateLabel(ticket.closed_at)} às {hour(ticket.closed_at)}</dd></div>}
        {ticket.resolution&&<div><dt>Serviço executado</dt><dd>{ticket.resolution}</dd></div>}
        {ticket.outcome&&<div><dt>Resultado</dt><dd>{ticket.outcome}</dd></div>}
        {ticket.materials&&<div><dt>Materiais</dt><dd>{ticket.materials}</dd></div>}
        {ticket.final_notes&&<div><dt>Observações finais</dt><dd>{ticket.final_notes}</dd></div>}
        {ticket.extra_problem&&<div><dt>Problema adicional</dt><dd>Sim</dd></div>}
        {work&&<div><dt>Valor por hora do chamado</dt><dd>{work.hourly_rate===null?'Tarifas diferentes':brl(work.hourly_rate)}</dd></div>}
      </dl>
      {work&&<Info><span>{work.active?'Sessão em andamento. ':''}Tempo contabilizado no Controle de horas: {duration(Number(work.seconds))}.</span></Info>}
      {work&&canAdjustRate&&<div className="toolbar"><button className="btn secondary" onClick={()=>{setMode(mode==='rate'?'':'rate');setNotice('');}}>{mode==='rate'?'Cancelar edição':'Editar valor por hora'}</button></div>}
      {mode==='rate'&&work&&canAdjustRate&&<Form key="rate" fields={[{...serviceRate,required:true}]} initial={{hourly_rate:work.hourly_rate}} button="Salvar valor por hora"
        after={<Info>A nova tarifa será aplicada às sessões já registradas neste chamado.</Info>}
        onSave={async value=>{
          await api('/tickets/'+id+'/work','PATCH',value);
          source.reload();saved();setMode('');setNotice('Valor por hora atualizado.');
        }}/>}
      {ticket.status==='Concluído'&&canRecordHours&&!work&&mode!=='work'&&<button className="btn secondary" onClick={()=>setMode('work')}>Lançar horas do serviço</button>}
      {mode==='work'&&<Form key="hours" fields={canAdjustRate?[...serviceFields,{...serviceRate,placeholder:'Tarifa padrão da Gestão'}]:serviceFields}
        initial={serviceDefaults} button="Lançar horas" after={<Info>Informe o período efetivamente trabalhado, no horário de Brasília.</Info>} onSave={async value=>{
        await api('/tickets/'+id+'/work','POST',{start:value.work_start,end:value.work_end,hourly_rate:value.hourly_rate});
        source.reload();saved();setMode('');setNotice('Horas do serviço lançadas.');
      }}/>}
      <MediaGallery kind="ticket" id={id} editable={Boolean(editable)||(resident&&!ticket.closed_at)} resident={resident} phase={mode==='finish'?'Depois':'Antes'}/>
      {editable&&<div className="toolbar">
        {ticket.status!=='Em andamento'&&<button className="btn primary" disabled={busy} onClick={start}><Wrench size={17}/> Iniciar atendimento</button>}
        <button className="btn secondary" onClick={()=>setMode('status')}>Alterar situação</button><button className="btn secondary" onClick={()=>setMode('finish')}>Finalizar serviço</button>
      </div>}
      {mode==='status'&&<Form fields={[{key:'status',label:'Nova situação',type:'select',options:options(ticketStates.filter(state=>state!=='Concluído')),required:true}]} initial={ticket} onSave={change}/>}
      {mode==='finish'&&<Form key="finish" button="Confirmar conclusão" fields={[
        {key:'resolution',label:'Serviço executado',type:'textarea',required:true,wide:true},{key:'outcome',label:'Resultado',required:true},
        {key:'extra_problem',label:'Houve problema adicional',type:'checkbox'},{key:'materials',label:'Materiais utilizados',type:'textarea',wide:true},
        {key:'final_notes',label:'Observações finais',type:'textarea',wide:true}
      ]} onSave={value=>change({...value,status:'Concluído'})}/>}
      <h3 className="section-heading">Histórico do chamado</h3><ul className="timeline">{source.data?.history.map((entry:RecordData,i:number)=><li key={i}><b>{entry.detail}</b><small>{entry.name} · {dateLabel(entry.created_at)} às {hour(entry.created_at)}</small></li>)}</ul>
    </>}
  </Modal>;
}
export const ticketColumns=[
  {label:'Protocolo',key:'protocol'},
  {label:'Solicitação',render:(x:RecordData)=><span className="table-stack"><b>{x.category}</b><small>{x.description}</small></span>},
  {label:'Unidade',render:(x:RecordData)=>x.property_name+' · '+x.unit_name},
  {label:'Prioridade',render:(x:RecordData)=><Badge value={x.priority}/>},
  {label:'Situação',render:(x:RecordData)=><Badge value={x.status}/>},
];
export function Maintenance({user,detail,go}:{user:User;detail:string;go:(path:string)=>void}){
  const source=useData<RecordData[]>('/tickets');
  const [open,setOpen]=useState(false),[status,setStatus]=useState(''),[view,setView]=useState('list');
  const rows=(source.data||[]).filter(row=>!status||row.status===status);
  const see=(id:string)=>go('/manutencao?chamado='+id);
  return <><PageTitle help={<TutorialButton topic="maintenance"/>} title="Manutenção" description="Acompanhe solicitações, atendimentos e serviços realizados." actions={can(user,'manage_maintenance')&&<button className="btn primary" onClick={()=>setOpen(true)}><Plus size={18}/> Novo chamado</button>}/>
    <div className="toolbar split"><Select label="Situação" value={status} onChange={setStatus} options={[{label:'Todas as situações',value:''},...options(ticketStates)]}/>
      <div className="segmented"><button className={view==='list'?'active':''} onClick={()=>setView('list')}><List size={17}/> Lista</button><button className={view==='board'?'active':''} onClick={()=>setView('board')}><LayoutGrid size={17}/> Quadro</button></div></div>
    <ErrorNotice message={source.error}/>{!source.data&&!source.error?<Loading/>:view==='list'?<section className="card content-card"><DataTable items={rows} columns={ticketColumns} actions={row=><button className="btn small secondary" onClick={()=>see(row.id)}>Detalhes</button>}/></section>:
      <div className="board">{(status?[status]:ticketStates).map(state=><section key={state}><h3>{state} <span>{rows.filter(row=>row.status===state).length}</span></h3>{rows.filter(row=>row.status===state).map(row=><button className="card board-ticket" key={row.id} onClick={()=>see(row.id)}><small>{row.protocol}</small><b>{row.category}</b><p>{row.description}</p><Badge value={row.priority}/></button>)}</section>)}</div>}
    {open&&<NewTicket resident={false} onClose={()=>setOpen(false)} saved={source.reload}/>}
    {detail&&<TicketDetail id={detail} user={user} saved={source.reload} onClose={()=>go('/manutencao')}/>}
  </>;
}
export function ResidentPortal({user,view,go}:{user:User;view:string;go:(path:string)=>void}) {
  const source=useData<RecordData>('/resident');
  const [open,setOpen]=useState(false),[detail,setDetail]=useState(''),[message,setMessage]=useState(''),[failure,setFailure]=useState('');
  if(source.error)return <ErrorNotice message={source.error}/>;
  if(!source.data)return <Loading/>;
  const {profile,charges,tickets,pix}=source.data;
  const upcoming=[...charges].reverse().find((charge:RecordData)=>charge.balance>0)||charges[0];
  return <><PageTitle help={<TutorialButton topic={view==='support'?'support':'resident'}/>} title={view==='support'?'Meu suporte':'Olá, '+profile.name.split(' ')[0]} description={profile.property_name+' · '+profile.unit_name} actions={<button className="btn primary" onClick={()=>setOpen(true)}><Plus size={18}/> Solicitar manutenção</button>}/>
    {view==='home'&&<><div className="portal-grid">
      <section className="card panel portal-rent"><div className="panel-header"><div><h2>Meu aluguel</h2><p>Última cobrança em aberto</p></div><ClipboardList size={22}/></div>
        {upcoming?<><div className="portal-amount">{brl(upcoming.balance)}</div><div className="ticket-badges"><Badge value={upcoming.status}/><span>Vencimento {dateLabel(upcoming.due_on)}</span></div>
          <dl className="detail-list"><div><dt>Valor base</dt><dd>{brl(upcoming.base)}</dd></div><div><dt>Taxas</dt><dd>{brl(upcoming.fees)}</dd></div><div><dt>Descontos</dt><dd>{brl(upcoming.discount)}</dd></div></dl></>:<Empty title="Nenhuma cobrança" description="Suas cobranças aparecem aqui quando forem cadastradas."/>}</section>
      <section className="card panel"><div className="panel-header"><div><h2>Pagamento via PIX</h2><p>Dados fornecidos pela administração</p></div></div>{pix.key?<><strong>{pix.beneficiary}</strong><p className="muted">{pix.bank} · {pix.key_type}</p><div className="pix-key">{pix.key}</div><p>{pix.instructions}</p><button className="btn secondary" onClick={async()=>{try{await copy(pix.key);setMessage('Chave PIX copiada.');}catch{setFailure('Selecione a chave e copie manualmente.');}}}><Copy size={17}/> Copiar chave</button><Success message={message}/><ErrorNotice message={failure}/></>:<Empty title="PIX ainda não cadastrado" description="Entre em contato com a administração para obter os dados de pagamento."/>}</section>
    </div><section className="card panel"><div className="panel-header"><div><h2>Histórico de aluguéis</h2><p>Cobranças da sua locação</p></div></div>
      <DataTable items={charges} columns={[{label:'Vencimento',render:x=>dateLabel(x.due_on)},{label:'Total',render:x=>brl(x.total)},{label:'Recebido',render:x=>brl(x.paid)},{label:'Saldo',render:x=>brl(x.balance)},{label:'Situação',render:x=><Badge value={x.status}/>}]}/></section></>}
    <section className="card panel"><div className="panel-header"><div><h2>Minhas solicitações</h2><p>Histórico de manutenção da sua unidade</p></div>{view==='home'&&<button className="text-button" onClick={()=>go('/portal/suporte')}>Ver suporte</button>}</div>
      <DataTable items={tickets} columns={ticketColumns.filter(column=>column.label!=='Unidade')} actions={row=><button className="btn small secondary" onClick={()=>setDetail(row.id)}>Detalhes</button>}/></section>
    {open&&<NewTicket resident profile={profile} onClose={()=>setOpen(false)} saved={source.reload}/>}
    {detail&&<TicketDetail id={detail} user={user} onClose={()=>setDetail('')} saved={source.reload}/>}
  </>;
}
