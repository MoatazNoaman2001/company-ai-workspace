import { Ban, CircleCheck, CircleDashed, CircleX, Clock3, History, LoaderCircle, type LucideIcon } from 'lucide-react';
import type { ApprovalStatus } from '../governance/types';

export type Tone = 'wait' | 'ok' | 'bad' | 'muted' | 'busy';

/** Plain-language status for users: label, icon and tone together, so state is never shown by color alone. */
export const STATUS: Record<ApprovalStatus, { label: string; tone: Tone; icon: LucideIcon; explain: string }> = {
  pending: { label: 'Waiting for you', tone: 'wait', icon: Clock3, explain: 'Nothing has happened yet. Confirm to run it, or reject it.' },
  approved: { label: 'Confirmed', tone: 'busy', icon: LoaderCircle, explain: 'Confirmed; running now.' },
  executing: { label: 'Running', tone: 'busy', icon: LoaderCircle, explain: 'Running now.' },
  executed: { label: 'Done', tone: 'ok', icon: CircleCheck, explain: 'Done.' },
  failed: { label: 'Failed', tone: 'bad', icon: CircleX, explain: 'You confirmed it, but the target system refused or failed.' },
  rejected: { label: 'Rejected', tone: 'muted', icon: Ban, explain: 'Rejected. Nothing was changed.' },
  expired: { label: 'Expired', tone: 'muted', icon: CircleDashed, explain: 'Not confirmed in time. Nothing was changed. Ask the assistant to prepare it again.' },
  stale: { label: 'Out of date', tone: 'muted', icon: History, explain: 'The data changed after it was prepared (for example a price). Nothing was changed. Ask the assistant to prepare it again.' },
};

export const ACTION_LABEL: Record<string, string> = {
  'erpnext/create_quotation': 'ERPNext quotation',
};

export const actionLabel = (connector: string, action: string) =>
  ACTION_LABEL[`${connector}/${action}`] ?? `${connector} ${action.replace(/_/g, ' ')}`;

export const RISK: Record<'low' | 'medium' | 'high', { label: string; explain: string }> = {
  low: { label: 'Low risk', explain: 'Within the pricing policy and the self-confirm limit, so you can confirm it yourself.' },
  medium: { label: 'Medium risk', explain: 'Needs a department approver.' },
  high: { label: 'High risk', explain: 'Needs the department approver and Finance.' },
};
