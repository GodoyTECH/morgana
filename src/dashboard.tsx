import { TutorialButton } from './tutorial';
import { useState } from 'react';
import { ArrowDownRight, ArrowRight, ArrowUpRight, Building2, CalendarDays, CircleAlert, Clock3, DoorOpen, FileText, LayoutGrid, Wallet, Wrench } from 'lucide-react';
import { Badge, DataTable, Empty, ErrorNotice, Loading, PageTitle, Select, type RecordData, useData } from './ui';
import { brl, dateLabel, dayKey, duration, initials, periodLabel } from './services';
import { total, workTotals } from './work-summary';

const stateColors:Record<string,string>={'Ocupada':'#b39761','Disponível':'#8a9c85','Em manutenção':'#dccda9','Reservada':'#a3a9b6','Inativa':'#e7e5df'};
const monthKey=(date:Date)=>date.toISOString().slice(0,7);
function monthsThrough(month:string) {
  return Array.from({length:6},(_,i)=>{
    const date=new Date(month+'-05T12:00:00Z');
    date.setUTCMonth(date.getUTCMonth()-5+i);
    return monthKey(date);
  });
}
const chartMonth=(month:string)=>new Date(month+'-05T12:00:00Z').toLocaleDateString('pt-BR',{month:'short',timeZone:'UTC'}).replace('.','');
const lastDay=(month:string)=>new Date(Date.UTC(Number(month.slice(0,4)),Number(month.slice(5)),0)).toISOString().slice(0,10);

