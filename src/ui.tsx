import { useEffect, useId, useRef, useState, type FormEvent, type InputHTMLAttributes, type ReactNode } from 'react';
import { AlertCircle, Building2, Check, ChevronDown, CircleHelp, Eye, EyeOff, Inbox, X } from 'lucide-react';
import { appUrl } from './app-profile';
import { api } from './services';

export type RecordData = Record<string, any>;
export type User = {id:string;name:string;email:string;role:'admin'|'owner'|'caretaker'|'cleaner'|'resident';permissions:string[];must_change_password:boolean};
export function useData<T>(path: string | null, refreshMs?:number) {
  const [result,setResult]=useState<{path:string;data:T}>();
  const [failure,setFailure]=useState<{path:string;message:string}>();
  const [revision,setRevision]=useState(0);
  useEffect(()=>{
    let stale=false;
    setFailure(undefined);
    if(path===null)return;
    api<T>(path).then(data=>{if(!stale)setResult({path,data});}).catch((error:Error)=>{if(!stale)setFailure({path,message:error.message});});
    return ()=>{stale=true;};
  },[path,revision]);
  useEffect(()=>{
    if(!path||!refreshMs)return;
    const refresh=()=>{if(!document.hidden)setRevision(number=>number+1);};
    const timer=window.setInterval(refresh,refreshMs);
    window.addEventListener('focus',refresh);
    return ()=>{window.clearInterval(timer);window.removeEventListener('focus',refresh);};
  },[path,refreshMs]);
  return {data:result?.path===path?result.data:undefined,error:failure?.path===path?failure.message:'',reload:()=>setRevision(number=>number+1)};
}
export function Brand({compact=false}:{compact?:boolean}) {
  return <a className={'brand '+(compact?'compact':'')} href={appUrl("/")}><span className="brand-mark"><Building2 size={24} strokeWidth={1.65}/></span><span><strong>Morgana</strong><small>K I T N E T S</small></span></a>;
}
export function PageTitle({title,description,actions,help}:{title:string;description?:string;actions?:ReactNode;help?:ReactNode}) {
  return <div className="page-title"><div><h1>{title}</h1>{description&&<p>{description}</p>}</div>{(actions||help)&&<div className="page-actions">{actions}{help}</div>}</div>;
}
export function Empty({title='Nenhum registro encontrado',description='Os registros aparecem aqui quando estiverem disponíveis.'}:{title?:string;description?:string}) {
  return <div className="empty"><span><Inbox size={24}/></span><strong>{title}</strong><p>{description}</p></div>;
}
export function ErrorNotice({message}:{message:string}) { return message?<div className="notice error" role="alert"><AlertCircle size={17}/>{message}</div>:null; }
export function Success({message}:{message:string}) { return message?<div className="notice success" role="status"><Check size={17}/>{message}</div>:null; }
export function Loading() { return <div className="skeleton" role="status" aria-label="Carregando"><i/><i/><i/></div>; }
export function Badge({value}:{value:string}) {
  const tone=['Pago','Concluído','Disponível','Ativo','Publicado'].includes(value)?'green':
    ['Vencido','Urgente','Alta','Cancelado'].includes(value)?'red':
    ['Vence hoje','Próximo do vencimento','Pendente','Em manutenção','Aguardando material','Parcialmente pago'].includes(value)?'gold':
    ['Ocupada','Em andamento','Reservada','Em análise'].includes(value)?'blue':'neutral';
  return <span className={'badge '+tone}><i/>{value}</span>;
}
export function Select({label,value,onChange,options}:{label:string;value:string;onChange:(value:string)=>void;options:{label:string;value:string}[]}) {
  return <label className="select-wrap"><span className="sr-only">{label}</span><select aria-label={label} value={value} onChange={event=>onChange(event.target.value)}>{options.map(option=><option key={option.value} value={option.value}>{option.label}</option>)}</select><ChevronDown size={15}/></label>;
}
export function Modal({title,children,onClose,help,className}:{title:string;children:ReactNode;onClose:()=>void;help?:ReactNode;className?:string}) {
  const dialog=useRef<HTMLDialogElement>(null);
  const heading=useId();
  useEffect(()=>{
    const element=dialog.current;
    const opener=document.activeElement;
    element?.showModal();
    return ()=>{element?.close();if(opener instanceof HTMLElement&&opener.isConnected)opener.focus();};
  },[]);
  return <dialog ref={dialog} className={className} aria-labelledby={heading} onCancel={event=>{event.preventDefault();event.stopPropagation();onClose();}} onClick={event=>{if(event.target===event.currentTarget)onClose();}}>
    <div className="modal-body"><header><h2 id={heading}>{title}</h2><div className="modal-header-actions">{help}<button type="button" className="icon-btn" aria-label="Fechar" onClick={onClose}><X size={20}/></button></div></header>{children}</div>
  </dialog>;
}
export type Field = {key:string;label:string;type?:'text'|'email'|'tel'|'date'|'datetime-local'|'month'|'number'|'textarea'|'checkbox'|'password'|'select';options?:{label:string;value:string}[];required?:boolean;placeholder?:string;min?:number;max?:number;step?:number;wide?:boolean;autoComplete?:string;reveal?:boolean};
export const options=(list:string[])=>list.map(value=>({value,label:value}));
export function readForm(form: HTMLFormElement, fields: Field[]) {
  const data=new FormData(form);
  return Object.fromEntries(fields.map(field=>{
    const entered=String(data.get(field.key)??'');
    const raw=field.type==='password'?entered:entered.trim();
    const value=field.type==='checkbox'?data.has(field.key):
      field.type==='number'?(raw===''?undefined:Number(raw)):
      field.type==='month'?(raw?raw+'-01':''):raw;
    return [field.key,value];
  }));
}
function RevealablePassword(props:InputHTMLAttributes<HTMLInputElement>) {
  const [visible,setVisible]=useState(false);
  return <div className="password-control">
    <input {...props} type={visible?'text':'password'} spellCheck={false}/>
    <button type="button" className="icon-btn" aria-label={visible?'Ocultar senha':'Mostrar senha'} onClick={()=>setVisible(value=>!value)}>
      {visible?<EyeOff size={18}/>:<Eye size={18}/>}
    </button>
  </div>;
}
export function Fields({fields,initial={}}:{fields:Field[];initial?:RecordData}) {
  return <div className="fields">{fields.map(field=>{
    const value=initial[field.key]??'';
    const id='field-'+field.key;
    const shared={id,name:field.key,required:field.required,placeholder:field.placeholder};
    const autocomplete=field.autoComplete??(field.type==='password'?'new-password':undefined);
    return <div className={'field '+(field.wide?'wide':'')} key={field.key}>{field.type==='checkbox'?
      <label className="check"><input type="checkbox" name={field.key} defaultChecked={Boolean(value)}/>{field.label}</label>:
      <><label htmlFor={id}>{field.label}</label>{field.type==='textarea'?<textarea {...shared} rows={3} defaultValue={value}/>:
        field.type==='select'?<select {...shared} defaultValue={value}><option value="">Selecione</option>{field.options?.map(item=><option key={item.value} value={item.value}>{item.label}</option>)}</select>:
        field.type==='password'&&field.reveal?<RevealablePassword {...shared} autoComplete={autocomplete} defaultValue={value}/>:
        <input {...shared} type={field.type||'text'} autoComplete={autocomplete} min={field.min} max={field.max} step={field.step} defaultValue={field.type==='month'?String(value).slice(0,7):value}/>}</>}</div>;
  })}</div>;
}
export function Form({fields,initial,onSave,button='Salvar',after}:{fields:Field[];initial?:RecordData;onSave:(value:RecordData)=>Promise<unknown>;button?:string;after?:ReactNode}) {
  const [busy,setBusy]=useState(false),[error,setError]=useState('');
  async function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data=readForm(event.currentTarget,fields);
    setBusy(true);setError('');
    try{await onSave(data);}catch(failure){setError((failure as Error).message);}finally{setBusy(false);}
  }
  return <form onSubmit={submit}><Fields fields={fields} initial={initial}/>{after}<ErrorNotice message={error}/><div className="form-actions"><button className="btn primary" disabled={busy}>{busy?'Salvando…':button}</button></div></form>;
}
export function DataTable({columns,items,actions}:{columns:{label:string;key?:string;render?:(item:RecordData)=>ReactNode}[];items:RecordData[];actions?:(item:RecordData)=>ReactNode}) {
  if(!items.length)return <Empty/>;
  return <div className="table-wrap"><table><thead><tr>{columns.map(column=><th key={column.label}>{column.label}</th>)}{actions&&<th><span className="sr-only">Ações</span></th>}</tr></thead>
    <tbody>{items.map((item,index)=><tr key={item.id||index}>{columns.map(column=><td key={column.label} data-label={column.label}>{column.render?column.render(item):item[column.key||'']||'—'}</td>)}{actions&&<td className="table-actions">{actions(item)}</td>}</tr>)}</tbody></table></div>;
}
export function Info({children}:{children:ReactNode}) { return <p className="notice"><CircleHelp size={17}/>{children}</p>; }
export const isWorkOperator=(user:User)=>user.role==='caretaker'||user.role==='cleaner';
export const can=(user:User,permission?:string)=>user.role==='admin'||(isWorkOperator(user)&&permission==='manage_maintenance')||Boolean(permission&&user.role==='owner'&&user.permissions.includes(permission));
