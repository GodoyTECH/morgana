import { z } from 'zod';
import { rows } from './db.mjs';
import { HttpError, canTrackWork } from './security.mjs';
import { audit, localDate, money, serviceHoursAvailable } from './models.mjs';

const localTimestamp = z.iso.datetime({local:true}).refine(
  value => /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(value),
  'Informe a data e o horário de Brasília.'
);
export const workInterval = z.object({start:localTimestamp,end:localTimestamp,hourly_rate:money.optional()});

export async function ensureWorkDay(db,user,date) {
  await rows(`INSERT INTO work_days(user_id,work_date,rent_percent)
    SELECT $1,$2,rent_percent FROM work_settings ON CONFLICT DO NOTHING`,[user,date],db);
}

export async function startWorkSession(db,user,ticketId) {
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
  if (actor.role==='caretaker' && worker!==actor.id) {
    throw new HttpError(403,'Somente o responsável ou a gestão pode lançar as horas deste serviço.');
  }
  const [workerAccount]=await rows('SELECT role FROM users WHERE id=$1',[worker],db);
  if(!workerAccount || !canTrackWork(workerAccount)) {
    throw new HttpError(409,'O responsável pelo atendimento precisa ter acesso ao cronômetro.');
  }
  const [period] = await rows(`SELECT $1::timestamp AT TIME ZONE 'America/Sao_Paulo' AS started_at,
    $2::timestamp AT TIME ZONE 'America/Sao_Paulo' AS ended_at, clock_timestamp() AS current_time`,[interval.start,interval.end],db);
  if (period.started_at>=period.ended_at || period.ended_at>period.current_time) {
    throw new HttpError(400,'Informe o início e o fim do serviço em ordem, sem horários no futuro.');
  }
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
