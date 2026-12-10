import type { RecordData } from './ui';

export const total = (list:RecordData[],key:string) => list.reduce((sum,row) => sum+Number(row[key]||0),0);

export function workTotals(days:RecordData[]) {
  const sessions = days.flatMap(day => (day.sessions||[]) as RecordData[]);
  const seconds = total(days,'seconds');
  const maintenanceSeconds = total(sessions.filter(session => session.maintenance_ticket_id),'seconds');
  return {
    seconds,
    maintenanceSeconds,
    clockSeconds:seconds-maintenanceSeconds,
    active:sessions.filter(session => !session.ended_at).length,
    sessions:sessions.filter(session => session.ended_at).length,
    gross:total(days,'gross'),
    deductions:total(days,'deductions'),
    net:total(days,'net'),
    rent:total(days,'rent'),
    personal:total(days,'personal'),
    debt:total(days,'debt')
  };
}
