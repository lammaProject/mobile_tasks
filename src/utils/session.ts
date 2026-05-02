import type {
  ActivityDefinition,
  ActivityId,
  ActivityPhase,
  ActivitySettings,
  AppState,
  DailyProgress,
  DaySessions,
  FocusLockState,
  HistoryEntry,
  LockMode,
  PurchaseRecord,
  RewardOverview,
  SessionRecord,
  StatsOverview,
  StoreItem,
  StoreItemId,
} from '../types';
import { MISSED_AFTER_START_MINUTES } from '../constants/rules';
import {
  dateAtMinutes,
  formatDuration,
  formatShortDateFromKey,
  getDateKey,
  getMinutesSinceMidnight,
  isScheduleValid,
} from './time';

const TEST_FOCUS_ACTIVITY_ID: ActivityId = 'focusTest';
const TEST_FOCUS_DURATION_MINUTES = 2;

function createSessionRecord(activityId: ActivityId, now: Date): SessionRecord {
  const isoNow = now.toISOString();

  return {
    activityId,
    status: 'pending',
    startedAt: null,
    finishedAt: null,
    createdAt: isoNow,
    updatedAt: isoNow,
  };
}

function cloneDaySessions(daySessions: Partial<DaySessions>): DaySessions {
  const nextSessions = {} as DaySessions;

  for (const [activityId, session] of Object.entries(daySessions) as [ActivityId, SessionRecord][]) {
    nextSessions[activityId] = { ...session };
  }

  return nextSessions;
}

function arraysEqual(left: readonly ActivityId[], right: readonly ActivityId[]): boolean {
  return left.length === right.length && left.every((value, index) => value === right[index]);
}

function buildFocusLockState(
  activityId: ActivityId,
  settings: ActivitySettings,
  now: Date,
): FocusLockState {
  return {
    activityId,
    sessionDateKey: getDateKey(now),
    startedAt: now.toISOString(),
    expectedEndAt: dateAtMinutes(now, settings.endMinutes).toISOString(),
    violatedAt: null,
  };
}

function buildDefaultActivitySettings(
  definition: ActivityDefinition,
  now: Date,
): ActivitySettings {
  if (definition.id !== TEST_FOCUS_ACTIVITY_ID) {
    return {
      startMinutes: definition.defaultStartMinutes,
      endMinutes: definition.defaultEndMinutes,
      lockMode: 'none',
    };
  }

  const currentMinutes = getMinutesSinceMidnight(now);
  const startMinutes = Math.min(currentMinutes, (24 * 60) - TEST_FOCUS_DURATION_MINUTES - 1);
  const endMinutes = startMinutes + TEST_FOCUS_DURATION_MINUTES;

  return {
    startMinutes,
    endMinutes,
    lockMode: 'focus',
  };
}

export function getDefaultActivityOrder(
  definitions: readonly ActivityDefinition[],
): ActivityId[] {
  return definitions.map((definition) => definition.id);
}

export function normalizeActivityOrder(
  order: readonly ActivityId[] | undefined,
  definitions: readonly ActivityDefinition[],
): ActivityId[] {
  const fallbackOrder = getDefaultActivityOrder(definitions);

  if (!order || order.length === 0) {
    return fallbackOrder;
  }

  const allowedIds = new Set<ActivityId>(fallbackOrder);
  const seenIds = new Set<ActivityId>();
  const normalizedOrder: ActivityId[] = [];

  for (const activityId of order) {
    if (allowedIds.has(activityId) && !seenIds.has(activityId)) {
      normalizedOrder.push(activityId);
      seenIds.add(activityId);
    }
  }

  for (const activityId of fallbackOrder) {
    if (!seenIds.has(activityId)) {
      normalizedOrder.push(activityId);
    }
  }

  return normalizedOrder;
}

