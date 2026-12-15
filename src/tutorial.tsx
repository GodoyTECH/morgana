import { useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, ArrowRight, BookOpen, Maximize2 } from 'lucide-react';
import guides from './tutorials.json';
import { Modal } from './ui';

export type TutorialTopic = keyof typeof guides;

export function TutorialButton({topic}:{topic:TutorialTopic}) {
  const [open,setOpen]=useState(false);
  return <>
    <button type="button" className="btn secondary tutorial-trigger" aria-haspopup="dialog" onClick={()=>setOpen(true)}>
      <BookOpen size={17} aria-hidden="true"/> Como usar
    </button>
    {open&&<TutorialDialog topic={topic} onClose={()=>setOpen(false)}/>}
  </>;
}

export function TutorialDialog({topic,onClose}:{topic:TutorialTopic;onClose:()=>void}) {
  const [step,setStep]=useState(0);
  const guide=guides[topic];
  const current=guide.steps[step] as {title:string;detail:string;image?:string};
  const screenshot=current.image||(step===0?guide.image:null);
  const image=screenshot?'/tutorials/'+screenshot+'.webp':null;
  return createPortal(
      <Modal title={'Como usar · '+guide.title} onClose={onClose} className="tutorial-dialog">
        <div className={image?'tutorial-layout':'tutorial-layout tutorial-text-only'}>
          {image&&<figure className="tutorial-figure">
            <img src={image} alt={'Tela de demonstração · '+current.title} decoding="async"/>
            <figcaption><span>Exemplo na Morgana</span><a href={image} target="_blank" rel="noreferrer"><Maximize2 size={14} aria-hidden="true"/> Ampliar imagem</a></figcaption>
          </figure>}
          <section className="tutorial-step" aria-live="polite">
            <div className="tutorial-progress">
              <span>Etapa {step+1} de {guide.steps.length}</span>
              <progress value={step+1} max={guide.steps.length} aria-label="Andamento do tutorial"/>
            </div>
            <h3>{current.title}</h3>
            <p>{current.detail}</p>
          </section>
        </div>
        <div className="tutorial-actions">
          <button type="button" className="btn secondary" disabled={step===0} onClick={()=>setStep(step-1)}><ArrowLeft size={16} aria-hidden="true"/> Anterior</button>
          {step+1===guide.steps.length?<button type="button" className="btn primary" onClick={onClose}>Concluir</button>:
            <button type="button" className="btn primary" onClick={()=>setStep(step+1)}>Próxima etapa <ArrowRight size={16} aria-hidden="true"/></button>}
        </div>
      </Modal>,document.body);
}
