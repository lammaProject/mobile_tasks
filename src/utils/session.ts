import type {
  ActivityDefinition,
  ActivityId,
  ActivityPhase,
  ActivitySettings,
  AppState,
  DailyProgress,
  DaySessions,
  HistoryEntry,
  SessionRecord,
  StatsOverview,
} from '../types';
import {
  formatDuration,
  formatShortDateFromKey,
  getDateKey,
  getMinutesSinceMidnight,
  isScheduleValid,
} from './time';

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

function cloneDaySessions(daySessions: DaySessions): DaySessions {
  return {
    work: { ...daySessions.work },
    study: { ...daySessions.study },
    rest: { ...daySessions.rest },
    walk: { ...daySessions.walk },
  };
}

export function createInitialAppState(
  definitions: readonly ActivityDefinition[],
  now: Date,
): AppState {
  const settings = {} as AppState['settings'];
  const todaySessions = {} as DaySessions;

  for (const definition of definitions) {
    settings[definition.id] = {
      startMinutes: definition.defaultStartMinutes,
      endMinutes: definition.defaultEndMinutes,
    };
    todaySessions[definition.id] = createSessionRecord(definition.id, now);
  }

  return {
    settings,
    sessionsByDate: {
      [getDateKey(now)]: todaySessions,
    },
  };
}

export function ensureCurrentDay(
  state: AppState,
  definitions: readonly ActivityDefinition[],
  now: Date,
): AppState {
  const dateKey = getDateKey(now);
  let didChange = false;
  const nextSettings = { ...state.settings };
  const currentDaySource = state.sessionsByDate[dateKey];
  const nextDaySessions = currentDaySource ? cloneDaySessions(currentDaySource) : ({} as DaySessions);

  for (const definition of definitions) {
    if (!nextSettings[definition.id]) {
      nextSettings[definition.id] = {
        startMinutes: definition.defaultStartMinutes,
        endMinutes: definition.defaultEndMinutes,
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

  if (!didChange) {
    return state;
  }

  return {
    settings: nextSettings,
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

  if (currentMinutes >= settings.endMinutes) {
    return 'overdueStart';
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
  return updateTodaySession(state, activityId, now, (session) => {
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
}

export function finishSession(state: AppState, activityId: ActivityId, now: Date): AppState {
  return updateTodaySession(state, activityId, now, (session) => {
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
}

export function skipSession(state: AppState, activityId: ActivityId, now: Date): AppState {
  return updateTodaySession(state, activityId, now, (session) => {
    if (session.status === 'completed' || session.status === 'skipped') {
      return session;
    }

    return {
      ...session,
      status: 'skipped',
      updatedAt: now.toISOString(),
    };
  });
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

  if (phase === 'overdueStart') {
    return skipSession(safeState, activityId, now);
  }

  return safeState;
}

export function updateActivitySchedule(
  state: AppState,
  activityId: ActivityId,
  startMinutes: number,
  endMinutes: number,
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
      },
    },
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

    if (phase === 'completed' || phase === 'skipped') {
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

function isPastDate(dateKey: string, todayKey: string): boolean {
  return dateKey < todayKey;
}

function getEffectiveSkippedCount(session: SessionRecord, dateKey: string, todayKey: string): number {
  if (session.status === 'skipped') {
    return 1;
  }

  if (session.status === 'completed') {
    return 0;
  }

  return isPastDate(dateKey, todayKey) ? 1 : 0;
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
  now: Date,
): StatsOverview {
  const todayKey = getDateKey(now);
  let completedCount = 0;
  let skippedCount = 0;
  let totalMinutes = 0;

  for (const [dateKey, daySessions] of Object.entries(state.sessionsByDate)) {
    for (const definition of definitions) {
      const session = daySessions[definition.id];
      const settings = state.settings[definition.id];

      if (session.status === 'completed') {
        completedCount += 1;
        totalMinutes += getCompletedDurationMinutes(session, settings);
      }

      skippedCount += getEffectiveSkippedCount(session, dateKey, todayKey);
    }
  }

  return {
    completedCount,
    skippedCount,
    totalMinutes,
    totalDurationLabel: formatDuration(totalMinutes),
  };
}

export function buildRecentHistory(
  state: AppState,
  definitions: readonly ActivityDefinition[],
  now: Date,
  limit: number,
): HistoryEntry[] {
  const todayKey = getDateKey(now);

  return Object.keys(state.sessionsByDate)
    .sort((left, right) => right.localeCompare(left))
    .slice(0, limit)
    .map((dateKey) => {
      const daySessions = state.sessionsByDate[dateKey];
      let completed = 0;
      let skipped = 0;

      for (const definition of definitions) {
        const session = daySessions[definition.id];

        if (session.status === 'completed') {
          completed += 1;
        } else if (getEffectiveSkippedCount(session, dateKey, todayKey) > 0) {
          skipped += 1;
        }
      }

      return {
        dateKey,
        label: formatShortDateFromKey(dateKey),
        completed,
        skipped,
        total: definitions.length,
      };
    });
}
