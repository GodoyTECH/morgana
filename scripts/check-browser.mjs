import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium, devices } from 'playwright';

const base=process.env.MORGANA_BASE_URL||'http://127.0.0.1:3000';
const output=process.env.MORGANA_SCREENSHOTS;
if(output)await mkdir(output,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.MORGANA_BROWSER});
const errors=[];
const watch=page=>{
  page.on('pageerror',error=>errors.push(error.message));
  page.on('console',message=>{if(message.type()==='error')errors.push(message.text());});
};
async function shot(page,name){
  if(!output)return;
  await page.evaluate(()=>document.fonts.ready);
  await page.screenshot({path:join(output,name+'.png'),fullPage:name!=='morgana-portal-mobile',scale:'css',animations:'disabled'});
}
async function fits(page){
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'A página transbordou horizontalmente');
}
try {
  const desktop=await browser.newContext({viewport:{width:1440,height:1080},permissions:['clipboard-read','clipboard-write'],acceptDownloads:true});
  const page=await desktop.newPage();
  watch(page);
  await page.goto(base+'/');
  await page.getByRole('button',{name:'Administração',exact:true}).click();
  await page.getByRole('heading',{name:'Visão geral'}).waitFor();
  await fits(page);
  await shot(page,'morgana-painel');
  await page.getByRole('link',{name:'Controle de horas',exact:true}).click();
  await page.getByRole('heading',{name:'Controle de horas'}).waitFor();
  await page.getByRole('button',{name:'Iniciar trabalho'}).click();
  await page.getByRole('heading',{name:'Trabalho em andamento'}).waitFor();
  await page.reload();
  await page.getByRole('heading',{name:'Trabalho em andamento'}).waitFor();
  await page.getByRole('button',{name:'Finalizar trabalho'}).click();
  await page.getByText('Sessão finalizada.',{exact:true}).waitFor();
  await page.getByRole('link',{name:'Calendário',exact:true}).click();
  await page.getByRole('button',{name:'Mês anterior'}).click();
  await page.getByRole('button',{name:'Próximo mês'}).click();
  await page.getByText('Atividades do dia',{exact:true}).waitFor();
  await shot(page,'morgana-calendario');
  await page.getByRole('link',{name:'Relatórios',exact:true}).click();
  await page.getByRole('button',{name:'Copiar para WhatsApp'}).click();
  const copied=await page.evaluate(()=>navigator.clipboard.readText());
  assert.match(copied,/RELATÓRIO DE TRABALHO/);
  const downloadPromise=page.waitForEvent('download');
  await page.getByRole('button',{name:'Exportar CSV'}).click();
  const download=await downloadPromise;
  assert.match(download.suggestedFilename(),/\.csv$/);
  await page.goto(base+'/vitrine');
  await page.getByRole('heading',{name:'Kitnets disponíveis',exact:true}).waitFor();
  await page.getByRole('button',{name:'Ver detalhes'}).first().waitFor();
  await shot(page,'morgana-vitrine');
  await page.getByRole('textbox',{name:'Buscar kitnet'}).fill('Vila Aurora');
  assert.equal(await page.getByRole('button',{name:'Ver detalhes'}).count(),1);
  await page.getByRole('button',{name:'Ver detalhes'}).click();
  await page.getByRole('dialog').waitFor();
  assert.match(await page.getByRole('dialog').innerText(),/Vila Aurora/);
  await desktop.close();
  console.log('Desktop Chromium: painel, cronômetro, calendário, cópia, CSV e vitrine verificados.');

  for(const deviceName of ['Pixel 7','iPhone 13']){
    const context=await browser.newContext({...devices[deviceName],defaultBrowserType:'chromium'});
    const mobile=await context.newPage();
    watch(mobile);
    await mobile.goto(base+'/');
    await mobile.getByRole('button',{name:'Moradora',exact:true}).click();
    await mobile.getByRole('heading',{name:'Olá, Beatriz'}).waitFor();
    await fits(mobile);
    if(deviceName==='iPhone 13')await shot(mobile,'morgana-portal-mobile');
    await mobile.getByRole('button',{name:'Solicitar manutenção'}).click();
    const dialog=mobile.getByRole('dialog');
    await dialog.getByLabel('Categoria').selectOption('Iluminação');
    await dialog.getByLabel('Local do problema').fill('Sala');
    await dialog.getByLabel('Descreva o problema').fill('Verificação automatizada do formulário mobile.');
    // A requisição é validada pela suíte de integração. Preserve os chamados da demonstração.
    assert.ok(await dialog.getByRole('button',{name:'Registrar chamado'}).isVisible());
    await dialog.getByRole('button',{name:'Fechar'}).click();
    await mobile.getByRole('button',{name:'Meu suporte'}).click();
    await mobile.getByRole('heading',{name:'Meu suporte'}).waitFor();
    await fits(mobile);
    await context.close();
    console.log(deviceName+': portal, formulário e navegação sem transbordamento em Chromium.');
  }
  assert.deepEqual(errors,[]);
} finally {
  await browser.close();
}
