import React, { useState, useMemo, useEffect } from 'react';
import {
  CustomFertilizerLineItem,
  CustomPrescription,
  NutrientProfile,
  Plot,
  PrescriptionApplicationMethod,
  PriceUnitType,
  SoilSample,
  UserAccount
} from '../types';
import { OFFICIAL_FERTILIZERS } from '../data/fertilizerCatalog';
import {
  EMPTY_NUTRIENTS,
  NUTRIENT_FIELDS,
  computeItemCostPerHa,
  computePrescriptionCostSummary,
  computeSuppliedNutrients,
  fertilizerToGuarantees,
  formatCurrencyBRL,
  formatGuaranteesSummary
} from '../lib/customPrescriptionStorage';
import {
  Plus,
  Trash2,
  Save,
  Copy,
  FileText,
  AlertTriangle,
  CheckCircle2,
  Bookmark,
  DollarSign,
  Sliders,
  Sparkles,
  UserCheck,
  ChevronDown,
  ChevronUp,
  Layers,
  RefreshCw,
  FolderOpen,
  Scale,
  PackageCheck
} from 'lucide-react';
import { NavTab } from './Sidebar';

interface OfficialItemSeed {
  timing: 'Plantio' | 'Cobertura';
  name: string;
  doseKgHa: number;
  guarantees: NutrientProfile;
  productSourceId?: string;
}

interface CustomFertilizationPanelProps {
  sample: SoilSample;
  plot: Plot | null;
  crop: string;
  yieldGoalLabel: string;
  plotArea: number;
  applicationMode: 'hectare' | 'linear' | 'planta';
  spacingRow: number;
  spacingPlant: number;
  plantsPerHa: number;
  officialReference: {
    sourceTitle: string;
    n: number;
    p2o5: number;
    k2o: number;
    items: OfficialItemSeed[];
  };
  currentUser?: UserAccount | null;
  savedPrescriptions: CustomPrescription[];
  activePrescriptionId: string | null;
  onSavePrescription: (prescription: CustomPrescription, setAsActive?: boolean) => void;
  onDeletePrescription: (id: string) => void;
  onSetActivePrescription: (id: string | null) => void;
  onNavigate: (tab: NavTab) => void;
}

const APPLICATION_METHODS: PrescriptionApplicationMethod[] = [
  'Sulco de Plantio',
  'Cobertura a Lanço',
  'Cova / Coroamento',
  'Fertirrigação',
  'Foliar',
  'Incorporado Pré-Plantio'
];

const PHASE_SUGGESTIONS = [
  'Plantio / Sulco',
  '1ª Cobertura',
  '2ª Cobertura',
  '3ª Cobertura',
  'Fertirrigação',
  'Foliar'
];

