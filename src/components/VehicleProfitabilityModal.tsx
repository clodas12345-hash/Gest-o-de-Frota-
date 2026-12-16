import React, { useState, useMemo } from 'react';
import { Vehicle, MaintenanceLog, ExpenseLog, FuelLog, Fine, FinalizedContract, isWeeklyPaymentPaid } from '../types';
import {
  getVehicleRevenueForMonth,
  getVehicleTotalLifetimeRevenue,
  getVehicleMonthlyPaymentsAllDrivers,
} from '../utils/driverHistory';
import { 
  X, 
  DollarSign, 
  TrendingUp, 
  TrendingDown, 
  PieChart, 
  Calendar, 
  Download, 
  Printer, 
  Percent, 
  ArrowUpRight, 
  ArrowDownRight, 
  Car,
  Wrench,
  Shield,
  FileText,
  ChevronLeft,
  ChevronRight
} from 'lucide-react';
import jsPDF from 'jspdf';

interface VehicleProfitabilityModalProps {
  isOpen: boolean;
  onClose: () => void;
  vehicle: Vehicle;
  finalizedContracts?: FinalizedContract[];
  maintenanceLogs?: MaintenanceLog[];
  expenseLogs?: ExpenseLog[];
  fuelLogs?: FuelLog[];
  selectedMonth?: number;
  selectedYear?: number;
}

