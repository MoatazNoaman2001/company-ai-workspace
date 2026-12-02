/**
 * Messages shown after the provider sends the user back. Only these fixed codes travel in the URL, so the page
 * never displays text taken from the query string.
 */
export const CONNECT_RESULT: Record<string, { tone: 'ok' | 'error'; text: string }> = {
  connected: { tone: 'ok', text: 'Connected. Actions you confirm will now run with this account.' },
  disconnected: { tone: 'ok', text: 'Disconnected. The stored sign-in was deleted and revoked.' },
  access_denied: { tone: 'error', text: 'You did not allow access, so nothing was connected.' },
  invalid_state: { tone: 'error', text: 'That sign-in link expired or was already used. Click Connect again.' },
  grant_refused: { tone: 'error', text: 'The system refused the sign-in. Click Connect again.' },
  account_mismatch: { tone: 'error', text: 'You signed in with a different account than your own. Sign out there, then connect with your own account.' },
  provider_unavailable: { tone: 'error', text: 'The system is not reachable right now. Try again later.' },
  not_available: { tone: 'error', text: 'This connection is not set up on this server.' },
  error: { tone: 'error', text: 'Connecting failed. Try again.' },
};

export const resultCode = (code: string | undefined) => (code && code in CONNECT_RESULT ? code : 'error');
