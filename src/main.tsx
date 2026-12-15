import { TutorialButton } from './tutorial';
import { TutorialLibrary, TutorialWelcome } from './tutorial-library';
import { appLabels, appLocation, appProfile, appUrl } from './app-profile';
import { InstallApp } from './install-app';
import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ArrowRight, ArrowUpRight, Bell, BookOpen, Building2, CalendarDays, ChevronRight, CircleHelp, Clock3, DoorOpen, FileBarChart2, Globe2, Home, LayoutDashboard, LogOut, Menu, Receipt, Settings2, Tags, Users, Wallet, Wrench, X } from 'lucide-react';
import '@fontsource-variable/inter';
import '@fontsource-variable/dm-sans';
import '@fontsource/dm-serif-display';
import './styles.css';
import './visual.css';
import { api, dateLabel, initials } from './services';
import { Brand, Empty, ErrorNotice, Form, isWorkOperator, Loading, Modal, type RecordData, type User, useData } from './ui';
import { Dashboard } from './dashboard';
import { FirstAccess, ManagementRecovery } from './setup';
import { Leases, Records, Rentals } from './records';
import { Maintenance, ResidentPortal } from './maintenance';
import { Reports, Work } from './work';
import { WorkHistory } from './work-history';
import { ChangePassword, Settings } from './settings';
import { Privacy, PublicCatalog } from './public';

const adminNav=[
  {title:'Gestão',items:[['/','Visão geral',LayoutDashboard],['/imoveis','Imóveis',Building2],['/unidades','Unidades',DoorOpen],['/moradores','Moradores',Users],['/locacoes','Locações',Receipt],['/alugueis','Aluguéis',Wallet],['/anuncios','Anúncios',Tags]]},
  {title:'Operação',items:[['/manutencao','Manutenção',Wrench],['/horas','Controle de horas',Clock3],['/calendario','Calendário',CalendarDays],['/descontos','Descontos',Receipt],['/relatorios','Relatórios',FileBarChart2],['/zelador','Zelador',Users]]},
  {title:'Sistema',items:[['/configuracoes','Configurações',Settings2]]}
] as const;
const residentNav=[{title:'Meu portal',items:[['/portal','Minha unidade',Home],['/portal/suporte','Meu suporte',Wrench]]}] as const;
const caretakerNav=[{title:'Operação',items:[adminNav[1].items[0],adminNav[1].items[1],adminNav[1].items[2]]}] as const;
const helpNav={title:'Ajuda',items:[['/tutoriais','Tutoriais',BookOpen]]} as const;
const roleLabel={admin:'Gestão',owner:'Proprietária',caretaker:'Zelador',cleaner:'Limpeza',resident:'Morador'};
type Session={user:User|null;demo:boolean};

