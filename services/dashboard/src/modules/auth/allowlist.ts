/** FR-01: a verified email in one of the allowed domains. */
export function isAllowedEmail(email: string | undefined, verified: boolean | undefined, domains: string[]): boolean {
  if (!email || verified !== true) return false;
  const domain = email.toLowerCase().split('@')[1];
  return Boolean(domain) && domains.includes(domain);
}
