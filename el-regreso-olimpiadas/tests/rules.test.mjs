import test from 'node:test';
import assert from 'node:assert/strict';
import {remainingDays,bestMark,challengeAllowed,validResultValue,decodeEvidence,validEventDate,disciplineSettings,rectifiedResult,rankedMarks,validateLinkedCorrection,competitionMode,allowsKind,crownChallengeMessage} from '../lib/rules.js';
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

test('cada disciplina aparece únicamente en los tipos de competencia habilitados',()=>{
 const record={direction:'lower',competition_mode:'record'},crown={direction:'match',competition_mode:'crown'},both={direction:'higher',competition_mode:'both'};
 assert.equal(allowsKind(record,'mark'),true);
 assert.equal(allowsKind(record,'crown'),false);
 assert.equal(allowsKind(crown,'mark'),false);
 assert.equal(allowsKind(crown,'crown'),true);
 assert.equal(allowsKind(both,'mark'),true);
 assert.equal(allowsKind(both,'crown'),true);
 assert.equal(competitionMode({direction:'match'}),'crown');
 assert.equal(competitionMode({direction:'lower'}),'record');
 assert.equal(allowsKind(null,'crown'),false);
});
test('el Comité puede cambiar el tipo sin modificar la unidad histórica',()=>{
 const old={name:'100 m',metric:'Menor tiempo',direction:'lower',unit:'s',competition_mode:'record'};
 assert.equal(disciplineSettings({...old,competition_mode:'both'},old,true).competition_mode,'both');
 assert.equal(disciplineSettings({...old,competition_mode:'crown'},old,true).competition_mode,'crown');
 assert.throws(()=>disciplineSettings({...old,competition_mode:'both',direction:'match'},old,true));
 assert.throws(()=>disciplineSettings({...old,competition_mode:'wrong'},old,true));
 assert.throws(()=>disciplineSettings({...old,competition_mode:'both',unit:'min'},old,true));
 const chess={name:'Ajedrez',metric:'Último ganador',direction:'match',unit:'',competition_mode:'crown'};
 assert.equal(disciplineSettings({...chess,competition_mode:'both',direction:'higher',unit:'pts'},chess,false).competition_mode,'both');
});
test('mensaje de WhatsApp incluye desafío, campeón, deporte, desafiante y enlace',()=>{
 const message=crownChallengeMessage({champion:'Pepe',sport:'Ajedrez',challenger:'Facu',url:'https://el-regreso-olimpiadas.vercel.app'});
 for(const needle of ['Pepe','Facu','Ajedrez','DESAFÍO REAL','¿Aceptás el reto?','https://el-regreso-olimpiadas.vercel.app'])assert.ok(message.includes(needle));
 const link=new URL('https://wa.me/?text='+encodeURIComponent(message));
 assert.equal(link.searchParams.get('text'),message);
});


test('videos permiten MP4, MOV y WebM, no formatos arbitrarios; rango válido para Safari',async()=>{
 const {videoMime,validVideoHeader,byteRange,VIDEO_LIMIT}=await import('../lib/rules.js');
 assert.equal(VIDEO_LIMIT,20000000);
 assert.equal(videoMime('','clip.MOV'),'video/quicktime');
 assert.equal(videoMime('video/webm'),'video/webm');
 assert.equal(videoMime('text/html','clip.mp4'),null);
 assert.equal(validVideoHeader(Buffer.from('0000ftypisom'),'video/mp4'),true);
 assert.equal(validVideoHeader(Buffer.from('not a video!'),'video/mp4'),false);
 assert.deepEqual(byteRange('bytes=0-1',100),{start:0,end:1});
 assert.deepEqual(byteRange('bytes=-10',100),{start:90,end:99});
 assert.equal(byteRange('bytes=100-',100),false);
});
test('la copa muestra a todos los campeones y evita desafiar al propio equipo',async()=>{
 const {championNames,isCup,challengeAllowed}=await import('../lib/rules.js');
 const crown={athlete_id:'a',athlete_name:'Ana',co_champion_ids:['b'],co_champion_names:['Beto'],event_at:'2026-12-20'};
 assert.equal(championNames(crown),'Ana · Beto');
 assert.equal(isCup({name:'Tenis - Copa El Regreso'}),true);
 assert.equal(challengeAllowed(crown,'b',null,new Date('2026-12-21T15:00:00Z')).ok,false);
});

