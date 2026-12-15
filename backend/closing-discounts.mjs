import { createHash } from 'node:crypto';
import { z } from 'zod';
import { rows } from './db.mjs';
import { audit, day, first, localDate, money, optional } from './models.mjs';
import { HttpError } from './security.mjs';
import { ensureWorkDay } from './work-hours.mjs';

const closingDetails=z.object({
  inicio:day, fim:day,
  adiantamentos:z.array(z.object({valor:money.refine(value=>value>0),descricao:optional()})).min(1)
});

export async function discountClosings() {
  const entries=await rows(`SELECT a.id,u.name,a.detail FROM activity_logs a
    JOIN users u ON u.id=a.entity_id
    WHERE a.entity='work_days' AND a.action='work-period-close' AND u.role IN ('caretaker','cleaner')
    ORDER BY a.detail->>'fim' DESC,a.created_at DESC`);
  return entries.flatMap(entry=>{
    const parsed=closingDetails.safeParse(entry.detail);
    if(!parsed.success||parsed.data.inicio>parsed.data.fim||parsed.data.fim>localDate())return [];
    const {inicio,fim,adiantamentos}=parsed.data;
    const total=adiantamentos.reduce((sum,item)=>sum+Math.round(item.valor*100),0)/100;
    return [{id:entry.id,name:entry.name,inicio,fim,total}];
  });
}

export async function importClosingDiscounts(db,id,actorId) {
  const receipt=first(await rows(`SELECT a.entity_id,a.detail FROM activity_logs a JOIN users u ON u.id=a.entity_id
    WHERE a.id=$1 AND a.entity='work_days' AND a.action='work-period-close' AND u.role IN ('caretaker','cleaner')
    FOR UPDATE OF a`,[id],db),'Fechamento não encontrado.');
  const {inicio,fim,adiantamentos}=closingDetails.parse(receipt.detail);
  if(inicio>fim||fim>localDate())throw new HttpError(400,'O período do fechamento é inválido.');
  const worker=receipt.entity_id;
  await rows('SELECT id FROM users WHERE id=$1 FOR NO KEY UPDATE',[worker],db);
  const [conflictingReceipt]=await rows(`SELECT id FROM activity_logs
    WHERE entity='work_days' AND action='work-period-close' AND entity_id=$1
      AND detail->>'fim'=$2 AND detail->>'inicio'<>$3 LIMIT 1`,[worker,fim,inicio],db);
  if(conflictingReceipt)throw new HttpError(409,'Há dois fechamentos diferentes com a mesma data final. Confira os descontos desse período.');
  // Match the IDs used by the Neon import so either entry point can be retried.
  const entries=adiantamentos.map((item,index)=>({
    ...item,id:createHash('md5').update('morgana-descontos-'+fim+':'+worker+':'+(index+1)).digest('hex')
  }));
  const ids=entries.map(item=>item.id);
  const existing=await rows('SELECT id,user_id,work_date::text,amount,deleted_at FROM work_discounts WHERE id=ANY($1::uuid[]) FOR UPDATE',[ids],db);
  const saved=new Map(existing.map(item=>[item.id.replaceAll('-',''),item]));
  for(const item of entries){
    const previous=saved.get(item.id);
    if(previous&&(previous.user_id!==worker||previous.work_date!==fim||Number(previous.amount)!==item.valor||previous.deleted_at)){
      throw new HttpError(409,'Um desconto deste fechamento foi alterado ou excluído. Confira os lançamentos antes de importar.');
    }
  }
  const pending=entries.filter(item=>!saved.has(item.id));
  if(!pending.length)return {imported:0};
  const [possibleDuplicate]=await rows(`SELECT amount FROM work_discounts
    WHERE user_id=$1 AND work_date BETWEEN $2 AND $3 AND amount=ANY($4::numeric[])
      AND deleted_at IS NULL AND NOT (id=ANY($5::uuid[])) LIMIT 1`,
  [worker,inicio,fim,pending.map(item=>item.valor),ids],db);
  if(possibleDuplicate)throw new HttpError(409,
    'Já existe um desconto de R$ '+Number(possibleDuplicate.amount).toFixed(2).replace('.',',')+' neste período. Confira se ele pertence a este fechamento.');
  await ensureWorkDay(db,worker,fim);
  for(const item of pending){
    const [next]=await rows(`INSERT INTO work_discounts(id,user_id,work_date,amount,reason,notes,created_by)
      VALUES($1,$2,$3,$4,'Adiantamento',$5,$6) RETURNING *`,
    [item.id,worker,fim,item.valor,'Fechamento de '+inicio+' a '+fim+'. '+item.descricao,actorId],db);
    await audit(db,actorId,'create','work_discounts',next.id,{next});
  }
  return {imported:pending.length};
}
