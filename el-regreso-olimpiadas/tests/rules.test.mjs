import test from 'node:test';
import assert from 'node:assert/strict';
import {remainingDays,bestMark,challengeAllowed,validResultValue,decodeEvidence,validEventDate,disciplineSettings,rectifiedResult,rankedMarks,validateLinkedCorrection} from '../lib/rules.js';
test('Corona expira exactamente a los 365 días',()=>{const now=new Date('2026-12-20T15:00:00Z');assert.equal(remainingDays('2025-12-22',now),2);assert.equal(remainingDays('2025-12-20',now),0)});
test('marca personal pendiente no gana récord y la velocidad se ordena por menor tiempo',()=>{const rows=[{kind:'mark',status:'approved',value:13},{kind:'mark',status:'approved',value:12},{kind:'mark',status:'pending',value:11}];assert.equal(bestMark(rows,'lower').value,12)});
test('las disciplinas por puntuación eligen el mayor resultado',()=>{assert.equal(bestMark([{kind:'mark',status:'approved',value:75},{kind:'mark',status:'approved',value:150}],'higher').value,150)});
test('prohibido autodesafío o repetir rival dentro de 365 días',()=>{const now=new Date('2026-12-20T15:00:00Z'),crown={athlete_id:'a',event_at:'2026-01-01'};assert.equal(challengeAllowed(crown,'a',null,now).ok,false);assert.equal(challengeAllowed(crown,'b',{created_at:'2026-11-20T15:00:00Z'},now).ok,false);assert.equal(challengeAllowed(crown,'b',{created_at:'2025-12-20T15:00:00Z'},now).ok,true)});
test('marca sin foto y tiempo no válido se rechazan',()=>{assert.throws(()=>decodeEvidence(''));assert.throws(()=>validResultValue('', 'lower','mark'));assert.throws(()=>validResultValue(0,'lower','mark'));assert.equal(validResultValue('12.34549','lower','mark'),12.345);assert.equal(validResultValue('','match','crown'),null)});

test('fechas inválidas, futuras o inexistentes no se aceptan',()=>{
 const now=new Date('2026-12-20T15:00:00Z');
 assert.equal(validEventDate('2026-12-20',now),'2026-12-20');
 assert.throws(()=>validEventDate('2026-12-21',now));
 assert.throws(()=>validEventDate('2026-02-30',now));
});
test('editar disciplina preserva las reglas de medición que tienen historial',()=>{
 const existing={name:'100 metros',direction:'lower',unit:'s',metric:'Menor tiempo',icon:'🏃'};
 assert.equal(disciplineSettings({...existing,name:'100 m'},existing,true).name,'100 m');
 assert.throws(()=>disciplineSettings({...existing,unit:'min'},existing,true));
 assert.throws(()=>disciplineSettings({...existing,direction:'higher'},existing,true));
 assert.equal(disciplineSettings({...existing,direction:'match'},existing,false).unit,'');
});
test('rectificar marca conserva la evidencia y valida fecha y resultado',()=>{
 const now=new Date('2026-12-20T15:00:00Z');
 const row={kind:'mark',direction:'lower',value:'12.75',event_at:'2026-12-19',note:'Prueba original'};
 assert.deepEqual(rectifiedResult({value:'12.5',event_at:'2026-12-20',note:'Cronómetro corregido'},row,now),{value:12.5,event_at:'2026-12-20',note:'Cronómetro corregido'});
 assert.deepEqual(rectifiedResult({},row,now),{value:12.75,event_at:'2026-12-19',note:'Prueba original'});
 assert.throws(()=>rectifiedResult({value:0},row,now));
 assert.throws(()=>rectifiedResult({event_at:'2026-12-22'},row,now));
 assert.deepEqual(rectifiedResult({event_at:'2026-12-20'},{kind:'crown',direction:'match',value:null,event_at:'2026-12-19',note:''},now),{value:null,event_at:'2026-12-20',note:''});
});

test('tabla histórica separa marcas, coronas y solicitudes pendientes',()=>{
 const rows=[{id:'a',kind:'mark',status:'approved',value:15,event_at:'2026-12-01'},{id:'b',kind:'mark',status:'approved',value:12,event_at:'2026-12-20'},{id:'c',kind:'crown',status:'approved',value:10},{id:'d',kind:'mark',status:'pending',value:9}];
 assert.deepEqual(rankedMarks(rows,'lower').map(r=>r.id),['b','a']);
 assert.deepEqual(rankedMarks(rows,'higher').map(r=>r.id),['a','b']);
 assert.deepEqual(rankedMarks(rows,'match'),[]);
 assert.equal(bestMark(rows,'match'),null);
});
test('una disciplina de ganador directo no admite marcas ni resultados numéricos de corona',()=>{
 assert.throws(()=>validResultValue(10,'match','mark'));
 assert.equal(validResultValue(10,'match','crown'),null);
});
test('rectificar participantes o disciplina de una corona vinculada requiere desvincular desafío',()=>{
 const row={challenge_id:'id',discipline_id:1,kind:'crown',athlete_id:'a',defeated_id:'b'};
 validateLinkedCorrection(row,{...row});
 assert.throws(()=>validateLinkedCorrection(row,{...row,athlete_id:'c'}));
 assert.throws(()=>validateLinkedCorrection(row,{...row,discipline_id:2}));
 assert.doesNotThrow(()=>validateLinkedCorrection(row,{...row,athlete_id:'c'},true));
 assert.doesNotThrow(()=>validateLinkedCorrection({...row,challenge_id:null},{...row,kind:'mark'}));
});
