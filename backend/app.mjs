import { correctWorkSession, ensureWorkDay, recordServiceHours, sessionCorrection, startWorkSession, workInterval } from './work-hours.mjs';
import { discountClosings, importClosingDiscounts } from './closing-discounts.mjs';
import express from 'express';
import helmet from 'helmet';
import bcrypt from 'bcryptjs';
import { z, ZodError } from 'zod';
import { rows, transaction } from './db.mjs';
import { HttpError, identifier, authenticate, readSession, closeSession, signedIn, staff, write, hashPassword, canWrite, protectOrigin, isProduction, workCheckpoint, canTrackWork, isWorkOperator, traceLogin, loginPassword, openSession } from './security.mjs';
import { schemas, selectors, saveRecord, first, audit, localDate, shiftDays, cents, charges, activeResident, tickets, publicListings, workReport, serviceHoursAvailable, workRentAvailable, rentLimitCents, day, dueDay, short, optional, money, phone, email, categories, ticketStates } from './models.mjs';
import { media, readPublicPhoto } from './media.mjs';
import { publicDemo } from './public-demo.mjs';
import { createFirstAdmin, recoverManager } from './setup.mjs';
import { appProfiles, profileForRole } from './app-profile.mjs';

export const app = express();
app.disable('x-powered-by');
if (process.env.NETLIFY) app.set('trust proxy',1);
app.use(helmet({
  contentSecurityPolicy:{directives:{
    upgradeInsecureRequests:process.env.NODE_ENV==='production'?[]:null,
    styleSrc:["'self'","'unsafe-inline'"],
    scriptSrc:["'self'"],
    imgSrc:["'self'",'data:','blob:']
  }},
  strictTransportSecurity:process.env.NODE_ENV==='production'
}));
const api=express.Router();
app.use('/api/app/:profile',(req,res,next)=>{
  const profile=req.params.profile;
  if(!appProfiles.has(profile)) return res.status(404).json({error:'Aplicativo não encontrado.'});
  req.appProfile=profile;
  next();
},api);
app.use('/api',api);
api.use((_req,res,next) => { res.set('Cache-Control','no-store'); next(); });
api.use(traceLogin,protectOrigin,express.json({limit:'96kb'}));
const result=(res,data)=>res.status(201).json(data);
const portPhone=phone.or(z.literal(''));
const workDateSql="(now() AT TIME ZONE 'America/Sao_Paulo')::date";

