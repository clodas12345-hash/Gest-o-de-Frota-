import React, { useState } from 'react';
import { Vehicle, FuelLog, MaintenanceLog, ExpenseLog, Vistoria } from '../types';
import { BarChart3, History, X, PieChart, FileDown, Gauge, Tag } from 'lucide-react';
import { VisualCharts } from './VisualCharts';
import { HistoryLogs } from './HistoryLogs';
import { TollReport } from './TollReport';
import { generateExecutiveMonthlyPDF } from '../utils/pdfGenerator';

interface ReportsAndHistoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialTab?: 'charts' | 'history' | 'tolls';
  vehicles: Vehicle[];
  fuelLogs: FuelLog[];
  maintenanceLogs: MaintenanceLog[];
  expenseLogs: ExpenseLog[];
  vistorias: Vistoria[];
  selectedMonth?: number;
  selectedYear?: number;
  onDeleteFuel: (id: string) => void;
  onDeleteMaintenance: (id: string) => void;
  onDeleteExpense: (id: string) => void;
  onDeleteVistoria: (id: string) => void;
  onUpdateFuel: (log: FuelLog) => void;
  onUpdateMaintenance: (log: MaintenanceLog, originalLog?: MaintenanceLog) => void;
  onUpdateExpense: (log: ExpenseLog, originalLog?: ExpenseLog) => void;
  onUpdateVistoria: (log: Vistoria) => void;
  onClearAllVistorias: () => void;
  onOpenBatchOdometer?: () => void;
  onSwitchMaintToExpense?: (log: MaintenanceLog, originalLog?: MaintenanceLog) => void;
  onSwitchExpenseToMaint?: (log: ExpenseLog, originalLog?: ExpenseLog) => void;
  onShowDeleteConfirm?: (title: string, description: string, onConfirm: () => void) => void;
}

