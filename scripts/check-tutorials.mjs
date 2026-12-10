import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { once } from 'node:events';
import { copyFile, mkdir, mkdtemp, readFile, rm } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { promisify } from 'node:util';
import { chromium } from 'playwright';
import { startDemo } from '../backend/demo.mjs';

const capture=process.argv.includes('--capture');
const guides=JSON.parse(await readFile(new URL('../src/tutorials.json',import.meta.url),'utf8'));
const reviewed=new Set();
await mkdir('public/tutorials',{recursive:true});
if(capture)await mkdir('dist/tutorials',{recursive:true});

const directory=await mkdtemp(join(tmpdir(),'morgana-guia-'));
const available=createServer().listen(0,'127.0.0.1');
await once(available,'listening');
const dbPort=available.address().port;
await new Promise(done=>available.close(done));
for(const variable of ['SUPABASE_URL','SUPABASE_BUCKET','SUPABASE_SERVICE_ROLE_KEY'])delete process.env[variable];
const closeDemo=await startDemo(directory,dbPort);
let server,browser;

try{
  const {rows}=await import('../backend/db.mjs');
  const {localDate,shiftDays}=await import('../backend/models.mjs');
  const [manager]=await rows("SELECT id FROM users WHERE email='gestao@morgana.example'");
  const [worker]=await rows("SELECT id FROM users WHERE email='zelador@morgana.example'");
  const today=localDate();
  const yesterday=shiftDays(today,-1);
  for(const day of [today,yesterday]){
    await rows('INSERT INTO work_days(user_id,work_date,rent_percent) VALUES($1,$2,50)',[worker.id,day]);
    await rows(`INSERT INTO work_sessions(user_id,work_date,started_at,ended_at,hourly_rate)
      VALUES($1,$2,$3,$4,100)`,[worker.id,day,day+'T00:00:00-03:00',day+'T01:00:00-03:00']);
  }
  await rows(`INSERT INTO activity_logs(actor_id,action,entity,entity_id,detail)
    VALUES($1,'work-period-close','work_days',$2,$3)`,
    [manager.id,worker.id,{inicio:shiftDays(today,-10),fim:shiftDays(today,-4),adiantamentos:[{valor:15,descricao:'Exemplo de adiantamento'}]}]);

  process.env.PORT='0';
  process.env.SERVE_BUILD='1';
  const {startServer}=await import('../backend/local.mjs');
  server=await startServer();
  if(!server.listening)await once(server,'listening');
  const base='http://127.0.0.1:'+server.address().port;
  browser=await chromium.launch({executablePath:process.env.MORGANA_BROWSER});
  const open=(page,path)=>page.goto(base+path);
  const desktop=await browser.newContext({viewport:{width:1240,height:820},locale:'pt-BR',acceptDownloads:true,permissions:['clipboard-read','clipboard-write']});
  const managerPage=await desktop.newPage();
  const mobile=await browser.newContext({viewport:{width:390,height:844},locale:'pt-BR',isMobile:true,hasTouch:true});
  const workerPage=await mobile.newPage();
  const residentPage=await mobile.newPage();

  async function review(page,key,scope=page.locator('.content')){
    const guide=guides[key];
    const trigger=scope.getByRole('button',{name:'Como usar',exact:true}).first();
    await trigger.waitFor();
    if(capture){
      const subject=key==='hours'?page.locator('.work-period-summary'):scope;
      if(await subject.evaluate(element=>element.matches('main.content')))await page.evaluate(()=>window.scrollTo(0,0));
      else await subject.scrollIntoViewIfNeeded();
      await page.evaluate(()=>document.fonts.ready);
      const area=await subject.boundingBox();
      const viewport=page.viewportSize();
      const x=Math.max(0,Math.ceil(area.x)),y=Math.max(0,Math.ceil(area.y));
      const png=join(directory,guide.image+'.png');
      await page.screenshot({path:png,scale:'css',animations:'disabled',clip:{
        x,y,width:Math.min(Math.floor(area.width),viewport.width-x),height:Math.min(560,Math.floor(area.height),viewport.height-y)
      }});
      const name=guide.image+'.webp';
      const output=resolve('public/tutorials',name);
      await promisify(execFile)('convert',[png,'-strip','-resize','1080x>','-quality','77',output]);
      await copyFile(output,join('dist','tutorials',name));
    }
    await trigger.click();
    const tutorial=page.getByRole('dialog',{name:'Como usar · '+guide.title});
    await tutorial.waitFor();
    await tutorial.getByRole('img').evaluate(image=>image.decode());
    if(process.env.MORGANA_TUTORIAL_PREVIEW&&['payment','hours'].includes(key)){
      await mkdir(process.env.MORGANA_TUTORIAL_PREVIEW,{recursive:true});
      await page.screenshot({path:join(process.env.MORGANA_TUTORIAL_PREVIEW,'morgana-tutorial-'+key+'.png'),animations:'disabled'});
    }
    for(const [index,step] of guide.steps.entries()){
      await tutorial.getByRole('heading',{name:step.title,exact:true}).waitFor();
      assert.equal(await tutorial.getByRole('progressbar').getAttribute('value'),String(index+1));
      if(index+1<guide.steps.length)await tutorial.getByRole('button',{name:'Próxima etapa'}).click();
    }
    await tutorial.getByRole('button',{name:'Concluir'}).click();
    await tutorial.waitFor({state:'hidden'});
    assert.ok(await trigger.isVisible(),'O tutorial fechou a tela que o abriu.');
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'A tela transbordou horizontalmente em '+key);
    reviewed.add(key);
  }

  await open(managerPage,'/');
  await review(managerPage,'login',managerPage.locator('.login-card'));
  await open(managerPage,'/configurar-acesso');
  await review(managerPage,'firstAccess',managerPage.locator('.bootstrap .panel'));
  await open(managerPage,'/recuperar-gestao');
  await review(managerPage,'recovery',managerPage.locator('.bootstrap .panel'));
  await open(managerPage,'/vitrine');
  await managerPage.getByRole('button',{name:'Ver detalhes'}).first().waitFor();
  await review(managerPage,'catalog',managerPage.locator('.public-listings'));
  await open(managerPage,'/privacidade');
  await review(managerPage,'privacy',managerPage.locator('.privacy'));

  await open(managerPage,'/app/gestao/');
  await managerPage.getByRole('button',{name:'Administração',exact:true}).click();
  await managerPage.getByRole('heading',{name:'Horas trabalhadas'}).waitFor();
  await review(managerPage,'dashboard');

  for(const [route,key] of [
    ['/imoveis','properties'],['/unidades','units'],['/moradores','residents'],['/locacoes','leases'],
    ['/anuncios','listings'],['/configuracoes','settings'],['/calendario','calendar']
  ]){
    await open(managerPage,'/app/gestao'+route);
    await review(managerPage,key);
  }

  await managerPage.getByRole('button',{name:'Notificações',exact:true}).click();
  await review(managerPage,'alerts',managerPage.getByRole('dialog',{name:'Notificações'}));
  await managerPage.getByRole('button',{name:'Fechar',exact:true}).click();
  await managerPage.getByRole('button',{name:'Minha conta',exact:true}).click();
  await review(managerPage,'account',managerPage.getByRole('dialog',{name:'Minha conta'}));
  await managerPage.getByRole('button',{name:'Fechar',exact:true}).click();
  await managerPage.getByRole('button',{name:'Instalar app',exact:true}).click();
  await review(managerPage,'install',managerPage.getByRole('dialog',{name:'Instalar Morgana Gestão'}));
  await managerPage.getByRole('button',{name:'Fechar',exact:true}).click();

  await open(managerPage,'/app/gestao/anuncios');
  await managerPage.getByRole('button',{name:/Fotografias de/}).first().click();
  const photos=managerPage.getByRole('dialog');
  await photos.locator('input[type=file]').setInputFiles('backend/demo-assets/vila.webp');
  await photos.getByText('vila.webp',{exact:true}).waitFor();
  await review(managerPage,'photos',photos);
  await photos.getByRole('button',{name:'Enviar foto',exact:true}).click();
  await photos.getByText('1 fotografia adicionada.',{exact:true}).waitFor();

  await open(managerPage,'/app/gestao/manutencao');
  await managerPage.getByRole('button',{name:'Quadro',exact:true}).click();
  await managerPage.locator('.board-ticket').first().waitFor();
  await review(managerPage,'maintenance');
  await managerPage.getByRole('button',{name:'Lista',exact:true}).click();
  await managerPage.getByRole('row').filter({hasText:'Vazamento na torneira'}).getByRole('button',{name:'Detalhes'}).click();
  const service=managerPage.getByRole('dialog',{name:/MK-.*Vazamento/});
  await service.getByRole('button',{name:'Iniciar atendimento'}).waitFor();
  await review(managerPage,'service',service);

  await open(managerPage,'/app/gestao/alugueis');
  await managerPage.getByRole('button',{name:'Registrar pagamento',exact:true}).first().waitFor();
  await review(managerPage,'rentals');
  const bill=managerPage.getByRole('row').filter({hasText:'Beatriz Almeida'});
  await bill.getByRole('button',{name:'Registrar pagamento'}).click();
  const payment=managerPage.getByRole('dialog',{name:'Beatriz Almeida'});
  const amount=payment.getByLabel('Valor recebido (R$)');
  const initial=Number(await amount.inputValue());
  const received=Math.floor(initial*50)/100;
  await amount.fill(String(received));
  await review(managerPage,'payment',payment);
  assert.equal(Number(await amount.inputValue()),received);
  await payment.getByRole('button',{name:'Confirmar pagamento'}).click();
  await bill.getByText('Parcialmente pago',{exact:true}).waitFor();
  const remaining=(initial-received).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
  await bill.getByText(remaining,{exact:true}).waitFor();
  await bill.getByRole('button',{name:'Registrar pagamento'}).click();
  assert.equal(Number(await amount.inputValue()),initial-received);
  await payment.getByRole('button',{name:'Confirmar pagamento'}).click();
  await bill.getByText('Pago',{exact:true}).waitFor();

  await open(workerPage,'/app/zelador/');
  await workerPage.getByRole('button',{name:'Zelador',exact:true}).click();
  await workerPage.getByRole('heading',{name:'Total acumulado'}).waitFor();
  await workerPage.getByRole('button',{name:'Novo desconto'}).click();
  const advance=workerPage.getByRole('dialog',{name:'Novo desconto'});
  await advance.getByLabel('Valor (R$)',{exact:true}).fill('120');
  await advance.getByRole('button',{name:'Salvar desconto'}).click();
  await workerPage.getByText('Desconto registrado.',{exact:true}).waitFor();
  await workerPage.locator('.work-period-summary').getByText('Aluguel',{exact:true}).locator('..').getByText(/R\$\s*100,00/).waitFor();
  await workerPage.locator('.work-period-summary').getByText('Pagamento pessoal',{exact:true}).locator('..').getByText(/-R\$\s*20,00/).waitFor();
  await review(workerPage,'hours');

  await open(managerPage,'/app/gestao/zelador');
  await managerPage.getByText('Desconto registrado',{exact:true}).first().waitFor();
  await review(managerPage,'history');

  await open(managerPage,'/app/gestao/descontos');
  await managerPage.getByText('Adiantamento',{exact:true}).first().waitFor();
  await review(managerPage,'discounts');
  await managerPage.getByRole('button',{name:'Importar descontos do fechamento'}).click();
  const closing=managerPage.getByRole('dialog',{name:'Importar descontos do fechamento'});
  await closing.getByRole('combobox',{name:'Fechamento'}).waitFor();
  await review(managerPage,'closing',closing);

  await open(managerPage,'/app/gestao/relatorios');
  await managerPage.getByLabel('Profissional').selectOption(worker.id);
  await managerPage.locator('.work-metrics').getByText(/-R\$\s*20,00/).waitFor();
  await review(managerPage,'reports');
  await managerPage.getByRole('button',{name:'Copiar para WhatsApp'}).click();
  const report=await managerPage.evaluate(()=>navigator.clipboard.readText());
  assert.match(report,/Pagamento pessoal: -R\$\s*20,00/);
  const download=managerPage.waitForEvent('download');
  await managerPage.getByRole('button',{name:'Exportar CSV'}).click();
  const csv=await readFile(await (await download).path(),'utf8');
  assert.match(csv,/"2:00:00"|"02:00:00"/);
  assert.match(csv,/"200";"120";"80";"100";"-20";"20"/);

  await open(residentPage,'/app/morador/');
  await residentPage.getByRole('button',{name:'Moradora',exact:true}).click();
  await residentPage.getByRole('heading',{name:'Meu aluguel',exact:true}).waitFor();
  await review(residentPage,'resident');
  await residentPage.getByRole('button',{name:'Copiar chave'}).click();
  await residentPage.getByText('Chave PIX copiada.',{exact:true}).waitFor();
  await open(residentPage,'/app/morador/portal/suporte');
  await residentPage.getByRole('button',{name:'Solicitar manutenção'}).click();
  const support=residentPage.getByRole('dialog',{name:'Novo chamado'});
  await review(residentPage,'support',support);
  await support.getByLabel('Categoria').selectOption('Iluminação');
  await support.getByLabel('Local do problema').fill('Cozinha');
  await support.getByLabel('Descreva o problema').fill('Lâmpada piscando durante o uso.');
  await support.getByRole('button',{name:'Registrar chamado'}).click();
  await residentPage.getByText(/Protocolo MK-.* registrado\./).waitFor();

  assert.deepEqual([...reviewed].sort(),Object.keys(guides).sort());
  console.log(reviewed.size+' tutoriais com imagem verificados. Pagamento parcial, quitação, saldo pessoal negativo, CSV, PIX, fotos e chamado funcionaram na demonstração.');
}finally{
  await browser?.close();
  if(server)await new Promise(done=>server.close(done));
  await closeDemo();
  await rm(directory,{force:true,recursive:true});
}