test('alta directa solo publica una nueva marca si mejora el récord vigente',async()=>{
 const {validateNewOfficial}=await import('../lib/rules.js');
 assert.doesNotThrow(()=>validateNewOfficial('mark',13,'2026-12-21',{direction:'lower'},{value:14.5}));
 assert.throws(()=>validateNewOfficial('mark',14.5,'2026-12-21',{direction:'lower'},{value:14.5}),/superar/);
 assert.throws(()=>validateNewOfficial('mark',11,'2026-12-21',{direction:'higher'},{value:12}),/superar/);
 assert.doesNotThrow(()=>validateNewOfficial('mark',12,'2026-12-21',{direction:'higher'},null));
 assert.throws(()=>validateNewOfficial('crown',null,'2026-12-19',{direction:'match'},{event_at:'2026-12-20'}),/fecha/);
 assert.doesNotThrow(()=>validateNewOfficial('crown',null,'2026-12-20',{direction:'match'},{event_at:'2026-12-20'}));
});

test('desafío abierto puede reenviarse sin crear otro; corona propia o resultado pendiente no permiten repetir',async()=>{
 const {challengeAction}=await import('../lib/rules.js');
 const now=new Date('2026-12-21T15:00:00Z'),crown={athlete_id:'a',event_at:'2026-11-01'};
 const previous={created_at:'2026-12-20T15:00:00Z',status:'open'};
 assert.equal(challengeAction(crown,'b',null,now).action,'new');
 assert.equal(challengeAction(crown,'b',previous,now).action,'resend');
 assert.equal(challengeAction(crown,'b',previous,now).ok,false);
 assert.equal(challengeAction(crown,'b',{...previous,status:'submitted'},now).action,'pending');
 assert.equal(challengeAction(crown,'b',{...previous,status:'resolved'},now).action,'wait');
 assert.equal(challengeAction(crown,'a',previous,now).action,'own');
 assert.equal(challengeAction(null,'b',previous,now).action,'unavailable');
});


test('comentarios validan texto no vacío y tamaño; hilos de récord y corona se separan',async()=>{
 const {validComment,threadComments,COMMENT_LIMIT}=await import('../lib/rules.js');
 assert.equal(validComment('  ¡Vamos!  '),'¡Vamos!');
 assert.throws(()=>validComment('   '),/Escribí/);
 assert.throws(()=>validComment('x'.repeat(COMMENT_LIMIT+1)),/600/);
 assert.equal(validComment('<script>test</script>'),'<script>test</script>'); // React renders this as text.
 const comments=[{id:'1',discipline_id:2,kind:'mark',hidden:false},{id:'2',discipline_id:2,kind:'crown',hidden:false},{id:'3',discipline_id:2,kind:'mark',hidden:true},{id:'4',discipline_id:3,kind:'mark',hidden:false}];
 assert.deepEqual(threadComments(comments,2,'mark').map(c=>c.id),['1']);
 assert.deepEqual(threadComments(comments,2,'crown').map(c=>c.id),['2']);
});

test('suscripciones push aceptan proveedores de navegador, no URLs arbitrarias',async()=>{
 const {validPushEndpoint,validPushSubscription}=await import('../lib/notification-rules.js');
 assert.equal(validPushEndpoint('https://web.push.apple.com/Q123'),true);
 assert.equal(validPushEndpoint('https://fcm.googleapis.com/fcm/send/test'),true);
 assert.equal(validPushEndpoint('https://updates.push.services.mozilla.com/wpush/v2/test'),true);
 for(const u of ['http://web.push.apple.com/Q','https://web.push.apple.com.evil.test/x','https://user:pass@fcm.googleapis.com/x','https://127.0.0.1/x','https://fcm.googleapis.com:8443/x'])assert.equal(validPushEndpoint(u),false);
 const p256dh=Buffer.concat([Buffer.from([4]),Buffer.alloc(64)]).toString('base64url'),auth=Buffer.alloc(16).toString('base64url');
 assert.equal(validPushSubscription({endpoint:'https://web.push.apple.com/test',keys:{p256dh,auth}}).auth,auth);
 assert.throws(()=>validPushSubscription({endpoint:'https://web.push.apple.com/test',keys:{p256dh,auth:'abc'}}));
});
test('actividad notifica comentarios, corona, récord y desafíos nuevos sin duplicar reenvíos',async()=>{
 const {activityMessage}=await import('../lib/notification-rules.js');
 const comment=activityMessage('comment_add','Facu',{comment:{body:'¡Vamos!',kind:'crown',discipline_id:2,discipline_name:'Básquet'}});
 assert.equal(comment.url,'/?tab=crowns&discipline=2&comments=1');
 assert.equal(comment.body,'¡Vamos!');
 assert.equal(activityMessage('challenge','Facu',{existing:true,champion:'Nacho',sport:'Sapo'},{discipline_id:3}),null);
 assert.match(activityMessage('official_create','Facu',{}, {kind:'mark',status:'approved',athlete_name:'Nacho',discipline_name:'100 metros',discipline_id:1,value:14.5,unit:'s'}).body,/14,5 s/);
 assert.equal(activityMessage('video_chunk','Facu',{},{}),null);
 assert.match(activityMessage('profile_join','Facu',{},{}).body,/Facu/);
});