export const CustomFertilizationPanel: React.FC<CustomFertilizationPanelProps> = ({
  sample,
  plot,
  crop,
  yieldGoalLabel,
  plotArea,
  applicationMode,
  spacingRow,
  spacingPlant,
  plantsPerHa,
  officialReference,
  currentUser,
  savedPrescriptions,
  activePrescriptionId,
  onSavePrescription,
  onDeletePrescription,
  onSetActivePrescription,
  onNavigate
}) => {
  const safeRow = spacingRow > 0 ? spacingRow : 0.5;
  const safePlantsHa = plantsPerHa > 0 ? plantsPerHa : 1;
  const linearMetersPerHa = Math.round(10000 / safeRow);

  // Unidade de entrada rápida para doses (sincronizada inicialmente com FertilizationView)
  const [doseInputUnit, setDoseInputUnit] = useState<'hectare' | 'linear' | 'planta'>(applicationMode);

  useEffect(() => {
    setDoseInputUnit(applicationMode);
  }, [applicationMode]);

  const currentSeason = `${new Date().getFullYear()}/${new Date().getFullYear() + 1}`;

  const createEmptyDraft = (): CustomPrescription => ({
    id: `rx-${Date.now()}`,
    title: `${crop} — Prescrição Personalizada`,
    season: currentSeason,
    plotId: plot?.id,
    plotName: plot?.name || sample.plotName,
    sampleId: sample.id,
    crop,
    yieldGoalLabel,
    areaHa: plotArea,
    doseUnit: doseInputUnit,
    spacingRow: safeRow,
    spacingPlant,
    targetNutrients: { ...EMPTY_NUTRIENTS },
    items: [],
    referenceSnapshot: {
      sourceTitle: officialReference.sourceTitle,
      n: officialReference.n,
      p2o5: officialReference.p2o5,
      k2o: officialReference.k2o
    },
    justification: '',
    agronomistName: currentUser?.name || '',
    agronomistCrea: currentUser?.creaCrmv || '',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  });

  // Inicializa com receita ativa do talhão (se houver) ou rascunho pronto
  const initialDraft = (): CustomPrescription => {
    const matchingActive = savedPrescriptions.find(
      (r) => r.id === activePrescriptionId && (!r.plotId || r.plotId === plot?.id)
    );
    if (matchingActive) return JSON.parse(JSON.stringify(matchingActive));

    const matchingPlot = savedPrescriptions.find((r) => r.plotId && r.plotId === plot?.id);
    if (matchingPlot) return JSON.parse(JSON.stringify(matchingPlot));

    return {
      ...createEmptyDraft(),
      targetNutrients: {
        ...EMPTY_NUTRIENTS,
        n: officialReference.n,
        p2o5: officialReference.p2o5,
        k2o: officialReference.k2o
      },
      items: officialReference.items.map((it, idx) => ({
        id: `item-init-${Date.now()}-${idx}`,
        phaseName: it.timing === 'Plantio' ? 'Plantio / Sulco' : `${idx}ª Cobertura`,
        timingLabel: it.timing === 'Plantio' ? '0 DAP (Plantio)' : `${idx * 25} DAP`,
        method: it.timing === 'Plantio' ? 'Sulco de Plantio' : 'Cobertura a Lanço',
        productSourceId: it.productSourceId || 'custom',
        productName: it.name,
        guarantees: { ...it.guarantees },
        doseKgHa: it.doseKgHa,
        pricePerUnit: 0,
        priceUnit: 'ton'
      }))
    };
  };

  const [draft, setDraft] = useState<CustomPrescription>(initialDraft);
  const [expandedGuaranteesIds, setExpandedGuaranteesIds] = useState<Record<string, boolean>>({});
  const [showSavedDrawer, setShowSavedDrawer] = useState<boolean>(savedPrescriptions.length > 0);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);

  const showFeedback = (msg: string) => {
    setFeedbackMessage(msg);
    setTimeout(() => setFeedbackMessage(null), 3500);
  };

  // Conversões de unidade (kg/ha <-> g/m linear <-> g/planta)
  const kgHaToDisplay = (kgHa: number, unit: 'hectare' | 'linear' | 'planta'): number => {
    if (!kgHa || isNaN(kgHa)) return 0;
    if (unit === 'linear') return Number(((kgHa * safeRow) / 10).toFixed(2));
    if (unit === 'planta') return Number(((kgHa * 1000) / safePlantsHa).toFixed(2));
    return Number(kgHa.toFixed(1));
  };

  const displayToKgHa = (val: number, unit: 'hectare' | 'linear' | 'planta'): number => {
    if (!val || isNaN(val)) return 0;
    if (unit === 'linear') return Number(((val * 10) / safeRow).toFixed(2));
    if (unit === 'planta') return Number(((val * safePlantsHa) / 1000).toFixed(2));
    return Number(val.toFixed(2));
  };

  const unitShortLabel = (unit: 'hectare' | 'linear' | 'planta') => {
    if (unit === 'linear') return 'g/m';
    if (unit === 'planta') return 'g/planta';
    return 'kg/ha';
  };

  // Copiar da Recomendação Oficial atual
  const handleCopyFromOfficial = () => {
    setDraft((prev) => ({
      ...prev,
      crop,
      yieldGoalLabel,
      areaHa: plotArea,
      plotId: plot?.id,
      plotName: plot?.name || sample.plotName,
      sampleId: sample.id,
      spacingRow: safeRow,
      spacingPlant,
      targetNutrients: {
        ...prev.targetNutrients,
        n: officialReference.n,
        p2o5: officialReference.p2o5,
        k2o: officialReference.k2o
      },
      items: officialReference.items.map((it, idx) => ({
        id: `item-off-${Date.now()}-${idx}`,
        phaseName: it.timing === 'Plantio' ? 'Plantio / Sulco' : `${idx}ª Cobertura`,
        timingLabel: it.timing === 'Plantio' ? '0 DAP (Plantio)' : `${idx * 25} DAP`,
        method: it.timing === 'Plantio' ? 'Sulco de Plantio' : 'Cobertura a Lanço',
        productSourceId: it.productSourceId || 'custom',
        productName: it.name,
        guarantees: { ...it.guarantees },
        doseKgHa: it.doseKgHa,
        pricePerUnit: 0,
        priceUnit: 'ton'
      })),
      referenceSnapshot: {
        sourceTitle: officialReference.sourceTitle,
        n: officialReference.n,
        p2o5: officialReference.p2o5,
        k2o: officialReference.k2o
      }
    }));
    showFeedback('Recomendação oficial copiada para edição livre!');
  };

  // Iniciar receita em branco
  const handleNewBlank = () => {
    setDraft(createEmptyDraft());
    showFeedback('Nova receita personalizada em branco criada.');
  };

  // Adicionar nova linha de produto/fase
  const handleAddLineItem = () => {
    const idx = draft.items.length;
    const defaultFert = OFFICIAL_FERTILIZERS.find((f) => f.id === (idx === 0 ? 'fert-npk-04-14-08' : 'fert-ureia'))!;
    const newItem: CustomFertilizerLineItem = {
      id: `item-${Date.now()}-${idx}`,
      phaseName: PHASE_SUGGESTIONS[Math.min(idx, PHASE_SUGGESTIONS.length - 1)],
      timingLabel: idx === 0 ? '0 DAP (Plantio)' : `${idx * 25} DAP`,
      method: idx === 0 ? 'Sulco de Plantio' : 'Cobertura a Lanço',
      productSourceId: defaultFert.id,
      productName: defaultFert.name,
      guarantees: fertilizerToGuarantees(defaultFert),
      doseKgHa: 0,
      pricePerUnit: 0,
      priceUnit: 'ton'
    };
    setDraft((prev) => ({ ...prev, items: [...prev.items, newItem] }));
  };

  // Auto-gerar doses de produtos a partir das metas (macros + S + micros)
  const handleGenerateFromTargets = () => {
    const t = draft.targetNutrients;
    const generated: CustomFertilizerLineItem[] = [];

    // Preserva preços já informados pelo usuário se o produto coincidir
    const findPrice = (fertId: string) => {
      const old = draft.items.find((i) => i.productSourceId === fertId);
      return old ? { pricePerUnit: old.pricePerUnit || 0, priceUnit: old.priceUnit || ('ton' as PriceUnitType) } : { pricePerUnit: 0, priceUnit: 'ton' as PriceUnitType };
    };

    let nRemaining = t.n;
    let sRemaining = t.s;

    if (t.p2o5 > 0) {
      const mapFert = OFFICIAL_FERTILIZERS.find((f) => f.id === 'fert-map')!;
      const dose = Math.round((t.p2o5 / (mapFert.p2o5Percent / 100)) * 10) / 10;
      nRemaining = Math.max(0, nRemaining - dose * (mapFert.nPercent / 100));
      generated.push({
        id: `gen-p-${Date.now()}`,
        phaseName: 'Plantio / Sulco',
        timingLabel: '0 DAP (Plantio)',
        method: 'Sulco de Plantio',
        productSourceId: mapFert.id,
        productName: mapFert.name,
        guarantees: fertilizerToGuarantees(mapFert),
        doseKgHa: dose,
        ...findPrice(mapFert.id)
      });
    }

    if (nRemaining > 0) {
      // Se também há demanda de S, usa Sulfato de Amônio para ajudar no enxofre
      const nFert = sRemaining >= 15
        ? OFFICIAL_FERTILIZERS.find((f) => f.id === 'fert-sulfato-amonio')!
        : OFFICIAL_FERTILIZERS.find((f) => f.id === 'fert-ureia')!;
      const dose = Math.round((nRemaining / (nFert.nPercent / 100)) * 10) / 10;
      if (nFert.sPercent) sRemaining = Math.max(0, sRemaining - dose * (nFert.sPercent / 100));
      generated.push({
        id: `gen-n-${Date.now()}`,
        phaseName: '1ª Cobertura',
        timingLabel: '25–30 DAP',
        method: 'Cobertura a Lanço',
        productSourceId: nFert.id,
        productName: nFert.name,
        guarantees: fertilizerToGuarantees(nFert),
        doseKgHa: dose,
        ...findPrice(nFert.id)
      });
    }

    if (t.k2o > 0) {
      const kFert = OFFICIAL_FERTILIZERS.find((f) => f.id === 'fert-kcl')!;
      const dose = Math.round((t.k2o / (kFert.k2oPercent / 100)) * 10) / 10;
      generated.push({
        id: `gen-k-${Date.now()}`,
        phaseName: '2ª Cobertura',
        timingLabel: '35–45 DAP',
        method: 'Cobertura a Lanço',
        productSourceId: kFert.id,
        productName: kFert.name,
        guarantees: fertilizerToGuarantees(kFert),
        doseKgHa: dose,
        ...findPrice(kFert.id)
      });
    }

    if (t.mg > 0 || sRemaining > 5) {
      const mgSFert = OFFICIAL_FERTILIZERS.find((f) => f.id === 'fert-sulfato-magnesio')!;
      const dose = t.mg > 0
        ? Math.round((t.mg / ((mgSFert.mgPercent || 9.5) / 100)) * 10) / 10
        : Math.round((sRemaining / ((mgSFert.sPercent || 12) / 100)) * 10) / 10;
      generated.push({
        id: `gen-mgs-${Date.now()}`,
        phaseName: 'Secundários (Mg/S)',
        timingLabel: 'Plantio / Cobertura',
        method: 'Cobertura a Lanço',
        productSourceId: mgSFert.id,
        productName: mgSFert.name,
        guarantees: fertilizerToGuarantees(mgSFert),
        doseKgHa: dose,
        ...findPrice(mgSFert.id)
      });
    }

    if (t.b > 0) {
      const bFert = OFFICIAL_FERTILIZERS.find((f) => f.id === 'fert-acido-borico')!;
      const dose = Math.round((t.b / ((bFert.bPercent || 17) / 100)) * 10) / 10;
      generated.push({
        id: `gen-b-${Date.now()}`,
        phaseName: 'Micronutrientes (B)',
        timingLabel: 'Plantio / Foliar',
        method: 'Sulco de Plantio',
        productSourceId: bFert.id,
        productName: bFert.name,
        guarantees: fertilizerToGuarantees(bFert),
        doseKgHa: dose,
        ...findPrice(bFert.id)
      });
    }

    if (t.zn > 0) {
      const znFert = OFFICIAL_FERTILIZERS.find((f) => f.id === 'fert-sulfato-zinco')!;
      const dose = Math.round((t.zn / ((znFert.znPercent || 35) / 100)) * 10) / 10;
      generated.push({
        id: `gen-zn-${Date.now()}`,
        phaseName: 'Micronutrientes (Zn)',
        timingLabel: 'Plantio / Foliar',
        method: 'Sulco de Plantio',
        productSourceId: znFert.id,
        productName: znFert.name,
        guarantees: fertilizerToGuarantees(znFert),
        doseKgHa: dose,
        ...findPrice(znFert.id)
      });
    }

    if (t.cu > 0) {
      const cuFert = OFFICIAL_FERTILIZERS.find((f) => f.id === 'fert-sulfato-cobre')!;
      const dose = Math.round((t.cu / ((cuFert.cuPercent || 25) / 100)) * 10) / 10;
      generated.push({
        id: `gen-cu-${Date.now()}`,
        phaseName: 'Micronutrientes (Cu)',
        timingLabel: 'Foliar / Solo',
        method: 'Foliar',
        productSourceId: cuFert.id,
        productName: cuFert.name,
        guarantees: fertilizerToGuarantees(cuFert),
        doseKgHa: dose,
        ...findPrice(cuFert.id)
      });
    }

    if (t.mn > 0) {
      const mnFert = OFFICIAL_FERTILIZERS.find((f) => f.id === 'fert-sulfato-manganes')!;
      const dose = Math.round((t.mn / ((mnFert.mnPercent || 31) / 100)) * 10) / 10;
      generated.push({
        id: `gen-mn-${Date.now()}`,
        phaseName: 'Micronutrientes (Mn)',
        timingLabel: 'Foliar / Solo',
        method: 'Foliar',
        productSourceId: mnFert.id,
        productName: mnFert.name,
        guarantees: fertilizerToGuarantees(mnFert),
        doseKgHa: dose,
        ...findPrice(mnFert.id)
      });
    }

    if (generated.length === 0) {
      showFeedback('Informe ao menos uma meta de nutriente acima de 0 para gerar os produtos.');
      return;
    }

    setDraft((prev) => ({ ...prev, items: generated }));
    showFeedback(`${generated.length} linha(s) de produto geradas para atender suas metas!`);
  };

  // Atualiza campos de uma linha de produto
  const updateItem = (id: string, patch: Partial<CustomFertilizerLineItem>) => {
    setDraft((prev) => ({
      ...prev,
      items: prev.items.map((item) => (item.id === id ? { ...item, ...patch } : item))
    }));
  };

  const handleSelectProductSource = (itemId: string, sourceId: string) => {
    if (sourceId === 'custom') {
      updateItem(itemId, {
        productSourceId: 'custom',
        productName: 'Formulado Próprio (Custom)'
      });
      setExpandedGuaranteesIds((prev) => ({ ...prev, [itemId]: true }));
      return;
    }
    const fert = OFFICIAL_FERTILIZERS.find((f) => f.id === sourceId);
    if (!fert) return;
    updateItem(itemId, {
      productSourceId: fert.id,
      productName: fert.name,
      guarantees: fertilizerToGuarantees(fert)
    });
  };

  const handleUpdateGuarantee = (itemId: string, key: keyof NutrientProfile, val: number) => {
    setDraft((prev) => ({
      ...prev,
      items: prev.items.map((item) =>
        item.id === itemId
          ? { ...item, guarantees: { ...item.guarantees, [key]: isNaN(val) ? 0 : Math.max(0, val) } }
          : item
      )
    }));
  };

  const handleDuplicateItem = (item: CustomFertilizerLineItem) => {
    const clone: CustomFertilizerLineItem = {
      ...item,
      id: `item-dup-${Date.now()}`,
      phaseName: `${item.phaseName} (Cópia)`,
      guarantees: { ...item.guarantees }
    };
    setDraft((prev) => ({ ...prev, items: [...prev.items, clone] }));
  };

  const handleRemoveItem = (id: string) => {
    setDraft((prev) => ({ ...prev, items: prev.items.filter((i) => i.id !== id) }));
  };

  // Salvar receita (atualiza se já existe ou cria nova)
  const handleSave = (asNewCopy = false, activateInReport = true) => {
    const now = new Date().toISOString();
    const record: CustomPrescription = {
      ...draft,
      id: asNewCopy ? `rx-${Date.now()}` : draft.id,
      title: asNewCopy ? `${draft.title} (Cópia)` : (draft.title.trim() || `${crop} — Prescrição Personalizada`),
      plotId: plot?.id,
      plotName: plot?.name || sample.plotName,
      sampleId: sample.id,
      crop,
      yieldGoalLabel,
      areaHa: plotArea,
      doseUnit: doseInputUnit,
      spacingRow: safeRow,
      spacingPlant,
      referenceSnapshot: {
        sourceTitle: officialReference.sourceTitle,
        n: officialReference.n,
        p2o5: officialReference.p2o5,
        k2o: officialReference.k2o
      },
      createdAt: asNewCopy ? now : draft.createdAt || now,
      updatedAt: now
    };
    setDraft(record);
    onSavePrescription(record, activateInReport);
    showFeedback(asNewCopy ? 'Cópia salva na biblioteca de receitas!' : 'Receita salva e vinculada ao talhão e relatório PDF!');
  };

  // Reutilizar receita salva em outro talhão (carrega mantendo dados e adaptando ao talhão atual)
  const handleApplySavedToCurrentPlot = (rx: CustomPrescription, cloneMode: boolean) => {
    if (cloneMode) {
      setDraft({
        ...JSON.parse(JSON.stringify(rx)),
        id: `rx-${Date.now()}`,
        title: `${rx.title} — ${plot?.name || sample.plotName}`,
        plotId: plot?.id,
        plotName: plot?.name || sample.plotName,
        sampleId: sample.id,
        areaHa: plotArea,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      });
      showFeedback(`Receita "${rx.title}" aplicada como base para ${plot?.name || sample.plotName}. Clique em Salvar para registrar!`);
    } else {
      setDraft(JSON.parse(JSON.stringify(rx)));
      onSetActivePrescription(rx.id);
      showFeedback(`Receita "${rx.title}" carregada e ativada no relatório.`);
    }
  };

  // Cálculos ao vivo: nutrientes fornecidos, custos e alertas suaves
  const supplied = useMemo(() => computeSuppliedNutrients(draft.items), [draft.items]);
  const costSummary = useMemo(
    () => computePrescriptionCostSummary(draft.items, plotArea),
    [draft.items, plotArea]
  );

  const costPerPlant = safePlantsHa > 0 ? costSummary.totalCostPerHa / safePlantsHa : 0;
  const costPer100m = linearMetersPerHa > 0 ? (costSummary.totalCostPerHa / linearMetersPerHa) * 100 : 0;

  // Alertas agronômicos suaves (não bloqueiam o agrônomo)
  const safetyWarnings = useMemo(() => {
    const warnings: string[] = [];
    for (const f of NUTRIENT_FIELDS) {
      if (f.highWarningKgHa && supplied[f.key] > f.highWarningKgHa) {
        warnings.push(
          `${f.label} (${f.symbol}) está em ${supplied[f.key].toFixed(f.decimals)} kg/ha — acima da faixa usual (${f.highWarningKgHa} kg/ha). Confira a dose.`
        );
      }
    }
    // Alerta de salinidade no sulco de plantio (K2O alto no sulco)
    const furrowK2O = draft.items
      .filter((i) => i.method === 'Sulco de Plantio')
      .reduce((acc, i) => acc + i.doseKgHa * ((i.guarantees.k2o || 0) / 100), 0);
    if (furrowK2O > 80) {
      warnings.push(
        `Atenção ao efeito salino: ${furrowK2O.toFixed(1)} kg/ha de K₂O aplicados direto no sulco de plantio (recomendável avaliar parcelamento em cobertura acima de 60–80 kg/ha).`
      );
    }
    return warnings;
  }, [supplied, draft.items]);

  const isCurrentActiveInReport = activePrescriptionId === draft.id;

  return (
    <div className="space-y-6">
      {/* Banner de Identidade: Prescrição Personalizada do Agrônomo */}
      <div className="bg-gradient-to-r from-amber-50 via-emerald-50/60 to-white border border-amber-300 rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-100 border border-amber-300 flex items-center justify-center shrink-0">
            <UserCheck className="w-5 h-5 text-amber-800" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-base font-extrabold text-gray-900">
                Adubação Personalizada (Prescrição do Agrônomo)
              </h3>
              <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-amber-200 text-amber-950">
                Responsabilidade Técnica
              </span>
              {isCurrentActiveInReport && (
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-600 text-white flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3" />
                  Ativa no Relatório PDF
                </span>
              )}
            </div>
            <p className="text-xs text-gray-600 mt-1">
              Defina suas próprias metas de <strong>N, P₂O₅, K₂O, secundários e micros</strong>, escolha adubos do catálogo ou formulados próprios, informe preços e salve receitas reutilizáveis para qualquer talhão ou safra.
            </p>
          </div>
        </div>

        {/* Ações Rápidas */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleCopyFromOfficial}
            className="px-3 py-2 rounded-xl text-xs font-bold bg-white border border-emerald-300 text-[#173F2B] hover:bg-emerald-50 flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Copiar Oficial</span>
          </button>
          <button
            type="button"
            onClick={handleNewBlank}
            className="px-3 py-2 rounded-xl text-xs font-bold bg-white border border-gray-300 text-gray-700 hover:bg-gray-50 flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Do Zero</span>
          </button>
          <button
            type="button"
            onClick={() => handleSave(false, true)}
            className="px-4 py-2 rounded-xl text-xs font-bold bg-[#173F2B] text-white hover:bg-[#2F7D32] flex items-center gap-1.5 shadow-xs cursor-pointer"
          >
            <Save className="w-3.5 h-3.5 text-[#8BC34A]" />
            <span>Salvar Receita</span>
          </button>
        </div>
      </div>

      {feedbackMessage && (
        <div className="bg-emerald-600 text-white text-xs font-bold px-4 py-3 rounded-xl shadow-md flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{feedbackMessage}</span>
        </div>
      )}

      {/* 1. BIBLIOTECA DE RECEITAS SALVAS (PONTO 1) */}
      <div className="bg-white rounded-2xl border border-gray-200 shadow-xs overflow-hidden">
        <button
          type="button"
          onClick={() => setShowSavedDrawer((prev) => !prev)}
          className="w-full px-5 py-3.5 bg-gray-50/80 hover:bg-gray-100/80 flex items-center justify-between text-left cursor-pointer"
        >
          <div className="flex items-center gap-2">
            <Bookmark className="w-4 h-4 text-[#2F7D32]" />
            <span className="text-xs font-extrabold text-gray-900 uppercase tracking-wider">
              Receitas Personalizadas Salvas ({savedPrescriptions.length})
            </span>
            <span className="text-[11px] text-gray-500 hidden sm:inline">
              • Reutilize em outros talhões ou safras
            </span>
          </div>
          {showSavedDrawer ? <ChevronUp className="w-4 h-4 text-gray-500" /> : <ChevronDown className="w-4 h-4 text-gray-500" />}
        </button>

        {showSavedDrawer && (
          <div className="p-4 border-t border-gray-200">
            {savedPrescriptions.length === 0 ? (
              <div className="text-center py-6 text-xs text-gray-500">
                <FolderOpen className="w-8 h-8 text-gray-300 mx-auto mb-2" />
                Nenhuma receita personalizada salva ainda. Monte sua prescrição abaixo e clique em <strong>Salvar Receita</strong>.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {savedPrescriptions.map((rx) => {
                  const rxCost = computePrescriptionCostSummary(rx.items, plotArea);
                  const isActive = activePrescriptionId === rx.id;
                  const isEditingThis = draft.id === rx.id;

                  return (
                    <div
                      key={rx.id}
                      className={`p-3.5 rounded-xl border text-xs flex flex-col justify-between gap-2.5 transition-all ${
                        isEditingThis
                          ? 'bg-emerald-50/50 border-[#2F7D32] ring-2 ring-[#2F7D32]/20'
                          : 'bg-white border-gray-200 hover:border-emerald-300'
                      }`}
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <span className="font-extrabold text-gray-900 line-clamp-1">{rx.title}</span>
                          {isActive && (
                            <span className="text-[9px] font-black uppercase bg-emerald-600 text-white px-1.5 py-0.5 rounded shrink-0">
                              PDF
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-gray-500 mt-1 flex flex-wrap gap-x-2 gap-y-0.5">
                          <span>🌱 {rx.crop}</span>
                          <span>• {rx.season}</span>
                          {rx.plotName && <span>• {rx.plotName}</span>}
                        </div>
                        <div className="mt-1.5 flex items-center justify-between text-[11px]">
                          <span className="text-gray-600">{rx.items.length} produto(s)</span>
                          {rxCost.hasAnyPrice ? (
                            <span className="font-bold text-emerald-800">
                              {formatCurrencyBRL(rxCost.totalCostPerHa)}/ha
                            </span>
                          ) : (
                            <span className="text-gray-400">Sem preço</span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 pt-2 border-t border-gray-100">
                        <button
                          type="button"
                          onClick={() => handleApplySavedToCurrentPlot(rx, false)}
                          className="flex-1 px-2 py-1.5 rounded-lg bg-[#173F2B] text-white font-bold text-[10px] hover:bg-[#2F7D32] cursor-pointer"
                        >
                          Carregar
                        </button>
                        <button
                          type="button"
                          onClick={() => handleApplySavedToCurrentPlot(rx, true)}
                          className="px-2 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 font-bold text-[10px] hover:bg-emerald-100 flex items-center gap-1 cursor-pointer"
                          title="Reutilizar esta receita neste talhão como nova cópia"
                        >
                          <Copy className="w-3 h-3" />
                          <span>Reusar</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeletePrescription(rx.id)}
                          className="p-1.5 rounded-lg text-gray-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                          title="Excluir receita"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* 2. DADOS DA RECEITA & IDENTIFICAÇÃO DO AGRÔNOMO */}
      <div className="bg-white rounded-2xl border border-gray-200 shadow-xs p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b pb-3">
          <h4 className="text-sm font-extrabold text-gray-900 flex items-center gap-2">
            <FileText className="w-4 h-4 text-[#2F7D32]" />
            <span>Identificação da Receita & Responsável Técnico</span>
          </h4>
          <button
            type="button"
            onClick={() => handleSave(true, false)}
            className="text-[11px] font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-lg hover:bg-emerald-100 flex items-center gap-1 cursor-pointer self-start"
          >
            <Copy className="w-3 h-3" />
            <span>Salvar como Nova Cópia</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div className="sm:col-span-2">
            <label className="block text-[10px] font-bold text-gray-500 uppercase mb-1">Nome / Título da Receita</label>
            <input
              type="text"
              value={draft.title}
              onChange={(e) => setDraft((prev) => ({ ...prev, title: e.target.value }))}
              placeholder="Ex: Café Conilon Irrigado — Manejo Alta Carga"
              className="w-full p-2 rounded-xl border border-gray-300 font-bold text-gray-900 bg-white focus:ring-2 focus:ring-[#2F7D32]/20"
            />
          </div>
          <div>
            <label className="block text-[10px] font-bold text-gray-500 uppercase mb-1">Safra / Ciclo</label>
            <input
              type="text"
              value={draft.season}
              onChange={(e) => setDraft((prev) => ({ ...prev, season: e.target.value }))}
              placeholder="2026/2027"
              className="w-full p-2 rounded-xl border border-gray-300 font-semibold text-gray-900 bg-white"
            />
          </div>
          <div>
            <label className="block text-[10px] font-bold text-gray-500 uppercase mb-1">Unidade das Doses</label>
            <select
              value={doseInputUnit}
              onChange={(e) => setDoseInputUnit(e.target.value as 'hectare' | 'linear' | 'planta')}
              className="w-full p-2 rounded-xl border border-gray-300 font-bold text-gray-900 bg-white cursor-pointer"
            >
              <option value="hectare">kg/ha (por hectare)</option>
              <option value="linear">g/m linear (sulco)</option>
              <option value="planta">g/planta (cova)</option>
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="block text-[10px] font-bold text-gray-500 uppercase mb-1">Engenheiro(a) Agrônomo(a) / Técnico</label>
            <input
              type="text"
              value={draft.agronomistName}
              onChange={(e) => setDraft((prev) => ({ ...prev, agronomistName: e.target.value }))}
              placeholder="Nome completo do profissional"
              className="w-full p-2 rounded-xl border border-gray-300 font-semibold text-gray-900 bg-white"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-[10px] font-bold text-gray-500 uppercase mb-1">Registro Profissional (CREA / CFTA)</label>
            <input
              type="text"
              value={draft.agronomistCrea}
              onChange={(e) => setDraft((prev) => ({ ...prev, agronomistCrea: e.target.value }))}
              placeholder="Ex: CREA-BA 123456/D"
              className="w-full p-2 rounded-xl border border-gray-300 font-semibold text-gray-900 bg-white"
            />
          </div>
        </div>
      </div>

      {/* 3. METAS NUTRICIONAIS: MACROS + SECUNDÁRIOS + MICRONUTRIENTES (PONTO 2) */}
      <div className="bg-white rounded-2xl border border-gray-200 shadow-xs p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b pb-3">
          <div>
            <h4 className="text-sm font-extrabold text-gray-900 flex items-center gap-2">
              <Sliders className="w-4 h-4 text-[#2F7D32]" />
              <span>Metas de Nutrientes do Agrônomo ({unitShortLabel(doseInputUnit)})</span>
            </h4>
            <p className="text-xs text-gray-500 mt-0.5">
              Defina quanto deseja aplicar de <strong>Macronutrientes, Secundários e Micronutrientes</strong>. As doses são convertidas automaticamente para o talhão.
            </p>
          </div>
          <button
            type="button"
            onClick={handleGenerateFromTargets}
            className="px-3.5 py-2 rounded-xl text-xs font-bold bg-amber-100 text-amber-950 border border-amber-300 hover:bg-amber-200 flex items-center gap-1.5 cursor-pointer self-start"
          >
            <Sparkles className="w-3.5 h-3.5 text-amber-800" />
            <span>Sugerir Produtos pelas Metas</span>
          </button>
        </div>

        {/* Grade agrupada por categoria de nutriente */}
        {(['macro', 'secundario', 'micro'] as const).map((group) => {
          const fields = NUTRIENT_FIELDS.filter((f) => f.group === group);
          const groupTitle =
            group === 'macro'
              ? 'Macronutrientes Primários (NPK)'
              : group === 'secundario'
              ? 'Macronutrientes Secundários (S, Ca, Mg)'
              : 'Micronutrientes (B, Zn, Cu, Mn)';
          const groupBadge =
            group === 'macro'
              ? 'bg-emerald-50 border-emerald-200'
              : group === 'secundario'
              ? 'bg-blue-50/70 border-blue-200'
              : 'bg-purple-50/70 border-purple-200';

          return (
            <div key={group} className={`p-3.5 rounded-xl border ${groupBadge} space-y-2.5`}>
              <span className="text-[10px] font-black uppercase tracking-wider text-gray-700 block">
                {groupTitle}
              </span>
              <div className={`grid gap-3 ${group === 'micro' ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-1 sm:grid-cols-3'}`}>
                {fields.map((f) => {
                  const targetKgHa = draft.targetNutrients[f.key] || 0;
                  const suppliedKgHa = supplied[f.key] || 0;
                  const officialVal = f.key === 'n' ? officialReference.n : f.key === 'p2o5' ? officialReference.p2o5 : f.key === 'k2o' ? officialReference.k2o : null;
                  const diffSupplied = suppliedKgHa - targetKgHa;

                  return (
                    <div key={f.key} className="bg-white p-2.5 rounded-xl border border-gray-200 space-y-1.5">
                      <div className="flex items-center justify-between">
                        <label className="text-[11px] font-extrabold text-gray-900">
                          {f.label} ({f.symbol})
                        </label>
                        <span className="text-[10px] text-gray-400 font-semibold">{unitShortLabel(doseInputUnit)}</span>
                      </div>
                      <input
                        type="number"
                        min="0"
                        step={f.step}
                        value={kgHaToDisplay(targetKgHa, doseInputUnit) || ''}
                        placeholder="0"
                        onChange={(e) => {
                          const parsed = parseFloat(e.target.value);
                          const kgHa = isNaN(parsed) ? 0 : displayToKgHa(parsed, doseInputUnit);
                          setDraft((prev) => ({
                            ...prev,
                            targetNutrients: { ...prev.targetNutrients, [f.key]: kgHa }
                          }));
                        }}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-gray-300 text-xs font-black text-gray-900 focus:ring-2 focus:ring-[#2F7D32]/20"
                      />
                      <div className="flex items-center justify-between text-[10px]">
                        <span className="text-gray-500">
                          Entregue: <strong className="text-gray-800">{suppliedKgHa.toFixed(f.decimals)}</strong> kg/ha
                        </span>
                        {targetKgHa > 0 && (
                          <span
                            className={`font-bold ${
                              Math.abs(diffSupplied) <= Math.max(0.5, targetKgHa * 0.05)
                                ? 'text-emerald-700'
                                : diffSupplied < 0
                                ? 'text-amber-700'
                                : 'text-blue-700'
                            }`}
                          >
                            {diffSupplied >= 0 ? `+${diffSupplied.toFixed(f.decimals)}` : diffSupplied.toFixed(f.decimals)}
                          </span>
                        )}
                      </div>
                      {officialVal !== null && (
                        <div className="text-[10px] text-emerald-800 bg-emerald-50/70 px-1.5 py-0.5 rounded flex justify-between">
                          <span>Ref. oficial: {officialVal} kg/ha</span>
                          {targetKgHa !== officialVal && (
                            <span className="font-bold">
                              ({targetKgHa - officialVal > 0 ? '+' : ''}{Math.round(targetKgHa - officialVal)})
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {/* 4. PRODUTOS, FASES, GARANTIAS & PREÇOS (PONTO 2 + PONTO 3) */}
      <div className="bg-white rounded-2xl border border-gray-200 shadow-xs p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b pb-3">
          <div>
            <h4 className="text-sm font-extrabold text-gray-900 flex items-center gap-2">
              <Layers className="w-4 h-4 text-[#2F7D32]" />
              <span>Plano de Produtos, Parcelamentos & Preços ({draft.items.length})</span>
            </h4>
            <p className="text-xs text-gray-500 mt-0.5">
              Escolha produtos do catálogo oficial ou crie um <strong>formulado próprio</strong> com qualquer % de N-P-K, secundários e micros. Informe o preço (R$/t, R$/sc 50kg ou R$/kg) para estimar o custo.
            </p>
          </div>

          <button
            type="button"
            onClick={handleAddLineItem}
            className="px-3.5 py-2 rounded-xl text-xs font-bold bg-[#173F2B] text-white hover:bg-[#2F7D32] flex items-center gap-1.5 cursor-pointer self-start"
          >
            <Plus className="w-3.5 h-3.5 text-[#8BC34A]" />
            <span>Adicionar Produto / Fase</span>
          </button>
        </div>

        {draft.items.length === 0 ? (
          <div className="text-center py-8 bg-gray-50 rounded-xl border border-dashed border-gray-300 text-xs text-gray-500">
            Nenhum produto adicionado. Clique em <strong>Adicionar Produto / Fase</strong> ou em <strong>Sugerir Produtos pelas Metas</strong> acima.
          </div>
        ) : (
          <div className="space-y-4">
            {draft.items.map((item, idx) => {
              const isExpanded = !!expandedGuaranteesIds[item.id] || item.productSourceId === 'custom';
              const totalKgItem = Math.round(item.doseKgHa * plotArea);
              const totalBagsItem = Math.ceil(totalKgItem / 50);
              const bigBagsItem = (totalKgItem / 1000).toFixed(2);
              const gramsPerMeter = ((item.doseKgHa * safeRow) / 10).toFixed(1);
              const gramsPer10m = (Number(gramsPerMeter) * 10).toFixed(0);
              const gramsPerPlant = ((item.doseKgHa * 1000) / safePlantsHa).toFixed(1);
              const costPerHa = computeItemCostPerHa(item);
              const costTotalPlot = costPerHa * plotArea;

              return (
                <div
                  key={item.id}
                  className="p-4 rounded-xl border border-gray-200 bg-[#F8FAF8] space-y-3"
                >
                  {/* Linha 1: Fase, Época, Modo, Produto */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 text-xs">
                    <div className="lg:col-span-2">
                      <label className="block text-[10px] font-bold text-gray-500 uppercase mb-1">
                        Fase #{idx + 1}
                      </label>
                      <input
                        type="text"
                        list={`phases-${item.id}`}
                        value={item.phaseName}
                        onChange={(e) => updateItem(item.id, { phaseName: e.target.value })}
                        className="w-full p-2 rounded-lg border border-gray-300 font-bold bg-white text-gray-900"
                      />
                      <datalist id={`phases-${item.id}`}>
                        {PHASE_SUGGESTIONS.map((p) => (
                          <option key={p} value={p} />
                        ))}
                      </datalist>
                    </div>

                    <div className="lg:col-span-2">
                      <label className="block text-[10px] font-bold text-gray-500 uppercase mb-1">
                        Época / Estádio
                      </label>
                      <input
                        type="text"
                        value={item.timingLabel}
                        onChange={(e) => updateItem(item.id, { timingLabel: e.target.value })}
                        placeholder="Ex: 30 DAP"
                        className="w-full p-2 rounded-lg border border-gray-300 font-medium bg-white text-gray-900"
                      />
                    </div>

                    <div className="lg:col-span-3">
                      <label className="block text-[10px] font-bold text-gray-500 uppercase mb-1">
                        Modo de Aplicação
                      </label>
                      <select
                        value={item.method}
                        onChange={(e) =>
                          updateItem(item.id, { method: e.target.value as PrescriptionApplicationMethod })
                        }
                        className="w-full p-2 rounded-lg border border-gray-300 font-semibold bg-white text-gray-900 cursor-pointer"
                      >
                        {APPLICATION_METHODS.map((m) => (
                          <option key={m} value={m}>
                            {m}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="lg:col-span-5">
                      <label className="block text-[10px] font-bold text-gray-500 uppercase mb-1">
                        Produto / Fertilizante (Catálogo ou Próprio)
                      </label>
                      <select
                        value={item.productSourceId || 'custom'}
                        onChange={(e) => handleSelectProductSource(item.id, e.target.value)}
                        className="w-full p-2 rounded-lg border border-gray-300 font-bold bg-white text-gray-900 cursor-pointer"
                      >
                        <option value="custom">✨ Produto / Formulado Próprio (Editar Manual)</option>
                        <optgroup label="Formulados NPK">
                          {OFFICIAL_FERTILIZERS.filter((f) => f.category === 'formulado').map((f) => (
                            <option key={f.id} value={f.id}>
                              {f.name} ({f.nPercent}-{f.p2o5Percent}-{f.k2oPercent})
                            </option>
                          ))}
                        </optgroup>
                        <optgroup label="Nitrogenados">
                          {OFFICIAL_FERTILIZERS.filter((f) => f.category === 'nitrogenado').map((f) => (
                            <option key={f.id} value={f.id}>
                              {f.name} ({f.nPercent}% N{f.sPercent ? ` + ${f.sPercent}% S` : ''})
                            </option>
                          ))}
                        </optgroup>
                        <optgroup label="Fosfatados">
                          {OFFICIAL_FERTILIZERS.filter((f) => f.category === 'fosfatado').map((f) => (
                            <option key={f.id} value={f.id}>
                              {f.name} ({f.p2o5Percent}% P₂O₅{f.nPercent ? ` + ${f.nPercent}% N` : ''})
                            </option>
                          ))}
                        </optgroup>
                        <optgroup label="Potássicos">
                          {OFFICIAL_FERTILIZERS.filter((f) => f.category === 'potassico').map((f) => (
                            <option key={f.id} value={f.id}>
                              {f.name} ({f.k2oPercent}% K₂O)
                            </option>
                          ))}
                        </optgroup>
                        <optgroup label="Secundários & Micronutrientes">
                          {OFFICIAL_FERTILIZERS.filter(
                            (f) => f.category === 'calcico_magnesiano' || f.category === 'micronutriente'
                          ).map((f) => (
                            <option key={f.id} value={f.id}>
                              {f.name} {f.otherNutrients ? `(${f.otherNutrients})` : ''}
                            </option>
                          ))}
                        </optgroup>
                      </select>
                    </div>
                  </div>

                  {/* Nome personalizado caso 'custom' */}
                  {item.productSourceId === 'custom' && (
                    <div>
                      <label className="block text-[10px] font-bold text-amber-800 uppercase mb-1">
                        Nome Comercial do Produto / Formulado Próprio
                      </label>
                      <input
                        type="text"
                        value={item.productName}
                        onChange={(e) => updateItem(item.id, { productName: e.target.value })}
                        placeholder="Ex: Formulado 19-04-19 + 0,5% B + 0,5% Zn"
                        className="w-full p-2 rounded-lg border border-amber-300 font-bold bg-white text-gray-900 text-xs"
                      />
                    </div>
                  )}

                  {/* Linha 2: Dose, Preço e Ações */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 text-xs items-end">
                    <div className="lg:col-span-3">
                      <label className="block text-[10px] font-bold text-gray-500 uppercase mb-1">
                        Dose ({unitShortLabel(doseInputUnit)})
                      </label>
                      <input
                        type="number"
                        min="0"
                        step={doseInputUnit === 'hectare' ? '1' : '0.1'}
                        value={kgHaToDisplay(item.doseKgHa, doseInputUnit) || ''}
                        placeholder="0"
                        onChange={(e) => {
                          const parsed = parseFloat(e.target.value);
                          updateItem(item.id, {
                            doseKgHa: isNaN(parsed) ? 0 : displayToKgHa(parsed, doseInputUnit)
                          });
                        }}
                        className="w-full p-2 rounded-lg border border-emerald-400 font-black text-emerald-950 bg-white focus:ring-2 focus:ring-[#2F7D32]/20"
                      />
                    </div>

                    <div className="lg:col-span-3">
                      <label className="block text-[10px] font-bold text-gray-500 uppercase mb-1">
                        Preço do Produto (R$)
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="1"
                        value={item.pricePerUnit || ''}
                        placeholder="Ex: 3200"
                        onChange={(e) => {
                          const parsed = parseFloat(e.target.value);
                          updateItem(item.id, { pricePerUnit: isNaN(parsed) ? 0 : Math.max(0, parsed) });
                        }}
                        className="w-full p-2 rounded-lg border border-gray-300 font-bold bg-white text-gray-900"
                      />
                    </div>

                    <div className="lg:col-span-2">
                      <label className="block text-[10px] font-bold text-gray-500 uppercase mb-1">
                        Unidade Preço
                      </label>
                      <select
                        value={item.priceUnit || 'ton'}
                        onChange={(e) => updateItem(item.id, { priceUnit: e.target.value as PriceUnitType })}
                        className="w-full p-2 rounded-lg border border-gray-300 font-semibold bg-white text-gray-900 cursor-pointer"
                      >
                        <option value="ton">R$/tonelada</option>
                        <option value="bag50">R$/saco 50kg</option>
                        <option value="kg">R$/kg</option>
                      </select>
                    </div>

                    <div className="lg:col-span-4 flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedGuaranteesIds((prev) => ({ ...prev, [item.id]: !isExpanded }))
                        }
                        className="px-2.5 py-2 rounded-lg bg-white border border-gray-300 text-gray-700 font-bold text-[11px] hover:bg-gray-100 flex items-center gap-1 cursor-pointer"
                      >
                        <span>Garantias (%)</span>
                        {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDuplicateItem(item)}
                        className="p-2 rounded-lg bg-white border border-gray-300 text-gray-600 hover:bg-emerald-50 hover:text-emerald-800 cursor-pointer"
                        title="Duplicar fase/produto"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() => handleRemoveItem(item.id)}
                        className="p-2 rounded-lg bg-white border border-red-200 text-red-600 hover:bg-red-50 cursor-pointer"
                        title="Remover produto"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Resumo operacional & custo por linha */}
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] bg-white px-3 py-2 rounded-lg border border-gray-200">
                    <span className="font-mono text-gray-600">
                      <strong>Garantia:</strong> {formatGuaranteesSummary(item.guarantees)}
                    </span>
                    <span className="text-gray-300">|</span>
                    <span className="font-bold text-gray-900">{item.doseKgHa.toFixed(1)} kg/ha</span>
                    <span className="text-emerald-800 font-semibold">{gramsPerMeter} g/m ({gramsPer10m} g/10m)</span>
                    <span className="text-blue-800 font-semibold">{gramsPerPlant} g/planta</span>
                    <span className="text-gray-700 font-semibold">
                      Talhão: {totalKgItem.toLocaleString('pt-BR')} kg ({totalBagsItem} sc 50kg / {bigBagsItem} BB)
                    </span>
                    {costPerHa > 0 && (
                      <>
                        <span className="text-gray-300">|</span>
                        <span className="font-extrabold text-amber-800">
                          {formatCurrencyBRL(costPerHa)}/ha ({formatCurrencyBRL(costTotalPlot)} total)
                        </span>
                      </>
                    )}
                  </div>

                  {/* Grade editável das 10 garantias (%) */}
                  {isExpanded && (
                    <div className="p-3 bg-white rounded-xl border border-amber-200 space-y-2">
                      <div className="text-[10px] font-black uppercase text-amber-900">
                        Teores de Garantia do Produto (% em peso) — ajuste livre conforme rótulo da nota fiscal
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-5 lg:grid-cols-10 gap-2">
                        {NUTRIENT_FIELDS.map((f) => (
                          <div key={f.key}>
                            <label className="block text-[10px] font-bold text-gray-600 mb-0.5">{f.symbol} (%)</label>
                            <input
                              type="number"
                              min="0"
                              max="100"
                              step="0.1"
                              value={item.guarantees[f.key] || ''}
                              placeholder="0"
                              onChange={(e) => handleUpdateGuarantee(item.id, f.key, parseFloat(e.target.value))}
                              className="w-full px-2 py-1 rounded border border-gray-300 text-xs font-bold text-center text-gray-900"
                            />
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 5. ALERTAS SUAVES (SEM BLOQUEAR) */}
      {safetyWarnings.length > 0 && (
        <div className="bg-amber-50 border border-amber-300 rounded-2xl p-4 space-y-1.5">
          <div className="flex items-center gap-2 text-xs font-extrabold text-amber-950 uppercase">
            <AlertTriangle className="w-4 h-4 text-amber-700" />
            <span>Alertas Agronômicos de Conferência (não bloqueiam a prescrição)</span>
          </div>
          {safetyWarnings.map((w, i) => (
            <p key={i} className="text-xs text-amber-900 pl-6">
              • {w}
            </p>
          ))}
        </div>
      )}

      {/* 6. RESUMO FINANCEIRO & LOGÍSTICA DO TALHÃO (PONTO 3) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#173F2B] text-white p-5 rounded-2xl shadow-xs">
          <div className="flex items-center justify-between text-emerald-200 text-xs font-bold uppercase">
            <span>Custo Estimado / ha</span>
            <DollarSign className="w-4 h-4 text-[#8BC34A]" />
          </div>
          <p className="text-2xl font-black mt-2">
            {costSummary.hasAnyPrice ? formatCurrencyBRL(costSummary.totalCostPerHa) : 'R$ —'}
          </p>
          <p className="text-[11px] text-emerald-200 mt-1">
            {costSummary.hasAnyPrice ? 'Somando todas as fases' : 'Informe os preços dos adubos'}
          </p>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-gray-200 shadow-xs">
          <div className="flex items-center justify-between text-gray-500 text-xs font-bold uppercase">
            <span>Custo Total ({plotArea} ha)</span>
            <DollarSign className="w-4 h-4 text-amber-600" />
          </div>
          <p className="text-2xl font-black text-gray-900 mt-2">
            {costSummary.hasAnyPrice ? formatCurrencyBRL(costSummary.totalCostPlot) : 'R$ —'}
          </p>
          <p className="text-[11px] text-gray-500 mt-1">
            Talhão: {plot?.name || sample.plotName}
          </p>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-gray-200 shadow-xs">
          <div className="flex items-center justify-between text-gray-500 text-xs font-bold uppercase">
            <span>Custo por Planta / 100 m</span>
            <Scale className="w-4 h-4 text-blue-600" />
          </div>
          <p className="text-lg font-black text-gray-900 mt-2">
            {costSummary.hasAnyPrice ? `${formatCurrencyBRL(costPerPlant)} / planta` : 'R$ —'}
          </p>
          <p className="text-[11px] text-gray-500 mt-1">
            {costSummary.hasAnyPrice ? `${formatCurrencyBRL(costPer100m)} a cada 100 m lineares` : 'Espaçamento atual aplicado'}
          </p>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-gray-200 shadow-xs">
          <div className="flex items-center justify-between text-gray-500 text-xs font-bold uppercase">
            <span>Volume Total de Adubos</span>
            <PackageCheck className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="text-2xl font-black text-gray-900 mt-2">
            {costSummary.totalBags50Plot.toLocaleString('pt-BR')} <span className="text-sm font-bold text-gray-500">sc 50kg</span>
          </p>
          <p className="text-[11px] text-gray-500 mt-1">
            {Math.round(costSummary.totalKgPlot).toLocaleString('pt-BR')} kg ({costSummary.bigBags1000Plot} big bags)
          </p>
        </div>
      </div>

      {/* 7. JUSTIFICATIVA TÉCNICA & COMPARATIVO FINAL COM REFERÊNCIA */}
      <div className="bg-white rounded-2xl border border-gray-200 shadow-xs p-5 space-y-4">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div>
            <label className="block text-xs font-extrabold text-gray-900 mb-1.5">
              Justificativa Técnica da Prescrição Personalizada
            </label>
            <textarea
              rows={4}
              value={draft.justification}
              onChange={(e) => setDraft((prev) => ({ ...prev, justification: e.target.value }))}
              placeholder="Ex: Ajuste realizado com base em análise foliar recente, irrigação localizada por gotejamento e histórico de produtividade de 105 sc/ha na área."
              className="w-full p-3 rounded-xl border border-gray-300 text-xs text-gray-800 bg-white focus:ring-2 focus:ring-[#2F7D32]/20"
            />
          </div>

          <div className="space-y-2">
            <span className="block text-xs font-extrabold text-gray-900">
              Comparativo: Personalizado vs. Referência Oficial ({officialReference.sourceTitle})
            </span>
            <div className="grid grid-cols-3 gap-2 text-xs">
              {[
                { label: 'N', off: officialReference.n, got: supplied.n },
                { label: 'P₂O₅', off: officialReference.p2o5, got: supplied.p2o5 },
                { label: 'K₂O', off: officialReference.k2o, got: supplied.k2o }
              ].map((row) => {
                const diff = row.got - row.off;
                return (
                  <div key={row.label} className="p-3 rounded-xl bg-gray-50 border border-gray-200 text-center">
                    <span className="text-[10px] font-bold text-gray-500 uppercase">{row.label} (kg/ha)</span>
                    <p className="text-lg font-black text-gray-900">{row.got.toFixed(1)}</p>
                    <p className="text-[10px] text-gray-500">Oficial: {row.off}</p>
                    <span
                      className={`inline-block mt-1 px-1.5 py-0.5 rounded text-[10px] font-bold ${
                        Math.abs(diff) <= 5
                          ? 'bg-emerald-100 text-emerald-800'
                          : diff > 0
                          ? 'bg-blue-100 text-blue-800'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {diff >= 0 ? `+${diff.toFixed(1)}` : diff.toFixed(1)} kg/ha
                    </span>
                  </div>
                );
              })}
            </div>
            {/* Resumo secundários e micros entregues */}
            <div className="flex flex-wrap gap-1.5 pt-1">
              {NUTRIENT_FIELDS.filter((f) => f.group !== 'macro' && supplied[f.key] > 0).map((f) => (
                <span
                  key={f.key}
                  className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-purple-50 text-purple-900 border border-purple-200"
                >
                  {f.symbol}: {supplied[f.key].toFixed(f.decimals)} kg/ha
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* Rodapé de Ações */}
        <div className="pt-4 border-t border-gray-100 flex flex-wrap items-center justify-between gap-3">
          <p className="text-[11px] text-gray-500">
            Ao salvar como ativa, esta prescrição será destacada no Relatório PDF como <strong>Prescrição Personalizada — Responsável Técnico</strong>.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleSave(false, true)}
              className="px-4 py-2.5 rounded-xl text-xs font-bold bg-[#173F2B] text-white hover:bg-[#2F7D32] flex items-center gap-1.5 shadow-xs cursor-pointer"
            >
              <Save className="w-4 h-4 text-[#8BC34A]" />
              <span>Salvar e Ativar no Relatório</span>
            </button>
            <button
              type="button"
              onClick={() => {
                handleSave(false, true);
                onNavigate('reports');
              }}
              className="px-4 py-2.5 rounded-xl text-xs font-bold bg-amber-500 text-white hover:bg-amber-600 flex items-center gap-1.5 shadow-xs cursor-pointer"
            >
              <FileText className="w-4 h-4" />
              <span>Abrir Relatório PDF</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
