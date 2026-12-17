import { CustomFertilizerLineItem, CustomPrescription, NutrientProfile, PriceUnitType } from '../types';
import { OfficialFertilizer } from '../data/fertilizerCatalog';

export const CUSTOM_PRESCRIPTIONS_KEY = 'fertiva_custom_prescriptions';

export const EMPTY_NUTRIENTS: NutrientProfile = {
  n: 0,
  p2o5: 0,
  k2o: 0,
  s: 0,
  ca: 0,
  mg: 0,
  b: 0,
  zn: 0,
  cu: 0,
  mn: 0
};

export interface NutrientMeta {
  key: keyof NutrientProfile;
  label: string;
  symbol: string;
  group: 'macro' | 'secundario' | 'micro';
  step: string;
  decimals: number;
  highWarningKgHa?: number;
}

export const NUTRIENT_FIELDS: NutrientMeta[] = [
  { key: 'n', label: 'Nitrogênio', symbol: 'N', group: 'macro', step: '1', decimals: 1, highWarningKgHa: 350 },
  { key: 'p2o5', label: 'Fósforo', symbol: 'P₂O₅', group: 'macro', step: '1', decimals: 1, highWarningKgHa: 300 },
  { key: 'k2o', label: 'Potássio', symbol: 'K₂O', group: 'macro', step: '1', decimals: 1, highWarningKgHa: 350 },
  { key: 's', label: 'Enxofre', symbol: 'S', group: 'secundario', step: '1', decimals: 1, highWarningKgHa: 150 },
  { key: 'ca', label: 'Cálcio', symbol: 'Ca', group: 'secundario', step: '1', decimals: 1 },
  { key: 'mg', label: 'Magnésio', symbol: 'Mg', group: 'secundario', step: '1', decimals: 1 },
  { key: 'b', label: 'Boro', symbol: 'B', group: 'micro', step: '0.1', decimals: 2, highWarningKgHa: 5 },
  { key: 'zn', label: 'Zinco', symbol: 'Zn', group: 'micro', step: '0.1', decimals: 2, highWarningKgHa: 15 },
  { key: 'cu', label: 'Cobre', symbol: 'Cu', group: 'micro', step: '0.1', decimals: 2, highWarningKgHa: 10 },
  { key: 'mn', label: 'Manganês', symbol: 'Mn', group: 'micro', step: '0.1', decimals: 2, highWarningKgHa: 20 }
];

export function fertilizerToGuarantees(fert: OfficialFertilizer): NutrientProfile {
  return {
    n: fert.nPercent || 0,
    p2o5: fert.p2o5Percent || 0,
    k2o: fert.k2oPercent || 0,
    s: fert.sPercent || 0,
    ca: fert.caPercent || 0,
    mg: fert.mgPercent || 0,
    b: fert.bPercent || 0,
    zn: fert.znPercent || 0,
    cu: fert.cuPercent || 0,
    mn: fert.mnPercent || 0
  };
}

export function formatGuaranteesSummary(g: NutrientProfile): string {
  const parts: string[] = [];
  if (g.n > 0 || g.p2o5 > 0 || g.k2o > 0) {
    parts.push(`${g.n}-${g.p2o5}-${g.k2o}`);
  }
  if (g.s > 0) parts.push(`${g.s}% S`);
  if (g.ca > 0) parts.push(`${g.ca}% Ca`);
  if (g.mg > 0) parts.push(`${g.mg}% Mg`);
  if (g.b > 0) parts.push(`${g.b}% B`);
  if (g.zn > 0) parts.push(`${g.zn}% Zn`);
  if (g.cu > 0) parts.push(`${g.cu}% Cu`);
  if (g.mn > 0) parts.push(`${g.mn}% Mn`);
  return parts.length > 0 ? parts.join(' + ') : 'Sem garantias informadas';
}

export function computeSuppliedNutrients(items: CustomFertilizerLineItem[]): NutrientProfile {
  const totals: NutrientProfile = { ...EMPTY_NUTRIENTS };
  for (const item of items) {
    const dose = Math.max(0, Number(item.doseKgHa) || 0);
    for (const f of NUTRIENT_FIELDS) {
      const pct = Math.max(0, Number(item.guarantees[f.key]) || 0);
      totals[f.key] += dose * (pct / 100);
    }
  }
  return totals;
}

export function getCostPerKg(pricePerUnit?: number, priceUnit?: PriceUnitType): number {
  const price = Number(pricePerUnit) || 0;
  if (price <= 0) return 0;
  if (priceUnit === 'bag50') return price / 50;
  if (priceUnit === 'kg') return price;
  return price / 1000; // default 'ton'
}

export function computeItemCostPerHa(item: CustomFertilizerLineItem): number {
  const dose = Math.max(0, Number(item.doseKgHa) || 0);
  return dose * getCostPerKg(item.pricePerUnit, item.priceUnit);
}

export function computePrescriptionCostSummary(items: CustomFertilizerLineItem[], areaHa: number) {
  const safeArea = Math.max(0.01, Number(areaHa) || 1);
  const totalCostPerHa = items.reduce((acc, item) => acc + computeItemCostPerHa(item), 0);
  const totalCostPlot = totalCostPerHa * safeArea;
  const totalKgPerHa = items.reduce((acc, item) => acc + (Math.max(0, Number(item.doseKgHa) || 0)), 0);
  const totalKgPlot = totalKgPerHa * safeArea;
  const hasAnyPrice = items.some((i) => (Number(i.pricePerUnit) || 0) > 0);
  return {
    totalCostPerHa,
    totalCostPlot,
    totalKgPerHa,
    totalKgPlot,
    totalBags50Plot: Math.ceil(totalKgPlot / 50),
    bigBags1000Plot: Number((totalKgPlot / 1000).toFixed(2)),
    hasAnyPrice
  };
}

export function formatCurrencyBRL(value: number): string {
  return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

export function loadCustomPrescriptions(): CustomPrescription[] {
  try {
    const raw = localStorage.getItem(CUSTOM_PRESCRIPTIONS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveCustomPrescriptions(list: CustomPrescription[]): void {
  try {
    localStorage.setItem(CUSTOM_PRESCRIPTIONS_KEY, JSON.stringify(list));
  } catch (err) {
    console.warn('Erro ao salvar receitas personalizadas:', err);
  }
}
