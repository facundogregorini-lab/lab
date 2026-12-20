import test from 'node:test';
import assert from 'node:assert/strict';
import {remainingDays,bestMark,challengeAllowed,validResultValue,decodeEvidence} from '../lib/rules.js';
test('Corona expira exactamente a los 365 días',()=>{const now=new Date('2026-12-20T15:00:00Z');assert.equal(remainingDays('2025-12-22',now),2);assert.equal(remainingDays('2025-12-20',now),0)});
test('marca personal pendiente no gana récord y la velocidad se ordena por menor tiempo',()=>{const rows=[{kind:'mark',status:'approved',value:13},{kind:'mark',status:'approved',value:12},{kind:'mark',status:'pending',value:11}];assert.equal(bestMark(rows,'lower').value,12)});
test('las disciplinas por puntuación eligen el mayor resultado',()=>{assert.equal(bestMark([{kind:'mark',status:'approved',value:75},{kind:'mark',status:'approved',value:150}],'higher').value,150)});
test('prohibido autodesafío o repetir rival dentro de 365 días',()=>{const now=new Date('2026-12-20T15:00:00Z'),crown={athlete_id:'a',event_at:'2026-01-01'};assert.equal(challengeAllowed(crown,'a',null,now).ok,false);assert.equal(challengeAllowed(crown,'b',{created_at:'2026-11-20T15:00:00Z'},now).ok,false);assert.equal(challengeAllowed(crown,'b',{created_at:'2025-12-20T15:00:00Z'},now).ok,true)});
test('marca sin foto y tiempo no válido se rechazan',()=>{assert.throws(()=>decodeEvidence(''));assert.throws(()=>validResultValue('', 'lower','mark'));assert.throws(()=>validResultValue(0,'lower','mark'));assert.equal(validResultValue('12.34549','lower','mark'),12.345);assert.equal(validResultValue('','match','crown'),null)});
