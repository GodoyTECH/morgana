import { MonthlyRent } from './monthly-rent';
import { TutorialButton } from './tutorial';
import { appUrl } from './app-profile';
import { ClosingDiscounts } from './closing-discounts';
import { total, workTotals } from './work-summary';
import { useEffect, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, Clock3, Copy, Download, Play, Plus, Square, Trash2 } from 'lucide-react';
import { api, addDays, brl, copy, csv, dateLabel, dayKey, duration, hour, localClock, periodLabel } from './services';
import { Badge, can, DataTable, Empty, ErrorNotice, Form, Info, isWorkOperator, Loading, Modal, options, PageTitle, Select, Success, type Field, type RecordData, type User, useData } from './ui';

const toIso=(month:string,number:number)=>month+'-'+String(number).padStart(2,'0');
const endMonth=(month:string)=>toIso(month,new Date(Number(month.slice(0,4)),Number(month.slice(5,7)),0).getDate());
const changeMonth=(month:string,delta:number)=>{
  const date=new Date(month+'-15T12:00:00Z');date.setUTCMonth(date.getUTCMonth()+delta);return date.toISOString().slice(0,7);
};
const workPath=(from:string,to:string)=>'/work?from='+from+'&to='+to;
const workSource=(row:RecordData)=>row.ticket_number?'Manutenção MK-'+String(row.ticket_number).padStart(6,'0'):'Cronômetro';
function countedTime(row:RecordData) {
  if(!row.ended_at)return 'Em andamento';
  if(row.covered_seconds)return duration(row.seconds)+' · '+duration(row.covered_seconds)+' já contabilizado';
  return duration(row.seconds);
}
const discountColumns=[
  {label:'Data',render:(row:RecordData)=>dateLabel(row.work_date)},
  {label:'Profissional',key:'name'},{label:'Motivo',key:'reason'},{label:'Observação',key:'notes'},
  {label:'Valor',render:(row:RecordData)=>brl(row.amount)}
];
const sessionFields:Field[]=[
  {key:'start',label:'Início da sessão',type:'datetime-local',step:1,required:true},
  {key:'end',label:'Fim da sessão',type:'datetime-local',step:1,required:true},
  {key:'hourly_rate',label:'Valor por hora nesta sessão (R$)',type:'number',min:0,max:9999999999.99,step:.01,required:true,wide:true}
];
const advanceFields:Field[]=[
  {key:'work_date',label:'Data do adiantamento',type:'date',required:true},
  {key:'amount',label:'Valor (R$)',type:'number',min:.01,max:9999999999.99,step:.01,required:true},
  {key:'notes',label:'Observação',type:'textarea',wide:true}
];
function Financial({days,showSources=false,showRent=true}:{days:RecordData[];showSources?:boolean;showRent?:boolean}) {
  const value=workTotals(days);
  return <><div className="simple-metrics work-metrics">{[
    ['Horas trabalhadas',duration(value.seconds)],['Valor bruto',brl(value.gross)],['Descontos',brl(value.deductions)],
    ['Valor líquido',brl(value.net)],
    ...(showRent?[['Aluguel',brl(value.rent)]]:[]),['Pagamento pessoal',brl(value.personal)]
  ].map(([label,amount])=><div className="card" key={label}><span>{label}</span><strong className={label==='Pagamento pessoal'&&value.personal<0?'negative-balance':undefined}>{amount}</strong></div>)}</div>
    {showSources&&<dl className="work-hour-sources">
      <div><dt>Cronômetro</dt><dd>{duration(value.clockSeconds)}</dd></div>
      <div><dt>Atendimentos</dt><dd>{duration(value.maintenanceSeconds)}</dd></div>
    </dl>}
  </>;
}
export function Work({user,view,initialMonth,initialWorker}:{user:User;view:'clock'|'calendar'|'discounts';initialMonth?:string|null;initialWorker?:string|null}) {
  const today=dayKey();
  const calendar=view==='calendar';
  const [month,setMonth]=useState(initialMonth&&/^\d{4}-(0[1-9]|1[0-2])$/.test(initialMonth)?initialMonth:calendar?today.slice(0,7):'');
  const [dayFilter,setDayFilter]=useState('');
  const [selected,setSelected]=useState(today),[edit,setEdit]=useState<RecordData|null>(null),[message,setMessage]=useState(''),[failure,setFailure]=useState(''),[busy,setBusy]=useState(false);
  const operator=isWorkOperator(user);
  const [worker,setWorker]=useState(operator?'':initialWorker||'');
  const [editingSession,setEditingSession]=useState<RecordData|null>(null);
  const [advanceId,setAdvanceId]=useState('');
  const canTrack=user.role==='admin'||operator;
  const canManage=can(user,'manage_settings');
  const source=useData<RecordData>(calendar?workPath(month+'-01',endMonth(month)):'/work?period=all',!calendar&&!operator?30000:undefined);
  const requests=useData<RecordData[]>(calendar?'/tickets':null);
  const [now,setNow]=useState(Date.now());
  const active=source.data?.active;
  const clientClock=Number(source.data?.serverTime?Date.parse(source.data.serverTime):0);
  const [offset,setOffset]=useState(0);
  useEffect(()=>{if(clientClock)setOffset(clientClock-Date.now());},[clientClock]);
  useEffect(()=>{
    if(!active)return;
    const timer=window.setInterval(()=>setNow(Date.now()),250);
    return ()=>window.clearInterval(timer);
  },[active]);
  const workers:RecordData[]=source.data?.workers||[];
  const selectedWorker=workers.some(person=>person.id===worker)?worker:'';
  const hoursGuide=user.role==='cleaner'?'cleaningHours':'hours';
  const showRent=user.role!=='cleaner'&&workers.find(person=>person.id===selectedWorker)?.role!=='cleaner';
  const workerDays:RecordData[]=(source.data?.days||[]).filter((day:RecordData)=>!selectedWorker||day.user_id===selectedWorker);
  const months=Array.from(new Set([today.slice(0,7),...workerDays.filter(row=>row.sessions.length||row.discounts.length).map(row=>row.work_date.slice(0,7)),...(month?[month]:[])])).sort().reverse();
  const monthDays=workerDays.filter(row=>!month||row.work_date.startsWith(month));
  const days=dayFilter?monthDays.filter(row=>row.work_date===dayFilter):monthDays;
  const daysByDate=new Map<string,RecordData[]>();
  for(const row of monthDays){
    if(!row.sessions.length&&!row.discounts.length)continue;
    const group=daysByDate.get(row.work_date)||[];
    group.push(row);
    daysByDate.set(row.work_date,group);
  }
  const index=Array.from(daysByDate,([date,entries])=>({id:date,date,...workTotals(entries)}));
  const period=dayFilter?dateLabel(dayFilter):month?periodLabel(month):'Todos os meses · Todos os dias';
  const selectedDays=days.filter((row:RecordData)=>row.work_date===selected);
  const selectedTickets=(requests.data||[]).filter(row=>row.closed_at&&dayKey(new Date(row.closed_at))===selected&&row.status==='Concluído');
  const sessions=days.flatMap((row:RecordData)=>row.sessions.map((item:RecordData)=>({...item,name:row.name})));
  const discounts=days.flatMap((row:RecordData)=>row.discounts.map((item:RecordData)=>({...item,name:row.name})));
  const monthOffset=new Date(month+'-01T12:00:00Z').getUTCDay();
  function move(delta:number){const changed=changeMonth(month,delta);setMonth(changed);setSelected(changed+'-01');}
  function keepDateVisible(date:string){
    if(month)setMonth(date.slice(0,7));
    if(dayFilter)setDayFilter(date);
  }
  function newDiscount(){
    if(operator)setAdvanceId(crypto.randomUUID());
    else setEdit({user_id:selectedWorker,work_date:dayFilter||today});
  }
  async function action(task:()=>Promise<unknown>,notice:string) {
    setBusy(true);setFailure('');setMessage('');
    try{await task();setMessage(notice);source.reload();}catch(error){setFailure((error as Error).message);}finally{setBusy(false);}
  }
  const discountFields:Field[]=[
    {key:'user_id',label:'Profissional',type:'select',required:true,options:(source.data?.workers||[]).map((x:RecordData)=>({label:x.name,value:x.id}))},
    {key:'work_date',label:'Data de referência',type:'date',required:true},
    {key:'amount',label:'Valor (R$)',type:'number',min:.01,step:.01,required:true},{key:'reason',label:'Motivo',required:true},
    {key:'notes',label:'Observação',type:'textarea',wide:true}
  ];
  return <>
    <PageTitle help={<TutorialButton topic={view==='clock'?hoursGuide:view==='calendar'?'calendar':'discounts'}/>} title={view==='clock'?'Controle de horas':view==='calendar'?'Calendário':'Descontos'} description={view==='clock'?'Registre sessões de trabalho e acompanhe a remuneração.':view==='calendar'?'Consulte sessões, descontos e serviços por dia.':'Gerencie os lançamentos vinculados às horas do zelador.'} actions={
      !calendar&&<>
        <button className="btn secondary" onClick={newDiscount}><Plus size={18}/> Novo desconto</button>
        {view==='discounts'&&canManage&&<ClosingDiscounts saved={notice=>{source.reload();setMessage(notice);}}/>}
      </>
    }/>
    <Success message={message}/><ErrorNotice message={failure||source.error}/>
    {!source.data&&!source.error&&<Loading/>}
    {source.data&&<>
      {view==='clock'&&<section className="card checkpoint"><div><span className="metric-icon gold"><Clock3 size={23}/></span><div><h2>{active?(active.maintenance_ticket_id?'Atendimento em andamento':'Trabalho em andamento'):'Sessão de trabalho'}</h2><p>{active?'Iniciada em '+dateLabel(active.started_at)+' às '+hour(active.started_at):'Valor configurado: '+brl(source.data.settings.hourly_rate)+' por hora'}</p></div></div><strong>{duration(active?(now+offset-Date.parse(active.started_at))/1000:0)}</strong>
        {canTrack&&<button className="btn primary" disabled={busy} onClick={()=>action(()=>api('/work/'+(active?'stop':'start'),'POST'),active?'Sessão finalizada.':'Sessão iniciada.')}>{active?<Square size={17}/>:<Play size={17}/>} {active?'Finalizar trabalho':'Iniciar trabalho'}</button>}</section>}
      <div className="toolbar split">{calendar?<><div className="month-nav"><button className="icon-btn" aria-label="Mês anterior" onClick={()=>move(-1)}><ChevronLeft size={19}/></button><strong>{periodLabel(month)}</strong><button className="icon-btn" aria-label="Próximo mês" onClick={()=>move(1)}><ChevronRight size={19}/></button></div><label className="month-input"><CalendarDays size={18}/><input type="month" aria-label="Selecionar mês e ano" value={month} onChange={event=>{if(event.target.value){setMonth(event.target.value);setSelected(event.target.value+'-01');}}}/></label></>:<>
        <Select label="Mês das horas" value={month} onChange={value=>{setMonth(value);setDayFilter('');}} options={[
          {value:'',label:'Todos os meses'},...months.map(value=>({value,label:periodLabel(value)}))
        ]}/>
        <Select label="Dia das horas" value={dayFilter} onChange={setDayFilter} options={[
          {value:'',label:'Todos os dias'},...index.map(row=>({value:row.date,label:dateLabel(row.date)}))
        ]}/>
        {!operator&&<Select label="Profissional" value={selectedWorker} onChange={value=>{setWorker(value);setDayFilter('');}} options={[
          {value:'',label:'Toda a equipe'},...workers.map(person=>({value:person.id,label:person.name}))
        ]}/>}
      </>}</div>
      {calendar?<div className="calendar-layout"><section className="card panel calendar">
        <div className="calendar-grid">{['Dom','Seg','Ter','Qua','Qui','Sex','Sáb'].map(name=><b key={name}>{name}</b>)}
        {Array.from({length:monthOffset},(_,i)=><span key={'offset'+i}/>)}
        {Array.from({length:Number(endMonth(month).slice(-2))},(_,i)=>{
          const date=toIso(month,i+1),entry=days.filter((row:RecordData)=>row.work_date===date);
          const hasWork=entry.some((row:RecordData)=>row.sessions.length),hasDiscount=entry.some((row:RecordData)=>row.discounts.length),hasTicket=(requests.data||[]).some(row=>row.closed_at&&row.status==='Concluído'&&dayKey(new Date(row.closed_at))===date);
          return <button key={date} className={date===selected?'selected':''} aria-pressed={date===selected} aria-label={dateLabel(date)+(hasWork?', trabalho':'')+(hasDiscount?', desconto':'')+(hasTicket?', manutenção concluída':'')} onClick={()=>setSelected(date)}>{i+1}<span className="calendar-dots">{hasWork&&<i/>}{hasDiscount&&<i/>}{hasTicket&&<i/>}</span></button>;
        })}</div><div className="calendar-key"><span>● Trabalho</span><span>● Desconto</span><span>● Manutenção</span></div>
      </section><section className="card panel"><div className="panel-header"><div><h2>{dateLabel(selected)}</h2><p>Atividades do dia</p></div></div>
        {selectedDays.length||selectedTickets.length?<><Financial days={selectedDays} showRent={showRent}/><h3>Sessões e descontos</h3><ul className="plain-list">{selectedDays.flatMap((row:RecordData)=>[
          ...row.sessions.map((item:RecordData)=><li key={item.id}>{row.name} · {workSource(item)} · {hour(item.started_at)}–{hour(item.ended_at)} · {countedTime(item)} · {brl(item.gross)}</li>),
          ...row.discounts.map((item:RecordData)=><li key={item.id}>{item.reason} · {brl(item.amount)} {item.notes&&'· '+item.notes}</li>)
        ])}</ul>{selectedTickets.length>0&&<><h3>Serviços concluídos</h3><ul className="plain-list">{selectedTickets.map(item=><li key={item.id}>{item.protocol} · {item.resolution}</li>)}</ul></>}</>:<Empty title="Dia sem atividades" description="Selecione outro dia para consultar os registros."/>}
      </section></div>:<>
      <section className="card panel work-period-summary"><div className="panel-header"><div><h2>{dayFilter?'Total do dia':month?'Total do mês':'Total acumulado'}</h2><p>{period}</p></div></div>
        <Financial days={days} showSources={view==='clock'} showRent={showRent}/>
      </section>
      {view==='clock'&&showRent&&<MonthlyRent user={user} month={month||dayFilter.slice(0,7)||today.slice(0,7)} worker={selectedWorker} onSettled={source.reload}/>}
      <section className="card panel"><div className="panel-header"><h2>{view==='discounts'?'Lançamentos do período':'Sessões do período'}</h2></div>
        {view==='discounts'?<DataTable items={discounts} columns={discountColumns}
          actions={row=><div className="row-actions"><button className="btn small secondary" onClick={()=>setEdit(row)}>Editar</button><button className="icon-btn" aria-label="Excluir desconto" disabled={busy} onClick={()=>{if(confirm('Excluir este desconto do cálculo?'))void action(()=>api('/discounts/'+row.id,'DELETE'),'Desconto excluído.');}}><Trash2 size={16}/></button></div>}/>:
        <DataTable items={sessions} columns={[{label:'Data',render:x=>dateLabel(x.work_date)},{label:'Profissional',key:'name'},{label:'Origem',render:workSource},{label:'Início',render:x=>hour(x.started_at)},{label:'Fim',render:x=>hour(x.ended_at)},{label:'Horas contabilizadas',render:countedTime},{label:'Valor/hora',render:x=>brl(x.hourly_rate)},{label:'Bruto',render:x=>brl(x.gross)}]}
          actions={canTrack||canManage?row=>(canManage||row.user_id===user.id)&&row.ended_at&&<button className="btn small secondary" onClick={()=>setEditingSession(row)}>Editar sessão</button>:undefined}/>}
      </section></>}
      {view==='clock'&&discounts.length>0&&<section className="card panel"><div className="panel-header"><h2>Descontos do período</h2></div><DataTable items={discounts} columns={discountColumns}/></section>}
      {!calendar&&index.length>0&&<details className="card panel work-day-index"><summary>Índice por dia <span>{index.length} {index.length===1?'dia registrado':'dias registrados'}</span></summary>
        <DataTable items={index} columns={[{label:'Dia',render:row=>dateLabel(row.date)},{label:'Horas',render:row=>duration(row.seconds)},
          {label:'Bruto',render:row=>brl(row.gross)},{label:'Descontos',render:row=>brl(row.deductions)},{label:'Líquido',render:row=>brl(row.net)},
          ...(showRent?[{label:'Aluguel',render:(row:RecordData)=>brl(row.rent)}]:[]),{label:'Pagamento pessoal',render:row=><span className={row.personal<0?'negative-balance':undefined}>{brl(row.personal)}</span>}]}
          actions={row=><button className="btn small secondary" onClick={()=>{setDayFilter(row.date);window.scrollTo(0,0);}}>Ver dia</button>}/>
      </details>}
    </>}
    {edit&&<Modal help={<TutorialButton topic="discounts"/>} title={edit.id?'Editar desconto':'Novo desconto'} onClose={()=>setEdit(null)}><Form fields={discountFields} initial={edit} onSave={async value=>{await api('/discounts'+(edit.id?'/'+edit.id:''),edit.id?'PATCH':'POST',value);keepDateVisible(value.work_date);setEdit(null);source.reload();setMessage('Desconto salvo.');}}/></Modal>}
    {editingSession&&<Modal help={<TutorialButton topic={hoursGuide}/>} title="Editar sessão" onClose={()=>setEditingSession(null)}><Form fields={sessionFields}
      initial={{start:localClock(editingSession.started_at),end:localClock(editingSession.ended_at),hourly_rate:editingSession.hourly_rate}}
      button="Salvar sessão" onSave={async value=>{
        await api('/work/sessions/'+editingSession.id,'PATCH',value);
        keepDateVisible(value.start.slice(0,10));setEditingSession(null);source.reload();setMessage('Sessão atualizada.');
      }}/></Modal>}
    {advanceId&&<Modal help={<TutorialButton topic={hoursGuide}/>} title="Novo desconto" onClose={()=>setAdvanceId('')}><Info>O desconto será registrado com o motivo Adiantamento.</Info><Form fields={advanceFields}
      initial={{work_date:dayFilter||today}} button="Salvar desconto"
      onSave={async value=>{
        await api('/work/advances','POST',{...value,id:advanceId});
        keepDateVisible(value.work_date);setAdvanceId('');source.reload();setMessage('Desconto registrado.');
      }}/></Modal>}
  </>;
}
export function Reports() {
  const today=dayKey();
  const [type,setType]=useState('Horas trabalhadas'),[range,setRange]=useState('Todos os meses'),[from,setFrom]=useState(today.slice(0,8)+'01'),[to,setTo]=useState(today),[message,setMessage]=useState(''),[failure,setFailure]=useState('');
  const [worker,setWorker]=useState('');
  const all=range==='Todos os meses';
  const work=useData<RecordData>(type==='Horas trabalhadas'?(all?'/work?period=all':workPath(from,to)):null, 30000);
  const rent=useData<{due:RecordData[];payments:RecordData[]}>(type==='Financeiro'?'/reports/finance?'+(all?'period=all':'from='+from+'&to='+to):null);
  const tickets=useData<RecordData[]>(type==='Manutenção'?'/tickets':null);
  const workers:RecordData[]=work.data?.workers||[];
  const selectedWorker=workers.find(person=>person.id===worker);
  const showRent=selectedWorker?.role!=='cleaner';
  const days:RecordData[]=(work.data?.days||[]).filter((day:RecordData)=>!selectedWorker||day.user_id===selectedWorker.id);
  const receipts=rent.data?.payments||[];
  const entries=type==='Financeiro'?(rent.data?.due||[]):(tickets.data||[]).filter(row=>{
    if(all)return true;
    const opened=dayKey(new Date(row.created_at)),closed=row.closed_at?dayKey(new Date(row.closed_at)):'';
    return (opened>=from&&opened<=to)||(closed>=from&&closed<=to);
  });
  function change(value:string){
    setRange(value);
    if(value==='Todos os meses'||value==='Personalizado')return;
    setTo(today);
    setFrom(value==='Diário'?today:value==='Semanal'?addDays(today,-6):today.slice(0,8)+'01');
  }
  const sessions=days.flatMap((row:RecordData)=>row.sessions.map((x:RecordData)=>({...x,name:row.name})));
  const timeRows=sessions.map((x:RecordData)=>[dateLabel(x.work_date),x.name,workSource(x),hour(x.started_at),hour(x.ended_at),countedTime(x),Number(x.hourly_rate),x.gross]);
  const discounts=days.flatMap((row:RecordData)=>row.discounts.map((x:RecordData)=>({...x,name:row.name})));
  const values=workTotals(days);
  const rowsExport=type==='Horas trabalhadas'?[
    ['Data','Profissional','Origem','Início','Fim','Horas contabilizadas','Valor por hora','Bruto'],...timeRows,
    [],['Descontos','Data','Profissional','Motivo','Observação','Valor'],...discounts.map((x:RecordData)=>['Desconto',dateLabel(x.work_date),x.name,x.reason,x.notes,Number(x.amount)]),
    [],['Total de horas','Bruto','Descontos','Líquido',...(showRent?['Aluguel']:[]),'Pagamento pessoal','Saldo devedor'],
    [duration(values.seconds),values.gross,values.deductions,values.net,...(showRent?[values.rent]:[]),values.personal,values.debt]
  ]:type==='Financeiro'?[
    ['Morador','Unidade','Vencimento','Total','Pago','Saldo','Situação'],...entries.map(x=>[x.resident_name,x.unit_name,dateLabel(x.due_on),Number(x.total),Number(x.paid),Number(x.balance),x.status]),
    [],['Data do recebimento','Morador','Imóvel','Unidade','Valor'],...receipts.map(x=>[dateLabel(x.paid_on),x.resident_name,x.property_name,x.unit_name,Number(x.amount)])
  ]:[['Protocolo','Categoria','Imóvel','Unidade','Abertura','Conclusão','Situação','Serviço'],...entries.map(x=>[x.protocol,x.category,x.property_name,x.unit_name,dateLabel(x.created_at),dateLabel(x.closed_at),x.status,x.resolution])];
  const report=['MORGANA KITNETS',type==='Horas trabalhadas'?'RELATÓRIO DE TRABALHO':('RELATÓRIO · '+type.toUpperCase()),'Período: '+(all?'Todos os meses':dateLabel(from)+' a '+dateLabel(to)),...(selectedWorker?['Profissional: '+selectedWorker.name]:[]),'',
    ...(type==='Horas trabalhadas'?[
      'HORAS TRABALHADAS','Total: '+duration(values.seconds),'Sessões concluídas: '+values.sessions,'',
      'FINANCEIRO','Bruto: '+brl(values.gross),'Descontos: '+brl(values.deductions),'Líquido: '+brl(values.net),
      ...(showRent?['Aluguel: '+brl(values.rent)]:[]),'Pagamento pessoal: '+brl(values.personal),...(values.debt?['Saldo devedor: '+brl(values.debt)]:[]),'',
      'DETALHAMENTO',...timeRows.map((row: unknown[])=>row.join(' · ')),'','DESCONTOS',...discounts.map((x:RecordData)=>dateLabel(x.work_date)+' · '+brl(x.amount)+' · '+x.reason+' '+x.notes),
      '','Total final: '+brl(values.net)
    ]:rowsExport.slice(1).map(row=>row.join(' · ')))
  ].join('\n');
  const activeSource=type==='Horas trabalhadas'?work:type==='Financeiro'?rent:tickets;
  return <><PageTitle help={<TutorialButton topic="reports"/>} title="Relatórios" description="Consulte e compartilhe os resultados da operação por período." actions={<>
    <button className="btn secondary" disabled={Boolean(activeSource.error)||!activeSource.data} onClick={()=>csv('morgana-'+(all?'todos-os-meses':from),rowsExport)}><Download size={17}/> Exportar CSV</button>
    <button className="btn primary" disabled={Boolean(activeSource.error)||!activeSource.data} onClick={async()=>{setFailure('');try{await copy(report);setMessage('Relatório copiado para o WhatsApp.');}catch{setFailure('Seu navegador não deu acesso à área de transferência. Use a exportação CSV.');}}}><Copy size={17}/> Copiar para WhatsApp</button>
    </>}/>
    <Success message={message}/><ErrorNotice message={failure||activeSource.error}/>
    <div className="toolbar"><Select label="Relatório" value={type} onChange={setType} options={options(['Horas trabalhadas','Financeiro','Manutenção'])}/><Select label="Período" value={range} onChange={change} options={options(['Diário','Semanal','Mensal','Todos os meses','Personalizado'])}/>
      {type==='Horas trabalhadas'&&workers.length>0&&<Select label="Profissional" value={selectedWorker?.id||''} onChange={setWorker} options={[
        {value:'',label:'Toda a equipe'},...workers.map(person=>({value:person.id,label:person.name}))
      ]}/>}
      {!all&&<><label className="inline-field">De <input type="date" value={from} onChange={event=>{if(event.target.value){setFrom(event.target.value);setRange('Personalizado');}}}/></label><label className="inline-field">Até <input type="date" value={to} onChange={event=>{if(event.target.value){setTo(event.target.value);setRange('Personalizado');}}}/></label></>}</div>
    {!activeSource.data?(activeSource.error?null:<Loading/>):type==='Horas trabalhadas'?<><Financial days={days} showRent={showRent}/><section className="card panel"><div className="panel-header"><div><h2>Detalhamento das sessões</h2><p>{values.sessions} sessões concluídas</p></div></div><DataTable items={sessions} columns={[
      {label:'Data',render:x=>dateLabel(x.work_date)},{label:'Profissional',key:'name'},{label:'Origem',render:workSource},{label:'Início',render:x=>hour(x.started_at)},{label:'Fim',render:x=>hour(x.ended_at)},{label:'Horas contabilizadas',render:countedTime},{label:'Valor/hora',render:x=>brl(x.hourly_rate)},{label:'Bruto',render:x=>brl(x.gross)}]}/></section>
    <section className="card panel"><div className="panel-header"><h2>Descontos do período</h2></div><DataTable items={discounts} columns={discountColumns}/></section></>:
    <><div className="simple-metrics">{(type==='Financeiro'?
      [['Previsto',brl(total(entries,'total'))],['Recebido no período',brl(total(receipts,'amount'))],['Saldo atual',brl(total(entries,'balance'))],
       ['Em atraso',brl(total(entries.filter(row=>row.due_on<today),'balance'))],['Descontos',brl(total(entries,'discount'))]]:
      [['Solicitações',entries.length],['Concluídas',entries.filter(row=>row.status==='Concluído').length],
       ['Pendentes',entries.filter(row=>!['Concluído','Cancelado'].includes(row.status)).length]]
    ).map(([label,value])=><div className="card" key={label}><span>{label}</span><strong>{value}</strong></div>)}</div>
    <section className="card panel"><div className="panel-header"><div><h2>{type==='Financeiro'?'Aluguéis no período':'Manutenções no período'}</h2><p>{entries.length} registros</p></div></div>
      <DataTable items={entries} columns={type==='Financeiro'?[
        {label:'Morador',key:'resident_name'},{label:'Vencimento',render:x=>dateLabel(x.due_on)},{label:'Previsto',render:x=>brl(x.total)},{label:'Pago',render:x=>brl(x.paid)},{label:'Saldo',render:x=>brl(x.balance)},{label:'Situação',render:x=><Badge value={x.status}/>}
      ]:[{label:'Protocolo',key:'protocol'},{label:'Categoria',key:'category'},{label:'Abertura',render:x=>dateLabel(x.created_at)},{label:'Conclusão',render:x=>dateLabel(x.closed_at)},{label:'Serviço',key:'resolution'},{label:'Tempo de atendimento',render:x=>x.started_at&&x.closed_at?duration((Date.parse(x.closed_at)-Date.parse(x.started_at))/1000):'—'},{label:'Situação',render:x=><Badge value={x.status}/>}]} actions={type==='Manutenção'?row=><a className="btn small secondary" href={appUrl('/manutencao?chamado='+row.id)}>Ver serviço e fotos</a>:undefined}/></section>
    {type==='Financeiro'&&<section className="card panel"><div className="panel-header"><div><h2>Recebimentos no período</h2><p>Pagamentos pela data em que foram recebidos.</p></div></div>
      <DataTable items={receipts} columns={[{label:'Recebimento',render:x=>dateLabel(x.paid_on)},{label:'Morador',key:'resident_name'},{label:'Unidade',render:x=>x.property_name+' · '+x.unit_name},{label:'Valor',render:x=>brl(x.amount)}]}/>
    </section>}</>}
  </>;
}
