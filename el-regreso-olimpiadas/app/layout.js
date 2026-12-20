import './globals.css';
export const metadata={
 title:'Olimpiadas Mundiales · El Regreso',
 description:'Récords, coronas y desafíos de El Regreso',
 applicationName:'El Regreso',
 robots:{index:false,follow:false},
 appleWebApp:{capable:true,title:'El Regreso',statusBarStyle:'default'},
 icons:{icon:'/icon-192.png',apple:'/apple-touch-icon.png'}
};
export const viewport={width:'device-width',initialScale:1,themeColor:'#123353',viewportFit:'cover'};
export default function Layout({children}){return <html lang="es"><body>{children}</body></html>}
