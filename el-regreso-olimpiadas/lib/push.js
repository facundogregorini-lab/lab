import webpush from 'web-push';
import {db} from './db.js';
import {activityMessage,validPushEndpoint} from './notification-rules.js';

export function pushConfigured(){
 return !!(process.env.VAPID_PUBLIC_KEY&&process.env.VAPID_PRIVATE_KEY&&process.env.OLYMPIC_ADMIN_EMAIL);
}
export async function sendPush(subscription,message){
 if(!pushConfigured())throw new Error('Notificaciones pendientes de configurar.');
 if(!validPushEndpoint(subscription.endpoint))throw new Error('Servicio de notificaciones inválido.');
 return webpush.sendNotification({endpoint:subscription.endpoint,keys:{p256dh:subscription.p256dh,auth:subscription.auth_key}},
 JSON.stringify(message),{vapidDetails:{subject:'mailto:'+process.env.OLYMPIC_ADMIN_EMAIL.trim(),publicKey:process.env.VAPID_PUBLIC_KEY,privateKey:process.env.VAPID_PRIVATE_KEY},TTL:86400,urgency:'normal',timeout:8000});
}
export async function queueActivity(c,b,result,profile){
 const action=b.action;
 let context={};
 if(action==='challenge')context={discipline_id:Number(b.discipline_id),kind:'crown',discipline_name:result.sport};
 else if(action==='challenge_accept'&&!result.existing)context={discipline_id:Number(result.discipline_id),kind:'crown',discipline_name:result.sport};
 else if(['submit','official_create','official_edit','review','rectify'].includes(action)){
   context=(await c.query('SELECT r.discipline_id,r.kind,r.value,r.status,d.name AS discipline_name,d.unit,p.name AS athlete_name FROM er_results r JOIN er_disciplines d ON d.id=r.discipline_id JOIN er_profiles p ON p.id=r.athlete_id WHERE r.id=$1',[result.id])).rows[0]||{};
 }else if(['discipline','edit_discipline'].includes(action)){
   context=(await c.query('SELECT id AS discipline_id,name AS discipline_name FROM er_disciplines WHERE id=$1',[result.id])).rows[0]||{};
 }
 const msg=activityMessage(action,profile.name,result,context);
 if(!msg)return null;
 const event=(await c.query('INSERT INTO er_activity(actor_id,action,title,body,url) VALUES($1,$2,$3,$4,$5) RETURNING id',[profile.id,action,msg.title,msg.body,msg.url])).rows[0];
 await c.query('INSERT INTO er_push_deliveries(event_id,subscription_id) SELECT $1,id FROM er_push_subscriptions WHERE enabled ON CONFLICT DO NOTHING',[event.id]);
 return event.id;
}
async function claimPending(eventId=null){
 return (await db().query(`WITH picked AS (
   SELECT d.event_id,d.subscription_id FROM er_push_deliveries d JOIN er_push_subscriptions s ON s.id=d.subscription_id
   WHERE s.enabled AND ($1::uuid IS NULL OR d.event_id=$1) AND d.attempts<3 AND ((d.state='pending' AND d.next_attempt<=now()) OR (d.state='sending' AND d.attempted_at<now()-interval '2 minutes'))
   ORDER BY d.next_attempt LIMIT 40 FOR UPDATE OF d SKIP LOCKED
 ),claimed AS (
   UPDATE er_push_deliveries d SET state='sending',attempts=d.attempts+1,attempted_at=now()
   FROM picked p WHERE d.event_id=p.event_id AND d.subscription_id=p.subscription_id
   RETURNING d.event_id,d.subscription_id,d.attempts
 )
 SELECT c.*,s.endpoint,s.p256dh,s.auth_key,a.title,a.body,a.url FROM claimed c JOIN er_push_subscriptions s ON s.id=c.subscription_id JOIN er_activity a ON a.id=c.event_id`,[eventId])).rows;
}
async function deliver(row){
 try{
   await sendPush(row,{title:row.title,body:row.body,url:row.url,tag:'er-'+row.event_id});
   await db().query("UPDATE er_push_deliveries SET state='sent',completed_at=now(),last_status=201 WHERE event_id=$1 AND subscription_id=$2",[row.event_id,row.subscription_id]);
 }catch(err){
   const status=Number(err.statusCode)||0,expired=status===404||status===410;
   if(expired)await db().query('UPDATE er_push_subscriptions SET enabled=false,updated_at=now() WHERE id=$1',[row.subscription_id]);
   const retry=!expired&&row.attempts<3&&(status===0||status===429||status>=500);
   await db().query("UPDATE er_push_deliveries SET state=$3,next_attempt=now()+interval '1 minute',completed_at=CASE WHEN $3='failed' THEN now() ELSE NULL END,last_status=$4 WHERE event_id=$1 AND subscription_id=$2",[row.event_id,row.subscription_id,retry?'pending':'failed',status]);
   if(!expired)console.warn('Olympics push delivery:',status||'network error');
 }
}
export async function dispatchPending(eventId=null){
 if(!pushConfigured())return;
 // Reclaim abandoned sends, and let multiple requests safely drain different rows.
 const start=Date.now();
 for(let batch=0;batch<5&&Date.now()-start<40000;batch++){
   const rows=await claimPending(eventId);
   for(let i=0;i<rows.length;i+=10)await Promise.allSettled(rows.slice(i,i+10).map(deliver));
   if(rows.length<40)break;
 }
}