function Login({demo,onLogin,go}:{demo:boolean;onLogin:()=>void;go:(path:string)=>void}) {
  const [error,setError]=useState(''),[busy,setBusy]=useState(false);
  const accounts=[['gestao','Administração'],['zelador','Zelador'],['limpeza','Limpeza'],['moradora','Moradora']];
  const demoAccounts=appProfile?accounts.filter(([key])=>key===(appProfile==='morador'?'moradora':appProfile)):accounts;
  async function login(credentials:RecordData) {
    await api('/login','POST',credentials);
    const session=await api<Session>('/session');
    if(!session.user)throw new Error('A senha foi aceita, mas a sessão não foi reconhecida. Confira se o navegador permite cookies deste site.');
    go('/');onLogin();
  }
  async function demoLogin(account:string){
    setError('');setBusy(true);
    try{await login({email:account+'@morgana.example',password:'MorganaDemo2026!'});}catch(failure){setError((failure as Error).message);}finally{setBusy(false);}
  }
  return <main className="login">
    <section className="login-feature"><Brand/><div><h1>Seu imóvel.<br/>Sua gestão.</h1><p>Acompanhe locações, pagamentos e manutenção em uma única plataforma.</p></div><a href="/vitrine">Ver kitnets disponíveis <ArrowUpRight size={17}/></a></section>
    <section className="login-panel"><div className="login-card"><div className="login-mobile-brand"><Brand/></div><h2>{appProfile?'Morgana '+appLabels[appProfile]:'Entre na sua conta'}</h2><p>Acesse a plataforma da Morgana Kitnets.</p>
      <Form fields={[{key:'email',type:'email',label:'E-mail',autoComplete:'username',required:true,wide:true},{key:'password',type:'password',label:'Senha',autoComplete:'current-password',reveal:true,required:true,wide:true}]} button="Entrar" onSave={login}/>
      {demo&&<div className="demo-login"><p>Ambiente demonstrativo</p><div>{demoAccounts.map(([account,label])=><button key={account} className="btn secondary" disabled={busy} onClick={()=>demoLogin(account)}>{label} <ArrowRight size={14}/></button>)}</div><ErrorNotice message={error}/></div>}
      {!demo&&<div className="demo-login"><a className="btn secondary" href="/demo">Entrar na demonstração <ArrowRight size={16}/></a></div>}
      <div className="toolbar"><TutorialButton topic="login"/><a className="login-privacy" href="/privacidade">Política de privacidade</a>{!demo&&<a className="login-privacy" href="/recuperar-gestao">Recuperar acesso da gestão</a>}</div>
    </div></section>
  </main>;
}
function Alerts({go,onClose}:{go:(path:string)=>void;onClose:()=>void}) {
  const {data,error}=useData<RecordData>('/dashboard');
  const list=data?[
    ...data.rent.filter((x:RecordData)=>['Vence hoje','Próximo do vencimento','Vencido'].includes(x.status)).slice(0,5).map((x:RecordData)=>({title:x.status+' · '+x.resident_name,detail:x.unit_name+' · '+dateLabel(x.due_on),path:'/alugueis'})),
    ...data.requests.slice(0,5).map((x:RecordData)=>({title:x.protocol+' · '+x.status,detail:x.category+' · '+x.unit_name,path:'/manutencao?chamado='+x.id})),
    ...data.work.flatMap((x:RecordData)=>x.discounts).slice(0,3).map((x:RecordData)=>({title:'Desconto · '+x.reason,detail:dateLabel(x.work_date),path:'/descontos'})),
    ...data.units.filter((x:RecordData)=>x.status==='Disponível').slice(0,3).map((x:RecordData)=>({title:x.name+' disponível',detail:x.property_name,path:'/unidades'}))
  ]:[];
  return <Modal help={<TutorialButton topic="alerts"/>} title="Notificações" onClose={onClose}><ErrorNotice message={error}/>{!data&&!error?<Loading/>:list.length?<div className="alert-list">{list.map((item,index)=><button key={index} onClick={()=>{onClose();go(item.path);}}><span className="round-icon gold"><Bell size={16}/></span><span><b>{item.title}</b><small>{item.detail}</small></span><ChevronRight size={16}/></button>)}</div>:<Empty title="Nenhuma notificação"/>}</Modal>;
}
function App(){
  const session=useData<Session>('/session');
  const [location,setLocation]=useState(appLocation);
  const [menu,setMenu]=useState(false),[alerts,setAlerts]=useState(false),[account,setAccount]=useState(false),[error,setError]=useState('');
  useEffect(()=>{const pop=()=>{setLocation(appLocation());setMenu(false);};window.addEventListener('popstate',pop);return()=>window.removeEventListener('popstate',pop);},[]);
  function go(path:string){
    const previous=appLocation();
    if(previous!==path){
      window.history.pushState({},'',appUrl(path));setLocation(path);
      if(!path.includes('?')||previous.split('?')[0]!==path.split('?')[0])window.scrollTo(0,0);
    }
    setMenu(false);
  }
  const path=decodeURI(location.split('?')[0]);
  const user=session.data?.user;
  if(path==='/vitrine')return <PublicCatalog go={go} listingId={new URLSearchParams(location.split('?')[1]).get('unidade')||''}/>;
  if(path==='/privacidade')return <Privacy/>;
  if(!session.data)return <div className="bootstrap"><Brand/>{session.error?<ErrorNotice message={session.error}/>:<Loading/>}</div>;
  if(!user)return <Login demo={session.data.demo} onLogin={session.reload} go={go}/>;
  if(user.must_change_password)return <main className="bootstrap"><Brand/><section className="card panel"><div className="tutorial-heading"><h1>Troque sua senha temporária</h1><TutorialButton topic="login"/></div><p>Defina uma senha para acessar a plataforma.</p><ChangePassword onDone={session.reload}/><button className="text-button" onClick={async()=>{await api('/logout','POST');session.reload();}}>Sair</button></section></main>;
  const resident=user.role==='resident';
  const caretaker=isWorkOperator(user);
  const nav=[...(resident?residentNav:caretaker?caretakerNav:adminNav),helpNav];
  const current=path==='/tutoriais'?path:resident?(path==='/portal/suporte'?path:'/portal'):
    caretaker?(caretakerNav[0].items.some(([route])=>path===route)?path:'/horas'):
    path==='/entrar'?'/':path;
  const label=nav.flatMap(group=>group.items.map(([p,l])=>({p,l}))).find(item=>item.p===current)?.l||'Painel';
  const query=new URLSearchParams(location.split('?')[1]);
  let content:React.ReactNode;
  if(current==='/tutoriais')content=<TutorialLibrary role={user.role}/>;
  else if(resident)content=<ResidentPortal user={user} go={go} view={current==='/portal/suporte'?'support':'home'}/>;
  else switch(current){
    case '/imoveis': content=<Records kind="properties" key="properties" user={user} go={go}/>;break;
    case '/unidades': content=<Records kind="units" key="units" user={user} go={go}/>;break;
    case '/moradores': content=<Records kind="residents" key="residents" user={user} go={go}/>;break;
    case '/anuncios': content=<Records kind="listings" key="listings" user={user} go={go}/>;break;
    case '/locacoes': content=<Leases user={user}/>;break;
    case '/alugueis': content=<Rentals user={user}/>;break;
    case '/manutencao': content=<Maintenance user={user} go={go} detail={query.get('chamado')||''}/>;break;
    case '/horas': content=<Work key={location} user={user} view="clock" initialMonth={query.get('mes')} initialWorker={query.get('profissional')}/>;break;
    case '/calendario': content=<Work key="calendar" user={user} view="calendar"/>;break;
    case '/descontos': content=<Work key="discounts" user={user} view="discounts"/>;break;
    case '/relatorios': content=<Reports/>;break;
    case '/zelador': content=<WorkHistory/>;break;
    case '/configuracoes': content=<Settings user={user}/>;break;
    default: content=<Dashboard go={go}/>;
  }
  async function logout(){
    try{await api('/logout','POST');go('/entrar');session.reload();setAccount(false);}catch(failure){setError((failure as Error).message);}
  }
  const quick=resident?[residentNav[0].items[0],residentNav[0].items[1]]:caretaker?caretakerNav[0].items:[adminNav[0].items[0],adminNav[0].items[1],adminNav[1].items[0],adminNav[1].items[1]];
  return <div className="app-shell">
    {menu&&<button className="drawer-backdrop" aria-label="Fechar menu" onClick={()=>setMenu(false)}/>}
    <aside className={'sidebar '+(menu?'drawer-open':'')}><div className="sidebar-brand"><Brand/><button className="icon-btn mobile-close" onClick={()=>setMenu(false)} aria-label="Fechar navegação"><X size={20}/></button></div>
      <nav aria-label="Navegação principal">{nav.map(group=><div className="nav-group" key={group.title}><div className="nav-title">{group.title}</div>{group.items.map(([p,l,Icon])=><a key={p} href={appUrl(p)} className={current===p?'active':''} aria-current={current===p?'page':undefined} onClick={event=>{if(!event.ctrlKey&&!event.metaKey){event.preventDefault();go(p);}}}><Icon size={18} strokeWidth={1.75}/><span>{l}</span>{current===p&&<span className="nav-active-dot"/>}</a>)}</div>)}</nav>
      <div className="sidebar-footer"><a className="public-shortcut" href="/vitrine" target="_blank" rel="noreferrer"><Globe2 size={17}/> Vitrine pública <ArrowUpRight size={14}/></a>
      <button className="sidebar-account" onClick={()=>setAccount(true)}><span className="avatar">{initials(user.name)}</span><span><b>{user.name}</b><small>{roleLabel[user.role]}</small></span><ChevronRight size={16}/></button></div>
    </aside>
    <div className="workspace"><header className="topbar"><div className="breadcrumb"><button className="icon-btn mobile-menu" aria-label="Abrir menu" onClick={()=>setMenu(true)}><Menu size={22}/></button><span>{resident?'Portal do morador':user.role==='cleaner'?'Painel da limpeza':caretaker?'Painel do zelador':'Painel de gestão'}</span><ChevronRight size={14}/><b>{label}</b></div>
      <div className="top-actions"><InstallApp/>{session.data.demo&&<span className="demo-tag"><i/> Demonstração</span>}<button className="icon-btn help-icon" type="button" onClick={()=>go('/tutoriais')} aria-label="Abrir tutoriais"><CircleHelp size={20}/></button>
        {!resident&&!caretaker&&<button className="icon-btn bell" aria-label="Notificações" onClick={()=>setAlerts(true)}><Bell size={20}/></button>}
        <button className="icon-btn top-avatar" aria-label="Minha conta" onClick={()=>setAccount(true)}><span className="avatar">{initials(user.name)}</span></button>
      </div>
    </header><main className="content">
      <TutorialWelcome key={user.id} userId={user.id} inLibrary={current==='/tutoriais'} onOpen={()=>go('/tutoriais')}/>
      {content}
    </main></div>
    <nav className="mobile-nav" aria-label="Navegação rápida">{quick.map(([p,l,Icon])=><button key={p} className={current===p?'active':''} onClick={()=>go(p)}><Icon size={19}/><small>{l==='Controle de horas'?'Horas':l}</small></button>)}<button onClick={()=>setMenu(true)}><Menu size={19}/><small>Mais</small></button></nav>
    {alerts&&<Alerts go={go} onClose={()=>setAlerts(false)}/>}
    {account&&<Modal help={<TutorialButton topic="account"/>} title="Minha conta" onClose={()=>setAccount(false)}><p><strong>{user.name}</strong><br/><span className="muted">{user.email} · {roleLabel[user.role]}</span></p><ChangePassword onDone={()=>setAccount(false)}/><ErrorNotice message={error}/><button className="btn secondary" onClick={logout}><LogOut size={17}/> Sair da conta</button></Modal>}
  </div>;
}
function PublicDemo() {
  return <div className="catalog demo-catalog"><header className="public-header"><Brand/><a className="btn secondary" href="/">Voltar ao login</a></header>
    <main className="content"><p className="notice">Demonstração · dados fictícios para consulta</p><Dashboard demo/></main>
  </div>;
}
const entryPath=window.location.pathname.replace(/\/$/,'');
const page=entryPath==='/demo'?<PublicDemo/>:entryPath==='/configurar-acesso'?<FirstAccess/>:
  entryPath==='/recuperar-gestao'?<ManagementRecovery/>:<App/>;

createRoot(document.getElementById('root')!).render(
  <div className="site-frame">
    {page}
    <footer className="site-credit">
      <span>© {new Date().getFullYear()} Morgana Kitnets</span>
      <span>Desenvolvido por <strong>Godoy Solutions in Tech - Caique Eduardo Godoy da Silva</strong></span>
    </footer>
  </div>
);
if(import.meta.env.PROD&&'serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(()=>undefined);
