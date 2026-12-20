export default function manifest() {
  return {
    id:'/', name:'Olimpiadas Mundiales El Regreso', short_name:'El Regreso',
    description:'Récords, coronas y desafíos de El Regreso', lang:'es-AR',
    start_url:'/', scope:'/', display:'standalone', orientation:'any',
    background_color:'#faf9f5', theme_color:'#123353',
    icons:[
      {src:'/icon-192.png',sizes:'192x192',type:'image/png',purpose:'any'},
      {src:'/icon-512.png',sizes:'512x512',type:'image/png',purpose:'any'},
      {src:'/icon-maskable.png',sizes:'512x512',type:'image/png',purpose:'maskable'}
    ]
  };
}
