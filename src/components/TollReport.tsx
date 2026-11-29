import React, { useMemo, useState } from 'react';
import { Vehicle, ExpenseLog } from '../types';
import {
  Tag,
  Calendar,
  Car,
  DollarSign,
  ChevronDown,
  ChevronUp,
  User,
  Layers,
} from 'lucide-react';

interface TollReportProps {
  vehicles: Vehicle[];
  expenseLogs: ExpenseLog[];
  selectedMonth?: number;
  selectedYear?: number;
}

export function isTollExpense(exp: ExpenseLog): boolean {
  const cat = (exp.category || '').trim().toLowerCase();
  if (cat === 'pedágio' || cat === 'pedagio') {
    return true;
  }
  const searchable = `${exp.category || ''} ${exp.description || ''} ${exp.shopName || ''}`;
  return /ped[aá]gio|sem\s*parar|veloe|conectcar|move\s*mais|greenpass|\btag\b/i.test(searchable);
}

const MONTH_NAMES_PT = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
];

function getMonthKeyFromDate(dateStr?: string): string {
  if (!dateStr) return 'sem-data';
  const match = dateStr.trim().match(/^(\d{4})-(\d{2})/);
  if (match) {
    return `${match[1]}-${match[2]}`;
  }
  const brMatch = dateStr.trim().match(/^(\d{2})\/(\d{2})\/(\d{4})/);
  if (brMatch) {
    return `${brMatch[3]}-${brMatch[2]}`;
  }
  return 'sem-data';
}

function formatMonthKeyPT(monthKey: string): string {
  if (!monthKey || monthKey === 'sem-data') return 'Sem Data';
  const parts = monthKey.split('-');
  if (parts.length !== 2) return monthKey;
  const year = parts[0];
  const monthIdx = parseInt(parts[1], 10) - 1;
  const monthName = MONTH_NAMES_PT[monthIdx] || parts[1];
  return `${monthName} / ${year}`;
}

function formatDateBR(dateStr?: string): string {
  if (!dateStr) return '-';
  const match = dateStr.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (match) {
    return `${match[3]}/${match[2]}/${match[1]}`;
  }
  return dateStr;
}

function formatBRL(value: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(value || 0);
}

