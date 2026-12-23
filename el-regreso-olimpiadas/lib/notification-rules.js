// Only well-known browser push services may receive outbound requests.
export function validPushEndpoint(endpoint){
 if(typeof endpoint!=='string'||endpoint.length>2048)return false;
 try{
   const u=new URL(endpoint),h=u.hostname.toLowerCase();
   return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&!u.hash&&u.pathname!=='/'&&(
     h==='fcm.googleapis.com'||h==='updates.push.services.mozilla.com'||h==='push.services.mozilla.com'||
     h==='web.push.apple.com'||h.endsWith('.push.apple.com')||h.endsWith('.notify.windows.com'));
 }catch{return false}
}
export function validPushSubscription(input){
 if(!validPushEndpoint(input?.endpoint))throw new Error('El servicio de notificaciones de este navegador no es compatible.');
 const {p256dh,auth}=input.keys||{};
 const bytes=(s,n)=>typeof s==='string'&&/^[A-Za-z0-9_-]+={0,2}$/.test(s)&&Buffer.from(s,'base64url').length===n;
 if(!bytes(p256dh,65)||!bytes(auth,16)||Buffer.from(p256dh,'base64url')[0]!==4)throw new Error('La suscripción de notificaciones no es válida.');
 return {endpoint:input.endpoint,p256dh,auth};
}
const short=(v,n=110)=>Array.from(String(v||'').trim()).slice(0,n).join('');
const disciplineUrl=(kind,id)=>'/?tab='+ (kind==='crown'?'crowns':'records')+'&discipline='+Number(id);
export function activityMessage(action,actor,outcome,context={}){
 const name=short(actor,60)||'Un participante';
 const sport=short(context.discipline_name||outcome?.sport,80);
 const type=context.kind==='crown'?'corona':'récord';
 const url=()=>{
   if(context.discipline_id&&context.kind)return disciplineUrl(context.kind,context.discipline_id);
   if(context.discipline_id)return '/';
   return '/';
 };
 if(action==='profile_join')return {title:'Nuevo participante',body:name+' se sumó a las Olimpiadas El Regreso.',url:'/'};
 if(action==='comment_add'&&outcome?.comment){
   const c=outcome.comment;
   return {title:name+' comentó en '+short(c.discipline_name,70),body:short(c.body,130),url:disciplineUrl(c.kind,c.discipline_id)+'&comments=1'};
 }
 if(action==='comment_moderate'&&outcome?.comment)return {title:'Comentarios de El Regreso',body:outcome.comment.hidden?'El Comité moderó un comentario.':'El Comité restauró un comentario.',url:'/'};
 if(action==='challenge_accept'&&!outcome?.existing)return {title:'⚔️ ¡Desafío aceptado!',body:short(outcome.champion,80)+' aceptó el desafío de '+short(outcome.challenger,80)+' por la corona de '+sport+'. ¡Que gane el mejor!',url:disciplineUrl('crown',context.discipline_id)+'&challenge='+encodeURIComponent(outcome.id)};
 if(action==='challenge'&&!outcome?.existing)return {title:'⚔️ Nuevo desafío',body:name+' desafió a '+short(outcome.champion,80)+' en '+sport+'.',url:disciplineUrl('crown',context.discipline_id)};
 if(action==='submit')return {title:'Nueva solicitud de '+type,body:name+' registró una '+(type==='corona'?'corona':'marca')+' en '+sport+'. Pendiente del Comité.',url:url()};
 if(['official_create','official_edit','review','rectify'].includes(action)){
   if(context.status==='approved')return {title:(type==='corona'?'👑 Corona':'🏆 Récord')+' '+(action==='official_create'||action==='review'?'oficial':'actualizado'),body:short(context.athlete_name,90)+' · '+sport+(context.kind==='mark'&&context.value!=null?' · '+Number(context.value).toLocaleString('es-AR',{maximumFractionDigits:3})+(context.unit?' '+short(context.unit,25):''):'')+'.',url:url()};
   if(context.status==='revoked')return {title:'Registro anulado',body:'El Comité actualizó '+sport+'.',url:url()};
   if(action==='review')return {title:'Solicitud revisada',body:'El Comité revisó una solicitud de '+sport+'.',url:url()};
   if(action==='rectify')return {title:'Solicitud corregida',body:'El Comité corrigió una solicitud de '+sport+'.',url:url()};
 }
 if(action==='discipline'||action==='edit_discipline')return {title:action==='discipline'?'Nueva disciplina':'Disciplina actualizada',body:sport,url:'/'};
 return null;
}
