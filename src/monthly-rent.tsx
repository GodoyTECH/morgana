import { useState } from 'react';
import { Badge, ErrorNotice, Loading, Modal, type User, can, useData } from './ui';
import { api, brl, periodLabel } from './services';
import { TutorialButton } from './tutorial';

type RentWorker={id:string;name:string;from_hours:number;paid:boolean;remaining:number;settled_at:string|null};
type RentOverview={available:boolean;month:string;target:number;workers:RentWorker[]};

export function MonthlyRent({user,month,worker,onSettled}:{user:User;month:string;worker:string;onSettled:()=>void}) {
  const source=useData<RentOverview>('/work/rent?month='+month,30000);
  const [pending,setPending]=useState<RentWorker|null>(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const people=source.data?.workers.filter(person=>!worker||person.id===worker)||[];
  async function settle(){
    if(!pending||busy)return;
    setBusy(true);setError('');
    try{
      await api('/work/rent/settle','POST',{month,user_id:pending.id});
      setPending(null);
      source.reload();
      onSettled();
    }catch(failure){
      setError((failure as Error).message);
    }finally{
      setBusy(false);
    }
  }
  if(source.data&&people.length===0)return null;
  return <section className="card panel rent-month-panel">
    <div className="panel-header"><div><h2>Aluguel mensal do zelador</h2><p>{periodLabel(month)}</p></div><TutorialButton topic="monthlyRent"/></div>
    <ErrorNotice message={source.error}/>
    {!source.data&&!source.error&&<Loading/>}
    {source.data&&people.map(person=><div className="rent-month-row" key={person.id}>
      <div><strong>{person.name}</strong><p>Das horas {brl(person.from_hours)} · Meta {brl(source.data?.target)}</p></div>
      {person.paid?<Badge value="Pago"/>:<span className="muted">Faltam {brl(person.remaining)}</span>}
      {!person.paid&&source.data?.available&&can(user,'manage_settings')&&<button type="button" className="btn secondary" onClick={()=>{setError('');setPending(person);}}>Registrar aluguel pago</button>}
    </div>)}
    {pending&&<Modal title="Registrar aluguel pago" onClose={()=>{if(!busy)setPending(null);}}>
      <p>Confirme o aluguel de {pending.name} em {periodLabel(month)}. As horas finalizadas ou lançadas depois da confirmação entram integralmente no pagamento pessoal daquele mês.</p>
      <ErrorNotice message={error}/>
      <button type="button" className="btn primary" disabled={busy} onClick={settle}>Confirmar aluguel pago</button>
    </Modal>}
  </section>;
}
