import type { ActivityDefinition } from '../types';

export const ACTIVITY_DEFINITIONS: readonly ActivityDefinition[] = [
  {
    id: 'work',
    title: 'Работа',
    subtitle: 'Фокус-блок',
    description: 'Собранный слот без лишнего шума.',
    defaultStartMinutes: 9 * 60,
    defaultEndMinutes: 11 * 60 + 30,
    rewardPoints: 15,
    palette: {
      gradient: ['#214C7A', '#102235'],
      accent: '#8FD3FF',
      glow: 'rgba(104, 184, 255, 0.42)',
      tagBackground: 'rgba(143,211,255,0.14)',
    },
  },
  {
    id: 'study',
    title: 'Учёба',
    subtitle: 'Рост навыка',
    description: 'Разбор материала и спокойная практика.',
    defaultStartMinutes: 13 * 60,
    defaultEndMinutes: 14 * 60 + 30,
    rewardPoints: 12,
    palette: {
      gradient: ['#355C3A', '#132519'],
      accent: '#93ED8B',
      glow: 'rgba(115, 230, 146, 0.4)',
      tagBackground: 'rgba(147,237,139,0.14)',
    },
  },
  {
    id: 'rest',
    title: 'Отдых',
    subtitle: 'Перезагрузка',
    description: 'Время отпустить напряжение и выдохнуть.',
    defaultStartMinutes: 18 * 60,
    defaultEndMinutes: 19 * 60,
    rewardPoints: 8,
    palette: {
      gradient: ['#7B4F1D', '#2B1A0B'],
      accent: '#FFD082',
      glow: 'rgba(255, 185, 92, 0.38)',
      tagBackground: 'rgba(255,208,130,0.14)',
    },
  },
  {
    id: 'walk',
    title: 'Прогулка',
    subtitle: 'Воздух и шаг',
    description: 'Неспешный выход из комнаты обратно в жизнь.',
    defaultStartMinutes: 20 * 60,
    defaultEndMinutes: 21 * 60,
    rewardPoints: 10,
    palette: {
      gradient: ['#6A3654', '#261420'],
      accent: '#FF9FD4',
      glow: 'rgba(255, 159, 212, 0.4)',
      tagBackground: 'rgba(255,159,212,0.14)',
    },
  },
] as const;