api.get('/demo', (_req,res) => res.json(publicDemo()));
api.get('/health',async (_req,res) => { await rows('SELECT 1 FROM app_settings'); res.json({status:'ok'}); });
api.get('/public/listings',async (req,res) => {
  const [listings,[contact]] = await Promise.all([publicListings(),rows('SELECT public_phone,public_email FROM app_settings')]);
  res.json({listings,contact,demo:!isProduction(req)&&process.env.MORGANA_DEMO==='1'});
});
api.get('/public/photos/:id',readPublicPhoto);
api.post('/setup',createFirstAdmin);
api.post('/auth/recuperar-gestao',recoverManager);
api.post('/login',authenticate);
api.use(readSession);
api.get('/session',(req,res)=>res.json({user:req.user||null,demo:!isProduction(req)&&process.env.MORGANA_DEMO==='1'}));
api.post('/logout',async (req,res)=>{ await closeSession(req,res); res.json({ok:true}); });
api.use(signedIn);
api.post('/app-session',async (req,res)=>{
  const profile=profileForRole(req.user.role);
  if(!profile) throw new HttpError(403,'Sua conta não possui um aplicativo.');
  // Keep the general portal session and the installed app session independent.
  await openSession(req,res,req.user.id,profile);
  res.json({profile});
});
api.post('/password',async (req,res)=>{
  const input=z.object({current:loginPassword,password:z.string()}).parse(req.body);
  const newHash=await hashPassword(input.password);
  await transaction(async db=>{
    const [account]=await rows('SELECT password_hash FROM users WHERE id=$1 FOR UPDATE',[req.user.id],db);
    if (!(await bcrypt.compare(input.current,account.password_hash))) throw new HttpError(400,'Senha atual incorreta.');
    await rows('UPDATE users SET password_hash=$2,must_change_password=false WHERE id=$1',[req.user.id,newHash],db);
    await rows('DELETE FROM sessions WHERE user_id=$1 AND token_hash<>$2',[req.user.id,req.sessionHash],db);
    await audit(db,req.user.id,'change-password','users',req.user.id);
  });
  res.json({ok:true});
});
api.use('/media',media);
api.get('/resident',async (req,res)=>{
  if(req.user.role!=='resident') throw new HttpError(403,'Portal exclusivo para moradores.');
  const profile=await activeResident(req.user.id);
  const [rent,requests,[pix]]=await Promise.all([charges(profile.id,profile.unit_id),tickets(profile.id,profile.unit_id),rows('SELECT key,key_type,beneficiary,bank,instructions FROM pix_settings')]);
  res.json({profile,charges:rent.map(({notes,...charge})=>charge),tickets:requests,pix});
});
api.get('/tickets/:id',async (req,res)=>{
  const id=identifier.parse(req.params.id);
  const resident=req.user.role==='resident'?await activeResident(req.user.id):null;
  const ticket=first(await tickets(resident?.id,resident?.unit_id,id));
  const history=await rows('SELECT h.detail,h.created_at,u.name FROM ticket_history h JOIN users u ON u.id=h.actor_id WHERE h.ticket_id=$1 ORDER BY h.created_at',[id]);
  const canRecordHours=canWrite(req.user,'manage_maintenance');
  const canAdjustRate=canWrite(req.user,'manage_settings');
  const hasWorkHours=(canRecordHours||canAdjustRate)&&await serviceHoursAvailable();
  const [work]=hasWorkHours?await rows(`SELECT bool_or(ended_at IS NULL) AS active, sum(counted_seconds)::bigint AS seconds,
    CASE WHEN min(hourly_rate)=max(hourly_rate) THEN min(hourly_rate) END AS hourly_rate
    FROM work_session_hours WHERE maintenance_ticket_id=$1 HAVING count(*)>0`,[id]):[];
  res.json({ticket,history,workHoursAvailable:canRecordHours&&hasWorkHours,work:work||null});
});
api.post('/tickets',async (req,res)=>{
  const input=z.object({resident_id:identifier.optional(),category:z.enum(categories),location:short(),description:short(3000),priority:z.enum(['Normal','Alta','Urgente'])}).parse(req.body);
  const isResident=req.user.role==='resident';
  if(!isResident && !canWrite(req.user,'manage_maintenance')) throw new HttpError(403,'Sem permissão para abrir chamados.');
  const ticket=await transaction(async db=>{
    const linked=first(await rows(`SELECT r.id AS resident_id,l.unit_id,r.name AS reported_resident_name,
      r.phone AS reported_phone,p.name AS reported_property_name,u.name AS reported_unit_name,
      concat_ws(', ',p.street,nullif(p.number,''),nullif(p.complement,''),p.district,p.city,p.state,nullif(p.postal_code,'')) AS reported_address
      FROM leases l JOIN residents r ON r.id=l.resident_id JOIN units u ON u.id=l.unit_id JOIN properties p ON p.id=u.property_id
      WHERE ${isResident?'r.user_id':'r.id'}=$1 AND r.active AND l.ended_on IS NULL AND l.started_on<=${workDateSql}
      FOR UPDATE OF l`,[isResident?req.user.id:input.resident_id||null],db),'Selecione um morador com locação ativa.');
    const entry=await saveRecord(db,'maintenance_tickets',{...linked,category:input.category,location:input.location,description:input.description,priority:input.priority});
    await ticketEvent(db,entry.id,req.user.id,'Chamado aberto');
    return first(await tickets(linked.resident_id,linked.unit_id,entry.id,db));
  });
  const [{caretaker_phone}]=await rows('SELECT caretaker_phone FROM app_settings');
  const text=['NOVO CHAMADO - MORGANA KITNETS','Protocolo: '+ticket.protocol,'Morador: '+ticket.resident_name,'Telefone: '+ticket.phone,
    'Imóvel: '+ticket.property_name,'Unidade: '+ticket.unit_name,'Endereço: '+ticket.address,'Categoria: '+ticket.category,
    'Local: '+ticket.location,'Problema: '+ticket.description,'Prioridade: '+ticket.priority,
    'Data: '+new Intl.DateTimeFormat('pt-BR',{dateStyle:'short',timeStyle:'short',timeZone:'America/Sao_Paulo'}).format(new Date(ticket.created_at))].join('\n');
  const digits=caretaker_phone.replace(/\D/g,'');
  result(res,{ticket,whatsapp:digits?'https://wa.me/'+digits+'?text='+encodeURIComponent(text):null});
});
async function ticketEvent(db,id,actor,message) {
  await rows('INSERT INTO ticket_history(ticket_id,actor_id,detail) VALUES($1,$2,$3)',[id,actor,message],db);
  await audit(db,actor,'ticket-update','maintenance_tickets',id,{message});
}

