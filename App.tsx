import { StatusBar } from 'expo-status-bar';
import * as Notifications from 'expo-notifications';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  AppState as NativeAppState,
  AppStateStatus,
  LayoutChangeEvent,
  PanResponder,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { ActivityCard } from './src/components/ActivityCard';
import { FocusLockScreen } from './src/components/FocusLockScreen';
import { StoreItemCard } from './src/components/StoreItemCard';
import { TimeEditorModal } from './src/components/TimeEditorModal';
import { ACTIVITY_DEFINITIONS } from './src/constants/activities';
import { STORE_ITEMS } from './src/constants/storeItems';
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
  buildPurchaseSummary,
  buildRecentHistory,
  buildRewardOverview,
  buildStatsOverview,
  createInitialAppState,
  ensureCurrentDay,
  finishSession,
  markFocusLockViolation,
  normalizeActivityOrder,
  redeemStoreItem,
  startSession,
  updateActivityOrder,
  updateActivitySchedule,
} from './src/utils/session';
import { formatFullDate, getDateKey } from './src/utils/time';

type AppTab = 'day' | 'store';

interface TileLayout {
  y: number;
  height: number;
}

interface DragState {
  activityId: ActivityId;
  order: ActivityId[];
  originY: number;
  offsetY: number;
  height: number;
}

function areOrdersEqual(left: readonly ActivityId[], right: readonly ActivityId[]): boolean {
  return left.length === right.length && left.every((activityId, index) => activityId === right[index]);
}

function moveActivityId(
  order: readonly ActivityId[],
  activityId: ActivityId,
  targetIndex: number,
): ActivityId[] {
  const nextOrder = order.filter((currentActivityId) => currentActivityId !== activityId);
  const clampedIndex = Math.max(0, Math.min(targetIndex, nextOrder.length));
  nextOrder.splice(clampedIndex, 0, activityId);
  return nextOrder;
}