export function createInitialAppState(
  definitions: readonly ActivityDefinition[],
  now: Date,
): AppState {
  const settings = {} as AppState['settings'];
  const todaySessions = {} as DaySessions;

  for (const definition of definitions) {
    settings[definition.id] = buildDefaultActivitySettings(definition, now);
    todaySessions[definition.id] = createSessionRecord(definition.id, now);
  }

  return {
    activityOrder: getDefaultActivityOrder(definitions),
    settings,
    sessionsByDate: {
      [getDateKey(now)]: todaySessions,
    },
    purchases: [],
    activeFocusLock: null,
  };
}

export function ensureCurrentDay(
  state: AppState,
  definitions: readonly ActivityDefinition[],
  now: Date,
): AppState {
  const dateKey = getDateKey(now);
  let didChange = false;
  const normalizedOrder = normalizeActivityOrder(state.activityOrder, definitions);
  const nextSettings = { ...state.settings };
  const currentDaySource = state.sessionsByDate[dateKey];
  const nextDaySessions = currentDaySource ? cloneDaySessions(currentDaySource) : ({} as DaySessions);

  for (const definition of definitions) {
    if (!nextSettings[definition.id]) {
      nextSettings[definition.id] = buildDefaultActivitySettings(definition, now);
      didChange = true;
    } else if (!nextSettings[definition.id].lockMode) {
      nextSettings[definition.id] = {
        ...nextSettings[definition.id],
        lockMode: 'none',
      };
      didChange = true;
    }

    if (!nextDaySessions[definition.id]) {
      nextDaySessions[definition.id] = createSessionRecord(definition.id, now);
      didChange = true;
    }
  }

  if (!state.sessionsByDate[dateKey]) {
    didChange = true;
  }

  if (!arraysEqual(normalizedOrder, state.activityOrder ?? [])) {
    didChange = true;
  }

  let activeFocusLock = state.activeFocusLock ?? null;
  if (activeFocusLock) {
    const lockedSession =
      state.sessionsByDate[activeFocusLock.sessionDateKey]?.[activeFocusLock.activityId];
    if (activeFocusLock.sessionDateKey !== dateKey || lockedSession?.status !== 'inProgress') {
      activeFocusLock = null;
      didChange = true;
    }
  }

  if (!didChange) {
    return state;
  }

  return {
    activityOrder: normalizedOrder,
    settings: nextSettings,
    purchases: state.purchases ?? [],
    activeFocusLock,
    sessionsByDate: {
      ...state.sessionsByDate,
      [dateKey]: nextDaySessions,
    },
  };
}

export function derivePhase(
  session: SessionRecord,
  settings: ActivitySettings,
  now: Date,
): ActivityPhase {
  if (session.status === 'completed') {
    return 'completed';
  }

  if (session.status === 'skipped') {
    return 'skipped';
  }

  const currentMinutes = getMinutesSinceMidnight(now);

  if (session.status === 'inProgress') {
    return currentMinutes >= settings.endMinutes ? 'readyToFinish' : 'inProgress';
  }

  if (currentMinutes < settings.startMinutes) {
    return 'upcoming';
  }

  if (currentMinutes >= settings.startMinutes + MISSED_AFTER_START_MINUTES) {
    return 'missed';
  }

  return 'readyToStart';
}

function updateTodaySession(
  state: AppState,
  activityId: ActivityId,
  now: Date,
  updater: (session: SessionRecord) => SessionRecord,
): AppState {
  const dateKey = getDateKey(now);
  const currentDay = state.sessionsByDate[dateKey];

  if (!currentDay) {
    return state;
  }

  const nextDay = cloneDaySessions(currentDay);
  const currentSession = currentDay[activityId];
  const nextSession = updater(currentSession);

  if (nextSession === currentSession) {
    return state;
  }

  nextDay[activityId] = nextSession;

  return {
    ...state,
    sessionsByDate: {
      ...state.sessionsByDate,
      [dateKey]: nextDay,
    },
  };
}

