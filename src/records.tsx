import { TutorialButton } from './tutorial';
import { apiUrl } from './app-profile';
import { useState } from 'react';
import { ArrowUpRight, Building2, Camera, DoorOpen, KeyRound, Plus, Search, Trash2 } from 'lucide-react';
import { api, brl, dateLabel, dayKey, initials } from './services';
import { PhotoPicker } from './photo-picker';
import { Badge, can, DataTable, Empty, ErrorNotice, Form, Info, Loading, Modal, options, PageTitle, Select, Success, type Field, type RecordData, type User, useData } from './ui';

export const unitStates=['Disponível','Reservada','Ocupada','Em manutenção','Inativa'];
const rentalPermission='manage_rentals';
const moneyField=(key:string,label:string,required=true):Field=>({key,label,type:'number',step:0.01,min:0,required});
const textField=(key:string,label:string,required=true):Field=>({key,label,required});
const textarea=(key:string,label:string):Field=>({key,label,type:'textarea',wide:true});
const check=(key:string,label:string):Field=>({key,label,type:'checkbox'});
const byName=(list:RecordData[],format=(item:RecordData)=>item.name)=>list.map(item=>({value:item.id,label:format(item)}));
const selectField=(key:string,label:string,items:{label:string;value:string}[]):Field=>({key,label,type:'select',options:items,required:true});
const due:Field={key:'due_day',label:'Dia do vencimento',type:'number',min:1,max:31,required:true};
const chargeFields=(required:boolean):Field[]=>[
  moneyField('base',required?'Valor base (R$)':'Valor base (opcional)',required),
  moneyField('fees',required?'Taxas (R$)':'Taxas (opcional)',required),
  moneyField('discount','Descontos (R$)'),
  {key:'due_on',label:required?'Vencimento':'Vencimento (opcional)',type:'date',required},
  textarea('notes','Observações')
];
const temporary:Field={key:'password',label:'Senha temporária (mín. 12 caracteres)',type:'password',required:true};

export function MediaGallery({kind,id,editable,phase,resident=false}:{kind:string;id:string;editable:boolean;phase?:string;resident?:boolean}) {
  const path='/media/'+kind+'/'+id;
  const {data,error,reload}=useData<RecordData[]>(path);
  const [message,setMessage]=useState(''),[failure,setFailure]=useState(''),[busy,setBusy]=useState(false);
  const [files,setFiles]=useState<File[]>([]);
  const [progress,setProgress]=useState(0);
  async function action(task:()=>Promise<unknown>,message:string){
    setBusy(true);setMessage('');setFailure('');
    try{await task();setMessage(message);reload();}catch(e){setFailure((e as Error).message);}finally{setBusy(false);}
  }
  async function uploadPhotos(form:HTMLFormElement) {
    const data=new FormData(form);
    if(busy||!files.length)return;
    setBusy(true);setMessage('');setFailure('');
    setProgress(1);
    const failed:File[]=[];
    const errors:string[]=[];
    try {
      for (const file of files) {
        const payload=new FormData();
        payload.append('photo',file);
        const step=data.get('phase');
        if(step)payload.append('phase',step);
        try{await api(path,'POST',payload);}
        catch(error){
          failed.push(file);
          errors.push(file.name+': '+(error as Error).message);
        }
        setProgress(current=>Math.min(current+1,files.length));
      }
      const uploaded=files.length-failed.length;
      if(uploaded){setMessage(uploaded===1?'1 fotografia adicionada.':uploaded+' fotografias adicionadas.');reload();}
      if(errors.length)setFailure(errors.join(' '));
      setFiles(failed);
    } finally {setBusy(false);setProgress(0);}
  }
  return <section className="media-gallery"><h3><Camera size={17}/> Fotografias</h3><ErrorNotice message={error||failure}/><Success message={message}/>
    {data?.length?<div className="photo-grid">{data.map(photo=><div key={photo.id}><a href={apiUrl(path+'/'+photo.id)} target="_blank" rel="noreferrer"><img src={apiUrl(path+'/'+photo.id)} alt={photo.phase||'Fotografia cadastrada'}/></a>{photo.phase&&<small>{photo.phase}</small>}
      {editable&&!resident&&<div className="photo-controls"><label>Ordem <input aria-label="Ordem da foto" type="number" min={0} max={1000} defaultValue={photo.position} disabled={busy} onBlur={event=>{const position=Number(event.target.value);if(position!==photo.position)void action(()=>api(path+'/'+photo.id,'PATCH',{position}),'Ordem atualizada.');}}/></label>
        {kind!=='ticket'&&<button className="icon-btn" title="Excluir fotografia" aria-label="Excluir fotografia" disabled={busy} onClick={()=>{if(window.confirm('Excluir esta fotografia?'))void action(()=>api(path+'/'+photo.id,'DELETE'),'Fotografia excluída.');}}><Trash2 size={16}/></button>}</div>}</div>)}</div>:data&&<p className="muted">Nenhuma fotografia anexada.</p>}
    {editable&&<form className="photo-upload" onSubmit={event=>{event.preventDefault();void uploadPhotos(event.currentTarget);}}>
      {kind==='ticket'&&!resident&&<label className="field photo-phase">Etapa da fotografia
        <select key={phase} name="phase" defaultValue={phase||'Antes'} disabled={busy}><option>Antes</option><option>Depois</option><option>Solicitação</option></select>
      </label>}
      {kind==='ticket'&&resident&&<input type="hidden" name="phase" value="Solicitação"/>}
      <PhotoPicker files={files} onChange={setFiles} multiple disabled={busy}/>
      {files.length>0&&<button className="btn primary photo-submit" disabled={busy}>{progress?'Enviando '+progress+' de '+files.length+'…':files.length===1?'Enviar foto':'Enviar '+files.length+' fotos'}</button>}
    </form>}
  </section>;
}

