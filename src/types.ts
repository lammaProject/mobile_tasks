export type ActivityId = 'work' | 'study' | 'rest' | 'walk' | 'focusTest';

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
  rewardPoints: number;
  palette: ActivityPalette;
}

export interface ActivitySettings {
  startMinutes: number;
  endMinutes: number;
  lockMode: LockMode;
}

export type LockMode = 'none' | 'focus';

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
  activityOrder: ActivityId[];
  settings: Record<ActivityId, ActivitySettings>;
  sessionsByDate: Record<string, DaySessions>;
  purchases: PurchaseRecord[];
  activeFocusLock: FocusLockState | null;
}

export interface FocusLockState {
  activityId: ActivityId;
  sessionDateKey: string;
  startedAt: string;
  expectedEndAt: string;
  violatedAt: string | null;
}

export type ActivityPhase =
  | 'upcoming'
  | 'readyToStart'
  | 'inProgress'
  | 'readyToFinish'
  | 'missed'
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
  totalMinutes: number;
  totalDurationLabel: string;
}

export interface RewardOverview {
  totalPoints: number;
  spentPoints: number;
  availablePoints: number;
  bestDayCount: number;
  streaks: Record<ActivityId, number>;
}

export interface HistoryEntry {
  dateKey: string;
  label: string;
  completed: number;
  total: number;
}

export type NotificationActionKind = 'start' | 'finish' | 'missed';

export interface NotificationPayload {
  activityId: ActivityId;
  kind: NotificationActionKind;
}

export type StoreItemId = 'snack' | 'wb' | 'gift';

export interface StoreItem {
  id: StoreItemId;
  title: string;
  subtitle: string;
  description: string;
  price: number;
  accent: string;
}

export interface PurchaseRecord {
  id: string;
  storeItemId: StoreItemId;
  title: string;
  price: number;
  purchasedAt: string;
}
