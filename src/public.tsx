import { TutorialButton } from './tutorial';
import { useState } from 'react';
import { ArrowRight, Bath, Building2, ChevronLeft, ChevronRight, DoorOpen, MapPin, MessageCircle, Search } from 'lucide-react';
import { brl, wa } from './services';
import { Badge, Brand, Empty, ErrorNotice, Loading, Modal, Select, type RecordData, useData } from './ui';

export function PublicCatalog({go,listingId}:{go:(path:string)=>void;listingId:string}) {
  const source=useData<RecordData>('/public/listings');
  const [query,setQuery]=useState(''),[city,setCity]=useState(''),[budget,setBudget]=useState(''),[photo,setPhoto]=useState(0);
  const listings:RecordData[]=source.data?.listings||[];
  const detail=listings.find(item=>item.id===listingId);
  const unavailable=Boolean(listingId&&source.data&&!detail);
  const cities=Array.from(new Set(listings.map(item=>item.city as string)));
  const filtered=listings.filter(item=>(!city||city===item.city)&&(!budget||Number(item.rent)<=Number(budget))&&[item.title,item.district,item.city,item.features].join(' ').toLowerCase().includes(query.toLowerCase().trim()));
  const contact=source.data?.contact||{};
  const contactLink=wa(contact.public_phone||'','Olá! Gostaria de saber mais sobre as kitnets disponíveis.');
  return <div className="catalog"><header className="public-header"><Brand/><nav><a href="#disponiveis">Imóveis disponíveis</a><button className="btn secondary" onClick={()=>go('/entrar')}>Acessar plataforma <ArrowRight size={16}/></button></nav></header>
    <main className="public-main">
      <section className="public-hero"><div><h1>Encontre sua próxima kitnet.</h1><p>Conheça as unidades disponíveis para locação na Morgana Kitnets e fale diretamente com a nossa administração.</p><a className="btn primary" href="#disponiveis">Explorar kitnets <ArrowRight size={17}/></a></div>{listings[0]?.photos?.[0]?<img src={listings[0].photos[0]} alt="Interior de uma kitnet disponível"/>:<div className="public-placeholder"><Building2 size={64}/></div>}</section>
      <section className="public-listings" id="disponiveis"><div className="public-title tutorial-heading"><div><h2>Kitnets disponíveis</h2><p>Encontre uma unidade que combine com você.</p></div><TutorialButton topic="catalog"/></div>
        <div className="toolbar public-filters"><label className="search"><Search size={18}/><input aria-label="Buscar kitnet" placeholder="Busque por bairro ou característica" value={query} onChange={event=>setQuery(event.target.value)}/></label>
          <Select label="Cidade" value={city} onChange={setCity} options={[{value:'',label:'Todas as cidades'},...cities.map(value=>({value,label:value}))]}/>
          <Select label="Faixa de preço" value={budget} onChange={setBudget} options={[{value:'',label:'Qualquer valor'},{value:'1300',label:'Até R$ 1.300'},{value:'1600',label:'Até R$ 1.600'},{value:'2000',label:'Até R$ 2.000'}]}/>
        </div>
        <ErrorNotice message={source.error||(unavailable?'Este anúncio não está disponível. Consulte as opções abaixo.':'')}/>{!source.data&&!source.error?<Loading/>:filtered.length?<div className="property-grid public-results">{filtered.map(item=><article key={item.id} className="card property-card">
          {item.photos[0]?<img src={item.photos[0]} loading="lazy" alt={item.title}/>:<div className="property-placeholder"><Building2 size={40}/></div>}
          <div><Badge value="Disponível"/><h3>{item.title}</h3><p className="location"><MapPin size={15}/> {[item.district,item.city,item.state].filter(Boolean).join(' · ')}</p><div className="features-line"><span><DoorOpen size={16}/> {item.rooms} {item.rooms===1?'cômodo':'cômodos'}</span>{item.bathroom&&<span><Bath size={16}/> Banheiro privativo</span>}</div>
            <footer><strong>{brl(item.rent)} <small>/ mês</small></strong><button className="btn secondary" onClick={()=>{setPhoto(0);go('/vitrine?unidade='+encodeURIComponent(item.id));}}>Ver detalhes <ArrowRight size={15}/></button></footer></div>
        </article>)}</div>:!source.error&&<div className="card"><Empty title="Nenhuma kitnet disponível" description="Experimente ajustar os filtros ou volte para conferir novas unidades."/></div>}
      </section>
    </main>
    <footer className="public-footer"><Brand/>{contact.public_email&&<a href={'mailto:'+contact.public_email}>{contact.public_email}</a>}{contactLink&&<a className="btn secondary" href={contactLink} target="_blank" rel="noreferrer"><MessageCircle size={18}/> WhatsApp</a>}<a href="/privacidade">Privacidade</a>{source.data?.demo&&<span>Vitrine demonstrativa</span>}</footer>
    {detail&&<Modal help={<TutorialButton topic="catalog"/>} title={detail.title} onClose={()=>{setPhoto(0);go('/vitrine');}}>
      {detail.photos.length>0&&<div className="public-gallery"><img src={detail.photos[photo]} alt={detail.title+' · foto '+(photo+1)}/>{detail.photos.length>1&&<div><button className="icon-btn" aria-label="Foto anterior" onClick={()=>setPhoto((photo+detail.photos.length-1)%detail.photos.length)}><ChevronLeft size={20}/></button><span>{photo+1} de {detail.photos.length}</span><button className="icon-btn" aria-label="Próxima foto" onClick={()=>setPhoto((photo+1)%detail.photos.length)}><ChevronRight size={20}/></button></div>}</div>}
      <p className="location"><MapPin size={17}/> {[detail.district,detail.city,detail.state].filter(Boolean).join(' · ')}</p><p>{detail.description}</p><p>{detail.features}</p><div className="features-line">{detail.kitchen&&<span>Cozinha privativa</span>}{detail.furnished&&<span>Mobiliada</span>}</div><div className="public-detail-price"><strong>{brl(detail.rent)}</strong> / mês</div>
      {contactLink?<a className="btn primary" href={wa(contact.public_phone,'Olá! Gostaria de consultar a disponibilidade de '+detail.title+'.')} target="_blank" rel="noreferrer"><MessageCircle size={18}/> Consultar pelo WhatsApp</a>:contact.public_email?<a className="btn primary" href={'mailto:'+contact.public_email+'?subject='+encodeURIComponent(detail.title)}>Consultar por e-mail</a>:<p className="muted">O contato da vitrine ainda não foi cadastrado.</p>}
    </Modal>}
  </div>;
}
export function Privacy() {
  const {data}=useData<RecordData>('/public/listings');
  return <div className="catalog"><header className="public-header"><Brand/><a href="/vitrine">Voltar à vitrine</a></header><main className="privacy card panel">
    <div className="tutorial-heading"><h1>Privacidade</h1><TutorialButton topic="privacy"/></div><p>A Morgana Kitnets trata dados de cadastro, contato, locação, pagamentos e solicitações de manutenção para administrar a relação de locação e prestar atendimento.</p>
    <h2>Acesso e compartilhamento</h2><p>Os registros de moradores e os arquivos de manutenção têm acesso restrito. A vitrine exibe somente informações autorizadas da unidade disponível. Ao abrir o WhatsApp, confira os dados preenchidos antes de enviar a mensagem.</p>
    <h2>Seus direitos</h2><p>Solicite à administração informações sobre tratamento, acesso, correção ou eliminação de dados, conforme os prazos e as obrigações legais aplicáveis.</p>{data?.contact?.public_email?<a href={'mailto:'+data.contact.public_email}>{data.contact.public_email}</a>:<p>Use o contato fornecido pela administração da sua locação.</p>}
  </main></div>;
}
