import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import request from 'supertest';
import { startDemo } from '../backend/demo.mjs';

let directory, stop, app, admin, owner, resident, second, localDate, rows;
const password='MorganaDemo2026!';
async function login(account) {
  const session=request.agent(app);
  const response=await session.post('/api/login').send({email:account+'@morgana.example',password}).expect(200);
  assert.match(response.headers['set-cookie'][0],/HttpOnly/);
  assert.match(response.headers['set-cookie'][0],/SameSite=Lax/);
  return session;
}
before(async()=>{
  directory=await mkdtemp(join(tmpdir(),'morgana-test-'));
  stop=await startDemo(directory,Number(process.env.TEST_DB_PORT||55439));
  ({app}=await import('../backend/app.mjs'));
  ({localDate}=await import('../backend/models.mjs'));
  ({rows}=await import('../backend/db.mjs'));
  [admin,owner,resident,second]=await Promise.all(['gestao','proprietaria','moradora','rafael'].map(login));
});
after(async()=>{
  if(stop)await stop();
  if(directory)await rm(directory,{force:true,recursive:true});
});

test('autenticação, logout, erro de credenciais, CSRF e limite persistente',async()=>{
  await request(app).get('/api/dashboard').expect(401);
  await request(app).post('/api/login').send({email:'gestao@morgana.example',password:'incorreta'}).expect(401);
  await admin.post('/api/work/start').set('Origin','https://other.example').send({}).expect(403);
  const guest=await login('gestao');
  await guest.post('/api/logout').send({}).expect(200);
  await guest.get('/api/dashboard').expect(401);
  for(let i=0;i<8;i++)await request(app).post('/api/login').send({email:'nao-existe@morgana.example',password:'incorreta'}).expect(401);
  await request(app).post('/api/login').send({email:'nao-existe@morgana.example',password:'incorreta'}).expect(429);
});
test('permissões da proprietária e isolamento do morador',async()=>{
  const dash=(await owner.get('/api/dashboard').expect(200)).body;
  assert.equal(dash.properties.length,3);
  await owner.post('/api/properties').send({}).expect(403);
  await owner.post('/api/work/start').send({}).expect(403);
  const {users}= (await admin.get('/api/settings').expect(200)).body;
  await admin.patch('/api/accounts/'+users[0].id).send({permissions:['manage_rentals']}).expect(200);
  await owner.post('/api/properties').send({}).expect(400);
  await admin.patch('/api/accounts/'+users[0].id).send({permissions:[]}).expect(200);
  await resident.get('/api/settings').expect(403);
  const a=(await resident.get('/api/resident').expect(200)).body;
  const b=(await second.get('/api/resident').expect(200)).body;
  assert.notEqual(a.profile.id,b.profile.id);
  assert.ok(a.charges.every(charge=>charge.resident_id===a.profile.id&&!('notes' in charge)));
  await resident.get('/api/tickets/'+b.tickets[0].id).expect(404);
  await resident.get('/api/media/ticket/'+b.tickets[0].id).expect(404);
});
let property,unit,listing,lease;
test('cadastro, anúncio e disponibilidade pública sem endereço privado',async()=>{
  property=(await admin.post('/api/properties').send({
    name:'Imóvel de teste',street:'Endereço privado',number:'123',district:'Centro',city:'Curitiba',state:'PR',notes:'Nota interna'
  }).expect(201)).body;
  unit=(await admin.post('/api/units').send({
    property_id:property.id,name:'Kitnet Teste',rent:1000,fees:25,due_day:21,rooms:2,bathroom:true,kitchen:true,furnished:false,status:'Disponível'
  }).expect(201)).body;
  listing=(await admin.post('/api/listings').send({unit_id:unit.id,title:'Unidade de teste',description:'Descrição pública',price:null,published:true,show_district:false}).expect(201)).body;
  const {listings}= (await request(app).get('/api/public/listings').expect(200)).body;
  const ad=listings.find(item=>item.id===listing.id);
  assert.equal(ad.district,'');
  assert.equal(ad.city,'Curitiba');
  assert.ok(!JSON.stringify(ad).includes('privado'));
  await admin.patch('/api/listings/'+listing.id).send({unit_id:unit.id,title:'Unidade de teste',description:'Descrição pública',price:1200,published:false,show_district:true}).expect(200);
  assert.ok(!(await request(app).get('/api/public/listings')).body.listings.some(item=>item.id===listing.id));
  await admin.patch('/api/listings/'+listing.id).send({unit_id:unit.id,title:'Unidade de teste',description:'Descrição pública',price:1200,published:true,show_district:true}).expect(200);
});
test('locação impede ocupação duplicada, cobrança e pagamento concorrente',async()=>{
  const tenant=(await admin.post('/api/residents').send({name:'Novo morador',phone:'11900000000',email:'novo@example.test'}).expect(201)).body;
  lease=(await admin.post('/api/leases').send({unit_id:unit.id,resident_id:tenant.id,started_on:localDate(),rent:1000,due_day:21}).expect(201)).body;
  await admin.post('/api/leases').send({unit_id:unit.id,resident_id:tenant.id,started_on:localDate(),rent:1000,due_day:21}).expect(409);
  assert.ok(!(await request(app).get('/api/public/listings')).body.listings.some(item=>item.id===listing.id));
  await admin.patch('/api/units/'+unit.id).send({...unit,status:'Disponível',rent:1000,fees:25}).expect(409);
  const month=localDate().slice(0,8)+'01';
  const charge=(await admin.post('/api/charges').send({lease_id:lease.id,month,discount:25}).expect(201)).body;
  assert.equal(charge.base,'1000.00');
  assert.equal(charge.fees,'25.00');
  const path='/api/charges/'+charge.id+'/payments';
  await admin.post(path).send({amount:150,paid_on:localDate()}).expect(201);
  const partial=(await admin.get('/api/charges')).body.find(item=>item.id===charge.id);
  assert.equal(partial.status,'Parcialmente pago');
  assert.equal(partial.balance,850);
  const payment={amount:850,paid_on:localDate()};
  const results=await Promise.all([admin.post(path).send(payment),admin.post(path).send(payment)]);
  assert.deepEqual(results.map(res=>res.status).sort(),[201,409]);
  assert.equal((await admin.get('/api/charges')).body.find(item=>item.id===charge.id).status,'Pago');
  const correction={base:1000,fees:25,discount:26,due_on:localDate(),notes:'Ajuste de vencimento'};
  await owner.patch('/api/charges/'+charge.id).send(correction).expect(403);
  await admin.patch('/api/charges/'+charge.id).send(correction).expect(409);
  await admin.patch('/api/charges/'+charge.id).send({...correction,discount:0}).expect(200);
  const reportPath='/api/reports/finance?from='+localDate()+'&to='+localDate();
  await resident.get(reportPath).expect(403);
  const {due,payments}=(await owner.get(reportPath).expect(200)).body;
  assert.equal(due.find(row=>row.id===charge.id).balance,25);
  assert.equal(payments.filter(row=>row.resident_name===tenant.name).reduce((sum,row)=>sum+Number(row.amount),0),1000);
});
test('conta temporária, alteração de senha e revogação da locação',async()=>{
  const email='novo@example.test';
  await admin.post('/api/residents/'+lease.resident_id+'/account').send({email,password}).expect(201);
  const guest=request.agent(app);
  await guest.post('/api/login').send({email,password}).expect(200);
  await guest.get('/api/resident').expect(403);
  await guest.post('/api/password').send({current:password,password:'NovaSenhaForte1234!'}).expect(200);
  await guest.get('/api/resident').expect(200);
  await admin.post('/api/leases/'+lease.id+'/end').send({ended_on:localDate()}).expect(200);
  await guest.get('/api/resident').expect(401);
  assert.ok((await request(app).get('/api/public/listings')).body.listings.some(item=>item.id===listing.id));
});
let ticket;
test('chamado com identificação automática, WhatsApp codificado e histórico',async()=>{
  const settings=(await admin.get('/api/settings').expect(200)).body;
  await admin.put('/api/settings').send({...settings,contact:{...settings.contact,caretaker_phone:'+5511000000000'},work:{hourly_rate:45,rent_percent:50}}).expect(200);
  const response=(await resident.post('/api/tickets').send({
    category:'Hidráulica',priority:'Normal',location:'Banheiro',description:'Água com vazamento & ruído?',resident_id:'de19f604-e1f5-40ee-ab71-e78c5c905618'
  }).expect(201)).body;
  ticket=response.ticket;
  assert.match(ticket.protocol,/^MK-\d{6}$/);
  assert.equal(ticket.resident_name,'Beatriz Almeida');
  const url=new URL(response.whatsapp);
  assert.equal(url.hostname,'wa.me');
  assert.equal(url.pathname,'/5511000000000');
  assert.match(url.searchParams.get('text'),/Água com vazamento & ruído\?/);
  await second.get('/api/tickets/'+ticket.id).expect(404);
  await owner.patch('/api/tickets/'+ticket.id).send({status:'Concluído'}).expect(403);
  await admin.patch('/api/tickets/'+ticket.id).send({status:'Em andamento'}).expect(200);
  await admin.patch('/api/tickets/'+ticket.id).send({status:'Concluído'}).expect(400);
  await admin.patch('/api/tickets/'+ticket.id).send({status:'Concluído',resolution:'Vedação trocada',outcome:'Resolvido'}).expect(200);
  const saved=(await owner.get('/api/tickets/'+ticket.id).expect(200)).body;
  assert.equal(saved.history.length,3);
  assert.ok(saved.ticket.started_at && saved.ticket.closed_at);
  const property=(await admin.get('/api/properties').expect(200)).body.find(row=>row.id===ticket.property_id);
  await admin.patch('/api/properties/'+property.id).send({...property,street:'Endereço atualizado',name:'Imóvel renomeado'}).expect(200);
  const historical=(await owner.get('/api/tickets/'+ticket.id).expect(200)).body.ticket;
  assert.equal(historical.address,ticket.address);
  assert.equal(historical.property_name,ticket.property_name);
  await admin.patch('/api/properties/'+property.id).send(property).expect(200);
});
test('fotografias privadas, validação e revogação de mídia pública',async()=>{
  const photo=await readFile(new URL('../backend/demo-assets/vila.webp',import.meta.url));
  const privateMedia='/api/media/ticket/'+ticket.id;
  await admin.post(privateMedia).attach('photo',Buffer.from('<svg></svg>'),'invalid.svg').expect(415);
  const attachment=(await admin.post(privateMedia).field('phase','Depois').attach('photo',photo,'depois.webp').expect(201)).body;
  await owner.get(privateMedia+'/'+attachment.id).expect('Content-Type',/webp/).expect(200);
  await second.get(privateMedia+'/'+attachment.id).expect(404);
  await request(app).get('/api/public/photos/'+attachment.id).expect(404);
  await admin.delete(privateMedia+'/'+attachment.id).send({}).expect(403);
  const publicMedia='/api/media/listing/'+listing.id;
  const item=(await admin.post(publicMedia).attach('photo',photo,'anuncio.webp').expect(201)).body;
  await admin.patch(publicMedia+'/'+item.id).send({position:2}).expect(200);
  await request(app).get('/api/public/photos/'+item.id).expect(200);
  await admin.delete(publicMedia+'/'+item.id).send({}).expect(200);
  await request(app).get('/api/public/photos/'+item.id).expect(404);
});
test('cronômetro persistente, taxa histórica e descontos sem duplicação',async()=>{
  const worker=(await admin.get('/api/session').expect(200)).body.user.id,today=localDate();
  const starts=await Promise.all([admin.post('/api/work/start').send({}),admin.post('/api/work/start').send({})]);
  assert.deepEqual(starts.map(res=>res.status).sort(),[201,409]);
  const fresh=await login('gestao');
  const checkpoint=(await fresh.get('/api/work').expect(200)).body.active;
  assert.equal(checkpoint.hourly_rate,'45.00');
  const settings=(await admin.get('/api/settings')).body;
  await admin.put('/api/settings').send({...settings,work:{hourly_rate:60,rent_percent:30}}).expect(200);
  await rows("UPDATE work_sessions SET started_at=now()-interval '1 hour' WHERE id=$1",[checkpoint.id]);
  const stopped=(await fresh.post('/api/work/stop').send({}).expect(200)).body;
  assert.equal(stopped.id,checkpoint.id);
  assert.equal(stopped.hourly_rate,'45.00');
  const discount=(await owner.post('/api/discounts').send({user_id:worker,work_date:today,amount:500,reason:'Adiantamento'}).expect(201)).body;
  const report=(await admin.get('/api/work?from='+today+'&to='+today).expect(200)).body;
  assert.equal(report.active,null);
  assert.equal(report.days[0].rent_percent,'50.00');
  assert.equal(report.days[0].deductions,525);
  assert.equal(report.days[0].rent,112.50);
  assert.equal(report.days[0].personal,-412.50);
  assert.equal(report.days[0].debt,412.50);
  await owner.patch('/api/discounts/'+discount.id).send({user_id:worker,work_date:today,amount:20,reason:'Ajuste'}).expect(200);
  await owner.delete('/api/discounts/'+discount.id).send({}).expect(200);
  const adjusted=(await admin.get('/api/work?from='+today+'&to='+today)).body.days[0];
  assert.equal(adjusted.deductions,25);
  assert.equal(adjusted.rent,112.50);
  assert.equal(adjusted.personal,87.50);
  assert.equal((await rows("SELECT count(*)::int AS n FROM activity_logs WHERE entity_id=$1",[discount.id]))[0].n,3);
});
test('adaptador Netlify preserva o prefixo REST',async()=>{
  const {handler}=await import('../backend/functions/api.mjs');
  for(const path of ['/api/health','/.netlify/functions/api/api/health']){
    const response=await handler({httpMethod:'GET',path,headers:{host:'morgana.example'},requestContext:{}},{});
    assert.equal(response.statusCode,200,path);
    assert.equal(JSON.parse(response.body).status,'ok');
  }
});
test('modo de produção exige a origem cadastrada e emite cookie seguro',async()=>{
  process.env.NODE_ENV='production';
  process.env.APP_ORIGIN='https://morgana.example';
  try {
    await request(app).post('/api/login').set('Origin','https://untrusted.example').send({email:'gestao@morgana.example',password}).expect(403);
    const response=await request(app).post('/api/login').set('Origin',process.env.APP_ORIGIN).send({email:'gestao@morgana.example',password}).expect(200);
    assert.match(response.headers['set-cookie'][0],/^__Host-morgana=/);
    assert.match(response.headers['set-cookie'][0],/; Secure/);
  } finally {
    delete process.env.NODE_ENV;
    delete process.env.APP_ORIGIN;
  }
});

