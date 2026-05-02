import type { StoreItem } from '../types';

export const STORE_ITEMS: readonly StoreItem[] = [
  {
    id: 'snack',
    title: 'Вкусняшка',
    subtitle: 'Быстрая награда',
    description: 'Что-то приятное и вкусное без долгих раздумий.',
    price: 35,
    accent: '#FFB86B',
  },
  {
    id: 'gift',
    title: 'Подарок себе',
    subtitle: 'Маленькая радость',
    description: 'Небольшая покупка или приятная мелочь без чувства вины.',
    price: 70,
    accent: '#F7A3D7',
  },
  {
    id: 'wb',
    title: 'ВБ',
    subtitle: 'Заказ с Wildberries',
    description: 'Более крупная награда, которую уже надо честно заработать.',
    price: 110,
    accent: '#94B9FF',
  },
] as const;
