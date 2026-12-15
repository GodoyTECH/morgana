import { useEffect, useState } from 'react';
import { ArrowRight, BookOpen, Search, X } from 'lucide-react';
import guides from './tutorials.json';
import { TutorialDialog, type TutorialTopic } from './tutorial';
import { Empty, PageTitle, type User } from './ui';

type Category={title:string;topics:TutorialTopic[]};

const access:Category={title:'Acesso e aplicativo',topics:['login','account','install','privacy']};
const portal:Category={title:'Portal do morador',topics:['resident','support']};
const groups:Record<'management'|'caretaker'|'resident',Category[]> = {
  management:[
    {title:'Imóveis e locações',topics:['dashboard','properties','propertyPhotos','units','residents','leases','rentals','payment','listings','photos','catalog']},
    {title:'Atendimentos e horas',topics:['maintenance','service','hours','cleaningHours','calendar','discounts','closing','history','reports','monthlyRent']},
    {title:'Configurações e alertas',topics:['settings','alerts','firstAccess','recovery']},
    portal,access
  ],
  caretaker:[
    {title:'Controle de trabalho',topics:['hours','calendar','monthlyRent']},
    {title:'Chamados e evidências',topics:['maintenance','service']},
    access
  ],
  resident:[
    portal,
    {title:'Vitrine',topics:['catalog']},
    access
  ]
};

function searchText(value:string) {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('pt-BR').trim();
}

export function TutorialWelcome({userId,onOpen,inLibrary}:{userId:string;onOpen:()=>void;inLibrary:boolean}) {
  const key='morgana-tutorial-welcome:'+userId;
  const [visible,setVisible]=useState(()=>{
    try{return localStorage.getItem(key)!=='seen';}catch{return true;}
  });
  useEffect(()=>{
    if(!visible)return;
    try{localStorage.setItem(key,'seen');}catch{/* O aviso ainda pode ser dispensado nesta sessão. */}
  },[key,visible]);

  if(!visible||inLibrary)return null;
  return <aside className="tutorial-welcome" aria-label="Tutoriais do primeiro acesso">
    <span className="tutorial-welcome-icon"><BookOpen size={22} aria-hidden="true"/></span>
    <div>
      <h2>Conheça os tutoriais</h2>
      <p>Veja como usar as funções do seu perfil com imagens e passos guiados dentro da Morgana.</p>
    </div>
    <button type="button" className="btn primary" onClick={()=>{setVisible(false);onOpen();}}>
      Ver tutoriais <ArrowRight size={16} aria-hidden="true"/>
    </button>
    <button type="button" className="icon-btn tutorial-welcome-close" aria-label="Dispensar aviso de tutoriais" onClick={()=>setVisible(false)}>
      <X size={19} aria-hidden="true"/>
    </button>
  </aside>;
}

export function TutorialLibrary({role}:{role:User['role']}) {
  const [query,setQuery]=useState('');
  const [topic,setTopic]=useState<TutorialTopic|null>(null);
  const filter=searchText(query);
  const categories=groups[role==='admin'||role==='owner'?'management':role==='cleaner'?'caretaker':role].map(group=>({
    ...group,
    topics:group.topics.map(key=>role==='cleaner'&&key==='hours'?'cleaningHours':key).filter(key=>{
      if(role==='cleaner'&&key==='monthlyRent')return false;
      const guide=guides[key];
      return searchText([guide.title,guide.access,...guide.steps.map(step=>step.title+' '+step.detail)].join(' ')).includes(filter);
    })
  })).filter(group=>group.topics.length);

  return <>
    <PageTitle title="Tutoriais" description="Encontre o passo a passo das funções que você usa na Morgana."/>
    <div className="toolbar"><label className="search tutorial-search"><Search size={18} aria-hidden="true"/>
      <input type="search" aria-label="Buscar tutorial" placeholder="Buscar tutorial…" value={query} onChange={event=>setQuery(event.target.value)}/>
    </label></div>
    {categories.length===0?<section className="card panel"><Empty title="Nenhum tutorial encontrado" description="Busque pelo nome de uma tela ou ação."/></section>:
      categories.map(group=><section className="tutorial-category" key={group.title}>
        <h2>{group.title}</h2>
        <div className="tutorial-library-grid">
          {group.topics.map(key=>{
            const guide=guides[key];
            return <button type="button" className="card tutorial-card" key={key} aria-haspopup="dialog" onClick={()=>setTopic(key)}>
              <img src={'/tutorials/'+guide.image+'.webp'} alt="" loading="lazy" decoding="async"/>
              <span className="tutorial-card-label"><span><strong>{guide.title}</strong><small>{guide.access}</small></span>
                <ArrowRight size={17} aria-hidden="true"/>
              </span>
            </button>;
          })}
        </div>
      </section>)}
    <a className="text-button" href="/privacidade">Política de privacidade</a>
    {topic&&<TutorialDialog topic={topic} onClose={()=>setTopic(null)}/>}
  </>;
}
