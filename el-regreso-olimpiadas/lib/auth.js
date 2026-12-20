import { createNeonAuth } from '@neon/auth/next/server';
// Lazy creation makes builds possible without production secrets.
let singleton;
export function getAuth() {
  if (!singleton) {
    const baseUrl = process.env.NEON_AUTH_BASE_URL;
    const secret = process.env.NEON_AUTH_COOKIE_SECRET;
    if (!baseUrl || !secret) throw new Error('Configuración de acceso pendiente.');
    singleton = createNeonAuth({baseUrl, cookies:{secret}});
  }
  return singleton;
}
export async function authenticatedUser() {
  const {data:session} = await getAuth().getSession();
  const user=session?.user;
  return user?.emailVerified && user?.email && user?.id ? user : null;
}
export function isAdmin(user) {
  return Boolean(user?.emailVerified && process.env.OLYMPIC_ADMIN_EMAIL && user.email?.toLowerCase() === process.env.OLYMPIC_ADMIN_EMAIL.trim().toLowerCase());
}