api.get('/maintenance/occupants',write('manage_maintenance'),async (_req,res)=>{
  res.json(await rows(`SELECT r.id,r.name,u.name AS unit_name FROM residents r
    JOIN leases l ON l.resident_id=r.id JOIN units u ON u.id=l.unit_id
    WHERE r.active AND l.ended_on IS NULL AND l.started_on<=${workDateSql} ORDER BY r.name`));
});
api.use(staff);
for(const [table,schema] of Object.entries(schemas)) {
  api.get('/'+table,async (_req,res)=>res.json(await rows(selectors[table])));
  const persist=async(req,res)=>{
    const id=req.params.id?identifier.parse(req.params.id):null;
    const value=schema.parse(req.body);
    const saved=await transaction(async db=>{
      if(table==='units') {
        const existing=id?first(await rows('SELECT property_id FROM units WHERE id=$1 FOR UPDATE',[id],db)):null;
        const contracts=existing?await rows('SELECT ended_on FROM leases WHERE unit_id=$1',[id],db):[];
        const occupied=contracts.some(contract=>contract.ended_on===null);
        if((occupied && ['Disponível','Reservada','Inativa'].includes(value.status)) || (!occupied && value.status==='Ocupada')) throw new HttpError(409,'A ocupação é controlada pela locação ativa.');
        if(existing && contracts.length && value.property_id!==existing.property_id) throw new HttpError(409,'Uma unidade com histórico de locação não pode mudar de imóvel.');
      }
      if(table==='residents' && id && !value.active) {
        first(await rows('SELECT id FROM residents WHERE id=$1 FOR UPDATE',[id],db));
        if((await rows('SELECT id FROM leases WHERE resident_id=$1 AND ended_on IS NULL',[id],db)).length) throw new HttpError(409,'Encerre a locação antes de inativar o morador.');
      }
      const record=await saveRecord(db,table,value,id);
      await audit(db,req.user.id,id?'update':'create',table,record.id);
      return record;
    });
    res.status(id?200:201).json(saved);
  };
  api.post('/'+table,write('manage_rentals'),persist);
  api.patch('/'+table+'/:id',write('manage_rentals'),persist);
}
api.get('/leases',async (_req,res)=>res.json(await rows(`SELECT l.id,l.unit_id,l.resident_id,l.started_on::text,l.ended_on::text,l.rent,l.due_day,
  r.name AS resident_name,u.name AS unit_name,p.name AS property_name FROM leases l JOIN residents r ON r.id=l.resident_id
  JOIN units u ON u.id=l.unit_id JOIN properties p ON p.id=u.property_id ORDER BY l.started_on DESC`)));
api.post('/leases',write('manage_rentals'),async(req,res)=>{
  const data=z.object({unit_id:identifier,resident_id:identifier,started_on:day,rent:money,due_day:dueDay}).parse(req.body);
  if(data.started_on>localDate()) throw new HttpError(400,'Use uma data de início até hoje.');
  result(res,await transaction(async db=>{
    const unit=first(await rows('SELECT * FROM units WHERE id=$1 FOR UPDATE',[data.unit_id],db));
    const resident=first(await rows('SELECT active FROM residents WHERE id=$1 FOR UPDATE',[data.resident_id],db));
    if(!resident.active || !['Disponível','Reservada'].includes(unit.status)) throw new HttpError(409,'Selecione um morador ativo e uma unidade disponível ou reservada.');
    const lease=await saveRecord(db,'leases',data);
    await rows("UPDATE units SET status='Ocupada' WHERE id=$1",[data.unit_id],db);
    await audit(db,req.user.id,'create','leases',lease.id);
    return lease;
  }));
});
api.patch('/leases/:id',write('manage_rentals'),async(req,res)=>{
  const id=identifier.parse(req.params.id);
  const data=z.object({rent:money,due_day:dueDay}).parse(req.body);
  res.json(await transaction(async db=>{
    const updated=first(await rows('UPDATE leases SET rent=$2,due_day=$3 WHERE id=$1 AND ended_on IS NULL RETURNING *',[id,data.rent,data.due_day],db));
    await audit(db,req.user.id,'update','leases',id);
    return updated;
  }));
});
api.post('/leases/:id/end',write('manage_rentals'),async(req,res)=>{
  const id=identifier.parse(req.params.id);
  const {ended_on}=z.object({ended_on:day}).parse(req.body);
  if(ended_on>localDate()) throw new HttpError(400,'Use uma data de encerramento até hoje.');
  res.json(await transaction(async db=>{
    first(await rows('SELECT u.id FROM units u JOIN leases l ON l.unit_id=u.id WHERE l.id=$1 FOR UPDATE OF u',[id],db));
    const lease=first(await rows('UPDATE leases SET ended_on=$2 WHERE id=$1 AND ended_on IS NULL RETURNING *',[id,ended_on],db),'Locação ativa não encontrada.');
    await rows("UPDATE units SET status='Disponível' WHERE id=$1 AND status='Ocupada'",[lease.unit_id],db);
    await rows('DELETE FROM sessions WHERE user_id=(SELECT user_id FROM residents WHERE id=$1)',[lease.resident_id],db);
    await audit(db,req.user.id,'end','leases',id);
    return lease;
  }));
});
api.post('/residents/:id/account',write('manage_rentals'),async(req,res)=>{
  const id=identifier.parse(req.params.id);
  const data=z.object({email:z.email(),password:z.string()}).parse(req.body);
  const password_hash=await hashPassword(data.password);
  result(res,await transaction(async db=>{
    const resident=first(await rows('SELECT * FROM residents WHERE id=$1 FOR UPDATE',[id],db));
    const account=await saveRecord(db,'users',{name:resident.name,email:data.email.toLowerCase(),password_hash,role:'resident',must_change_password:true},resident.user_id);
    await rows('UPDATE residents SET user_id=$2,email=$3 WHERE id=$1',[id,account.id,account.email],db);
    await rows('DELETE FROM sessions WHERE user_id=$1',[account.id],db);
    await audit(db,req.user.id,'issue-temporary-password','residents',id);
    return {id:account.id};
  }));
});

