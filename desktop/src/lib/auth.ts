/**
 * Optional HTTP Basic auth. Set APP_PASSWORD (and optionally APP_USER) before deploying
 * anywhere public: with service-account credentials, anyone who can reach the app can edit the sheet.
 */
export function isAuthorized(authorization: string | null): boolean {
  const password = process.env.APP_PASSWORD;
  if (!password) return true;
  if (!authorization?.startsWith("Basic ")) return false;
  const decoded = atob(authorization.slice(6));
  const i = decoded.indexOf(":");
  const user = decoded.slice(0, i);
  const pass = decoded.slice(i + 1);
  if (i < 0) return false;
  return pass === password && (!process.env.APP_USER || user === process.env.APP_USER);
}