export function Dashboard({go,demo=false}:{go?:(path:string)=>void;demo?:boolean}) {
  const {data,error}=useData<RecordData>(demo?'/demo':'/dashboard');
  const [property,setProperty]=useState(''),[period,setPeriod]=useState(dayKey().slice(0,7)),[worker,setWorker]=useState('');
  const [hoursPeriod,setHoursPeriod]=useState('all');
  const work=useData<RecordData>(demo?null:hoursPeriod==='all'?'/work?period=all':'/work?from='+period+'-01&to='+lastDay(period),30000);
  if(error)return <ErrorNotice message={error}/>;
  if(!data)return <Loading/>;
  const Metric=go?'button':'div';
  const Detail=go?'button':'div';
  const unit=data.units.filter((row:RecordData)=>!property||row.property_id===property);
  const rented=unit.filter((item:RecordData)=>item.status==='Ocupada').length;
  const available=unit.filter((item:RecordData)=>item.status==='Disponível').length;
  const rate=unit.length?Math.round(rented/unit.length*100):0;
  const rent=data.rent.filter((item:RecordData)=>!property||item.property_id===property);
  const thisRent=rent.filter((item:RecordData)=>item.month.startsWith(period));
  const totalPaid=total(thisRent,'paid');
  const totalOpen=total(thisRent,'balance');
  const requests=data.requests.filter((item:RecordData)=>(!property||item.property_id===property));
  const open=requests.filter((item:RecordData)=>!['Concluído','Cancelado'].includes(item.status));
  const overdue=thisRent.filter((item:RecordData)=>item.balance>0&&item.due_on<data.today);
  const workDays:RecordData[]=demo?data.work.filter((item:RecordData)=>item.work_date.startsWith(period)):work.data?.days||[];
  const totals=workTotals(workDays.filter(day=>!worker||day.user_id===worker));
  const workParams=new URLSearchParams();
  if(hoursPeriod==='month')workParams.set('mes',period);
  if(worker)workParams.set('profissional',worker);
  const workSearch=workParams.toString();
  const periods=Array.from(new Set([
    dayKey().slice(0,7),period,...data.rent.map((item:RecordData)=>item.month.slice(0,7)),
    ...data.work.map((item:RecordData)=>item.work_date.slice(0,7))
  ] as string[])).sort().reverse();
  const chart=monthsThrough(period).map(month=>({month,expected:total(rent.filter((item:RecordData)=>item.month.startsWith(month)),'total'),paid:total(rent.filter((item:RecordData)=>item.month.startsWith(month)),'paid')}));
  const step=Math.max(1000,Math.ceil(Math.max(...chart.map(item=>item.expected),...chart.map(item=>item.paid))/4000)*1000);
  const segments=Object.keys(stateColors).map(label=>({label,count:unit.filter((item:RecordData)=>item.status===label).length,color:stateColors[label]})).filter(segment=>segment.count>0);
  let start=0;
  const gradient=segments.map(segment=>{
    const end=start+segment.count/unit.length*100;
    const value=segment.color+' '+start+'% '+end+'%';
    start=end;
    return value;
  }).join(',');
  const metrics=[
    {title:'Imóveis cadastrados',value:property?1:data.properties.length,icon:Building2,detail:unit.length+' unidades no total',tone:'gold',path:'/imoveis'},
    {title:'Taxa de ocupação',value:rate+'%',icon:DoorOpen,detail:rented+' ocupadas · '+available+' disponíveis',tone:'green',path:'/unidades'},
    {title:'Aluguéis recebidos',value:brl(totalPaid),icon:Wallet,detail:brl(totalOpen)+' a receber',tone:'gold',path:'/alugueis'},
    {title:'Chamados ativos',value:open.length,icon:Wrench,detail:open.filter((x:RecordData)=>x.status==='Em andamento').length+' em atendimento',tone:'blue',path:'/manutencao'},
  ];
  return <>
    <PageTitle help={<TutorialButton topic="dashboard"/>} title="Visão geral" description="Acompanhe seus imóveis, aluguéis e atendimentos em um só lugar." actions={<>
      <div className="filter-icon"><CalendarDays size={17}/><Select label="Competência" value={period} onChange={setPeriod} options={periods.map(value=>({value,label:periodLabel(value)}))}/></div>
      <div className="filter-icon property-filter"><Building2 size={17}/><Select label="Imóvel" value={property} onChange={setProperty} options={[{value:'',label:'Todos os imóveis'},...data.properties.map((row:RecordData)=>({label:row.name,value:row.id}))]}/></div>
    </>}/>
    <div className="metrics">{metrics.map(metric=><Metric key={metric.title} className="metric card" onClick={go?()=>go(metric.path):undefined}>
      <div className="metric-top"><span className={'metric-icon '+metric.tone}><metric.icon size={20} strokeWidth={1.7}/></span>{go&&<ArrowUpRight className="metric-arrow" size={17}/>}</div>
      <span className="metric-title">{metric.title}</span><strong>{metric.value}</strong><span className="metric-detail">{metric.detail}</span>
    </Metric>)}</div>
    <section className="card panel dashboard-hours">
      <div className="panel-header">
        <div><h2>Horas trabalhadas</h2><p>{!demo&&hoursPeriod==='all'?'Todos os meses':periodLabel(period)}{totals.active>0?' · '+totals.active+' em andamento':''}</p></div>
        <div className="dashboard-hours-actions">
          {!demo&&<Select label="Período das horas" value={hoursPeriod} onChange={setHoursPeriod} options={[
            {value:'all',label:'Todos os meses'},{value:'month',label:'Mês da competência'}
          ]}/>}
          {work.data&&<Select label="Profissional" value={worker} onChange={setWorker} options={[
            {value:'',label:'Toda a equipe'},...work.data.workers.map((person:RecordData)=>({value:person.id,label:person.name}))
          ]}/>}
          {go&&<button className="text-button" onClick={()=>go('/horas'+(workSearch?'?'+workSearch:''))}>Ver horas <ArrowRight size={15}/></button>}
        </div>
      </div>
      {work.error?<ErrorNotice message={work.error}/>:!demo&&!work.data?<Loading/>:<dl className="dashboard-hours-grid">
        <div className="hours-primary"><dt>Total contabilizado</dt><dd>{duration(totals.seconds)}</dd></div>
        <div><dt>Cronômetro</dt><dd>{duration(totals.clockSeconds)}</dd></div>
        <div><dt>Atendimentos</dt><dd>{duration(totals.maintenanceSeconds)}</dd></div>
        <div><dt>Valor bruto</dt><dd>{brl(totals.gross)}</dd></div>
        <div><dt>Descontos</dt><dd>{brl(totals.deductions)}</dd></div>
        <div><dt>Valor líquido</dt><dd>{brl(totals.net)}</dd></div>
        {work.data?.workers.find((person:RecordData)=>person.id===worker)?.role!=='cleaner'&&<div><dt>Aluguel do zelador</dt><dd>{brl(totals.rent)}</dd></div>}
        <div><dt>Pagamento pessoal</dt><dd className={totals.personal<0?'negative-balance':undefined}>{brl(totals.personal)}</dd></div>
      </dl>}
    </section>
    <div className="overview-grid">
      <section className="card panel finance-chart"><div className="panel-header"><div><h2>Fluxo de aluguéis</h2><p>Valores previstos e recebidos · últimos 6 meses</p></div>{go&&<button className="icon-btn panel-link" title="Ver aluguéis" aria-label="Ver aluguéis" onClick={()=>go('/alugueis')}><ArrowUpRight size={18}/></button>}</div>
        <div className="chart-key"><span><i/>Recebido</span><span><i/>Previsto</span></div>
        <div className="chart" aria-label={chart.map(item=>chartMonth(item.month)+': '+brl(item.paid)+' recebido de '+brl(item.expected)).join('; ')} role="img">
          <div className="chart-scale">{[4,3,2,1,0].map(level=><span key={level}>{level?('R$ '+(level*step/1000)+' mil'):'R$ 0'}</span>)}</div>
          <div className="chart-plot"><div className="chart-grid">{[0,1,2,3,4].map(line=><i key={line}/>)}</div>
          <div className="chart-columns">{chart.map(item=><div className="bar-group" key={item.month} title={brl(item.paid)+' recebidos de '+brl(item.expected)}><div className="bar-pair"><i style={{height:Math.max(item.paid?2:0,item.paid/(step*4)*100)+'%'}}/><i style={{height:Math.max(item.expected?2:0,item.expected/(step*4)*100)+'%'}}/></div><span>{chartMonth(item.month)}</span></div>)}</div></div>
        </div>
      </section>
      <section className="card panel occupancy"><div className="panel-header"><div><h2>Ocupação das unidades</h2><p>Distribuição por situação</p></div>{go&&<button className="icon-btn panel-link" title="Ver unidades" aria-label="Ver unidades" onClick={()=>go('/unidades')}><ArrowUpRight size={18}/></button>}</div>
        <div className="donut" style={{background:gradient?'conic-gradient('+gradient+')':'#ebe8df'}}><div><strong>{unit.length}</strong><span>unidades</span></div></div>
        <div className="occupancy-legend">{(segments.length?segments:[{label:'Disponível',count:0,color:stateColors.Disponível}]).map(segment=><div key={segment.label}><span><i style={{background:segment.color}}/>{segment.label==='Ocupada'?'Ocupadas':segment.label==='Disponível'?'Disponíveis':segment.label}</span><b>{segment.count}</b></div>)}</div>
      </section>
    </div>
    <div className="overview-grid activity-grid">
      <section className="card panel recent"><div className="panel-header"><div><h2>Chamados recentes</h2><p>Últimas solicitações de manutenção</p></div>{go&&<button className="text-button" onClick={()=>go('/manutencao')}>Ver todos <ArrowRight size={15}/></button>}</div>
        <DataTable items={requests.slice(0,4)} columns={[
          {label:'Solicitação',render:row=><Detail className="table-link" onClick={go?()=>go('/manutencao?chamado='+row.id):undefined}><span className="round-icon"><Wrench size={15}/></span><span><b>{row.category}</b><small>{row.protocol} · {row.unit_name}</small></span></Detail>},
          {label:'Imóvel',key:'property_name'},{label:'Situação',render:row=><Badge value={row.status}/>},
        ]}/>
      </section>
      <section className="card panel alerts"><div className="panel-header"><div><h2>Atenção necessária</h2><p>Pendências da operação</p></div><CircleAlert size={19}/></div>
        {overdue.length||open.length||available?<div className="alert-list">
          {!!overdue.length&&<Detail className="alert-entry" onClick={go?()=>go('/alugueis'):undefined}><span className="round-icon red"><Clock3 size={17}/></span><span><b>{overdue.length} {overdue.length===1?'aluguel vencido':'aluguéis vencidos'}</b><small>{brl(total(overdue,'balance'))} em atraso</small></span>{go&&<ArrowRight size={16}/>}</Detail>}
          {!!open.length&&<Detail className="alert-entry" onClick={go?()=>go('/manutencao'):undefined}><span className="round-icon gold"><Wrench size={17}/></span><span><b>{open.length} {open.length===1?'chamado ativo':'chamados ativos'}</b><small>Mais recente em {dateLabel(open[0].created_at)}</small></span>{go&&<ArrowRight size={16}/>}</Detail>}
          {!!available&&<Detail className="alert-entry" onClick={go?()=>go('/anuncios'):undefined}><span className="round-icon green"><LayoutGrid size={17}/></span><span><b>{available} {available===1?'unidade disponível':'unidades disponíveis'}</b><small>Consulte a vitrine de locação</small></span>{go&&<ArrowRight size={16}/>}</Detail>}
        </div>:<Empty title="Nenhuma pendência" description="A operação está em dia."/>}
      </section>
    </div>
    <section className="card panel operations"><div className="panel-header"><div><h2>Resumo da operação</h2><p>Indicadores complementares da gestão</p></div><FileText size={18}/></div><div className="operation-grid">
      <span><b>{data.residents.filter((x:RecordData)=>x.active&&(!property||unit.some((u:RecordData)=>u.name===x.unit_name&&u.property_name===x.property_name))).length}</b> Moradores ativos</span>
      <span><b>{requests.filter((x:RecordData)=>x.status==='Concluído').length}</b> Serviços concluídos</span>
      <span><b>{thisRent.filter((x:RecordData)=>['Próximo do vencimento','Vence hoje'].includes(x.status)).length}</b> Vencimentos próximos</span>
      <span><b>{thisRent.filter((x:RecordData)=>x.balance>0).length}</b> Aluguéis em aberto</span>
    </div></section>
    {data.activity.length>0&&<section className="card panel"><div className="panel-header"><div><h2>Atividade recente</h2><p>Registro de operações administrativas</p></div><ArrowDownRight size={18}/></div>
      <div className="activity-trail">{data.activity.slice(0,5).map((entry:RecordData,i:number)=><div key={i}><span className="avatar">{initials(entry.name)}</span><span><b>{entry.name}</b><small>{({create:'Cadastro',update:'Alteração','confirm-payment':'Pagamento confirmado','ticket-update':'Chamado atualizado',start:'Trabalho iniciado',stop:'Trabalho encerrado',archive:'Registro arquivado'} as Record<string,string>)[entry.action]||'Registro atualizado'}</small></span><time>{dateLabel(entry.created_at)}</time></div>)}</div>
    </section>}
  </>;
}