api.get('/reports/finance',async (req,res)=>{
  const range=req.query.period==='all'?{from:null,to:null}:z.object({from:day,to:day}).parse(req.query);
  if(range.from&&range.to&&range.from>range.to) throw new HttpError(400,'A data inicial deve ser anterior ou igual à data final.');
  const [due,payments]=await Promise.all([
    charges(null,null,range),
    rows(`SELECT pay.id,pay.paid_on::text,pay.amount,c.due_on::text,r.name AS resident_name,
      p.name AS property_name,u.name AS unit_name
      FROM rental_payments pay JOIN rental_charges c ON c.id=pay.charge_id
      JOIN leases l ON l.id=c.lease_id JOIN residents r ON r.id=l.resident_id
      JOIN units u ON u.id=l.unit_id JOIN properties p ON p.id=u.property_id
      WHERE pay.paid_on BETWEEN coalesce($1::date,'-infinity') AND coalesce($2::date,'infinity')
      ORDER BY pay.paid_on DESC,pay.id`,[range.from,range.to])
  ]);
  res.json({due,payments});
});
api.get('/charges',async (_req,res)=>res.json(await charges()));
api.get('/charges/:id/payments',async (req,res)=>res.json(await rows(`SELECT p.id,p.amount,p.paid_on::text,p.notes,u.name AS recorded_by
  FROM rental_payments p JOIN users u ON u.id=p.recorded_by WHERE p.charge_id=$1 ORDER BY p.paid_on,p.created_at`,[identifier.parse(req.params.id)])));
