import { useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, ArrowRight, BookOpen, Maximize2 } from 'lucide-react';
import guides from './tutorials.json';
import { Modal } from './ui';

export type TutorialTopic = keyof typeof guides;

export function TutorialButton({topic}:{topic:TutorialTopic}) {
  const [step,setStep]=useState<number|null>(null);
  const guide=guides[topic];
  const image='/tutorials/'+guide.image+'.webp';
  const current=step===null?null:guide.steps[step];
  return <>
    <button type="button" className="btn secondary tutorial-trigger" aria-haspopup="dialog" onClick={()=>setStep(0)}>
      <BookOpen size={17} aria-hidden="true"/> Como usar
    </button>
    {step!==null&&current&&createPortal(
      <Modal title={'Como usar · '+guide.title} onClose={()=>setStep(null)} className="tutorial-dialog">
        <div className="tutorial-layout">
          <figure className="tutorial-figure">
            <img src={image} alt={'Tela de demonstração · '+guide.title} decoding="async"/>
            <figcaption><span>Exemplo na Morgana</span><a href={image} target="_blank" rel="noreferrer"><Maximize2 size={14} aria-hidden="true"/> Ampliar imagem</a></figcaption>
          </figure>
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
          {step+1===guide.steps.length?<button type="button" className="btn primary" onClick={()=>setStep(null)}>Concluir</button>:
            <button type="button" className="btn primary" onClick={()=>setStep(step+1)}>Próxima etapa <ArrowRight size={16} aria-hidden="true"/></button>}
        </div>
      </Modal>,document.body)}
  </>;
}
