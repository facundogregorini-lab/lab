export const YEAR_DAYS = 365;
export const DAY_MS = 86400000;
export function isoDay(date=new Date()){return new Intl.DateTimeFormat('en-CA',{timeZone:'America/Argentina/Buenos_Aires',year:'numeric',month:'2-digit',day:'2-digit'}).format(date);}
export function remainingDays(eventAt, now=new Date()){
  const day=String(eventAt).slice(0,10);
  const exp=Date.parse(day+'T00:00:00Z') + YEAR_DAYS*DAY_MS;
  return Math.max(0,Math.ceil((exp-Date.parse(isoDay(now)+'T00:00:00Z'))/DAY_MS));
}
export function rankedMarks(rows,direction){
  if(direction==='match')return [];
  return rows.filter(r=>r.status==='approved'&&r.kind==='mark'&&r.value!=null).sort((a,b)=>(direction==='lower'?Number(a.value)-Number(b.value):Number(b.value)-Number(a.value))||String(a.event_at).localeCompare(String(b.event_at))||String(a.created_at??'').localeCompare(String(b.created_at??'')));
}
export function bestMark(rows,direction){return rankedMarks(rows,direction)[0]??null;}
export function validResultValue(input,direction,kind){
 if(!['mark','crown'].includes(kind))throw new Error('Tipo de registro inválido.');
 if(direction==='match'){if(kind==='mark')throw new Error('Esta disciplina solo registra coronas.');return null;}
 if(kind==='crown' && (input===''||input==null)) return null;
 if(input===''||input==null||!Number.isFinite(Number(input))||Number(input)<0||Number(input)>99999999999||direction==='match'&&kind==='mark') throw new Error('Ingresá una marca válida.');
 if(direction==='lower'&&Number(input)===0) throw new Error('El tiempo debe ser mayor a cero.');
 return Math.round(Number(input)*1000)/1000;
}
export function challengeAllowed(crown,challenger,previous,now=new Date()){
 if(!crown || remainingDays(crown.event_at,now)<=0) return {ok:false,reason:'No hay corona vigente.'};
 if(crown.athlete_id===challenger||crown.co_champion_ids?.includes(challenger)) return {ok:false,reason:'Ya tenés esta corona.'};
 if(previous && new Date(previous.created_at).getTime()+YEAR_DAYS*DAY_MS>now.getTime()) return {ok:false,reason:'Ya desafiaste a este campeón en los últimos 365 días.',days:Math.ceil((new Date(previous.created_at).getTime()+YEAR_DAYS*DAY_MS-now.getTime())/DAY_MS)};
 return {ok:true};
}
// Only the authenticated champion, or the Committee for a manually assigned champion, may confirm.
export function canAcceptChallenge(ch,user){
 return !!(ch&&user&&ch.status==='open'&&!ch.accepted_at&&(ch.champion_id===user.id||(user.admin===true&&ch.champion_id.startsWith('manual:'))));
}
export function challengeStatus(ch){
 if(ch.status==='resolved')return 'Resuelto';
 if(ch.status==='submitted')return 'Resultado pendiente del Comité';
 return ch.accepted_at?'Desafío aceptado':'Pendiente de aceptación';
}
// Visible to every signed-in participant; past holders and resolved challenges do not belong to the current crown.
export function currentCrownChallenges(d,challenges=[]){
 const crown=d?.crown;
 if(!crown||!allowsKind(d,'crown'))return [];
 const priority=ch=>ch.status==='submitted'?0:ch.accepted_at?1:2;
 return challenges.filter(ch=>ch.discipline_id===d.id&&ch.champion_id===crown.athlete_id&&['open','submitted'].includes(ch.status))
   .sort((a,b)=>priority(a)-priority(b)||String(b.created_at).localeCompare(String(a.created_at)));
}
export function challengeLink(origin,disciplineId,challengeId){
 const url=new URL('/',origin);url.searchParams.set('tab','crowns');url.searchParams.set('discipline',String(disciplineId));url.searchParams.set('challenge',challengeId);return url.toString();
}
// Keep the challenge CTA available without creating duplicate annual challenges.
export function challengeAction(crown,challenger,previous,now=new Date()){
 const eligibility=challengeAllowed(crown,challenger,previous,now);
 if(eligibility.ok)return {...eligibility,action:'new'};
 if(!crown||remainingDays(crown.event_at,now)<=0)return {...eligibility,action:'unavailable'};
 if(crown.athlete_id===challenger||crown.co_champion_ids?.includes(challenger))return {...eligibility,action:'own'};
 return {...eligibility,action:previous?.status==='open'?(previous.accepted_at?'accepted':'resend'):previous?.status==='submitted'?'pending':'wait'};
}
export function decodeEvidence(data){
  const match=typeof data==='string'&&data.match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
  if(!match) throw new Error('Adjuntá una foto o un video como prueba.');
  const bytes=Buffer.from(match[2],'base64');
  if(bytes.length<12||bytes.length>600000) throw new Error('La foto debe pesar menos de 600 KB.');
  const mime=match[1];
  const accurate=mime==='image/jpeg'?bytes[0]===255&&bytes[1]===216&&bytes[2]===255:mime==='image/png'?bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])):bytes.subarray(0,4).toString()==='RIFF'&&bytes.subarray(8,12).toString()==='WEBP';
  if(!accurate) throw new Error('La prueba no es una imagen válida.');
  return {mime,bytes};
}

