import { z } from 'zod';
import { rows } from './db.mjs';
import { HttpError, identifier } from './security.mjs';

export const unitStates = ['Disponível','Reservada','Ocupada','Em manutenção','Inativa'];
export const ticketStates = ['Aberto','Em análise','Aguardando atendimento','Em andamento','Aguardando material','Concluído','Cancelado'];
export const categories = ['Elétrica','Hidráulica','Chuveiro','Encanamento','Vazamento','Tomada','Iluminação','Portas e fechaduras','Estrutura','Limpeza','Outros'];
export const day = z.iso.date();
export const dueDay = z.number().int().min(1).max(31);
export const short = (maximum = 140) => z.string().trim().min(1,'Campo obrigatório.').max(maximum);
export const optional = (maximum = 2000) => z.string().trim().max(maximum).default('');
export const money = z.number().min(0).max(9999999999.99).refine(value => Math.abs(value * 100 - Math.round(value * 100)) < 0.0001, 'Use até duas casas decimais.');
export const phone = z.string().trim().regex(/^\+?[\d ()-]{8,24}$/, 'Informe um telefone válido.');
export const email = z.email().max(254).or(z.literal(''));
export const schemas = {
  properties: z.object({name:short(),street:short(),number:optional(20),complement:optional(80),district:short(),city:short(),state:short(2),postal_code:optional(12),description:optional(),features:optional(),notes:optional(),active:z.boolean().default(true)}),
  units: z.object({property_id:identifier,name:short(),description:optional(),features:optional(),rooms:z.number().int().min(1).max(100),bathroom:z.boolean(),kitchen:z.boolean(),furnished:z.boolean(),rent:money,fees:money,due_day:dueDay,status:z.enum(unitStates)}),
  residents: z.object({name:short(),phone,email:email.default(''),notes:optional(),active:z.boolean().default(true)}),
  listings: z.object({unit_id:identifier,title:short(),description:short(3000),price:money.nullable(),published:z.boolean(),show_district:z.boolean()})
};
export const selectors = {
  properties:'SELECT p.*, (SELECT count(*)::int FROM units WHERE property_id=p.id) AS unit_count FROM properties p ORDER BY name',
  units:'SELECT u.*,p.name AS property_name FROM units u JOIN properties p ON p.id=u.property_id ORDER BY p.name,u.name',
  residents:'SELECT r.*,u.name AS unit_name,p.name AS property_name FROM residents r LEFT JOIN leases l ON l.resident_id=r.id AND l.ended_on IS NULL LEFT JOIN units u ON u.id=l.unit_id LEFT JOIN properties p ON p.id=u.property_id ORDER BY r.name',
  listings:'SELECT l.*,u.name AS unit_name,u.status,p.name AS property_name FROM listings l JOIN units u ON u.id=l.unit_id JOIN properties p ON p.id=u.property_id ORDER BY l.title'
};
export function first(items, message = 'Registro não encontrado.') {
  if (!items.length) throw new HttpError(404, message);
  return items[0];
}
export async function audit(db, actor, action, entity, id = null, detail = {}) {
  await rows('INSERT INTO activity_logs(actor_id,action,entity,entity_id,detail) VALUES($1,$2,$3,$4,$5)', [actor,action,entity,id,detail], db);
}
export async function saveRecord(db, table, value, id) {
  // All tables and keys come from server-defined schemas.
  const keys = Object.keys(value);
  const values = Object.values(value);
  if (id) return first(await rows(`UPDATE ${table} SET ${keys.map((key,i) => `${key}=$${i+1}`).join(',')}
    WHERE id=$${keys.length+1} RETURNING *`, [...values,id], db));
  return first(await rows(`INSERT INTO ${table}(${keys.join(',')}) VALUES(${keys.map((_,i) => '$' + (i+1)).join(',')}) RETURNING *`, values, db));
}
export const localDate = (date = new Date()) => new Intl.DateTimeFormat('sv-SE', { timeZone:'America/Sao_Paulo', year:'numeric', month:'2-digit', day:'2-digit' }).format(date);
export const shiftDays = (date, days) => new Date(Date.parse(date + 'T00:00:00Z') + days * 86400000).toISOString().slice(0,10);
export const cents = value => Math.round(Number(value) * 100);
export function chargeStatus(charge, today = localDate()) {
  const balance = cents(charge.total) - cents(charge.paid);
  if (balance <= 0) return 'Pago';
  if (cents(charge.paid) > 0) return 'Parcialmente pago';
  if (charge.due_on < today) return 'Vencido';
  if (charge.due_on === today) return 'Vence hoje';
  if (charge.due_on <= shiftDays(today, 5)) return 'Próximo do vencimento';
  return 'Pendente';
}
export async function charges(residentId = null, unitId = null, dueRange = {}) {
  const result = await rows(`SELECT c.id,c.lease_id,c.month::text,c.base,c.fees,c.discount,c.notes,c.due_on::text,
    (c.base+c.fees-c.discount)::text AS total, r.id AS resident_id,r.name AS resident_name,
    u.name AS unit_name,u.id AS unit_id,p.name AS property_name,p.id AS property_id,
    COALESCE(SUM(pay.amount),0)::text AS paid,MAX(pay.paid_on)::text AS paid_on
    FROM rental_charges c JOIN leases l ON l.id=c.lease_id JOIN residents r ON r.id=l.resident_id
    JOIN units u ON u.id=l.unit_id JOIN properties p ON p.id=u.property_id
    LEFT JOIN rental_payments pay ON pay.charge_id=c.id
    WHERE ($1::uuid IS NULL OR r.id=$1) AND ($2::uuid IS NULL OR u.id=$2)
    AND ($3::date IS NULL OR c.due_on >= $3) AND ($4::date IS NULL OR c.due_on <= $4)
    GROUP BY c.id,r.id,u.id,p.id ORDER BY c.due_on DESC,r.name`, [residentId,unitId,dueRange.from??null,dueRange.to??null]);
  return result.map(charge => ({...charge,status:chargeStatus(charge),balance:(cents(charge.total)-cents(charge.paid))/100}));
}
export async function activeResident(userId) {
  return first(await rows(`SELECT r.id,r.name,r.phone,r.email,u.name AS unit_name,u.id AS unit_id,p.name AS property_name,
    p.street,p.number,p.complement,p.district,p.city,p.state,p.postal_code,l.rent,l.due_day,l.started_on::text
    FROM residents r JOIN leases l ON l.resident_id=r.id JOIN units u ON u.id=l.unit_id
    JOIN properties p ON p.id=u.property_id WHERE r.user_id=$1 AND r.active AND l.ended_on IS NULL AND l.started_on<=$2`, [userId,localDate()]),
  'Não há locação ativa para esta conta.');
}
export async function tickets(residentId = null, unitId = null, ticketId = null, db) {
  return rows(`SELECT t.*, 'MK-' || lpad(t.number::text,greatest(6,length(t.number::text)),'0') AS protocol,
     coalesce(t.reported_resident_name,r.name) AS resident_name,coalesce(t.reported_phone,r.phone) AS phone,
     p.id AS property_id,coalesce(t.reported_property_name,p.name) AS property_name,
     coalesce(t.reported_unit_name,u.name) AS unit_name,
     coalesce(t.reported_address,concat_ws(', ',p.street,nullif(p.number,''),nullif(p.complement,''),p.district,p.city,p.state,nullif(p.postal_code,''))) AS address,
     a.name AS assignee
     FROM maintenance_tickets t JOIN residents r ON r.id=t.resident_id JOIN units u ON u.id=t.unit_id
     JOIN properties p ON p.id=u.property_id LEFT JOIN users a ON a.id=t.assigned_to
     WHERE ($1::uuid IS NULL OR t.resident_id=$1) AND ($2::uuid IS NULL OR t.unit_id=$2)
     AND ($3::uuid IS NULL OR t.id=$3) ORDER BY t.created_at DESC`, [residentId,unitId,ticketId], db);
}
export async function publicListings() {
  return rows(`SELECT l.id,l.title,l.description,CASE WHEN l.show_district THEN p.district ELSE '' END AS district,
    p.city,p.state,COALESCE(l.price,u.rent) AS rent,u.rooms,u.bathroom,u.kitchen,u.furnished,u.features,
    ARRAY(SELECT '/api/public/photos/' || lp.media_id FROM listing_photos lp JOIN media m ON m.id=lp.media_id
      WHERE lp.listing_id=l.id ORDER BY m.position,m.id) AS photos
    FROM listings l JOIN units u ON u.id=l.unit_id JOIN properties p ON p.id=u.property_id
    WHERE l.published AND p.active AND u.status='Disponível' ORDER BY l.title`);
}
export async function serviceHoursAvailable(db) {
  const [schema] = await rows("SELECT to_regclass('work_session_hours') IS NOT NULL AS available", [], db);
  return schema.available;
}
export const rentLimitCents=110000;
export async function workRentAvailable(db) {
  const [schema]=await rows("SELECT to_regclass('work_rent_settlements') IS NOT NULL AS available",[],db);
  return schema.available;
}

