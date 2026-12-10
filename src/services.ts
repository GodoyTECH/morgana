import { apiUrl } from './app-profile';

export async function api<T = unknown>(path: string, method = 'GET', data?: unknown): Promise<T> {
  const multipart = data instanceof FormData;
  const response = await fetch(apiUrl(path), {
    method, credentials:'same-origin',
    headers: method==='GET' || multipart ? {} : {'Content-Type':'application/json'},
    body: method==='GET' ? undefined : multipart ? data : JSON.stringify(data ?? {}),
  });
  if(!response.ok) {
    const error = await response.json().catch(()=>({}));
    const message=error.error || 'Não foi possível concluir sua solicitação.';
    const reference=response.headers.get('X-Morgana-Login-Reference');
    throw new Error(reference?message+' Referência: '+reference:message);
  }
  return response.json() as Promise<T>;
}
export const brl = (value: unknown) => Number(value||0).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
export const dateLabel = (value: string) => value ? new Date(value.length===10?value+'T12:00:00-03:00':value).toLocaleDateString('pt-BR',{timeZone:'America/Sao_Paulo'}) : '—';
export const hour = (value: string) => value ? new Date(value).toLocaleTimeString('pt-BR',{timeZone:'America/Sao_Paulo',hour:'2-digit',minute:'2-digit'}) : '—';
export const dayKey = (date=new Date()) => new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).format(date);
export const localClock = (value:string|Date) => new Intl.DateTimeFormat('sv-SE',{
  timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit'
}).format(new Date(value)).replace(' ','T');
export const addDays = (date: string, days: number) => new Date(Date.parse(date+'T00:00:00Z') + days*86400000).toISOString().slice(0,10);
export const initials = (name: string) => name.trim().split(/\s+/).slice(0,2).map(item=>item[0]?.toUpperCase()).join('');
export const periodLabel = (date: string) => date ? new Date(date.slice(0,7)+'-05T12:00:00Z').toLocaleDateString('pt-BR',{month:'long',year:'numeric',timeZone:'America/Sao_Paulo'}) : '';
export function duration(value: number) {
  const seconds = Math.max(0,Math.floor(value));
  return [Math.floor(seconds/3600),Math.floor(seconds/60)%60,seconds%60].map(part=>String(part).padStart(2,'0')).join(':');
}
export function wa(phone: string, message: string) {
  const digits=phone.replace(/\D/g,'');
  return digits ? 'https://wa.me/'+digits+'?text='+encodeURIComponent(message) : '';
}
export async function copy(text: string) { await navigator.clipboard.writeText(text); }
export function csv(name: string, rows: unknown[][]) {
  const encode=(value: unknown)=>{
    const text=String(value??'');
    const safe=/^[\s]*[=+\-@]/.test(text) && typeof value!=='number' ? "'"+text : text;
    return '"'+safe.replaceAll('"','""')+'"';
  };
  const url=URL.createObjectURL(new Blob(['\ufeff'+rows.map(row=>row.map(encode).join(';')).join('\r\n')],{type:'text/csv;charset=utf-8'}));
  const link=document.createElement('a');
  link.href=url; link.download=name+'.csv'; link.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
