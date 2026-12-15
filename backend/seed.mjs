import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { rows, transaction } from './db.mjs';
import { hashPassword } from './security.mjs';
import { localDate, shiftDays, saveRecord } from './models.mjs';
import { storage } from './storage/provider.mjs';

export const demoPassword='MorganaDemo2026!';
export async function seed() {
  if(process.env.MORGANA_DEMO!=='1' || process.env.NODE_ENV==='production') throw new Error('Carga exclusiva de demonstração.');
  await transaction(async db=>{
    await rows('SELECT pg_advisory_xact_lock(47512312)',[],db);
    if((await rows('SELECT id FROM users LIMIT 1',[],db)).length) {
      for(const [email,role,name] of [
        ['zelador','caretaker','Zelador Demo'],['limpeza','cleaner','Limpeza Demo']
      ]){
        const [existing]=await rows("SELECT id FROM users WHERE email=$1",[email+'@morgana.example'],db);
        if(!existing) await saveRecord(db,'users',{name,email:email+'@morgana.example',password_hash:await hashPassword(demoPassword),role});
      }
      return;
    }
    const password_hash=await hashPassword(demoPassword);
    const make=(table,data)=>saveRecord(db,table,data,null);
    const admin=await make('users',{name:'Mariana Costa',email:'gestao@morgana.example',password_hash,role:'admin'});
    await make('users',{name:'Zelador Demo',email:'zelador@morgana.example',password_hash,role:'caretaker'});
    await make('users',{name:'Limpeza Demo',email:'limpeza@morgana.example',password_hash,role:'cleaner'});
    await make('users',{name:'Helena Ribeiro',email:'proprietaria@morgana.example',password_hash,role:'owner'});
    const tenant=await make('users',{name:'Beatriz Almeida',email:'moradora@morgana.example',password_hash,role:'resident'});
    const other=await make('users',{name:'Rafael Santos',email:'rafael@morgana.example',password_hash,role:'resident'});
    const properties=[
      ['Residencial Vila Aurora','Rua das Acácias','120','Vila Aurora','vila'],
      ['Residencial Jardim Novo','Rua dos Ipês','84','Jardim Novo','jardim'],
      ['Solar das Acácias','Alameda do Sol','55','Vila Mariana','solar']
    ];
    const tenants=['Beatriz Almeida','Rafael Santos','Camila Oliveira','Lucas Ferreira','Isabela Martins','Gabriel Lopes','Ana Ribeiro','Pedro Nunes'];
    const residentIds=[];
    const units=[];
    const today=localDate();
    await rows("UPDATE work_settings SET hourly_rate=45",[],db);
    const demoPixKey='morgana-demo@example.invalid';
    await rows("UPDATE pix_settings SET key=$1,key_type='E-mail',beneficiary='Morgana Kitnets • demonstração',bank='Exemplo',instructions='Chave demonstrativa. Não realize transferências.'",[demoPixKey],db);
    for(let index=0;index<properties.length;index++){
      const [name,street,number,district,photo]=properties[index];
      const property=await make('properties',{name,street,number,district,city:'São Paulo',state:'SP',description:'Residencial compacto com acesso a comércio e transporte.',active:true});
      const buffer=await readFile(new URL('./demo-assets/'+photo+'.webp',import.meta.url)).catch(()=>null);
      async function attach(table,fk,id){
        if(!buffer) return;
        const object_key=randomUUID();
        await storage().put(object_key,buffer,'image/webp');
        const media=await make('media',{object_key,mime:'image/webp',bytes:buffer.length,uploaded_by:admin.id});
        await make(table,{media_id:media.id,[fk]:id});
      }
      await attach('property_photos','property_id',property.id);
      for(let i=0;i<4;i++){
        const occupied=i<3 && !(index===2 && i===2);
        const status=occupied?'Ocupada':i===2?'Em manutenção':'Disponível';
        const rent=[1100,1250,980,1390][i]+index*100;
        const unit=await make('units',{property_id:property.id,name:'Kitnet '+String(i+1).padStart(2,'0'),status,rent,fees:100,due_day:5+i*3,
          furnished:i%2===1,features:'Cozinha privativa, banheiro, boa iluminação natural',description:'Espaço compacto com acabamento acolhedor.'});
        units.push(unit);
        if(status==='Disponível'){
          const listing=await make('listings',{unit_id:unit.id,title:'Kitnet no '+district,description:'Uma kitnet iluminada e bem distribuída, com cozinha e banheiro privativos. Próxima de comércio e transporte público.',published:true});
          await attach('listing_photos','listing_id',listing.id);
        }
        if(!occupied) continue;
        const ordinal=residentIds.length;
        const resident=await make('residents',{name:tenants[ordinal],phone:'(11) 90000-0000',user_id:ordinal===0?tenant.id:ordinal===1?other.id:null});
        residentIds.push({id:resident.id,unit:unit.id});
        const lease=await make('leases',{unit_id:unit.id,resident_id:resident.id,started_on:shiftDays(today,-220),rent,due_day:unit.due_day});
        for(let ago=5;ago>=0;ago--){
          const ms=new Date(today+'T12:00:00Z');
          ms.setUTCDate(1);
          ms.setUTCMonth(ms.getUTCMonth()-ago);
          const month=ms.toISOString().slice(0,10);
          const due_on=ago?shiftDays(month,5+ordinal):shiftDays(today,ordinal-2);
          const charge=await make('rental_charges',{lease_id:lease.id,month,base:rent,fees:100,discount:ordinal===3?50:0,due_on});
          if((ago && (ordinal+ago)%8!==0)||(!ago && ordinal>=3)){
            await make('rental_payments',{charge_id:charge.id,amount:rent+100-(ordinal===3?50:0),paid_on:ago?due_on:today,recorded_by:admin.id});
          }
        }
      }
    }
    for(const [i,item] of [
      ['Vazamento','Vazamento na torneira da cozinha','Alta','Aberto'],
      ['Elétrica','Tomada da sala sem energia','Normal','Em andamento'],
      ['Portas e fechaduras','Ajuste na fechadura da entrada','Normal','Em análise'],
      ['Chuveiro','Troca da resistência do chuveiro','Normal','Concluído']
    ].entries()){
      const [category,description,priority,status]=item;
      const created_at=shiftDays(today,-i)+'T11:30:00Z';
      const ticket=await make('maintenance_tickets',{resident_id:residentIds[i].id,unit_id:residentIds[i].unit,category,description,priority,status,
        location:i===0?'Cozinha':'Unidade',created_at,started_at:i===1||i===3?created_at:null,closed_at:i===3?created_at:null,
        assigned_to:i===1||i===3?admin.id:null,resolution:i===3?'Resistência substituída':null,outcome:i===3?'Resolvido':null});
      await make('ticket_history',{ticket_id:ticket.id,actor_id:admin.id,detail:'Chamado aberto',created_at});
    }
    for(const [i,offset] of [0,1,2,4,6,8,12,15,22,32].entries()){
      const work_date=shiftDays(today,-offset);
      await make('work_days',{user_id:admin.id,work_date,rent_percent:50});
      const hour=i%3+12;
      await make('work_sessions',{user_id:admin.id,work_date,hourly_rate:45,started_at:work_date+'T08:00:00-03:00',ended_at:work_date+'T'+hour+':00:00-03:00'});
      if(i===0||i===4) await make('work_discounts',{user_id:admin.id,created_by:admin.id,work_date,amount:25,reason:i===0?'Transporte':'Materiais'});
    }
  });
}
