import { COOKIE } from '../../lib/auth.mjs';

export function GET({ cookies, redirect }) {
  cookies.delete(COOKIE, { path: '/' });
  return redirect('/entrar');
}
