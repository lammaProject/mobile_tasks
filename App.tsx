import { StatusBar } from 'expo-status-bar';
import * as Notifications from 'expo-notifications';
import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { ActivityCard } from './src/components/ActivityCard';
import { TimeEditorModal } from './src/components/TimeEditorModal';
import { ACTIVITY_DEFINITIONS } from './src/constants/activities';
import {
  getNotificationActionPayload,
  prepareNotificationsAsync,
  syncScheduledNotifications,
} from './src/services/notifications';
import { loadAppState, saveAppState } from './src/storage/appStorage';
import type { ActivityId, AppState } from './src/types';
import {
  applyPrimaryAction,
  buildDailyProgress,
  buildRecentHistory,
  buildStatsOverview,
  createInitialAppState,
  ensureCurrentDay,
  finishSession,
  startSession,
  updateActivitySchedule,
} from './src/utils/session';
import { formatFullDate, getDateKey } from './src/utils/time';

export default function App() {
  const [appState, setAppState] = useState<AppState | null>(null);
  const [now, setNow] = useState(() => new Date());
  const [notificationsEnabled, setNotificationsEnabled] = useState(false);
  const [selectedActivityId, setSelectedActivityId] = useState<ActivityId | null>(null);
  const [isBooting, setIsBooting] = useState(true);

  useEffect(() => {
    let isMounted = true;

    async function bootstrap() {
      const currentDate = new Date();
      const storedState = await loadAppState();
      let nextState = ensureCurrentDay(
        storedState ?? createInitialAppState(ACTIVITY_DEFINITIONS, currentDate),
        ACTIVITY_DEFINITIONS,
        currentDate,
      );

      const lastResponse = await Notifications.getLastNotificationResponseAsync();
      const actionPayload = getNotificationActionPayload(lastResponse);
      if (actionPayload) {
        nextState =
          actionPayload.kind === 'start'
            ? startSession(nextState, actionPayload.activityId, currentDate)
            : finishSession(nextState, actionPayload.activityId, currentDate);
      }

      const hasNotificationPermission = await prepareNotificationsAsync();

      if (!isMounted) {
        return;
      }

      setAppState(nextState);
      setNotificationsEnabled(hasNotificationPermission);
      setNow(currentDate);
      setIsBooting(false);
    }

    void bootstrap();

    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    if (!appState) {
      return;
    }

    void saveAppState(appState);
  }, [appState]);

  useEffect(() => {
    const intervalId = setInterval(() => {
      setNow(new Date());
    }, 30_000);

    return () => {
      clearInterval(intervalId);
    };
  }, []);

  useEffect(() => {
    setAppState((currentState) => {
      if (!currentState) {
        return currentState;
      }

      return ensureCurrentDay(currentState, ACTIVITY_DEFINITIONS, now);
    });
  }, [now]);

  useEffect(() => {
    const subscription = Notifications.addNotificationResponseReceivedListener((response) => {
      const actionPayload = getNotificationActionPayload(response);
      if (!actionPayload) {
        return;
      }

      const actionTime = new Date();
      setNow(actionTime);
      setAppState((currentState) => {
        if (!currentState) {
          return currentState;
        }

        return actionPayload.kind === 'start'
          ? startSession(currentState, actionPayload.activityId, actionTime)
          : finishSession(currentState, actionPayload.activityId, actionTime);
      });
    });

    return () => {
      subscription.remove();
    };
  }, []);

  useEffect(() => {
    if (!appState || !notificationsEnabled) {
      return;
    }

    void syncScheduledNotifications(ACTIVITY_DEFINITIONS, appState.settings);
  }, [appState?.settings, notificationsEnabled]);

  const todayKey = getDateKey(now);
  const todaySessions = appState?.sessionsByDate[todayKey];
  const progress = appState ? buildDailyProgress(appState, ACTIVITY_DEFINITIONS, now) : null;
  const stats = appState ? buildStatsOverview(appState, ACTIVITY_DEFINITIONS, now) : null;
  const recentHistory = appState ? buildRecentHistory(appState, ACTIVITY_DEFINITIONS, now, 6) : [];
  const selectedDefinition = useMemo(
    () => ACTIVITY_DEFINITIONS.find((definition) => definition.id === selectedActivityId) ?? null,
    [selectedActivityId],
  );
  const selectedSettings =
    selectedActivityId && appState ? appState.settings[selectedActivityId] : null;

  async function handleEnableNotifications() {
    const granted = await prepareNotificationsAsync();
    setNotificationsEnabled(granted);

    if (granted && appState) {
      await syncScheduledNotifications(ACTIVITY_DEFINITIONS, appState.settings);
    }
  }

  function handlePrimaryAction(activityId: ActivityId) {
    const actionTime = new Date();
    setNow(actionTime);
    setAppState((currentState) => {
      if (!currentState) {
        return currentState;
      }

      return applyPrimaryAction(currentState, ACTIVITY_DEFINITIONS, activityId, actionTime);
    });
  }

  function handleSaveSchedule(activityId: ActivityId, startMinutes: number, endMinutes: number) {
    setAppState((currentState) => {
      if (!currentState) {
        return currentState;
      }

      return updateActivitySchedule(currentState, activityId, startMinutes, endMinutes);
    });
    setSelectedActivityId(null);
  }

  if (isBooting || !appState || !todaySessions || !progress || !stats) {
    return (
      <SafeAreaView style={styles.loadingScreen}>
        <StatusBar style="light" />
        <ActivityIndicator size="large" color="#F8B259" />
        <Text style={styles.loadingTitle}>Поднимаем ритм дня</Text>
        <Text style={styles.loadingText}>Готовим плитки, расписание и локальную статистику.</Text>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.screen}>
      <StatusBar style="light" />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.heroCard}>
          <View style={styles.heroGlowPrimary} />
          <View style={styles.heroGlowSecondary} />
          <Text style={styles.heroEyebrow}>Локальный трекер без сервера</Text>
          <Text style={styles.heroTitle}>Пульс дня</Text>
          <Text style={styles.heroSubtitle}>
            Плитки загораются утром, а затем проводят тебя через старт, выполнение и фиксацию
            каждой активности.
          </Text>

          <View style={styles.heroMetaRow}>
            <View style={styles.metaPill}>
              <Text style={styles.metaPillLabel}>Сегодня</Text>
              <Text style={styles.metaPillValue}>{formatFullDate(now)}</Text>
            </View>
            <View style={styles.metaPill}>
              <Text style={styles.metaPillLabel}>Закрыто</Text>
              <Text style={styles.metaPillValue}>
                {progress.completedCount}/{ACTIVITY_DEFINITIONS.length}
              </Text>
            </View>
          </View>
        </View>

        {!notificationsEnabled ? (
          <View style={styles.noticeCard}>
            <Text style={styles.noticeTitle}>Напоминания пока выключены</Text>
            <Text style={styles.noticeText}>
              Без доступа к уведомлениям плитки и статистика работают, но системные напоминания о
              старте и финише не придут.
            </Text>
            <Pressable onPress={handleEnableNotifications} style={styles.noticeButton}>
              <Text style={styles.noticeButtonText}>Включить уведомления</Text>
            </Pressable>
          </View>
        ) : null}

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Плитки дня</Text>
          <Text style={styles.sectionCaption}>У каждой активности своё окно и свой статус.</Text>
        </View>

        <View style={styles.tilesGrid}>
          {ACTIVITY_DEFINITIONS.map((definition) => (
            <ActivityCard
              key={definition.id}
              definition={definition}
              now={now}
              phase={progress.phases[definition.id]}
              session={todaySessions[definition.id]}
              settings={appState.settings[definition.id]}
              onEdit={() => setSelectedActivityId(definition.id)}
              onPrimaryAction={() => handlePrimaryAction(definition.id)}
            />
          ))}
        </View>

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Статистика</Text>
          <Text style={styles.sectionCaption}>Все хранится только на устройстве.</Text>
        </View>

        <View style={styles.statsRow}>
          <View style={styles.statCard}>
            <Text style={styles.statLabel}>Выполнено</Text>
            <Text style={styles.statValue}>{stats.completedCount}</Text>
            <Text style={styles.statHint}>запусков с момента первого дня</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={styles.statLabel}>Пропущено</Text>
            <Text style={styles.statValue}>{stats.skippedCount}</Text>
            <Text style={styles.statHint}>окна, которые ушли в архив</Text>
          </View>
        </View>

        <View style={styles.statCardLarge}>
          <Text style={styles.statLabel}>Суммарное время</Text>
          <Text style={styles.statValue}>{stats.totalDurationLabel}</Text>
          <Text style={styles.statHint}>считается по завершённым сессиям</Text>
        </View>

        <View style={styles.historyCard}>
          <Text style={styles.historyTitle}>Последние дни</Text>
          {recentHistory.map((entry) => (
            <View key={entry.dateKey} style={styles.historyRow}>
              <View>
                <Text style={styles.historyDate}>{entry.label}</Text>
                <Text style={styles.historySubtext}>
                  {entry.completed} из {entry.total} закрыто
                </Text>
              </View>
              <View style={styles.historyMetrics}>
                <Text style={styles.historyMetricPositive}>{entry.completed}</Text>
                <Text style={styles.historyMetricDivider}>/</Text>
                <Text style={styles.historyMetricMuted}>{entry.skipped}</Text>
              </View>
            </View>
          ))}
        </View>
      </ScrollView>

      {selectedDefinition && selectedSettings ? (
        <TimeEditorModal
          endMinutes={selectedSettings.endMinutes}
          onClose={() => setSelectedActivityId(null)}
          onSave={(startMinutes, endMinutes) =>
            handleSaveSchedule(selectedDefinition.id, startMinutes, endMinutes)
          }
          startMinutes={selectedSettings.startMinutes}
          title={selectedDefinition.title}
          visible
        />
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#07111F',
  },
  content: {
    paddingHorizontal: 18,
    paddingTop: 12,
    paddingBottom: 36,
    gap: 18,
  },
  loadingScreen: {
    flex: 1,
    backgroundColor: '#07111F',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
    gap: 12,
  },
  loadingTitle: {
    color: '#F4F7FB',
    fontSize: 24,
    fontWeight: '700',
  },
  loadingText: {
    color: '#9EB0C7',
    fontSize: 15,
    lineHeight: 22,
    textAlign: 'center',
  },
  heroCard: {
    overflow: 'hidden',
    position: 'relative',
    borderRadius: 28,
    padding: 22,
    backgroundColor: '#0D1A2D',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    gap: 12,
  },
  heroGlowPrimary: {
    position: 'absolute',
    top: -30,
    right: -10,
    width: 140,
    height: 140,
    borderRadius: 70,
    backgroundColor: 'rgba(248,178,89,0.16)',
  },
  heroGlowSecondary: {
    position: 'absolute',
    bottom: -60,
    left: -10,
    width: 170,
    height: 170,
    borderRadius: 85,
    backgroundColor: 'rgba(62,190,199,0.12)',
  },
  heroEyebrow: {
    color: '#F8B259',
    fontSize: 13,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.8,
  },
  heroTitle: {
    color: '#F4F7FB',
    fontSize: 34,
    fontWeight: '800',
  },
  heroSubtitle: {
    color: '#B1C0D5',
    fontSize: 15,
    lineHeight: 23,
    maxWidth: '92%',
  },
  heroMetaRow: {
    flexDirection: 'row',
    gap: 10,
    flexWrap: 'wrap',
  },
  metaPill: {
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 10,
    minWidth: 128,
  },
  metaPillLabel: {
    color: '#89A1BF',
    fontSize: 12,
    marginBottom: 4,
  },
  metaPillValue: {
    color: '#F4F7FB',
    fontSize: 15,
    fontWeight: '700',
  },
  noticeCard: {
    backgroundColor: '#1B2335',
    borderRadius: 24,
    padding: 18,
    borderWidth: 1,
    borderColor: 'rgba(248,178,89,0.18)',
    gap: 12,
  },
  noticeTitle: {
    color: '#FFF2DF',
    fontSize: 18,
    fontWeight: '700',
  },
  noticeText: {
    color: '#D6DDED',
    fontSize: 14,
    lineHeight: 21,
  },
  noticeButton: {
    alignSelf: 'flex-start',
    backgroundColor: '#F8B259',
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  noticeButtonText: {
    color: '#1B1822',
    fontSize: 14,
    fontWeight: '700',
  },
  sectionHeader: {
    gap: 4,
  },
  sectionTitle: {
    color: '#F4F7FB',
    fontSize: 24,
    fontWeight: '800',
  },
  sectionCaption: {
    color: '#8CA3C1',
    fontSize: 14,
  },
  tilesGrid: {
    gap: 14,
  },
  statsRow: {
    flexDirection: 'row',
    gap: 12,
  },
  statCard: {
    flex: 1,
    backgroundColor: '#0D1A2D',
    borderRadius: 24,
    padding: 18,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.07)',
    gap: 8,
  },
  statCardLarge: {
    backgroundColor: '#0D1A2D',
    borderRadius: 24,
    padding: 18,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.07)',
    gap: 8,
  },
  statLabel: {
    color: '#8AA3C2',
    fontSize: 13,
    textTransform: 'uppercase',
    letterSpacing: 0.7,
  },
  statValue: {
    color: '#F4F7FB',
    fontSize: 28,
    fontWeight: '800',
  },
  statHint: {
    color: '#91A5C1',
    fontSize: 13,
    lineHeight: 20,
  },
  historyCard: {
    backgroundColor: '#0D1A2D',
    borderRadius: 24,
    padding: 18,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.07)',
    gap: 14,
  },
  historyTitle: {
    color: '#F4F7FB',
    fontSize: 18,
    fontWeight: '700',
  },
  historyRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(255,255,255,0.08)',
  },
  historyDate: {
    color: '#EDF2FA',
    fontSize: 15,
    fontWeight: '700',
  },
  historySubtext: {
    color: '#8DA3BE',
    fontSize: 13,
    marginTop: 3,
  },
  historyMetrics: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 5,
  },
  historyMetricPositive: {
    color: '#67D6B1',
    fontSize: 22,
    fontWeight: '800',
  },
  historyMetricDivider: {
    color: '#536983',
    fontSize: 18,
    fontWeight: '600',
  },
  historyMetricMuted: {
    color: '#F19292',
    fontSize: 18,
    fontWeight: '700',
  },
});
