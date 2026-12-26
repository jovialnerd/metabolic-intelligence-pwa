import { signal } from '@preact/signals';
import type { FoodsContent } from '../markers/foods';

/**
 * Foods for the category pages (src/content/foods-v1.json, built from workbook MetabolicMarkers_and_Nutrients_v10 by
 * tools/build-foods.mjs). Loaded on the first category page, so the start-up bundle does not carry it.
 */
let loading: Promise<FoodsContent> | null = null;

export const foods = signal<FoodsContent | null>(null);

export function loadFoods(): Promise<FoodsContent> {
  return (loading ??= import('./foods-v1.json').then((m) => {
    const f = (m.default ?? m) as unknown as FoodsContent;
    foods.value = f;
    return f;
  }));
}

export function useFoods(): FoodsContent | null {
  if (!foods.value) void loadFoods();
  return foods.value;
}
