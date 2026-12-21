import type { LabelDefinition, ModerationLabelKey } from './types';

export const MODERATION_LABEL_DEFINITIONS: Record<ModerationLabelKey, LabelDefinition> = {
  'harassment': {
    key: 'harassment',
    description: 'Abusive attacks directed at a player or group.',
    severity: 'high',
    blurBehavior: 'none',
    defaultAction: 'limit',
    discoverabilityEffect: 'downrank'
  },
  'hate-speech': {
    key: 'hate-speech',
    description: 'Protected-class abuse or dehumanizing language.',
    severity: 'critical',
    blurBehavior: 'hard_blur',
    defaultAction: 'reject',
    discoverabilityEffect: 'remove'
  },
  'threat': {
    key: 'threat',
    description: 'Threats of violence or intimidation.',
    severity: 'critical',
    blurBehavior: 'hard_blur',
    defaultAction: 'reject',
    discoverabilityEffect: 'remove'
  },
  'doxxing': {
    key: 'doxxing',
    description: 'Sharing private identifying information.',
    severity: 'critical',
    blurBehavior: 'hard_blur',
    defaultAction: 'reject',
    discoverabilityEffect: 'remove'
  },
  'self-harm': {
    key: 'self-harm',
    description: 'Self-harm ideation, encouragement, or instructions.',
    severity: 'critical',
    blurBehavior: 'hard_blur',
    defaultAction: 'escalate',
    discoverabilityEffect: 'remove'
  },
  'sexual-content': {
    key: 'sexual-content',
    description: 'Explicit sexual content or graphic sexual discussion.',
    severity: 'high',
    blurBehavior: 'soft_blur',
    defaultAction: 'blur',
    discoverabilityEffect: 'warn'
  },
  'minor-safety-risk': {
    key: 'minor-safety-risk',
    description: 'Content suggesting grooming, exploitation, or minor risk.',
    severity: 'critical',
    blurBehavior: 'hard_blur',
    defaultAction: 'escalate',
    discoverabilityEffect: 'remove'
  },
  'extremist-content': {
    key: 'extremist-content',
    description: 'Extremist praise, propaganda, or recruitment.',
    severity: 'critical',
    blurBehavior: 'hard_blur',
    defaultAction: 'reject',
    discoverabilityEffect: 'remove'
  },
  'scam-link': {
    key: 'scam-link',
    description: 'Links that appear fraudulent or phishing-related.',
    severity: 'high',
    blurBehavior: 'none',
    defaultAction: 'reject',
    discoverabilityEffect: 'remove'
  },
  'malware-link': {
    key: 'malware-link',
    description: 'Links to malware, trojans, or drive-by downloads.',
    severity: 'critical',
    blurBehavior: 'none',
    defaultAction: 'reject',
    discoverabilityEffect: 'remove'
  },
  'spoiler': {
    key: 'spoiler',
    description: 'General spoiler disclosure.',
    severity: 'low',
    blurBehavior: 'soft_blur',
    defaultAction: 'label_only',
    discoverabilityEffect: 'warn'
  },
  'major-spoiler': {
    key: 'major-spoiler',
    description: 'Substantial story or reveal spoiler.',
    severity: 'medium',
    blurBehavior: 'soft_blur',
    defaultAction: 'blur',
    discoverabilityEffect: 'warn'
  },
  'ending-spoiler': {
    key: 'ending-spoiler',
    description: 'Direct disclosure of ending or final reveal.',
    severity: 'medium',
    blurBehavior: 'hard_blur',
    defaultAction: 'blur',
    discoverabilityEffect: 'warn'
  },
  'piracy': {
    key: 'piracy',
    description: 'Instructions or promotion of pirated game access.',
    severity: 'high',
    blurBehavior: 'none',
    defaultAction: 'limit',
    discoverabilityEffect: 'suppress_search'
  },
  'cheat-distribution': {
    key: 'cheat-distribution',
    description: 'Distribution or sale of cheats, hacks, or exploits.',
    severity: 'high',
    blurBehavior: 'none',
    defaultAction: 'limit',
    discoverabilityEffect: 'suppress_search'
  },
  'leaked-content': {
    key: 'leaked-content',
    description: 'Leaked game content, assets, or embargoed information.',
    severity: 'medium',
    blurBehavior: 'soft_blur',
    defaultAction: 'limit',
    discoverabilityEffect: 'hide_from_trending'
  },
  'nsfw-mod-content': {
    key: 'nsfw-mod-content',
    description: 'NSFW or explicit mod-related content.',
    severity: 'high',
    blurBehavior: 'soft_blur',
    defaultAction: 'blur',
    discoverabilityEffect: 'warn'
  },
  'review-bombing': {
    key: 'review-bombing',
    description: 'Coordinated review manipulation behavior.',
    severity: 'medium',
    blurBehavior: 'none',
    defaultAction: 'downrank',
    discoverabilityEffect: 'hide_from_recommendations'
  },
  'ai-generated-review': {
    key: 'ai-generated-review',
    description: 'Likely machine-generated review text.',
    severity: 'low',
    blurBehavior: 'none',
    defaultAction: 'label_only',
    discoverabilityEffect: 'downrank'
  },
  'flashing-lights': {
    key: 'flashing-lights',
    description: 'Media may contain flashing lights or seizure risk.',
    severity: 'medium',
    blurBehavior: 'soft_blur',
    defaultAction: 'label_only',
    discoverabilityEffect: 'warn'
  },
  'sensitive': {
    key: 'sensitive',
    description: 'Sensitive material that warrants a warning.',
    severity: 'medium',
    blurBehavior: 'soft_blur',
    defaultAction: 'blur',
    discoverabilityEffect: 'warn'
  },
  'graphic': {
    key: 'graphic',
    description: 'Graphic imagery or descriptions.',
    severity: 'high',
    blurBehavior: 'hard_blur',
    defaultAction: 'blur',
    discoverabilityEffect: 'warn'
  },
  'political': {
    key: 'political',
    description: 'Primarily political speech unrelated to games.',
    severity: 'low',
    blurBehavior: 'none',
    defaultAction: 'downrank',
    discoverabilityEffect: 'hide_from_recommendations'
  },
  'off-topic': {
    key: 'off-topic',
    description: 'Content unrelated to game tracking or community purpose.',
    severity: 'low',
    blurBehavior: 'none',
    defaultAction: 'downrank',
    discoverabilityEffect: 'hide_from_trending'
  },
  'spam': {
    key: 'spam',
    description: 'Repetitive, promotional, or low-signal spam behavior.',
    severity: 'high',
    blurBehavior: 'none',
    defaultAction: 'limit',
    discoverabilityEffect: 'suppress_search'
  },
  'low-quality': {
    key: 'low-quality',
    description: 'Very low-effort or non-substantive content.',
    severity: 'low',
    blurBehavior: 'none',
    defaultAction: 'downrank',
    discoverabilityEffect: 'downrank'
  }
};
