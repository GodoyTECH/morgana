import type { RecordData } from './ui';

export const total = (list:RecordData[],key:string) => list.reduce((sum,row) => sum+Number(row[key]||0),0);

const cents=(value:unknown)=>Math.round(Number(value||0)*100);

export function workTotals(days:RecordData[]) {
  const sessions = days.flatMap(day => (day.sessions||[]) as RecordData[]);
  const seconds = total(days,'seconds');
  const maintenanceSeconds = total(sessions.filter(session => session.maintenance_ticket_id),'seconds');
  const rentBases=new Map<string,{gross:number;percent:number;worker:string}>();
  const personalBalances=new Map<string,number>();
  let gross=0,deductions=0,rent=0,personal=0,debt=0;
  for(const day of days){
    const dayGross=cents(day.gross),dayDiscounts=cents(day.deductions);
    gross+=dayGross;
    deductions+=dayDiscounts;
    if(day.rent_percent==null){
      rent+=cents(day.rent);
      personal+=cents(day.personal);
      debt+=cents(day.debt);
      continue;
    }
    const worker=String(day.user_id);
    const percent=Number(day.rent_percent);
    const key=worker+'|'+percent;
    const base=rentBases.get(key)||{gross:0,percent,worker};
    base.gross+=dayGross;
    rentBases.set(key,base);
    personalBalances.set(worker,(personalBalances.get(worker)||0)+dayGross-dayDiscounts);
  }
  for(const {gross,percent,worker} of rentBases.values()){
    const rentShare=Math.round(gross*percent/100);
    rent+=rentShare;
    personalBalances.set(worker,(personalBalances.get(worker)||0)-rentShare);
  }
  for(const balance of personalBalances.values()){
    personal+=balance;
    debt+=Math.max(-balance,0);
  }
  return {
    seconds,
    maintenanceSeconds,
    clockSeconds:seconds-maintenanceSeconds,
    active:sessions.filter(session => !session.ended_at).length,
    sessions:sessions.filter(session => session.ended_at).length,
    gross:gross/100,
    deductions:deductions/100,
    net:(gross-deductions)/100,
    rent:rent/100,
    personal:personal/100,
    debt:debt/100
  };
}
