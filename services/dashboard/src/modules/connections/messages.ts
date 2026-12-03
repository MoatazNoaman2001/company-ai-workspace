/**
 * Messages shown after the provider sends the user back. Only these fixed codes travel in the URL, so the page
 * never displays text taken from the query string.
 */
export const CONNECT_RESULT: Record<string, { tone: 'ok' | 'error'; title: string; text: string }> = {
  connected: { tone: 'ok', title: 'Connected', text: 'Actions you confirm will now run with this account.' },
  disconnected: { tone: 'ok', title: 'Disconnected', text: 'The stored sign-in was deleted and revoked.' },
  access_denied: { tone: 'error', title: 'Not connected', text: 'You did not allow access, so nothing was connected.' },
  invalid_state: { tone: 'error', title: 'Link expired', text: 'That sign-in link expired or was already used. Click Connect again.' },
  grant_refused: { tone: 'error', title: 'Sign-in refused', text: 'The system refused the sign-in. Click Connect again.' },
  account_mismatch: { tone: 'error', title: 'Wrong account', text: 'You signed in with an account that is not yours. Sign out there, then connect with your own account.' },
  provider_unavailable: { tone: 'error', title: 'Not reachable', text: 'The system is not reachable right now. Try again later.' },
  not_available: { tone: 'error', title: 'Not set up', text: 'This connection is not set up on this server.' },
  error: { tone: 'error', title: 'Connecting failed', text: 'Something went wrong. Try again.' },
};

export const resultCode = (code: string | undefined) => (code && code in CONNECT_RESULT ? code : 'error');

/** What each connector is used for, in plain words. */
export const CONNECTOR_INFO: Record<string, { title: string; summary: string; can: string[]; note: string }> = {
  erpnext: {
    title: 'ERPNext',
    summary: 'Runs the actions you confirm, such as creating a draft quotation, as you in ERPNext.',
    can: [
      'Create the drafts you confirm, under your own ERPNext user',
      'Re-check prices and customer tier at the moment you confirm',
      'Only what your ERPNext role allows — nothing more',
    ],
    note: 'Reading data in chat uses a separate ERPNext connection, in the chat’s MCP menu.',
  },
};
