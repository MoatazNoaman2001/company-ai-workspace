import type { ApprovalStatus } from '../governance/types';

export type Tone = 'wait' | 'ok' | 'bad' | 'muted';

/** Plain-language status for users. */
export const STATUS: Record<ApprovalStatus, { label: string; tone: Tone; explain: string }> = {
  pending: { label: 'Waiting for you', tone: 'wait', explain: 'Nothing has happened yet. Confirm to run it, or reject it.' },
  approved: { label: 'Confirmed', tone: 'wait', explain: 'Confirmed; running now.' },
  executing: { label: 'Running', tone: 'wait', explain: 'Running now.' },
  executed: { label: 'Done', tone: 'ok', explain: 'Done.' },
  failed: { label: 'Failed', tone: 'bad', explain: 'You confirmed it, but the target system refused or failed.' },
  rejected: { label: 'Rejected', tone: 'muted', explain: 'Rejected. Nothing was changed.' },
  expired: { label: 'Expired', tone: 'muted', explain: 'Not confirmed in time. Nothing was changed. Ask the assistant to prepare it again.' },
  stale: { label: 'Out of date', tone: 'muted', explain: 'The data changed after it was prepared (for example a price). Nothing was changed. Ask the assistant to prepare it again.' },
};

export const ACTION_LABEL: Record<string, string> = {
  'erpnext/create_quotation': 'ERPNext quotation',
};

export const actionLabel = (connector: string, action: string) => ACTION_LABEL[`${connector}/${action}`] ?? `${connector} ${action.replace(/_/g, ' ')}`;