test('Function publicada protege a sessão por padrão e separa a demonstração',async()=>{
  const {handler}=await import('../backend/functions/api.mjs');
  const body=JSON.stringify({email:'gestao@morgana.example',password});
  const loginEvent={httpMethod:'POST',path:'/.netlify/functions/api/api/login',body,headers:{
    host:'morgana.example',origin:'https://morgana.example','content-type':'application/json'
  },requestContext:{}};
  const beforeOrigin=process.env.APP_ORIGIN;
  try{
    delete process.env.APP_ORIGIN;
    assert.equal((await handler(loginEvent,{})).statusCode,403);
    const demo=await handler({httpMethod:'GET',path:'/.netlify/functions/api/api/demo',headers:{host:'morgana.example'},requestContext:{}},{});
    assert.equal(demo.statusCode,200);
    assert.equal(JSON.parse(demo.body).units.length,12);
    process.env.APP_ORIGIN='https://morgana.example';
    const result=await handler(loginEvent,{});
    assert.equal(result.statusCode,200);
    const session=result.multiValueHeaders?.['set-cookie']?.[0]||result.cookies?.[0]||result.headers?.['set-cookie'];
    assert.match(session,/^__Host-morgana=/);
    assert.match(session,/; Secure/);
  }finally{
    if(beforeOrigin===undefined)delete process.env.APP_ORIGIN;
    else process.env.APP_ORIGIN=beforeOrigin;
  }
});

