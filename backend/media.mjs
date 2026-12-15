import express from 'express';
import multer from 'multer';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { rows, transaction } from './db.mjs';
import { HttpError, identifier, canWrite, isProduction, isWorkOperator } from './security.mjs';
import { activeResident, audit, first } from './models.mjs';
import { storage } from './storage/provider.mjs';

const types = {
  property: ['property_photos','property_id','properties','manage_rentals'],
  listing: ['listing_photos','listing_id','listings','manage_rentals'],
  ticket: ['ticket_attachments','ticket_id','maintenance_tickets','manage_maintenance']
};
const upload = multer({storage:multer.memoryStorage(),limits:{fileSize:4*1024*1024,files:1,fields:1}});
export const media = express.Router();
function imageMime(bytes) {
  if (bytes.subarray(0,3).equals(Buffer.from([255,216,255]))) return 'image/jpeg';
  if (bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))) return 'image/png';
  if (bytes.toString('ascii',0,4)==='RIFF' && bytes.toString('ascii',8,12)==='WEBP') return 'image/webp';
  throw new HttpError(415,'Envie uma fotografia JPEG, PNG ou WebP.');
}
async function authorize(req, change = false) {
  const kind = z.enum(['property','listing','ticket']).parse(req.params.kind);
  const id = identifier.parse(req.params.id);
  const [table,fk,parent,permission] = types[kind];
  if (isWorkOperator(req.user) && kind!=='ticket') throw new HttpError(403,'Acesso restrito às fotos de manutenção.');
  if (req.user.role==='resident') {
    if (kind!=='ticket') throw new HttpError(404,'Registro não encontrado.');
    const resident = await activeResident(req.user.id);
    const ticket=first(await rows('SELECT id,closed_at FROM maintenance_tickets WHERE id=$1 AND resident_id=$2 AND unit_id=$3', [id,resident.id,resident.unit_id]));
    if (change && ticket.closed_at) throw new HttpError(409,'O chamado foi encerrado.');
  } else {
    if (change && !canWrite(req.user,permission)) throw new HttpError(403,'Sua conta não pode alterar fotografias.');
    first(await rows(`SELECT id FROM ${parent} WHERE id=$1`, [id]));
  }
  return {kind,id,table,fk};
}
media.get('/:kind/:id', async (req,res) => {
  const {kind,id,table,fk} = await authorize(req);
  res.json(await rows(`SELECT m.id,m.position,m.mime${kind==='ticket'?',x.phase':''}
    FROM media m JOIN ${table} x ON x.media_id=m.id WHERE x.${fk}=$1 ORDER BY m.position,m.id`,[id]));
});
media.post('/:kind/:id', async (req,res,next) => { req.mediaContext=await authorize(req,true); next(); }, upload.single('photo'), async (req,res) => {
  const {kind,id,table,fk} = req.mediaContext;
  if (!req.file) throw new HttpError(400,'Selecione uma fotografia.');
  const mime = imageMime(req.file.buffer);
  const phase = kind==='ticket' ? z.enum(['Solicitação','Antes','Depois']).parse(req.body.phase || 'Solicitação') : null;
  if (req.user.role==='resident' && phase!=='Solicitação') throw new HttpError(403,'Categoria de fotografia não autorizada.');
  const provider = storage(isProduction(req));
  const objectKey = randomUUID();
  await provider.put(objectKey,req.file.buffer,mime);
  try {
    const result = await transaction(async db => {
      const [record] = await rows('INSERT INTO media(object_key,mime,bytes,uploaded_by) VALUES($1,$2,$3,$4) RETURNING id', [objectKey,mime,req.file.size,req.user.id],db);
      await rows(`INSERT INTO ${table}(media_id,${fk}${phase?',phase':''}) VALUES($1,$2${phase?',$3':''})`, phase?[record.id,id,phase]:[record.id,id],db);
      await audit(db,req.user.id,'upload',table,id,{media_id:record.id,phase});
      return record;
    });
    res.status(201).json(result);
  } catch (error) {
    await provider.remove(objectKey).catch(() => console.error('Falha ao compensar gravação de mídia.'));
    throw error;
  }
});
media.get('/:kind/:id/:mediaId', async (req,res) => {
  const {id,table,fk} = await authorize(req);
  const data = first(await rows(`SELECT m.object_key,m.mime FROM media m JOIN ${table} x ON x.media_id=m.id
    WHERE x.${fk}=$1 AND m.id=$2`,[id,identifier.parse(req.params.mediaId)]));
  res.type(data.mime).send(await storage(isProduction(req)).get(data.object_key));
});
media.patch('/:kind/:id/:mediaId', async (req,res) => {
  const {id,table,fk} = await authorize(req,true);
  if (req.user.role==='resident') throw new HttpError(403,'Operação restrita à administração.');
  const {position} = z.object({position:z.number().int().min(0).max(1000)}).parse(req.body);
  const mediaId = identifier.parse(req.params.mediaId);
  await transaction(async db => {
    first(await rows(`UPDATE media m SET position=$3 FROM ${table} x WHERE x.media_id=m.id AND x.${fk}=$1 AND m.id=$2 RETURNING m.id`,[id,mediaId,position],db));
    await audit(db,req.user.id,'order-photo',table,id,{media_id:mediaId,position});
  });
  res.json({ok:true});
});
media.delete('/:kind/:id/:mediaId', async (req,res) => {
  const {id,kind,table,fk} = await authorize(req,true);
  if (kind==='ticket') throw new HttpError(403,'Fotografias de chamados fazem parte do histórico.');
  const mediaId=identifier.parse(req.params.mediaId);
  const provider=storage(isProduction(req));
  const key=await transaction(async db => {
    first(await rows(`DELETE FROM ${table} WHERE ${fk}=$1 AND media_id=$2 RETURNING media_id`,[id,mediaId],db));
    const [file]=await rows('DELETE FROM media WHERE id=$1 RETURNING object_key',[mediaId],db);
    await audit(db,req.user.id,'remove-photo',table,id,{media_id:mediaId});
    return file.object_key;
  });
  await provider.remove(key).catch(() => console.error('Objeto privado órfão a reconciliar:',key));
  res.json({ok:true});
});
export async function readPublicPhoto(req,res) {
  const data=first(await rows(`SELECT m.object_key,m.mime FROM media m JOIN listing_photos x ON x.media_id=m.id
    JOIN listings l ON l.id=x.listing_id JOIN units u ON u.id=l.unit_id JOIN properties p ON p.id=u.property_id
    WHERE m.id=$1 AND l.published AND p.active AND u.status='Disponível'`,[identifier.parse(req.params.id)]));
  res.type(data.mime).send(await storage(isProduction(req)).get(data.object_key));
}
