export type ActivityId = 'work' | 'study' | 'rest' | 'walk';

export interface ActivityPalette {
  gradient: readonly [string, string];
  accent: string;
  glow: string;
  tagBackground: string;
}

export interface ActivityDefinition {
  id: ActivityId;
  title: string;
  subtitle: string;
  description: string;
  defaultStartMinutes: number;
  defaultEndMinutes: number;
  palette: ActivityPalette;
}

export interface ActivitySettings {
  startMinutes: number;
  endMinutes: number;
}

export type SessionStatus = 'pending' | 'inProgress' | 'completed' | 'skipped';

export interface SessionRecord {
  activityId: ActivityId;
  status: SessionStatus;
  startedAt: string | null;
  finishedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export type DaySessions = Record<ActivityId, SessionRecord>;

export interface AppState {
  settings: Record<ActivityId, ActivitySettings>;
  sessionsByDate: Record<string, DaySessions>;
}

export type ActivityPhase =
  | 'upcoming'
  | 'readyToStart'
  | 'inProgress'
  | 'readyToFinish'
  | 'overdueStart'
  | 'completed'
  | 'skipped';

export interface DailyProgress {
  completedCount: number;
  activeCount: number;
  openCount: number;
  phases: Record<ActivityId, ActivityPhase>;
}

export interface StatsOverview {
  completedCount: number;
  skippedCount: number;
  totalMinutes: number;
  totalDurationLabel: string;
}

export interface HistoryEntry {
  dateKey: string;
  label: string;
  completed: number;
  skipped: number;
  total: number;
}

export type NotificationActionKind = 'start' | 'finish';

export interface NotificationPayload {
  activityId: ActivityId;
  kind: NotificationActionKind;
}