export function startSession(state: AppState, activityId: ActivityId, now: Date): AppState {
  const nextState = updateTodaySession(state, activityId, now, (session) => {
    if (session.status !== 'pending') {
      return session;
    }

    const isoNow = now.toISOString();
    return {
      ...session,
      status: 'inProgress',
      startedAt: session.startedAt ?? isoNow,
      updatedAt: isoNow,
    };
  });

  if (nextState === state) {
    return state;
  }

  const settings = nextState.settings[activityId];
  if (settings.lockMode !== 'focus') {
    return nextState;
  }

  return {
    ...nextState,
    activeFocusLock: buildFocusLockState(activityId, settings, now),
  };
}

export function finishSession(state: AppState, activityId: ActivityId, now: Date): AppState {
  const nextState = updateTodaySession(state, activityId, now, (session) => {
    if (session.status !== 'inProgress') {
      return session;
    }

    const isoNow = now.toISOString();
    return {
      ...session,
      status: 'completed',
      finishedAt: isoNow,
      updatedAt: isoNow,
    };
  });

  if (nextState === state) {
    return state;
  }

  if (nextState.activeFocusLock?.activityId !== activityId) {
    return nextState;
  }

  return {
    ...nextState,
    activeFocusLock: null,
  };
}

export function applyPrimaryAction(
  state: AppState,
  definitions: readonly ActivityDefinition[],
  activityId: ActivityId,
  now: Date,
): AppState {
  const safeState = ensureCurrentDay(state, definitions, now);
  const dateKey = getDateKey(now);
  const session = safeState.sessionsByDate[dateKey][activityId];
  const settings = safeState.settings[activityId];
  const phase = derivePhase(session, settings, now);

  if (phase === 'readyToStart') {
    return startSession(safeState, activityId, now);
  }

  if (phase === 'readyToFinish') {
    return finishSession(safeState, activityId, now);
  }

  return safeState;
}

export function updateActivitySchedule(
  state: AppState,
  activityId: ActivityId,
  startMinutes: number,
  endMinutes: number,
  lockMode: LockMode,
): AppState {
  if (!isScheduleValid(startMinutes, endMinutes)) {
    return state;
  }

  return {
    ...state,
    settings: {
      ...state.settings,
      [activityId]: {
        startMinutes,
        endMinutes,
        lockMode,
      },
    },
  };
}

export function markFocusLockViolation(state: AppState, now: Date): AppState {
  if (!state.activeFocusLock || state.activeFocusLock.violatedAt) {
    return state;
  }

  return {
    ...state,
    activeFocusLock: {
      ...state.activeFocusLock,
      violatedAt: now.toISOString(),
    },
  };
}

export function updateActivityOrder(
  state: AppState,
  definitions: readonly ActivityDefinition[],
  order: readonly ActivityId[],
): AppState {
  const normalizedOrder = normalizeActivityOrder(order, definitions);

  if (arraysEqual(normalizedOrder, state.activityOrder)) {
    return state;
  }

  return {
    ...state,
    activityOrder: normalizedOrder,
  };
}

export function buildDailyProgress(
  state: AppState,
  definitions: readonly ActivityDefinition[],
  now: Date,
): DailyProgress {
  const dateKey = getDateKey(now);
  const sessions = state.sessionsByDate[dateKey];
  const phases = {} as DailyProgress['phases'];
  let completedCount = 0;
  let activeCount = 0;
  let openCount = 0;

  for (const definition of definitions) {
    const phase = derivePhase(sessions[definition.id], state.settings[definition.id], now);
    phases[definition.id] = phase;

    if (phase === 'completed' || phase === 'skipped' || phase === 'missed') {
      completedCount += phase === 'completed' ? 1 : 0;
      continue;
    }

    openCount += 1;
    if (phase === 'inProgress' || phase === 'readyToStart' || phase === 'readyToFinish') {
      activeCount += 1;
    }
  }

  return {
    completedCount,
    activeCount,
    openCount,
    phases,
  };
}

function getCompletedDurationMinutes(
  session: SessionRecord,
  settings: ActivitySettings,
): number {
  if (session.status !== 'completed') {
    return 0;
  }

  if (session.startedAt && session.finishedAt) {
    const diffMinutes = Math.round(
      (new Date(session.finishedAt).getTime() - new Date(session.startedAt).getTime()) / 60_000,
    );
    return diffMinutes > 0 ? diffMinutes : settings.endMinutes - settings.startMinutes;
  }

  return settings.endMinutes - settings.startMinutes;
}