export function ReportsAndHistoryModal({
  isOpen,
  onClose,
  initialTab = 'charts',
  vehicles,
  fuelLogs,
  maintenanceLogs,
  expenseLogs,
  vistorias,
  selectedMonth,
  selectedYear,
  onDeleteFuel,
  onDeleteMaintenance,
  onDeleteExpense,
  onDeleteVistoria,
  onUpdateFuel,
  onUpdateMaintenance,
  onUpdateExpense,
  onUpdateVistoria,
  onClearAllVistorias,
  onOpenBatchOdometer,
  onSwitchMaintToExpense,
  onSwitchExpenseToMaint,
  onShowDeleteConfirm,
}: ReportsAndHistoryModalProps) {
  const [activeTab, setActiveTab] = useState<'charts' | 'history' | 'tolls'>(initialTab);

  React.useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab);
    }
  }, [isOpen, initialTab]);
  const [isExportingExecPdf, setIsExportingExecPdf] = useState(false);

  if (!isOpen) return null;

  const handleExportExecutivePdf = async () => {
    setIsExportingExecPdf(true);
    try {
      const m = selectedMonth !== undefined ? selectedMonth : new Date().getMonth();
      const y = selectedYear !== undefined ? selectedYear : new Date().getFullYear();
      const { doc, fileName } = await generateExecutiveMonthlyPDF(
        vehicles,
        maintenanceLogs,
        expenseLogs,
        m,
        y
      );
      doc.save(fileName);
    } catch (err) {
      console.error('Erro ao gerar PDF executivo:', err);
    } finally {
      setIsExportingExecPdf(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[2000] flex items-center justify-center p-3 sm:p-6 bg-black/80 backdrop-blur-sm touch-none overscroll-contain animate-in fade-in duration-200">
      <div 
        className="absolute inset-0" 
        onClick={onClose} 
      />

      <div className="relative w-full max-w-6xl max-h-[92vh] bg-[#121212] border border-white/15 rounded-2xl shadow-2xl z-[2001] flex flex-col overflow-hidden overscroll-contain animate-in zoom-in-95 duration-150">
        {/* Modal Header */}
        <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between bg-[#18181b] shrink-0 flex-wrap gap-2">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-blue-500/10 border border-blue-500/20 rounded-xl text-blue-400">
              <BarChart3 className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-white uppercase tracking-wider">Painel de Dados, Gráficos & Histórico Geral</h2>
              <p className="text-xs text-gray-400">Visualização consolidada de comparativos, orçamentos e lançamentos da frota.</p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {onOpenBatchOdometer && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenBatchOdometer();
                }}
                className="px-3.5 py-2 bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-300 border border-cyan-500/30 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer shadow-xs"
                title="Atualizar KM de todos os veículos da frota em lote"
              >
                <Gauge className="w-4 h-4 text-cyan-400" />
                <span>Modo Odômetro (KM em Lote)</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleExportExecutivePdf}
              disabled={isExportingExecPdf}
              className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer shadow-md shadow-emerald-500/20 disabled:opacity-50"
              title="Baixar Relatório Mensal do Contador / Investidor em PDF (1 Página)"
            >
              <FileDown className="w-4 h-4" />
              <span>{isExportingExecPdf ? 'Gerando PDF...' : 'Relatório Mensal PDF (Contador)'}</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="p-2 text-gray-400 hover:text-white bg-white/5 hover:bg-white/10 rounded-xl transition-colors cursor-pointer"
              title="Fechar painel"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Tab Switcher Bar */}
        <div className="px-5 py-3 bg-[#161619] border-b border-white/10 flex items-center gap-2 shrink-0 overflow-x-auto scrollbar-none">
          <button
            type="button"
            onClick={() => setActiveTab('charts')}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer shrink-0 ${
              activeTab === 'charts'
                ? 'bg-blue-600 text-white shadow-lg shadow-blue-500/20 border border-blue-400/30'
                : 'bg-white/5 text-gray-400 hover:text-white hover:bg-white/10 border border-white/5'
            }`}
          >
            <PieChart className="w-4 h-4" />
            <span>Gráficos & Orçamento</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('history')}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer shrink-0 ${
              activeTab === 'history'
                ? 'bg-blue-600 text-white shadow-lg shadow-blue-500/20 border border-blue-400/30'
                : 'bg-white/5 text-gray-400 hover:text-white hover:bg-white/10 border border-white/5'
            }`}
          >
            <History className="w-4 h-4" />
            <span>Histórico Geral de Lançamentos</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('tolls')}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer shrink-0 ${
              activeTab === 'tolls'
                ? 'bg-amber-600 text-white shadow-lg shadow-amber-500/20 border border-amber-400/30'
                : 'bg-white/5 text-gray-400 hover:text-white hover:bg-white/10 border border-white/5'
            }`}
            id="tab-reports-tolls"
          >
            <Tag className="w-4 h-4" />
            <span>Relatório Pedágio / Tag</span>
          </button>
        </div>

        {/* Modal Body Content */}
        <div className="p-5 overflow-y-auto overscroll-contain touch-pan-y flex-1 space-y-6 scrollbar-thin scrollbar-thumb-white/20">
          {activeTab === 'charts' ? (
            <div className="space-y-6 animate-in fade-in duration-200">
              <VisualCharts
                vehicles={vehicles}
                fuelLogs={fuelLogs}
                maintenanceLogs={maintenanceLogs}
                expenseLogs={expenseLogs}
                selectedMonth={selectedMonth}
                selectedYear={selectedYear}
                defaultExpanded={true}
              />
            </div>
          ) : activeTab === 'tolls' ? (
            <div className="space-y-6 animate-in fade-in duration-200">
              <TollReport
                vehicles={vehicles}
                expenseLogs={expenseLogs}
                selectedMonth={selectedMonth}
                selectedYear={selectedYear}
              />
            </div>
          ) : (
            <div className="space-y-6 animate-in fade-in duration-200">
              <HistoryLogs
                vehicles={vehicles}
                fuelLogs={fuelLogs}
                maintenanceLogs={maintenanceLogs}
                expenseLogs={expenseLogs}
                vistorias={vistorias}
                onDeleteFuel={onDeleteFuel}
                onDeleteMaintenance={onDeleteMaintenance}
                onDeleteExpense={onDeleteExpense}
                onDeleteVistoria={onDeleteVistoria}
                onUpdateFuel={onUpdateFuel}
                onUpdateMaintenance={onUpdateMaintenance}
                onUpdateExpense={onUpdateExpense}
                onUpdateVistoria={onUpdateVistoria}
                onClearAllVistorias={onClearAllVistorias}
                onSwitchMaintToExpense={onSwitchMaintToExpense}
                onSwitchExpenseToMaint={onSwitchExpenseToMaint}
                onShowDeleteConfirm={onShowDeleteConfirm}
                defaultExpanded={true}
              />
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="px-5 py-3 bg-[#18181b] border-t border-white/10 flex items-center justify-between shrink-0">
          <span className="text-xs text-gray-400 font-mono">Total de veículos na frota: {vehicles.length}</span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-white/10 hover:bg-white/15 text-white text-xs font-bold rounded-xl transition-all cursor-pointer border border-white/10"
          >
            Fechar Painel
          </button>
        </div>
      </div>
    </div>
  );
}
