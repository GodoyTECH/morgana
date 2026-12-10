import { TutorialButton } from './tutorial';
import { useState } from 'react';
import { api, brl, dateLabel } from './services';
import { Empty, ErrorNotice, Form, Info, Loading, Modal, type RecordData, useData } from './ui';

export function ClosingDiscounts({saved}:{saved:(notice:string)=>void}) {
  const [open,setOpen]=useState(false);
  const source=useData<RecordData[]>(open?'/discounts/closings':null);
  const closings=source.data||[];
  return <>
    <button className="btn secondary" onClick={()=>setOpen(true)}>Importar descontos do fechamento</button>
    {open&&<Modal help={<TutorialButton topic="closing"/>} title="Importar descontos do fechamento" onClose={()=>setOpen(false)}>
      <ErrorNotice message={source.error}/>
      {!source.data&&!source.error&&<Loading/>}
      {source.data&&(closings.length>0?<Form button="Importar descontos"
        fields={[{key:'closing_id',label:'Fechamento',type:'select',required:true,wide:true,options:closings.map(row=>({
          value:row.id,label:row.name+' · '+dateLabel(row.inicio)+' a '+dateLabel(row.fim)+' · '+brl(row.total)
        }))}]}
        after={<Info>Os descontos serão registrados na data final do fechamento. Lançamentos existentes são conferidos antes da importação.</Info>}
        onSave={async value=>{
          const {imported}=await api<{imported:number}>('/discounts/closings/'+value.closing_id,'POST');
          setOpen(false);
          saved(imported?'Descontos do fechamento registrados.':'Os descontos deste fechamento já estão registrados.');
        }}/>:<Empty title="Nenhum fechamento disponível" description="Consulte ou inclua os lançamentos em Novo desconto."/>)}
    </Modal>}
  </>;
}
