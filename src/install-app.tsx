import { TutorialButton } from './tutorial';
import { useEffect, useState } from 'react';
import { Download, Share, Smartphone } from 'lucide-react';
import { appLabels, appProfile, appRoot, type AppProfile } from './app-profile';
import { api } from './services';
import { ErrorNotice, Modal, Success } from './ui';

type InstallPrompt = Event & {
  prompt(): Promise<unknown>;
  userChoice: Promise<{outcome:'accepted'|'dismissed'}>;
};

let deferredPrompt: InstallPrompt | null = null;
const installedMode = () =>
  window.matchMedia('(display-mode: standalone)').matches ||
  (navigator as Navigator & {standalone?:boolean}).standalone === true;

if (appProfile) {
  window.addEventListener('beforeinstallprompt',event=>{
    event.preventDefault();
    deferredPrompt=event as InstallPrompt;
  });
  window.addEventListener('appinstalled',()=>{deferredPrompt=null;});
}

export function InstallApp() {
  const [open,setOpen]=useState(()=>Boolean(appProfile&&new URLSearchParams(window.location.search).has('instalar')));
  const [busy,setBusy]=useState(false);
  const [ready,setReady]=useState(Boolean(deferredPrompt));
  const [installed,setInstalled]=useState(installedMode);
  const [confirmed,setConfirmed]=useState(false);
  const [error,setError]=useState('');
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);

  useEffect(()=>{
    const capture=()=>setReady(true);
    const complete=()=>{setReady(false);setConfirmed(true);};
    window.addEventListener('beforeinstallprompt',capture);
    window.addEventListener('appinstalled',complete);
    if(deferredPrompt)setReady(true);
    const mode=window.matchMedia('(display-mode: standalone)');
    const changed=()=>setInstalled(installedMode());
    mode.addEventListener('change',changed);
    return ()=>{
      window.removeEventListener('beforeinstallprompt',capture);
      window.removeEventListener('appinstalled',complete);
      mode.removeEventListener('change',changed);
    };
  },[]);

  async function show() {
    if(appProfile){setOpen(true);return;}
    setBusy(true);setError('');
    try{
      const {profile}=await api<{profile:AppProfile}>('/app-session','POST');
      window.location.assign(appRoot(profile)+'/?instalar=1');
    }catch(failure){
      setError((failure as Error).message);
      setBusy(false);setOpen(true);
    }
  }

  async function install() {
    if(!deferredPrompt)return;
    const prompt=deferredPrompt;
    deferredPrompt=null;
    setBusy(true);setError('');
    try{
      await prompt.prompt();
      const choice=await prompt.userChoice;
      setConfirmed(choice.outcome==='accepted');
    }catch{
      setError('Use o menu do navegador para adicionar o atalho à tela inicial.');
    }finally{setReady(false);setBusy(false);}
  }

  if(installed)return null;
  return <>
    <button className="btn secondary install-pwa" type="button" onClick={show} disabled={busy}>
      <Download size={17}/> {busy?'Abrindo…':'Instalar app'}
    </button>
    {open&&<Modal help={<TutorialButton topic="install"/>} title={appProfile?'Instalar Morgana '+appLabels[appProfile]:'Instalar Morgana'} onClose={()=>setOpen(false)}>
      <ErrorNotice message={error}/>
      {confirmed?<Success message="Atalho adicionado à tela inicial."/>:appProfile&&<>
        <p>Adicione o atalho de <strong>{appLabels[appProfile]}</strong> à tela inicial deste aparelho.</p>
        {ready&&<button className="btn primary" type="button" onClick={install} disabled={busy}><Smartphone size={18}/> Instalar agora</button>}
        {!ready&&ios&&<p className="install-help"><Share size={19}/><span>No Safari, toque em <strong>Compartilhar</strong> e depois em <strong>Adicionar à Tela de Início</strong>.</span></p>}
        {!ready&&!ios&&<p>Abra o menu do navegador e selecione <strong>Instalar app</strong> ou <strong>Adicionar à tela inicial</strong>.</p>}
      </>}
    </Modal>}
  </>;
}
