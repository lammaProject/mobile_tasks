import AsyncStorage from '@react-native-async-storage/async-storage';

import type { AppState } from '../types';

const STORAGE_KEY = 'pulse-day-state-v1';

export async function loadAppState(): Promise<AppState | null> {
  try {
    const rawState = await AsyncStorage.getItem(STORAGE_KEY);
    if (!rawState) {
      return null;
    }

    return JSON.parse(rawState) as AppState;
  } catch {
    return null;
  }
}

export async function saveAppState(state: AppState): Promise<void> {
  try {
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore write failures and keep the UI responsive.
  }
}
