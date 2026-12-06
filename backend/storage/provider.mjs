import { mkdir, readFile, writeFile, unlink } from 'node:fs/promises';
import { resolve } from 'node:path';
import { HttpError } from '../security.mjs';

export class StorageProvider {
  async put(_key, _buffer, _mime) { throw new Error('StorageProvider.put'); }
  async get(_key) { throw new Error('StorageProvider.get'); }
  async remove(_key) { throw new Error('StorageProvider.remove'); }
}
class LocalStorage extends StorageProvider {
  #directory = resolve(process.env.LOCAL_STORAGE_DIR);
  async put(key, buffer) {
    await mkdir(this.#directory,{recursive:true,mode:0o700});
    await writeFile(resolve(this.#directory,key),buffer,{flag:'wx',mode:0o600});
  }
  get(key) { return readFile(resolve(this.#directory,key)); }
  remove(key) { return unlink(resolve(this.#directory,key)); }
}
class SupabaseStorage extends StorageProvider {
  async request(method, key, bytes, mime) {
    const base = new URL(process.env.SUPABASE_URL);
    if (base.protocol !== 'https:') throw new Error('SUPABASE_URL deve usar HTTPS.');
    const bucket = encodeURIComponent(process.env.SUPABASE_BUCKET);
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    const prefix = method === 'GET' ? 'authenticated/' : '';
    const result = await fetch(new URL('/storage/v1/object/' + prefix + bucket + '/' + encodeURIComponent(key),base),{
      method,headers:{Authorization:'Bearer ' + serviceKey,apikey:serviceKey,...(mime && {'Content-Type':mime})},
      body:bytes,redirect:'error',signal:AbortSignal.timeout(10000)
    });
    if (!result.ok) throw new HttpError(502,'O serviço de fotografias não respondeu como esperado.');
    if (method === 'GET') return Buffer.from(await result.arrayBuffer());
  }
  put(key,buffer,mime) { return this.request('POST',key,buffer,mime); }
  get(key) { return this.request('GET',key); }
  remove(key) { return this.request('DELETE',key); }
}
export function storage(production = process.env.NODE_ENV === 'production') {
  if (process.env.SUPABASE_URL && process.env.SUPABASE_BUCKET && process.env.SUPABASE_SERVICE_ROLE_KEY) return new SupabaseStorage();
  if (!production && process.env.LOCAL_STORAGE_DIR) return new LocalStorage();
  throw new HttpError(503,'O armazenamento de fotografias precisa ser configurado.');
}