export default function App() {
  const [appState, setAppState] = useState<AppState | null>(null);
  const [now, setNow] = useState(() => new Date());
  const [notificationsEnabled, setNotificationsEnabled] = useState(false);
  const [selectedActivityId, setSelectedActivityId] = useState<ActivityId | null>(null);
  const [activeTab, setActiveTab] = useState<AppTab>('day');
  const [isBooting, setIsBooting] = useState(true);
  const [tileLayouts, setTileLayouts] = useState<Partial<Record<ActivityId, TileLayout>>>({});
  const [dragState, setDragState] = useState<DragState | null>(null);
  const appStateRef = useRef<AppState | null>(null);
  const appStatusRef = useRef<AppStateStatus>(NativeAppState.currentState);
  const dragStateRef = useRef<DragState | null>(null);
  const todayKey = getDateKey(now);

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
    appStateRef.current = appState;
  }, [appState]);

  useEffect(() => {
    if (!appState) {
      return;
    }

    void saveAppState(appState);
  }, [appState]);

  useEffect(() => {
    const subscription = NativeAppState.addEventListener('change', (nextStatus) => {
      const previousStatus = appStatusRef.current;
      appStatusRef.current = nextStatus;

      if (previousStatus !== 'active' || nextStatus === 'active') {
        return;
      }

      if (!appStateRef.current?.activeFocusLock) {
        return;
      }

      const eventTime = new Date();
      setNow(eventTime);
      setAppState((currentState) => {
        if (!currentState) {
          return currentState;
        }

        return markFocusLockViolation(currentState, eventTime);
      });
    });

    return () => {
      subscription.remove();
    };
  }, []);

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

    void syncScheduledNotifications(ACTIVITY_DEFINITIONS, appState, now);
  }, [appState, notificationsEnabled, todayKey]);

  const todaySessions = appState?.sessionsByDate[todayKey];
  const progress = appState ? buildDailyProgress(appState, ACTIVITY_DEFINITIONS, now) : null;
  const stats = appState ? buildStatsOverview(appState, ACTIVITY_DEFINITIONS, now) : null;
  const rewards = appState ? buildRewardOverview(appState, ACTIVITY_DEFINITIONS, now) : null;
  const recentHistory = appState ? buildRecentHistory(appState, ACTIVITY_DEFINITIONS, now, 6) : [];
  const purchaseSummary = appState
    ? buildPurchaseSummary(appState.purchases ?? [], STORE_ITEMS)
    : null;
  const selectedDefinition = useMemo(
    () => ACTIVITY_DEFINITIONS.find((definition) => definition.id === selectedActivityId) ?? null,
    [selectedActivityId],
  );
  const selectedSettings =
    selectedActivityId && appState ? appState.settings[selectedActivityId] : null;
  const activityOrder = useMemo(
    () => normalizeActivityOrder(appState?.activityOrder, ACTIVITY_DEFINITIONS),
    [appState?.activityOrder],
  );
  const visualOrder = dragState?.order ?? activityOrder;
  const orderedDefinitions = useMemo(
    () =>
      visualOrder
        .map(
          (activityId) =>
            ACTIVITY_DEFINITIONS.find((definition) => definition.id === activityId) ?? null,
        )
        .filter((definition): definition is (typeof ACTIVITY_DEFINITIONS)[number] => definition !== null),
    [visualOrder],
  );
  const draggedDefinition = dragState
    ? ACTIVITY_DEFINITIONS.find((definition) => definition.id === dragState.activityId) ?? null
    : null;
  const draggedSettings = dragState && appState ? appState.settings[dragState.activityId] : null;
  const draggedSession = dragState && todaySessions ? todaySessions[dragState.activityId] : null;
  const draggedPhase = dragState && progress ? progress.phases[dragState.activityId] : null;
  const activeFocusLock = appState?.activeFocusLock ?? null;
  const activeFocusDefinition = activeFocusLock
    ? ACTIVITY_DEFINITIONS.find((definition) => definition.id === activeFocusLock.activityId) ?? null
    : null;
  const activeFocusSettings = activeFocusLock
    ? appState?.settings[activeFocusLock.activityId] ?? null
    : null;
  const activeFocusPhase = activeFocusLock && progress
    ? progress.phases[activeFocusLock.activityId]
    : null;

  useEffect(() => {
    dragStateRef.current = dragState;
  }, [dragState]);

  useEffect(() => {
    if (!activeFocusLock) {
      return;
    }

    setActiveTab('day');
    setSelectedActivityId(null);
  }, [activeFocusLock]);

  function handleTileLayout(activityId: ActivityId, event: LayoutChangeEvent) {
    const { y, height } = event.nativeEvent.layout;

    setTileLayouts((currentLayouts) => {
      const currentLayout = currentLayouts[activityId];
      if (currentLayout && currentLayout.y === y && currentLayout.height === height) {
        return currentLayouts;
      }

      return {
        ...currentLayouts,
        [activityId]: { y, height },
      };
    });
  }

  function buildNextDragOrder(
    order: readonly ActivityId[],
    activityId: ActivityId,
    dragCenterY: number,
  ): ActivityId[] {
    const otherIds = order.filter((currentActivityId) => currentActivityId !== activityId);
    const targetIndex = otherIds.findIndex((candidateId) => {
      const layout = tileLayouts[candidateId];
      return layout ? dragCenterY < layout.y + layout.height / 2 : false;
    });

    return moveActivityId(order, activityId, targetIndex === -1 ? otherIds.length : targetIndex);
  }

  function finishDragging() {
    const currentDragState = dragStateRef.current;
    if (!currentDragState) {
      return;
    }

    setAppState((currentState) => {
      if (!currentState) {
        return currentState;
      }

      return updateActivityOrder(currentState, ACTIVITY_DEFINITIONS, currentDragState.order);
    });
    dragStateRef.current = null;
    setDragState(null);
  }

  function createDragHandlers(activityId: ActivityId) {
    return PanResponder.create({
      onStartShouldSetPanResponder: () => Boolean(tileLayouts[activityId] && !dragStateRef.current),
      onMoveShouldSetPanResponder: () => false,
      onPanResponderGrant: () => {
        const layout = tileLayouts[activityId];
        if (!layout) {
          return;
        }

        const nextDragState: DragState = {
          activityId,
          order: activityOrder,
          originY: layout.y,
          offsetY: 0,
          height: layout.height,
        };

        dragStateRef.current = nextDragState;
        setDragState(nextDragState);
      },
      onPanResponderMove: (_event, gestureState) => {
        setDragState((currentDragState) => {
          const activeDragState =
            currentDragState && currentDragState.activityId === activityId
              ? currentDragState
              : dragStateRef.current?.activityId === activityId
                ? dragStateRef.current
                : null;

          if (!activeDragState) {
            return currentDragState;
          }

          const nextOffsetY = gestureState.dy;
          const dragCenterY =
            activeDragState.originY + nextOffsetY + activeDragState.height / 2;
          const nextOrder = buildNextDragOrder(activeDragState.order, activityId, dragCenterY);

          if (
            activeDragState.offsetY === nextOffsetY &&
            areOrdersEqual(activeDragState.order, nextOrder)
          ) {
            return activeDragState;
          }

          const nextDragState = {
            ...activeDragState,
            offsetY: nextOffsetY,
            order: nextOrder,
          };

          dragStateRef.current = nextDragState;
          return nextDragState;
        });
      },
      onPanResponderRelease: finishDragging,
      onPanResponderTerminate: finishDragging,
      onPanResponderTerminationRequest: () => false,
    }).panHandlers;
  }

  async function handleEnableNotifications() {
    const granted = await prepareNotificationsAsync();
    setNotificationsEnabled(granted);

    if (granted && appState) {
      await syncScheduledNotifications(ACTIVITY_DEFINITIONS, appState, new Date());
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

  function handleSaveSchedule(
    activityId: ActivityId,
    startMinutes: number,
    endMinutes: number,
    lockMode: 'none' | 'focus',
  ) {
    setAppState((currentState) => {
      if (!currentState) {
        return currentState;
      }

      return updateActivitySchedule(currentState, activityId, startMinutes, endMinutes, lockMode);
    });
    setSelectedActivityId(null);
  }

  function handleRedeem(storeItemId: (typeof STORE_ITEMS)[number]['id']) {
    const redeemTime = new Date();
    setNow(redeemTime);
    setAppState((currentState) => {
      if (!currentState || !rewards) {
        return currentState;
      }

      const item = STORE_ITEMS.find((candidate) => candidate.id === storeItemId);
      if (!item) {
        return currentState;
      }

      return redeemStoreItem(currentState, item, redeemTime, rewards);
    });
  }

  if (
    isBooting ||
    !appState ||
    !todaySessions ||
    !progress ||
    !stats ||
    !rewards ||
    !purchaseSummary
  ) {
    return (
      <SafeAreaView style={styles.loadingScreen}>
        <StatusBar style="light" />
        <ActivityIndicator size="large" color="#F26E6E" />
        <Text style={styles.loadingTitle}>Поднимаем ритм дня</Text>
        <Text style={styles.loadingText}>Загружаем плитки, награды и локальный магазин.</Text>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.screen}>
      <StatusBar style="light" />
      <ScrollView
        contentContainerStyle={styles.content}
        scrollEnabled={!dragState && !activeFocusLock}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.heroCard}>
          <View style={styles.heroGlowPrimary} />
          <View style={styles.heroGlowSecondary} />
          <Text style={styles.heroEyebrow}>Локально на устройстве</Text>
          <Text style={styles.heroTitle}>Пульс дня</Text>
          <Text style={styles.heroSubtitle}>
            Теперь очки ритма можно не только копить, но и тратить. Выбирай награды в магазине и
            превращай завершённые плитки в что-то приятное.
          </Text>

          <View style={styles.heroMetaRow}>
            <View style={styles.metaPill}>
              <Text style={styles.metaPillLabel}>Сегодня</Text>
              <Text style={styles.metaPillValue}>{formatFullDate(now)}</Text>
            </View>
            <View style={styles.metaPill}>
              <Text style={styles.metaPillLabel}>Доступно</Text>
              <Text style={styles.metaPillValue}>{rewards.availablePoints} очков</Text>
            </View>
          </View>
        </View>

        <View style={styles.tabRow}>
          <Pressable
            onPress={() => setActiveTab('day')}
            style={[styles.tabButton, activeTab === 'day' && styles.tabButtonActive]}
          >
            <Text style={[styles.tabButtonText, activeTab === 'day' && styles.tabButtonTextActive]}>
              День
            </Text>
          </Pressable>
          <Pressable
            onPress={() => setActiveTab('store')}
            style={[styles.tabButton, activeTab === 'store' && styles.tabButtonActive]}
          >
            <Text
              style={[styles.tabButtonText, activeTab === 'store' && styles.tabButtonTextActive]}
            >
              Магазин
            </Text>
          </Pressable>
        </View>

        {!notificationsEnabled && activeTab === 'day' ? (
          <View style={styles.noticeCard}>
            <Text style={styles.noticeTitle}>Напоминания пока выключены</Text>
            <Text style={styles.noticeText}>
              Без доступа к уведомлениям приложение работает, но не сможет напоминать о старте,
              завершении и провале по таймеру.
            </Text>
            <Pressable onPress={handleEnableNotifications} style={styles.noticeButton}>
              <Text style={styles.noticeButtonText}>Включить уведомления</Text>
            </Pressable>
          </View>
        ) : null}

        {activeTab === 'day' ? (
          <>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Плитки дня</Text>
              <Text style={styles.sectionCaption}>
                Для каждой активности свой интервал и своя награда в очках.
              </Text>
            </View>

            <View style={styles.tilesGrid}>
              {orderedDefinitions.map((definition) => {
                const isDragged = dragState?.activityId === definition.id;

                if (isDragged && dragState) {
                  return (
                    <View
                      key={definition.id}
                      style={[styles.tilePlaceholder, { height: dragState.height }]}
                    />
                  );
                }

                return (
                  <View
                    key={definition.id}
                    onLayout={(event) => handleTileLayout(definition.id, event)}
                  >
                    <ActivityCard
                      definition={definition}
                      dragHandleProps={createDragHandlers(definition.id)}
                      now={now}
                      onEditTime={() => setSelectedActivityId(definition.id)}
                      onPrimaryAction={() => handlePrimaryAction(definition.id)}
                      phase={progress.phases[definition.id]}
                      session={todaySessions[definition.id]}
                      settings={appState.settings[definition.id]}
                    />
                  </View>
                );
              })}

              {draggedDefinition && draggedSettings && draggedSession && draggedPhase && dragState ? (
                <View
                  pointerEvents="none"
                  style={[styles.dragOverlay, { top: dragState.originY + dragState.offsetY }]}
                >
                  <ActivityCard
                    definition={draggedDefinition}
                    isDragging
                    now={now}
                    onEditTime={() => undefined}
                    onPrimaryAction={() => undefined}
                    phase={draggedPhase}
                    session={draggedSession}
                    settings={draggedSettings}
                  />
                </View>
              ) : null}
            </View>

            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Ритм</Text>
              <Text style={styles.sectionCaption}>
                Очки начисляются только за завершённые плитки и уменьшаются после покупок.
              </Text>
            </View>

            <View style={styles.statsRow}>
              <View style={styles.statCard}>
                <Text style={styles.statLabel}>Заработано</Text>
                <Text style={styles.statValue}>{rewards.totalPoints}</Text>
                <Text style={styles.statHint}>всего очков за завершённые задачи</Text>
              </View>
              <View style={styles.statCard}>
                <Text style={styles.statLabel}>Потрачено</Text>
                <Text style={styles.statValue}>{rewards.spentPoints}</Text>
                <Text style={styles.statHint}>ушки в магазин уже ушли</Text>
              </View>
            </View>

            <View style={styles.statsRow}>
              <View style={styles.statCard}>
                <Text style={styles.statLabel}>Доступно</Text>
                <Text style={styles.statValue}>{rewards.availablePoints}</Text>
                <Text style={styles.statHint}>столько можно тратить прямо сейчас</Text>
              </View>
              <View style={styles.statCard}>
                <Text style={styles.statLabel}>Лучший день</Text>
                <Text style={styles.statValue}>{rewards.bestDayCount}</Text>
                <Text style={styles.statHint}>максимум завершённых плиток за день</Text>
              </View>
            </View>

            <View style={styles.streakCard}>
              <Text style={styles.historyTitle}>Серии</Text>
              <View style={styles.streakGrid}>
                {ACTIVITY_DEFINITIONS.map((definition) => (
                  <View key={definition.id} style={styles.streakItem}>
                    <Text style={styles.streakName}>{definition.title}</Text>
                    <Text style={styles.streakValue}>{rewards.streaks[definition.id]} дн.</Text>
                  </View>
                ))}
              </View>
            </View>

            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Статистика</Text>
              <Text style={styles.sectionCaption}>
                В статистику попадают только реально завершённые задачи.
              </Text>
            </View>

            <View style={styles.statsRow}>
              <View style={styles.statCard}>
                <Text style={styles.statLabel}>Завершено</Text>
                <Text style={styles.statValue}>{stats.completedCount}</Text>
                <Text style={styles.statHint}>сколько раз задачи были доведены до конца</Text>
              </View>
              <View style={styles.statCard}>
                <Text style={styles.statLabel}>Суммарно</Text>
                <Text style={styles.statValue}>{stats.totalDurationLabel}</Text>
                <Text style={styles.statHint}>время по завершённым задачам</Text>
              </View>
            </View>

            <View style={styles.historyCard}>
              <Text style={styles.historyTitle}>Последние дни</Text>
              {recentHistory.map((entry) => (
                <View key={entry.dateKey} style={styles.historyRow}>
                  <View>
                    <Text style={styles.historyDate}>{entry.label}</Text>
                    <Text style={styles.historySubtext}>
                      {entry.completed} из {entry.total} завершено
                    </Text>
                  </View>
                  <Text style={styles.historyMetricPositive}>{entry.completed}</Text>
                </View>
              ))}
            </View>
          </>
        ) : (
          <>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Магазин</Text>
              <Text style={styles.sectionCaption}>
                Здесь очки ритма превращаются в реальные маленькие награды.
              </Text>
            </View>

            <View style={styles.statsRow}>
              <View style={styles.statCard}>
                <Text style={styles.statLabel}>Баланс</Text>
                <Text style={styles.statValue}>{rewards.availablePoints}</Text>
                <Text style={styles.statHint}>доступно для трат прямо сейчас</Text>
              </View>
              <View style={styles.statCard}>
                <Text style={styles.statLabel}>Покупок</Text>
                <Text style={styles.statValue}>{appState.purchases.length}</Text>
                <Text style={styles.statHint}>сколько наград уже забрал</Text>
              </View>
            </View>

            <View style={styles.storeGrid}>
              {STORE_ITEMS.map((item) => (
                <StoreItemCard
                  key={item.id}
                  item={item}
                  availablePoints={rewards.availablePoints}
                  purchasedCount={purchaseSummary[item.id]}
                  onRedeem={() => handleRedeem(item.id)}
                />
              ))}
            </View>

            <View style={styles.historyCard}>
              <Text style={styles.historyTitle}>Последние покупки</Text>
              {appState.purchases.length === 0 ? (
                <Text style={styles.emptyText}>Пока пусто. Сначала заработай и потрать первые очки.</Text>
              ) : (
                appState.purchases.slice(0, 6).map((purchase) => (
                  <View key={purchase.id} style={styles.historyRow}>
                    <View>
                      <Text style={styles.historyDate}>{purchase.title}</Text>
                      <Text style={styles.historySubtext}>
                        {new Date(purchase.purchasedAt).toLocaleDateString('ru-RU')}
                      </Text>
                    </View>
                    <Text style={styles.historyMetricSpent}>-{purchase.price}</Text>
                  </View>
                ))
              )}
            </View>
          </>
        )}
      </ScrollView>

      {selectedDefinition && selectedSettings ? (
        <TimeEditorModal
          endMinutes={selectedSettings.endMinutes}
          lockMode={selectedSettings.lockMode}
          onClose={() => setSelectedActivityId(null)}
          onSave={(startMinutes, endMinutes, lockMode) =>
            handleSaveSchedule(selectedDefinition.id, startMinutes, endMinutes, lockMode)
          }
          startMinutes={selectedSettings.startMinutes}
          title={selectedDefinition.title}
          visible
        />
      ) : null}

      {activeFocusLock && activeFocusDefinition && activeFocusSettings && activeFocusPhase ? (
        <FocusLockScreen
          definition={activeFocusDefinition}
          focusLock={activeFocusLock}
          now={now}
          onFinish={() => handlePrimaryAction(activeFocusLock.activityId)}
          phase={activeFocusPhase}
          settings={activeFocusSettings}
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
    backgroundColor: 'rgba(242,110,110,0.12)',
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
    maxWidth: '94%',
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
  tabRow: {
    flexDirection: 'row',
    gap: 10,
  },
  tabButton: {
    flex: 1,
    borderRadius: 18,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#132036',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.05)',
  },
  tabButtonActive: {
    backgroundColor: '#F8B259',
    borderColor: '#F8B259',
  },
  tabButtonText: {
    color: '#C8D3E4',
    fontSize: 14,
    fontWeight: '700',
  },
  tabButtonTextActive: {
    color: '#1B1822',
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
    position: 'relative',
  },
  tilePlaceholder: {
    borderRadius: 28,
    backgroundColor: 'rgba(255,255,255,0.05)',
  },
  dragOverlay: {
    position: 'absolute',
    left: 0,
    right: 0,
    zIndex: 30,
    elevation: 30,
  },
  storeGrid: {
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
  streakCard: {
    backgroundColor: '#0D1A2D',
    borderRadius: 24,
    padding: 18,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.07)',
    gap: 14,
  },
  streakGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  streakItem: {
    minWidth: '47%',
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 4,
  },
  streakName: {
    color: '#8DA3BE',
    fontSize: 13,
  },
  streakValue: {
    color: '#F8B259',
    fontSize: 18,
    fontWeight: '800',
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
  historyMetricPositive: {
    color: '#67D6B1',
    fontSize: 22,
    fontWeight: '800',
  },
  historyMetricSpent: {
    color: '#F8B259',
    fontSize: 20,
    fontWeight: '800',
  },
  emptyText: {
    color: '#8DA3BE',
    fontSize: 14,
    lineHeight: 21,
  },
});
