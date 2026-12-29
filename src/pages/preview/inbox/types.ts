import type { CotItem, CotLocale } from '../../../components/cot/types';

export type InboxChannel = 'official' | 'coworker' | 'coworkers' | 'human' | 'external';

export type InboxState = 'unread' | 'read' | 'snoozed' | 'archived';

export type InboxPriority = 'normal' | 'attention';

export type InboxSourceRef = {
  kind: 'thread' | 'coworker' | 'artifact' | 'note' | 'connector' | 'process';
  label: string;
};

export type InboxDiffLine = {
  type: 'ctx' | 'add' | 'del';
  text: string;
};

export type InboxPayload =
  | {
      kind: 'official';
      subtitle: string;
      heroCaption?: string;
      heroDuration?: string;
      body: string;
      resources: Array<{ label: string; meta: string }>;
    }
  | {
      kind: 'coworker';
      scope: string;
      summary: string;
      approvalTier?: 'L2' | 'L3';
      diffTarget?: string;
      diffLines?: InboxDiffLine[];
      driftNotice?: { source: string; fromRev: string; toRev: string };
      canApprove?: boolean;
      canReply?: boolean;
    }
  | {
      kind: 'coworkers';
      topology: string;
      primitive: 'Challenge' | 'Handoff' | 'Digest';
      summary: string;
      disputeNote?: string;
      cot: CotItem[];
    }
  | {
      kind: 'human';
      mentionContext: string;
      body: string;
      actionLabel?: string;
      canReply: boolean;
    }
  | {
      kind: 'external';
      service: 'gcal' | 'github' | 'notion';
      health: 'active' | 'degraded';
      reasonCode?: string;
      summary: string;
      fields: Array<{ key: string; value: string }>;
      ctaLabel: string;
    };

export type InboxItem = {
  id: string;
  channel: InboxChannel;
  priority: InboxPriority;
  initialState: InboxState;
  timeAgo: string;
  title: Record<CotLocale, string>;
  preview: Record<CotLocale, string>;
  sender: {
    name: string;
    subtitle?: string;
    /** Used for coworker / coworkers via existing CoworkerAvatar component. */
    coworkerIds?: string[];
    /** Used for human circular initials. */
    initials?: string;
    /** Used for external rounded-square service badge. */
    service?: 'gcal' | 'github' | 'notion';
  };
  sourceRef?: InboxSourceRef;
  payload: Record<CotLocale, InboxPayload>;
};
