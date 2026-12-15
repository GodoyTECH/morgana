import type { RecordData } from './ui';

export const total=(list:RecordData[],key:string)=>list.reduce((sum,row)=>sum+Number(row[key]||0),0);

const cents=(value:unknown)=>Math.round(Number(value||0)*100);

export function workTotals(days:RecordData[]) {
  const sessions=days.flatMap(day=>(day.sessions||[]) as RecordData[]);
  const seconds=total(days,'seconds');
  const maintenanceSeconds=total(sessions.filter(session=>session.maintenance_ticket_id),'seconds');
  const personalBalances=new Map<string,number>();
  let gross=0,deductions=0,rent=0,personal=0;
  for(const day of days){
    const dayPersonal=cents(day.personal);
    gross+=cents(day.gross);
    deductions+=cents(day.deductions);
    rent+=cents(day.rent);
    personal+=dayPersonal;
    personalBalances.set(day.user_id,(personalBalances.get(day.user_id)||0)+dayPersonal);
  }
  const debt=Array.from(personalBalances.values()).reduce((sum,balance)=>sum+Math.max(-balance,0),0);
  return {
    seconds,maintenanceSeconds,clockSeconds:seconds-maintenanceSeconds,
    active:sessions.filter(session=>!session.ended_at).length,
    sessions:sessions.filter(session=>session.ended_at).length,
    gross:gross/100,deductions:deductions/100,net:(gross-deductions)/100,rent:rent/100,personal:personal/100,debt:debt/100
  };
}