api.post('/charges',write('manage_rentals'),async (req,res)=>{
  const input=z.object({lease_id:identifier,month:day,base:money.optional(),fees:money.optional(),discount:money,due_on:day.optional(),notes:optional()}).parse(req.body);
  if(!input.month.endsWith('-01')) throw new HttpError(400,'Informe uma competência mensal.');
  result(res,await transaction(async db=>{
    const lease=first(await rows('SELECT l.rent,l.due_day,l.started_on::text,l.ended_on::text,u.fees FROM leases l JOIN units u ON u.id=l.unit_id WHERE l.id=$1',[input.lease_id],db));
    const year=Number(input.month.slice(0,4)), month=Number(input.month.slice(5,7));
    const lastDay=new Date(Date.UTC(year,month,0)).getUTCDate();
    const lastDate=input.month.slice(0,8)+lastDay;
    if(lease.started_on>lastDate || (lease.ended_on && lease.ended_on<input.month)) throw new HttpError(409,'A locação não estava vigente nessa competência.');
    const due_on=input.due_on||input.month.slice(0,8)+String(Math.min(lastDay,lease.due_day)).padStart(2,'0');
    const charge=await saveRecord(db,'rental_charges',{...input,due_on,base:input.base??lease.rent,fees:input.fees??lease.fees});
    await audit(db,req.user.id,'create','rental_charges',charge.id);
    return charge;
  }));
});
api.patch('/charges/:id',write('manage_rentals'),async (req,res)=>{
  const id=identifier.parse(req.params.id);
  const data=z.object({base:money,fees:money,discount:money,due_on:day,notes:optional()}).parse(req.body);
  const total=cents(data.base)+cents(data.fees)-cents(data.discount);
  if(total<0) throw new HttpError(400,'O desconto não pode exceder a soma do aluguel e das taxas.');
  res.json(await transaction(async db=>{
    const charge=first(await rows('SELECT id,base,fees,discount,due_on::text,notes FROM rental_charges WHERE id=$1 FOR UPDATE',[id],db));
    const [{paid}]=await rows('SELECT coalesce(sum(amount),0) AS paid FROM rental_payments WHERE charge_id=$1',[id],db);
    if(total<cents(paid)) throw new HttpError(409,'O novo total não pode ser menor que o valor já recebido.');
    const updated=await saveRecord(db,'rental_charges',data,id);
    await audit(db,req.user.id,'update','rental_charges',id,{previous:charge,next:data});
    return updated;
  }));
});
api.post('/charges/:id/payments',write('manage_rentals'),async (req,res)=>{
  const id=identifier.parse(req.params.id);
  const data=z.object({amount:money.refine(n=>n>0,'Informe um valor positivo.'),paid_on:day,notes:optional()}).parse(req.body);
  if(data.paid_on>localDate()) throw new HttpError(400,'Informe uma data de pagamento até hoje.');
  result(res,await transaction(async db=>{
    const [charge]=await rows('SELECT base+fees-discount AS total FROM rental_charges WHERE id=$1 FOR UPDATE',[id],db);
    if(!charge) throw new HttpError(404,'Cobrança não encontrada.');
    const [payment]=await rows('SELECT coalesce(sum(amount),0) AS paid FROM rental_payments WHERE charge_id=$1',[id],db);
    if(cents(data.amount)>cents(charge.total)-cents(payment.paid)) throw new HttpError(409,'O pagamento excede o saldo da cobrança.');
    const entry=await saveRecord(db,'rental_payments',{...data,charge_id:id,recorded_by:req.user.id});
    await audit(db,req.user.id,'confirm-payment','rental_charges',id,{payment_id:entry.id});
    return entry;
  }));
});
api.get('/tickets',async (_req,res)=>res.json(await tickets()));
api.patch('/tickets/:id',write('manage_maintenance'),async (req,res)=>{
  const id=identifier.parse(req.params.id);
  const input=z.object({status:z.enum(ticketStates),resolution:optional(),outcome:optional(),extra_problem:z.boolean().default(false),materials:optional(),final_notes:optional()}).parse(req.body);
  if(input.status==='Concluído' && (!input.resolution||!input.outcome)) throw new HttpError(400,'Informe o serviço executado e o resultado.');
  res.json(await transaction(async db=>{
    const existing=first(await rows('SELECT status FROM maintenance_tickets WHERE id=$1 FOR UPDATE',[id],db));
    if(['Concluído','Cancelado'].includes(existing.status)) throw new HttpError(409,'Este chamado já foi encerrado.');
    const ticket=first(await rows(`UPDATE maintenance_tickets SET status=$2,
      assigned_to=CASE WHEN $2='Em andamento' AND status<>$2 THEN $3
        WHEN $2='Concluído' THEN coalesce(assigned_to,$3) ELSE assigned_to END,
      started_at=CASE WHEN $2='Em andamento' THEN coalesce(started_at,now()) ELSE started_at END,
      closed_at=CASE WHEN $2 IN ('Concluído','Cancelado') THEN now() ELSE closed_at END,
      resolution=nullif($4,''),outcome=nullif($5,''),extra_problem=$6,materials=$7,final_notes=$8 WHERE id=$1 RETURNING *`,
    [id,input.status,req.user.id,input.resolution,input.outcome,input.extra_problem,input.materials,input.final_notes],db));
    await ticketEvent(db,id,req.user.id,existing.status+' → '+input.status);
    if(existing.status!==input.status && await serviceHoursAvailable(db)) {
      if(input.status==='Em andamento' && canTrackWork(req.user)) {
        const session=await startWorkSession(db,req.user.id,id);
        if(!session) {
          const [active]=await rows('SELECT maintenance_ticket_id FROM work_sessions WHERE user_id=$1 AND ended_at IS NULL',[req.user.id],db);
          if(active?.maintenance_ticket_id && active.maintenance_ticket_id!==id) {
            throw new HttpError(409,'Pause ou conclua o atendimento que já está contando horas.');
          }
        }
        return {...ticket,work_timer:session?'started':'already_running'};
      }
      if(existing.status==='Em andamento') {
        const [session]=await rows(`UPDATE work_sessions SET ended_at=clock_timestamp()
          WHERE maintenance_ticket_id=$1 AND ended_at IS NULL RETURNING id`,[id],db);
        if(session)await audit(db,req.user.id,'stop','work_sessions',session.id,{ticket_id:id});
      }
    }
    return ticket;
  }));
});

api.post('/tickets/:id/work',write('manage_maintenance'),async (req,res)=>{
  const id=identifier.parse(req.params.id);
  const interval=workInterval.parse(req.body);
  if(interval.hourly_rate!==undefined&&!canWrite(req.user,'manage_settings')){
    throw new HttpError(403,'Sua conta não pode definir o valor por hora do chamado.');
  }
  result(res,await transaction(async db=>{
    const ticket=first(await rows('SELECT id,status,assigned_to FROM maintenance_tickets WHERE id=$1 FOR UPDATE',[id],db));
    if(ticket.status!=='Concluído')throw new HttpError(409,'Conclua o serviço antes de lançar as horas.');
    return recordServiceHours(db,ticket,req.user,interval);
  }));
});

api.patch('/tickets/:id/work',write('manage_settings'),async (req,res)=>{
  const id=identifier.parse(req.params.id);
  const {hourly_rate}=z.object({hourly_rate:money}).parse(req.body);
  await transaction(async db=>{
    first(await rows('SELECT id FROM maintenance_tickets WHERE id=$1 FOR UPDATE',[id],db));
    if(!await serviceHoursAvailable(db)) throw new HttpError(503,'Aplique a migração de horas de manutenção.');
    const sessions=await rows('SELECT id,hourly_rate FROM work_sessions WHERE maintenance_ticket_id=$1 FOR UPDATE',[id],db);
    if(!sessions.length)throw new HttpError(409,'Lance as horas do serviço antes de editar o valor por hora.');
    const changed=sessions.filter(session=>Number(session.hourly_rate)!==hourly_rate);
    if(!changed.length)return;
    await rows('UPDATE work_sessions SET hourly_rate=$2 WHERE maintenance_ticket_id=$1 AND hourly_rate<>$2',[id,hourly_rate],db);
    await audit(db,req.user.id,'update-service-rate','maintenance_tickets',id,{hourly_rate,previous:changed});
  });
  res.json({ok:true});
});