// Dates are stored as calendar dates in Argentina, never normalized into a different day.
export function validEventDate(input, now=new Date()){
 const date=String(input??'');
 const parsed=new Date(date+'T00:00:00Z');
 if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||date<'1900-01-01'||date>isoDay(now)||Number.isNaN(parsed.getTime())||parsed.toISOString().slice(0,10)!==date)throw new Error('La fecha de la prueba es inválida.');
 return date;
}
export function competitionMode(d){
 return ['record','crown','both'].includes(d?.competition_mode)?d.competition_mode:d?.direction==='match'?'crown':'record';
}
export function allowsKind(d,kind){
 if(!d)return false;
 const mode=competitionMode(d);
 return kind==='mark'?(mode==='record'||mode==='both')&&d.direction!=='match':kind==='crown'&&(mode==='crown'||mode==='both');
}
export function disciplineSettings(input, existing, hasHistory=false){
 const text=(v,max)=>String(v??'').trim().slice(0,max);
 const name=text(input.name,80),metric=text(input.metric,100),direction=input.direction,unit=direction==='match'?'':text(input.unit,25),icon=text(input.icon,12)||'🏅';
 const competition_mode=input.competition_mode??existing?.competition_mode??(direction==='match'?'crown':'record');
 if(!name||!metric||!['lower','higher','match'].includes(direction)||!['record','crown','both'].includes(competition_mode))throw new Error('Completá el nombre, el tipo de competencia y la forma de medir.');
 if(competition_mode!=='crown'&&direction==='match')throw new Error('Para registrar récords, elegí una forma de medición.');
 if(hasHistory&&existing&&(direction!==existing.direction||unit!==existing.unit))throw new Error('No se puede cambiar la modalidad o unidad de una disciplina que ya tiene marcas numéricas. Creá una disciplina nueva.');
 return {name,metric,direction,unit,icon,competition_mode,stopwatch:direction==='lower'&&unit==='s'};
}
export function crownChallengeMessage({champion,sport,challenger,url}){
 return ['👑⚔️ ¡DESAFÍO REAL DE EL REGRESO! ⚔️👑','',''+champion+', disfrutá esa corona mientras puedas… 😏',''+challenger+' te desafía oficialmente por la corona de '+sport+'.','','🏆 Una corona, dos aspirantes, ¡que gane el mejor! ¿Aceptás el reto?','','📸 El ganador deberá inmortalizar su victoria con una foto o video del destronamiento.','Entrá al enlace para aceptar el desafío en la app.','Nos vemos en la arena de El Regreso. 🔥','',''+url].join('\n');
}
export function rectifiedResult(input,row,now=new Date()){
 const value=validResultValue(input.value===undefined?row.value:input.value,row.direction,row.kind);
 const event_at=validEventDate(input.event_at===undefined?row.event_at:input.event_at,now);
 const note=String(input.note===undefined?row.note??'':input.note??'').trim().slice(0,400);
 return {value,event_at,note};
}

export function validateLinkedCorrection(row,edit,detach=false){
 if(!row.challenge_id)return;
 if(!detach&&(Number(edit.discipline_id)!==row.discipline_id||edit.kind!==row.kind||edit.athlete_id!==row.athlete_id||edit.defeated_id!==row.defeated_id))throw new Error('Desvinculá el desafío antes de cambiar sus participantes, disciplina o tipo.');
}


export const VIDEO_LIMIT=20000000;
export const VIDEO_CHUNK=750000;
export function videoMime(type,name=''){
 const t=String(type||'').toLowerCase();
 if(['video/mp4','video/quicktime','video/webm'].includes(t))return t;
 if(t&&t!=='application/octet-stream'&&t!=='video/x-m4v')return null;
 return /\.(mov|qt)$/i.test(name)?'video/quicktime':/\.(mp4|m4v)$/i.test(name)?'video/mp4':/\.webm$/i.test(name)?'video/webm':null;
}
export function validVideoHeader(bytes,mime){
 return bytes.length>=12&&(mime==='video/webm'?bytes.subarray(0,4).equals(Buffer.from([26,69,223,163])):['video/mp4','video/quicktime'].includes(mime)&&bytes.subarray(4,8).toString()==='ftyp');
}
export function byteRange(header,size){
 if(!header)return null;
 const m=/^bytes=(\d*)-(\d*)$/.exec(header);
 if(!m||(!m[1]&&!m[2]))return false;
 const start=m[1]?Number(m[1]):Math.max(0,size-Number(m[2]));
 const end=m[1]&&m[2]?Math.min(size-1,Number(m[2])):size-1;
 return Number.isSafeInteger(start)&&Number.isSafeInteger(end)&&start>=0&&start<size&&end>=start?{start,end}:false;
}
export function isCup(d){return /copa el regreso/i.test(d?.name||'')}
export function championNames(r){return [r?.athlete_name,...(r?.co_champion_names||[])].filter(Boolean).join(' · ')}

export function validateNewOfficial(kind,value,eventAt,d,current){
 if(kind==='mark'&&current){
   const better=d.direction==='lower'?Number(value)<Number(current.value):Number(value)>Number(current.value);
   if(!better)throw new Error('La nueva marca debe superar el récord actual. Para cambiar el titular manteniendo la marca, elegí Editar.');
 }
 if(kind==='crown'&&current&&eventAt<String(current.event_at).slice(0,10))throw new Error('La fecha no puede ser anterior a la del último campeón. Editá ese campeonato si querés corregirlo.');
}


export const COMMENT_LIMIT=600;
export function validComment(body){
 if(typeof body!=='string'||!body.trim())throw new Error('Escribí un comentario.');
 const text=body.trim();
 if(Array.from(text).length>COMMENT_LIMIT)throw new Error('El comentario puede tener hasta 600 caracteres.');
 return text;
}
export function threadComments(comments,disciplineId,kind){
 return (comments||[]).filter(c=>!c.hidden&&c.discipline_id===disciplineId&&c.kind===kind);
}