test('Function entrega bytes intactos em fotografias públicas',async t=>{
  const {handler}=await import('../backend/functions/api.mjs');
  const listing=(await request(app).get('/api/public/listings').expect(200)).body.listings.find(item=>item.photos.length);
  const photo=await readFile(new URL('../backend/demo-assets/vila.webp',import.meta.url));
  const keys={SUPABASE_URL:'https://storage.example.test',SUPABASE_BUCKET:'morgana-photos',SUPABASE_SERVICE_ROLE_KEY:'test-key'};
  const previous=Object.fromEntries(Object.keys(keys).map(key=>[key,process.env[key]]));
  Object.assign(process.env,keys);
  t.mock.method(globalThis,'fetch',async (url,options)=>{
    assert.match(String(url),/^https:\/\/storage\.example\.test\/storage\/v1\/object\/authenticated\/morgana-photos\//);
    assert.equal(options.method,'GET');
    return new Response(photo);
  });
  try{
    const response=await handler({httpMethod:'GET',path:'/.netlify/functions/api'+listing.photos[0],headers:{host:'morgana.example'},requestContext:{}},{});
    assert.equal(response.statusCode,200);
    assert.equal(response.isBase64Encoded,true);
    assert.deepEqual(Buffer.from(response.body,'base64'),photo);
  }finally{
    for(const [key,value] of Object.entries(previous)){
      if(value===undefined)delete process.env[key];
      else process.env[key]=value;
    }
  }
});

test('SQL do Neon e primeiro acesso pelo navegador em banco vazio',async()=>{
  const {editorFile,neonEditorSql}=await import('../scripts/export-neon-sql.mjs');
  const {closeDatabase}=await import('../backend/db.mjs');
  const {migrate}=await import('../backend/migrate.mjs');
  const sql=await readFile(editorFile,'utf8');
  assert.equal(sql,await neonEditorSql(),'Atualize NEON_SQL_EDITOR.sql após alterar as migrações.');
  await rows('CREATE DATABASE morgana_web_setup');
  await closeDatabase();

  const previousUrl=process.env.DATABASE_URL;
  const isolated=new URL(previousUrl);
  isolated.pathname='/morgana_web_setup';
  process.env.DATABASE_URL=isolated.href;
  const token='morgana-browser-setup-test-only-8930';
  const setup={token,name:'Administração',email:'admin@example.test',password:'SenhaDeTesteDiferente2026!'};
  const signIn=request.agent(app);
  const previousToken=process.env.MORGANA_SETUP_TOKEN;
  try {
    await rows(sql);
    // Run the same file again, then run the normal migrator against the same history.
    await rows(sql);
    await migrate();
    const migrations=await rows('SELECT file FROM schema_migrations ORDER BY file');
    assert.equal(migrations.length,6);
    delete process.env.MORGANA_SETUP_TOKEN;
    await signIn.post('/api/setup').send(setup).expect(404);
    process.env.MORGANA_SETUP_TOKEN=token;
    await signIn.post('/api/setup').send({...setup,token:'token-incorreto-usado-apenas-no-teste'}).expect(403);
    assert.deepEqual(await rows('SELECT id FROM users'),[]);
    const claims=await Promise.all([
      signIn.post('/api/setup').send(setup),
      request(app).post('/api/setup').send({...setup,email:'segunda-conta@example.test'})
    ]);
    assert.deepEqual(claims.map(response=>response.status).sort(),[201,409]);
    const email=claims[0].status===201?setup.email:'segunda-conta@example.test';
    await signIn.post('/api/login').send({email,password:setup.password}).expect(200);
    const dashboard=await signIn.get('/api/dashboard').expect(200);
    assert.equal(dashboard.body.properties.length,0);
    assert.equal((await rows("SELECT count(*)::int AS n FROM activity_logs WHERE action='setup-admin'"))[0].n,1);
    await signIn.post('/api/setup').send(setup).expect(409);
  } finally {
    await closeDatabase();
    process.env.DATABASE_URL=previousUrl;
    if(previousToken===undefined)delete process.env.MORGANA_SETUP_TOKEN;
    else process.env.MORGANA_SETUP_TOKEN=previousToken;
  }
});

test('recupera hash inválido e valida os três acessos pela Function de produção',async()=>{
  const {database,closeDatabase}=await import('../backend/db.mjs');
  const {handler}=await import('../backend/functions/api.mjs');
  await rows('CREATE DATABASE morgana_operational_setup');
  await closeDatabase();
  const beforeUrl=process.env.DATABASE_URL, beforeOrigin=process.env.APP_ORIGIN;
  const isolated=new URL(beforeUrl);
  isolated.pathname='/morgana_operational_setup';
  process.env.DATABASE_URL=isolated.href;
  process.env.APP_ORIGIN='https://morgana.example';
  const headers={host:'morgana.example',origin:process.env.APP_ORIGIN,'content-type':'application/json'};
  const call=(httpMethod,path,body,cookie)=>handler({
    httpMethod,path:'/.netlify/functions/api/api'+path,
    headers:{...headers,...(cookie&&{cookie})},body:body?JSON.stringify(body):undefined,requestContext:{}
  },{});
  const login=async(email,password)=>{
    const response=await call('POST','/login',{email,password});
    assert.equal(response.statusCode,200,email);
    const cookie=response.multiValueHeaders?.['set-cookie']?.[0]||response.cookies?.[0]||response.headers?.['set-cookie'];
    assert.match(cookie,/^__Host-morgana=/);
    return cookie.split(';')[0];
  };
  try {
    const files=['001_initial.sql','002_ticket_context.sql','003_payment_report_index.sql'];
    await rows('CREATE TABLE schema_migrations (file text PRIMARY KEY, applied_at timestamptz DEFAULT now())');
    for(const file of files){
      await rows(await readFile(new URL('../database/migrations/'+file,import.meta.url),'utf8'));
      await rows('INSERT INTO schema_migrations(file) VALUES($1)',[file]);
    }
    const email='gestao@morgana.example';
    await rows("INSERT INTO users(name,email,password_hash,role) VALUES('Gestão',$1,'senha gravada em texto puro','admin')",[email]);
    assert.equal((await call('POST','/login',{email,password:'senha gravada em texto puro'})).statusCode,401);

    const sql=await readFile(new URL('../ACESSOS_NEON.sql',import.meta.url),'utf8');
    const [...results]=await database().query(sql);
    const access=Object.fromEntries(results.at(-1).rows.map(item=>[item.email,item.valor]));
    assert.equal(Object.keys(access).length,3);
    assert.equal((await call('POST','/auth/recuperar-gestao',{token:'a'.repeat(64),password})).statusCode,401);
    assert.equal((await call('POST','/auth/recuperar-gestao',{token:access[email],password})).statusCode,200);
    assert.equal((await call('POST','/auth/recuperar-gestao',{token:access[email],password})).statusCode,401);
    const management=await login(email,password);
    assert.equal((await call('GET','/dashboard',null,management)).statusCode,200);

    const unlock=async name=>{
      const loginEmail=name+'@morgana.example', temporary=access[loginEmail];
      const cookie=await login(loginEmail,temporary);
      const session=JSON.parse((await call('GET','/session',null,cookie)).body);
      assert.equal(session.user.must_change_password,true);
      assert.equal((await call('POST','/password',{current:temporary,password},cookie)).statusCode,200);
      return cookie;
    };
    const worker=await unlock('zelador');
    assert.equal((await call('GET','/maintenance/occupants',null,worker)).statusCode,200);
    assert.equal((await call('GET','/tickets',null,worker)).statusCode,200);
    assert.equal((await call('POST','/work/start',{},worker)).statusCode,201);
    assert.equal((await call('POST','/work/stop',{},worker)).statusCode,200);
    for(const path of ['/dashboard','/charges','/residents','/settings']){
      assert.equal((await call('GET',path,null,worker)).statusCode,403,path);
    }

    const tenant=await unlock('moradora');
    assert.equal((await call('GET','/resident',null,tenant)).statusCode,200);
    assert.equal((await call('GET','/maintenance/occupants',null,tenant)).statusCode,403);
    assert.equal((await call('GET','/dashboard',null,tenant)).statusCode,403);
  } finally {
    await closeDatabase();
    process.env.DATABASE_URL=beforeUrl;
    if(beforeOrigin===undefined)delete process.env.APP_ORIGIN;
    else process.env.APP_ORIGIN=beforeOrigin;
  }
});

test('login respeita os 72 bytes e não compartilha tentativas quando falta IP da Function',async t=>{
  const {handler}=await import('../backend/functions/api.mjs');
  const {hash, hashPassword}=await import('../backend/security.mjs');
  const email='login-limite@example.test';
  const exact=' '+('á'.repeat(35))+' ';
  assert.equal(Buffer.byteLength(exact),72);
  const digest=await hashPassword(exact);
  await rows("INSERT INTO users(name,email,password_hash,role) VALUES('Conta de teste',$1,$2,'admin')",[email,digest]);
  await rows("INSERT INTO login_limits VALUES($1,60,now()+interval '15 minutes') ON CONFLICT (scope) DO UPDATE SET attempts=60,expires_at=excluded.expires_at",[hash('ip:undefined')]);
  const diagnostics=t.mock.method(console,'warn',()=>{});
  const previousOrigin=process.env.APP_ORIGIN;
  process.env.APP_ORIGIN='https://morgana.example';
  const login=(password,ip)=>handler({
    httpMethod:'POST',path:'/.netlify/functions/api/api/login',body:JSON.stringify({email:email.toUpperCase(),password}),
    headers:{host:'morgana.example',origin:process.env.APP_ORIGIN,'content-type':'application/json',...(ip&&{'x-nf-client-connection-ip':ip})},
    requestContext:{}
  },{});
  try{
    const tooLong=await login(exact+'a');
    assert.equal(tooLong.statusCode,400);
    assert.match(JSON.parse(tooLong.body).error,/72 bytes/);
    assert.equal((await login(exact.trim())).statusCode,401);
    assert.equal((await login(exact)).statusCode,200);

    const ip='203.0.113.14';
    await rows("INSERT INTO login_limits VALUES($1,60,now()+interval '15 minutes')",[hash('ip:'+ip)]);
    assert.equal((await login(exact,ip)).statusCode,429);

    await rows('UPDATE users SET password_hash=$2 WHERE email=$1',[email,'texto puro']);
    const invalid=await login(exact);
    assert.equal(invalid.statusCode,401);
    const reference=invalid.headers['x-morgana-login-reference'];
    assert.match(reference,/^[a-f0-9-]{36}$/);
    assert.deepEqual(JSON.parse(invalid.body),{error:'E-mail ou senha inválidos.'});
    assert.deepEqual(diagnostics.mock.calls.at(-1).arguments,['Login Morgana',{reference,reason:'hash_invalido'}]);
  }finally{
    if(previousOrigin===undefined)delete process.env.APP_ORIGIN;
    else process.env.APP_ORIGIN=previousOrigin;
  }
});

test('os aplicativos de cada perfil têm sessões independentes e login restrito ao perfil',async()=>{
  const browser=request.agent(app);
  await browser.post('/api/login').send({email:'gestao@morgana.example',password}).expect(200);
  const handoff=await browser.post('/api/app-session').send({}).expect(200);
  assert.equal(handoff.body.profile,'gestao');
  assert.match(handoff.headers['set-cookie'][0],/^morgana-gestao=/);

  await browser.post('/api/app/zelador/login').send({email:'gestao@morgana.example',password}).expect(403);
  await browser.post('/api/app/zelador/login').send({email:'zelador@morgana.example',password}).expect(200);
  await browser.post('/api/app/limpeza/login').send({email:'limpeza@morgana.example',password}).expect(200);
  await browser.post('/api/app/morador/login').send({email:'moradora@morgana.example',password}).expect(200);
  for(const [profile,role] of [['gestao','admin'],['zelador','caretaker'],['morador','resident'],['limpeza','cleaner']]){
    const {user}=(await browser.get('/api/app/'+profile+'/session').expect(200)).body;
    assert.equal(user.role,role);
  }

  await browser.get('/api/app/gestao/dashboard').expect(200);
  await browser.get('/api/app/zelador/tickets').expect(200);
  await browser.get('/api/app/zelador/dashboard').expect(403);
  await browser.get('/api/app/morador/resident').expect(200);
  await browser.post('/api/app/zelador/logout').send({}).expect(200);
  assert.equal((await browser.get('/api/app/zelador/session').expect(200)).body.user,null);
  assert.equal((await browser.get('/api/app/gestao/session').expect(200)).body.user.role,'admin');
  assert.equal((await browser.get('/api/app/morador/session').expect(200)).body.user.role,'resident');
  assert.equal((await browser.get('/api/app/limpeza/session').expect(200)).body.user.role,'cleaner');
  assert.equal((await browser.get('/api/session').expect(200)).body.user.role,'admin');
  await request(app).get('/api/app/gestao/dashboard').expect(401);
});

test('atendimento inicia o cronômetro do zelador, soma pausas e entra no relatório',async()=>{
  const worker=await login('zelador');
  const newTicket=async(description)=>(await resident.post('/api/tickets').send({
    category:'Elétrica',priority:'Normal',location:'Área comum',description
  }).expect(201)).body.ticket;
  const today=localDate();
  const range='/api/work?from='+today+'&to='+today;
  const initial=(await worker.get(range).expect(200)).body.days.reduce((sum,day)=>sum+day.seconds,0);
  const call=await newTicket('Trocar luminária do corredor');
  const path='/api/tickets/'+call.id;

  const opened=(await worker.patch(path).send({status:'Em andamento'}).expect(200)).body;
  assert.equal(opened.work_timer,'started');
  const first=(await worker.get(range).expect(200)).body.active;
  assert.equal(first.maintenance_ticket_id,call.id);
  assert.equal(first.hourly_rate,(await worker.get(range).expect(200)).body.settings.hourly_rate);
  await worker.post('/api/work/start').send({}).expect(409);

  await rows("UPDATE work_sessions SET started_at=now()-interval '20 minutes' WHERE id=$1",[first.id]);
  await worker.patch(path).send({status:'Aguardando material'}).expect(200);
  assert.equal((await worker.get(range)).body.active,null);

  await worker.patch(path).send({status:'Em andamento'}).expect(200);
  const second=(await worker.get(range)).body.active;
  assert.equal(second.maintenance_ticket_id,call.id);
  await worker.patch(path).send({status:'Em andamento'}).expect(200);
  assert.equal((await worker.get(range)).body.active.id,second.id);
  await rows("UPDATE work_sessions SET started_at=now()-interval '10 minutes' WHERE id=$1",[second.id]);
  await rows("UPDATE work_sessions SET started_at=started_at-interval '20 minutes',ended_at=ended_at-interval '20 minutes' WHERE id=$1",[first.id]);
  await admin.patch(path).send({status:'Concluído',resolution:'Luminária substituída',outcome:'Testada'}).expect(200);
  const report=(await worker.get(range)).body;
  assert.equal(report.active,null);
  const sessions=report.days.flatMap(day=>day.sessions).filter(session=>session.maintenance_ticket_id===call.id);
  assert.equal(sessions.length,2);
  assert.ok(sessions.every(session=>session.ticket_number===call.number));
  const elapsed=sessions.reduce((sum,session)=>sum+session.seconds,0);
  assert.ok(elapsed>=1800 && elapsed<1805);
  assert.equal(report.days.reduce((sum,day)=>sum+day.seconds,0),initial+elapsed);
  assert.equal(Number((await worker.get(path)).body.work.seconds),elapsed);

  const clock=(await worker.post('/api/work/start').send({}).expect(201)).body;
  assert.equal(clock.hourly_rate,first.hourly_rate);
  const next=await newTicket('Fixar interruptor');
  assert.equal((await worker.patch('/api/tickets/'+next.id).send({status:'Em andamento'}).expect(200)).body.work_timer,'already_running');
  await worker.patch('/api/tickets/'+next.id).send({status:'Concluído',resolution:'Interruptor fixado',outcome:'Testado'}).expect(200);
  assert.equal((await worker.get(range)).body.active.id,clock.id);
  await worker.post('/api/work/stop').send({}).expect(200);
  await rows(`UPDATE work_sessions SET started_at=started_at-interval '2 hours',
    ended_at=started_at-interval '90 minutes' WHERE id=$1`,[clock.id]);
  const zelador=(await worker.get(range).expect(200)).body.days.find(day=>day.user_id===clock.user_id);
  assert.equal(zelador.seconds,initial+elapsed+1800);
  for(const manager of [admin,owner]){
    const scoped=(await manager.get(range+'&user_id='+clock.user_id).expect(200)).body.days;
    assert.deepEqual(scoped,[zelador]);
  }

  await rows('UPDATE work_sessions SET hourly_rate=0 WHERE maintenance_ticket_id=$1',[call.id]);
  assert.equal((await admin.get(path).expect(200)).body.work.hourly_rate,'0.00');
  await worker.patch(path+'/work').send({hourly_rate:25.50}).expect(403);
  await owner.patch(path+'/work').send({hourly_rate:25.50}).expect(403);
  await admin.patch(path+'/work').send({hourly_rate:25.501}).expect(400);
  await admin.patch('/api/tickets/'+next.id+'/work').send({hourly_rate:25.50}).expect(409);
  await admin.patch(path+'/work').send({hourly_rate:25.50}).expect(200);
  assert.equal((await admin.get(path).expect(200)).body.work.hourly_rate,'25.50');
  const updated=(await worker.get(range).expect(200)).body;
  assert.equal(updated.settings.hourly_rate,clock.hourly_rate);
  const day=updated.days.find(item=>item.user_id===clock.user_id);
  assert.equal(day.seconds,zelador.seconds);
  for(const session of day.sessions.filter(item=>item.maintenance_ticket_id===call.id)){
    assert.equal(Number(session.hourly_rate),25.50);
    assert.equal(session.gross,Math.round(session.seconds*2550/3600)/100);
  }
  assert.equal(Number(day.sessions.find(item=>item.id===clock.id).hourly_rate),Number(clock.hourly_rate));
  assert.deepEqual((await admin.get(range+'&user_id='+clock.user_id).expect(200)).body.days,[day]);
});

test('serviço antigo pode entrar no relatório sem repetir o tempo do cronômetro',async()=>{
  const worker=await login('zelador');
  const workerId=(await worker.get('/api/session')).body.user.id;
  const date=new Date(Date.parse(localDate()+'T12:00:00Z')-6*86400000).toISOString().slice(0,10);
  const call=(await resident.post('/api/tickets').send({
    category:'Hidráulica',priority:'Normal',location:'Área comum',description:'Serviço concluído antes da integração'
  }).expect(201)).body.ticket;
  const path='/api/tickets/'+call.id;
  await worker.patch(path).send({status:'Concluído',resolution:'Registro reparado',outcome:'Sem vazamento'}).expect(200);
  assert.equal((await worker.get(path)).body.work,null);
  await rows('INSERT INTO work_days(user_id,work_date,rent_percent) VALUES($1,$2,50) ON CONFLICT DO NOTHING',[workerId,date]);
  await rows('INSERT INTO work_sessions(user_id,work_date,started_at,ended_at,hourly_rate) VALUES($1,$2,$3,$4,60)',
    [workerId,date,date+'T09:30:00-03:00',date+'T10:30:00-03:00']);
  const interval={start:date+'T09:00',end:date+'T10:00'};
  await resident.post(path+'/work').send(interval).expect(403);
  await worker.post(path+'/work').send({...interval,hourly_rate:48}).expect(403);
  const attempts=await Promise.all([worker.post(path+'/work').send(interval),worker.post(path+'/work').send(interval)]);
  assert.deepEqual(attempts.map(response=>response.status).sort(),[201,409]);
  const {days}=(await worker.get('/api/work?from='+date+'&to='+date).expect(200)).body;
  assert.equal(days[0].seconds,5400);
  const session=days[0].sessions.find(item=>item.maintenance_ticket_id===call.id);
  assert.equal(session.seconds,1800);
  assert.equal(session.covered_seconds,1800);
  assert.equal(session.gross,30);
});

test('zelador corrige as próprias horas, lança adiantamento e a gestão consulta todo o histórico',async()=>{
  const worker=await login('zelador');
  const workerId=(await worker.get('/api/session')).body.user.id;
  const adminId=(await admin.get('/api/session')).body.user.id;
  const base=new Date(Date.parse(localDate()+'T12:00:00Z')-500*86400000).toISOString().slice(0,10);
  const editedDate=new Date(Date.parse(base+'T12:00:00Z')+86400000).toISOString().slice(0,10);
  await rows('INSERT INTO work_days(user_id,work_date,rent_percent) VALUES($1,$2,50)',[workerId,base]);
  const [session]=await rows(`INSERT INTO work_sessions(user_id,work_date,started_at,ended_at,hourly_rate)
    VALUES($1,$2,$3,$4,25) RETURNING id`,[workerId,base,base+'T09:00-03:00',base+'T11:00-03:00']);
  const path='/api/work/sessions/'+session.id;
  const correction={start:editedDate+'T09:00',end:editedDate+'T12:00',hourly_rate:30};
  await owner.patch(path).send(correction).expect(403);
  await resident.patch(path).send(correction).expect(403);
  await worker.patch(path).send({...correction,end:editedDate+'T08:00'}).expect(400);
  await worker.patch(path).send(correction).expect(200);
  await worker.patch(path).send(correction).expect(200);
  await admin.patch(path).send({...correction,hourly_rate:32}).expect(200);
  const [managementSession]=await rows('SELECT id FROM work_sessions WHERE user_id=$1 LIMIT 1',[adminId]);
  await worker.patch('/api/work/sessions/'+managementSession.id).send(correction).expect(404);

  const [other]=await rows(`INSERT INTO work_sessions(user_id,work_date,started_at,ended_at,hourly_rate)
    VALUES($1,$2,$3,$4,30) RETURNING id`,[workerId,editedDate,editedDate+'T13:00-03:00',editedDate+'T14:00-03:00']);
  await worker.patch('/api/work/sessions/'+other.id).send({...correction,start:editedDate+'T11:00'}).expect(409);

  const advance={id:crypto.randomUUID(),work_date:editedDate,amount:80,notes:'Adiantamento de teste',user_id:adminId};
  await resident.post('/api/work/advances').send(advance).expect(403);
  await worker.post('/api/work/advances').send(advance).expect(201);
  await worker.post('/api/work/advances').send(advance).expect(201);
  await worker.get('/api/work/history').expect(403);
  const history=(await admin.get('/api/work/history').expect(200)).body;
  const corrections=history.filter(row=>row.action==='correct-work-session'&&row.work_date===editedDate);
  assert.equal(corrections.length,2);
  assert.ok(corrections.some(row=>row.detail.previous.hourly_rate==='25.00'&&row.detail.next.hourly_rate==='30.00'));
  assert.ok(corrections.some(row=>row.autor!==row.zelador&&row.detail.previous.hourly_rate==='30.00'&&row.detail.next.hourly_rate==='32.00'));
  assert.equal(history.filter(row=>row.reason==='Adiantamento'&&row.work_date===editedDate).length,1);

  const all=(await admin.get('/api/work?period=all&user_id='+workerId).expect(200)).body;
  const day=all.days.find(item=>item.work_date===editedDate);
  assert.equal(day.seconds,14400);
  assert.equal(day.gross,126);
  assert.equal(day.net,46);
  assert.equal(day.rent,63);
  assert.equal(day.personal,-17);
  assert.equal(day.debt,17);
  assert.equal(day.discounts[0].user_id,workerId);
  const own=(await worker.get('/api/work?period=all&user_id='+adminId).expect(200)).body;
  assert.deepEqual(own.days,all.days);
  assert.ok(!(await admin.get('/api/work').expect(200)).body.days.some(item=>item.work_date===editedDate));

  const [oldCharge]=await rows(`INSERT INTO rental_charges(lease_id,month,due_on,base,fees,discount)
    SELECT lease_id,$1,$2,300,0,0 FROM rental_charges LIMIT 1 RETURNING id`,[base.slice(0,8)+'01',base]);
  await rows('INSERT INTO rental_payments(charge_id,paid_on,amount,recorded_by) VALUES($1,$2,200,$3)',[oldCharge.id,base,adminId]);
  const finance=(await owner.get('/api/reports/finance?period=all').expect(200)).body;
  assert.ok(finance.due.some(item=>item.id===oldCharge.id));
  assert.ok(finance.payments.some(item=>item.paid_on===base&&Number(item.amount)===200));
  await resident.get('/api/reports/finance?period=all').expect(403);
});

test('importa os adiantamentos do fechamento como descontos sem repetir lançamentos',async()=>{
  const worker=await login('zelador');
  const workerId=(await worker.get('/api/session')).body.user.id;
  const managerId=(await admin.get('/api/session')).body.user.id;
  const dates={inicio:'2026-08-17',fim:'2026-08-23'};
  const [closing]=await rows(`INSERT INTO activity_logs(actor_id,action,entity,entity_id,detail)
    VALUES($1,'work-period-close','work_days',$2,$3) RETURNING id`,[managerId,workerId,
    {...dates,adiantamentos:[{valor:125,descricao:'Material'},{valor:15}]}]);
  const base='/api/discounts/closings';
  await worker.get(base).expect(403);
  await owner.post(base+'/'+closing.id).send({}).expect(403);
  assert.ok((await admin.get(base).expect(200)).body.some(row=>row.id===closing.id&&row.total===140));
  const conflict=(await admin.post('/api/discounts').send({user_id:workerId,work_date:dates.inicio,amount:125,reason:'Adiantamento'}).expect(201)).body;
  await admin.post(base+'/'+closing.id).send({}).expect(409);
  await admin.delete('/api/discounts/'+conflict.id).send({}).expect(200);
  assert.equal((await admin.post(base+'/'+closing.id).send({}).expect(200)).body.imported,2);
  assert.equal((await admin.post(base+'/'+closing.id).send({}).expect(200)).body.imported,0);
  const {days}=(await worker.get('/api/work?from='+dates.fim+'&to='+dates.fim).expect(200)).body;
  assert.equal(days[0].deductions,140);
  assert.deepEqual(days[0].discounts.map(item=>item.reason),['Adiantamento','Adiantamento']);
});

test('aluguel do zelador tem teto mensal, confirmação de quitação e limpeza sem desconto de aluguel',async()=>{
  const {workReport}=await import('../backend/models.mjs');
  const caretaker=await login('zelador');
  const cleaner=await login('limpeza');
  const caretakerId=(await caretaker.get('/api/session').expect(200)).body.user.id;
  const cleanerId=(await cleaner.get('/api/session').expect(200)).body.user.id;
  async function addDay(worker,date,rate,recordedAt=date+'T09:01:00-03:00'){
    await rows('INSERT INTO work_days(user_id,work_date,rent_percent) VALUES($1,$2,50)',[worker,date]);
    await rows(`INSERT INTO work_sessions(user_id,work_date,started_at,ended_at,hourly_rate,recorded_at)
      VALUES($1,$2,$3,$4,$5,$6)`,[worker,date,date+'T08:00:00-03:00',date+'T09:00:00-03:00',rate,recordedAt]);
  }

  for(const [date,rate] of [['2025-12-01',1000],['2025-12-02',1500],['2025-12-03',200],['2026-01-03',200]]){
    await addDay(caretakerId,date,rate);
  }
  const report=await workReport('2025-12-01','2026-01-31',caretakerId);
  const byDate=new Map(report.map(item=>[item.work_date,item]));
  assert.equal(byDate.get('2025-12-01').rent,500);
  assert.equal(byDate.get('2025-12-02').rent,600);
  assert.equal(byDate.get('2025-12-02').personal,900);
  assert.equal(byDate.get('2025-12-03').personal,200);
  assert.equal(byDate.get('2026-01-03').rent,100);
  assert.equal((await workReport('2025-12-02','2025-12-02',caretakerId))[0].rent,600);
  const december=(await caretaker.get('/api/work/rent?month=2025-12').expect(200)).body.workers[0];
  assert.equal(december.from_hours,1100);
  assert.equal(december.paid,true);

  const january={user_id:caretakerId,month:'2026-01'};
  await caretaker.post('/api/work/rent/settle').send(january).expect(403);
  await admin.post('/api/work/rent/settle').send(january).expect(200);
  await admin.post('/api/work/rent/settle').send(january).expect(200);
  await rows("UPDATE work_rent_settlements SET settled_at='2026-01-03T15:00:00-03:00' WHERE user_id=$1 AND month='2026-01-01'",[caretakerId]);
  await addDay(caretakerId,'2026-01-04',200);
  await addDay(caretakerId,'2026-01-02',200,'2026-01-04T12:00:00-03:00');
  const after=(await workReport('2026-01-04','2026-01-04',caretakerId))[0];
  assert.equal(after.rent,0);
  assert.equal(after.personal,200);
  const backdated=(await workReport('2026-01-02','2026-01-02',caretakerId))[0];
  assert.equal(backdated.rent,0);
  assert.equal(backdated.personal,200);
  const preserved=(await workReport('2026-01-03','2026-01-03',caretakerId))[0];
  assert.equal(preserved.rent,100);
  assert.equal((await caretaker.get('/api/work/rent?month=2026-01').expect(200)).body.workers[0].paid,true);

  await addDay(cleanerId,'2026-01-03',280);
  const own=(await cleaner.get('/api/work?from=2026-01-03&to=2026-01-03&user_id='+caretakerId).expect(200)).body;
  assert.equal(own.days[0].user_id,cleanerId);
  assert.equal(own.days[0].rent,0);
  assert.equal(own.days[0].personal,280);
  assert.deepEqual((await cleaner.get('/api/work/rent?month=2026-01').expect(200)).body.workers,[]);
  await cleaner.get('/api/tickets').expect(200);
  await cleaner.get('/api/settings').expect(403);
  await cleaner.post('/api/work/start').send({}).expect(201);
  await cleaner.post('/api/work/stop').send({}).expect(200);
});
