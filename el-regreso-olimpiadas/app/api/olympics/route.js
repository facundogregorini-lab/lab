import {timingSafeEqual,randomUUID,createHash} from 'node:crypto';
import {authenticatedUser,isAdmin} from '../../../lib/auth.js';
import {db,transaction} from '../../../lib/db.js';
import {bestMark,remainingDays,challengeAllowed,decodeEvidence,validResultValue,isoDay,validEventDate,disciplineSettings,rectifiedResult,validateLinkedCorrection,competitionMode,allowsKind} from '../../../lib/rules.js';
export const dynamic='force-dynamic';
export const runtime='nodejs';
const fail=(s,msg)=>Response.json({error:msg},{status:s});
const bad=(m,status=400)=>Object.assign(new Error(m),{status});
const safeText=(v,max=200)=>String(v??'').trim().slice(0,max);
const uid=/^[0-9a-f-]{36}$/i;
const cols='r.id,r.discipline_id,r.athlete_id,r.submitted_by,r.kind,r.event_at::text,r.value,r.defeated_id,r.challenge_id,r.note,r.status,r.review_note,r.created_at,r.reviewed_at,p.name AS athlete_name, dp.name AS defeated_name, sp.name AS submitter_name';
async function crownFor(c,id){const r=await c.query("SELECT r.id,r.athlete_id,r.event_at::text,p.name AS athlete_name FROM er_results r JOIN er_profiles p ON p.id=r.athlete_id WHERE discipline_id=$1 AND kind='crown' AND status='approved' ORDER BY event_at DESC,created_at DESC LIMIT 1",[id]);return r.rows[0]??null;}
async function profileFor(c,id){return (await c.query('SELECT id,name FROM er_profiles WHERE id=$1',[id])).rows[0]??null}
const requireProfile=async(c,user)=>{const p=await profileFor(c,user.id); if(!p)throw bad('Elegí tu nombre antes de continuar.',403); return p;}
function joinValid(code){const secret=process.env.OLYMPIC_JOIN_CODE;if(!secret||typeof code!=='string')return false;const a=Buffer.from(code),b=Buffer.from(secret);return a.length===b.length&&timingSafeEqual(a,b);}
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
const evidenceHash=bytes=>createHash('sha256').update(bytes).digest('hex');
function respondError(e){if(!e.status)console.error('Olympics API:', e.message);return fail(e.status??500,e.status?e.message:'No pudimos completar la operación. Intentá nuevamente.');}
export async function GET(req){
 try{
  const user=await authenticatedUser();if(!user)return fail(401,'Ingresá con tu correo.');
  const c=db(), p=await profileFor(c,user.id), admin=isAdmin(user), id=new URL(req.url).searchParams.get('evidence');
  if(!p&&!admin)return Response.json({user:{id:user.id,email:user.email,name:'',admin:false},needsInvite:true,disciplines:[],participants:[],results:[],challenges:[],hall:[]},{headers:{'Cache-Control':'private, no-store'}});
  if(id){
    if(!uid.test(id))return fail(400,'Prueba inválida.');
    const r=(await c.query('SELECT evidence,evidence_mime,athlete_id,submitted_by,status FROM er_results WHERE id=$1',[id])).rows[0];
    if(!r||(!admin&&r.status!=='approved'&&r.athlete_id!==user.id&&r.submitted_by!==user.id))return fail(404,'Prueba no disponible.');
    return new Response(r.evidence,{headers:{'Content-Type':r.evidence_mime,'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
  }
  const [ds,rs,ps,cs]=await Promise.all([
    c.query('SELECT d.*, (EXISTS(SELECT 1 FROM er_results r WHERE r.discipline_id=d.id) OR EXISTS(SELECT 1 FROM er_challenges ch WHERE ch.discipline_id=d.id)) AS has_history, EXISTS(SELECT 1 FROM er_results mr WHERE mr.discipline_id=d.id AND (mr.kind=\'mark\' OR mr.value IS NOT NULL)) AS has_measured_history FROM er_disciplines d WHERE d.active ORDER BY d.id'),
    c.query('SELECT '+cols+' FROM er_results r JOIN er_profiles p ON p.id=r.athlete_id LEFT JOIN er_profiles dp ON dp.id=r.defeated_id JOIN er_profiles sp ON sp.id=r.submitted_by WHERE r.status=\'approved\' OR r.athlete_id=$1 OR r.submitted_by=$1 OR $2 ORDER BY r.event_at DESC,r.created_at DESC',[user.id,admin]),
    c.query('SELECT id,name FROM er_profiles ORDER BY name'),
    c.query('SELECT c.*,p.name AS champion_name FROM er_challenges c JOIN er_profiles p ON p.id=c.champion_id WHERE c.challenger_id=$1 OR c.champion_id=$1 ORDER BY c.created_at DESC',[user.id])
  ]);
  const disciplines=ds.rows.map(d=>{
    const rows=rs.rows.filter(r=>r.discipline_id===d.id&&r.status==='approved');
    const crown=rows.find(r=>r.kind==='crown')??null;
    const active=crown&&remainingDays(crown.event_at)>0?{...crown,days:remainingDays(crown.event_at)}:null;
    const prev=active&&cs.rows.find(ch=>ch.discipline_id===d.id&&ch.challenger_id===user.id&&ch.champion_id===active.athlete_id);
    return {...d,competition_mode:competitionMode(d),record:allowsKind(d,'mark')?bestMark(rows,d.direction):null,crown:allowsKind(d,'crown')?active:null,lastCrown:crown,eligibility:challengeAllowed(allowsKind(d,'crown')?active:null,user.id,prev),personal:bestMark(rows.filter(r=>r.athlete_id===user.id),d.direction)};
  });
  const tallies=new Map();
  for(const r of rs.rows.filter(r=>r.kind==='crown'&&r.status==='approved')){const data=tallies.get(r.athlete_id)||{id:r.athlete_id,name:r.athlete_name,wins:0};data.wins++;tallies.set(r.athlete_id,data);}
  const hall=[...tallies.values()].sort((a,b)=>b.wins-a.wins||a.name.localeCompare(b.name,'es')).slice(0,3);
  return Response.json({user:{id:user.id,email:user.email,name:p?.name??'',admin},inviteCode:admin?process.env.OLYMPIC_JOIN_CODE:undefined,disciplines,participants:ps.rows,results:rs.rows, challenges:cs.rows,hall},{headers:{'Cache-Control':'private, no-store'}});
 }catch(e){return respondError(e);}
}
export async function POST(req){
 try{
  const origin=req.headers.get('origin');if(origin&&origin!==new URL(req.url).origin)return fail(403,'Origen inválido.');
  const user=await authenticatedUser();if(!user)return fail(401,'Ingresá con tu correo.');
  const b=await req.json();
  if(b.action==='profile'){
    const name=safeText(b.name,60);if(!name)throw bad('Ingresá tu nombre.');
    if(!isAdmin(user)&&!await profileFor(db(),user.id)&&!joinValid(b.inviteCode))throw bad('Necesitás el enlace de invitación del Comité Olímpico.',403);
    await db().query('INSERT INTO er_profiles (id,name) VALUES($1,$2) ON CONFLICT(id) DO UPDATE SET name=EXCLUDED.name',[user.id,name]);return Response.json({ok:true});
  }
  const result=await transaction(async c=>{
   await requireProfile(c,user);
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
     const eligibility=challengeAllowed(crown,user.id,prev);if(!eligibility.ok)throw bad(eligibility.reason,409);
     const r=await c.query('INSERT INTO er_challenges(discipline_id,challenger_id,champion_id) VALUES($1,$2,$3) RETURNING id',[d.id,user.id,crown.athlete_id]);return {id:r.rows[0].id,champion:crown.athlete_name,sport:d.name};
   }
   if(b.action==='submit'){
     await lockSport(c,b.discipline_id);const d=await disciplineFor(c,b.discipline_id);
     const kind=b.kind;if(!['mark','crown'].includes(kind))throw bad('Tipo inválido.');ensureKind(d,kind);
     let proof;try{proof=decodeEvidence(b.evidence)}catch(e){throw bad(e.message)};
     let event;try{event=validEventDate(b.event_at||isoDay())}catch(e){throw bad(e.message)}
     let value;try{value=validResultValue(b.value,d.direction,kind)}catch(e){throw bad(e.message)};
     let defeated=null, challenge=null;
     if(kind==='crown'){
       const current=await crownFor(c,d.id);
       if(b.challenge_id){
         if(!uid.test(b.challenge_id))throw bad('Desafío inválido.');
         const ch=(await c.query('SELECT * FROM er_challenges WHERE id=$1 AND discipline_id=$2 FOR UPDATE',[b.challenge_id,d.id])).rows[0];
         if(!ch||ch.status!=='open'||ch.challenger_id!==user.id)throw bad('Desafío no disponible.');
         if(event<isoDay(new Date(ch.created_at)))throw bad('La fecha no puede ser anterior al desafío.');
         if(!current||remainingDays(current.event_at)===0||current.athlete_id!==ch.champion_id)throw bad('La corona cambió o se venció. Registrá un campeonato nuevo.');
         defeated=ch.champion_id;challenge=ch.id;
       }else if(current&&remainingDays(current.event_at)>0&&current.athlete_id!==user.id){
         defeated=current.athlete_id;
       }
     }
     const saved=(await c.query('INSERT INTO er_results(discipline_id,athlete_id,submitted_by,kind,event_at,value,defeated_id,challenge_id,evidence,evidence_mime,note) VALUES($1,$2,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id',[d.id,user.id,kind,event,value,defeated,challenge,proof.bytes,proof.mime,safeText(b.note,400)])).rows[0];
     if(challenge)await c.query("UPDATE er_challenges SET status='submitted' WHERE id=$1",[challenge]);return saved;
   }
   if(b.action==='review'||b.action==='rectify'){
     needAdmin(user);if(!uid.test(b.id??''))throw bad('Registro inválido.');
     await c.query('SELECT pg_advisory_xact_lock(18424,1)');
     const target=(await c.query('SELECT discipline_id FROM er_results WHERE id=$1',[b.id])).rows[0];
     if(!target)throw bad('No existe el registro.',404);
     const targetId=b.action==='rectify'&&!b.revoke&&b.discipline_id!==undefined?Number(b.discipline_id):target.discipline_id;
     for(const id of [...new Set([target.discipline_id,targetId])].sort((a,b)=>a-b))await lockSport(c,id);
     const row=(await c.query('SELECT r.*,r.event_at::text AS event_at,d.direction FROM er_results r JOIN er_disciplines d ON d.id=r.discipline_id WHERE r.id=$1 FOR UPDATE OF r',[b.id])).rows[0];
     if(!row)throw bad('No existe el registro.',404);
     const auditState=x=>({status:x.status,value:x.value,athlete_id:x.athlete_id,submitted_by:x.submitted_by,discipline_id:x.discipline_id,kind:x.kind,defeated_id:x.defeated_id,challenge_id:x.challenge_id,event_at:String(x.event_at).slice(0,10),note:x.note,evidence_sha256:evidenceHash(x.evidence),evidence_mime:x.evidence_mime});
     const before=auditState(row);
     const reason=safeText(b.reason,400);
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
         const kind=b.kind??row.kind;
         if(!['mark','crown'].includes(kind))throw bad('Tipo de registro inválido.');
         if(d.id!==row.discipline_id||kind!==row.kind)ensureKind(d,kind);
         const athlete=await participant(c,b.athlete_id??row.athlete_id,b.athlete_name,'participante');
         const submitter=await participant(c,b.submitted_by??row.submitted_by,b.submitter_name,'persona que cargó el registro');
         const defeated=kind==='crown'?await participant(c,b.defeated_id!==undefined?b.defeated_id:row.defeated_id,b.defeated_name,'rival',true):null;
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
         if(b.evidence!==undefined){try{proof=decodeEvidence(b.evidence)}catch(e){throw bad(e.message)}}
         await c.query('UPDATE er_results SET value=$2,event_at=$3,note=$4,review_note=$5,reviewed_by=$6,reviewed_at=now(),discipline_id=$7,kind=$8,athlete_id=$9,submitted_by=$10,defeated_id=$11,challenge_id=$12,evidence=$13,evidence_mime=$14 WHERE id=$1',[row.id,edit.value,edit.event_at,edit.note,reason,user.id,d.id,kind,athlete,submitter,defeated,detach?null:row.challenge_id,proof.bytes,proof.mime]);
         if(detach&&row.challenge_id)await c.query("UPDATE er_challenges SET status='open' WHERE id=$1",[row.challenge_id]);
       }
     }
     const after=auditState((await c.query('SELECT *,event_at::text AS event_at FROM er_results WHERE id=$1',[row.id])).rows[0]);
     await c.query('INSERT INTO er_audit(result_id,actor,action,before_state,after_state,reason) VALUES($1,$2,$3,$4,$5,$6)',[row.id,user.id,b.action,JSON.stringify(before),JSON.stringify(after),reason]);return {id:row.id};
   }
   throw bad('Acción inválida.');
  });
  return Response.json({ok:true,...result});
 }catch(e){return respondError(e);}
}
