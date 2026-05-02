import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { MISSED_AFTER_START_MINUTES } from '../constants/rules';
import type {
  ActivityDefinition,
  ActivityId,
  AppState,
  NotificationPayload,
} from '../types';
import { addDays, dateAtMinutes, getDateKey } from '../utils/time';

const CHANNEL_ID = 'daily-rhythm';
const START_CATEGORY_ID = 'startsession';
const FINISH_CATEGORY_ID = 'finishsession';
const START_ACTION_ID = 'mark_started';
const FINISH_ACTION_ID = 'mark_finished';
const NOTIFICATION_HORIZON_DAYS = 14;

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

function buildIdentifier(activityId: ActivityId, dateKey: string, kind: NotificationPayload['kind']) {
  return `pulse-day-${activityId}-${dateKey}-${kind}`;
}

function buildDateTrigger(date: Date): Notifications.DateTriggerInput {
  return {
    type: Notifications.SchedulableTriggerInputTypes.DATE,
    date,
    ...(Platform.OS === 'android' ? { channelId: CHANNEL_ID } : {}),
  };
}

function buildNotificationContent(definition: ActivityDefinition, kind: NotificationPayload['kind']) {
  if (kind === 'start') {
    return {
      title: `${definition.title}: старт`,
      body: 'Пора начинать. Нажми, когда реально приступил.',
      categoryIdentifier: START_CATEGORY_ID,
    };
  }

  if (kind === 'finish') {
    return {
      title: `${definition.title}: время вышло`,
      body: 'Задача была начата. Подтверди завершение.',
      categoryIdentifier: FINISH_CATEGORY_ID,
    };
  }

  return {
    title: `${definition.title}: не начал вовремя`,
    body: `Прошло ${MISSED_AFTER_START_MINUTES} минут после старта, а задача так и не началась.`,
  };
}

export async function prepareNotificationsAsync(): Promise<boolean> {
  if (Platform.OS === 'web') {
    return false;
  }

  try {
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
        name: 'Daily rhythm',
        importance: Notifications.AndroidImportance.HIGH,
        vibrationPattern: [0, 180, 120, 180],
        lightColor: '#F26E6E',
      });
    }

    await Notifications.setNotificationCategoryAsync(START_CATEGORY_ID, [
      {
        identifier: START_ACTION_ID,
        buttonTitle: 'Начал',
        options: {
          opensAppToForeground: true,
        },
      },
    ]);

    await Notifications.setNotificationCategoryAsync(FINISH_CATEGORY_ID, [
      {
        identifier: FINISH_ACTION_ID,
        buttonTitle: 'Завершил',
        options: {
          opensAppToForeground: true,
        },
      },
    ]);

    const currentPermissions = await Notifications.getPermissionsAsync();
    if (currentPermissions.granted) {
      return true;
    }

    const requestedPermissions = await Notifications.requestPermissionsAsync();
    return requestedPermissions.granted;
  } catch {
    return false;
  }
}

export async function syncScheduledNotifications(
  definitions: readonly ActivityDefinition[],
  state: AppState,
  now: Date,
): Promise<void> {
  if (Platform.OS === 'web') {
    return;
  }

  try {
    await Notifications.cancelAllScheduledNotificationsAsync();

    for (let offset = 0; offset < NOTIFICATION_HORIZON_DAYS; offset += 1) {
      const targetDate = addDays(now, offset);
      const dateKey = getDateKey(targetDate);
      const daySessions = state.sessionsByDate[dateKey];

      for (const definition of definitions) {
        const settings = state.settings[definition.id];
        const startDate = dateAtMinutes(targetDate, settings.startMinutes);
        const finishDate = dateAtMinutes(targetDate, settings.endMinutes);
        const missedDate = dateAtMinutes(
          targetDate,
          settings.startMinutes + MISSED_AFTER_START_MINUTES,
        );
        const session = daySessions?.[definition.id];

        if (offset === 0) {
          if (session?.status === 'completed') {
            continue;
          }

          if (session?.status === 'inProgress') {
            if (finishDate > now) {
              await Notifications.scheduleNotificationAsync({
                identifier: buildIdentifier(definition.id, dateKey, 'finish'),
                content: {
                  ...buildNotificationContent(definition, 'finish'),
                  data: {
                    activityId: definition.id,
                    kind: 'finish',
                  },
                  sound: 'default',
                  priority: Notifications.AndroidNotificationPriority.HIGH,
                },
                trigger: buildDateTrigger(finishDate),
              });
            }
            continue;
          }

          if (session?.status === 'pending') {
            if (startDate > now) {
              await Notifications.scheduleNotificationAsync({
                identifier: buildIdentifier(definition.id, dateKey, 'start'),
                content: {
                  ...buildNotificationContent(definition, 'start'),
                  data: {
                    activityId: definition.id,
                    kind: 'start',
                  },
                  sound: 'default',
                  priority: Notifications.AndroidNotificationPriority.HIGH,
                },
                trigger: buildDateTrigger(startDate),
              });
            }

            if (missedDate > now) {
              await Notifications.scheduleNotificationAsync({
                identifier: buildIdentifier(definition.id, dateKey, 'missed'),
                content: {
                  ...buildNotificationContent(definition, 'missed'),
                  data: {
                    activityId: definition.id,
                    kind: 'missed',
                  },
                  sound: 'default',
                  priority: Notifications.AndroidNotificationPriority.HIGH,
                },
                trigger: buildDateTrigger(missedDate),
              });
            }
          }

          continue;
        }

        await Notifications.scheduleNotificationAsync({
          identifier: buildIdentifier(definition.id, dateKey, 'start'),
          content: {
            ...buildNotificationContent(definition, 'start'),
            data: {
              activityId: definition.id,
              kind: 'start',
            },
            sound: 'default',
            priority: Notifications.AndroidNotificationPriority.HIGH,
          },
          trigger: buildDateTrigger(startDate),
        });

        await Notifications.scheduleNotificationAsync({
          identifier: buildIdentifier(definition.id, dateKey, 'missed'),
          content: {
            ...buildNotificationContent(definition, 'missed'),
            data: {
              activityId: definition.id,
              kind: 'missed',
            },
            sound: 'default',
            priority: Notifications.AndroidNotificationPriority.HIGH,
          },
          trigger: buildDateTrigger(missedDate),
        });
      }
    }
  } catch {
    // Keep silent so app usage is not blocked if scheduling fails on simulator or Expo Go.
  }
}

export function getNotificationActionPayload(
  response: Notifications.NotificationResponse | null | undefined,
): NotificationPayload | null {
  if (!response) {
    return null;
  }

  const rawData = response.notification.request.content.data as Partial<NotificationPayload> | undefined;
  if (!rawData?.activityId || !rawData.kind) {
    return null;
  }

  if (rawData.kind === 'start' && response.actionIdentifier === START_ACTION_ID) {
    return {
      activityId: rawData.activityId,
      kind: 'start',
    };
  }

  if (rawData.kind === 'finish' && response.actionIdentifier === FINISH_ACTION_ID) {
    return {
      activityId: rawData.activityId,
      kind: 'finish',
    };
  }

  return null;
}
