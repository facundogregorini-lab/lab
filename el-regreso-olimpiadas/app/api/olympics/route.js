import {after} from 'next/server';
import {queueActivity,dispatchPending} from '../../../lib/push.js';
import {randomUUID,createHash} from 'node:crypto';
import {authenticatedUser,isAdmin} from '../../../lib/auth.js';
import {db,transaction} from '../../../lib/db.js';
import {bestMark,remainingDays,challengeAction,decodeEvidence,validResultValue,isoDay,validEventDate,disciplineSettings,rectifiedResult,validateLinkedCorrection,competitionMode,allowsKind,VIDEO_LIMIT,VIDEO_CHUNK,videoMime,validVideoHeader,byteRange,isCup,championNames,validateNewOfficial,validComment,canAcceptChallenge} from '../../../lib/rules.js';
export const dynamic='force-dynamic';
export const runtime='nodejs';
export const maxDuration=60;
const fail=(s,msg)=>Response.json({error:msg},{status:s});
const bad=(m,status=400)=>Object.assign(new Error(m),{status});
const safeText=(v,max=200)=>String(v??'').trim().slice(0,max);
const uid=/^[0-9a-f-]{36}$/i;
const mediaCols=",(SELECT v.mime FROM er_result_videos v WHERE v.result_id=r.id) AS video_mime, ARRAY(SELECT m.profile_id FROM er_result_members m WHERE m.result_id=r.id ORDER BY m.profile_id) AS co_champion_ids, ARRAY(SELECT mp.name FROM er_result_members m JOIN er_profiles mp ON mp.id=m.profile_id WHERE m.result_id=r.id ORDER BY m.profile_id) AS co_champion_names";
const cols='r.id,r.discipline_id,r.athlete_id,r.submitted_by,r.kind,r.event_at::text,r.value,r.defeated_id,r.challenge_id,r.note,r.status,r.review_note,r.created_at,r.reviewed_at,r.manual_no_evidence,p.name AS athlete_name, dp.name AS defeated_name, sp.name AS submitter_name'+mediaCols;
async function crownFor(c,id){const r=await c.query("SELECT r.id,r.athlete_id,r.event_at::text,p.name AS athlete_name"+mediaCols+" FROM er_results r JOIN er_profiles p ON p.id=r.athlete_id WHERE r.discipline_id=$1 AND r.kind='crown' AND r.status='approved' ORDER BY r.event_at DESC,r.created_at DESC LIMIT 1",[id]);return r.rows[0]??null;}
async function profileFor(c,id){return (await c.query('SELECT id,name FROM er_profiles WHERE id=$1',[id])).rows[0]??null}
const requireProfile=async(c,user)=>{const p=await profileFor(c,user.id); if(!p)throw bad('Elegí tu nombre antes de continuar.',403); return p;}
const needAdmin=(u)=>{if(!isAdmin(u))throw bad('Solo el Comité Olímpico puede realizar esta acción.',403);};
const ensureKind=(d,kind)=>{if(!allowsKind(d,kind))throw bad(kind==='mark'?'Esta disciplina no admite récords.':'Esta disciplina no admite coronas.',409)};
const disciplineFor=async(c,id)=>{const d=(await c.query('SELECT * FROM er_disciplines WHERE id=$1 AND active',[id])).rows[0];if(!d)throw bad('Disciplina inválida.');return d};
const lockSport=async(c,id)=>{if(!Number.isSafeInteger(Number(id))||Number(id)<1||Number(id)>2147483647)throw bad('Disciplina inválida.');return c.query('SELECT pg_advisory_xact_lock(18423,$1::integer)',[id])};
async function participant(c,id,name,label,optional=false){
 if(name!==undefined&&name!==null){
   const n=safeText(name,60);if(!n)throw bad('Ingresá el nombre de '+label+'.');
   const matches=(await c.query('SELECT id FROM er_profiles WHERE lower(name)=lower($1) ORDER BY id LIMIT 2',[n])).rows;
   if(matches.length===1)return matches[0].id;
   if(matches.length>1)throw bad('Hay más de una persona con ese nombre. Elegí el perfil de la lista.');
   const newId='manual:'+randomUUID();
   await c.query('INSERT INTO er_profiles(id,name) VALUES($1,$2)',[newId,n]);return newId;
 }
 if((id===null||id==='')&&optional)return null;
 if(typeof id!=='string'||!await profileFor(c,id))throw bad('Elegí '+label+' válido.');
 return id;
}
const photoPlaceholder=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+kvXkAAAAASUVORK5CYII=','base64');
async function proofFor(c,b,user){
 if(b.video_upload_id){
   if(!uid.test(b.video_upload_id))throw bad('Carga de video inválida.');
   const v=(await c.query("SELECT id,mime,total,octet_length(bytes) AS size,substring(bytes FROM 1 FOR 16) AS header FROM er_video_uploads WHERE owner_id=$1 AND id=$2 AND updated_at>now()-interval '1 day' FOR UPDATE",[user.id,b.video_upload_id])).rows[0];
   if(!v||v.size!==v.total||!validVideoHeader(v.header,v.mime))throw bad('El video no terminó de cargarse. Volvé a seleccionarlo.');
   return {mime:'image/png',bytes:photoPlaceholder,video:v};
 }
 try{return decodeEvidence(b.evidence)}catch(e){throw bad(e.message)}
}
async function saveVideo(c,resultId,proof,user){
 if(proof.video){
   await c.query('INSERT INTO er_result_videos(result_id,mime,bytes) SELECT $1,mime,bytes FROM er_video_uploads WHERE id=$2 AND owner_id=$3 ON CONFLICT(result_id) DO UPDATE SET mime=EXCLUDED.mime,bytes=EXCLUDED.bytes',[resultId,proof.video.id,user.id]);
   await c.query('DELETE FROM er_video_uploads WHERE owner_id=$1 AND id=$2',[user.id,proof.video.id]);
 }else await c.query('DELETE FROM er_result_videos WHERE result_id=$1',[resultId]);
}
async function teamMembers(c,names,d,kind,athlete){
 if(!names||!String(names).trim())return [];
 if(kind!=='crown'||!isCup(d))throw bad('Solo las copas admiten varios campeones.');
 const list=String(names).split(/[,;\n]/).map(n=>n.trim()).filter(Boolean);
 if(list.length>10)throw bad('Ingresá hasta 10 compañeros de equipo.');
 const ids=[];
 for(const name of list){const id=await participant(c,null,name,'compañero de equipo');if(id!==athlete&&!ids.includes(id))ids.push(id);}
 return ids;
}
async function saveMembers(c,id,ids){
 await c.query('DELETE FROM er_result_members WHERE result_id=$1',[id]);
 for(const member of ids)await c.query('INSERT INTO er_result_members(result_id,profile_id) VALUES($1,$2)',[id,member]);
}
const evidenceHash=bytes=>createHash('sha256').update(bytes).digest('hex');
async function auditState(c,x){
 const video=(await c.query('SELECT bytes,mime FROM er_result_videos WHERE result_id=$1',[x.id])).rows[0];
 const team=(await c.query('SELECT profile_id FROM er_result_members WHERE result_id=$1 ORDER BY profile_id',[x.id])).rows.map(m=>m.profile_id);
 return {co_champion_ids:team,status:x.status,value:x.value,athlete_id:x.athlete_id,submitted_by:x.submitted_by,discipline_id:x.discipline_id,kind:x.kind,defeated_id:x.defeated_id,challenge_id:x.challenge_id,event_at:String(x.event_at).slice(0,10),note:x.note,manual_no_evidence:x.manual_no_evidence,evidence_sha256:x.manual_no_evidence?null:evidenceHash(video?.bytes||x.evidence),evidence_mime:x.manual_no_evidence?null:video?.mime||x.evidence_mime};
}
async function currentOfficial(c,d,kind){
 if(kind==='crown')return crownFor(c,d.id);
 // Same tie resolution as the public records table.
 const rows=(await c.query("SELECT id,kind,status,value,event_at::text,created_at FROM er_results WHERE discipline_id=$1 AND kind='mark' AND status='approved'",[d.id])).rows;
 return bestMark(rows,d.direction);
}

