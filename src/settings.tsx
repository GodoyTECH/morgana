import { TutorialButton } from './tutorial';
import { useState } from 'react';
import { KeyRound, Plus, ShieldCheck } from 'lucide-react';
import { api } from './services';
import { can, DataTable, ErrorNotice, Fields, Form, Info, Loading, Modal, PageTitle, readForm, Success, type Field, type RecordData, type User, useData } from './ui';

const sectionFields:Record<string,Field[]>={
  work:[{key:'hourly_rate',label:'Valor padrão por hora (R$)',type:'number',min:0,step:.01,required:true},{key:'rent_percent',label:'Percentual para aluguel (%)',type:'number',min:0,max:100,step:.01,required:true}],
  contact:[{key:'caretaker_phone',label:'WhatsApp do zelador (com DDI)',type:'tel'},{key:'public_phone',label:'WhatsApp da vitrine (com DDI)',type:'tel'},{key:'public_email',label:'E-mail público',type:'email'}],
  pix:[{key:'key',label:'Chave PIX'},{key:'key_type',label:'Tipo de chave'},{key:'beneficiary',label:'Favorecido'},{key:'bank',label:'Instituição financeira'},{key:'instructions',label:'Instruções para o morador',type:'textarea',wide:true}]
};
const sectionTitles:Record<string,string>={contact:'Contatos',pix:'Dados PIX',work:'Remuneração do zelador'};
const permissions=[
  {key:'manage_rentals',label:'Gerenciar imóveis, locações e pagamentos'},
  {key:'manage_maintenance',label:'Gerenciar manutenção'},
  {key:'manage_settings',label:'Alterar configurações'}
];
export function ChangePassword({onDone}:{onDone:()=>void}) {
  return <Form button="Alterar senha" fields={[{key:'current',label:'Senha atual',type:'password',autoComplete:'current-password',required:true},{key:'password',label:'Nova senha (mín. 12 caracteres)',type:'password',required:true}]}
    onSave={async values=>{await api('/password','POST',values);onDone();}}/>;
}
export function Settings({user}:{user:User}) {
  const source=useData<RecordData>('/settings');
  const [edit,setEdit]=useState<RecordData|null>(null),[message,setMessage]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false);
  const writable=can(user,'manage_settings');
  return <><PageTitle help={<TutorialButton topic="settings"/>} title="Configurações" description="Defina contatos, instruções de pagamento e permissões da plataforma."/>
    <Success message={message}/><ErrorNotice message={source.error||error}/>
    {!source.data&&!source.error?<Loading/>:source.data&&<>
      <form onSubmit={async event=>{
        event.preventDefault();setBusy(true);setError('');setMessage('');
        const form=event.currentTarget;
        const data=Object.fromEntries(Object.entries(sectionFields).map(([key,fields])=>[key,readForm(form,fields)]));
        try{await api('/settings','PUT',data);source.reload();setMessage('Configurações salvas.');}catch(failure){setError((failure as Error).message);}finally{setBusy(false);}
      }}>
      {Object.entries(sectionFields).map(([key,fields])=><section className="card panel" key={key}><div className="panel-header"><h2>{sectionTitles[key]}</h2></div>
        {key==='work'&&<Info>Esta é a tarifa padrão para novas sessões do cronômetro e novos atendimentos. Cada sessão usa o valor registrado quando começa.</Info>}
        <fieldset disabled={!writable}><Fields fields={fields} initial={source.data?.[key]}/></fieldset>
        {key==='work'&&<p className="muted">O aluguel do Zelador incide sobre o bruto até R$ 1.100,00 por mês. As horas da Limpeza vão para o pagamento pessoal. Os descontos saem da parte pessoal.</p>}
      </section>)}
      {writable&&<div className="form-actions"><button className="btn primary" disabled={busy}>{busy?'Salvando…':'Salvar configurações'}</button></div>}</form>
      <section className="card panel"><div className="panel-header"><div><h2>Contas da equipe</h2><p>Acessos de operação e gestão</p></div>{user.role==='admin'&&<button className="btn secondary" onClick={()=>setEdit({role:'caretaker'})}><Plus size={17}/> Nova conta</button>}</div>
        <DataTable items={source.data.users} columns={[{label:'Nome',key:'name'},{label:'E-mail',key:'email'},{label:'Acesso',render:x=>x.role==='caretaker'?'Zelador':x.role==='cleaner'?'Limpeza':x.permissions.length?x.permissions.length+' permissões adicionais':'Consulta e descontos'}]}
          actions={user.role==='admin'?row=><button className="btn small secondary" onClick={()=>setEdit(row)}><ShieldCheck size={16}/> Gerenciar</button>:undefined}/></section>
    </>}
    <section className="card panel"><div className="panel-header"><div><h2>Minha senha</h2><p>Atualize sua credencial de acesso</p></div><KeyRound size={19}/></div><ChangePassword onDone={()=>setMessage('Senha atualizada.')}/></section>
    {edit&&<Modal help={<TutorialButton topic="settings"/>} title={edit.id?'Gerenciar conta':'Nova conta da equipe'} onClose={()=>setEdit(null)}><Form
      fields={edit.id?[...(edit.role==='owner'?permissions.map(item=>({...item,type:'checkbox' as const})):[]),{key:'password',label:'Nova senha temporária (opcional)',type:'password'}]:[
        {key:'name',label:'Nome',required:true},{key:'email',label:'E-mail',type:'email',required:true},
        {key:'role',label:'Perfil',type:'select',options:[{value:'caretaker',label:'Zelador'},{value:'cleaner',label:'Limpeza'}],required:true},
        {key:'password',label:'Senha temporária (mín. 12 caracteres)',type:'password',required:true}]}
      initial={edit.id?Object.fromEntries((edit.permissions as string[]).map(key=>[key,true])):edit}
      onSave={async value=>{await api('/accounts'+(edit.id?'/'+edit.id:''),edit.id?'PATCH':'POST',edit.id?{permissions:permissions.filter(item=>value[item.key]).map(item=>item.key),password:value.password||undefined}:value);setEdit(null);source.reload();setMessage('Conta atualizada.');}}/></Modal>}
  </>;
}