test('aceptación autenticada: campeón y Comité de titular manual, no terceros ni duplicados',async()=>{
 const {canAcceptChallenge,challengeStatus,challengeLink,challengeAction}=await import('../lib/rules.js');
 const ch={id:'uuid',status:'open',champion_id:'champion',challenger_id:'challenger',created_at:'2026-12-23T16:00:00Z'};
 assert.equal(canAcceptChallenge(ch,{id:'champion'}),true);
 assert.equal(canAcceptChallenge(ch,{id:'challenger'}),false);
 assert.equal(canAcceptChallenge(ch,{id:'other',admin:true}),false);
 assert.equal(canAcceptChallenge({...ch,champion_id:'manual:uuid'},{id:'other',admin:true}),true);
 assert.equal(canAcceptChallenge({...ch,accepted_at:'2026-12-23'},{id:'champion'}),false);
 assert.equal(canAcceptChallenge({...ch,status:'submitted'},{id:'champion'}),false);
 assert.equal(challengeStatus(ch),'Pendiente de aceptación');
 assert.equal(challengeStatus({...ch,accepted_at:'2026-12-23'}),'Desafío aceptado');
 assert.equal(challengeStatus({...ch,status:'submitted',accepted_at:'2026-12-23'}),'Resultado pendiente del Comité');
 assert.equal(challengeAction({athlete_id:'champion',event_at:'2026-12-20'},'challenger',{...ch,accepted_at:'2026-12-23'},new Date('2026-12-23T17:00:00Z')).action,'accepted');
 assert.equal(challengeLink('https://example.com',3,'uuid'),'https://example.com/?tab=crowns&discipline=3&challenge=uuid');
});
test('notificar aceptación con nombres y enlace exacto una única vez',async()=>{
 const {activityMessage}=await import('../lib/notification-rules.js');
 const r={id:'uuid',champion:'Tomi',challenger:'Air',sport:'Básquet',discipline_id:3};
 const msg=activityMessage('challenge_accept','Comité',r,{discipline_id:3,discipline_name:'Básquet'});
 assert.match(msg.title,/Desafío aceptado/);assert.match(msg.body,/Tomi aceptó el desafío de Air/);
 assert.equal(msg.url,'/?tab=crowns&discipline=3&challenge=uuid');
 assert.equal(activityMessage('challenge_accept','Comité',{id:'uuid',existing:true},{}),null);
});

test('coronas: todos ven desafíos vigentes, aceptados primero, sin mezclar coronas ni resueltos',async()=>{
 const {currentCrownChallenges,challengeStatus}=await import('../lib/rules.js');
 const d={id:3,competition_mode:'crown',crown:{athlete_id:'tomi'}};
 const base={discipline_id:3,champion_id:'tomi',status:'open'};
 const pending={...base,id:'facu',created_at:'2026-12-23T17:00:00Z'};
 const accepted={...base,id:'air',created_at:'2026-12-23T16:02:00Z',accepted_at:'2026-12-23T16:47:00Z'};
 const results=[pending,{...base,id:'old',status:'resolved'},{...base,id:'former',champion_id:'old-holder'},{...base,id:'other-sport',discipline_id:2},accepted];
 const visible=currentCrownChallenges(d,results);
 assert.deepEqual(visible.map(c=>c.id),['air','facu']);
 assert.deepEqual(visible.map(challengeStatus),['Desafío aceptado','Pendiente de aceptación']);
 assert.deepEqual(currentCrownChallenges({...d,crown:null},results),[]);
 assert.deepEqual(currentCrownChallenges({...d,competition_mode:'record'},results),[]);
 const submitted={...base,id:'result',status:'submitted',created_at:'2026-12-22T00:00:00Z'};
 assert.deepEqual(currentCrownChallenges(d,[...results,submitted]).map(c=>c.id),['result','air','facu']);
 assert.equal(results[0],pending);
});
