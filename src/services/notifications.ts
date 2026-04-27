import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import type {
  ActivityDefinition,
  ActivityId,
  ActivitySettings,
  NotificationPayload,
} from '../types';
import { minutesToHourMinute } from '../utils/time';

const CHANNEL_ID = 'daily-rhythm';
const START_CATEGORY_ID = 'startsession';
const FINISH_CATEGORY_ID = 'finishsession';
const START_ACTION_ID = 'mark_started';
const FINISH_ACTION_ID = 'mark_finished';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

function buildTrigger(totalMinutes: number): Notifications.DailyTriggerInput {
  const { hour, minute } = minutesToHourMinute(totalMinutes);
  return {
    type: Notifications.SchedulableTriggerInputTypes.DAILY,
    hour,
    minute,
    ...(Platform.OS === 'android' ? { channelId: CHANNEL_ID } : {}),
  };
}

function buildNotificationText(definition: ActivityDefinition, kind: 'start' | 'finish') {
  if (kind === 'start') {
    return {
      title: `${definition.title}: старт`,
      body: 'Открой плитку и зафиксируй, что начал.',
      categoryIdentifier: START_CATEGORY_ID,
    };
  }

  return {
    title: `${definition.title}: финиш`,
    body: 'Сессия закончилась. Подтверди завершение.',
    categoryIdentifier: FINISH_CATEGORY_ID,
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
        lightColor: '#F8B259',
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
  settings: Record<ActivityId, ActivitySettings>,
): Promise<void> {
  if (Platform.OS === 'web') {
    return;
  }

  try {
    await Notifications.cancelAllScheduledNotificationsAsync();

    for (const definition of definitions) {
      const activitySettings = settings[definition.id];
      const startPayload: NotificationPayload = {
        activityId: definition.id,
        kind: 'start',
      };
      const finishPayload: NotificationPayload = {
        activityId: definition.id,
        kind: 'finish',
      };

      await Notifications.scheduleNotificationAsync({
        content: {
          ...buildNotificationText(definition, 'start'),
          data: { ...startPayload },
          sound: 'default',
          priority: Notifications.AndroidNotificationPriority.HIGH,
        },
        trigger: buildTrigger(activitySettings.startMinutes),
      });

      await Notifications.scheduleNotificationAsync({
        content: {
          ...buildNotificationText(definition, 'finish'),
          data: { ...finishPayload },
          sound: 'default',
          priority: Notifications.AndroidNotificationPriority.HIGH,
        },
        trigger: buildTrigger(activitySettings.endMinutes),
      });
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