api.get('/work',async(req,res)=>{
  const today=localDate();
  const query=z.object({from:day.default(today.slice(0,8)+'01'),to:day.default(today),user_id:identifier.optional()}).parse(req.query);
  const all=req.query.period==='all';
  if(!all&&(query.from>query.to || Date.parse(query.to)-Date.parse(query.from)>366*86400000)) throw new HttpError(400,'Selecione um período de até um ano ou use Todos os meses.');
  const worker = isWorkOperator(req.user)?req.user.id:query.user_id;
  const [days,[active],workers,[settings]]=await Promise.all([
    workReport(all?null:query.from,all?null:query.to,worker),
    rows('SELECT * FROM work_sessions WHERE user_id=$1 AND ended_at IS NULL',[req.user.id]),
    rows("SELECT id,name,role FROM users WHERE role IN ('admin','caretaker','cleaner') AND ($1::uuid IS NULL OR id=$1) ORDER BY name",[isWorkOperator(req.user)?req.user.id:null]),
    rows('SELECT hourly_rate,rent_percent FROM work_settings')
  ]);
  res.json({days,active:active||null,workers,settings,today,serverTime:new Date().toISOString()});
});
const workMonth=z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/).refine(value=>!value.startsWith('0000'));
api.get('/work/rent',async(req,res)=>{
  const month=workMonth.parse(req.query.month??localDate().slice(0,7));
  const start=month+'-01';
  const end=new Date(start+'T00:00:00Z');
  end.setUTCMonth(end.getUTCMonth()+1,0);
  const employee=isWorkOperator(req.user)?req.user.id:null;
  const available=await workRentAvailable();
  const [workers,days,settlements]=await Promise.all([
    rows("SELECT id,name FROM users WHERE role='caretaker' AND ($1::uuid IS NULL OR id=$1) ORDER BY name",[employee]),
    workReport(start,end.toISOString().slice(0,10),employee),
    available?rows('SELECT user_id,settled_at FROM work_rent_settlements WHERE month=$1 AND ($2::uuid IS NULL OR user_id=$2)',[start,employee]):[]
  ]);
  const confirmed=new Map(settlements.map(item=>[item.user_id,item.settled_at]));
  const allocated=new Map();
  for(const day of days)allocated.set(day.user_id,(allocated.get(day.user_id)||0)+cents(day.rent));
  res.json({available,month,target:rentLimitCents/100,workers:workers.map(person=>{
    const amount=allocated.get(person.id)||0;
    const settledAt=confirmed.get(person.id)||null;
    return {...person,from_hours:amount/100,settled_at:settledAt,paid:Boolean(settledAt)||amount>=rentLimitCents,
      remaining:settledAt?0:Math.max(rentLimitCents-amount,0)/100};
  })});
});
api.post('/work/rent/settle',write('manage_settings'),async(req,res)=>{
  const {user_id,month}=z.object({user_id:identifier,month:workMonth}).parse(req.body);
  if(month>localDate().slice(0,7))throw new HttpError(400,'Selecione o mês do aluguel pago.');
  await transaction(async db=>{
    if(!await workRentAvailable(db))throw new HttpError(503,'Aplique a atualização do aluguel mensal no Neon.');
    first(await rows("SELECT id FROM users WHERE id=$1 AND role='caretaker' FOR NO KEY UPDATE",[user_id],db),'Zelador não encontrado.');
    const [entry]=await rows(`INSERT INTO work_rent_settlements(user_id,month,settled_by)
      VALUES($1,$2,$3) ON CONFLICT(user_id,month) DO NOTHING RETURNING settled_at`,[user_id,month+'-01',req.user.id],db);
    if(entry)await audit(db,req.user.id,'settle-rent','work_rent_settlements',user_id,{month,settled_at:entry.settled_at});
  });
  res.json({ok:true});
});
api.post('/work/start',workCheckpoint,async (req,res)=>{
  result(res,await transaction(async db=>{
    const session=await startWorkSession(db,req.user.id);
    if(!session) throw new HttpError(409,'Já existe uma sessão aberta.');
    return session;
  }));
});
api.post('/work/stop',workCheckpoint,async (req,res)=>{
  res.json(await transaction(async db=>{
    const entry=first(await rows('UPDATE work_sessions SET ended_at=clock_timestamp() WHERE user_id=$1 AND ended_at IS NULL RETURNING *',[req.user.id],db),'Nenhuma sessão em andamento.');
    await audit(db,req.user.id,'stop','work_sessions',entry.id);
    return entry;
  }));
});
api.patch('/work/sessions/:id',async(req,res)=>{
  const id=identifier.parse(req.params.id);
  const input=sessionCorrection.parse(req.body);
  res.json(await transaction(db=>correctWorkSession(db,req.user,id,input)));
});
const discountDetails=z.object({work_date:day,amount:money.refine(value=>value>0,'Informe um valor positivo.'),notes:optional()});
const discount=discountDetails.extend({user_id:identifier,reason:short()});
api.post('/work/advances',workCheckpoint,async(req,res)=>{
  const input=discountDetails.extend({id:identifier}).parse(req.body);
  const userId=req.user.id;
  if(input.work_date>localDate())throw new HttpError(400,'Informe a data em que o adiantamento foi recebido.');
  const entry=await transaction(async db=>{
    await rows('SELECT id FROM users WHERE id=$1 FOR NO KEY UPDATE',[userId],db);
    await ensureWorkDay(db,userId,input.work_date);
    const [advance]=await rows(`INSERT INTO work_discounts(id,user_id,work_date,amount,reason,notes,created_by)
      VALUES($1,$2,$3,$4,'Adiantamento',$5,$2) ON CONFLICT(id) DO NOTHING RETURNING *`,
    [input.id,userId,input.work_date,input.amount,input.notes],db);
    if(!advance){
      const [existing]=await rows(`SELECT * FROM work_discounts WHERE id=$1 AND user_id=$2 AND work_date=$3
        AND amount=$4 AND reason='Adiantamento' AND notes=$5 AND deleted_at IS NULL`,
      [input.id,userId,input.work_date,input.amount,input.notes],db);
      if(!existing)throw new HttpError(409,'Este lançamento já foi processado. Confira os adiantamentos do dia.');
      return existing;
    }
    await audit(db,userId,'create','work_discounts',advance.id,{next:advance});
    return advance;
  });
  result(res,entry);
});
api.get('/work/history',async(_req,res)=>{
  res.json(await rows(`SELECT a.id,a.entity,a.action,a.created_at,a.detail,actor.name AS autor,
    worker.id AS zelador_id,worker.name AS zelador,coalesce(ws.work_date,wd.work_date)::text AS work_date,wd.reason,wd.amount
    FROM activity_logs a JOIN users actor ON actor.id=a.actor_id
    LEFT JOIN work_sessions ws ON a.entity='work_sessions' AND ws.id=a.entity_id
    LEFT JOIN work_discounts wd ON a.entity='work_discounts' AND wd.id=a.entity_id
    JOIN users worker ON worker.id=coalesce(ws.user_id,wd.user_id)
    WHERE worker.role IN ('caretaker','cleaner') ORDER BY a.created_at DESC,a.id DESC`));
});
const persistDiscount=async(req,res)=>{
  const id=req.params.id?identifier.parse(req.params.id):null;
  const input=discount.parse(req.body);
  res.status(id?200:201).json(await transaction(async db=>{
    first(await rows("SELECT id FROM users WHERE role IN ('admin','caretaker','cleaner') AND id=$1 FOR NO KEY UPDATE",[input.user_id],db),'Profissional não encontrado.');
    const previous=id?first(await rows('SELECT amount,reason,notes,work_date,user_id FROM work_discounts WHERE id=$1 AND deleted_at IS NULL FOR UPDATE',[id],db)):null;
    await ensureWorkDay(db,input.user_id,input.work_date);
    const entry=await saveRecord(db,'work_discounts',{...input,...(id?{}:{created_by:req.user.id})},id);
    await audit(db,req.user.id,id?'update':'create','work_discounts',entry.id,{previous,next:input});
    return entry;
  }));
};
api.get('/discounts/closings',write('manage_settings'),async(_req,res)=>res.json(await discountClosings()));
api.post('/discounts/closings/:id',write('manage_settings'),async(req,res)=>{
  const id=identifier.parse(req.params.id);
  res.json(await transaction(db=>importClosingDiscounts(db,id,req.user.id)));
});
api.post('/discounts',persistDiscount);
api.patch('/discounts/:id',persistDiscount);
api.delete('/discounts/:id',async (req,res)=>{
  await transaction(async db=>{
    const [entry]=await rows('UPDATE work_discounts SET deleted_at=now() WHERE id=$1 AND deleted_at IS NULL RETURNING *',[identifier.parse(req.params.id)],db);
    if(!entry) throw new HttpError(404,'Desconto não encontrado.');
    await audit(db,req.user.id,'archive','work_discounts',entry.id,{amount:entry.amount,reason:entry.reason});
  });
  res.json({ok:true});
});