const descriptions:Record<string,{title:string;singular:string;description:string}> = {
  properties:{title:'Imóveis',singular:'Imóvel',description:'Organize os endereços e os residenciais sob sua administração.'},
  units:{title:'Unidades',singular:'Unidade',description:'Gerencie suas kitnets, valores de locação e disponibilidade.'},
  residents:{title:'Moradores',singular:'Morador',description:'Gerencie cadastros e controle o acesso ao portal do morador.'},
  listings:{title:'Anúncios',singular:'Anúncio',description:'Gerencie as unidades disponíveis que aparecem na vitrine pública.'}
};
export function Records({kind,user,go}:{kind:'properties'|'units'|'residents'|'listings';user:User;go:(path:string)=>void}) {
  const source=useData<RecordData[]>('/'+kind);
  const propertyList=useData<RecordData[]>('/properties');
  const unitList=useData<RecordData[]>('/units');
  const [search,setSearch]=useState(''),[state,setState]=useState(''),[edit,setEdit]=useState<RecordData|null>(null),[account,setAccount]=useState<RecordData|null>(null),[photos,setPhotos]=useState<RecordData|null>(null),[message,setMessage]=useState('');
  const meta=descriptions[kind],editable=can(user,rentalPermission);
  const properties=propertyList.data||[],units=unitList.data||[];
  const fields:Record<string,Field[]>={
    properties:[textField('name','Nome do imóvel'),textField('street','Logradouro'),textField('number','Número',false),textField('complement','Complemento',false),textField('district','Bairro'),textField('city','Cidade'),textField('state','UF'),textField('postal_code','CEP',false),textarea('description','Descrição'),textarea('features','Características'),textarea('notes','Observações internas'),check('active','Imóvel ativo')],
    units:[selectField('property_id','Imóvel',byName(properties)),textField('name','Identificação'),{key:'status',label:'Situação',type:'select',options:options(unitStates),required:true},
      {key:'rooms',label:'Cômodos',type:'number',min:1,max:100,required:true},moneyField('rent','Aluguel (R$)'),moneyField('fees','Taxas (R$)'),due,check('furnished','Mobiliada'),check('bathroom','Banheiro privativo'),check('kitchen','Cozinha privativa'),textarea('description','Descrição'),textarea('features','Características')],
    residents:[textField('name','Nome completo'),{key:'phone',label:'Telefone',type:'tel',required:true},{key:'email',label:'E-mail',type:'email'},textarea('notes','Observações administrativas'),check('active','Cadastro ativo')],
    listings:[selectField('unit_id','Unidade',byName(units,item=>item.property_name+' · '+item.name)),textField('title','Título'),moneyField('price','Preço anunciado (R$)',false),
      check('published','Publicar na vitrine'),check('show_district','Exibir bairro'),{...textarea('description','Descrição pública'),required:true}]
  };
  const filtered=(source.data||[]).filter(item=>{
    const matches=String([item.name,item.title,item.city,item.property_name,item.unit_name,item.district,item.email].filter(Boolean).join(' ')).toLocaleLowerCase().includes(search.toLocaleLowerCase().trim());
    return matches&&(!state||state===item.status);
  });
  const columns:Record<string,Parameters<typeof DataTable>[0]['columns']>={
    properties:[{label:'Imóvel',key:'name'},{label:'Localização',render:x=>x.district+' · '+x.city+' / '+x.state},{label:'Unidades',render:x=>x.unit_count},{label:'Situação',render:x=><Badge value={x.active?'Ativo':'Inativo'}/>}],
    units:[{label:'Unidade',key:'name'},{label:'Imóvel',key:'property_name'},{label:'Aluguel',render:x=>brl(x.rent)},{label:'Vencimento',render:x=>'Dia '+x.due_day},{label:'Situação',render:x=><Badge value={x.status}/>}],
    residents:[{label:'Morador',render:x=><span className="person-cell"><span className="avatar">{initials(x.name)}</span><b>{x.name}</b></span>},{label:'Telefone',key:'phone'},{label:'Unidade',key:'unit_name'},{label:'Imóvel',key:'property_name'},{label:'Cadastro',render:x=><Badge value={x.active?'Ativo':'Inativo'}/>}],
    listings:[{label:'Anúncio',key:'title'},{label:'Unidade',render:x=>x.unit_name+' · '+x.property_name},{label:'Situação',render:x=><Badge value={x.status}/>},{label:'Publicação',render:x=><Badge value={x.published?'Publicado':'Rascunho'}/>}]
  };
  const actions=(row:RecordData)=><div className="row-actions">{kind==='residents'&&editable&&<button className="icon-btn" aria-label={'Acesso de '+row.name} title="Conta do morador" onClick={()=>setAccount(row)}><KeyRound size={17}/></button>}
    {['properties','listings'].includes(kind)&&<button className="icon-btn" title="Fotografias" aria-label={'Fotografias de '+(row.name||row.title)} onClick={()=>setPhotos(row)}><Camera size={17}/></button>}
    <button className="btn small secondary" onClick={()=>setEdit(row)}>{editable?'Editar':'Consultar'}</button></div>;
  return <><PageTitle help={<TutorialButton topic={kind}/>} title={meta.title} description={meta.description} actions={<>
     {kind==='residents'&&<button className="btn secondary" onClick={()=>go('/locacoes')}>Locações <ArrowUpRight size={16}/></button>}
     {kind==='listings'&&<a className="btn secondary" href="/vitrine" target="_blank" rel="noreferrer">Abrir vitrine <ArrowUpRight size={16}/></a>}
     {editable&&<button className="btn primary" onClick={()=>setEdit(kind==='units'?{status:'Disponível',rooms:1,fees:0,bathroom:true,kitchen:true,due_day:5}:kind==='listings'?{show_district:true}:{active:true})}><Plus size={18}/> {meta.singular==='Unidade'?'Nova':'Novo'} {meta.singular.toLowerCase()}</button>}
    </>}/>
    <Success message={message}/><ErrorNotice message={source.error}/>
    <div className="toolbar"><label className="search"><Search size={18}/><input aria-label={'Pesquisar '+meta.title.toLowerCase()} placeholder={'Pesquisar '+meta.title.toLowerCase()+'…'} value={search} onChange={event=>setSearch(event.target.value)}/></label>
      {kind==='units'&&<Select label="Situação" value={state} onChange={setState} options={[{value:'',label:'Todas as situações'},...options(unitStates)]}/>}
    </div>
    {!source.data&&!source.error?<Loading/>:kind==='properties'&&filtered.length?<div className="property-grid">{filtered.map(row=><PropertyCard key={row.id} row={row} actions={actions(row)}/>)}</div>:
    <section className="card content-card"><DataTable items={filtered} columns={columns[kind]} actions={actions}/></section>}
    {edit&&<Modal help={<TutorialButton topic={kind}/>} title={editable?(edit.id?'Editar ':'Cadastrar ')+meta.singular.toLowerCase():meta.singular+' · '+(edit.name||edit.title)} onClose={()=>setEdit(null)}>
      {editable?<Form fields={fields[kind]} initial={edit} onSave={async value=>{
        if(kind==='listings')value.price??=null;
        await api('/'+kind+(edit.id?'/'+edit.id:''),edit.id?'PATCH':'POST',value);source.reload();setEdit(null);setMessage('Cadastro salvo com sucesso.');
      }}/>:<dl className="detail-list">{fields[kind].map(field=><div key={field.key}><dt>{field.label}</dt><dd>{field.type==='checkbox'?edit[field.key]?'Sim':'Não':field.options?.find(option=>option.value===edit[field.key])?.label||edit[field.key]||'—'}</dd></div>)}</dl>}
    </Modal>}
    {account&&<Modal help={<TutorialButton topic="residents"/>} title={'Acesso ao portal · '+account.name} onClose={()=>setAccount(null)}><p className="muted">Defina uma senha temporária e entregue-a ao morador por um canal seguro. A senha deverá ser alterada no primeiro acesso.</p><Form fields={[{key:'email',label:'E-mail de acesso',type:'email',required:true},temporary]} initial={account} onSave={async value=>{await api('/residents/'+account.id+'/account','POST',value);source.reload();setAccount(null);setMessage('Acesso configurado.');}}/></Modal>}
    {photos&&<Modal help={<TutorialButton topic={kind==='properties'?'propertyPhotos':'photos'}/>} title={photos.name||photos.title} onClose={()=>setPhotos(null)}><MediaGallery kind={kind==='properties'?'property':'listing'} id={photos.id} editable={editable}/></Modal>}
  </>;
}
function PropertyCard({row,actions}:{row:RecordData;actions:React.ReactNode}){
  const {data}=useData<RecordData[]>('/media/property/'+row.id);
  return <article className="card property-card">{data?.[0]?<img src={apiUrl('/media/property/'+row.id+'/'+data[0].id)} alt={row.name}/>:<div className="property-placeholder"><Building2 size={36}/></div>}<div>
    <Badge value={row.active?'Ativo':'Inativo'}/><h2>{row.name}</h2><p>{row.district} · {row.city} / {row.state}</p>
    <footer><span><DoorOpen size={16}/> {row.unit_count} unidades</span>{actions}</footer></div></article>;
}
export function Leases({user}:{user:User}) {
  const source=useData<RecordData[]>('/leases'), residents=useData<RecordData[]>('/residents'),units=useData<RecordData[]>('/units');
  const [edit,setEdit]=useState<RecordData|null>(null),[end,setEnd]=useState<RecordData|null>(null),[message,setMessage]=useState('');
  const editable=can(user,rentalPermission);
  const fields:Field[]=[...(edit?.id?[]:[selectField('resident_id','Morador',byName((residents.data||[]).filter(x=>x.active))),
    selectField('unit_id','Unidade',byName((units.data||[]).filter(x=>['Disponível','Reservada'].includes(x.status)),item=>item.property_name+' · '+item.name)),
    {key:'started_on',label:'Início da locação',type:'date',required:true} as Field]),moneyField('rent','Aluguel (R$)'),due];
  return <><PageTitle help={<TutorialButton topic="leases"/>} title="Locações" description="Acompanhe contratos vigentes e o histórico de ocupação." actions={editable&&<button className="btn primary" onClick={()=>setEdit({started_on:dayKey(),due_day:5})}><Plus size={17}/> Nova locação</button>}/>
    <Success message={message}/><ErrorNotice message={source.error}/>{source.data?<section className="card content-card"><DataTable items={source.data} columns={[{label:'Morador',key:'resident_name'},{label:'Unidade',render:x=>x.property_name+' · '+x.unit_name},{label:'Início',render:x=>dateLabel(x.started_on)},{label:'Fim',render:x=>dateLabel(x.ended_on)},{label:'Valor',render:x=>brl(x.rent)},{label:'Situação',render:x=><Badge value={x.ended_on?'Encerrada':'Ativo'}/>}]} actions={editable?row=>!row.ended_on&&<div className="row-actions"><button className="btn small secondary" onClick={()=>setEdit(row)}>Editar</button><button className="btn small secondary" onClick={()=>setEnd(row)}>Encerrar</button></div>:undefined}/></section>:!source.error&&<Loading/>}
    {edit&&<Modal help={<TutorialButton topic="leases"/>} title={edit.id?'Editar locação':'Nova locação'} onClose={()=>setEdit(null)}><Form fields={fields} initial={edit} onSave={async value=>{await api('/leases'+(edit.id?'/'+edit.id:''),edit.id?'PATCH':'POST',value);setEdit(null);source.reload();units.reload();setMessage('Locação salva.');}}/></Modal>}
    {end&&<Modal help={<TutorialButton topic="leases"/>} title="Encerrar locação" onClose={()=>setEnd(null)}><p className="muted">O acesso do morador ao portal será revogado. O histórico ficará disponível para a gestão.</p><Form button="Confirmar encerramento" fields={[{key:'ended_on',label:'Data do encerramento',type:'date',required:true}]} initial={{ended_on:dayKey()}} onSave={async value=>{await api('/leases/'+end.id+'/end','POST',value);setEnd(null);source.reload();units.reload();setMessage('Locação encerrada.');}}/></Modal>}
  </>;
}
export function Rentals({user}:{user:User}) {
  const source=useData<RecordData[]>('/charges'),leases=useData<RecordData[]>('/leases'),properties=useData<RecordData[]>('/properties'),units=useData<RecordData[]>('/units');
  const [property,setProperty]=useState(''),[unit,setUnit]=useState(''),[status,setStatus]=useState(''),[month,setMonth]=useState(dayKey().slice(0,7)),[search,setSearch]=useState(''),[edit,setEdit]=useState(false),[payment,setPayment]=useState<RecordData|null>(null),[message,setMessage]=useState('');
  const editable=can(user,rentalPermission);
  const rows=(source.data||[]).filter(x=>(!status||x.status===status)&&(!property||x.property_id===property)&&(!unit||x.unit_id===unit)&&(!month||x.month.startsWith(month))&&x.resident_name.toLowerCase().includes(search.toLowerCase()));
  const fields:Field[]=[selectField('lease_id','Locação',byName(leases.data||[],row=>row.resident_name+' · '+row.unit_name)),{key:'month',label:'Competência',type:'month',required:true},...chargeFields(false)];
  return <><PageTitle help={<TutorialButton topic="rentals"/>} title="Aluguéis" description="Acompanhe vencimentos, saldos e pagamentos confirmados." actions={editable&&<button className="btn primary" onClick={()=>setEdit(true)}><Plus size={17}/> Nova cobrança</button>}/>
    <div className="simple-metrics"><div className="card"><span>Previsto</span><strong>{brl(rows.reduce((sum,row)=>sum+Number(row.total),0))}</strong></div><div className="card"><span>Recebido</span><strong>{brl(rows.reduce((sum,row)=>sum+Number(row.paid),0))}</strong></div><div className="card"><span>Saldo a receber</span><strong>{brl(rows.reduce((sum,row)=>sum+Number(row.balance),0))}</strong></div></div>
    <Success message={message}/><ErrorNotice message={source.error}/>
    <div className="toolbar"><label className="search"><Search size={18}/><input aria-label="Pesquisar morador" placeholder="Pesquisar morador…" value={search} onChange={event=>setSearch(event.target.value)}/></label>
      <input type="month" aria-label="Competência" value={month} onChange={event=>setMonth(event.target.value)}/>
      <Select label="Imóvel" value={property} onChange={value=>{setProperty(value);setUnit('');}} options={[{value:'',label:'Todos os imóveis'},...byName(properties.data||[])]}/>
      <Select label="Unidade" value={unit} onChange={setUnit} options={[{value:'',label:'Todas as unidades'},...byName((units.data||[]).filter(x=>!property||x.property_id===property),x=>x.property_name+' · '+x.name)]}/>
      <Select label="Situação" value={status} onChange={setStatus} options={[{value:'',label:'Todas as situações'},...options(['Pendente','Próximo do vencimento','Vence hoje','Vencido','Pago','Parcialmente pago'])]}/>
    </div>
    {source.data?<section className="card content-card"><DataTable items={rows} columns={[{label:'Morador',render:x=><span className="table-stack"><b>{x.resident_name}</b><small>{x.property_name} · {x.unit_name}</small></span>},{label:'Vencimento',render:x=>dateLabel(x.due_on)},{label:'Total',render:x=>brl(x.total)},{label:'Saldo',render:x=>brl(x.balance)},{label:'Situação',render:x=><Badge value={x.status}/>}]} actions={row=><button className="btn small secondary" onClick={()=>setPayment(row)}>{editable&&row.balance>0?'Registrar pagamento':'Detalhes'}</button>}/></section>:!source.error&&<Loading/>}
    {edit&&<Modal help={<TutorialButton topic="rentals"/>} title="Nova cobrança" onClose={()=>setEdit(false)}><Form fields={fields} initial={{month:month||dayKey(),discount:0}} onSave={async value=>{if(!value.due_on)delete value.due_on;await api('/charges','POST',value);setEdit(false);source.reload();setMessage('Cobrança criada.');}}/></Modal>}
    {payment&&<PaymentDialog row={payment} editable={editable} onClose={()=>setPayment(null)} saved={message=>{source.reload();setPayment(null);setMessage(message);}}/>}
  </>;
}
function PaymentDialog({row,editable,onClose,saved}:{row:RecordData;editable:boolean;onClose:()=>void;saved:(message:string)=>void}) {
  const [correcting,setCorrecting]=useState(false);
  const history=useData<RecordData[]>('/charges/'+row.id+'/payments');
  return <Modal help={<TutorialButton topic="payment"/>} title={row.resident_name} onClose={onClose}><dl className="detail-list"><div><dt>Valor base</dt><dd>{brl(row.base)}</dd></div><div><dt>Taxas</dt><dd>{brl(row.fees)}</dd></div><div><dt>Descontos</dt><dd>{brl(row.discount)}</dd></div><div><dt>Saldo</dt><dd>{brl(row.balance)}</dd></div></dl>
    <h3>Pagamentos confirmados</h3><ErrorNotice message={history.error}/>{history.data?.length?<ul className="plain-list">{history.data.map(item=><li key={item.id}>{dateLabel(item.paid_on)} · {brl(item.amount)} · {item.recorded_by}</li>)}</ul>:<p className="muted">Nenhum pagamento registrado.</p>}
    {editable&&<div className="toolbar"><button className="btn secondary" onClick={()=>setCorrecting(!correcting)}>{correcting?'Cancelar alteração':'Editar cobrança'}</button></div>}
    {correcting&&<Form fields={chargeFields(true)} initial={row} button="Salvar cobrança" onSave={async value=>{await api('/charges/'+row.id,'PATCH',value);saved('Cobrança atualizada.');}}/>}
    {editable&&!correcting&&row.balance>0&&<>
      <h3>Registrar pagamento integral ou parcial</h3>
      <Info>Informe o valor recebido. Em um pagamento parcial, o restante fica em aberto.</Info>
      <Form button="Confirmar pagamento" fields={[{...moneyField('amount','Valor recebido (R$)'),min:.01,max:Number(row.balance)},{key:'paid_on',label:'Data do pagamento',type:'date',required:true},textarea('notes','Observações')]}
        initial={{amount:row.balance,paid_on:dayKey()}} onSave={async value=>{await api('/charges/'+row.id+'/payments','POST',value);saved('Pagamento registrado.');}}/>
    </>}
  </Modal>;
}
