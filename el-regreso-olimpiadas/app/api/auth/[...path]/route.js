import {getAuth} from '../../../../lib/auth.js';
export const dynamic='force-dynamic';
async function proxy(req, ctx) { return getAuth().handler()[req.method](req,ctx); }
export {proxy as GET,proxy as POST,proxy as PUT,proxy as DELETE,proxy as PATCH};