api.get('/settings',async (_req,res)=>{
  const [[contact],[pix],[work],users]=await Promise.all([rows('SELECT * FROM app_settings'),rows('SELECT * FROM pix_settings'),rows('SELECT * FROM work_settings'),
    rows(`SELECT u.id,u.name,u.email,u.role,ARRAY(SELECT permission FROM user_permissions WHERE user_id=u.id) AS permissions
      FROM users u WHERE u.role IN ('owner','caretaker','cleaner') ORDER BY u.name`)]);
  res.json({contact,pix,work,users});
});
api.put('/settings',write('manage_settings'),async(req,res)=>{
  const input=z.object({contact:z.object({caretaker_phone:portPhone,public_phone:portPhone,public_email:email}),pix:z.object({
    key:optional(140),key_type:optional(50),beneficiary:optional(140),bank:optional(140),instructions:optional()}),work:z.object({
    hourly_rate:money,rent_percent:money.max(100)})}).parse(req.body);
  await transaction(async db=>{
    for(const [key,table] of [['contact','app_settings'],['pix','pix_settings'],['work','work_settings']]) {
      const fields=Object.keys(input[key]);
      await rows(`UPDATE ${table} SET ${fields.map((field,i)=>field+'=$'+(i+1)).join(',')} WHERE id`,Object.values(input[key]),db);
    }
    await audit(db,req.user.id,'update','settings');
  });
  res.json({ok:true});
});
api.post('/accounts',write(),async(req,res)=>{
  const input=z.object({name:short(),email:z.email(),password:z.string(),role:z.enum(['owner','caretaker','cleaner']).default('owner')}).parse(req.body);
  if(input.role==='cleaner'&&!await workRentAvailable())throw new HttpError(503,'Aplique a atualização do perfil Limpeza no Neon.');
  const password_hash=await hashPassword(input.password);
  result(res,await transaction(async db=>{
    const user=await saveRecord(db,'users',{name:input.name,email:input.email.toLowerCase(),password_hash,role:input.role,must_change_password:true});
    await audit(db,req.user.id,'create-staff','users',user.id);
    return {id:user.id};
  }));
});
api.patch('/accounts/:id',write(),async(req,res)=>{
  const id=identifier.parse(req.params.id);
  const input=z.object({permissions:z.array(z.enum(['manage_settings','manage_rentals','manage_maintenance'])).max(3),password:z.string().optional()}).parse(req.body);
  const reset=input.password?await hashPassword(input.password):null;
  await transaction(async db=>{
    const target=first(await rows("SELECT role FROM users WHERE id=$1 AND role IN ('owner','caretaker','cleaner') FOR UPDATE",[id],db));
    await rows('DELETE FROM user_permissions WHERE user_id=$1',[id],db);
    for(const permission of new Set(target.role==='owner'?input.permissions:[])) await rows('INSERT INTO user_permissions VALUES($1,$2)',[id,permission],db);
    if(reset) {
      await rows('UPDATE users SET password_hash=$2,must_change_password=true WHERE id=$1',[id,reset],db);
      await rows('DELETE FROM sessions WHERE user_id=$1',[id],db);
    }
    await audit(db,req.user.id,'update-staff','users',id,{permissions:input.permissions,reset:Boolean(reset)});
  });
  res.json({ok:true});
});

