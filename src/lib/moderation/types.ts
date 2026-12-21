export type ModerationSubjectType =
  | 'game_log'
  | 'review'
  | 'profile'
  | 'group'
  | 'group_message'
  | 'bluesky_post'
  | 'user';

export type ModerationLabelKey =
  | 'harassment'
  | 'hate-speech'
  | 'threat'
  | 'doxxing'
  | 'self-harm'
  | 'sexual-content'
  | 'minor-safety-risk'
  | 'extremist-content'
  | 'scam-link'
  | 'malware-link'
  | 'spoiler'
  | 'major-spoiler'
  | 'ending-spoiler'
  | 'piracy'
  | 'cheat-distribution'
  | 'leaked-content'
  | 'nsfw-mod-content'
  | 'review-bombing'
  | 'ai-generated-review'
  | 'flashing-lights'
  | 'sensitive'
  | 'graphic'
  | 'political'
  | 'off-topic'
  | 'spam'
  | 'low-quality';

export type ModerationSeverity = 'low' | 'medium' | 'high' | 'critical';

export type ModerationActionType =
  | 'allow'
  | 'label_only'
  | 'blur'
  | 'downrank'
  | 'limit'
  | 'hide'
  | 'reject'
  | 'escalate';

export type DiscoverabilityEffect =
  | 'none'
  | 'warn'
  | 'downrank'
  | 'hide_from_trending'
  | 'hide_from_recommendations'
  | 'suppress_search'
  | 'remove';

export interface LabelDefinition {
  key: ModerationLabelKey;
  description: string;
  severity: ModerationSeverity;
  blurBehavior: 'none' | 'soft_blur' | 'hard_blur';
  defaultAction: ModerationActionType;
  discoverabilityEffect: DiscoverabilityEffect;
}

export interface ModerationLabel {
  key: ModerationLabelKey;
  confidence: number;
  reason: string;
  severity: ModerationSeverity;
}

export interface ModerationSubjectRef {
  subjectType: ModerationSubjectType;
  subjectId: string;
  authorDid?: string;
  uri?: string;
}

export interface ModerationInput extends ModerationSubjectRef {
  text?: string;
  links?: string[];
  imageUrls?: string[];
  metadata?: Record<string, unknown>;
}

export interface ModerationDecision {
  action: ModerationActionType;
  labels: ModerationLabel[];
  discoverability: DiscoverabilityEffect[];
  reasons: string[];
  spamScore: number;
  toxicityScore: number;
  requiresModeratorReview: boolean;
  normalizedText: string;
  language: string;
}

export interface ModerationReport {
  id: string;
  subjectType: ModerationSubjectType;
  subjectId: string;
  reportedUserDid?: string;
  reporterDid?: string;
  reason:
    | 'spam'
    | 'harassment'
    | 'hate_speech'
    | 'threat'
    | 'piracy'
    | 'cheating_marketplace'
    | 'malware'
    | 'self_harm'
    | 'sexual_content'
    | 'child_safety'
    | 'doxxing'
    | 'misinformation'
    | 'extremist_content'
    | 'other';
  description?: string;
  evidence?: Record<string, unknown>;
  status: 'open' | 'triaged' | 'actioned' | 'dismissed';
  createdAt: string;
}

export interface ModerationActionRecord {
  id: string;
  subjectType: ModerationSubjectType;
  subjectId: string;
  action: ModerationActionType;
  labels: ModerationLabelKey[];
  moderatorDid?: string;
  notes?: string;
  metadata?: Record<string, unknown>;
  createdAt: string;
}

export interface ModerationAuditEntry {
  id: string;
  eventType:
    | 'pipeline_decision'
    | 'report_created'
    | 'action_created'
    | 'report_status_updated'
    | 'admin_content_deleted'
    | 'admin_subject_hidden'
    | 'admin_record_moderated'
    | 'delegated_session_saved'
    | 'delegated_session_deleted'
    | 'steam_auth_started'
    | 'steam_auth_completed';
  subjectType?: ModerationSubjectType | string;
  subjectId?: string;
  payload: Record<string, unknown>;
  createdAt: string;
}
