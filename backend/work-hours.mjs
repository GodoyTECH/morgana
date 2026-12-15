import { z } from 'zod';
import { rows } from './db.mjs';
import { HttpError, canTrackWork, canWrite, isWorkOperator } from './security.mjs';
import { audit, localDate, money, serviceHoursAvailable } from './models.mjs';

const localTimestamp = z.iso.datetime({local:true}).refine(
  value => /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(value),
  'Informe a data e o horário de Brasília.'
);
export const workInterval = z.object({start:localTimestamp,end:localTimestamp,hourly_rate:money.optional()});
export const sessionCorrection = workInterval.required();

async function lockWorkerSchedule(db,user) {
  await rows('SELECT id FROM users WHERE id=$1 FOR NO KEY UPDATE',[user],db);
}

async function parseWorkPeriod(db,interval) {
  const [period]=await rows(`SELECT $1::timestamp AT TIME ZONE 'America/Sao_Paulo' AS started_at,
    $2::timestamp AT TIME ZONE 'America/Sao_Paulo' AS ended_at, clock_timestamp() AS current_time`,[interval.start,interval.end],db);
  if(period.started_at>=period.ended_at || period.ended_at>period.current_time) {
    throw new HttpError(400,'Informe o início e o fim em ordem, sem horários no futuro.');
  }
  return period;
}

export async function ensureWorkDay(db,user,date) {
  await rows(`INSERT INTO work_days(user_id,work_date,rent_percent)
    SELECT $1,$2,CASE WHEN u.role='cleaner' THEN 0 ELSE w.rent_percent END
    FROM work_settings w JOIN users u ON u.id=$1 ON CONFLICT DO NOTHING`,[user,date],db);
}

export async function startWorkSession(db,user,ticketId) {
  await lockWorkerSchedule(db,user);
  const [time] = await rows('SELECT clock_timestamp() AS started_at',[],db);
  const date=localDate(time.started_at);
  await ensureWorkDay(db,user,date);
  const ticketColumn=ticketId?',maintenance_ticket_id':'';
  const ticketValue=ticketId?',$4':'';
  const [session]=await rows(`INSERT INTO work_sessions(user_id,work_date,started_at,hourly_rate${ticketColumn})
    SELECT $1,$2,$3,hourly_rate${ticketValue} FROM work_settings
    ON CONFLICT (user_id) WHERE ended_at IS NULL DO NOTHING RETURNING *`,
  ticketId?[user,date,time.started_at,ticketId]:[user,date,time.started_at],db);
  if(session)await audit(db,user,'start','work_sessions',session.id,ticketId?{ticket_id:ticketId}:{});
  return session;
}

export async function recordServiceHours(db,ticket,actor,interval) {
  if (!(await serviceHoursAvailable(db))) {
    throw new HttpError(503,'Aplique a migração de horas de manutenção para lançar o serviço.');
  }
  const worker = ticket.assigned_to || actor.id;
  if (isWorkOperator(actor) && worker!==actor.id) {
    throw new HttpError(403,'Somente o responsável ou a gestão pode lançar as horas deste serviço.');
  }
  const [workerAccount]=await rows('SELECT role FROM users WHERE id=$1',[worker],db);
  if(!workerAccount || !canTrackWork(workerAccount)) {
    throw new HttpError(409,'O responsável pelo atendimento precisa ter acesso ao cronômetro.');
  }
  await lockWorkerSchedule(db,worker);
  const period=await parseWorkPeriod(db,interval);
  const [existing]=await rows('SELECT id FROM work_sessions WHERE maintenance_ticket_id=$1 LIMIT 1',[ticket.id],db);
  if (existing) throw new HttpError(409,'As horas deste serviço já foram lançadas.');
  const date=localDate(period.started_at);
  await ensureWorkDay(db,worker,date);
  const [session] = await rows(`INSERT INTO work_sessions(user_id,work_date,started_at,ended_at,hourly_rate,maintenance_ticket_id)
    SELECT $1,$2,$3,$4,coalesce($6::numeric,hourly_rate),$5 FROM work_settings
    RETURNING id`,
  [worker,date,period.started_at,period.ended_at,ticket.id,interval.hourly_rate??null],db);
  await audit(db,actor.id,'record-service','work_sessions',session.id,{ticket_id:ticket.id,hourly_rate:interval.hourly_rate});
  return session;
}

export async function correctWorkSession(db,actor,id,input) {
  const canManage=canWrite(actor,'manage_settings');
  if(!canManage&&!isWorkOperator(actor))throw new HttpError(403,'Sua conta não pode editar sessões.');
  const [target]=await rows('SELECT user_id FROM work_sessions WHERE id=$1 AND ($2::uuid IS NULL OR user_id=$2)',[
    id,canManage?null:actor.id
  ],db);
  if(!target)throw new HttpError(404,'Sessão não encontrada.');
  const user=target.user_id;
  await lockWorkerSchedule(db,user);
  const [previous]=await rows('SELECT * FROM work_sessions WHERE id=$1 AND user_id=$2 FOR UPDATE',[id,user],db);
  if(!previous)throw new HttpError(404,'Sessão não encontrada.');
  if(!previous.ended_at)throw new HttpError(409,'Finalize a sessão antes de editar as horas.');
  const period=await parseWorkPeriod(db,input);
  const changedStart=Math.floor(previous.started_at.getTime()/1000)!==Math.floor(period.started_at.getTime()/1000);
  const changedEnd=Math.floor(previous.ended_at.getTime()/1000)!==Math.floor(period.ended_at.getTime()/1000);
  if(!changedStart&&!changedEnd&&Number(previous.hourly_rate)===input.hourly_rate)return previous;
  const start=changedStart?period.started_at:previous.started_at;
  const end=changedEnd?period.ended_at:previous.ended_at;
  const date=localDate(start);
  if((changedStart||changedEnd)&&!previous.maintenance_ticket_id){
    const hasMaintenance=await serviceHoursAvailable(db);
    const [overlap]=await rows(`SELECT id FROM work_sessions
      WHERE user_id=$1 AND id<>$2 AND started_at<$4 AND (ended_at IS NULL OR ended_at>$3)
      ${hasMaintenance?'AND (maintenance_ticket_id IS NULL OR ended_at IS NULL)':''} LIMIT 1`,[user,id,start,end],db);
    if(overlap)throw new HttpError(409,'Já existe outra sessão do cronômetro nesse horário.');
  }
  await rows(`INSERT INTO work_days(user_id,work_date,rent_percent)
    SELECT user_id,$3,rent_percent FROM work_days WHERE user_id=$1 AND work_date=$2
    ON CONFLICT DO NOTHING`,[user,previous.work_date,date],db);
  const [next]=await rows(`UPDATE work_sessions SET work_date=$2,started_at=$3,ended_at=$4,hourly_rate=$5
    WHERE id=$1 RETURNING *`,[id,date,start,end,input.hourly_rate],db);
  await audit(db,actor.id,'correct-work-session','work_sessions',id,{previous,next});
  return next;
}