api.get('/dashboard',async(_req,res)=>{
  const today=localDate(),from=today.slice(0,8)+'01';
  const [properties,units,residents,rent,requests,work,activity]=await Promise.all([
    rows(selectors.properties),rows(selectors.units),rows(selectors.residents),charges(),tickets(),
    workReport(shiftDays(today,-365),today),
    rows(`SELECT a.action,a.entity,a.created_at,u.name FROM activity_logs a JOIN users u ON u.id=a.actor_id ORDER BY created_at DESC LIMIT 20`)
  ]);
  res.json({properties,units,residents,rent,requests,work,activity,today,from});
});
api.use((_req,_res)=>{throw new HttpError(404,'Rota não encontrada.');});
api.use((error,_req,res,_next)=>{
  if (_req.loginReference) {
    const reason=error.reason || (error instanceof ZodError?'dados_invalidos':error.code||error.name);
    console.warn('Login Morgana',{reference:_req.loginReference,reason});
  }
  if(error instanceof ZodError) return res.status(400).json({error:error.issues.map(issue=>issue.path.length?issue.path.join('.')+': '+issue.message:issue.message).join(' ')});
  if(error.code==='LIMIT_FILE_SIZE') return res.status(413).json({error:'A fotografia deve ter até 4 MB.'});
  if(error.name==='MulterError') return res.status(400).json({error:'Envie uma fotografia por vez.'});
  if(error instanceof HttpError) return res.status(error.status).json({error:error.message});
  if(['23505','23P01'].includes(error.code)) return res.status(409).json({error:'Já existe um registro incompatível ou uma sessão aberta.'});
  if(['23503','23514','22003'].includes(error.code)) return res.status(400).json({error:'Revise os dados e os vínculos do registro.'});
  if(error.status===400||error.status===413) return res.status(error.status).json({error:'Requisição inválida ou acima do limite.'});
  console.error('Erro interno da API',{method:_req.method,route:_req.route?.path,code:error.code||error.name});
  res.status(503).json({error:'Serviço indisponível. Verifique a configuração do ambiente ou tente novamente.'});
});
