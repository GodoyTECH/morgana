import { localDate, shiftDays, chargeStatus } from './models.mjs';

export function publicDemo() {
  const today = localDate();
  const properties = [
    {id:'aurora',name:'Residencial Vila Aurora'},
    {id:'jardim',name:'Residencial Jardim Novo'},
    {id:'solar',name:'Solar das Acácias'}
  ];
  const occupants = ['Beatriz Almeida','Rafael Santos','Camila Oliveira','Lucas Ferreira','Isabela Martins','Gabriel Lopes'];
  const statuses = ['Ocupada','Ocupada','Disponível','Em manutenção'];
  const units = properties.flatMap(property => statuses.map((status,index) => ({
    id:property.id+'-'+index, property_id:property.id, property_name:property.name,
    name:'Kitnet 0'+(index+1), status
  })));
  const residents = units.filter(unit=>unit.status==='Ocupada').map((unit,index)=>({
    id:'morador-'+(index+1),name:occupants[index],active:true,unit_name:unit.name,
    property_name:unit.property_name,property_id:unit.property_id
  }));
  const rent = Array.from({length:6},(_,offset)=>{
    const date=new Date(today+'T12:00:00Z');
    date.setUTCDate(1);
    date.setUTCMonth(date.getUTCMonth()-offset);
    const month=date.toISOString().slice(0,10);
    return residents.map((resident,index)=>{
      const total=1100+index*100;
      const paid=(index+offset)%5===0?0:total;
      const due_on=offset?shiftDays(month,4+index):shiftDays(today,index-2);
      const charge={id:month+'-'+resident.id,month,total,paid,balance:total-paid,due_on,property_id:resident.property_id};
      return {...charge,status:chargeStatus(charge,today)};
    });
  }).flat();
  const requests = ['Vazamento','Elétrica','Portas e fechaduras','Chuveiro'].map((category,index)=>{
    const resident=residents[index];
    return {id:'chamado-'+index,protocol:'MK-00000'+(index+1),category,unit_name:resident.unit_name,
      property_id:resident.property_id,property_name:resident.property_name,
      status:['Aberto','Em andamento','Em análise','Concluído'][index],
      created_at:shiftDays(today,-index)+'T11:30:00Z'};
  });
  const work=[{work_date:today,user_id:'zelador-demo',rent_percent:50,seconds:14400,gross:80,rent:40,personal:40,sessions:[
    {ended_at:today,seconds:10800},
    {ended_at:today,seconds:3600,maintenance_ticket_id:requests[3].id}
  ]}];
  return {today,properties,units,residents,rent,requests,work,activity:[]};
}
