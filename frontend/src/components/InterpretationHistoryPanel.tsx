import React, { useMemo, useState } from 'react';
import { SavedInterpretation } from '../types';
import {
  History,
  Trash2,
  GitCompare,
  Search,
  ChevronDown,
  ChevronUp,
  Eye,
  X
} from 'lucide-react';

interface InterpretationHistoryPanelProps {
  savedInterpretations: SavedInterpretation[];
  activeSampleId?: string;
  onOpenSampleById: (sampleId: string) => void;
  onDeleteInterpretation: (id: string) => void;
}

export const InterpretationHistoryPanel: React.FC<InterpretationHistoryPanelProps> = ({
  savedInterpretations,
  activeSampleId,
  onOpenSampleById,
  onDeleteInterpretation
}) => {
  const [isOpen, setIsOpen] = useState(savedInterpretations.length > 0);
  const [search, setSearch] = useState('');
  const [depthFilter, setDepthFilter] = useState<'all' | 'surface' | 'sub'>('all');
  const [compareIds, setCompareIds] = useState<string[]>([]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return savedInterpretations.filter((item) => {
      const matchesDepth =
        depthFilter === 'all'
          ? true
          : depthFilter === 'surface'
          ? item.depthStartCm < 20
          : item.depthStartCm >= 20;
      const matchesSearch =
        !q ||
        item.plotName.toLowerCase().includes(q) ||
        item.labReportNumber.toLowerCase().includes(q) ||
        item.season.toLowerCase().includes(q) ||
        (item.notes || '').toLowerCase().includes(q);
      return matchesDepth && matchesSearch;
    });
  }, [savedInterpretations, search, depthFilter]);

  const toggleCompare = (id: string) => {
    setCompareIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 2) return [prev[1], id];
      return [...prev, id];
    });
  };

  const compareA = compareIds[0]
    ? savedInterpretations.find((x) => x.id === compareIds[0]) || null
    : null;
  const compareB = compareIds[1]
    ? savedInterpretations.find((x) => x.id === compareIds[1]) || null
    : null;

  const formatDelta = (a?: number, b?: number, decimals = 2, suffix = '') => {
    if (a === undefined || b === undefined || isNaN(a) || isNaN(b)) return '—';
    const diff = b - a;
    if (Math.abs(diff) < 0.005) return `0${suffix}`;
    const sign = diff > 0 ? '+' : '';
    return `${sign}${diff.toFixed(decimals)}${suffix}`;
  };

  const deltaClass = (a?: number, b?: number) => {
    if (a === undefined || b === undefined) return 'text-gray-400';
    const diff = b - a;
    if (Math.abs(diff) < 0.005) return 'text-gray-500';
    return diff > 0 ? 'text-emerald-700 font-bold' : 'text-amber-700 font-bold';
  };

  const comparisonRows = compareA && compareB
    ? [
        { label: 'pH em Água', a: compareA.rawSnapshot.phH2o, b: compareB.rawSnapshot.phH2o, dec: 2, unit: '' },
        { label: 'Fósforo (P Mehlich-1)', a: compareA.rawSnapshot.pMehlich1, b: compareB.rawSnapshot.pMehlich1, dec: 1, unit: ' mg/dm³' },
        { label: 'Potássio (K⁺)', a: compareA.rawSnapshot.kCmolc, b: compareB.rawSnapshot.kCmolc, dec: 2, unit: ' cmolc' },
        { label: 'Cálcio (Ca²⁺)', a: compareA.rawSnapshot.caCmolc, b: compareB.rawSnapshot.caCmolc, dec: 2, unit: ' cmolc' },
        { label: 'Magnésio (Mg²⁺)', a: compareA.rawSnapshot.mgCmolc, b: compareB.rawSnapshot.mgCmolc, dec: 2, unit: ' cmolc' },
        { label: 'Alumínio (Al³⁺)', a: compareA.rawSnapshot.alCmolc, b: compareB.rawSnapshot.alCmolc, dec: 2, unit: ' cmolc' },
        { label: 'Acidez Potencial (H+Al)', a: compareA.rawSnapshot.hAlCmolc, b: compareB.rawSnapshot.hAlCmolc, dec: 2, unit: ' cmolc' },
        { label: 'Soma de Bases (SB)', a: compareA.derived.sb, b: compareB.derived.sb, dec: 2, unit: ' cmolc' },
        { label: 'CTC Efetiva (t)', a: compareA.derived.ctcEffective, b: compareB.derived.ctcEffective, dec: 2, unit: ' cmolc' },
        { label: 'CTC a pH 7,0 (T)', a: compareA.derived.ctcPh7, b: compareB.derived.ctcPh7, dec: 2, unit: ' cmolc' },
        { label: 'Saturação por Bases (V%)', a: compareA.derived.vPercent, b: compareB.derived.vPercent, dec: 1, unit: '%' },
        { label: 'Saturação por Alumínio (m%)', a: compareA.derived.mPercent, b: compareB.derived.mPercent, dec: 1, unit: '%' },
        { label: 'Matéria Orgânica', a: compareA.rawSnapshot.moGKg, b: compareB.rawSnapshot.moGKg, dec: 1, unit: ' g/kg' },
        { label: 'Argila', a: compareA.rawSnapshot.clayPercent, b: compareB.rawSnapshot.clayPercent, dec: 1, unit: '%' }
      ]
    : [];

  return (
    <div className="bg-white rounded-2xl border border-gray-200 shadow-xs overflow-hidden">
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        className="w-full px-5 py-4 bg-gray-50/80 hover:bg-gray-100/80 flex items-center justify-between text-left cursor-pointer"
      >
        <div className="flex items-center gap-2.5">
          <History className="w-4 h-4 text-[#2F7D32]" />
          <span className="text-xs font-extrabold text-gray-900 uppercase tracking-wider">
            Histórico Salvo de Interpretações ({savedInterpretations.length})
          </span>
          <span className="text-[11px] text-gray-500 hidden sm:inline">
            • Snapshots imutáveis com comparativo entre talhões e safras
          </span>
        </div>
        {isOpen ? <ChevronUp className="w-4 h-4 text-gray-500" /> : <ChevronDown className="w-4 h-4 text-gray-500" />}
      </button>

      {isOpen && (
        <div className="p-5 border-t border-gray-200 space-y-4">
          {savedInterpretations.length === 0 ? (
            <div className="text-center py-6 text-xs text-gray-500">
              Nenhuma interpretação salva ainda. Clique em <strong>Salvar no Histórico</strong> acima para arquivar este talhão (ou salve todas as amostras do laudo de uma vez).
            </div>
          ) : (
            <>
              {/* Filtros */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="relative w-full sm:w-72">
                  <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Buscar talhão, laudo, safra ou nota..."
                    className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-gray-300 text-xs bg-white"
                  />
                </div>

                <div className="flex items-center gap-1.5">
                  {[
                    { id: 'all', label: 'Todas' },
                    { id: 'surface', label: '0–20 cm' },
                    { id: 'sub', label: '20–40 cm' }
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setDepthFilter(opt.id as 'all' | 'surface' | 'sub')}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
                        depthFilter === opt.id
                          ? 'bg-[#173F2B] text-white border-[#173F2B]'
                          : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}

                  {compareIds.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setCompareIds([])}
                      className="px-2.5 py-1 rounded-lg text-[11px] font-bold text-gray-600 bg-gray-100 hover:bg-gray-200 flex items-center gap-1 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                      Limpar seleção ({compareIds.length}/2)
                    </button>
                  )}
                </div>
              </div>

              {/* Comparativo lado a lado */}
              {compareA && compareB && (
                <div className="bg-emerald-50/50 border border-emerald-200 rounded-xl p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-extrabold text-[#173F2B] uppercase flex items-center gap-1.5">
                      <GitCompare className="w-4 h-4 text-[#2F7D32]" />
                      Comparativo Lado a Lado (B − A)
                    </h4>
                    <button
                      type="button"
                      onClick={() => setCompareIds([])}
                      className="text-[11px] font-bold text-gray-600 hover:text-gray-900 cursor-pointer"
                    >
                      Fechar comparativo
                    </button>
                  </div>

                  <div className="overflow-x-auto rounded-lg border border-emerald-200 bg-white">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-emerald-50 text-[10px] font-bold uppercase text-emerald-950">
                        <tr>
                          <th className="p-2.5">Atributo / Índice</th>
                          <th className="p-2.5">
                            A: {compareA.plotName} ({compareA.depthStartCm}–{compareA.depthEndCm} cm) • {compareA.season}
                          </th>
                          <th className="p-2.5">
                            B: {compareB.plotName} ({compareB.depthStartCm}–{compareB.depthEndCm} cm) • {compareB.season}
                          </th>
                          <th className="p-2.5 text-right">Diferença (B − A)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {comparisonRows.map((row) => (
                          <tr key={row.label} className="hover:bg-gray-50/60">
                            <td className="p-2 font-semibold text-gray-800">{row.label}</td>
                            <td className="p-2 text-gray-700">
                              {row.a !== undefined ? `${row.a.toFixed(row.dec)}${row.unit}` : '—'}
                            </td>
                            <td className="p-2 text-gray-900 font-semibold">
                              {row.b !== undefined ? `${row.b.toFixed(row.dec)}${row.unit}` : '—'}
                            </td>
                            <td className={`p-2 text-right font-mono ${deltaClass(row.a, row.b)}`}>
                              {formatDelta(row.a, row.b, row.dec, row.unit)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Tabela do histórico */}
              <div className="overflow-x-auto rounded-xl border border-gray-200">
                <table className="w-full text-xs text-left">
                  <thead className="bg-gray-50 text-[10px] font-bold uppercase text-gray-600 border-b">
                    <tr>
                      <th className="p-2.5 w-10 text-center" title="Selecione até 2 registros para comparar">
                        <GitCompare className="w-3.5 h-3.5 mx-auto" />
                      </th>
                      <th className="p-2.5">Talhão / Camada</th>
                      <th className="p-2.5">Laudo / Safra</th>
                      <th className="p-2.5 text-center">pH</th>
                      <th className="p-2.5 text-center">V%</th>
                      <th className="p-2.5 text-center">CTC (T)</th>
                      <th className="p-2.5 text-center">P / K</th>
                      <th className="p-2.5">Salvo em</th>
                      <th className="p-2.5 text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {filtered.map((item) => {
                      const isCompared = compareIds.includes(item.id);
                      const isCurrent = item.sampleId === activeSampleId;
                      return (
                        <tr
                          key={item.id}
                          className={`hover:bg-gray-50/70 ${isCompared ? 'bg-emerald-50/50' : ''}`}
                        >
                          <td className="p-2.5 text-center">
                            <input
                              type="checkbox"
                              checked={isCompared}
                              onChange={() => toggleCompare(item.id)}
                              className="w-3.5 h-3.5 accent-[#173F2B] cursor-pointer"
                              title="Marcar para comparar"
                            />
                          </td>
                          <td className="p-2.5">
                            <div className="flex items-center gap-1.5">
                              <span className="font-bold text-gray-900">{item.plotName}</span>
                              <span
                                className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${
                                  item.depthStartCm >= 20
                                    ? 'bg-blue-100 text-blue-800'
                                    : 'bg-emerald-100 text-emerald-800'
                                }`}
                              >
                                {item.depthStartCm}–{item.depthEndCm} cm
                              </span>
                              {isCurrent && (
                                <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-gray-900 text-white">
                                  Atual
                                </span>
                              )}
                            </div>
                            {item.notes && (
                              <p className="text-[10px] text-gray-500 mt-0.5 line-clamp-1">{item.notes}</p>
                            )}
                          </td>
                          <td className="p-2.5">
                            <span className="font-semibold text-gray-800 block">{item.labReportNumber}</span>
                            <span className="text-[10px] text-gray-500">Safra {item.season}</span>
                          </td>
                          <td className="p-2.5 text-center font-bold text-gray-900">
                            {item.rawSnapshot.phH2o !== undefined ? item.rawSnapshot.phH2o.toFixed(2) : '—'}
                          </td>
                          <td className="p-2.5 text-center font-bold">
                            <span className={(item.derived.vPercent ?? 100) < 50 ? 'text-amber-700' : 'text-emerald-700'}>
                              {item.derived.vPercent !== undefined ? `${item.derived.vPercent.toFixed(1)}%` : '—'}
                            </span>
                          </td>
                          <td className="p-2.5 text-center text-gray-700">
                            {item.derived.ctcPh7 !== undefined ? item.derived.ctcPh7.toFixed(2) : '—'}
                          </td>
                          <td className="p-2.5 text-center text-[11px] text-gray-700">
                            P: {item.rawSnapshot.pMehlich1 ?? '—'} • K: {item.rawSnapshot.kCmolc?.toFixed(2) ?? '—'}
                          </td>
                          <td className="p-2.5 text-[11px] text-gray-500">
                            {new Date(item.savedAt).toLocaleDateString('pt-BR')}
                          </td>
                          <td className="p-2.5 text-right">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => onOpenSampleById(item.sampleId)}
                                className="p-1.5 rounded-lg text-emerald-700 hover:bg-emerald-50 cursor-pointer"
                                title="Abrir esta amostra"
                              >
                                <Eye className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeleteInterpretation(item.id)}
                                className="p-1.5 rounded-lg text-gray-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                                title="Excluir snapshot"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              {compareIds.length === 1 && (
                <p className="text-[11px] text-emerald-800 font-semibold">
                  Selecione mais 1 registro na caixinha à esquerda para abrir o comparativo lado a lado.
                </p>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
};
