import { TutorialButton } from './tutorial';
import { useState } from 'react';
import { appUrl } from './app-profile';
import { brl, dateLabel, hour } from './services';
import { DataTable, ErrorNotice, Loading, PageTitle, Select, type RecordData, useData } from './ui';

const sessionActions:Record<string,string>={
  start:'Sessão iniciada',stop:'Sessão finalizada','record-service':'Horas de serviço lançadas',
  'correct-work-session':'Sessão editada'
};
const discountActions:Record<string,string>={
  create:'Desconto registrado',update:'Desconto editado',archive:'Desconto excluído'
};
function sessionDetails(session:RecordData) {
  return dateLabel(session.started_at)+' '+hour(session.started_at)+' até '+
    dateLabel(session.ended_at)+' '+hour(session.ended_at)+' · '+brl(session.hourly_rate)+'/h';
}
const dateOnly=(value:string)=>dateLabel(value.slice(0,10));

export function WorkHistory() {
  const source=useData<RecordData[]>('/work/history',30000);
  const [worker,setWorker]=useState('');
  const entries=source.data||[];
  const workers=Array.from(new Map(entries.map(row=>[row.zelador_id,row.zelador])));
  return <>
    <PageTitle help={<TutorialButton topic="history"/>} title="Zelador" description="Acompanhe as sessões, alterações de horas e descontos registrados." actions={<>
      <a href={appUrl('/horas')} className="btn secondary">Ver sessões</a>
      <Select label="Profissional" value={worker} onChange={setWorker} options={[
        {value:'',label:'Toda a equipe'},...workers.map(([value,label])=>({value,label}))
      ]}/>
    </>}/>
    <ErrorNotice message={source.error}/>
    {!source.data&&!source.error&&<Loading/>}
    {source.data&&<section className="card panel">
      <div className="panel-header"><h2>Histórico de lançamentos</h2></div>
      <DataTable items={entries.filter(row=>!worker||row.zelador_id===worker)} columns={[
        {label:'Registrado em',render:row=>dateLabel(row.created_at)+' às '+hour(row.created_at)},
        {label:'Profissional',key:'zelador'},{label:'Responsável pelo registro',key:'autor'},
        {label:'Ação',render:row=>{
          if(row.entity==='work_sessions')return sessionActions[row.action]||'Sessão registrada';
          return discountActions[row.action]||'Desconto registrado';
        }},
        {label:'Detalhes',render:row=>{
          const {previous,next}=row.detail;
          if(previous&&next&&row.action==='correct-work-session')return <span className="work-history-detail">
            <span>Antes · {sessionDetails(previous)}</span>
            <span>Depois · {sessionDetails(next)}</span>
          </span>;
          if(row.entity==='work_discounts')return <span className="work-history-detail">
            <span>{dateOnly(next?.work_date||row.work_date)} · {next?.reason||row.detail.reason||row.reason} · {brl(next?.amount??row.detail.amount??row.amount)}</span>
            {next?.notes&&<small>{next.notes}</small>}
          </span>;
          return row.detail.ticket_id?'Atendimento · '+dateOnly(row.work_date):dateOnly(row.work_date);
        }}
      ]}/>
    </section>}
  </>;
}