export async function workReport(from, to, userId = null) {
  const args = [from?from.slice(0,7)+'-01':'-infinity',to??'infinity',userId];
  const [hasServiceHours,hasRentSettlements]=await Promise.all([serviceHoursAvailable(),workRentAvailable()]);
  const sessionSource=hasServiceHours?'work_session_hours':'work_sessions';
  const days=await rows(`SELECT d.work_date::text,d.user_id,d.rent_percent,u.name,u.role,
    ${hasRentSettlements?'rs.settled_at':'NULL::timestamptz AS settled_at'},
    COALESCE((SELECT jsonb_agg(to_jsonb(s) ORDER BY s.started_at) FROM ${sessionSource} s WHERE s.user_id=d.user_id AND s.work_date=d.work_date),'[]') AS sessions,
    COALESCE((SELECT jsonb_agg(to_jsonb(x) ORDER BY x.created_at) FROM work_discounts x WHERE x.user_id=d.user_id AND x.work_date=d.work_date AND x.deleted_at IS NULL),'[]') AS discounts
    FROM work_days d JOIN users u ON u.id=d.user_id
    ${hasRentSettlements?"LEFT JOIN work_rent_settlements rs ON rs.user_id=d.user_id AND rs.month=date_trunc('month',d.work_date)::date":''}
    WHERE d.work_date BETWEEN $1 AND $2 AND ($3::uuid IS NULL OR d.user_id=$3)
    ORDER BY d.work_date,u.name`,args);
  const months=new Map();
  const result=days.map(item => {
    const sessions = item.sessions.map(session => {
      const elapsed = session.ended_at ? Math.max(0,Math.floor((Date.parse(session.ended_at) - Date.parse(session.started_at))/1000)) : 0;
      const seconds = Number(session.counted_seconds ?? elapsed);
      return {...session,seconds,covered_seconds:Math.max(0,elapsed-seconds),gross:Math.round(seconds * cents(session.hourly_rate) / 3600) / 100};
    });
    const gross = sessions.reduce((sum,s) => sum + cents(s.gross),0);
    const deductions = item.discounts.reduce((sum,x) => sum + cents(x.amount),0);
    const net = gross - deductions;
    const percent=item.role==='cleaner'?0:cents(item.rent_percent);
    const key=item.user_id+'|'+item.work_date.slice(0,7);
    const month=months.get(key)||{rent:0,bases:new Map()};
    const cutoff=item.settled_at?.getTime()??Infinity;
    const eligible=item.role==='caretaker'&&item.settled_at
      ?sessions.filter(session=>session.ended_at&&Date.parse(session.ended_at)<=cutoff&&
        Date.parse(session.recorded_at??session.ended_at)<=cutoff).reduce((sum,session)=>sum+cents(session.gross),0)
      :gross;
    const previousBase=month.bases.get(percent)||0;
    const nextBase=previousBase+eligible;
    month.bases.set(percent,nextBase);
    const share=Math.round(nextBase*percent/10000)-Math.round(previousBase*percent/10000);
    const rent=item.role==='caretaker'?Math.min(share,rentLimitCents-month.rent):share;
    month.rent+=rent;
    months.set(key,month);
    const personal = net - rent;
    return {...item,sessions,seconds:sessions.reduce((sum,s) => sum+s.seconds,0),gross:gross/100, deductions:deductions/100,
      net:net/100, rent:rent/100, personal:personal/100, debt:Math.max(-personal,0)/100};
  });
  return result.filter(day=>!from||day.work_date>=from)
    .sort((left,right)=>right.work_date.localeCompare(left.work_date)||left.name.localeCompare(right.name));
}
