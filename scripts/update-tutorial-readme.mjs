import { access, readFile, writeFile } from 'node:fs/promises';

const readmePath=new URL('../README.md',import.meta.url);
const guides=JSON.parse(await readFile(new URL('../src/tutorials.json',import.meta.url),'utf8'));
const readme=await readFile(readmePath,'utf8');
const start='<!-- TUTORIAIS:INICIO -->';
const end='<!-- TUTORIAIS:FIM -->';
if(!readme.includes(start)||!readme.includes(end))throw new Error('Marcadores dos tutoriais ausentes no README.');

const lines=[start,'','No primeiro acesso, o aviso **Ver tutoriais** abre a central do seu perfil. Depois, use **Tutoriais** no menu ou **Como usar** na própria tela ou formulário. As imagens são capturas das respectivas seções da demonstração com dados fictícios.',''];
for(const guide of Object.values(guides))lines.push('- ['+guide.title+'](#tutorial-'+guide.image+')');
for(const guide of Object.values(guides)){
  const image='public/tutorials/'+guide.image+'.webp';
  await access(new URL('../'+image,import.meta.url));
  const steps=[];
  for(const [index,step] of guide.steps.entries()){
    const stepImage=step.image?'public/tutorials/'+step.image+'.webp':null;
    if(stepImage)await access(new URL('../'+stepImage,import.meta.url));
    const imageLink=stepImage?' [Ver imagem da etapa]('+stepImage+')':'';
    steps.push((index+1)+'. **'+step.title+'**. '+step.detail+imageLink);
  }
  lines.push('','<a id="tutorial-'+guide.image+'"></a>','### '+guide.title,'','**Onde acessar** · '+guide.access,'',
    '<details>','<summary>Ver passos e imagens</summary>','',...steps,
    '','!['+guide.title+' na Morgana]('+image+')','','</details>');
}
lines.push('',end);
const output=readme.slice(0,readme.indexOf(start))+lines.join('\n')+readme.slice(readme.indexOf(end)+end.length);
if(process.argv.includes('--check')){
  if(output!==readme)throw new Error('README desatualizado. Execute npm run docs:update.');
  console.log('README sincronizado com '+Object.keys(guides).length+' tutoriais.');
}else{
  await writeFile(readmePath,output);
  console.log('README atualizado com '+Object.keys(guides).length+' tutoriais.');
}