function respondError(e){if(!e.status)console.error('Olympics API:', e.message);return fail(e.status??500,e.status?e.message:'No pudimos completar la operación. Intentá nuevamente.');}
export async function GET(req){
 try{
  const user=await authenticatedUser();if(!user)return fail(401,'Ingresá con tu correo.');
  const c=db(), p=await profileFor(c,user.id), admin=isAdmin(user), id=new URL(req.url).searchParams.get('evidence');
  if(!p&&!admin)return Response.json({user:{id:user.id,email:user.email,name:'',admin:false},disciplines:[],participants:[],results:[],challenges:[],hall:[],comments:[]},{headers:{'Cache-Control':'private, no-store'}});
  if(id){
    if(!uid.test(id))return fail(400,'Prueba inválida.');
    const r=(await c.query('SELECT r.evidence_mime,r.manual_no_evidence,r.athlete_id,r.submitted_by,r.status, v.mime AS video_mime,octet_length(v.bytes) AS size,EXISTS(SELECT 1 FROM er_result_members m WHERE m.result_id=r.id AND m.profile_id=$2) AS teammate FROM er_results r LEFT JOIN er_result_videos v ON v.result_id=r.id WHERE r.id=$1',[id,user.id])).rows[0];
    if(!r||r.manual_no_evidence||(!admin&&r.status!=='approved'&&r.athlete_id!==user.id&&r.submitted_by!==user.id&&!r.teammate))return fail(404,'Prueba no disponible.');
    const headers={'Content-Type':r.video_mime||r.evidence_mime,'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'};
    if(r.video_mime){
      const range=byteRange(req.headers.get('range'),r.size);
      if(range===false)return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+r.size}});
      const start=range?.start??0,end=range?.end??r.size-1;
      let pos=start;
      const stream=new ReadableStream({async pull(controller){
        try{
          if(pos>end){controller.close();return;}
          const length=Math.min(VIDEO_CHUNK,end-pos+1);
          const part=(await c.query('SELECT substring(bytes FROM $2 FOR $3) AS bytes FROM er_result_videos WHERE result_id=$1',[id,pos+1,length])).rows[0];
          if(!part?.bytes?.length)throw new Error('Video no disponible.');
          controller.enqueue(new Uint8Array(part.bytes));pos+=part.bytes.length;
          if(pos>end)controller.close();
        }catch(e){controller.error(e)}
      }});
      return new Response(stream,{status:range?206:200,headers:{...headers,'Accept-Ranges':'bytes','Content-Length':String(end-start+1),...(range?{'Content-Range':'bytes '+start+'-'+end+'/'+r.size}:{})}});
    }
    const image=(await c.query('SELECT evidence FROM er_results WHERE id=$1',[id])).rows[0];
    return new Response(image.evidence,{headers});
  }
  const [ds,rs,ps,cs,cm]=await Promise.all([
    c.query('SELECT d.*, (EXISTS(SELECT 1 FROM er_results r WHERE r.discipline_id=d.id) OR EXISTS(SELECT 1 FROM er_challenges ch WHERE ch.discipline_id=d.id)) AS has_history, EXISTS(SELECT 1 FROM er_results mr WHERE mr.discipline_id=d.id AND (mr.kind=\'mark\' OR mr.value IS NOT NULL)) AS has_measured_history FROM er_disciplines d WHERE d.active ORDER BY d.id'),
    c.query('SELECT '+cols+' FROM er_results r JOIN er_profiles p ON p.id=r.athlete_id LEFT JOIN er_profiles dp ON dp.id=r.defeated_id JOIN er_profiles sp ON sp.id=r.submitted_by WHERE r.status=\'approved\' OR r.athlete_id=$1 OR r.submitted_by=$1 OR EXISTS(SELECT 1 FROM er_result_members m WHERE m.result_id=r.id AND m.profile_id=$1) OR $2 ORDER BY r.event_at DESC,r.created_at DESC',[user.id,admin]),
    c.query('SELECT id,name FROM er_profiles ORDER BY name'),
    c.query("SELECT c.*,p.name AS champion_name,cp.name AS challenger_name FROM er_challenges c JOIN er_profiles p ON p.id=c.champion_id JOIN er_profiles cp ON cp.id=c.challenger_id WHERE c.status IN ('open','submitted') OR c.challenger_id=$1 OR c.champion_id=$1 ORDER BY c.created_at DESC",[user.id]),
    c.query('SELECT m.id,m.discipline_id,m.kind,m.body,m.created_at,m.hidden,m.moderated_at,p.name AS author_name,d.name AS discipline_name FROM er_comments m JOIN er_profiles p ON p.id=m.author_id JOIN er_disciplines d ON d.id=m.discipline_id WHERE NOT m.hidden OR $1::boolean ORDER BY m.created_at DESC,m.id DESC',[admin])
  ]);
  const disciplines=ds.rows.map(d=>{
    const rows=rs.rows.filter(r=>r.discipline_id===d.id&&r.status==='approved');
    const crown=rows.find(r=>r.kind==='crown')??null;
    const active=crown&&remainingDays(crown.event_at)>0?{...crown,days:remainingDays(crown.event_at)}:null;
    const prev=active&&cs.rows.find(ch=>ch.discipline_id===d.id&&ch.challenger_id===user.id&&ch.champion_id===active.athlete_id);
    return {...d,competition_mode:competitionMode(d),record:allowsKind(d,'mark')?bestMark(rows,d.direction):null,crown:allowsKind(d,'crown')?active:null,lastCrown:crown,eligibility:challengeAction(allowsKind(d,'crown')?active:null,user.id,prev),personal:bestMark(rows.filter(r=>r.athlete_id===user.id),d.direction)};
  });
  const tallies=new Map();
  for(const r of rs.rows.filter(r=>r.kind==='crown'&&r.status==='approved')){for(const [id,name] of [[r.athlete_id,r.athlete_name],...(r.co_champion_ids||[]).map((id,i)=>[id,r.co_champion_names[i]])]){const data=tallies.get(id)||{id,name,wins:0};data.wins++;tallies.set(id,data);}}
  const hall=[...tallies.values()].sort((a,b)=>b.wins-a.wins||a.name.localeCompare(b.name,'es')).slice(0,3);
  return Response.json({user:{id:user.id,email:user.email,name:p?.name??'',admin},disciplines,participants:ps.rows,results:rs.rows, challenges:cs.rows,hall,comments:cm.rows},{headers:{'Cache-Control':'private, no-store'}});
 }catch(e){return respondError(e);}
}
export async function POST(req){
 try{
  const origin=req.headers.get('origin');if(origin&&origin!==new URL(req.url).origin)return fail(403,'Origen inválido.');
  const user=await authenticatedUser();if(!user)return fail(401,'Ingresá con tu correo.');
  const b=await req.json();
  if(b.action==='profile'){
    const name=safeText(b.name,60);if(!name)throw bad('Ingresá tu nombre.');
    // authenticatedUser() requires an email-verified Neon Auth session; no shared invitation is required.
    const event=await transaction(async c=>{
      await c.query('SELECT pg_advisory_xact_lock(18426,hashtext($1))',[user.id]);
      const existing=await profileFor(c,user.id);
      await c.query('INSERT INTO er_profiles (id,name) VALUES($1,$2) ON CONFLICT(id) DO UPDATE SET name=EXCLUDED.name',[user.id,name]);
      return existing?null:queueActivity(c,{action:'profile_join'},{},{id:user.id,name});
    });
    if(event)after(()=>dispatchPending().catch(()=>console.warn('Olympics notification dispatch failed')));
    return Response.json({ok:true});
  }
  const {result,event}=await transaction(async c=>{
   const profile=await requireProfile(c,user);
   const result=await (async()=>{
   if(b.action==='comment_add'){
     const d=await disciplineFor(c,b.discipline_id),kind=b.kind;
     if(!['mark','crown'].includes(kind))throw bad('Tipo de conversación inválido.');
     ensureKind(d,kind);
     let body;try{body=validComment(b.body)}catch(e){throw bad(e.message)}
     // Serialize a member's writes for a modest spam limit.
     await c.query('SELECT pg_advisory_xact_lock(18425,hashtext($1))',[user.id]);
     const recent=(await c.query("SELECT count(*)::int AS n FROM er_comments WHERE author_id=$1 AND created_at>now()-interval '1 minute'",[user.id])).rows[0].n;
     if(recent>=10)throw bad('Esperá un minuto antes de publicar más comentarios.',429);
     const comment=(await c.query('INSERT INTO er_comments(discipline_id,kind,author_id,body) VALUES($1,$2,$3,$4) RETURNING id,discipline_id,kind,body,created_at,hidden,moderated_at',[d.id,kind,user.id,body])).rows[0];
     return {comment:{...comment,author_name:profile.name,discipline_name:d.name}};
   }
   if(b.action==='comment_moderate'){
     needAdmin(user);
     if(!uid.test(b.id??'')||typeof b.hidden!=='boolean')throw bad('Comentario o acción inválidos.');
     const row=(await c.query('SELECT id,hidden FROM er_comments WHERE id=$1 FOR UPDATE',[b.id])).rows[0];
     if(!row)throw bad('No se encontró el comentario.',404);
     if(row.hidden===b.hidden)return {id:row.id};
     const updated=(await c.query('UPDATE er_comments SET hidden=$2,moderated_by=$3,moderated_at=now() WHERE id=$1 RETURNING id,hidden,moderated_at',[row.id,b.hidden,user.id])).rows[0];
     await c.query('INSERT INTO er_comment_moderation(comment_id,actor_id,action) VALUES($1,$2,$3)',[row.id,user.id,b.hidden?'hide':'restore']);
     return {comment:updated};
   }
   if(b.action==='video_start'){
     const mime=videoMime(b.mime),total=Number(b.total);
     if(!mime||!Number.isInteger(total)||total<12||total>VIDEO_LIMIT)throw bad('Elegí un video MP4, MOV o WebM de hasta 20 MB.');
     const id=randomUUID();
     await c.query("DELETE FROM er_video_uploads WHERE updated_at<now()-interval '1 day'");
     await c.query("INSERT INTO er_video_uploads(owner_id,id,mime,total) VALUES($1,$2,$3,$4) ON CONFLICT(owner_id) DO UPDATE SET id=EXCLUDED.id,mime=EXCLUDED.mime,total=EXCLUDED.total,bytes=''::bytea,updated_at=now()",[user.id,id,mime,total]);
     return {id};
   }
   if(b.action==='video_chunk'){
     const offset=Number(b.offset);
     if(!uid.test(b.id??'')||!Number.isInteger(offset)||offset<0||typeof b.chunk!=='string'||b.chunk.length>Math.ceil(VIDEO_CHUNK/3)*4||!/^[A-Za-z0-9+/=]+$/.test(b.chunk))throw bad('Fragmento de video inválido.');
     const bytes=Buffer.from(b.chunk,'base64');
     if(!bytes.length||bytes.length>VIDEO_CHUNK)throw bad('Fragmento de video inválido.');
     const u=(await c.query('SELECT mime,total,octet_length(bytes) AS size FROM er_video_uploads WHERE owner_id=$1 AND id=$2 FOR UPDATE',[user.id,b.id])).rows[0];
     if(!u||offset!==u.size||offset+bytes.length>u.total)throw bad('Se interrumpió el video. Reintentá la carga.',409);
     if(offset===0&&!validVideoHeader(bytes,u.mime))throw bad('El archivo no es un video compatible.');
     await c.query('UPDATE er_video_uploads SET bytes=bytes||$3::bytea,updated_at=now() WHERE owner_id=$1 AND id=$2',[user.id,b.id,bytes]);return {offset:offset+bytes.length};
   }
   if(b.action==='discipline'||b.action==='edit_discipline'){
     needAdmin(user);
     let existing=null,hasHistory=false;
     if(b.action==='edit_discipline'){
       const id=Number(b.id);if(!Number.isInteger(id)||id<1)throw bad('Disciplina inválida.');
       await lockSport(c,id);
       existing=await disciplineFor(c,id);
       hasHistory=(await c.query('SELECT EXISTS(SELECT 1 FROM er_results WHERE discipline_id=$1 AND (kind=\'mark\' OR value IS NOT NULL)) AS present',[id])).rows[0].present;
     }
     let settings;try{settings=disciplineSettings(b,existing,hasHistory)}catch(e){throw bad(e.message)}
     const {name,metric,unit,direction,icon,stopwatch,competition_mode}=settings;
     const duplicate=(await c.query('SELECT id FROM er_disciplines WHERE lower(name)=lower($1) AND ($2::int IS NULL OR id<>$2)',[name,existing?.id??null])).rows[0];
     if(duplicate)throw bad('Ya existe una disciplina con ese nombre.',409);
     if(existing){
       await c.query('UPDATE er_disciplines SET name=$2,icon=$3,metric=$4,unit=$5,direction=$6,stopwatch=$7,competition_mode=$8 WHERE id=$1',[existing.id,name,icon,metric,unit,direction,stopwatch,competition_mode]);return {id:existing.id};
     }
     const r=await c.query('INSERT INTO er_disciplines(name,icon,metric,unit,direction,stopwatch,competition_mode) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING id',[name,icon,metric,unit,direction,stopwatch,competition_mode]);return {id:r.rows[0].id};
   }
   if(b.action==='challenge'){
     await lockSport(c,b.discipline_id);const d=await disciplineFor(c,b.discipline_id);
     ensureKind(d,'crown');
     const crown=await crownFor(c,d.id);
     const prev=crown?(await c.query('SELECT * FROM er_challenges WHERE discipline_id=$1 AND challenger_id=$2 AND champion_id=$3 ORDER BY created_at DESC LIMIT 1',[d.id,user.id,crown.athlete_id])).rows[0]:null;
     const eligibility=challengeAction(crown,user.id,prev);
     if(eligibility.action==='resend')return {id:prev.id,champion:championNames(crown),sport:d.name,existing:true};
     if(!eligibility.ok)throw bad(eligibility.reason,409);
     const r=await c.query('INSERT INTO er_challenges(discipline_id,challenger_id,champion_id) VALUES($1,$2,$3) RETURNING id',[d.id,user.id,crown.athlete_id]);return {id:r.rows[0].id,champion:championNames(crown),sport:d.name};
   }
   if(b.action==='challenge_accept'){
     if(typeof b.id!=='string'||!uid.test(b.id))throw bad('Desafío inválido.');
     const found=(await c.query('SELECT discipline_id FROM er_challenges WHERE id=$1',[b.id])).rows[0];
     if(!found)throw bad('Desafío no disponible.',404);
     await lockSport(c,found.discipline_id);const d=await disciplineFor(c,found.discipline_id);ensureKind(d,'crown');
     const ch=(await c.query('SELECT * FROM er_challenges WHERE id=$1 FOR UPDATE',[b.id])).rows[0];
     const viewer={id:user.id,admin:isAdmin(user)};
     if(!ch||(ch.champion_id!==viewer.id&&!(viewer.admin&&ch.champion_id.startsWith('manual:'))))throw bad('Solo el campeón o el Comité (si es un titular manual) pueden confirmar.',403);
     if(ch.accepted_at)return {id:ch.id,existing:true};
     if(!canAcceptChallenge(ch,viewer))throw bad('Desafío no disponible.',409);
     const crown=await crownFor(c,d.id);
     if(!crown||remainingDays(crown.event_at)<=0||crown.athlete_id!==ch.champion_id)throw bad('La corona cambió o venció.',409);
     const challenger=await profileFor(c,ch.challenger_id), champion=await profileFor(c,ch.champion_id);
     const source=ch.champion_id===user.id?'champion':'committee';
     await c.query('UPDATE er_challenges SET accepted_at=now(),accepted_by=$2,acceptance_source=$3 WHERE id=$1 AND accepted_at IS NULL',[ch.id,user.id,source]);
     return {id:ch.id,discipline_id:d.id,sport:d.name,challenger:challenger.name,champion:champion.name,source};
   }
   if(b.action==='official_create'){
     needAdmin(user);
     await lockSport(c,b.discipline_id);const d=await disciplineFor(c,b.discipline_id);
     const kind=b.kind;if(!['mark','crown'].includes(kind))throw bad('Tipo inválido.');ensureKind(d,kind);
     let event,value;
     const current=await currentOfficial(c,d,kind);
     try{
       event=validEventDate(b.event_at||isoDay());
       value=validResultValue(b.value,d.direction,kind);
       validateNewOfficial(kind,value,event,d,current);
     }catch(e){throw bad(e.message,409)}
     const athlete=await participant(c,b.athlete_id,b.athlete_name,'titular');
     const members=await teamMembers(c,b.co_champions,d,kind,athlete);
     const hasProof=b.evidence!==undefined||!!b.video_upload_id;
     const proof=hasProof?await proofFor(c,b,user):{bytes:photoPlaceholder,mime:'image/png'};
     const defeated=kind==='crown'&&current&&remainingDays(current.event_at)>0&&current.athlete_id!==athlete&&!current.co_champion_ids?.includes(athlete)?current.athlete_id:null;
     const reason=safeText(b.reason,400)||'Registro oficial creado por el Comité Olímpico.';
     const saved=(await c.query("INSERT INTO er_results(discipline_id,athlete_id,submitted_by,kind,event_at,value,defeated_id,evidence,evidence_mime,note,status,review_note,reviewed_by,reviewed_at,manual_no_evidence) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'approved',$11,$3,now(),$12) RETURNING id",[d.id,athlete,user.id,kind,event,value,defeated,proof.bytes,proof.mime,safeText(b.note,400),reason,!hasProof])).rows[0];
     if(proof.video)await saveVideo(c,saved.id,proof,user);
     if(members.length)await saveMembers(c,saved.id,members);
     const row=(await c.query('SELECT *,event_at::text AS event_at FROM er_results WHERE id=$1',[saved.id])).rows[0];
     const after=await auditState(c,row);
     await c.query('INSERT INTO er_audit(result_id,actor,action,before_state,after_state,reason) VALUES($1,$2,$3,$4,$5,$6)',[saved.id,user.id,'official_create',JSON.stringify({}),JSON.stringify(after),reason]);
     return saved;
   }
   if(b.action==='submit'){
     await lockSport(c,b.discipline_id);const d=await disciplineFor(c,b.discipline_id);
     const kind=b.kind;if(!['mark','crown'].includes(kind))throw bad('Tipo inválido.');ensureKind(d,kind);
     const proof=await proofFor(c,b,user);
     let event;try{event=validEventDate(b.event_at||isoDay())}catch(e){throw bad(e.message)}
     let value;try{value=validResultValue(b.value,d.direction,kind)}catch(e){throw bad(e.message)};
     let defeated=null, challenge=null;
     const athlete=kind==='crown'&&isCup(d)&&isAdmin(user)&&b.athlete_name?await participant(c,null,b.athlete_name,'campeón'):user.id;
     const members=await teamMembers(c,b.co_champions,d,kind,athlete);
     if(kind==='crown'){
       const current=await crownFor(c,d.id);
       if(b.challenge_id){
         if(athlete!==user.id)throw bad('No podés registrar un desafío a nombre de otra persona.');
         if(!uid.test(b.challenge_id))throw bad('Desafío inválido.');
         const ch=(await c.query('SELECT * FROM er_challenges WHERE id=$1 AND discipline_id=$2 FOR UPDATE',[b.challenge_id,d.id])).rows[0];
         if(!ch||ch.status!=='open'||ch.challenger_id!==user.id)throw bad('Desafío no disponible.');
         if(event<isoDay(new Date(ch.created_at)))throw bad('La fecha no puede ser anterior al desafío.');
         if(!current||remainingDays(current.event_at)===0||current.athlete_id!==ch.champion_id)throw bad('La corona cambió o se venció. Registrá un campeonato nuevo.');
         defeated=ch.champion_id;challenge=ch.id;
       }else if(current&&remainingDays(current.event_at)>0&&current.athlete_id!==athlete&&!current.co_champion_ids?.includes(athlete)){
         defeated=current.athlete_id;
       }
     }
     const saved=(await c.query('INSERT INTO er_results(discipline_id,athlete_id,submitted_by,kind,event_at,value,defeated_id,challenge_id,evidence,evidence_mime,note) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING id',[d.id,athlete,user.id,kind,event,value,defeated,challenge,proof.bytes,proof.mime,safeText(b.note,400)])).rows[0];
     if(proof.video)await saveVideo(c,saved.id,proof,user);
     if(members.length)await saveMembers(c,saved.id,members);
     if(challenge)await c.query("UPDATE er_challenges SET status='submitted' WHERE id=$1",[challenge]);return saved;
   }
   if(b.action==='review'||b.action==='rectify'||b.action==='official_edit'){
     const direct=b.action==='official_edit';
     needAdmin(user);if(!uid.test(b.id??''))throw bad('Registro inválido.');
     await c.query('SELECT pg_advisory_xact_lock(18424,1)');
     const target=(await c.query('SELECT discipline_id FROM er_results WHERE id=$1',[b.id])).rows[0];
     if(!target)throw bad('No existe el registro.',404);
     const targetId=b.action==='rectify'&&!b.revoke&&b.discipline_id!==undefined?Number(b.discipline_id):target.discipline_id;
     for(const id of [...new Set([target.discipline_id,targetId])].sort((a,b)=>a-b))await lockSport(c,id);
     const row=(await c.query('SELECT r.*,r.event_at::text AS event_at,d.direction FROM er_results r JOIN er_disciplines d ON d.id=r.discipline_id WHERE r.id=$1 FOR UPDATE OF r',[b.id])).rows[0];
     if(!row)throw bad('No existe el registro.',404);

     if(direct){
       const d=await disciplineFor(c,row.discipline_id);
       ensureKind(d,row.kind);
       const official=await currentOfficial(c,d,row.kind);
       if(row.status!=='approved'||official?.id!==row.id)throw bad('El titular cambió. Actualizá la lista antes de editar.',409);
       if(b.revoke)throw bad('Usá el historial para anular un registro.');
     }
     const before=await auditState(c,row);
     const reason=safeText(b.reason,400)||(direct?'Titular actualizado directamente por el Comité Olímpico.':'');
     if(b.action==='review'){
       if(row.status!=='pending'||!['approved','rejected'].includes(b.status))throw bad('El registro ya no está pendiente.');
       if(b.status==='approved')ensureKind(await disciplineFor(c,row.discipline_id),row.kind);
       if(b.status==='approved'&&row.kind==='crown'&&row.challenge_id){
         const current=await crownFor(c,row.discipline_id);
         if(!current||remainingDays(current.event_at)===0||current.athlete_id!==row.defeated_id)throw bad('El campeón cambió o la corona venció antes de la aprobación.');
       }
       await c.query('UPDATE er_results SET status=$2,review_note=$3,reviewed_by=$4,reviewed_at=now() WHERE id=$1',[row.id,b.status,reason,user.id]);
       if(row.challenge_id)await c.query('UPDATE er_challenges SET status=$2 WHERE id=$1',[row.challenge_id,b.status==='approved'?'resolved':'open']);
     }else{
       if(!reason)throw bad('Indicá el motivo de la rectificación.');
       if(!['approved','pending'].includes(row.status))throw bad('No se puede rectificar un registro archivado.');
       if(b.revoke){await c.query("UPDATE er_results SET status='revoked',review_note=$2,reviewed_by=$3,reviewed_at=now() WHERE id=$1",[row.id,reason,user.id]);if(row.challenge_id)await c.query("UPDATE er_challenges SET status='open' WHERE id=$1",[row.challenge_id]);}
       else {
         const d=await disciplineFor(c,targetId);
         const kind=direct?row.kind:b.kind??row.kind;
         if(!['mark','crown'].includes(kind))throw bad('Tipo de registro inválido.');
         if(d.id!==row.discipline_id||kind!==row.kind)ensureKind(d,kind);
         const athlete=await participant(c,b.athlete_id??row.athlete_id,b.athlete_name,'participante');
         const submitter=direct?row.submitted_by:await participant(c,b.submitted_by??row.submitted_by,b.submitter_name,'persona que cargó el registro');
         const defeated=kind==='crown'?(direct?(row.defeated_id===athlete?null:row.defeated_id):await participant(c,b.defeated_id!==undefined?b.defeated_id:row.defeated_id,b.defeated_name,'rival',true)):null;
         if(defeated===athlete)throw bad('El ganador y el destronado deben ser personas distintas.');
         const detach=b.detach_challenge===true;
         let edit;try{
           edit=rectifiedResult(b,{...row,direction:d.direction,kind});
           validateLinkedCorrection(row,{discipline_id:d.id,kind,athlete_id:athlete,defeated_id:defeated},detach);
         }catch(e){throw bad(e.message)}
         if(row.challenge_id&&!detach){
           const challenge=(await c.query('SELECT created_at FROM er_challenges WHERE id=$1',[row.challenge_id])).rows[0];
           if(challenge&&edit.event_at<isoDay(new Date(challenge.created_at)))throw bad('La fecha no puede ser anterior al desafío.');
         }
         let proof={bytes:row.evidence,mime:row.evidence_mime};
         if(b.evidence!==undefined||b.video_upload_id){proof=await proofFor(c,b,user)}
         await c.query('UPDATE er_results SET value=$2,event_at=$3,note=$4,review_note=$5,reviewed_by=$6,reviewed_at=now(),discipline_id=$7,kind=$8,athlete_id=$9,submitted_by=$10,defeated_id=$11,challenge_id=$12,evidence=$13,evidence_mime=$14 WHERE id=$1',[row.id,edit.value,edit.event_at,edit.note,reason,user.id,d.id,kind,athlete,submitter,defeated,detach?null:row.challenge_id,proof.bytes,proof.mime]);
         if(b.evidence!==undefined||b.video_upload_id){await saveVideo(c,row.id,proof,user);await c.query('UPDATE er_results SET manual_no_evidence=false WHERE id=$1',[row.id]);}
         if(b.co_champions!==undefined||kind!=='crown'||!isCup(d))await saveMembers(c,row.id,await teamMembers(c,kind==='crown'&&isCup(d)?b.co_champions:'',d,kind,athlete));
         if(detach&&row.challenge_id)await c.query("UPDATE er_challenges SET status='open' WHERE id=$1",[row.challenge_id]);
       }
     }
     const after=await auditState(c,(await c.query('SELECT *,event_at::text AS event_at FROM er_results WHERE id=$1',[row.id])).rows[0]);
     await c.query('INSERT INTO er_audit(result_id,actor,action,before_state,after_state,reason) VALUES($1,$2,$3,$4,$5,$6)',[row.id,user.id,b.action,JSON.stringify(before),JSON.stringify(after),reason]);return {id:row.id};
   }
   throw bad('Acción inválida.');
   })();
   const event=await queueActivity(c,b,result,profile);
   return {result,event};
  });
  if(event)after(()=>dispatchPending().catch(()=>console.warn('Olympics notification dispatch failed')));
  return Response.json({ok:true,...result});
 }catch(e){return respondError(e);}
}