export function buildStatsOverview(
  state: AppState,
  definitions: readonly ActivityDefinition[],
  _now: Date,
): StatsOverview {
  let completedCount = 0;
  let totalMinutes = 0;

  for (const [, daySessions] of Object.entries(state.sessionsByDate)) {
    for (const definition of definitions) {
      const session = daySessions[definition.id];
      const settings = state.settings[definition.id];

      if (session.status === 'completed') {
        completedCount += 1;
        totalMinutes += getCompletedDurationMinutes(session, settings);
      }
    }
  }

  return {
    completedCount,
    totalMinutes,
    totalDurationLabel: formatDuration(totalMinutes),
  };
}

export function buildRecentHistory(
  state: AppState,
  definitions: readonly ActivityDefinition[],
  _now: Date,
  limit: number,
): HistoryEntry[] {
  return Object.keys(state.sessionsByDate)
    .sort((left, right) => right.localeCompare(left))
    .slice(0, limit)
    .map((dateKey) => {
      const daySessions = state.sessionsByDate[dateKey];
      let completed = 0;

      for (const definition of definitions) {
        const session = daySessions[definition.id];

        if (session.status === 'completed') {
          completed += 1;
        }
      }

      return {
        dateKey,
        label: formatShortDateFromKey(dateKey),
        completed,
        total: definitions.length,
      };
    });
}

export function buildRewardOverview(
  state: AppState,
  definitions: readonly ActivityDefinition[],
  now: Date,
): RewardOverview {
  const streaks = {} as RewardOverview['streaks'];
  let totalPoints = 0;
  let spentPoints = 0;
  let bestDayCount = 0;
  const knownDates = new Set(Object.keys(state.sessionsByDate));

  for (const purchase of state.purchases ?? []) {
    spentPoints += purchase.price;
  }

  for (const [, daySessions] of Object.entries(state.sessionsByDate)) {
    let completedThatDay = 0;

    for (const definition of definitions) {
      const session = daySessions[definition.id];
      if (session.status === 'completed') {
        totalPoints += definition.rewardPoints;
        completedThatDay += 1;
      }
    }

    if (completedThatDay > bestDayCount) {
      bestDayCount = completedThatDay;
    }
  }

  for (const definition of definitions) {
    let streak = 0;
    const cursor = new Date(now);

    while (true) {
      const dateKey = getDateKey(cursor);
      if (!knownDates.has(dateKey)) {
        break;
      }

      const daySessions = state.sessionsByDate[dateKey];
      if (daySessions[definition.id]?.status !== 'completed') {
        break;
      }

      streak += 1;
      cursor.setDate(cursor.getDate() - 1);
    }

    streaks[definition.id] = streak;
  }

  return {
    totalPoints,
    spentPoints,
    availablePoints: Math.max(totalPoints - spentPoints, 0),
    bestDayCount,
    streaks,
  };
}

export function redeemStoreItem(
  state: AppState,
  item: StoreItem,
  now: Date,
  rewardOverview: RewardOverview,
): AppState {
  if (rewardOverview.availablePoints < item.price) {
    return state;
  }

  const purchase: PurchaseRecord = {
    id: `${item.id}-${now.getTime()}`,
    storeItemId: item.id,
    title: item.title,
    price: item.price,
    purchasedAt: now.toISOString(),
  };

  return {
    ...state,
    purchases: [purchase, ...(state.purchases ?? [])],
  };
}

export function buildPurchaseSummary(
  purchases: PurchaseRecord[],
  items: readonly StoreItem[],
): Record<StoreItemId, number> {
  const summary = {
    snack: 0,
    wb: 0,
    gift: 0,
  } satisfies Record<StoreItemId, number>;

  for (const purchase of purchases) {
    summary[purchase.storeItemId] += 1;
  }

  for (const item of items) {
    if (summary[item.id] === undefined) {
      summary[item.id] = 0;
    }
  }

  return summary;
}
