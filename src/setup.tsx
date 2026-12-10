import { TutorialButton } from './tutorial';
import { useState } from 'react';
import { api } from './services';
import { Brand, Form, Success } from './ui';

export function FirstAccess() {
  const [created,setCreated]=useState(false);
  return <main className="bootstrap">
    <Brand/>
    <section className="card panel">
      <div className="tutorial-heading"><h1>Criar administrador</h1><TutorialButton topic="firstAccess"/></div>
      {created?<><Success message="Sua conta foi criada."/>
        <p>Remova o código de instalação do Netlify e entre com o e-mail e a senha que você acabou de cadastrar.</p>
        <a className="btn primary" href="/entrar">Ir para o login</a></>:
        <><p>Use o código temporário que você salvou no Netlify para criar a primeira conta do Morgana.</p>
          <Form fields={[
            {key:'token',label:'Código de instalação',type:'password',required:true,wide:true},
            {key:'name',label:'Nome',required:true,wide:true},
            {key:'email',label:'E-mail',type:'email',required:true,wide:true},
            {key:'password',label:'Senha da conta (mín. 12 caracteres)',type:'password',required:true,wide:true}
          ]} button="Criar minha conta" onSave={async value=>{
            await api('/setup','POST',value);
            setCreated(true);
          }}/></>}
    </section>
  </main>;
}

export function ManagementRecovery() {
  const [email,setEmail]=useState('');
  return <main className="bootstrap">
    <Brand/>
    <section className="card panel">
      <div className="tutorial-heading"><h1>Recuperar acesso da gestão</h1><TutorialButton topic="recovery"/></div>
      {email?<><Success message={'Senha atualizada para '+email+'.'}/><a className="btn primary" href="/entrar">Ir para o login</a></>:
        <><p>Use um código de recuperação recém-gerado no SQL Editor do Neon e escolha uma senha nova.</p>
          <Form fields={[
            {key:'token',label:'Código de recuperação',type:'password',autoComplete:'off',required:true,wide:true},
            {key:'password',label:'Nova senha (mín. 12 caracteres)',type:'password',required:true,wide:true},
            {key:'confirm',label:'Confirme a nova senha',type:'password',required:true,wide:true}
          ]} button="Salvar nova senha" onSave={async ({token,password,confirm})=>{
            if(password!==confirm)throw new Error('As senhas precisam ser iguais.');
            const result=await api<{email:string}>('/auth/recuperar-gestao','POST',{token,password});
            setEmail(result.email);
          }}/></>}
    </section>
  </main>;
}
