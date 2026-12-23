import { SavedInterpretation } from '../types';

export const SAVED_INTERPRETATIONS_KEY = 'fertiva_saved_interpretations';

export function loadSavedInterpretations(): SavedInterpretation[] {
  try {
    const raw = localStorage.getItem(SAVED_INTERPRETATIONS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function persistSavedInterpretations(list: SavedInterpretation[]): void {
  try {
    localStorage.setItem(SAVED_INTERPRETATIONS_KEY, JSON.stringify(list));
  } catch (err) {
    console.warn('Erro ao salvar histórico de interpretações:', err);
  }
}