export const VehicleProfitabilityModal: React.FC<VehicleProfitabilityModalProps> = ({
  isOpen,
  onClose,
  vehicle,
  finalizedContracts = [],
  maintenanceLogs = [],
  expenseLogs = [],
  fuelLogs = [],
  selectedMonth,
  selectedYear
}) => {
  const [viewMode, setViewMode] = useState<'month' | 'total'>('month');
  const [currentMonth, setCurrentMonth] = useState<number>(selectedMonth !== undefined ? selectedMonth : new Date().getMonth());
  const [currentYear, setCurrentYear] = useState<number>(selectedYear !== undefined ? selectedYear : new Date().getFullYear());

  const months = [
    'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
    'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'
  ];

  const handlePrevMonth = () => {
    if (currentMonth === 0) {
      setCurrentMonth(11);
      setCurrentYear((y) => y - 1);
    } else {
      setCurrentMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (currentMonth === 11) {
      setCurrentMonth(0);
      setCurrentYear((y) => y + 1);
    } else {
      setCurrentMonth((m) => m + 1);
    }
  };

  const isCurrentRealMonth = currentMonth === new Date().getMonth() && currentYear === new Date().getFullYear();

  // Filter logs by vehicle and period
  const vehicleMaintenances = useMemo(() => {
    return maintenanceLogs.filter(m => {
      if (m.vehicleId !== vehicle.id) return false;
      if (viewMode === 'total') return true;
      if (!m.date) return false;
      const d = new Date(m.date + 'T00:00:00');
      return d.getMonth() === currentMonth && d.getFullYear() === currentYear;
    });
  }, [maintenanceLogs, vehicle.id, viewMode, currentMonth, currentYear]);

  const vehicleExpenses = useMemo(() => {
    return expenseLogs.filter(e => {
      if (e.vehicleId !== vehicle.id) return false;
      if (viewMode === 'total') return true;
      if (!e.date) return false;
      const d = new Date(e.date + 'T00:00:00');
      return d.getMonth() === currentMonth && d.getFullYear() === currentYear;
    });
  }, [expenseLogs, vehicle.id, viewMode, currentMonth, currentYear]);

  // Revenues: Paid weekly payments or manual fallback across active + closed contracts
  const revenueTotal = useMemo(() => {
    if (viewMode === 'month') {
      return getVehicleRevenueForMonth(vehicle, currentMonth, currentYear, finalizedContracts);
    }
    return getVehicleTotalLifetimeRevenue(vehicle, finalizedContracts);
  }, [vehicle, finalizedContracts, viewMode, currentMonth, currentYear]);

  const paidPaymentsCount = useMemo(() => {
    if (viewMode === 'month') {
      return getVehicleMonthlyPaymentsAllDrivers(vehicle, currentMonth, currentYear, finalizedContracts)
        .filter(isWeeklyPaymentPaid).length;
    }
    const seen = new Set<string>();
    const addPaid = (list?: { id?: string; date?: string; amount?: number; isPaid?: boolean; status?: string }[]) => {
      for (const wp of list || []) {
        const key = wp.id || `${wp.date}_${wp.amount}`;
        if (seen.has(key)) continue;
        if (isWeeklyPaymentPaid(wp as any)) seen.add(key);
      }
    };
    addPaid(vehicle.weeklyPayments);
    for (const h of vehicle.driverHistory || []) addPaid(h.weeklyPayments);
    for (const fc of finalizedContracts) {
      if (fc.vehicleId === vehicle.id || (fc.plate && vehicle.plate && fc.plate.toUpperCase() === vehicle.plate.toUpperCase())) {
        addPaid(fc.vehicleSnapshot?.weeklyPayments);
      }
    }
    return seen.size;
  }, [vehicle, finalizedContracts, viewMode, currentMonth, currentYear]);

  // Fixed Monthly Expenses
  const fixedFinanciamento = vehicle.financiamento || 0;
  const fixedSeguro = vehicle.seguro || 0;
  const fixedIpva = vehicle.ipva || 0;
  const fixedExtra = vehicle.custoExtra || 0;

  // Variable Expenses
  const maintenanceCost = vehicleMaintenances.reduce((acc, m) => acc + (m.cost || 0), 0);
  const otherExpensesCost = vehicleExpenses.reduce((acc, e) => acc + (e.cost || 0), 0);

  // Total Expenses
  const totalExpenses = (viewMode === 'month')
    ? (fixedFinanciamento + fixedSeguro + fixedIpva + fixedExtra + maintenanceCost + otherExpensesCost)
    : (maintenanceCost + otherExpensesCost + fixedFinanciamento + fixedSeguro + fixedIpva + fixedExtra);

  // Net Profit & Margin
  const netProfit = revenueTotal - totalExpenses;
  const marginPercent = revenueTotal > 0 ? (netProfit / revenueTotal) * 100 : 0;

  if (!isOpen) return null;

  const handleExportDRE_PDF = () => {
    const doc = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4'
    });

    const marginL = 15;
    const contentW = 180; // x: 15..195
    const rightX = 195;

    const totalRemainingInstallments = (vehicle.financiamentoParcelasTotais || 0) - (vehicle.financiamentoParcelasPagas || 0);
    const financingBalance = (vehicle.financiamento || 0) * totalRemainingInstallments;

    // Header
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    const sub1Lines = doc.splitTextToSize(
      `Veículo: ${vehicle.brand} ${vehicle.model} (${vehicle.plate}) | Motorista: ${vehicle.driver || 'Não informado'} | Período: ${viewMode === 'month' ? `${months[currentMonth]}/${currentYear}` : 'Histórico Total'}`,
      contentW
    ) as string[];
    const sub2Lines = doc.splitTextToSize(
      `Valor FIPE: R$ ${(vehicle.fipeValue || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })} | Saldo Financiamento: R$ ${financingBalance.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`,
      contentW
    ) as string[];
    const headerH = Math.max(38, 24 + (sub1Lines.length + sub2Lines.length) * 4.5 + 4);

    doc.setFillColor(15, 23, 42);
    doc.rect(0, 0, 210, headerH, 'F');

    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(15);
    doc.text('DEMONSTRATIVO DE RESULTADO (DRE) DO VEÍCULO', marginL, 14, { maxWidth: contentW });

    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(180, 190, 205);
    doc.text(sub1Lines, marginL, 22);
    doc.text(sub2Lines, marginL, 22 + sub1Lines.length * 4.5 + 1.5);

    let y = headerH + 8;

    // Summary Cards Box
    doc.setFillColor(248, 250, 252);
    doc.roundedRect(marginL, y, contentW, 30, 2, 2, 'F');

    doc.setFontSize(8.5);
    doc.setTextColor(100, 116, 139);
    doc.text('RECEITA TOTAL', marginL + 5, y + 8);
    doc.text('CUSTOS & DESPESAS', marginL + 63, y + 8);
    doc.text('LUCRO LÍQUIDO REAL', marginL + 121, y + 8);

    doc.setFontSize(12);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(16, 185, 129);
    doc.text(`R$ ${revenueTotal.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`, marginL + 5, y + 17, { maxWidth: 54 });

    doc.setTextColor(225, 29, 72);
    doc.text(`R$ ${totalExpenses.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`, marginL + 63, y + 17, { maxWidth: 54 });

    if (netProfit >= 0) {
      doc.setTextColor(16, 185, 129);
    } else {
      doc.setTextColor(225, 29, 72);
    }
    doc.text(`R$ ${netProfit.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`, marginL + 121, y + 17, { maxWidth: 55 });

    doc.setFontSize(8.5);
    doc.setTextColor(100, 116, 139);
    doc.text(`Margem Líquida: ${marginPercent.toFixed(1)}%`, marginL + 121, y + 24);

    y += 38;

    // Line Items Breakdown Table
    doc.setFontSize(11);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(30, 41, 59);
    doc.text('DETALHAMENTO DE RECEITAS E DESPESAS', marginL, y);
    y += 6;

    // Table Header
    doc.setFillColor(226, 232, 240);
    doc.rect(marginL, y, contentW, 7, 'F');
    doc.setFontSize(8.5);
    doc.setTextColor(51, 65, 85);
    doc.text('DESCRIÇÃO DO LANÇAMENTO', marginL + 3, y + 5);
    doc.text('CATEGORIA', 120, y + 5);
    doc.text('VALOR (R$)', rightX - 3, y + 5, { align: 'right' });
    y += 8;

    const items = [
      { desc: 'Receita com Locação / Semanalidades', cat: 'Receita', val: revenueTotal, isIncome: true },
      { desc: 'Financiamento / Parcela do Carro', cat: 'Fixo', val: fixedFinanciamento, isIncome: false },
      { desc: 'Seguro Veicular', cat: 'Fixo', val: fixedSeguro, isIncome: false },
      { desc: 'IPVA / Licenciamento', cat: 'Fixo', val: fixedIpva, isIncome: false },
      ...(fixedExtra > 0 ? [{ desc: vehicle.custoExtraLabel || 'Rastreador / Custos Extras', cat: 'Fixo', val: fixedExtra, isIncome: false }] : []),
      { desc: `Manutenções e Oficinas (${vehicleMaintenances.length} registros)`, cat: 'Variável', val: maintenanceCost, isIncome: false },
      ...(otherExpensesCost > 0 ? [{ desc: `Outras Despesas (${vehicleExpenses.length} registros)`, cat: 'Variável', val: otherExpensesCost, isIncome: false }] : []),
    ];

    items.forEach((item, idx) => {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      const descLines = doc.splitTextToSize(item.desc, 96) as string[];
      const rowH = Math.max(6, 2.2 + descLines.length * 3.8);

      if (idx % 2 === 0) {
        doc.setFillColor(248, 250, 252);
        doc.rect(marginL, y - 2, contentW, rowH, 'F');
      }

      doc.setTextColor(30, 41, 59);
      descLines.forEach((dLine, dIdx) => {
        doc.text(dLine, marginL + 3, y + 2.5 + dIdx * 3.8);
      });
      doc.text(item.cat, 120, y + 2.5);

      if (item.isIncome) {
        doc.setTextColor(16, 185, 129);
        doc.text(`+ R$ ${item.val.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`, rightX - 3, y + 2.5, { align: 'right' });
      } else {
        doc.setTextColor(225, 29, 72);
        doc.text(`- R$ ${item.val.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`, rightX - 3, y + 2.5, { align: 'right' });
      }

      y += rowH;
    });

    // Total Line
    y += 4;
    doc.setFillColor(241, 245, 249);
    doc.rect(marginL, y, contentW, 8, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(30, 41, 59);
    doc.text('LUCRO LÍQUIDO FINAL', marginL + 3, y + 5.5);
    if (netProfit >= 0) {
      doc.setTextColor(16, 185, 129);
      doc.text(`+ R$ ${netProfit.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`, rightX - 3, y + 5.5, { align: 'right' });
    } else {
      doc.setTextColor(225, 29, 72);
      doc.text(`- R$ ${Math.abs(netProfit).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`, rightX - 3, y + 5.5, { align: 'right' });
    }

    doc.save(`dre_${vehicle.plate}_${viewMode === 'month' ? `${months[currentMonth]}_${currentYear}` : 'total'}.pdf`);
  };

  return (
    <div 
      className="fixed inset-0 bg-black/85 backdrop-blur-md flex items-center justify-center z-[110] p-2 sm:p-6 animate-in fade-in duration-200"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-[#121214] border border-white/10 rounded-2xl w-full max-w-4xl max-h-[92vh] flex flex-col shadow-2xl overflow-y-auto custom-scrollbar">
        
        {/* Modal Header (Rola junto com o conteúdo) */}
        <div className="flex items-center justify-between p-4 sm:p-5 border-b border-white/10 bg-[#18181b] shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400">
              <DollarSign className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-white flex items-center gap-2">
                DRE & Rentabilidade do Veículo
                <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                  {vehicle.plate}
                </span>
              </h2>
              <p className="text-xs text-gray-400">
                {vehicle.brand} {vehicle.model} • Cálculo de Lucro Líquido Real, Margem e Custos Operacionais
              </p>
              <div className="flex gap-4 text-[10px] text-gray-300 bg-black/30 px-3 py-1 mt-2 rounded-lg border border-white/5 font-mono">
                <span>FIPE: R$ {(vehicle.fipeValue || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</span>
                <span>Saldo Financiamento: R$ {(((vehicle.financiamento || 0) * ((vehicle.financiamentoParcelasTotais || 0) - (vehicle.financiamentoParcelasPagas || 0))) || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleExportDRE_PDF}
              className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer shadow-lg shadow-emerald-900/30"
              title="Baixar Demonstrativo DRE em PDF"
            >
              <Download className="w-4 h-4" />
              <span>Baixar DRE (PDF)</span>
            </button>
            <button
              onClick={onClose}
              className="p-2 hover:bg-white/10 rounded-xl text-gray-400 hover:text-white transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Filter Controls (Rola junto com a página) */}
        <div className="flex flex-wrap items-center justify-between gap-3 p-4 bg-black/40 border-b border-white/10 shrink-0">
          <div className="flex items-center gap-2 bg-[#1e1e24] p-1 rounded-xl border border-white/10">
            <button
              onClick={() => setViewMode('month')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                viewMode === 'month' ? 'bg-emerald-600 text-white shadow-md' : 'text-gray-400 hover:text-white'
              }`}
            >
              Visão Mensal
            </button>
            <button
              onClick={() => setViewMode('total')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                viewMode === 'total' ? 'bg-emerald-600 text-white shadow-md' : 'text-gray-400 hover:text-white'
              }`}
            >
              Histórico Geral
            </button>
          </div>

          {viewMode === 'month' && (
            <div className="flex items-center gap-1.5 bg-[#18181c] p-1.5 rounded-xl border border-white/10 shadow-inner">
              <button
                type="button"
                onClick={handlePrevMonth}
                className="p-1.5 hover:bg-white/10 active:bg-white/20 rounded-lg text-gray-300 hover:text-white transition-all cursor-pointer flex items-center justify-center"
                title="Mês Anterior (Passar para trás)"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              <div className="flex items-center gap-1.5 px-1">
                <select
                  value={currentMonth}
                  onChange={(e) => setCurrentMonth(Number(e.target.value))}
                  className="bg-[#242429] border border-white/10 text-white text-xs rounded-lg px-2.5 py-1.5 font-bold focus:outline-hidden focus:border-emerald-500 cursor-pointer"
                >
                  {months.map((m, idx) => (
                    <option key={idx} value={idx} className="bg-neutral-900 text-white">{m}</option>
                  ))}
                </select>
                <select
                  value={currentYear}
                  onChange={(e) => setCurrentYear(Number(e.target.value))}
                  className="bg-[#242429] border border-white/10 text-white text-xs rounded-lg px-2.5 py-1.5 font-bold focus:outline-hidden focus:border-emerald-500 cursor-pointer font-mono"
                >
                  {[2023, 2024, 2025, 2026, 2027, 2028].map((y) => (
                    <option key={y} value={y} className="bg-neutral-900 text-white">{y}</option>
                  ))}
                </select>
              </div>

              <button
                type="button"
                onClick={handleNextMonth}
                className="p-1.5 hover:bg-white/10 active:bg-white/20 rounded-lg text-gray-300 hover:text-white transition-all cursor-pointer flex items-center justify-center"
                title="Próximo Mês (Ir para frente)"
              >
                <ChevronRight className="w-4 h-4" />
              </button>

              {!isCurrentRealMonth && (
                <button
                  type="button"
                  onClick={() => {
                    setCurrentMonth(new Date().getMonth());
                    setCurrentYear(new Date().getFullYear());
                  }}
                  className="ml-1 px-2 py-1 bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/30 rounded-lg text-[10px] font-bold transition-all cursor-pointer whitespace-nowrap"
                  title="Voltar para o Mês Atual"
                >
                  Mês Atual
                </button>
              )}
            </div>
          )}
        </div>

        {/* Content Body */}
        <div className="p-4 sm:p-6 space-y-6">
          
          {/* Key Metric Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {/* Revenue */}
            <div className="bg-[#16161a] border border-emerald-500/20 rounded-2xl p-4 relative overflow-hidden shadow-lg">
              <div className="flex items-center justify-between">
                <span className="text-[10px] uppercase font-bold text-gray-400 tracking-wider">Receitas Brutas</span>
                <span className="p-1.5 rounded-lg bg-emerald-500/10 text-emerald-400">
                  <ArrowUpRight className="w-4 h-4" />
                </span>
              </div>
              <p className="text-xl font-mono font-bold text-emerald-400 mt-2">
                R$ {revenueTotal.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
              </p>
              <p className="text-[10px] text-gray-400 mt-1">
                {paidPaymentsCount} parcela(s) paga(s) {((vehicle.driverHistory?.length || 0) > 0 || finalizedContracts.some(fc => fc.vehicleId === vehicle.id)) ? '(inclui encerrados)' : 'no período'}
              </p>
            </div>

            {/* Total Expenses */}
            <div className="bg-[#16161a] border border-rose-500/20 rounded-2xl p-4 relative overflow-hidden shadow-lg">
              <div className="flex items-center justify-between">
                <span className="text-[10px] uppercase font-bold text-gray-400 tracking-wider">Custos e Despesas</span>
                <span className="p-1.5 rounded-lg bg-rose-500/10 text-rose-400">
                  <ArrowDownRight className="w-4 h-4" />
                </span>
              </div>
              <p className="text-xl font-mono font-bold text-rose-400 mt-2">
                R$ {totalExpenses.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
              </p>
              <p className="text-[10px] text-gray-400 mt-1">
                Fixos (Financ, Seguro, IPVA) + Variáveis (Oficina)
              </p>
            </div>

            {/* Net Profit */}
            <div className={`border rounded-2xl p-4 relative overflow-hidden shadow-lg ${
              netProfit >= 0 ? 'bg-emerald-500/5 border-emerald-500/30' : 'bg-rose-500/5 border-rose-500/30'
            }`}>
              <div className="flex items-center justify-between">
                <span className="text-[10px] uppercase font-bold text-gray-400 tracking-wider">Lucro Líquido Real</span>
                <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                  netProfit >= 0 ? 'bg-emerald-500/20 text-emerald-300' : 'bg-rose-500/20 text-rose-300'
                }`}>
                  {marginPercent.toFixed(1)}% Margem
                </span>
              </div>
              <p className={`text-xl font-mono font-bold mt-2 ${netProfit >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                R$ {netProfit.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
              </p>
              <p className="text-[10px] text-gray-400 mt-1">
                {netProfit >= 0 ? 'Veículo gerando superávit' : 'Veículo em déficit no período'}
              </p>
            </div>
          </div>

          {/* Detailed Financial Breakdown */}
          <div className="bg-[#16161a] border border-white/10 rounded-2xl p-5 space-y-4 shadow-xl">
            <h3 className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-2 border-b border-white/5 pb-2">
              <FileText className="w-4 h-4 text-emerald-400" />
              Detalhamento de Entradas e Saídas
            </h3>

            <div className="divide-y divide-white/5">
              {/* Entradas */}
              <div className="py-3 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                  <div>
                    <p className="text-xs font-bold text-white">Aluguéis Recebidos (Semanalidades)</p>
                    <p className="text-[10px] text-gray-400">
                      Locatário: {vehicle.driver || ((vehicle.driverHistory && vehicle.driverHistory.length > 0) ? 'Contrato(s) encerrado(s)' : 'Não atribuído')}
                    </p>
                  </div>
                </div>
                <span className="text-xs font-mono font-bold text-emerald-400">
                  + R$ {revenueTotal.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                </span>
              </div>

              {/* Custos Fixos */}
              {fixedFinanciamento > 0 && (
                <div className="py-3 flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="w-2.5 h-2.5 rounded-full bg-rose-400" />
                    <div>
                      <p className="text-xs font-medium text-gray-200">Financiamento do Veículo</p>
                      <p className="text-[10px] text-gray-500">Parcela mensal fixa</p>
                    </div>
                  </div>
                  <span className="text-xs font-mono font-medium text-rose-400">
                    - R$ {fixedFinanciamento.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                  </span>
                </div>
              )}

              {fixedSeguro > 0 && (
                <div className="py-3 flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="w-2.5 h-2.5 rounded-full bg-rose-400" />
                    <div>
                      <p className="text-xs font-medium text-gray-200">Seguro e Proteção Veicular</p>
                      <p className="text-[10px] text-gray-500">Parcela mensal fixa</p>
                    </div>
                  </div>
                  <span className="text-xs font-mono font-medium text-rose-400">
                    - R$ {fixedSeguro.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                  </span>
                </div>
              )}

              {fixedIpva > 0 && (
                <div className="py-3 flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="w-2.5 h-2.5 rounded-full bg-rose-400" />
                    <div>
                      <p className="text-xs font-medium text-gray-200">IPVA e Licenciamento</p>
                      <p className="text-[10px] text-gray-500">Custo anual fracionado</p>
                    </div>
                  </div>
                  <span className="text-xs font-mono font-medium text-rose-400">
                    - R$ {fixedIpva.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                  </span>
                </div>
              )}

              {fixedExtra > 0 && (
                <div className="py-3 flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="w-2.5 h-2.5 rounded-full bg-rose-400" />
                    <div>
                      <p className="text-xs font-medium text-gray-200">{vehicle.custoExtraLabel || 'Rastreador / Custos Extras'}</p>
                      <p className="text-[10px] text-gray-500">Custo mensal adicional</p>
                    </div>
                  </div>
                  <span className="text-xs font-mono font-medium text-rose-400">
                    - R$ {fixedExtra.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                  </span>
                </div>
              )}

              {/* Manutenção */}
              <div className="py-3 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-2.5 h-2.5 rounded-full bg-amber-500" />
                  <div>
                    <p className="text-xs font-medium text-gray-200">Manutenções e Peças</p>
                    <p className="text-[10px] text-gray-500">{vehicleMaintenances.length} lançamentos no período</p>
                  </div>
                </div>
                <span className="text-xs font-mono font-medium text-rose-400">
                  - R$ {maintenanceCost.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                </span>
              </div>

              {/* Outras Despesas */}
              {otherExpensesCost > 0 && (
                <div className="py-3 flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="w-2.5 h-2.5 rounded-full bg-orange-400" />
                    <div>
                      <p className="text-xs font-medium text-gray-200">Outras Despesas Avulsas</p>
                      <p className="text-[10px] text-gray-500">{vehicleExpenses.length} lançamentos no período</p>
                    </div>
                  </div>
                  <span className="text-xs font-mono font-medium text-rose-400">
                    - R$ {otherExpensesCost.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Botão de Fechar no rodapé para facilitar ao rolar a página */}
          <div className="pt-2 pb-1 flex justify-end">
            <button
              type="button"
              onClick={onClose}
              className="w-full sm:w-auto px-5 py-2.5 bg-white/10 hover:bg-white/15 text-gray-200 hover:text-white rounded-xl text-xs font-bold transition-colors cursor-pointer border border-white/10 text-center"
            >
              Fechar Demonstrativo
            </button>
          </div>

        </div>

      </div>
    </div>
  );
};
