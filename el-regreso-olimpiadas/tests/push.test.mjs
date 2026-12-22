import test from 'node:test';
import assert from 'node:assert/strict';
import {createECDH,randomBytes} from 'node:crypto';
import webpush from 'web-push';
test('Web Push genera un mensaje cifrado y firmado para Apple y FCM sin enviar tráfico',()=>{
 const vapid=webpush.generateVAPIDKeys();
 const client=createECDH('prime256v1');client.generateKeys();
 const keys={p256dh:client.getPublicKey().toString('base64url'),auth:randomBytes(16).toString('base64url')};
 for(const endpoint of ['https://web.push.apple.com/example','https://fcm.googleapis.com/fcm/send/example']){
   const payload=JSON.stringify({title:'El Regreso',body:'Nuevo récord',url:'/?tab=records'});
   const details=webpush.generateRequestDetails({endpoint,keys},payload,{vapidDetails:{subject:'mailto:test@example.com',publicKey:vapid.publicKey,privateKey:vapid.privateKey},TTL:86400});
   assert.equal(details.headers['Content-Encoding'],'aes128gcm');
   assert.ok(details.headers.Authorization?.startsWith('vapid '));
   assert.ok(details.body.length>payload.length);
   assert.equal(details.method,'POST');
 }
});