export function TollReport({
  vehicles,
  expenseLogs,
  selectedMonth,
  selectedYear,
}: TollReportProps) {
  const now = new Date();
  const activeMonth = selectedMonth !== undefined ? selectedMonth : now.getMonth();
  const activeYear = selectedYear !== undefined ? selectedYear : now.getFullYear();
  const currentCompetenceKey = `${activeYear}-${String(activeMonth + 1).padStart(2, '0')}`;

  const [filterMonth, setFilterMonth] = useState<string>('all');
  const [filterVehicleId, setFilterVehicleId] = useState<string>('all');
  const [expandedVehicles, setExpandedVehicles] = useState<Record<string, boolean>>({});
  const [expandedMonths, setExpandedMonths] = useState<Record<string, boolean>>({});

  const allTollLogs = useMemo(() => {
    return expenseLogs
      .filter((exp) => isTollExpense(exp))
      .sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  }, [expenseLogs]);

  const availableMonths = useMemo(() => {
    const monthSet = new Set<string>();
    monthSet.add(currentCompetenceKey);
    allTollLogs.forEach((log) => {
      const mKey = getMonthKeyFromDate(log.date);
      if (mKey !== 'sem-data') monthSet.add(mKey);
    });
    return Array.from(monthSet).sort((a, b) => b.localeCompare(a));
  }, [allTollLogs, currentCompetenceKey]);

  const vehicleMap = useMemo(() => {
    const map: Record<string, Vehicle> = {};
    vehicles.forEach((v) => {
      map[v.id] = v;
    });
    return map;
  }, [vehicles]);

  const filteredLogs = useMemo(() => {
    return allTollLogs.filter((log) => {
      if (filterVehicleId !== 'all' && log.vehicleId !== filterVehicleId) return false;
      if (filterMonth !== 'all' && getMonthKeyFromDate(log.date) !== filterMonth) return false;
      return true;
    });
  }, [allTollLogs, filterMonth, filterVehicleId]);

  const totalFilteredAmount = useMemo(
    () => filteredLogs.reduce((sum, item) => sum + (item.cost || 0), 0),
    [filteredLogs]
  );

  const currentCompetenceLogs = useMemo(
    () =>
      allTollLogs.filter((log) => {
        if (filterVehicleId !== 'all' && log.vehicleId !== filterVehicleId) return false;
        return getMonthKeyFromDate(log.date) === currentCompetenceKey;
      }),
    [allTollLogs, filterVehicleId, currentCompetenceKey]
  );

  const currentCompetenceTotal = useMemo(
    () => currentCompetenceLogs.reduce((sum, item) => sum + (item.cost || 0), 0),
    [currentCompetenceLogs]
  );

  // Aggregation by Month
  const monthlySummaries = useMemo(() => {
    const groups: Record<
      string,
      {
        monthKey: string;
        total: number;
        count: number;
        byVehicle: Record<string, { vehicleId: string; total: number; count: number }>;
      }
    > = {};

    filteredLogs.forEach((log) => {
      const mKey = getMonthKeyFromDate(log.date);
      if (!groups[mKey]) {
        groups[mKey] = {
          monthKey: mKey,
          total: 0,
          count: 0,
          byVehicle: {},
        };
      }
      const cost = log.cost || 0;
      groups[mKey].total += cost;
      groups[mKey].count += 1;

      const vId = log.vehicleId || 'sem-veiculo';
      if (!groups[mKey].byVehicle[vId]) {
        groups[mKey].byVehicle[vId] = { vehicleId: vId, total: 0, count: 0 };
      }
      groups[mKey].byVehicle[vId].total += cost;
      groups[mKey].byVehicle[vId].count += 1;
    });

    return Object.values(groups)
      .map((g) => ({
        ...g,
        vehicleRows: Object.values(g.byVehicle).sort((a, b) => b.total - a.total),
      }))
      .sort((a, b) => b.monthKey.localeCompare(a.monthKey));
  }, [filteredLogs]);

  // Aggregation by Vehicle
  const vehicleSummaries = useMemo(() => {
    const groups: Record<
      string,
      {
        vehicleId: string;
        total: number;
        count: number;
        logs: ExpenseLog[];
        byMonth: Record<string, number>;
      }
    > = {};

    filteredLogs.forEach((log) => {
      const vId = log.vehicleId || 'sem-veiculo';
      if (!groups[vId]) {
        groups[vId] = {
          vehicleId: vId,
          total: 0,
          count: 0,
          logs: [],
          byMonth: {},
        };
      }
      const cost = log.cost || 0;
      const mKey = getMonthKeyFromDate(log.date);
      groups[vId].total += cost;
      groups[vId].count += 1;
      groups[vId].logs.push(log);
      groups[vId].byMonth[mKey] = (groups[vId].byMonth[mKey] || 0) + cost;
    });

    return Object.values(groups)
      .map((g) => ({
        ...g,
        monthBreakdown: Object.entries(g.byMonth).sort(([a], [b]) => b.localeCompare(a)),
      }))
      .sort((a, b) => b.total - a.total);
  }, [filteredLogs]);

  const toggleVehicleExpand = (vId: string) => {
    setExpandedVehicles((prev) => ({ ...prev, [vId]: !prev[vId] }));
  };

  const toggleMonthExpand = (mKey: string) => {
    setExpandedMonths((prev) => ({ ...prev, [mKey]: !prev[mKey] }));
  };

  return (
    <div id="toll-report-section" className="space-y-6">
      {/* Header & Filters */}
      <div className="bg-[#111111] border border-amber-500/20 rounded-2xl p-5 shadow-lg space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Tag className="w-4 h-4 text-amber-400" />
              <span>Relatório de Pedágio / Tag (Por Mês e Por Veículo)</span>
            </h3>
            <p className="text-xs text-gray-400 mt-0.5">
              Acompanhe os valores acumulados de pedágio e tag para conferir e cobrar os motoristas no fechamento do mês.
            </p>
          </div>

          <button
            type="button"
            onClick={() =>
              setFilterMonth((prev) => (prev === currentCompetenceKey ? 'all' : currentCompetenceKey))
            }
            className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer shrink-0 ${
              filterMonth === currentCompetenceKey
                ? 'bg-amber-500 text-slate-950 border-amber-400 shadow-md shadow-amber-500/20'
                : 'bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 border-amber-500/30'
            }`}
          >
            {filterMonth === currentCompetenceKey
              ? `Mostrando: ${formatMonthKeyPT(currentCompetenceKey)} (Ver Todos)`
              : `Filtrar Mês Atual (${formatMonthKeyPT(currentCompetenceKey)})`}
          </button>
        </div>

        {/* Select Filters */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-white/5">
          <div>
            <label className="text-[10px] font-bold uppercase tracking-wider text-gray-400 block mb-1">
              Mês de Referência
            </label>
            <select
              value={filterMonth}
              onChange={(e) => setFilterMonth(e.target.value)}
              className="w-full h-10 text-xs font-semibold bg-white/[0.03] border border-white/10 text-gray-200 px-3 rounded-xl focus:outline-hidden focus:border-amber-500/50 focus:bg-[#1a1a1a]"
            >
              <option value="all" className="bg-[#111111] text-gray-200">
                Todos os Meses ({allTollLogs.length} lançamento{allTollLogs.length === 1 ? '' : 's'})
              </option>
              {availableMonths.map((mKey) => (
                <option key={mKey} value={mKey} className="bg-[#111111] text-gray-200">
                  {formatMonthKeyPT(mKey)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-[10px] font-bold uppercase tracking-wider text-gray-400 block mb-1">
              Veículo da Frota
            </label>
            <select
              value={filterVehicleId}
              onChange={(e) => setFilterVehicleId(e.target.value)}
              className="w-full h-10 text-xs font-semibold bg-white/[0.03] border border-white/10 text-gray-200 px-3 rounded-xl focus:outline-hidden focus:border-amber-500/50 focus:bg-[#1a1a1a]"
            >
              <option value="all" className="bg-[#111111] text-gray-200">
                Todos os Veículos ({vehicles.length})
              </option>
              {vehicles.map((v) => (
                <option key={v.id} value={v.id} className="bg-[#111111] text-gray-200">
                  {v.brand} {v.model} ({v.plate})
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
          <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/25 space-y-1">
            <div className="flex items-center justify-between text-[11px] font-semibold text-amber-300">
              <span>Total Acumulado (Filtro)</span>
              <DollarSign className="w-4 h-4 text-amber-400" />
            </div>
            <p className="text-lg font-extrabold font-mono text-white">
              {formatBRL(totalFilteredAmount)}
            </p>
            <p className="text-[11px] text-amber-200/70">
              {filteredLogs.length} registro{filteredLogs.length === 1 ? '' : 's'} de pedágio/tag
            </p>
          </div>

          <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/25 space-y-1">
            <div className="flex items-center justify-between text-[11px] font-semibold text-emerald-300">
              <span>Mês Vigente ({formatMonthKeyPT(currentCompetenceKey)})</span>
              <Calendar className="w-4 h-4 text-emerald-400" />
            </div>
            <p className="text-lg font-extrabold font-mono text-white">
              {formatBRL(currentCompetenceTotal)}
            </p>
            <p className="text-[11px] text-emerald-200/70">
              {currentCompetenceLogs.length} lançamento{currentCompetenceLogs.length === 1 ? '' : 's'} no mês
            </p>
          </div>

          <div className="p-3.5 rounded-xl bg-blue-500/10 border border-blue-500/25 space-y-1">
            <div className="flex items-center justify-between text-[11px] font-semibold text-blue-300">
              <span>Veículos com Pedágio/Tag</span>
              <Car className="w-4 h-4 text-blue-400" />
            </div>
            <p className="text-lg font-extrabold font-mono text-white">
              {vehicleSummaries.length}
            </p>
            <p className="text-[11px] text-blue-200/70">
              Em {monthlySummaries.length} {monthlySummaries.length === 1 ? 'mês' : 'meses'} com registros
            </p>
          </div>
        </div>
      </div>

      {filteredLogs.length === 0 ? (
        <div className="bg-[#111111] border border-white/10 rounded-2xl p-8 text-center space-y-2">
          <Tag className="w-8 h-8 text-amber-400/60 mx-auto" />
          <p className="text-sm font-bold text-white">
            Nenhum lançamento de Pedágio / Tag encontrado para este filtro.
          </p>
          <p className="text-xs text-gray-400 max-w-md mx-auto">
            Despesas cadastradas na categoria <strong>Pedágio / Tag (Sem Parar, Veloe)</strong> ou com menção a pedágio/tag na descrição aparecem automaticamente aqui.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Column 1: Acumulado por Veículo */}
          <div className="bg-[#111111] border border-white/10 rounded-2xl p-5 shadow-lg space-y-4">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div>
                <h4 className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-2">
                  <Car className="w-4 h-4 text-blue-400" />
                  <span>Total Acumulado por Veículo</span>
                </h4>
                <p className="text-[11px] text-gray-400 mt-0.5">
                  Quanto cobrar de cada veículo/motorista no período selecionado.
                </p>
              </div>
              <span className="text-[11px] font-mono font-bold text-blue-300 bg-blue-500/10 border border-blue-500/20 px-2.5 py-1 rounded-lg">
                {vehicleSummaries.length} carro{vehicleSummaries.length === 1 ? '' : 's'}
              </span>
            </div>

            <div className="space-y-3">
              {vehicleSummaries.map((vs) => {
                const veh = vehicleMap[vs.vehicleId];
                const isExpanded = !!expandedVehicles[vs.vehicleId];
                const driverName = veh?.driver && veh.driver.trim() ? veh.driver : 'Sem motorista ativo';

                return (
                  <div
                    key={vs.vehicleId}
                    className="rounded-xl border border-white/10 bg-white/[0.02] overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() => toggleVehicleExpand(vs.vehicleId)}
                      className="w-full p-3.5 flex items-start justify-between gap-3 text-left hover:bg-white/[0.04] transition-colors cursor-pointer"
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs font-bold text-white">
                            {veh ? `${veh.brand} ${veh.model}` : 'Veículo removido'}
                          </span>
                          {veh?.plate && (
                            <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-white/10 text-gray-200 border border-white/10">
                              {veh.plate}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 text-[11px] text-gray-400">
                          <User className="w-3 h-3 text-gray-500 shrink-0" />
                          <span className="truncate">{driverName}</span>
                          <span>•</span>
                          <span>
                            {vs.count} lançamento{vs.count === 1 ? '' : 's'}
                          </span>
                        </div>

                        {filterMonth === 'all' && vs.monthBreakdown.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 pt-1">
                            {vs.monthBreakdown.map(([mKey, mTotal]) => (
                              <span
                                key={mKey}
                                className="text-[10px] font-mono px-2 py-0.5 rounded bg-amber-500/10 text-amber-300 border border-amber-500/20"
                              >
                                {formatMonthKeyPT(mKey)}: {formatBRL(mTotal)}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <div className="text-right">
                          <span className="text-sm font-extrabold font-mono text-amber-400 block">
                            {formatBRL(vs.total)}
                          </span>
                          <span className="text-[10px] text-gray-400">
                            {isExpanded ? 'Ocultar itens' : 'Ver itens'}
                          </span>
                        </div>
                        {isExpanded ? (
                          <ChevronUp className="w-4 h-4 text-gray-400" />
                        ) : (
                          <ChevronDown className="w-4 h-4 text-gray-400" />
                        )}
                      </div>
                    </button>

                    {isExpanded && (
                      <div className="border-t border-white/10 bg-black/30 divide-y divide-white/5">
                        {vs.logs.map((log) => (
                          <div
                            key={log.id}
                            className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs"
                          >
                            <div className="min-w-0 flex-1">
                              <p className="text-gray-200 font-medium truncate">
                                {log.description || log.category || 'Pedágio / Tag'}
                              </p>
                              <p className="text-[10px] text-gray-400 font-mono">
                                {formatDateBR(log.date)}
                                {log.shopName ? ` • ${log.shopName}` : ''}
                              </p>
                            </div>
                            <span className="font-mono font-bold text-amber-300 shrink-0">
                              {formatBRL(log.cost)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Column 2: Acumulado por Mês */}
          <div className="bg-[#111111] border border-white/10 rounded-2xl p-5 shadow-lg space-y-4">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div>
                <h4 className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-2">
                  <Layers className="w-4 h-4 text-amber-400" />
                  <span>Total Acumulado por Mês</span>
                </h4>
                <p className="text-[11px] text-gray-400 mt-0.5">
                  Fechamento mensal consolidado com detalhamento por carro.
                </p>
              </div>
              <span className="text-[11px] font-mono font-bold text-amber-300 bg-amber-500/10 border border-amber-500/20 px-2.5 py-1 rounded-lg">
                {monthlySummaries.length} {monthlySummaries.length === 1 ? 'mês' : 'meses'}
              </span>
            </div>

            <div className="space-y-3">
              {monthlySummaries.map((ms) => {
                const isExpanded = expandedMonths[ms.monthKey] ?? true;
                const isCurrent = ms.monthKey === currentCompetenceKey;

                return (
                  <div
                    key={ms.monthKey}
                    className={`rounded-xl border overflow-hidden ${
                      isCurrent
                        ? 'border-amber-500/35 bg-amber-500/[0.04]'
                        : 'border-white/10 bg-white/[0.02]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => toggleMonthExpand(ms.monthKey)}
                      className="w-full p-3.5 flex items-center justify-between gap-3 text-left hover:bg-white/[0.04] transition-colors cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <Calendar className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                          <span className="text-xs font-bold text-white uppercase tracking-wider">
                            {formatMonthKeyPT(ms.monthKey)}
                          </span>
                          {isCurrent && (
                            <span className="text-[9px] font-black px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30">
                              MÊS ATUAL
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-gray-400 mt-0.5">
                          {ms.count} lançamento{ms.count === 1 ? '' : 's'} em {ms.vehicleRows.length}{' '}
                          veículo{ms.vehicleRows.length === 1 ? '' : 's'}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-sm font-extrabold font-mono text-emerald-400">
                          {formatBRL(ms.total)}
                        </span>
                        {isExpanded ? (
                          <ChevronUp className="w-4 h-4 text-gray-400" />
                        ) : (
                          <ChevronDown className="w-4 h-4 text-gray-400" />
                        )}
                      </div>
                    </button>

                    {isExpanded && (
                      <div className="border-t border-white/10 bg-black/30 divide-y divide-white/5">
                        {ms.vehicleRows.map((vr) => {
                          const veh = vehicleMap[vr.vehicleId];
                          return (
                            <div
                              key={vr.vehicleId}
                              className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs"
                            >
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="text-gray-200 font-semibold">
                                    {veh ? `${veh.brand} ${veh.model}` : 'Veículo'}
                                  </span>
                                  {veh?.plate && (
                                    <span className="text-[10px] font-mono text-gray-400">
                                      ({veh.plate})
                                    </span>
                                  )}
                                </div>
                                <p className="text-[10px] text-gray-400">
                                  {veh?.driver ? `Motorista: ${veh.driver}` : 'Sem motorista ativo'} •{' '}
                                  {vr.count} lançamento{vr.count === 1 ? '' : 's'}
                                </p>
                              </div>
                              <span className="font-mono font-bold text-amber-300 shrink-0">
                                {formatBRL(vr.total)}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
