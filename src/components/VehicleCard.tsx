import React, { useState, useRef, useEffect } from 'react';
import { Capacitor, registerPlugin } from '@capacitor/core';
const Filesystem = registerPlugin<any>('Filesystem');
const Share = registerPlugin<any>('Share');
const Directory = { Cache: 'CACHE', Documents: 'DOCUMENTS', Data: 'DATA' };
import { Vehicle, ExpenseLog, WeeklyPayment, SentPaymentMessage, PaymentPromiseItem, PaymentPromiseAgreement, Vistoria, VehicleDocument, MaintenanceLog, FuelLog, SinistroLog, PromisePayment, TireState, TireCategory, FinalizedContract, getFineAdminFee, getFineTotal, isWeeklyPaymentPaid, isWeeklyPaymentPreviousContract } from '../types';
import {
  TIRE_CATEGORY_LIST,
  TIRE_CATEGORIES,
  getTireHealthInfo,
  getVehicleTireRotationStatus,
  getVehicleTireReplacementSummary,
  buildRotatedVehicleTires,
  inferTireCategory,
  getLocalTodayIso,
} from '../utils/tires';
import { generateVistoriaPDF, generatePaymentReceiptPDF } from '../utils/pdfGenerator';
import { sendAppNotification, requestNotificationPermission } from '../utils/notifications';
import {
  syncVehicleFipe,
  applyManualFipeOverride,
  getSeasonalNextYearIpvaInfo,
  BR_STATES,
  fetchIpvaPaymentOptions,
  calculateIpvaPaymentBreakdown,
  estimateIpvaValueFromFipe,
} from '../utils/fipeService';
import {
  resolveVehiclePeriodsForMonth,
  buildDisplayVehicleForPeriod,
  applyScopedVehicleUpdate,
  getVehicleRevenueForMonth,
  getVehicleArchivedRevenueForMonth,
  getVehicleTotalLifetimeRevenue,
  getVehicleEarliestStartDate,
} from '../utils/driverHistory';
import { PdfViewer } from './PdfViewer';
import { encodeVistoriaParams } from '../utils/vistoriaUrl';
import { db, isPreview, isCloudConnectionAllowed, assertCloudConnectionAllowed } from '../firebase';
import { doc, setDoc } from 'firebase/firestore';
import { formatWhatsAppPhone, openWhatsAppUrl } from '../utils/whatsapp';
import {
  DEFAULT_WHATSAPP_TEMPLATES,
  WhatsAppTemplateKey,
  formatWhatsAppTemplateText,
  formatBirthdayWhatsAppMessage,
  getWhatsAppTemplate,
  saveWhatsAppTemplate,
  getPublicWebBaseUrlForTemplates
} from '../utils/whatsappTemplates';
import { getNextBirthdayInfo } from '../utils/birthdays';
import { 
  Calendar, 
  User, 
  Gauge, 
  Fuel, 
  Edit3, 
  ChevronDown, 
  ChevronUp, 
  DollarSign, 
  TrendingUp, 
  Wallet,
  TrendingDown,
  Trash2,
  Check,
  X,
  Wrench,
  FileText,
  UploadCloud,
  Download,
  Eye,
  Paperclip,
  MessageCircle,
  Send,
  Share2,
  ClipboardCheck,
  Camera,
  CheckSquare,
  Square,
  Clock,
  Plus,
  Calculator,
  ShieldCheck,
  MessageSquare,
  XCircle,
  CheckCircle2,
  Bell,
  Building2,
  Lock,
  Archive,
  Layers,
  ListChecks,
  History,
  AlertTriangle,
  BarChart3,
  Smartphone,
  Sparkles,
  Printer,
  GitCompare,
  AlertOctagon,
  CircleDot,
  Radio,
  RotateCw,
  Tag,
  Search,
  ExternalLink
} from 'lucide-react';
import { VistoriaComparatorModal } from './VistoriaComparatorModal';
import { VehicleProfitabilityModal } from './VehicleProfitabilityModal';
import { TiresManagementModal } from './TiresManagementModal';
import { FinesManagementModal } from './FinesManagementModal';
import CurrencyInput from './CurrencyInput';
import { ConfirmDeleteModal } from './ConfirmDeleteModal';
import { PaymentDateConfirmModal } from './PaymentDateConfirmModal';
import { printImage, printPdfDataUrl, downloadFileDirect, shareFileWithAttachment, openFileExternal } from '../utils/printHelper';
import {
  WEEKDAY_OPTIONS,
  getWeekdayLabel,
  getDueDayTextFromWeekday,
  resolveVehiclePaymentDayOfWeek,
  syncVehiclePaymentsOnCadastroChange,
  getRentAmountFromPayment,
  getPaymentPeriodInfo,
  getPaymentMonthShare,
  calculateMonthProportionalAccrual,
  calculateVehicleDailyBalance,
  recalculatePaymentsAfterDateEdit,
} from '../utils/paymentSchedule';

interface InlineEditProps {
  value: number;
  label: string;
  onSave: (val: number) => void;
  isCurrency?: boolean;
}

const InlineEdit = ({ value, label, onSave, isCurrency = true }: InlineEditProps) => {
  const [isEditing, setIsEditing] = useState(false);
  const [tempValue, setTempValue] = useState<number>(value);

  if (isEditing) {
    return (
      <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
        {isCurrency ? (
          <CurrencyInput
            value={tempValue}
            onChange={(val) => setTempValue(val)}
            placeholder="0,00"
            className="w-24 px-1.5 py-0.5 bg-neutral-800 border border-neutral-700 text-white rounded font-mono text-xs text-right focus:outline-hidden focus:border-blue-500"
            autoFocus
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                setIsEditing(false);
                onSave(tempValue || 0);
              } else if (e.key === 'Escape') {
                setIsEditing(false);
                setTempValue(value);
              }
            }}
          />
        ) : (
          <input
            type="number"
            step="any"
            placeholder="0"
            value={tempValue || ''}
            onChange={(e) => setTempValue(Number(e.target.value))}
            onFocus={(e) => e.target.select()}
            onClick={(e) => (e.target as HTMLInputElement).select()}
            className="w-20 px-1 py-0.5 bg-neutral-800 border border-neutral-700 text-white rounded font-mono text-xs text-right focus:outline-hidden focus:border-blue-500"
            autoFocus
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                setIsEditing(false);
                onSave(tempValue || 0);
              } else if (e.key === 'Escape') {
                setIsEditing(false);
                setTempValue(value);
              }
            }}
          />
        )}
        <button
          onClick={() => {
            setIsEditing(false);
            onSave(tempValue || 0);
          }}
          className="p-0.5 bg-emerald-500/20 text-emerald-400 rounded hover:bg-emerald-500/30 transition-colors"
        >
          <Check className="w-3 h-3" />
        </button>
        <button
          onClick={() => {
            setIsEditing(false);
            setTempValue(value);
          }}
          className="p-0.5 bg-rose-500/20 text-rose-400 rounded hover:bg-rose-500/30 transition-colors"
        >
          <X className="w-3 h-3" />
        </button>
      </div>
    );
  }

  return (
    <span
      onClick={(e) => {
        e.stopPropagation();
        setTempValue(value);
        setIsEditing(true);
      }}
      className="cursor-pointer hover:underline hover:text-white transition-colors border-b border-dashed border-white/20 font-mono text-right font-bold"
      title={label}
    >
      {isCurrency 
        ? new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value)
        : `${new Intl.NumberFormat('pt-BR').format(value)} KM`
      }
    </span>
  );
};

interface InlineTextEditProps {
  value: string;
  label: string;
  onSave: (val: string) => void;
  placeholder?: string;
}

const InlineTextEdit = ({ value, label, onSave, placeholder }: InlineTextEditProps) => {
  const [isEditing, setIsEditing] = useState(false);
  const [tempValue, setTempValue] = useState<string>(value);

  if (isEditing) {
    return (
      <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
        <input
          type="text"
          value={tempValue}
          onChange={(e) => setTempValue(e.target.value)}
          placeholder={placeholder}
          className="w-32 px-2 py-0.5 bg-neutral-800 border border-neutral-700 text-white rounded font-sans text-xs focus:outline-hidden focus:border-blue-500"
          autoFocus
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              setIsEditing(false);
              onSave(tempValue || '');
            } else if (e.key === 'Escape') {
              setIsEditing(false);
              setTempValue(value);
            }
          }}
          onBlur={() => {
            setIsEditing(false);
            onSave(tempValue || '');
          }}
        />
      </div>
    );
  }

  return (
    <span
      onClick={(e) => {
        e.stopPropagation();
        setTempValue(value);
        setIsEditing(true);
      }}
      className="cursor-pointer hover:underline hover:text-white transition-colors border-b border-dashed border-white/20 text-gray-300 font-medium"
      title={label || 'Editar'}
    >
      {value ? value : <span className="text-gray-500 italic font-normal text-[11px]">Não informado</span>}
    </span>
  );
};

interface InlineDateEditProps {
  value: string;
  onSave: (val: string) => void;
}

const InlineDateEdit = ({ value, onSave }: InlineDateEditProps) => {
  const [isEditing, setIsEditing] = useState(false);
  const [tempValue, setTempValue] = useState<string>(value || '');

  if (isEditing) {
    return (
      <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
        <input
          type="date"
          value={tempValue}
          onChange={(e) => setTempValue(e.target.value)}
          className="px-1 py-0.5 bg-neutral-800 border border-neutral-700 text-white rounded font-mono text-xs focus:outline-hidden focus:border-blue-500 scheme-dark"
          autoFocus
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              setIsEditing(false);
              onSave(tempValue);
            } else if (e.key === 'Escape') {
              setIsEditing(false);
              setTempValue(value || '');
            }
          }}
          onBlur={() => {
            setIsEditing(false);
            onSave(tempValue);
          }}
        />
      </div>
    );
  }

  const displayDate = value ? new Date(value + 'T12:00:00').toLocaleDateString('pt-BR') : 'Sem término (Livre)';

  return (
    <span
      onClick={(e) => {
        e.stopPropagation();
        setTempValue(value || '');
        setIsEditing(true);
      }}
      className="cursor-pointer hover:underline hover:text-white transition-colors border-b border-dashed border-white/20 font-mono text-right font-bold text-xs text-white"
      title="Alterar data"
    >
      {displayDate}
    </span>
  );
};

const getNextWeekDate = (baseDateStr?: string): string => {
  if (!baseDateStr) return '';
  const parts = baseDateStr.split('-');
  if (parts.length === 3) {
    const year = Number(parts[0]);
    const month = Number(parts[1]) - 1;
    const day = Number(parts[2]);
    const d = new Date(year, month, day);
    d.setDate(d.getDate() + 7);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${dd}`;
  }
  return baseDateStr;
};

const formatDateBR = (dateStr?: string): string => {
  if (!dateStr) return 'N/I';
  const parts = dateStr.split('-');
  if (parts.length === 3) {
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }
  return dateStr;
};

const DEFAULT_SHARE_TEMPLATE = `📋 *LAUDO DE VISTORIA*
🚗 *Veículo:* {veiculo}
🏷️ *Placa:* {placa}
👤 *Locatário:* {locatario}
📅 *Data da Vistoria:* {data}

*CHECKLIST DE INSPEÇÃO:*
{checklist}

⚠️ *Observações:* {observacoes}

---
📸 *RELATÓRIO COMPLETO:*
(👉 *Caso a mensagem esteja cortada, clique em "LER MAIS" para que o link esteja todo disponível*)
Utilize o link abaixo para visualizar o laudo completo e as fotos em alta resolução:
🔗 {link_retorno}`;

const DEFAULT_CHECKLIST_ITEMS = [
  'Estepe',
  'Chaves de roda',
  'Triângulo',
  'Frente do carro',
  'Fundo do carro',
  'Lateral direita',
  'Lateral esquerda',
  'Estofados frente',
  'Estofados trás',
  'Nível de combustivel',
  'Câmera do carro (Foto)',
  'Cartão de memória (Foto)',
  'Rastreador está funcionando?',
  'Tag'
];

export const getChecklistForVistoriaType = (type: string, customConfig?: string[]): string[] => {
  const isPeriodica = type === 'periódica';
  let base: string[] = [];
  
  if (customConfig && customConfig.length > 0) {
    base = customConfig.reduce<string[]>((acc, item) => {
      const normalized = item.trim().toLowerCase() === 'confirmação de tag' ? 'Tag' : item;
      if (!acc.includes(normalized)) acc.push(normalized);
      return acc;
    }, []);
  } else {
    base = isPeriodica ? [
      'Frente do carro',
      'Fundo do carro',
      'Lateral direita',
      'Lateral esquerda',
      'Estofados frente',
      'Estofados trás',
      'Nível de combustivel',
      'Tag'
    ] : [
      'Estepe',
      'Chaves de roda',
      'Triângulo',
      'Frente do carro',
      'Fundo do carro',
      'Lateral direita',
      'Lateral esquerda',
      'Estofados frente',
      'Estofados trás',
      'Nível de combustivel',
      'Tag'
    ];
  }

  if (isPeriodica) {
    // Das vistorias periódicas tira step, chave de rodas e triângulo por padrão
    base = base.filter(item => {
      const lower = item.toLowerCase();
      return !lower.includes('estepe') && !lower.includes('step') && !lower.includes('chave de roda') && !lower.includes('chaves de roda') && !lower.includes('triângulo') && !lower.includes('triangulo');
    });
  }

  // Do NOT force items here anymore to allow manager to have full control over selection.
  // We only add these if they are completely missing from any config and it's NOT a periodic one.
  if (!isPeriodica) {
    const hasCamera = base.some(item => item.toLowerCase().includes('câmera') || item.toLowerCase().includes('camera'));
    const hasSd = base.some(item => item.toLowerCase().includes('cartão') || item.toLowerCase().includes('cartao') || item.toLowerCase().includes('memória') || item.toLowerCase().includes('memoria'));
    const hasTracker = base.some(item => item.toLowerCase().includes('rastreador'));

    if (!hasCamera) base.push('Câmera do carro (Foto)');
    if (!hasSd) base.push('Cartão de memória (Foto)');
    if (!hasTracker) base.push('Rastreador está funcionando?');
  }

  // Tag obrigatória em todas as vistorias (entrega, periódica e devolução)
  const hasTag = base.some(item => /\btag\b/i.test(item));
  if (!hasTag) base.push('Tag');

  return base;
};

const DEFAULT_REQUEST_TEMPLATE = `🔔 *SOLICITAÇÃO DE VISTORIA DO VEÍCULO*

Olá, *{locatario}*!

Por favor, realize a vistoria (*{tipo}*) do veículo *{veiculo}* (Placa: *{placa}*).
📌 *Lembrete:* Vistoria semanal obrigatória (toda Sexta-Feira).
{prazo}
*Itens a serem inspecionados:*
{itens_inspecao}

📸 *RETORNO COM FOTOS:*
(👉 *Caso a mensagem esteja cortada, clique em "LER MAIS" para que o link esteja todo disponível*)
Por favor, clique no link abaixo para preencher a vistoria e enviar as fotos:
🔗 {link_retorno}`;

const DEFAULT_PAYMENT_TEMPLATES = DEFAULT_WHATSAPP_TEMPLATES;

export const getPublicWebBaseUrl = getPublicWebBaseUrlForTemplates;

const formatPaymentTemplateText = formatWhatsAppTemplateText;

interface VehicleCardProps {
  vehicle: Vehicle;
  vehicleExpenses: ExpenseLog[];
  maintenanceLogs: MaintenanceLog[];
  onEdit: (vehicle: Vehicle) => void;
  onUpdateVehicle: (updatedVehicle: Vehicle) => void;
  onAddExpense: (description: string, date: string, cost: number) => void;
  onDeleteExpense: (expenseId: string) => void;
  onDeleteVehicle: (id: string) => void;
  selectedMonth?: number;
  selectedYear?: number;
  vistorias?: Vistoria[];
  checklistConfig?: string[];
  onUpdateChecklistConfig?: (config: string[]) => void;
  onSaveVistoria?: (vistoria: Vistoria, pdfDataUrl?: string, pdfFileName?: string) => void;
  onApproveVistoria?: (vistoria: Vistoria) => void;
  onDeleteVistoria?: (id: string) => void;
  onDeleteAllVistorias?: (vehicleId: string) => void;
  onOpenAgenda?: (defaultName?: string, defaultPhone?: string) => void;
  onOpenRentalContract?: (vehicle: Vehicle) => void;
  onFinalizeContract?: (vehicle: Vehicle) => void;
  sinistroLogs?: SinistroLog[];
  onAddSinistro?: (sinistro: SinistroLog) => void;
  onDeleteSinistro?: (id: string) => void;
  onOpenLogForm?: (type: 'vehicle' | 'fuel' | 'maintenance' | 'expense' | 'sinistro', vehicleId?: string) => void;
  onOpenInterestCalculator?: (vehicle: Vehicle) => void;
  onShowDeleteConfirm?: (title: string, description: string, onConfirm: () => void) => void;
  isQuotaExhausted?: boolean;
  finalizedContracts?: FinalizedContract[];
}


// Function to get ISO week number (1-53)
// Function to get ISO week number (1-53) - Using UTC to avoid timezone shifts
const getWeekNumber = (date: Date) => {
  // Create a copy and normalize to midday to avoid DST/timezone issues
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 12, 0, 0);
  const dayNum = d.getDay() || 7;
  d.setDate(d.getDate() + 4 - dayNum);
  const yearStart = new Date(d.getFullYear(), 0, 1, 12, 0, 0);
  return Math.ceil((((d.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
};

export const VehicleCard: React.FC<VehicleCardProps> = ({
  vehicle: liveVehicle,
  vehicleExpenses,
  maintenanceLogs,
  onEdit,
  onUpdateVehicle: onRawUpdateVehicle,
  onAddExpense,
  onDeleteExpense,
  onDeleteVehicle,
  selectedMonth,
  selectedYear,
  vistorias = [],
  checklistConfig = [],
  onUpdateChecklistConfig,
  onSaveVistoria,
  onApproveVistoria,
  onDeleteVistoria,
  onDeleteAllVistorias,
  onOpenAgenda,
  onOpenRentalContract,
  onFinalizeContract,
  sinistroLogs = [],
  onAddSinistro,
  onDeleteSinistro,
  onOpenLogForm,
  onOpenInterestCalculator,
  onShowDeleteConfirm,
  isQuotaExhausted,
  finalizedContracts = [],
}) => {
  const [isExpanded, setIsExpanded] = useState(false); // Default to collapsed/closed as requested by user

  const currentMonth = selectedMonth !== undefined ? selectedMonth : new Date().getMonth();
  const currentYear = selectedYear !== undefined ? selectedYear : new Date().getFullYear();

  const [selectedPeriodIdx, setSelectedPeriodIdx] = useState(0);
  useEffect(() => {
    setSelectedPeriodIdx(0);
  }, [currentMonth, currentYear, liveVehicle.id]);

  const monthResolution = resolveVehiclePeriodsForMonth(liveVehicle, currentMonth, currentYear, finalizedContracts);
  const safePeriodIdx = Math.min(selectedPeriodIdx, Math.max(0, monthResolution.periods.length - 1));
  const activeMonthPeriod = monthResolution.periods[safePeriodIdx] || null;
  const displayVehicle = buildDisplayVehicleForPeriod(liveVehicle, activeMonthPeriod, monthResolution.isPastMonth);

  // Scoped shadows: UI reads displayVehicle for driver/contract/payment fields, and writes safely back to either active or historical period
  const vehicle = displayVehicle;
  const onUpdateVehicle = (updated: Vehicle) => {
    onRawUpdateVehicle(
      applyScopedVehicleUpdate(
        liveVehicle,
        updated,
        activeMonthPeriod,
        monthResolution.isPastMonth,
        currentMonth,
        currentYear
      )
    );
  };

  const today = new Date();
  const currentWeek = getWeekNumber(today);
  const thisYear = today.getFullYear();
  const todayIsoForWeek = `${thisYear}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  const paidWeeklyThisWeek = (vehicle.weeklyPayments || []).some(pay => {
    if (!isWeeklyPaymentPaid(pay)) return false;
    // Force parsing as local date at midday to avoid UTC shifting to previous day
    const d = new Date((pay.paidDate || pay.date) + 'T12:00:00');
    return d.getFullYear() === thisYear && getWeekNumber(d) === currentWeek;
  });
  const hasPendingResidualDueNow = (vehicle.weeklyPayments || []).some((pay) => {
    if (isWeeklyPaymentPaid(pay) || isWeeklyPaymentPreviousContract(pay)) return false;
    if (!pay.isResidual) return false;
    const d = new Date((pay.scheduledDate || pay.date) + 'T12:00:00');
    return (!isNaN(d.getTime()) && d.getFullYear() === thisYear && getWeekNumber(d) === currentWeek) || pay.date <= todayIsoForWeek;
  });
  const alreadyPaid = paidWeeklyThisWeek && !hasPendingResidualDueNow;
  const paidPromiseThisWeek = (vehicle.promisePayments || []).some(p => {
    if (!p.isPaid) return false;
    const checkDateStr = p.paidDate || p.date;
    if (!checkDateStr) return false;
    const d = new Date(checkDateStr + 'T12:00:00');
    return !isNaN(d.getTime()) && d.getFullYear() === thisYear && getWeekNumber(d) === currentWeek;
  });
  const hasPendingResidualPromiseDueNow = (vehicle.promisePayments || []).some((p) => {
    if (p.isPaid || !p.isResidual) return false;
    const d = new Date(p.date + 'T12:00:00');
    return (!isNaN(d.getTime()) && d.getFullYear() === thisYear && getWeekNumber(d) === currentWeek) || p.date <= todayIsoForWeek;
  });
  const alreadyPaidPromiseThisWeek = paidPromiseThisWeek && !hasPendingResidualPromiseDueNow;
  const nextPendingPromise = (vehicle.promisePayments || [])
    .filter((p) => !p.isPaid)
    .sort((a, b) => (a.date || '').localeCompare(b.date || ''))[0];
  const [activeTab, setActiveTab] = useState<'financeiro' | 'pagamentos' | 'manutencao' | 'vistorias' | 'documentos' | 'pneus' | 'sinistros' | 'multas'>('financeiro');
  const [isCaucaoExpanded, setIsCaucaoExpanded] = useState(true);
  const [isDespesasFixasExpanded, setIsDespesasFixasExpanded] = useState(false);
  const [isContractExpanded, setIsContractExpanded] = useState(true);
  const [isAgendaExpanded, setIsAgendaExpanded] = useState(true);
  const [isVistoriaExpanded, setIsVistoriaExpanded] = useState(true);
  const [isDocExpanded, setIsDocExpanded] = useState(true);
  const [showHistoryPopover, setShowHistoryPopover] = useState(false);
  const [isComparatorOpen, setIsComparatorOpen] = useState(false);
  const [isProfitabilityOpen, setIsProfitabilityOpen] = useState(false);
  const [isTiresModalOpen, setIsTiresModalOpen] = useState(false);
  const [isFinesModalOpen, setIsFinesModalOpen] = useState(false);
  const [isLoadingFipe, setIsLoadingFipe] = useState(false);
  const [isEditingFipeManual, setIsEditingFipeManual] = useState(false);
  const [manualFipeValue, setManualFipeValue] = useState<number>(vehicle.fipeValue || 0);
  const [fipeErrorMsg, setFipeErrorMsg] = useState<string>('');
  const [ipvaStateUf, setIpvaStateUf] = useState<string>(vehicle.nextYearIpvaState || 'SP');
  const [isLoadingIpvaPayment, setIsLoadingIpvaPayment] = useState(false);
  const [ipvaPaymentError, setIpvaPaymentError] = useState<string>('');
  const [copiedPortalLink, setCopiedPortalLink] = useState(false);
  const historyRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (vehicle.nextYearIpvaState) {
      setIpvaStateUf(vehicle.nextYearIpvaState);
    }
  }, [vehicle.nextYearIpvaState]);

  // Close history popover when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (historyRef.current && !historyRef.current.contains(event.target as Node)) {
        setShowHistoryPopover(false);
      }
    };
    if (showHistoryPopover) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [showHistoryPopover]);
  
  // Custom event listener to expand and focus vehicle when clicked anywhere
  React.useEffect(() => {
    const handleFocus = (e: Event) => {
      const customEvent = e as CustomEvent;
      if (customEvent.detail && customEvent.detail.vehicleId === vehicle.id) {
        setIsExpanded(true);
        setTimeout(() => {
          const el = document.getElementById(`vehicle-card-container-${vehicle.id}`);
          if (el) {
            el.scrollIntoView({ behavior: 'smooth', block: 'center' });
            el.classList.add('ring-2', 'ring-blue-500', 'shadow-[0_0_20px_rgba(59,130,246,0.3)]');
            setTimeout(() => {
              el.classList.remove('ring-2', 'ring-blue-500', 'shadow-[0_0_20px_rgba(59,130,246,0.3)]');
            }, 2500);
          }
        }, 150);
      }
    };
    window.addEventListener('focus-vehicle', handleFocus);
    return () => window.removeEventListener('focus-vehicle', handleFocus);
  }, [vehicle.id]);

  useEffect(() => {
    setIsRequestingNewVistoria(false);
    setSelectedRequestItems([]);
    setCustomVistoriaMsgText('');
  }, [vehicle.id, vehicle.plate]);
  
  // Weekly payment form state
  const [showAddPayment, setShowAddPayment] = useState(false);
  const [newPaymentDate, setNewPaymentDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [newPaymentAmount, setNewPaymentAmount] = useState<number>(0);
  const [newPaymentTollAmount, setNewPaymentTollAmount] = useState<number>(0);
  const [editingTollPaymentId, setEditingTollPaymentId] = useState<string | null>(null);
  const [editingTollAmount, setEditingTollAmount] = useState<number>(0);
  const [expandedSentMsgsPaymentId, setExpandedSentMsgsPaymentId] = useState<string | null>(null);
  const [showArchivedPayments, setShowArchivedPayments] = useState<boolean>(false);
  const [showFuturePayments, setShowFuturePayments] = useState<boolean>(false);

  const getSentPaymentMessageTypeLabel = (type: string): string => {
    switch (type) {
      case 'lembrete':
        return 'Lembrete';
      case 'hoje':
        return 'Vence Hoje';
      case 'atrasado':
        return 'Atraso Simples';
      case 'atrasado_com_juros':
        return 'Atraso c/ Juros';
      case 'bloqueado':
        return 'Bloqueio';
      case 'renovacao':
        return 'Renovação';
      default:
        return 'Cobrança';
    }
  };

  useEffect(() => {
    setShowArchivedPayments(false);
    setShowFuturePayments(false);
  }, [currentMonth, currentYear, liveVehicle.id]);

  const roundCurrencyVal = (val: number): number =>
    Math.round(((Number(val) || 0) + Number.EPSILON) * 100) / 100;

  const getWeeklyBaseFromPayment = (p?: WeeklyPayment, fallbackVeh: Vehicle = vehicle): number => {
    if (!p) return Number(fallbackVeh.valorSemanal) || Number(fallbackVeh.valorRecebido) || 0;
    if (p.weeklyBaseAmount !== undefined) return Number(p.weeklyBaseAmount) || 0;
    const toll = Number(p.tollAmount) || 0;
    return Math.max(0, roundCurrencyVal((Number(p.amount) || 0) - toll));
  };

  const getNextTargetPendingPayment = (targetVehicle: Vehicle = vehicle): WeeklyPayment | undefined => {
    const payments = targetVehicle.weeklyPayments || [];
    const nowLocal = new Date();
    const todayIso = `${nowLocal.getFullYear()}-${String(nowLocal.getMonth() + 1).padStart(2, '0')}-${String(nowLocal.getDate()).padStart(2, '0')}`;
    const pendingPayments = payments.filter(
      (p) => !isWeeklyPaymentPaid(p) && !isWeeklyPaymentPreviousContract(p)
    );
    const latestPendingUpToToday = pendingPayments
      .filter((p) => p.date <= todayIso)
      .sort((a, b) => b.date.localeCompare(a.date))[0];
    if (latestPendingUpToToday) return latestPendingUpToToday;

    const nextFuturePending = pendingPayments
      .filter((p) => p.date > todayIso)
      .sort((a, b) => a.date.localeCompare(b.date))[0];
    return nextFuturePending;
  };

  // Payment WhatsApp Reminder State
  const [showPaymentWhatsApp, setShowPaymentWhatsApp] = useState(false);
  const [paymentWhatsAppType, setPaymentWhatsAppType] = useState<WhatsAppTemplateKey>('lembrete');
  const [paymentWhatsAppPhone, setPaymentWhatsAppPhone] = useState(() => vehicle.driverPhone || '');
  const [paymentWhatsAppAmount, setPaymentWhatsAppAmount] = useState<number>(() => {
    const nextTarget = getNextTargetPendingPayment(vehicle);
    return getWeeklyBaseFromPayment(nextTarget, vehicle);
  });
  const [paymentWhatsAppTollAmount, setPaymentWhatsAppTollAmount] = useState<number>(() => {
    const nextTarget = getNextTargetPendingPayment(vehicle);
    return Number(nextTarget?.tollAmount) || 0;
  });
  const [paymentWhatsAppDueDate, setPaymentWhatsAppDueDate] = useState<string>(() => {
    const payments = vehicle.weeklyPayments || [];
    const todayIso = new Date().toISOString().split('T')[0];
    const nextTarget = getNextTargetPendingPayment(vehicle);
    if (nextTarget) return nextTarget.date;
    const pastOrTodayPaid = payments
      .filter((p) => isWeeklyPaymentPaid(p) && p.date <= todayIso)
      .sort((a, b) => b.date.localeCompare(a.date));
    if (pastOrTodayPaid.length > 0) {
      return getNextWeekDate(pastOrTodayPaid[0].date);
    }
    return vehicle.startDate ? getNextWeekDate(vehicle.startDate) : todayIso;
  });
  const [jurosMoraPercentage, setJurosMoraPercentage] = useState<number>(10);
  const [jurosMoratoriosPercentage, setJurosMoratoriosPercentage] = useState<number>(1);
  const [diasAtraso, setDiasAtraso] = useState<number>(1);
  const [selectedWhatsAppPaymentIds, setSelectedWhatsAppPaymentIds] = useState<string[]>(() => {
    const nextTarget = getNextTargetPendingPayment(vehicle);
    return nextTarget?.id ? [nextTarget.id] : [];
  });

  // Payment Promise (Acordo / Promessa de Pagamento) State
  const [showPaymentPromise, setShowPaymentPromise] = useState(false);
  const [selectedPromiseKeys, setSelectedPromiseKeys] = useState<string[]>([]);
  const [includeCustomPromiseToll, setIncludeCustomPromiseToll] = useState(false);
  const [customPromiseTollLabel, setCustomPromiseTollLabel] = useState('Pedágio / Tag Avulso');
  const [customPromiseTollAmount, setCustomPromiseTollAmount] = useState<number>(0);
  const [promiseTargetDate, setPromiseTargetDate] = useState<string>(() => getLocalTodayIso());
  const [promisePhone, setPromisePhone] = useState<string>(() => vehicle.driverPhone || '');
  const [promiseNotes, setPromiseNotes] = useState<string>('');
  const [promiseMsgText, setPromiseMsgText] = useState<string>('');
  const [isPromiseMsgEdited, setIsPromiseMsgEdited] = useState<boolean>(false);
  const [promiseError, setPromiseError] = useState<string | null>(null);
  const [promiseSavedNotice, setPromiseSavedNotice] = useState<string | null>(null);

  // Maintenance & KM tracking state
  const [editLastMaintKm, setEditLastMaintKm] = useState<number>(() => Number(vehicle.preventiveMaintLastKm || vehicle.preventiveMaintCurrentKm || vehicle.currentKm || 0));
  const [editCurrentKm, setEditCurrentKm] = useState<number>(() => Number(vehicle.preventiveMaintCurrentKm || vehicle.currentKm || 0));
  const [editMaintInterval, setEditMaintInterval] = useState<number>(() => Number(vehicle.preventiveMaintIntervalKm || 7000));
  const [editMaintDate, setEditMaintDate] = useState<string>(() => vehicle.preventiveMaintDate || new Date().toISOString().split('T')[0]);
  const [maintSaveNotice, setMaintSaveNotice] = useState<string | null>(null);

  useEffect(() => {
    setEditLastMaintKm(Number(vehicle.preventiveMaintLastKm || vehicle.preventiveMaintCurrentKm || vehicle.currentKm || 0));
    setEditCurrentKm(Number(vehicle.preventiveMaintCurrentKm || vehicle.currentKm || 0));
    setEditMaintInterval(Number(vehicle.preventiveMaintIntervalKm || 7000));
    setEditMaintDate(vehicle.preventiveMaintDate || new Date().toISOString().split('T')[0]);
  }, [vehicle.preventiveMaintLastKm, vehicle.preventiveMaintCurrentKm, vehicle.currentKm, vehicle.preventiveMaintIntervalKm, vehicle.preventiveMaintDate]);

  const lastKmVal = vehicle.preventiveMaintLastKm ?? vehicle.preventiveMaintCurrentKm ?? vehicle.currentKm ?? 0;
  const intervalVal = vehicle.preventiveMaintIntervalKm || 7000;
  const reviewLimitKm = lastKmVal + intervalVal;
  const activeCurrentKm = vehicle.preventiveMaintCurrentKm ?? vehicle.currentKm ?? 0;
  const isVehicleLocked = activeCurrentKm > reviewLimitKm + 600;

  const formatBrDateShort = (iso?: string): string => {
    if (!iso) return '';
    const pts = iso.split('-');
    return pts.length === 3 ? `${pts[2]}/${pts[1]}/${pts[0]}` : iso;
  };

  const getPromiseCatalog = () => {
    const todayIso = getLocalTodayIso();
    const pendingList = (vehicle.weeklyPayments || [])
      .filter((p) => !isWeeklyPaymentPaid(p) && !isWeeklyPaymentPreviousContract(p))
      .slice()
      .sort((a, b) => a.date.localeCompare(b.date));

    const paymentChoices = pendingList.map((p) => ({
      key: `pay:${p.id}`,
      sourceId: p.id,
      date: p.date,
      label: `Semanal ${formatBrDateShort(p.date)}${p.isProportional ? ' (Prop.)' : ''}${p.isResidual ? ' (Residual)' : ''}`,
      amount: getWeeklyBaseFromPayment(p, vehicle),
      isOverdue: p.date < todayIso,
      isDueToday: p.date === todayIso,
      hasAttachedToll: (Number(p.tollAmount) || 0) > 0,
    }));

    const paymentTollChoices = pendingList
      .filter((p) => (Number(p.tollAmount) || 0) > 0)
      .map((p) => ({
        key: `ptoll:${p.id}`,
        sourceId: p.id,
        date: p.date,
        label: `Pedágio / Tag (Semanal ${formatBrDateShort(p.date)})`,
        amount: roundCurrencyVal(Number(p.tollAmount) || 0),
      }));

    const expenseTollChoices = vehicleExpenses
      .filter((exp) => {
        const hay = `${exp.category || ''} ${exp.description || ''}`;
        return (
          exp.category === 'Pedágio' ||
          /ped[aá]gio|sem\s*parar|veloe|conectcar|\btag\b/i.test(hay)
        );
      })
      .slice()
      .sort((a, b) => (b.date || '').localeCompare(a.date || ''))
      .map((exp) => ({
        key: `etoll:${exp.id}`,
        sourceId: exp.id,
        date: exp.date,
        label: `${(exp.description || 'Pedágio / Tag').trim()} (${formatBrDateShort(exp.date)})`,
        amount: roundCurrencyVal(Number(exp.cost) || 0),
      }));

    return { paymentChoices, paymentTollChoices, expenseTollChoices };
  };

  const resolveSelectedPromiseItems = (
    keys: string[],
    useCustomToll: boolean,
    customLabel: string,
    customAmt: number
  ): PaymentPromiseItem[] => {
    const { paymentChoices, paymentTollChoices, expenseTollChoices } = getPromiseCatalog();
    const keySet = new Set(keys);
    const items: PaymentPromiseItem[] = [];

    for (const c of paymentChoices) {
      if (keySet.has(c.key)) {
        items.push({
          id: c.key,
          kind: 'payment',
          label: c.label,
          date: c.date,
          amount: c.amount,
          sourceId: c.sourceId,
        });
      }
    }

    for (const c of paymentTollChoices) {
      if (keySet.has(c.key)) {
        items.push({
          id: c.key,
          kind: 'toll',
          label: c.label,
          date: c.date,
          amount: c.amount,
          sourceId: c.sourceId,
        });
      }
    }

    for (const c of expenseTollChoices) {
      if (keySet.has(c.key)) {
        items.push({
          id: c.key,
          kind: 'toll',
          label: c.label,
          date: c.date,
          amount: c.amount,
          sourceId: c.sourceId,
        });
      }
    }

    const safeCustomAmt = roundCurrencyVal(Number(customAmt) || 0);
    if (useCustomToll && safeCustomAmt > 0) {
      items.push({
        id: 'custom-toll',
        kind: 'toll',
        label: (customLabel || 'Pedágio / Tag Avulso').trim(),
        amount: safeCustomAmt,
      });
    }

    return items;
  };

  const buildPaymentPromiseWhatsAppMessage = (
    items: PaymentPromiseItem[],
    totalAmt: number,
    promisedDateIso: string,
    notesText?: string
  ): string => {
    const driverName = vehicle.driver || 'Locatário';
    const fullVehicle = `${vehicle.brand || ''} ${vehicle.model || ''}`.trim() || 'Veículo';
    const pixKey =
      (typeof window !== 'undefined' && window.localStorage
        ? localStorage.getItem('fleet_landlord_pix')
        : '') || '11953292570';

    const itemsLines =
      items.length > 0
        ? items.map((item) => `• ${item.label}: *${formatBRL(item.amount)}*`).join('\n')
        : '• Nenhum item selecionado';

    const notesBlock = notesText && notesText.trim() ? `\n📝 *Obs.:* ${notesText.trim()}` : '';
    const dateLabel = promisedDateIso ? formatBrDateShort(promisedDateIso) : 'a combinar';

    return (
      `🤝 *ACORDO / PROMESSA DE PAGAMENTO*\n\n` +
      `Olá, *${driverName}*! Tudo bem?\n` +
      `Deixamos registrado e firmado abaixo a nossa *promessa de pagamento* referente ao veículo *${fullVehicle}* (Placa: *${vehicle.plate}*):\n\n` +
      `📋 *Itens incluídos na conta:*\n` +
      `${itemsLines}\n\n` +
      `💰 *Valor Total Combinado:* *${formatBRL(totalAmt)}*\n` +
      `📅 *Data Combinada do Pagamento:* *${dateLabel}*\n` +
      `🔑 *Chave PIX:* ${pixKey}` +
      `${notesBlock}\n\n` +
      `Por favor, responda confirmando este combinado para firmarmos o acordo e envie o comprovante na data acertada. Agradeço pela parceria! 👍`
    );
  };

  const syncPromiseMessageIfNotEdited = (
    keys: string[],
    useCustomToll: boolean,
    customLabel: string,
    customAmt: number,
    promisedDateIso: string,
    notesText: string,
    forceUpdate: boolean = false
  ) => {
    if (!forceUpdate && isPromiseMsgEdited) return;
    const items = resolveSelectedPromiseItems(keys, useCustomToll, customLabel, customAmt);
    const total = roundCurrencyVal(items.reduce((acc, it) => acc + it.amount, 0));
    setPromiseMsgText(buildPaymentPromiseWhatsAppMessage(items, total, promisedDateIso, notesText));
  };

  const openPaymentPromisePanel = () => {
    const nextState = !showPaymentPromise;
    setShowPaymentPromise(nextState);
    setShowPaymentWhatsApp(false);
    setShowAddPayment(false);
    setShowMaintenanceWhatsApp(false);
    setShowScheduleVistoria(false);
    setShowAddVistoria(false);
    setIsRequestingNewVistoria(false);
    setSharingVistoria(null);

    if (nextState) {
      const { paymentChoices, paymentTollChoices } = getPromiseCatalog();
      const urgentPayments = paymentChoices.filter((c) => c.isOverdue || c.isDueToday);
      const initialPayments =
        urgentPayments.length > 0 ? urgentPayments : paymentChoices.slice(0, 1);
      const initialIds = new Set(initialPayments.map((c) => c.sourceId));
      const initialKeys = [
        ...initialPayments.map((c) => c.key),
        ...paymentTollChoices.filter((t) => initialIds.has(t.sourceId)).map((t) => t.key),
      ];
      const todayIso = getLocalTodayIso();
      let cleanDriverPhone = (vehicle.driverPhone || '').replace(/\D/g, '');
      if (cleanDriverPhone.startsWith('55') && cleanDriverPhone.length >= 12) {
        cleanDriverPhone = cleanDriverPhone.substring(2);
      }

      setSelectedPromiseKeys(initialKeys);
      setIncludeCustomPromiseToll(false);
      setCustomPromiseTollLabel('Pedágio / Tag Avulso');
      setCustomPromiseTollAmount(0);
      setPromiseTargetDate(todayIso);
      setPromisePhone(cleanDriverPhone);
      setPromiseNotes('');
      setPromiseError(null);
      setIsPromiseMsgEdited(false);

      const items = resolveSelectedPromiseItems(initialKeys, false, 'Pedágio / Tag Avulso', 0);
      const total = roundCurrencyVal(items.reduce((acc, it) => acc + it.amount, 0));
      setPromiseMsgText(buildPaymentPromiseWhatsAppMessage(items, total, todayIso, ''));
    }
  };

  const handleSavePaymentPromise = (sendWhatsApp: boolean) => {
    const items = resolveSelectedPromiseItems(
      selectedPromiseKeys,
      includeCustomPromiseToll,
      customPromiseTollLabel,
      customPromiseTollAmount
    );
    const totalAmount = roundCurrencyVal(items.reduce((acc, it) => acc + it.amount, 0));

    if (items.length === 0 || totalAmount <= 0) {
      setPromiseError('Selecione ao menos um pagamento ou pedágio com valor para entrar na conta.');
      return;
    }
    if (!promiseTargetDate) {
      setPromiseError('Informe a data combinada para o pagamento da promessa.');
      return;
    }

    let formattedPhone = promisePhone.replace(/\D/g, '');
    if (sendWhatsApp) {
      if (!formattedPhone) {
        setPromiseError('Informe o telefone (WhatsApp) do motorista para enviar o acordo.');
        return;
      }
      if (!formattedPhone.startsWith('55')) {
        formattedPhone = '55' + formattedPhone;
      }
    }

    const finalMsg =
      promiseMsgText.trim() ||
      buildPaymentPromiseWhatsAppMessage(items, totalAmount, promiseTargetDate, promiseNotes);

    const newAgreement: PaymentPromiseAgreement = {
      id: `prom-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      promisedDate: promiseTargetDate,
      createdAt: new Date().toISOString(),
      totalAmount,
      items,
      notes: promiseNotes.trim() || undefined,
      messageText: finalMsg,
      status: 'pending',
      sentAt: sendWhatsApp ? new Date().toISOString() : undefined,
      phone: formattedPhone || vehicle.driverPhone || undefined,
    };

    onUpdateVehicle({
      ...vehicle,
      paymentPromises: [newAgreement, ...(vehicle.paymentPromises || [])],
    });

    setPromiseError(null);
    setShowPaymentPromise(false);
    setPromiseSavedNotice(
      sendWhatsApp
        ? '✅ Promessa registrada e enviada ao motorista!'
        : '✅ Promessa de pagamento salva com sucesso!'
    );
    setTimeout(() => setPromiseSavedNotice(null), 3000);

    if (sendWhatsApp) {
      openWhatsAppUrl(formattedPhone, finalMsg);
    }
  };

  const handleTogglePromiseFulfilled = (promiseId: string) => {
    const updated = (vehicle.paymentPromises || []).map((prom) => {
      if (prom.id !== promiseId) return prom;
      const nextStatus: 'pending' | 'fulfilled' = prom.status === 'fulfilled' ? 'pending' : 'fulfilled';
      return {
        ...prom,
        status: nextStatus,
        fulfilledAt: nextStatus === 'fulfilled' ? new Date().toISOString() : undefined,
      };
    });
    onUpdateVehicle({
      ...vehicle,
      paymentPromises: updated,
    });
  };

  const handleDeletePaymentPromise = (promiseId: string) => {
    onUpdateVehicle({
      ...vehicle,
      paymentPromises: (vehicle.paymentPromises || []).filter((prom) => prom.id !== promiseId),
    });
  };

  const getPendingAndOverduePaymentsForReminder = (targetVehicle: Vehicle = vehicle) => {
    const todayIso = getLocalTodayIso();
    const pendingPayments = (targetVehicle.weeklyPayments || [])
      .filter((p) => !isWeeklyPaymentPaid(p) && !isWeeklyPaymentPreviousContract(p))
      .slice()
      .sort((a, b) => a.date.localeCompare(b.date));
    const overduePayments = pendingPayments.filter((p) => p.date < todayIso);
    return { todayIso, pendingPayments, overduePayments };
  };

  const computeReminderDaysLate = (dateIso: string, todayIso: string): number => {
    if (!dateIso || dateIso >= todayIso) return 1;
    const diffMs =
      new Date(todayIso + 'T12:00:00').getTime() - new Date(dateIso + 'T12:00:00').getTime();
    return Math.max(1, Math.round(diffMs / (1000 * 60 * 60 * 24)));
  };

  const getSelectedWhatsAppPayments = (ids: string[] = selectedWhatsAppPaymentIds): WeeklyPayment[] => {
    if (!ids || ids.length === 0) return [];
    const idSet = new Set(ids);
    return (vehicle.weeklyPayments || [])
      .filter((p) => idSet.has(p.id) && !isWeeklyPaymentPaid(p) && !isWeeklyPaymentPreviousContract(p))
      .slice()
      .sort((a, b) => a.date.localeCompare(b.date));
  };

  const buildPaymentWhatsAppMessage = (
    type: WhatsAppTemplateKey,
    weeklyBaseAmt: number,
    tollAmt: number,
    dueDate: string,
    moraPct: number = jurosMoraPercentage,
    dailyPct: number = jurosMoratoriosPercentage,
    daysLate: number = diasAtraso,
    selectedPaymentsOverride?: WeeklyPayment[]
  ): string => {
    const rawTpl = getWhatsAppTemplate(type);
    const safeBase = Math.max(0, Number(weeklyBaseAmt) || 0);
    const safeToll = Math.max(0, Number(tollAmt) || 0);
    const totalAmt = roundCurrencyVal(safeBase + safeToll);
    const targetDateForMonth = dueDate ? new Date(dueDate + 'T12:00:00') : new Date();
    const daysInMonth = new Date(targetDateForMonth.getFullYear(), targetDateForMonth.getMonth() + 1, 0).getDate();
    const jurosMora = totalAmt * (moraPct / 100);
    const jurosMoratorios = totalAmt * (dailyPct / 100 / daysInMonth) * daysLate;
    const calculatedJuros = type === 'atrasado_com_juros' ? jurosMora + jurosMoratorios : 0;

    let formatted = formatPaymentTemplateText(
      rawTpl,
      vehicle.driver || '',
      vehicle.brand || '',
      vehicle.model || '',
      vehicle.plate || '',
      totalAmt,
      dueDate,
      undefined,
      vehicle.id,
      calculatedJuros,
      daysLate,
      {
        templateKey: type,
        weeklyBaseAmount: safeBase,
        tollAmount: safeToll,
      }
    );

    const selectedPayments =
      selectedPaymentsOverride !== undefined
        ? selectedPaymentsOverride
        : getSelectedWhatsAppPayments();

    if (selectedPayments.length > 1) {
      const todayIso = getLocalTodayIso();
      const lines = selectedPayments.map((sp) => {
        const spBase = getWeeklyBaseFromPayment(sp, vehicle);
        const spToll = roundCurrencyVal(Number(sp.tollAmount) || 0);
        const statusLabel =
          sp.date < todayIso ? 'Vencida' : sp.date === todayIso ? 'Vence Hoje' : 'Em aberto';
        const tollPart = spToll > 0 ? ` + Pedágio ${formatBRL(spToll)}` : '';
        const residualPart = sp.isResidual ? ' [Residual]' : '';
        return `• ${formatBrDateShort(sp.date)} (${statusLabel}${residualPart}): ${formatBRL(spBase)}${tollPart}`;
      });
      const summaryBlock = `📋 *Parcelas selecionadas (${selectedPayments.length}):*\n${lines.join('\n')}`;
      const weeklyMarker = '💵 *Valor Semanal:*';
      const pixMarker = '🔑 *Chave PIX:*';
      const cutMarker = '(👉 *Caso a mensagem';
      if (formatted.includes(weeklyMarker)) {
        formatted = formatted.replace(weeklyMarker, `${summaryBlock}\n\n${weeklyMarker}`);
      } else if (formatted.includes(pixMarker)) {
        formatted = formatted.replace(pixMarker, `${summaryBlock}\n\n${pixMarker}`);
      } else if (formatted.includes(cutMarker)) {
        formatted = formatted.replace(cutMarker, `${summaryBlock}\n\n${cutMarker}`);
      } else {
        formatted = `${formatted.trimEnd()}\n\n${summaryBlock}`;
      }
    }

    return formatted;
  };

  const applySelectedWhatsAppPayments = (
    nextIds: string[],
    typeOverride?: WhatsAppTemplateKey
  ) => {
    const activeType = typeOverride ?? paymentWhatsAppType;
    setSelectedWhatsAppPaymentIds(nextIds);
    const selected = getSelectedWhatsAppPayments(nextIds);

    if (selected.length === 0) {
      setCustomPaymentMsgText(
        buildPaymentWhatsAppMessage(
          activeType,
          paymentWhatsAppAmount,
          paymentWhatsAppTollAmount,
          paymentWhatsAppDueDate,
          jurosMoraPercentage,
          jurosMoratoriosPercentage,
          diasAtraso,
          []
        )
      );
      return;
    }

    const { todayIso } = getPendingAndOverduePaymentsForReminder(vehicle);
    const sumBase = roundCurrencyVal(
      selected.reduce((acc, p) => acc + getWeeklyBaseFromPayment(p, vehicle), 0)
    );
    const sumToll = roundCurrencyVal(
      selected.reduce((acc, p) => acc + (Number(p.tollAmount) || 0), 0)
    );
    const firstDate = selected[0].date;
    const nextDaysLate = computeReminderDaysLate(firstDate, todayIso);

    setPaymentWhatsAppAmount(sumBase);
    setPaymentWhatsAppTollAmount(sumToll);
    setPaymentWhatsAppDueDate(firstDate);
    setDiasAtraso(nextDaysLate);

    setCustomPaymentMsgText(
      buildPaymentWhatsAppMessage(
        activeType,
        sumBase,
        sumToll,
        firstDate,
        jurosMoraPercentage,
        jurosMoratoriosPercentage,
        nextDaysLate,
        selected
      )
    );
  };

  const openPaymentWhatsAppPanel = (forceOpen?: boolean) => {
    const nextState = forceOpen !== undefined ? forceOpen : !showPaymentWhatsApp;
    setShowPaymentWhatsApp(nextState);
    setShowPaymentPromise(false);
    setShowAddPayment(false);
    setShowMaintenanceWhatsApp(false);
    setShowScheduleVistoria(false);
    setShowAddVistoria(false);
    setIsRequestingNewVistoria(false);
    setSharingVistoria(null);

    if (nextState) {
      const { todayIso, overduePayments } = getPendingAndOverduePaymentsForReminder(vehicle);
      const nextTarget = getNextTargetPendingPayment(vehicle);
      const initialTarget = nextTarget || overduePayments[0];
      if (initialTarget?.id) {
        const targetBaseAmt = getWeeklyBaseFromPayment(initialTarget, vehicle);
        const targetTollAmt = roundCurrencyVal(Number(initialTarget.tollAmount) || 0);
        const targetDueDate = initialTarget.date;
        const nextDaysLate = computeReminderDaysLate(targetDueDate, todayIso);

        setSelectedWhatsAppPaymentIds([initialTarget.id]);
        setPaymentWhatsAppAmount(targetBaseAmt);
        setPaymentWhatsAppTollAmount(targetTollAmt);
        setPaymentWhatsAppDueDate(targetDueDate);
        setDiasAtraso(nextDaysLate);
        setCustomPaymentMsgText(
          buildPaymentWhatsAppMessage(
            paymentWhatsAppType,
            targetBaseAmt,
            targetTollAmt,
            targetDueDate,
            jurosMoraPercentage,
            jurosMoratoriosPercentage,
            nextDaysLate,
            [initialTarget]
          )
        );
      } else {
        setSelectedWhatsAppPaymentIds([]);
        const fallbackBase = paymentWhatsAppAmount || vehicle.valorSemanal || vehicle.valorRecebido || 0;
        setPaymentWhatsAppAmount(fallbackBase);
        setCustomPaymentMsgText(
          buildPaymentWhatsAppMessage(
            paymentWhatsAppType,
            fallbackBase,
            paymentWhatsAppTollAmount,
            paymentWhatsAppDueDate,
            jurosMoraPercentage,
            jurosMoratoriosPercentage,
            diasAtraso,
            []
          )
        );
      }
    }
  };

  const findMatchingPendingPayment = (dueDate: string): WeeklyPayment | undefined => {
    const pendingList = (vehicle.weeklyPayments || []).filter(
      (p) => !isWeeklyPaymentPaid(p) && !isWeeklyPaymentPreviousContract(p)
    );
    if (selectedWhatsAppPaymentIds.length === 1) {
      const exactById = pendingList.find((p) => p.id === selectedWhatsAppPaymentIds[0]);
      if (exactById) return exactById;
    }
    if (dueDate) {
      const exact = pendingList.find((p) => p.date === dueDate || p.scheduledDate === dueDate);
      if (exact) return exact;
    }
    return getNextTargetPendingPayment(vehicle);
  };

  const syncWhatsAppValuesToPendingPayment = (
    baseAmt: number,
    tollAmt: number,
    dueDate: string,
    createIfMissing: boolean = false,
    sentMessage?: SentPaymentMessage,
    templateType?: WhatsAppTemplateKey
  ) => {
    const safeBase = Math.max(0, Number(baseAmt) || 0);
    const safeToll = Math.max(0, Number(tollAmt) || 0);
    const totalAmt = roundCurrencyVal(safeBase + safeToll);
    const existingList = vehicle.weeklyPayments || [];

    // Se várias parcelas estiverem selecionadas, apenas registra a mensagem enviada em cada parcela selecionada sem sobrescrever valores individuais
    if (selectedWhatsAppPaymentIds.length > 1 && sentMessage) {
      const selectedSet = new Set(selectedWhatsAppPaymentIds);
      const updatedList = existingList.map((p) =>
        selectedSet.has(p.id)
          ? { ...p, sentMessages: [...(p.sentMessages || []), sentMessage] }
          : p
      );
      onUpdateVehicle({
        ...vehicle,
        weeklyPayments: updatedList,
      });
      return true;
    }

    const matchingPending = findMatchingPendingPayment(dueDate);

    if (matchingPending) {
      const prevToll = Number(matchingPending.tollAmount) || 0;
      const prevBase = getWeeklyBaseFromPayment(matchingPending, vehicle);
      const amountsChanged =
        matchingPending.amount !== totalAmt ||
        prevToll !== safeToll ||
        prevBase !== safeBase;

      if (!amountsChanged && !sentMessage) {
        return false;
      }

      const updatedList = existingList.map((p) => {
        if (p.id !== matchingPending.id) return p;
        return {
          ...p,
          ...(amountsChanged
            ? {
                amount: totalAmt,
                weeklyBaseAmount: safeToll > 0 ? safeBase : undefined,
                tollAmount: safeToll > 0 ? safeToll : undefined,
                ...(safeBase !== prevBase ? { isManualAmount: true } : {}),
              }
            : {}),
          ...(sentMessage
            ? { sentMessages: [...(p.sentMessages || []), sentMessage] }
            : {}),
        };
      });
      onUpdateVehicle({
        ...vehicle,
        weeklyPayments: updatedList,
      });
      return true;
    }

    if (sentMessage) {
      const currentContractPayments = existingList.filter(
        (p) => !isWeeklyPaymentPreviousContract(p)
      );
      const exactDatePayment = dueDate
        ? currentContractPayments.find((p) => p.date === dueDate || p.scheduledDate === dueDate)
        : undefined;
      const fallbackPayment =
        exactDatePayment ||
        [...currentContractPayments].sort((a, b) => b.date.localeCompare(a.date))[0];

      if (fallbackPayment) {
        const updatedList = existingList.map((p) =>
          p.id === fallbackPayment.id
            ? {
                ...p,
                sentMessages: [...(p.sentMessages || []), sentMessage],
              }
            : p
        );
        onUpdateVehicle({
          ...vehicle,
          weeklyPayments: updatedList,
        });
        return true;
      }
    }

    const shouldCreate =
      (createIfMissing || (Boolean(sentMessage) && templateType !== 'renovacao')) &&
      totalAmt > 0 &&
      Boolean(dueDate);

    if (shouldCreate) {
      const newPending: WeeklyPayment = {
        id: `wp-toll-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`,
        date: dueDate,
        amount: totalAmt,
        weeklyBaseAmount: safeToll > 0 ? safeBase : undefined,
        tollAmount: safeToll > 0 ? safeToll : undefined,
        isPaid: false,
        isManualDate: true,
        isManualAmount: true,
        ...(sentMessage ? { sentMessages: [sentMessage] } : {}),
      };
      onUpdateVehicle({
        ...vehicle,
        weeklyPayments: [...existingList, newPending],
      });
      return true;
    }
    return false;
  };

  // State for Promise Payment Form
  const [showAddPromise, setShowAddPromise] = useState(false);
  const [newPromiseDate, setNewPromiseDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [newPromiseAmount, setNewPromiseAmount] = useState<number>(0);
  const [customPaymentMsgText, setCustomPaymentMsgText] = useState('');
  const [paymentTemplateSavedStatus, setPaymentTemplateSavedStatus] = useState<string | null>(null);

  // State for Batch / Multiple Promise Payments
  const [showBatchPromise, setShowBatchPromise] = useState(false);
  const [batchCount, setBatchCount] = useState<number | ''>(10);
  const [batchAmount, setBatchAmount] = useState<number>(100);
  const [batchFrequency, setBatchFrequency] = useState<'semanal' | 'quinzenal' | 'mensal'>('semanal');
  const [batchStartDate, setBatchStartDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [batchItems, setBatchItems] = useState<Array<{ id: string; date: string; amount: number }>>([]);
  const [showPromiseHistory, setShowPromiseHistory] = useState(false);

  // Payment / Promise confirmation calendar modal state
  const [paymentConfirmModal, setPaymentConfirmModal] = useState<{
    type: 'weekly' | 'promise';
    title: string;
    amount: number;
    promiseId?: string;
    paymentId?: string;
    initialDate?: string;
    dueDate?: string;
  } | null>(null);

  const handleConfirmPaymentWithDate = (selectedDate: string, receivedAmount?: number) => {
    if (!paymentConfirmModal) return;
    if (paymentConfirmModal.type === 'weekly') {
      const quickAmt = roundCurrencyVal(paymentConfirmModal.amount);
      if (quickAmt <= 0) {
        setPaymentConfirmModal(null);
        return;
      }
      const parts = selectedDate.split('-');
      const brDate = parts.length === 3 ? `${parts[2]}/${parts[1]}/${parts[0]}` : selectedDate;
      const nowLocal = new Date();
      const todayIsoLocal = `${nowLocal.getFullYear()}-${String(nowLocal.getMonth() + 1).padStart(2, '0')}-${String(nowLocal.getDate()).padStart(2, '0')}`;
      const paidAtStr = selectedDate === todayIsoLocal
        ? `${brDate} às ${nowLocal.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`
        : brDate;

      const existingList = vehicle.weeklyPayments || [];
      let targetPaymentId = paymentConfirmModal.paymentId;

      const selDateObj = new Date(selectedDate + 'T12:00:00');
      const selWeek = getWeekNumber(selDateObj);
      const selYear = selDateObj.getFullYear();

      if (!targetPaymentId) {
        // Sempre buscar o ÚLTIMO pagamento vigente (mais recente até a data selecionada) ou o da semana vigente
        const latestPendingUpToDate = existingList
          .filter((p) => !isWeeklyPaymentPaid(p) && !isWeeklyPaymentPreviousContract(p) && p.date <= selectedDate)
          .sort((a, b) => b.date.localeCompare(a.date))[0];
        const pendingSameWeek = existingList
          .filter((p) => {
            if (isWeeklyPaymentPaid(p) || isWeeklyPaymentPreviousContract(p)) return false;
            const d = new Date(p.date + 'T12:00:00');
            return d.getFullYear() === selYear && getWeekNumber(d) === selWeek;
          })
          .sort((a, b) => b.date.localeCompare(a.date))[0];
        targetPaymentId = latestPendingUpToDate?.id || pendingSameWeek?.id;
      }

      const targetOrig = targetPaymentId ? existingList.find((p) => p.id === targetPaymentId) : undefined;
      const origTotal = roundCurrencyVal(targetOrig ? (targetOrig.amount || quickAmt) : quickAmt);
      const safeReceived = receivedAmount !== undefined ? roundCurrencyVal(receivedAmount) : origTotal;
      const isPartialPayment = safeReceived > 0 && safeReceived < origTotal;
      const actualPaidAmt = isPartialPayment ? safeReceived : origTotal;
      const remainingAmt = isPartialPayment ? roundCurrencyVal(origTotal - actualPaidAmt) : 0;

      const origDueDate = targetOrig?.date || paymentConfirmModal.dueDate || selectedDate;
      const origScheduledDate = targetOrig?.scheduledDate || origDueDate;
      const targetAnchorDate = origScheduledDate;
      const targetAnchorObj = new Date(targetAnchorDate + 'T12:00:00');
      const targetAnchorWeek = !isNaN(targetAnchorObj.getTime()) ? getWeekNumber(targetAnchorObj) : selWeek;
      const targetAnchorYear = !isNaN(targetAnchorObj.getTime()) ? targetAnchorObj.getFullYear() : selYear;

      const origToll = targetOrig ? Math.max(0, roundCurrencyVal(Number(targetOrig.tollAmount) || 0)) : 0;
      const paidToll = isPartialPayment ? Math.min(origToll, actualPaidAmt) : origToll;
      const paidBase = roundCurrencyVal(actualPaidAmt - paidToll);
      const remToll = isPartialPayment ? roundCurrencyVal(origToll - paidToll) : 0;
      const remBase = isPartialPayment ? roundCurrencyVal(remainingAmt - remToll) : 0;

      const paidPaymentId = targetPaymentId || `wp-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`;

      const rawUpdated: WeeklyPayment[] = targetPaymentId
        ? existingList.map((p) => {
            if (p.id !== targetPaymentId) return p;
            if (!isPartialPayment) {
              return {
                ...p,
                isPaid: true,
                paidInPreviousContract: undefined,
                scheduledDate: p.scheduledDate || p.date,
                date: selectedDate,
                paidDate: selectedDate,
                paidAt: paidAtStr,
                amount: actualPaidAmt || p.amount,
              };
            }
            const nextPartial: WeeklyPayment = {
              ...p,
              isPaid: true,
              isPartial: true,
              originalAmount: p.residualOriginalAmount || p.originalAmount || origTotal,
              isManualAmount: true,
              paidInPreviousContract: undefined,
              scheduledDate: p.scheduledDate || p.date,
              date: selectedDate,
              paidDate: selectedDate,
              paidAt: paidAtStr,
              amount: actualPaidAmt,
            };
            if (paidToll > 0) {
              nextPartial.tollAmount = paidToll;
              nextPartial.weeklyBaseAmount = paidBase;
            } else {
              delete nextPartial.tollAmount;
              delete nextPartial.weeklyBaseAmount;
            }
            return nextPartial;
          })
        : [
            ...existingList,
            {
              id: paidPaymentId,
              date: selectedDate,
              scheduledDate: origScheduledDate,
              amount: actualPaidAmt,
              isPaid: true,
              paidDate: selectedDate,
              paidAt: paidAtStr,
              ...(isPartialPayment
                ? {
                    isPartial: true,
                    originalAmount: origTotal,
                    isManualAmount: true,
                  }
                : {}),
            },
          ];

      if (isPartialPayment && remainingAmt > 0) {
        const residualPayment: WeeklyPayment = {
          id: `wp-residual-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`,
          date: origDueDate,
          scheduledDate: origScheduledDate,
          amount: remainingAmt,
          ...(remToll > 0 ? { weeklyBaseAmount: remBase, tollAmount: remToll } : {}),
          isPaid: false,
          isManualAmount: true,
          isManualDate: true,
          isResidual: true,
          parentPaymentId: paidPaymentId,
          residualOriginalAmount: targetOrig?.residualOriginalAmount || origTotal,
          residualPaidAmount: roundCurrencyVal((targetOrig?.residualPaidAmount || 0) + actualPaidAmt),
          ...(targetOrig?.isProportional
            ? {
                isProportional: true,
                proportionalDays: targetOrig.proportionalDays,
                proportionalBaseDate: targetOrig.proportionalBaseDate,
              }
            : {}),
        };
        rawUpdated.push(residualPayment);
      }

      // Garantir que parcelas da mesma semana já cobertas hoje não fiquem duplicadas e retroativas virem "Pago (Contrato Anterior)"
      const updatedWeeklyPayments = rawUpdated.reduce<WeeklyPayment[]>((acc, p) => {
        if (p.id === paidPaymentId || p.isResidual || isWeeklyPaymentPaid(p) || isWeeklyPaymentPreviousContract(p)) {
          acc.push(p);
          return acc;
        }
        const isAuto = Boolean(p.id?.startsWith('wp-auto-'));
        const pDateObj = new Date(p.date + 'T12:00:00');
        const sameWeekAsPaid =
          !isNaN(pDateObj.getTime()) &&
          ((pDateObj.getFullYear() === selYear && getWeekNumber(pDateObj) === selWeek) ||
            (pDateObj.getFullYear() === targetAnchorYear && getWeekNumber(pDateObj) === targetAnchorWeek));
        if (isAuto && !p.isProportional && !p.isManualDate && sameWeekAsPaid) {
          return acc;
        }
        if (isAuto && p.date < (targetAnchorDate < selectedDate ? targetAnchorDate : selectedDate)) {
          acc.push({ ...p, isPaid: false, paidInPreviousContract: true });
          return acc;
        }
        acc.push(p);
        return acc;
      }, []);

      onUpdateVehicle({
        ...vehicle,
        weeklyPayments: updatedWeeklyPayments,
      });

      if (isPartialPayment) {
        const dueParts = origDueDate.split('-');
        const origDueBr = dueParts.length === 3 ? `${dueParts[2]}/${dueParts[1]}/${dueParts[0]}` : origDueDate;
        sendAppNotification(`💰 Pagamento Parcial Confirmado: ${vehicle.brand} (${vehicle.plate})`, {
          body: `Recebido R$ ${actualPaidAmt.toLocaleString('pt-BR', { minimumFractionDigits: 2 })} em ${brDate}. Nova cobrança residual de R$ ${remainingAmt.toLocaleString('pt-BR', { minimumFractionDigits: 2 })} gerada no vencimento ${origDueBr}.`,
          eventKey: 'payment_registered',
        });
      } else {
        sendAppNotification(`💰 Pagamento Semanal Confirmado: ${vehicle.brand} (${vehicle.plate})`, {
          body: `Pagamento de R$ ${actualPaidAmt.toLocaleString('pt-BR', { minimumFractionDigits: 2 })} confirmado para o dia ${brDate}!`,
          eventKey: 'payment_registered',
        });
      }
    } else if (paymentConfirmModal.type === 'promise') {
      const parts = selectedDate.split('-');
      const brDate = parts.length === 3 ? `${parts[2]}/${parts[1]}/${parts[0]}` : selectedDate;
      const now = new Date();
      const todayIsoLocal = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
      const paidAtStr = selectedDate === todayIsoLocal
        ? `${brDate} às ${now.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`
        : brDate;

      let found = false;
      let isPartialPromise = false;
      let paidPromiseAmt = 0;
      let remainingPromiseAmt = 0;
      let origPromiseDueDate = selectedDate;

      const updatedPromises: PromisePayment[] = [];
      (vehicle.promisePayments || []).forEach((p, idx) => {
        const isMatch = paymentConfirmModal.promiseId
          ? p.id === paymentConfirmModal.promiseId
          : (!p.isPaid && !found);
        if (isMatch) {
          found = true;
          const itemId = p.id || `prom-${idx}-${Date.now()}`;
          const origAmt = roundCurrencyVal(p.amount || paymentConfirmModal.amount || 0);
          const safeReceived = receivedAmount !== undefined ? roundCurrencyVal(receivedAmount) : origAmt;
          isPartialPromise = safeReceived > 0 && safeReceived < origAmt;
          paidPromiseAmt = isPartialPromise ? safeReceived : origAmt;
          remainingPromiseAmt = isPartialPromise ? roundCurrencyVal(origAmt - paidPromiseAmt) : 0;
          origPromiseDueDate = p.date || selectedDate;

          updatedPromises.push({
            ...p,
            id: itemId,
            amount: paidPromiseAmt,
            isPaid: true,
            paidAt: paidAtStr,
            paidDate: selectedDate,
            ...(isPartialPromise
              ? {
                  isPartial: true,
                  originalAmount: p.residualOriginalAmount || p.originalAmount || origAmt,
                }
              : {}),
          });

          if (isPartialPromise && remainingPromiseAmt > 0) {
            updatedPromises.push({
              id: `prom-res-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`,
              date: origPromiseDueDate,
              amount: remainingPromiseAmt,
              isPaid: false,
              isResidual: true,
              parentPromiseId: itemId,
              residualOriginalAmount: p.residualOriginalAmount || origAmt,
            });
          }
        } else {
          updatedPromises.push({
            ...p,
            id: p.id || `prom-${idx}-${Date.now()}`,
          });
        }
      });

      onUpdateVehicle({
        ...vehicle,
        promisePayments: updatedPromises,
      });

      if (isPartialPromise) {
        const dueParts = origPromiseDueDate.split('-');
        const origDueBr = dueParts.length === 3 ? `${dueParts[2]}/${dueParts[1]}/${dueParts[0]}` : origPromiseDueDate;
        sendAppNotification(`💰 Parcial de Caução Confirmada: ${vehicle.brand} (${vehicle.plate})`, {
          body: `Recebido R$ ${paidPromiseAmt.toLocaleString('pt-BR', { minimumFractionDigits: 2 })} em ${brDate}. Residual de R$ ${remainingPromiseAmt.toLocaleString('pt-BR', { minimumFractionDigits: 2 })} mantido no vencimento ${origDueBr}.`,
          eventKey: 'payment_registered',
        });
      } else {
        sendAppNotification(`💰 Promessa de Caução Confirmada: ${vehicle.brand} (${vehicle.plate})`, {
          body: `Parcela de R$ ${(paymentConfirmModal.amount || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })} da caução confirmada em ${brDate}!`,
          eventKey: 'payment_registered',
        });
      }
    }
    setPaymentConfirmModal(null);
  };

  const handleGenerateBatchItems = () => {
    const count = Math.max(1, Math.min(52, Number(batchCount) || 1));
    const amount = Number(batchAmount) || 0;
    const start = batchStartDate ? new Date(batchStartDate + 'T12:00:00') : new Date();
    const intervalDays = batchFrequency === 'quinzenal' ? 15 : batchFrequency === 'mensal' ? 30 : 7;
    
    const items: Array<{ id: string; date: string; amount: number }> = [];
    for (let i = 0; i < count; i++) {
      const d = new Date(start.getTime() + i * intervalDays * 24 * 60 * 60 * 1000);
      const dateStr = d.toISOString().split('T')[0];
      items.push({
        id: `batch-${Date.now()}-${i}-${Math.random().toString(36).substring(2, 6)}`,
        date: dateStr,
        amount: amount
      });
    }
    setBatchItems(items);
  };

  const handleSaveBatchPromises = () => {
    if (batchItems.length === 0) return;
    const newPromises: PromisePayment[] = batchItems.map(item => ({
      id: item.id || `prom-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      date: item.date || new Date().toISOString().split('T')[0],
      amount: Number(item.amount) || 0,
      isPaid: false
    }));

    onUpdateVehicle({
      ...vehicle,
      promisePayments: [...(vehicle.promisePayments || []), ...newPromises]
    });
    setBatchItems([]);
    setShowBatchPromise(false);
  };

  // Tire rotation & replacement reminder local form state (Tab 6: Pneus)
  const [tireRotIntervalKm, setTireRotIntervalKm] = useState<number>(vehicle.tireRotationIntervalKm || 10000);
  const [tireRotLastKm, setTireRotLastKm] = useState<number | ''>(
    vehicle.tireRotationLastKm !== undefined ? vehicle.tireRotationLastKm : ''
  );
  const [tireRotLastDate, setTireRotLastDate] = useState<string>(vehicle.tireRotationLastDate || '');
  const [tireRotNextKm, setTireRotNextKm] = useState<number | ''>(
    vehicle.tireRotationNextKm !== undefined ? vehicle.tireRotationNextKm : ''
  );
  const [tireRotNextDate, setTireRotNextDate] = useState<string>(vehicle.tireRotationNextDate || '');
  const [tireReplaceReminderDate, setTireReplaceReminderDate] = useState<string>(
    vehicle.tireReplacementReminderDate || ''
  );
  const [tirePushEnabled, setTirePushEnabled] = useState<boolean>(
    vehicle.tireRemindersPushEnabled !== false
  );
  const [tireRotSavedMsg, setTireRotSavedMsg] = useState<string | null>(null);

  useEffect(() => {
    setTireRotIntervalKm(vehicle.tireRotationIntervalKm || 10000);
    setTireRotLastKm(vehicle.tireRotationLastKm !== undefined ? vehicle.tireRotationLastKm : '');
    setTireRotLastDate(vehicle.tireRotationLastDate || '');
    setTireRotNextKm(vehicle.tireRotationNextKm !== undefined ? vehicle.tireRotationNextKm : '');
    setTireRotNextDate(vehicle.tireRotationNextDate || '');
    setTireReplaceReminderDate(vehicle.tireReplacementReminderDate || '');
    setTirePushEnabled(vehicle.tireRemindersPushEnabled !== false);
  }, [
    vehicle.id,
    vehicle.tireRotationIntervalKm,
    vehicle.tireRotationLastKm,
    vehicle.tireRotationLastDate,
    vehicle.tireRotationNextKm,
    vehicle.tireRotationNextDate,
    vehicle.tireReplacementReminderDate,
    vehicle.tireRemindersPushEnabled,
  ]);

  const handleSaveTireRotationAndReminders = async () => {
    if (tirePushEnabled) {
      await requestNotificationPermission();
    }
    const safeInterval = Math.max(1000, Number(tireRotIntervalKm) || 10000);
    const parsedLastKm = tireRotLastKm === '' ? undefined : Math.max(0, Number(tireRotLastKm) || 0);
    const parsedNextKm =
      tireRotNextKm !== ''
        ? Math.max(0, Number(tireRotNextKm) || 0)
        : parsedLastKm !== undefined
        ? parsedLastKm + safeInterval
        : undefined;

    onUpdateVehicle({
      ...vehicle,
      tireRotationIntervalKm: safeInterval,
      tireRotationLastKm: parsedLastKm,
      tireRotationLastDate: tireRotLastDate || undefined,
      tireRotationNextKm: parsedNextKm,
      tireRotationNextDate: tireRotNextDate || undefined,
      tireReplacementReminderDate: tireReplaceReminderDate || undefined,
      tireRemindersPushEnabled: tirePushEnabled,
    });
    setTireRotSavedMsg('✅ Rodízio e lembretes salvos com Push ativo!');
    setTimeout(() => setTireRotSavedMsg(null), 3000);
  };

  const handlePerformTireRotationNow = async () => {
    if (tirePushEnabled) {
      await requestNotificationPermission();
    }
    const baseVehicle: Vehicle = {
      ...vehicle,
      tireRotationIntervalKm: Math.max(1000, Number(tireRotIntervalKm) || 10000),
      tireRemindersPushEnabled: tirePushEnabled,
    };
    const rotated = buildRotatedVehicleTires(baseVehicle, vehicle.currentKm || 0, getLocalTodayIso());
    setTireRotLastKm(rotated.tireRotationLastKm ?? '');
    setTireRotLastDate(rotated.tireRotationLastDate || '');
    setTireRotNextKm(rotated.tireRotationNextKm ?? '');
    setTireRotNextDate('');
    onUpdateVehicle(rotated);
    setTireRotSavedMsg('✅ Rodízio registrado! Próximo rodízio atualizado automaticamente.');
    setTimeout(() => setTireRotSavedMsg(null), 3500);
  };

  // Dedicated Tire Edit Modal state & handlers
  const [editingTireModal, setEditingTireModal] = useState<{
    position: 'Frontal Esquerdo' | 'Frontal Direito' | 'Traseiro Esquerdo' | 'Traseiro Direito' | 'Estepe';
    brand: string;
    model: string;
    category: TireCategory;
    installedKm: number;
    expectedLifeKm: number;
    installedDate: string;
    twiMm: number | '';
    replacementReminderDate: string;
  } | null>(null);

  const handleOpenEditTire = (pos: TireState['position']) => {
    const existing = (vehicle.tires || []).find(t => t.position === pos);
    const cat = inferTireCategory(existing);
    setEditingTireModal({
      position: pos,
      brand: existing?.brand || 'Pirelli',
      model: existing?.model || '',
      category: cat,
      installedKm: existing?.installedKm !== undefined ? existing.installedKm : (vehicle.currentKm || 0),
      expectedLifeKm: existing?.expectedLifeKm || TIRE_CATEGORIES[cat].defaultKm,
      installedDate: existing?.installedDate || new Date().toISOString().split('T')[0],
      twiMm: existing?.twiMm !== undefined ? existing.twiMm : 6.0,
      replacementReminderDate: existing?.replacementReminderDate || '',
    });
  };

  const handleSaveTireModal = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!editingTireModal) return;

    if (editingTireModal.replacementReminderDate && vehicle.tireRemindersPushEnabled !== false) {
      await requestNotificationPermission();
    }

    const brand = editingTireModal.brand.trim() || 'Pirelli';
    const category = editingTireModal.category || 'intermediario';
    const installedKm = Number(editingTireModal.installedKm) || 0;
    const expectedLifeKm = Number(editingTireModal.expectedLifeKm) || TIRE_CATEGORIES[category].defaultKm;
    const twiMm = editingTireModal.twiMm === '' ? undefined : Number(editingTireModal.twiMm);
    const currentKm = vehicle.currentKm || 0;
    const drivenKm = Math.max(0, currentKm - installedKm);
    const lifeRemainingPct = Math.max(0, Math.min(100, Math.round(((expectedLifeKm - drivenKm) / expectedLifeKm) * 100)));

    let status: 'Good' | 'Warning' | 'Replace' = 'Good';
    if (drivenKm >= expectedLifeKm || lifeRemainingPct < 25 || (twiMm !== undefined && twiMm <= 2.0)) {
      status = 'Replace';
    } else if (lifeRemainingPct < 50 || (twiMm !== undefined && twiMm <= 3.5)) {
      status = 'Warning';
    }

    const existing = (vehicle.tires || []).find(t => t.position === editingTireModal.position);
    const updatedTire: TireState = {
      id: existing?.id || `tire-${editingTireModal.position.replace(/\s+/g, '-').toLowerCase()}-${Date.now()}`,
      position: editingTireModal.position,
      brand,
      model: editingTireModal.model.trim() || undefined,
      category,
      installedKm,
      expectedLifeKm,
      installedDate: editingTireModal.installedDate || undefined,
      twiMm,
      status,
      lastRotationKm: existing?.lastRotationKm,
      lastRotationDate: existing?.lastRotationDate,
      replacementReminderDate: editingTireModal.replacementReminderDate || undefined,
    };

    const nextTires = [
      ...(vehicle.tires || []).filter(t => t.position !== editingTireModal.position),
      updatedTire
    ];

    onUpdateVehicle({
      ...vehicle,
      tires: nextTires
    });

    setEditingTireModal(null);
  };

  // Maintenance WhatsApp Reminder State & Templates
  const [showMaintenanceWhatsApp, setShowMaintenanceWhatsApp] = useState(false);
  const [maintenanceWhatsAppType, setMaintenanceWhatsAppType] = useState<'proxima' | 'vencida' | 'agendada'>('proxima');
  const [maintenanceWhatsAppPhone, setMaintenanceWhatsAppPhone] = useState(() => vehicle.driverPhone || '');
  const [customMaintenanceMsgText, setCustomMaintenanceMsgText] = useState('');
  const [maintenanceTemplateSavedStatus, setMaintenanceTemplateSavedStatus] = useState<string | null>(null);

  const DEFAULT_MAINTENANCE_TEMPLATES = {
    proxima: `🚗 *LEMBRETE DE REVISÃO PREVENTIVA*\n\nOlá, *{driver}*! Tudo bem?\n\nPassando para lembrar que o veículo *{brand} {model}* (Placa: *{plate}*) está se aproximando da quilometragem recomendada para revisão preventiva.\n\n📊 *KM Atual:* {current_km} KM\n⚙️ *Próxima Revisão:* {next_km} KM\n\nPor favor, agende sua manutenção para garantirmos a segurança e a revisão em dia. Qualquer dúvida estamos à disposição!`,
    vencida: `🚨 *ALERTA: MANUTENÇÃO PREVENTIVA VENCIDA*\n\nOlá, *{driver}*.\n\nIdentificamos que o veículo *{brand} {model}* (Placa: *{plate}*) **ultrapassou** a quilometragem recomendada para revisão preventiva!\n\n📊 *KM Atual:* {current_km} KM\n⚠️ *KM Limite:* {next_km} KM\n\nPedimos a gentileza de entrar em contato conosco urgentemente para regularizarmos a manutenção do veículo.\n\nAgradecemos a atenção!`,
    agendada: `🔧 *AGENDAMENTO DE MANUTENÇÃO PREVENTIVA*\n\nOlá, *{driver}*! Tudo bem?\n\nLembramos que o veículo *{brand} {model}* (Placa: *{plate}*) possui manutenção preventiva agendada para a data *{maint_date}*.\n\nContamos com sua pontualidade para a realização dos serviços. Abraços!`
  };

  const formatMaintenanceTemplateText = (
    template: string,
    driverName: string,
    brand: string,
    model: string,
    plate: string,
    curKm: number,
    nextKm: number,
    maintDate: string
  ) => {
    let formattedDate = 'A definir';
    if (maintDate) {
      const parts = maintDate.split('-');
      if (parts.length === 3) {
        formattedDate = `${parts[2]}/${parts[1]}/${parts[0]}`;
      }
    }
    return template
      .replace(/\{driver\}/g, driverName || 'Locatário')
      .replace(/\{brand\}/g, brand || 'Veículo')
      .replace(/\{model\}/g, model || '')
      .replace(/\{plate\}/g, plate || '')
      .replace(/\{current_km\}/g, curKm ? curKm.toLocaleString('pt-BR') : '0')
      .replace(/\{next_km\}/g, nextKm ? nextKm.toLocaleString('pt-BR') : '0')
      .replace(/\{maint_date\}/g, formattedDate);
  };

  React.useEffect(() => {
    setPaymentWhatsAppPhone(vehicle.driverPhone || '');
    if (vehicle.valorSemanal) {
      setPaymentWhatsAppAmount(vehicle.valorSemanal);
    } else if (vehicle.valorRecebido) {
      setPaymentWhatsAppAmount(vehicle.valorRecebido);
    } else {
      setPaymentWhatsAppAmount(0);
    }
    const payments = vehicle.weeklyPayments || [];
    const todayIso = new Date().toISOString().split('T')[0];
    const pendingPayments = payments.filter(
      (p) => !isWeeklyPaymentPaid(p) && !isWeeklyPaymentPreviousContract(p)
    );
    const latestPendingUpToToday = pendingPayments
      .filter((p) => p.date <= todayIso)
      .sort((a, b) => b.date.localeCompare(a.date))[0];
    if (latestPendingUpToToday) {
      setPaymentWhatsAppDueDate(latestPendingUpToToday.date);
      setNewPaymentDate(latestPendingUpToToday.date);
      return;
    }
    const nextFuturePending = pendingPayments
      .filter((p) => p.date > todayIso)
      .sort((a, b) => a.date.localeCompare(b.date))[0];
    if (nextFuturePending) {
      setPaymentWhatsAppDueDate(nextFuturePending.date);
      setNewPaymentDate(nextFuturePending.date);
      return;
    }
    const pastOrToday = payments
      .filter((p) => isWeeklyPaymentPaid(p) && p.date <= todayIso)
      .sort((a, b) => b.date.localeCompare(a.date));
    if (pastOrToday.length > 0) {
      const nextDue = getNextWeekDate(pastOrToday[0].date);
      setPaymentWhatsAppDueDate(nextDue);
      setNewPaymentDate(nextDue);
    } else if (payments.length > 0) {
      const upcoming = [...payments].sort((a, b) => b.date.localeCompare(a.date));
      setPaymentWhatsAppDueDate(upcoming[0].date);
      setNewPaymentDate(upcoming[0].date);
    } else if (vehicle.startDate) {
      const nextDue = getNextWeekDate(vehicle.startDate);
      setPaymentWhatsAppDueDate(nextDue);
      setNewPaymentDate(nextDue);
    } else {
      setPaymentWhatsAppDueDate(todayIso);
      setNewPaymentDate(todayIso);
    }
  }, [vehicle.driver, vehicle.driverPhone, vehicle.valorSemanal, vehicle.valorRecebido, vehicle.startDate, vehicle.weeklyPayments, currentMonth, currentYear]);

  // Expense form state
  const [showAddExpense, setShowAddExpense] = useState(false);
  const [expenseType, setExpenseType] = useState<'eventual' | 'fixa'>('eventual');
  const [newExpenseDesc, setNewExpenseDesc] = useState('');
  const [newExpenseDate, setNewExpenseDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [newExpenseAmount, setNewExpenseAmount] = useState<number>(0);
  const [isExpenseParcelado, setIsExpenseParcelado] = useState<boolean>(false);
  const [expenseInstallments, setExpenseInstallments] = useState<number>(2);
  const [expenseInstallmentMode, setExpenseInstallmentMode] = useState<'total' | 'parcela'>('total');

  // Parcelas modal state for fixed expenses
  const [parcelasModalData, setParcelasModalData] = useState<{
    isOpen: boolean;
    key: 'financiamento' | 'seguro' | 'ipva' | 'manutencao' | 'custoExtra';
    title: string;
    pagas: number | '';
    totais: number | '';
  } | null>(null);

  const openParcelasModal = (
    key: 'financiamento' | 'seguro' | 'ipva' | 'manutencao' | 'custoExtra',
    title: string,
    pagasDefault?: number,
    totaisDefault?: number
  ) => {
    setParcelasModalData({
      isOpen: true,
      key,
      title,
      pagas: (pagasDefault !== undefined && pagasDefault !== null && pagasDefault > 0) ? pagasDefault : '',
      totais: (totaisDefault !== undefined && totaisDefault !== null && totaisDefault > 0) ? totaisDefault : '',
    });
  };

  const handleSaveParcelasModal = () => {
    if (!parcelasModalData) return;
    const { key, pagas, totais } = parcelasModalData;
    const numPagas = pagas === '' ? 0 : Number(pagas);
    const numTotais = totais === '' ? 0 : Number(totais);
    if (numTotais < 0 || numPagas < 0) {
      alert('Por favor, informe números válidos.');
      return;
    }
    if (numTotais === 0 && numPagas === 0) {
      handleRemoveParcelasModal();
      return;
    }
    onUpdateVehicle({
      ...vehicle,
      [`${key}ParcelasPagas`]: numPagas,
      [`${key}ParcelasTotais`]: numTotais,
    });
    setParcelasModalData(null);
  };

  const handleRemoveParcelasModal = () => {
    if (!parcelasModalData) return;
    const { key } = parcelasModalData;
    onUpdateVehicle({
      ...vehicle,
      [`${key}ParcelasPagas`]: undefined,
      [`${key}ParcelasTotais`]: undefined,
    });
    setParcelasModalData(null);
  };

  // Document manager state
  const [showAddDoc, setShowAddDoc] = useState(false);
  const [newDocName, setNewDocName] = useState('');
  const [newDocCategory, setNewDocCategory] = useState('Contrato');
  const [customCategoryName, setCustomCategoryName] = useState('');
  const [newDocDataUrl, setNewDocDataUrl] = useState('');
  const [newDocSize, setNewDocSize] = useState('');
  const [isDragging, setIsDragging] = useState(false);
  const [docCategoryFilter, setDocCategoryFilter] = useState('Todos');

  // Vistorias state
  const [showAddVistoria, setShowAddVistoria] = useState(false);
  const [showScheduleVistoria, setShowScheduleVistoria] = useState(false);
  const [scheduleDateInput, setScheduleDateInput] = useState<string>(() => vehicle.nextVistoriaDate || new Date().toISOString().split('T')[0]);
  const [scheduleFeedback, setScheduleFeedback] = useState<string | null>(null);
  const [expandedVistoriaId, setExpandedVistoriaId] = useState<string | null>(null);
  const [newVistoriaType, setNewVistoriaType] = useState<'entrega' | 'periódica' | 'devolução'>('devolução');
  const [newVistoriaDate, setNewVistoriaDate] = useState(() => new Date().toISOString().split('T')[0]);
  
  const [newVistoriaChecklist, setNewVistoriaChecklist] = useState<Record<string, boolean>>(() => {
    const initial: Record<string, boolean> = {};
    const items = getChecklistForVistoriaType('devolução', checklistConfig);
    items.forEach(item => {
      initial[item] = true;
    });
    return initial;
  });

  const [newVistoriaPhotos, setNewVistoriaPhotos] = useState<string[]>([]);
  const [newVistoriaNotes, setNewVistoriaNotes] = useState('');
  const [newVistoriaKm, setNewVistoriaKm] = useState<number | string>(() => vehicle.currentKm || vehicle.preventiveMaintCurrentKm || '');
  const [isDraggingPhoto, setIsDraggingPhoto] = useState(false);

  // Live timer ticker for countdowns
  const [now, setNow] = useState<Date>(new Date());
  React.useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  // WhatsApp share states
  const [sharingDoc, setSharingDoc] = useState<any | null>(null);
  const [whatsappPhone, setWhatsappPhone] = useState<string>('');
  const [customMsgText, setCustomMsgText] = useState<string>('');
  const [previewDoc, setPreviewDoc] = useState<any | null>(null);
  const [previewEnlargedPhoto, setPreviewEnlargedPhoto] = useState<{ photos: string[]; index: number; title: string } | null>(null);

  // Swipe gesture support for photo gallery
  const touchStartX = useRef<number | null>(null);
  const touchStartY = useRef<number | null>(null);
  const mouseStartX = useRef<number | null>(null);

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0].clientX;
    touchStartY.current = e.touches[0].clientY;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX.current === null || touchStartY.current === null) return;
    if (!previewEnlargedPhoto || previewEnlargedPhoto.photos.length <= 1) return;
    const touchEndX = e.changedTouches[0].clientX;
    const touchEndY = e.changedTouches[0].clientY;
    const diffX = touchStartX.current - touchEndX;
    const diffY = touchStartY.current - touchEndY;
    touchStartX.current = null;
    touchStartY.current = null;
    if (Math.abs(diffX) > Math.abs(diffY) && Math.abs(diffX) > 25) {
      if (diffX > 0) {
        // Swiped left -> next photo
        setPreviewEnlargedPhoto(prev => prev ? { 
          ...prev, 
          index: (prev.index + 1) % prev.photos.length,
          title: `Foto ${((prev.index + 1) % prev.photos.length) + 1} de ${prev.photos.length}`
        } : null);
      } else {
        // Swiped right -> prev photo
        setPreviewEnlargedPhoto(prev => prev ? { 
          ...prev, 
          index: (prev.index - 1 + prev.photos.length) % prev.photos.length,
          title: `Foto ${((prev.index - 1 + prev.photos.length) % prev.photos.length) + 1} de ${prev.photos.length}`
        } : null);
      }
    }
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    mouseStartX.current = e.clientX;
  };

  const handleMouseUp = (e: React.MouseEvent) => {
    if (mouseStartX.current === null) return;
    if (!previewEnlargedPhoto || previewEnlargedPhoto.photos.length <= 1) return;
    const diffX = mouseStartX.current - e.clientX;
    mouseStartX.current = null;
    if (Math.abs(diffX) > 30) {
      if (diffX > 0) {
        setPreviewEnlargedPhoto(prev => prev ? { 
          ...prev, 
          index: (prev.index + 1) % prev.photos.length,
          title: `Foto ${((prev.index + 1) % prev.photos.length) + 1} de ${prev.photos.length}`
        } : null);
      } else {
        setPreviewEnlargedPhoto(prev => prev ? { 
          ...prev, 
          index: (prev.index - 1 + prev.photos.length) % prev.photos.length,
          title: `Foto ${((prev.index - 1 + prev.photos.length) % prev.photos.length) + 1} de ${prev.photos.length}`
        } : null);
      }
    }
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!previewEnlargedPhoto) return;
      if (e.key === 'ArrowRight' && previewEnlargedPhoto.photos.length > 1) {
        setPreviewEnlargedPhoto(prev => prev ? { 
          ...prev, 
          index: (prev.index + 1) % previewEnlargedPhoto.photos.length,
          title: `Foto ${((prev.index + 1) % previewEnlargedPhoto.photos.length) + 1} de ${previewEnlargedPhoto.photos.length}`
        } : null);
      } else if (e.key === 'ArrowLeft' && previewEnlargedPhoto.photos.length > 1) {
        setPreviewEnlargedPhoto(prev => prev ? { 
          ...prev, 
          index: (prev.index - 1 + previewEnlargedPhoto.photos.length) % previewEnlargedPhoto.photos.length,
          title: `Foto ${((prev.index - 1 + previewEnlargedPhoto.photos.length) % previewEnlargedPhoto.photos.length) + 1} de ${previewEnlargedPhoto.photos.length}`
        } : null);
      } else if (e.key === 'Escape') {
        setPreviewEnlargedPhoto(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [previewEnlargedPhoto]);

  // WhatsApp share Vistoria states
  const [sharingVistoria, setSharingVistoria] = useState<Vistoria | null>(null);
  const [isRequestingNewVistoria, setIsRequestingNewVistoria] = useState<boolean>(false);
  const [requestVistoriaType, setRequestVistoriaType] = useState<'entrega' | 'periódica' | 'devolução'>('periódica');
  const [vistoriaRequestToken, setVistoriaRequestToken] = useState<string>(() => Date.now().toString(36));
  const [whatsappVistoriaPhone, setWhatsappVistoriaPhone] = useState<string>('');
  const [customVistoriaMsgText, setCustomVistoriaMsgText] = useState<string>('');
  const [vistoriaReturnLink, setVistoriaReturnLink] = useState<string>(() => {
    const validUrl = getPublicWebBaseUrl();
    try {
      localStorage.removeItem('fleet_vistoria_request_template');
      localStorage.removeItem('fleet_vistoria_share_template');
      localStorage.removeItem('fleet_vistoria_return_link');
    } catch (e) {}
    return validUrl;
  });

  useEffect(() => {
    const fixed = getPublicWebBaseUrl();
    if (vistoriaReturnLink !== fixed) {
      setVistoriaReturnLink(fixed);
    }
  }, [vehicle.id, vehicle.plate]);

  const availableChecklistItems = getChecklistForVistoriaType(newVistoriaType, checklistConfig);

  const [selectedRequestItems, setSelectedRequestItems] = useState<string[]>(() => {
    return getChecklistForVistoriaType(requestVistoriaType, checklistConfig);
  });

  useEffect(() => {
    const targetItems = getChecklistForVistoriaType(requestVistoriaType, checklistConfig);
    setSelectedRequestItems(targetItems);
  }, [checklistConfig, requestVistoriaType]);

  const [templateSavedStatus, setTemplateSavedStatus] = useState<string | null>(null);

  const formatTemplateText = (
    templateText: string,
    isShare: boolean,
    v: Vistoria | null,
    reqType?: string,
    itemsParam?: string[],
    tokenOverride?: string
  ) => {
    let text = templateText;
    
    // Safety check: if templateText doesn't have essential placeholders or contains an existing URL, fallback to pristine DEFAULT
    if (!isShare) {
      if (!text.includes('{placa}') || !text.includes('{itens_inspecao}') || !text.includes('{link_retorno}') || text.includes('http://') || text.includes('https://')) {
        text = DEFAULT_REQUEST_TEMPLATE;
      }
    } else if (isShare && (!text.includes('{placa}') || !text.includes('{checklist}') || !text.includes('{link_retorno}'))) {
      text = DEFAULT_SHARE_TEMPLATE;
    }

    const typeToUse = reqType || requestVistoriaType || 'periódica';
    const tokenToUse = tokenOverride || vistoriaRequestToken;
    
    const veiculoStr = `${vehicle.brand} ${vehicle.model}`;
    const plateStr = vehicle.plate;
    const driverStr = vehicle.driver || (isShare ? 'Não definido' : 'Locatário');
    
    const itemsToUse = itemsParam !== undefined ? itemsParam : selectedRequestItems;

    const safeBaseLink = (vistoriaReturnLink && !vistoriaReturnLink.includes('localhost') && !vistoriaReturnLink.includes('127.0.0.1'))
      ? vistoriaReturnLink
      : getPublicWebBaseUrl();
    const safeBaseClean = safeBaseLink.replace(/\/upload-receipt\/?$/, '').replace(/\/+$/, '');
    
    const itemsQueryParam = itemsToUse && itemsToUse.length > 0
      ? `&items=${encodeURIComponent(itemsToUse.join(','))}`
      : '';

    const url = new URL(safeBaseClean);
    url.searchParams.set('mode', 'vistoria_retorno');
    url.searchParams.set('vehicleId', vehicle.id);
    url.searchParams.set('placa', vehicle.plate);
    url.searchParams.set('brand', vehicle.brand);
    url.searchParams.set('model', vehicle.model);
    url.searchParams.set('driver', vehicle.driver || '');
    url.searchParams.set('type', typeToUse);
    url.searchParams.set('deadline', vehicle.nextVistoriaDate || '');
    url.searchParams.set('reqId', tokenToUse);
    if (itemsToUse && itemsToUse.length > 0) {
      url.searchParams.set('items', itemsToUse.join(','));
    }
    const returnUrlWithPlaca = url.toString();

    text = text.replace(/\{veiculo\}/g, veiculoStr);
    text = text.replace(/\{placa\}/g, plateStr);
    text = text.replace(/\{locatario\}/g, driverStr);
    text = text.replace(/\{tipo\}/g, typeToUse);
    text = text.replace(/\{link_retorno\}/g, returnUrlWithPlaca);
    
    if (isShare && v) {
      const checklistText = Object.entries(v.checklist || {})
        .filter(([_, isOk]) => Boolean(isOk))
        .map(([label]) => `✅ ${label}`)
        .join('\n') || 'Nenhum item marcado';
      
      const formattedDate = new Date(v.date + 'T12:00:00').toLocaleDateString('pt-BR');
      const notesText = v.notes || 'Nenhuma';
      
      text = text.replace(/\{checklist\}/g, checklistText);
      text = text.replace(/\{data\}/g, formattedDate);
      text = text.replace(/\{observacoes\}/g, notesText);
    }
    
    if (!isShare) {
      const deadlineStr = vehicle.nextVistoriaDate 
        ? `📅 *Realizar até a data:* ${new Date(vehicle.nextVistoriaDate + 'T12:00:00').toLocaleDateString('pt-BR')}`
        : '';
      text = text.replace(/\{prazo\}/g, deadlineStr ? `\n⚠️ *Atenção:* ${deadlineStr}\n` : '');

      const itemsListFormatted = (itemsToUse && itemsToUse.length > 0)
        ? itemsToUse.map(item => `- ${item}`).join('\n')
        : '- (Nenhum item específico marcado)';

      text = text.replace(/\{itens_inspecao\}/g, itemsListFormatted);
    }

    if (!text.includes(returnUrlWithPlaca)) {
      // Remove any old appended URLs before adding current vehicle's returnUrlWithPlaca
      text = text.replace(/🔗\s*https?:\/\/[^\s]+/gi, '').trim();
      text += `\n\n(👉 *Caso a mensagem esteja cortada, clique em "LER MAIS" para que o link esteja todo disponível*)\n🔗 *Link de Acesso / Retorno:*\n${returnUrlWithPlaca}`;
    }

    return text;
  };

  const saveTemplateFromText = (text: string, isShare: boolean) => {
    // Disable saving evaluated text into localStorage to prevent cross-vehicle contamination
    try {
      localStorage.removeItem('fleet_vistoria_request_template');
      localStorage.removeItem('fleet_vistoria_share_template');
    } catch (e) {}
  };

  const handleToggleRequestItem = (item: string) => {
    const nextSelected = selectedRequestItems.includes(item)
      ? selectedRequestItems.filter(i => i !== item)
      : [...selectedRequestItems, item];
    
    setSelectedRequestItems(nextSelected);
    const formatted = formatTemplateText(DEFAULT_REQUEST_TEMPLATE, false, null, requestVistoriaType, nextSelected);
    setCustomVistoriaMsgText(formatted);
  };

  const handleSelectAllRequestItems = () => {
    setSelectedRequestItems([...availableChecklistItems]);
    const formatted = formatTemplateText(DEFAULT_REQUEST_TEMPLATE, false, null, requestVistoriaType, availableChecklistItems);
    setCustomVistoriaMsgText(formatted);
  };

  const handleDeselectAllRequestItems = () => {
    setSelectedRequestItems([]);
    const formatted = formatTemplateText(DEFAULT_REQUEST_TEMPLATE, false, null, requestVistoriaType, []);
    setCustomVistoriaMsgText(formatted);
  };

  // Formatter for Currency
  const formatBRL = (value: number) => {
    return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value);
  };

  // Helper to parse installment info from description like "(1/12)" or "1/12"
  const parseInstallmentInfo = (description: string) => {
    if (!description) return null;
    const match = description.match(/\(\s*(\d+)\s*[\/]\s*(\d+)\s*\)/) || description.match(/\b(\d+)\s*[\/]\s*(\d+)\b/);
    if (match) {
      const pagas = parseInt(match[1], 10);
      const total = parseInt(match[2], 10);
      if (!isNaN(pagas) && !isNaN(total) && total >= pagas && total > 0) {
        const faltam = total - pagas;
        return { pagas, total, faltam };
      }
    }
    return null;
  };

  // Helper to check if a date string belongs to selected month and year
  const isCurrentMonth = (dateStr: string) => {
    if (!dateStr) return false;
    const parts = dateStr.split('-');
    if (parts.length === 3) {
      const y = parseInt(parts[0], 10);
      const m = parseInt(parts[1], 10) - 1;
      return m === currentMonth && y === currentYear;
    }
    return false;
  };

  // Sum up PAID weekly payments for the current month
  const paidWeeklyPaymentsInCurrentMonth = (vehicle.weeklyPayments || [])
    .filter((wp) => isCurrentMonth(wp.date) && isWeeklyPaymentPaid(wp));

  // Financial fields
  // Always sum revenue accurately across active AND closed contracts in the selected month (for profit & expense calculations)
  const hasWeeklyPaymentsInCurrentMonth = paidWeeklyPaymentsInCurrentMonth.length > 0;
  const archivedRevenueInCurrentMonth = !monthResolution.isPastMonth
    ? getVehicleArchivedRevenueForMonth(liveVehicle, currentMonth, currentYear, finalizedContracts)
    : 0;

  const valorRecebido = getVehicleRevenueForMonth(liveVehicle, currentMonth, currentYear, finalizedContracts);

  const financiamento = vehicle.financiamento || 0;
  const seguro = vehicle.seguro || 0;
  const ipva = vehicle.ipva || 0;
  const manutencaoPreventiva = vehicle.manutencaoPreventiva || 0;
  const custoExtra = vehicle.custoExtra || 0;
  const custoExtraLabel = vehicle.custoExtraLabel || 'Outros Custos';

  const totalDespesasFixas = financiamento + seguro + ipva + manutencaoPreventiva;
  
  // Eventual expenses total (sum of expense logs in current month)
  const totalDespesasEventuais = vehicleExpenses
    .filter((e) => isCurrentMonth(e.date))
    .reduce((sum, e) => sum + e.cost, 0);

  const vehicleMaintenancesInCurrentMonth = maintenanceLogs
    .filter((log) => log.vehicleId === vehicle.id && isCurrentMonth(log.date));

  const totalMaintenanceInCurrentMonth = vehicleMaintenancesInCurrentMonth
    .reduce((sum, log) => sum + (log.cost || 0), 0);

  // Revision countdown logic (when 3 days or less remaining)
  const getRevisionCountdown = () => {
    if (!vehicle.preventiveMaintDate) return null;
    const target = new Date(vehicle.preventiveMaintDate + 'T00:00:00');
    const diffMs = target.getTime() - now.getTime();
    const totalSeconds = Math.floor(diffMs / 1000);

    const todayAtMidnight = new Date(now);
    todayAtMidnight.setHours(0, 0, 0, 0);
    const diffDays = Math.ceil((target.getTime() - todayAtMidnight.getTime()) / (1000 * 60 * 60 * 24));

    if (totalSeconds < 0) {
      const absSec = Math.abs(totalSeconds);
      const daysOverdue = Math.floor(absSec / (3600 * 24));
      return {
        days: diffDays,
        isOverdue: true,
        isWithin3Days: true,
        text: daysOverdue === 0 ? 'VENCE HOJE' : `VENCIDA HÁ ${daysOverdue}d`
      };
    }

    const days = Math.floor(totalSeconds / (3600 * 24));
    const hours = Math.floor((totalSeconds % (3600 * 24)) / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;

    const pad = (n: number) => String(n).padStart(2, '0');

    return {
      days: diffDays,
      isOverdue: false,
      isWithin3Days: diffDays <= 3,
      text: days > 0 
        ? `${days}d ${pad(hours)}h ${pad(minutes)}m ${pad(seconds)}s`
        : `${pad(hours)}h ${pad(minutes)}m ${pad(seconds)}s`
    };
  };

  const revCountdown = getRevisionCountdown();

  const vehicleVistorias = vistorias.filter(v => 
    v.vehicleId === vehicle.id || 
    (v.vehiclePlate && v.vehiclePlate.replace(/[^A-Z0-9]/gi, '').toUpperCase() === vehicle.plate.replace(/[^A-Z0-9]/gi, '').toUpperCase())
  );
  const hasCompletedVistoria = vehicleVistorias.length > 0 || (vehicle.documents || []).some((d) => d.category === 'Vistoria');

  // Derived documents filtered list
  const filteredDocs = (vehicle.documents || []).filter((doc) => {
    if (docCategoryFilter === 'Todos') return true;
    if (docCategoryFilter === 'Outros') {
      return doc.category === 'Outros' || !['Contrato', 'CRLV', 'Vistoria', 'Comprovante'].includes(doc.category);
    }
    return doc.category === docCategoryFilter;
  });

  // Total received from PAID weekly payments for the current month
  const totalWeeklyReceived = (vehicle.weeklyPayments || [])
    .filter((wp) => isCurrentMonth(wp.date) && isWeeklyPaymentPaid(wp))
    .reduce((sum, wp) => sum + wp.amount, 0);

  // Total despesas (Fixas + Custo Extra + Eventuais + Manutenções do Mês)
  const totalDespesas = totalDespesasFixas + custoExtra + totalDespesasEventuais + totalMaintenanceInCurrentMonth;

  // Calculation of surplus:
  // "depois abate o valor recebido pra saber quanto sobra"
  const sobra = valorRecebido - totalDespesas;

  // Handle inline updates
  const handleUpdateField = (field: keyof Vehicle, val: any) => {
    if (field === 'preventiveMaintCurrentKm') {
      const numVal = Number(val) || 0;
      onUpdateVehicle({
        ...vehicle,
        preventiveMaintCurrentKm: numVal,
        currentKm: numVal
      });
      return;
    }
    if (field === 'currentKm') {
      const numVal = Number(val) || 0;
      onUpdateVehicle({
        ...vehicle,
        currentKm: numVal,
        preventiveMaintCurrentKm: numVal
      });
      return;
    }
    if (
      field === 'valorSemanal' ||
      field === 'paymentDayOfWeek' ||
      field === 'dueDay' ||
      field === 'startDate' ||
      field === 'endDate'
    ) {
      const updated = syncVehiclePaymentsOnCadastroChange(
        {
          ...vehicle,
          [field]: val,
        },
        currentMonth,
        currentYear,
        {
          previousPaymentDayOfWeek:
            field === 'paymentDayOfWeek' || field === 'dueDay'
              ? resolveVehiclePaymentDayOfWeek(vehicle)
              : undefined,
        }
      );
      onUpdateVehicle(updated);
      return;
    }
    onUpdateVehicle({
      ...vehicle,
      [field]: val,
    });
  };

  // Weekly payment operations
  const handleAddPayment = () => {
    const totalAmount = roundCurrencyVal((Number(newPaymentAmount) || 0) + (Number(newPaymentTollAmount) || 0));
    if (!newPaymentDate || totalAmount <= 0) return;
    const safeToll = Math.max(0, Number(newPaymentTollAmount) || 0);
    const safeBase = Math.max(0, Number(newPaymentAmount) || 0);
    const newPayment: WeeklyPayment = {
      id: `wp-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`,
      date: newPaymentDate,
      amount: totalAmount,
      ...(safeToll > 0 ? { weeklyBaseAmount: safeBase, tollAmount: safeToll } : {}),
      isPaid: true,
      paidDate: newPaymentDate,
    };
    const currentPayments = vehicle.weeklyPayments || [];
    onUpdateVehicle({
      ...vehicle,
      weeklyPayments: [...currentPayments, newPayment],
    });

    sendAppNotification(`💰 Pagamento Registrado: ${vehicle.brand} (${vehicle.plate})`, {
      body:
        safeToll > 0
          ? `Semanal R$ ${safeBase.toLocaleString('pt-BR', { minimumFractionDigits: 2 })} + Pedágio/Tag R$ ${safeToll.toLocaleString('pt-BR', { minimumFractionDigits: 2 })} (Total R$ ${totalAmount.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}) registrado para ${vehicle.driver || 'motorista'}.`
          : `Aluguel semanal de R$ ${totalAmount.toLocaleString('pt-BR', { minimumFractionDigits: 2 })} registrado para ${vehicle.driver || 'motorista'}.`,
      eventKey: 'payment_registered',
    });

    const selectedMonthKey = `${currentYear}-${String(currentMonth + 1).padStart(2, '0')}`;
    const newPayMonthKey = typeof newPaymentDate === 'string' && newPaymentDate.length >= 7 ? newPaymentDate.slice(0, 7) : '';
    if (newPayMonthKey && newPayMonthKey > selectedMonthKey) {
      setShowFuturePayments(true);
    } else if (!isCurrentMonth(newPaymentDate)) {
      setShowArchivedPayments(true);
    }

    setNewPaymentAmount(0);
    setNewPaymentTollAmount(0);
    setShowAddPayment(false);
  };

  const handleApproveReceipt = (receipt: { id: string; date: string; amount?: number; photoUrl: string; notes?: string; driverName?: string }) => {
    const amountToUse = receipt.amount || vehicle.valorSemanal || 0;
    const payDate = receipt.date || new Date().toISOString().split('T')[0];
    const newPayment: WeeklyPayment = {
      id: `pay-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`,
      date: payDate,
      amount: amountToUse,
      isPaid: true,
      paidDate: payDate,
    };
    const newDoc = {
      id: `doc-receipt-${Date.now()}`,
      name: `Comprovante Pix - ${new Date(receipt.date + 'T12:00:00').toLocaleDateString('pt-BR')} (R$ ${amountToUse.toLocaleString('pt-BR', {minimumFractionDigits: 2})})`,
      category: 'Comprovante de Pagamento',
      uploadDate: receipt.date,
      fileSize: 'Comprovante Digital',
      fileType: 'image',
      contentUrl: receipt.photoUrl
    };

    const updatedPayments = [...(vehicle.weeklyPayments || []), newPayment];
    const updatedDocs = [newDoc, ...(vehicle.documents || [])];
    const updatedPending = (vehicle.pendingReceipts || []).filter(r => r.id !== receipt.id);
    const updatedValorRecebido = vehicle.valorRecebido + amountToUse;

    onUpdateVehicle({
      ...vehicle,
      weeklyPayments: updatedPayments,
      documents: updatedDocs,
      pendingReceipts: updatedPending,
      valorRecebido: updatedValorRecebido
    });

    sendAppNotification(`✅ Comprovante Aprovado: ${vehicle.brand} (${vehicle.plate})`, {
      body: `Pagamento de R$ ${amountToUse.toLocaleString('pt-BR', { minimumFractionDigits: 2 })} aprovado e anexado aos documentos.`,
      eventKey: 'receipt_approved',
    });
  };

  const handleDeletePayment = (id: string) => {
    const currentPayments = vehicle.weeklyPayments || [];
    onUpdateVehicle({
      ...vehicle,
      weeklyPayments: currentPayments.filter((p) => p.id !== id),
    });
  };

  const handleEditPayment = (paymentId: string, newAmount: number) => {
    const currentPayments = vehicle.weeklyPayments || [];
    const updatedPayments = currentPayments.map((p) => {
      if (p.id !== paymentId) return p;
      const existingToll = Number(p.tollAmount) || 0;
      const updatedBase = existingToll > 0 ? Math.max(0, roundCurrencyVal(newAmount - existingToll)) : undefined;
      return {
        ...p,
        amount: newAmount,
        ...(existingToll > 0 ? { weeklyBaseAmount: updatedBase } : {}),
        isManualAmount: true,
        isProportional: undefined,
        proportionalDays: undefined,
        proportionalBaseDate: undefined,
      };
    });
    const updatedVehicle: Vehicle = {
      ...vehicle,
      weeklyPayments: updatedPayments,
    };
    const nextTarget = getNextTargetPendingPayment(updatedVehicle);
    if (nextTarget) {
      setPaymentWhatsAppAmount(getWeeklyBaseFromPayment(nextTarget, updatedVehicle));
      setPaymentWhatsAppTollAmount(Number(nextTarget.tollAmount) || 0);
      setPaymentWhatsAppDueDate(nextTarget.date);
    }
    onUpdateVehicle(updatedVehicle);
  };

  const handleEditPaymentToll = (paymentId: string, newTollAmount: number) => {
    const safeToll = Math.max(0, roundCurrencyVal(newTollAmount));
    const currentPayments = vehicle.weeklyPayments || [];
    const updatedPayments = currentPayments.map((p) => {
      if (p.id !== paymentId) return p;
      const baseAmt = getWeeklyBaseFromPayment(p, vehicle);
      const newTotal = roundCurrencyVal(baseAmt + safeToll);
      return {
        ...p,
        amount: newTotal,
        weeklyBaseAmount: safeToll > 0 ? baseAmt : undefined,
        tollAmount: safeToll > 0 ? safeToll : undefined,
      };
    });
    const updatedVehicle: Vehicle = {
      ...vehicle,
      weeklyPayments: updatedPayments,
    };
    const nextTarget = getNextTargetPendingPayment(updatedVehicle);
    if (nextTarget) {
      const nextBase = getWeeklyBaseFromPayment(nextTarget, updatedVehicle);
      const nextToll = Number(nextTarget.tollAmount) || 0;
      setPaymentWhatsAppAmount(nextBase);
      setPaymentWhatsAppTollAmount(nextToll);
      setPaymentWhatsAppDueDate(nextTarget.date);
      if (showPaymentWhatsApp) {
        setCustomPaymentMsgText(
          buildPaymentWhatsAppMessage(paymentWhatsAppType, nextBase, nextToll, nextTarget.date)
        );
      }
    }
    onUpdateVehicle(updatedVehicle);
    setEditingTollPaymentId(null);
  };

  const handleEditPaymentDate = (paymentId: string, newDate: string) => {
    if (!newDate || !/^\d{4}-\d{2}-\d{2}$/.test(newDate)) return;
    const updatedVehicle = recalculatePaymentsAfterDateEdit(vehicle, paymentId, newDate);
    const nextTarget = getNextTargetPendingPayment(updatedVehicle);
    if (nextTarget) {
      setPaymentWhatsAppAmount(getWeeklyBaseFromPayment(nextTarget, updatedVehicle));
      setPaymentWhatsAppTollAmount(Number(nextTarget.tollAmount) || 0);
      setPaymentWhatsAppDueDate(nextTarget.date);
    }
    onUpdateVehicle(updatedVehicle);
  };

  // Local expense operations
  const handleAddExpense = () => {
    if (newExpenseAmount <= 0) {
      alert('Por favor, informe o valor da despesa.');
      return;
    }
    const finalDesc = newExpenseDesc.trim() || (expenseType === 'fixa' ? 'Despesa Fixa' : 'Despesa Eventual');
    const dateToUse = newExpenseDate || new Date().toISOString().split('T')[0];

    if (isExpenseParcelado && expenseInstallments > 1) {
      const totalParc = Math.min(Math.max(Number(expenseInstallments) || 2, 2), 60);
      const costPerParcela = expenseInstallmentMode === 'total'
        ? Math.round((newExpenseAmount / totalParc) * 100) / 100
        : newExpenseAmount;

      const dateParts = dateToUse.split('-');
      const baseYear = parseInt(dateParts[0], 10) || new Date().getFullYear();
      const baseMonth = (parseInt(dateParts[1], 10) || 1) - 1; // 0-indexed
      const baseDay = parseInt(dateParts[2], 10) || 1;

      for (let i = 0; i < totalParc; i++) {
        const d = new Date(baseYear, baseMonth + i, baseDay);
        const yStr = d.getFullYear();
        const mStr = String(d.getMonth() + 1).padStart(2, '0');
        const dStr = String(d.getDate()).padStart(2, '0');
        const parcDate = `${yStr}-${mStr}-${dStr}`;

        const descWithParcela = `${finalDesc} (${i + 1}/${totalParc})`;
        onAddExpense(descWithParcela, parcDate, costPerParcela);
      }
    } else {
      onAddExpense(finalDesc, dateToUse, newExpenseAmount);
    }

    setNewExpenseDesc('');
    setNewExpenseAmount(0);
    setIsExpenseParcelado(false);
    setExpenseInstallments(2);
    setShowAddExpense(false);
  };

  const handleSaveExpense = () => {
    if (expenseType === 'fixa') {
      if (newExpenseAmount <= 0) {
        alert('Por favor, informe o valor da despesa fixa.');
        return;
      }
      const finalDesc = newExpenseDesc.trim() || 'Despesa Fixa';
      const dateToUse = newExpenseDate || new Date().toISOString().split('T')[0];
      const monthToUse = dateToUse.slice(0, 7);

      let monthlyVal = newExpenseAmount;
      let parcelasTotais: number | undefined = undefined;
      let parcelasPagas: number | undefined = undefined;

      if (isExpenseParcelado && expenseInstallments > 1) {
        parcelasTotais = Math.min(Math.max(Number(expenseInstallments) || 2, 2), 60);
        parcelasPagas = 1;
        monthlyVal = expenseInstallmentMode === 'total'
          ? Math.round((newExpenseAmount / parcelasTotais) * 100) / 100
          : newExpenseAmount;
      }

      const newExtraItem = {
        id: 'exp_' + Date.now(),
        label: finalDesc,
        value: monthlyVal,
        parcelasPagas,
        parcelasTotais,
        startDate: monthToUse,
      };

      const updatedExtraExpenses = [...(vehicle.extraExpenses || []), newExtraItem];

      onUpdateVehicle({
        ...vehicle,
        extraExpenses: updatedExtraExpenses,
        custoExtra: updatedExtraExpenses.reduce((sum, exp) => sum + (exp.value || 0), 0),
        custoExtraLabel: updatedExtraExpenses[0]?.label || 'Outras Despesas',
      });
      setNewExpenseDesc('');
      setNewExpenseAmount(0);
      setIsExpenseParcelado(false);
      setExpenseInstallments(2);
      setShowAddExpense(false);
    } else {
      handleAddExpense();
    }
  };

  // Document Operations
  const handleAddDocSubmit = () => {
    if (!newDocName.trim()) {
      alert('Por favor, informe o nome do documento.');
      return;
    }

    let finalDataUrl = newDocDataUrl;
    let finalSize = newDocSize;
    const finalCat = newDocCategory === 'Outros' && customCategoryName.trim() ? customCategoryName.trim() : newDocCategory;

    // Generate simulated document data URL if no real file was uploaded
    if (!finalDataUrl) {
      const mockText = `Simulado: Documento de ${finalCat}\nVeículo: ${vehicle.brand} ${vehicle.model} (${vehicle.plate})\nNome do Arquivo: ${newDocName}\nData de Emissão: 19/07/2026\nGerado automaticamente pelo Painel de Gestão de Frota.`;
      const blob = new Blob([mockText], { type: 'text/plain' });
      finalDataUrl = URL.createObjectURL(blob);
      finalSize = '12 KB';
    }

    const newDoc = {
      id: `doc-${Date.now()}`,
      name: newDocName.endsWith('.pdf') || newDocName.endsWith('.png') || newDocName.endsWith('.jpg') || newDocName.endsWith('.txt') 
        ? newDocName 
        : `${newDocName}.pdf`,
      category: finalCat,
      uploadDate: new Date().toISOString().split('T')[0],
      fileSize: finalSize || '15 KB',
      fileType: newDocName.toLowerCase().includes('.png') || newDocName.toLowerCase().includes('.jpg') ? 'image' : 'pdf',
      contentUrl: finalDataUrl
    };

    const currentDocs = vehicle.documents || [];
    onUpdateVehicle({
      ...vehicle,
      documents: [...currentDocs, newDoc]
    });

    // Reset state
    setNewDocName('');
    setNewDocCategory('Contrato');
    setCustomCategoryName('');
    setNewDocDataUrl('');
    setNewDocSize('');
    setShowAddDoc(false);
  };

  const [docPendingDelete, setDocPendingDelete] = useState<VehicleDocument | null>(null);
  const [contractDeleteBlockModal, setContractDeleteBlockModal] = useState<{
    type: 'generated' | 'signed';
    docName: string;
  } | null>(null);

  const handleDeleteDoc = (docId: string) => {
    const allDocs = vehicle.documents || [];
    const docToDelete = allDocs.find((d) => d.id === docId);
    if (!docToDelete) return;
    if (docToDelete.category === 'Contrato') {
      const contractsCount = allDocs.filter((d) => d.category === 'Contrato').length;
      if (contractsCount <= 1) {
        const isGeneratedOnly = docToDelete.id.startsWith('doc-contract-') || docToDelete.fileSize === 'PDF Oficial';
        setContractDeleteBlockModal({
          type: isGeneratedOnly ? 'generated' : 'signed',
          docName: docToDelete.name,
        });
        return;
      }
    }
    setDocPendingDelete(docToDelete);
  };

  const handleConfirmDeleteDoc = () => {
    if (!docPendingDelete) return;
    const currentDocs = vehicle.documents || [];
    onUpdateVehicle({
      ...vehicle,
      documents: currentDocs.filter((d) => d.id !== docPendingDelete.id)
    });
    if (previewDoc && previewDoc.id === docPendingDelete.id) {
      setPreviewDoc(null);
    }
    setDocPendingDelete(null);
  };

  const [docDownloadFeedback, setDocDownloadFeedback] = useState<string | null>(null);

  const handleDownloadDoc = async (doc: any) => {
    if (doc.contentUrl) {
      const ok = await downloadFileDirect(doc.contentUrl, doc.name || 'documento.pdf');
      if (ok) {
        setDocDownloadFeedback('✅ Salvo em Downloads!');
        setTimeout(() => setDocDownloadFeedback(null), 3500);
      }
      return;
    }

    // Fallback para dados de demonstração sem URL real
    const mockText = `Documento: ${doc.name}\nCategoria: ${doc.category}\nVeículo: ${vehicle.brand} ${vehicle.model} (${vehicle.plate})\nData: ${doc.uploadDate}\nGerado automaticamente para demonstração.`;
    const blob = new Blob([mockText], { type: 'text/plain' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = doc.name;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleShareDocAttachment = async (doc: any) => {
    if (doc.contentUrl) {
      await shareFileWithAttachment(doc.contentUrl, doc.name || 'documento.pdf', doc.name);
    }
  };

  const handleInitiateShare = (doc: any) => {
    setSharingDoc(doc);
    let rawPhone = vehicle.driverPhone || '';
    if (rawPhone.startsWith('55')) {
      rawPhone = rawPhone.substring(2);
    }
    setWhatsappPhone(rawPhone);
    setCustomMsgText(
      `📄 *DOCUMENTO DA FROTA:* ${doc.name} (${doc.category})\n🚗 *Veículo:* ${vehicle.brand} ${vehicle.model} (Placa: *${vehicle.plate}*)\n👤 *Locatário:* ${vehicle.driver || 'Não informado'}\n\n📌 *INSTRUÇÃO DE ENVIO:* O arquivo *${doc.name}* foi baixado no seu dispositivo. Anexe este arquivo à conversa do WhatsApp para o destinatário!`
    );
  };

  const handleNativeShareDoc = async () => {
    if (!sharingDoc) return;
    try {
      let fileToShare: File | null = null;
      if (sharingDoc.contentUrl && sharingDoc.contentUrl.startsWith('data:')) {
        const res = await fetch(sharingDoc.contentUrl);
        const blob = await res.blob();
        fileToShare = new File([blob], sharingDoc.name, { type: blob.type || 'application/pdf' });
      } else {
        const mockText = `Documento: ${sharingDoc.name}\nCategoria: ${sharingDoc.category}\nVeículo: ${vehicle.brand} ${vehicle.model} (${vehicle.plate})`;
        const blob = new Blob([mockText], { type: 'text/plain' });
        fileToShare = new File([blob], sharingDoc.name, { type: 'text/plain' });
      }

      if (navigator.canShare && navigator.canShare({ files: [fileToShare] })) {
        await navigator.share({
          title: sharingDoc.name,
          text: customMsgText,
          files: [fileToShare]
        });
        setSharingDoc(null);
        return;
      }
    } catch (err) {
      console.log('Native share fallback:', err);
    }
    handleSendWhatsAppSubmit();
  };

  const handleSendWhatsAppSubmit = () => {
    if (!sharingDoc) return;
    openWhatsAppUrl(whatsappPhone || vehicle.driverPhone, customMsgText);
    handleDownloadDoc(sharingDoc);
    setSharingDoc(null);
  };

  const handleInitiateShareVistoria = (v: Vistoria) => {
    setSharingVistoria(v);
    setIsRequestingNewVistoria(false);
    let rawPhone = vehicle.driverPhone || '';
    if (rawPhone.startsWith('55')) {
      rawPhone = rawPhone.substring(2);
    }
    setWhatsappVistoriaPhone(rawPhone);
    
    const savedTemplate = localStorage.getItem('fleet_vistoria_share_template') || DEFAULT_SHARE_TEMPLATE;
    const formatted = formatTemplateText(savedTemplate, true, v);
    setCustomVistoriaMsgText(formatted);
  };

  const handleInitiateRequestVistoria = (forcedType?: 'entrega' | 'periódica') => {
    setShowPaymentWhatsApp(false);
    setShowAddPayment(false);
    setShowMaintenanceWhatsApp(false);
    setShowScheduleVistoria(false);
    setShowAddVistoria(false);
    setSharingVistoria(null);
    const targetType = forcedType || (requestVistoriaType === 'devolução' ? 'entrega' : requestVistoriaType);
    setRequestVistoriaType(targetType);
    const nextState = isRequestingNewVistoria && requestVistoriaType === targetType ? false : true;
    setIsRequestingNewVistoria(nextState);
    if (nextState) {
      const freshToken = `${Date.now().toString(36)}-${Math.random().toString(36).substring(2, 6)}`;
      setVistoriaRequestToken(freshToken);
      let rawPhone = vehicle.driverPhone || '';
      if (rawPhone.startsWith('55')) {
        rawPhone = rawPhone.substring(2);
      }
      setWhatsappVistoriaPhone(rawPhone);

      const itemsToUse = getChecklistForVistoriaType(targetType, checklistConfig);
      setSelectedRequestItems(itemsToUse);

      const savedTemplate = DEFAULT_REQUEST_TEMPLATE;
      const formatted = formatTemplateText(savedTemplate, false, null, targetType, itemsToUse, freshToken);
      setCustomVistoriaMsgText(formatted);
    }
  };

  const handleSendVistoriaWhatsAppSubmit = () => {
    const targetType = requestVistoriaType === 'devolução' ? 'entrega' : requestVistoriaType;
    const itemsToUse = selectedRequestItems.length > 0 
      ? selectedRequestItems 
      : getChecklistForVistoriaType(targetType, checklistConfig);
    
    // Save request details to Firestore in background without awaiting before launching WhatsApp
    const pendingRequest = JSON.parse(JSON.stringify({
      vehicleId: vehicle.id || '',
      plate: vehicle.plate || '',
      brand: vehicle.brand || '',
      model: vehicle.model || '',
      driver: vehicle.driver || '',
      type: targetType || 'periódica',
      items: itemsToUse || [],
      deadline: vehicle.nextVistoriaDate || '',
      reqId: vistoriaRequestToken || '',
      createdAt: new Date().toISOString()
    }));
    
    if (isCloudConnectionAllowed && !isPreview && !isQuotaExhausted && assertCloudConnectionAllowed('saveVistoriaRequest')) {
      try {
        setDoc(doc(db, 'vistoriaRequests', vistoriaRequestToken), pendingRequest).catch(() => {});
      } catch (err) {
        console.warn('Skipping vistoriaRequest cloud save:', err);
      }
    }
    
    // Use the complete long URL with all vehicle details and checklist items
    let finalMsg = (customVistoriaMsgText && customVistoriaMsgText.trim() && customVistoriaMsgText.includes('&placa='))
      ? customVistoriaMsgText.trim()
      : formatTemplateText(DEFAULT_REQUEST_TEMPLATE, !!sharingVistoria, sharingVistoria, targetType, itemsToUse, vistoriaRequestToken);

    if (!finalMsg.includes('http://') && !finalMsg.includes('https://')) {
      const safeBaseLink = (vistoriaReturnLink && !vistoriaReturnLink.includes('localhost') && !vistoriaReturnLink.includes('127.0.0.1'))
        ? vistoriaReturnLink
        : getPublicWebBaseUrl();
      const safeBaseClean = safeBaseLink.replace(/\/upload-receipt\/?$/, '').replace(/\/+$/, '');
      const itemsQueryParam = itemsToUse && itemsToUse.length > 0
        ? `&items=${encodeURIComponent(itemsToUse.join(','))}`
        : '';
      const longUrl = `${safeBaseClean}/?mode=vistoria_retorno&vehicleId=${encodeURIComponent(vehicle.id)}&placa=${encodeURIComponent(vehicle.plate)}&brand=${encodeURIComponent(vehicle.brand)}&model=${encodeURIComponent(vehicle.model)}&driver=${encodeURIComponent(vehicle.driver || '')}&type=${encodeURIComponent(targetType)}&deadline=${encodeURIComponent(vehicle.nextVistoriaDate || '')}&reqId=${vistoriaRequestToken}${itemsQueryParam}`;
      finalMsg += `\n\n(👉 *Caso a mensagem esteja cortada, clique em "LER MAIS" para que o link esteja todo disponível*)\n🔗 *Link de Acesso / Retorno:*\n${longUrl}`;
    }

    localStorage.setItem('fleet_vistoria_return_link', vistoriaReturnLink);

    // Launch WhatsApp immediately synchronously
    openWhatsAppUrl(whatsappVistoriaPhone || vehicle.driverPhone, finalMsg);

    // Save requested vistoria placeholder
    if (onSaveVistoria && !sharingVistoria) {
      const pendingVistoria: Vistoria = {
        id: `requested-${vistoriaRequestToken}`,
        vehicleId: vehicle.id,
        vehiclePlate: vehicle.plate,
        date: new Date().toISOString().split('T')[0],
        type: targetType,
        checklist: itemsToUse.reduce((acc, it) => ({ ...acc, [it]: false }), {}),
        photos: [],
        status: 'requested',
        reqId: vistoriaRequestToken
      };
      onSaveVistoria(pendingVistoria);
    }
    
    setSharingVistoria(null);
    setIsRequestingNewVistoria(false);
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      processSelectedFile(file);
    }
  };

  const processSelectedFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const dataUrl = e.target?.result as string;
      const sizeInMb = (file.size / (1024 * 1024)).toFixed(2);
      const sizeStr = Number(sizeInMb) < 0.1 
        ? `${(file.size / 1024).toFixed(0)} KB` 
        : `${sizeInMb} MB`;
      
      setNewDocName(file.name);
      setNewDocDataUrl(dataUrl);
      setNewDocSize(sizeStr);
    };
    reader.readAsDataURL(file);
  };

  const compressVistoriaPhotoFile = (file: File): Promise<string> => {
    return new Promise((resolve) => {
      if (!file.type.startsWith('image/')) return resolve('');
      const reader = new FileReader();
      reader.onload = (ev) => {
        const rawUrl = ev.target?.result as string;
        if (!rawUrl) return resolve('');
        const img = new Image();
        img.onload = () => {
          try {
            const canvas = document.createElement('canvas');
            const MAX_DIM = 900;
            let width = img.width || 800;
            let height = img.height || 600;
            if (width > height) {
              if (width > MAX_DIM) {
                height = Math.round((height * MAX_DIM) / width);
                width = MAX_DIM;
              }
            } else {
              if (height > MAX_DIM) {
                width = Math.round((width * MAX_DIM) / height);
                height = MAX_DIM;
              }
            }
            canvas.width = width;
            canvas.height = height;
            const ctx = canvas.getContext('2d');
            if (ctx) {
              ctx.fillStyle = '#FFFFFF';
              ctx.fillRect(0, 0, width, height);
              ctx.drawImage(img, 0, 0, width, height);
              resolve(canvas.toDataURL('image/jpeg', 0.72));
              return;
            }
          } catch (err) {
            console.warn('Erro ao comprimir foto da vistoria:', err);
          }
          resolve(rawUrl);
        };
        img.onerror = () => resolve(rawUrl);
        img.src = rawUrl;
      };
      reader.onerror = () => resolve('');
      reader.readAsDataURL(file);
    });
  };

  const processVistoriaPhoto = async (file: File) => {
    const compressed = await compressVistoriaPhotoFile(file);
    if (compressed) {
      setNewVistoriaPhotos(prev => [...prev, compressed]);
    }
  };

  const handleUploadPhotosToExistingVistoria = async (v: Vistoria, files: FileList | null) => {
    if (!files || files.length === 0 || !onSaveVistoria) return;
    const compressedList: string[] = [];
    for (const file of Array.from(files)) {
      const dataUrl = await compressVistoriaPhotoFile(file);
      if (dataUrl) compressedList.push(dataUrl);
    }
    if (compressedList.length === 0) return;

    const updatedVistoria: Vistoria = {
      ...v,
      photos: [...(v.photos || []), ...compressedList],
      status: v.status === 'approved' ? 'approved' : 'pending',
    };

    let pdfUrl = '';
    let pdfName = '';
    try {
      const generated = await generateVistoriaPDF(vehicle, updatedVistoria);
      pdfUrl = generated.pdfDataUrl;
      pdfName = generated.fileName;
    } catch (err) {
      console.error('Erro ao regerar PDF após upload de fotos na vistoria:', err);
    }

    onSaveVistoria(updatedVistoria, pdfUrl || undefined, pdfName || undefined);
    setExpandedVistoriaId(updatedVistoria.id);
  };

  const handleOpenManualEntregaVistoria = () => {
    if (!isVistoriaExpanded) setIsVistoriaExpanded(true);
    const nextState = !showAddVistoria || newVistoriaType !== 'entrega';
    setNewVistoriaType('entrega');
    const entregaItems = getChecklistForVistoriaType('entrega', checklistConfig);
    const initCheck: Record<string, boolean> = {};
    entregaItems.forEach(it => { initCheck[it] = true; });
    setNewVistoriaChecklist(initCheck);
    setShowAddVistoria(nextState);
    setShowScheduleVistoria(false);
    setShowPaymentWhatsApp(false);
    setShowAddPayment(false);
    setShowMaintenanceWhatsApp(false);
    setIsRequestingNewVistoria(false);
    setSharingVistoria(null);
  };

  const handleVistoriaFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    files.forEach((file) => { void processVistoriaPhoto(file); });
    e.target.value = '';
  };

  const handleVistoriaDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDraggingPhoto(false);
    const files = Array.from(e.dataTransfer.files || []);
    files.forEach((file) => { void processVistoriaPhoto(file); });
  };

  const handleVistoriaDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDraggingPhoto(true);
  };

  const handleVistoriaDragLeave = () => {
    setIsDraggingPhoto(false);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      processSelectedFile(file);
    }
  };

  // Expense operations
  const handleAddExpenseSubmit = () => {
    handleAddExpense();
  };

  // Vistoria operations
  const handleSendVistoriaWhatsApp = (v: Vistoria) => {
    const checklistText = Object.entries(v.checklist)
      .map(([key, isOk]) => `${isOk ? '✅' : '❌'} ${key}`)
      .join('\n') || 'Nenhum item registrado';
    
    const kmText = v.km ? `${v.km.toLocaleString('pt-BR')} KM` : 'Não informado';
    
    const message = `✅ *LAUDO DE VISTORIA CONCLUÍDO*
📌 *Tipo:* ${v.type || 'Vistoria'}

🚗 *Veículo:* ${vehicle.brand} ${vehicle.model}
🏷️ *Placa:* ${vehicle.plate}
👤 *Motorista:* ${vehicle.driver || 'Não definido'}
📅 *Data:* ${new Date(v.date + 'T12:00:00').toLocaleDateString('pt-BR')}
⏱️ *Odômetro:* ${kmText}

*RESULTADO DO CHECKLIST:*
${checklistText}

⚠️ *Observações:* ${v.notes || 'Nenhuma'}
📸 *Fotos:* ${v.photos?.length || 0} fotos registradas no laudo.

---
_Enviado via sistema de gestão de frota._`;

    openWhatsAppUrl(vehicle.driverPhone, message);
  };

  const handleDownloadVistoriaPdf = async (v: Vistoria) => {
    try {
      const { doc, fileName } = await generateVistoriaPDF(vehicle, v);
      doc.save(fileName);
    } catch (err) {
      console.error('Erro ao baixar PDF da vistoria:', err);
    }
  };

  const handlePrintVistoriaPdf = async (v: Vistoria) => {
    try {
      const { pdfDataUrl, fileName } = await generateVistoriaPDF(vehicle, v);
      setPreviewDoc({
        id: `vist-print-${v.id}`,
        name: fileName,
        category: 'Vistoria',
        uploadDate: v.date,
        fileSize: 'Laudo Oficial PDF',
        fileType: 'pdf',
        contentUrl: pdfDataUrl,
      });
    } catch (err) {
      console.error('Erro ao preparar impressão da vistoria:', err);
    }
  };

  const handleAddVistoriaSubmit = async () => {
    if (!onSaveVistoria) return;
    const parsedKm = (newVistoriaKm !== undefined && newVistoriaKm !== '' && !isNaN(Number(newVistoriaKm)) && Number(newVistoriaKm) >= 0)
      ? Number(newVistoriaKm)
      : undefined;

    const newVistoria: Vistoria = {
      id: `vistoria-${Date.now()}`,
      vehicleId: vehicle.id,
      date: newVistoriaDate,
      type: newVistoriaType,
      checklist: { ...newVistoriaChecklist },
      photos: [...newVistoriaPhotos],
      notes: newVistoriaNotes,
      km: parsedKm
    };

    // Generate PDF for manual vistoria too
    let pdfUrl = '';
    let pdfName = '';
    try {
      const { pdfDataUrl, fileName } = await generateVistoriaPDF(vehicle, newVistoria);
      pdfUrl = pdfDataUrl;
      pdfName = fileName;
    } catch (err) {
      console.error('Error generating PDF for manual vistoria:', err);
    }

    onSaveVistoria(newVistoria, pdfUrl, pdfName);

    // After saving, send via WhatsApp
    handleSendVistoriaWhatsApp(newVistoria);

    if (parsedKm !== undefined && parsedKm > 0 && onUpdateVehicle) {
      onUpdateVehicle({
        ...vehicle,
        currentKm: parsedKm,
        preventiveMaintCurrentKm: parsedKm
      });
    }

    // Reset form
    setShowAddVistoria(false);
    setNewVistoriaPhotos([]);
    setNewVistoriaNotes('');
    setNewVistoriaKm(parsedKm || vehicle.currentKm || '');
    const resetChecklist: Record<string, boolean> = {};
    availableChecklistItems.forEach(item => {
      resetChecklist[item] = true;
    });
    setNewVistoriaChecklist(resetChecklist);
  };

  // Determine colors based on fuel levels
  const getFuelColorClass = (level: number) => {
    if (level < 20) return 'bg-rose-500';
    if (level < 50) return 'bg-amber-500';
    return 'bg-emerald-500';
  };

  // Maintenance warning calculation
  const maintCurrentKm = vehicle.preventiveMaintCurrentKm || vehicle.currentKm || 0;
  const maintNextKm = vehicle.preventiveMaintNextKm || 0;
  const isMaintClose = maintNextKm > 0 && (maintNextKm - maintCurrentKm <= 1000);
  const isMaintOverdue = maintNextKm > 0 && (maintCurrentKm >= maintNextKm);

  // Indicador de Saúde do Veículo baseado na proximidade da quilometragem da próxima revisão preventiva
  const getVehicleHealth = () => {
    if (!maintNextKm || maintNextKm <= 0) {
      return {
        status: 'green' as const,
        colorClass: 'bg-emerald-500',
        glowClass: 'shadow-[0_0_8px_rgba(16,185,129,0.7)]',
        borderClass: 'border-emerald-500/30',
        bgClass: 'bg-emerald-500/10 text-emerald-400',
        dotRing: 'ring-emerald-500/25',
        titleText: 'Saúde: Boa',
        detailText: 'Em dia',
        tooltip: 'Revisão preventiva em dia (sem pendências cadastradas)'
      };
    }

    const diffKm = maintNextKm - maintCurrentKm;

    if (diffKm <= 0) {
      return {
        status: 'red' as const,
        colorClass: 'bg-rose-500',
        glowClass: 'shadow-[0_0_10px_rgba(244,63,94,0.9)]',
        borderClass: 'border-rose-500/40',
        bgClass: 'bg-rose-500/15 text-rose-300',
        dotRing: 'ring-rose-500/40',
        titleText: 'Saúde: Crítica',
        detailText: `Vencida há ${Math.abs(diffKm).toLocaleString('pt-BR')} KM`,
        tooltip: `🚨 Revisão preventiva VENCIDA há ${Math.abs(diffKm).toLocaleString('pt-BR')} KM! Limite era ${maintNextKm.toLocaleString('pt-BR')} KM e atual é ${maintCurrentKm.toLocaleString('pt-BR')} KM.`
      };
    } else if (diffKm <= 1000) {
      return {
        status: 'yellow' as const,
        colorClass: 'bg-amber-400',
        glowClass: 'shadow-[0_0_10px_rgba(251,191,36,0.8)]',
        borderClass: 'border-amber-500/40',
        bgClass: 'bg-amber-500/15 text-amber-300',
        dotRing: 'ring-amber-500/40',
        titleText: 'Saúde: Atenção',
        detailText: `Faltam ${diffKm.toLocaleString('pt-BR')} KM`,
        tooltip: `⚠️ Revisão preventiva PRÓXIMA! Faltam apenas ${diffKm.toLocaleString('pt-BR')} KM para atingir o limite de ${maintNextKm.toLocaleString('pt-BR')} KM.`
      };
    } else {
      return {
        status: 'green' as const,
        colorClass: 'bg-emerald-500',
        glowClass: 'shadow-[0_0_8px_rgba(16,185,129,0.7)]',
        borderClass: 'border-emerald-500/30',
        bgClass: 'bg-emerald-500/10 text-emerald-400',
        dotRing: 'ring-emerald-500/25',
        titleText: 'Saúde: Boa',
        detailText: `Faltam ${diffKm.toLocaleString('pt-BR')} KM`,
        tooltip: `✅ Revisão preventiva EM DIA! Faltam ${diffKm.toLocaleString('pt-BR')} KM para a próxima revisão em ${maintNextKm.toLocaleString('pt-BR')} KM.`
      };
    }
  };

  const vehicleHealth = getVehicleHealth();

  // Vistoria deadline warning calculation
  const getVistoriaDaysStatus = () => {
    if (!vehicle.nextVistoriaDate) return null;
    
    // Today's date at midnight
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    
    const deadline = new Date(vehicle.nextVistoriaDate + 'T00:00:00');
    deadline.setHours(0, 0, 0, 0);
    
    const diffTime = deadline.getTime() - today.getTime();
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    
    return {
      days: diffDays,
      isOverdue: diffDays <= 0,
      formattedDate: deadline.toLocaleDateString('pt-BR')
    };
  };

  const getCnhStatus = () => {
    if (!vehicle.driverCnhExpiration) return null;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const expDate = new Date(vehicle.driverCnhExpiration + 'T12:00:00');
    expDate.setHours(0, 0, 0, 0);
    
    const diffTime = expDate.getTime() - today.getTime();
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    
    return {
      days: diffDays,
      isExpired: diffDays <= 0,
      isWarning: diffDays > 0 && diffDays <= 30,
      formattedDate: expDate.toLocaleDateString('pt-BR')
    };
  };

  const getTireStatus = (tire: TireState) => {
    return getTireHealthInfo(
      tire,
      vehicle.currentKm || 0,
      vehicle.tireRotationIntervalKm || 10000,
      vehicle.tireRotationLastKm
    );
  };

  const cnhStatus = getCnhStatus();
  const driverBirthdayInfo = vehicle.driverBirthDate ? getNextBirthdayInfo(vehicle.driverBirthDate) : null;
  const vistoriaStatus = getVistoriaDaysStatus();

  const handleNavToAgenda = (e: React.MouseEvent) => {
    e.stopPropagation();
    setIsExpanded(true);
    setActiveTab('manutencao');
    setIsAgendaExpanded(true);
  };

  const handleNavToVistorias = (e: React.MouseEvent) => {
    e.stopPropagation();
    setIsExpanded(true);
    setActiveTab('vistorias');
    setIsVistoriaExpanded(true);
  };

  const getTireAlertState = () => {
    const repSummary = getVehicleTireReplacementSummary(vehicle);
    if (repSummary.needsReplacement) {
      const cnt = repSummary.replaceCount;
      return {
        level: 'Replace' as const,
        count: cnt,
        badgeText: cnt > 1 ? `PNEUS: ${cnt} TROCAS` : 'PNEUS: TROCAR',
        badgeClass: 'bg-rose-500/20 text-rose-300 border-rose-500/40 shadow-xs shadow-rose-500/10',
        dotColor: 'bg-rose-500 animate-ping',
        borderClass: 'border-rose-500/80 shadow-[0_0_15px_rgba(244,63,94,0.3)] ring-1 ring-rose-500/40',
        title: cnt > 0
          ? `${cnt} pneu(s) com desgaste crítico ou limite de troca atingido!`
          : 'Lembrete de troca de pneus vencido!'
      };
    }

    if (repSummary.isNearReplacement) {
      const cnt = repSummary.warningCount;
      return {
        level: 'Warning' as const,
        count: cnt,
        badgeText: cnt > 1 ? `PNEUS: ${cnt} ATENÇÃO` : 'PNEUS: ATENÇÃO',
        badgeClass: 'bg-amber-500/20 text-amber-300 border-amber-500/40 shadow-xs shadow-amber-500/10',
        dotColor: 'bg-amber-500 animate-pulse',
        borderClass: 'border-amber-500/80 shadow-[0_0_15px_rgba(245,158,11,0.25)] ring-1 ring-amber-500/30',
        title: cnt > 0
          ? `${cnt} pneu(s) com desgaste ou status de atenção!`
          : 'Lembrete próximo para troca dos pneus!'
      };
    }

    return null;
  };

  const vehicleTireAlert = getTireAlertState();
  const vehicleTireRotationStatus = getVehicleTireRotationStatus(vehicle);

  return (
    <div 
      id={`vehicle-card-container-${vehicle.id}`} 
      className={`bg-gray-800 rounded-2xl shadow-md transition-all flex flex-col h-full relative ${
        isExpanded 
          ? 'border-2 border-emerald-500 shadow-[0_0_20px_rgba(16,185,129,0.25)] ring-1 ring-emerald-500/40' 
          : vehicleTireAlert
          ? `border-2 ${vehicleTireAlert.borderClass}`
          : 'border border-white/10 hover:border-white/20'
      }`}
    >
      {/* Header Panel - Brand, Model, Plate and Collapse Status */}
      <div 
        className="p-5 border-b border-white/5 cursor-pointer select-none hover:bg-white/[0.03] transition-colors"
        style={{ 
          backgroundColor: vehicle.themeColor ? `${vehicle.themeColor}05` : 'rgba(255, 255, 255, 0.01)'
        }}
        onClick={() => setIsExpanded(!isExpanded)}
        id={`vehicle-card-header-${vehicle.id}`}
      >
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 min-w-0">
          <div className="flex-1 min-w-0 w-full sm:w-auto">
            <div className="flex items-center gap-2 flex-wrap">
              {/* Indicador Visual de 'Saúde' (Círculo colorido: verde, amarelo, vermelho) */}
              <button
                type="button"
                onClick={handleNavToAgenda}
                className={`flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-[11px] font-semibold transition-all cursor-pointer shadow-xs ${vehicleHealth.bgClass} ${vehicleHealth.borderClass} hover:brightness-125`}
                title={`${vehicleHealth.tooltip} (Clique para abrir a Agenda de Revisão)`}
              >
                <span className="relative flex h-2.5 w-2.5 shrink-0 items-center justify-center">
                  {vehicleHealth.status === 'red' && (
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75"></span>
                  )}
                  {vehicleHealth.status === 'yellow' && (
                    <span className="animate-pulse absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75"></span>
                  )}
                  <span className={`relative inline-flex rounded-full h-2.5 w-2.5 ${vehicleHealth.colorClass} ${vehicleHealth.glowClass} ring-2 ${vehicleHealth.dotRing}`}></span>
                </span>
                <span className="font-bold">{vehicleHealth.titleText}</span>
                <span className="opacity-80 text-[10px] font-mono font-normal hidden sm:inline">({vehicleHealth.detailText})</span>
              </button>

              <span className="text-xs font-semibold px-2 py-0.5 bg-zinc-800 text-zinc-200 rounded-md tracking-wider font-mono border border-zinc-700/60">
                {vehicle.plate}
              </span>
              {(vehicle.yearFab || vehicle.yearModel || vehicle.year > 0) && (
                <span className="text-xs font-mono font-medium px-2 py-0.5 bg-zinc-800/70 text-zinc-300 rounded-md border border-zinc-700/40">
                  {vehicle.yearFab && vehicle.yearModel && vehicle.yearFab !== vehicle.yearModel
                    ? `${vehicle.yearFab}/${vehicle.yearModel}`
                    : (vehicle.yearModel || vehicle.yearFab || vehicle.year)}
                </span>
              )}
              {vehicle.color && (
                <span className="text-xs text-zinc-400 font-medium">{vehicle.color}</span>
              )}
              {hasCompletedVistoria && (
                <button
                  type="button"
                  onClick={handleNavToVistorias}
                  className="flex items-center gap-1 text-[10px] font-medium bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/20 px-2 py-0.5 rounded-md border border-emerald-500/20 cursor-pointer transition-all"
                  title="Clique para ir direto às Vistorias do veículo"
                >
                  <CheckCircle2 className="w-3 h-3 shrink-0 text-emerald-400" />
                  <span>Vistoria realizada</span>
                </button>
              )}
              {isMaintOverdue && (
                <button
                  type="button"
                  onClick={handleNavToAgenda}
                  className="flex items-center gap-1 text-[10px] font-semibold bg-rose-500/15 text-rose-400 hover:bg-rose-500/25 px-2 py-0.5 rounded-md border border-rose-500/30 animate-pulse cursor-pointer transition-all"
                  title={`Atenção: Manutenção Vencida! Passou do limite por ${maintCurrentKm - maintNextKm} KM. Clique para ir à Agenda.`}
                >
                  <Wrench className="w-3 h-3 shrink-0" />
                  <span>MANUTENÇÃO VENCIDA</span>
                </button>
              )}
              {!isMaintOverdue && isMaintClose && (
                <button
                  type="button"
                  onClick={handleNavToAgenda}
                  className="flex items-center gap-1 text-[10px] font-semibold bg-amber-500/10 text-amber-300 hover:bg-amber-500/20 px-2 py-0.5 rounded-md border border-amber-500/25 cursor-pointer transition-all"
                  title={`Clique para ir à Agenda de Manutenção.`}
                >
                  <Wrench className="w-3 h-3 shrink-0" />
                  <span>
                    REVISÃO PRÓXIMA {revCountdown?.days !== undefined ? `(${revCountdown.days > 0 ? `${revCountdown.days}d faltantes` : 'Hoje'})` : `(${maintNextKm - maintCurrentKm} KM)`}
                  </span>
                </button>
              )}
              {cnhStatus && (cnhStatus.isExpired || cnhStatus.isWarning) && (
                <div 
                  className={`flex items-center gap-1 text-[10px] font-semibold ${cnhStatus.isExpired ? 'bg-rose-500/15 text-rose-400 border-rose-500/30' : 'bg-amber-500/10 text-amber-300 border-amber-500/25'} px-2 py-0.5 rounded-md border transition-all animate-pulse`}
                  title={cnhStatus.isExpired ? `CNH VENCIDA em ${cnhStatus.formattedDate}!` : `CNH Vence em ${cnhStatus.days} dias (${cnhStatus.formattedDate})`}
                >
                  <ShieldCheck className="w-3 h-3 shrink-0" />
                  <span>CNH {cnhStatus.isExpired ? 'VENCIDA' : 'EXPIRANDO'}</span>
                </div>
              )}
              {driverBirthdayInfo && (driverBirthdayInfo.isOneDayBefore || driverBirthdayInfo.isToday) && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    const msg = formatBirthdayWhatsAppMessage({
                      driverName: vehicle.driver || 'Motorista',
                      brand: vehicle.brand,
                      model: vehicle.model,
                      plate: vehicle.plate,
                      birthdayDateIso: driverBirthdayInfo.nextBirthdayIso,
                    });
                    openWhatsAppUrl(vehicle.driverPhone, msg);
                  }}
                  className="flex items-center gap-1 text-[10px] font-bold bg-pink-500/20 text-pink-200 hover:bg-pink-500/35 border border-pink-400/40 px-2 py-0.5 rounded-md transition-all animate-pulse cursor-pointer"
                  title="Clique para enviar a mensagem cadastrada de felicidades pelo WhatsApp"
                >
                  <Send className="w-3 h-3 shrink-0 text-pink-300" />
                  <span>
                    {driverBirthdayInfo.isOneDayBefore
                      ? `🎂 ANIVERSÁRIO AMANHÃ (${driverBirthdayInfo.formattedDayMonthBr}) • Enviar Felicidades`
                      : `🎉 ANIVERSÁRIO HOJE (${driverBirthdayInfo.formattedDayMonthBr}) • Enviar Felicidades`}
                  </span>
                </button>
              )}
              {vehicleTireAlert ? (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setIsExpanded(true);
                    setActiveTab('pneus');
                  }}
                  className={`flex items-center gap-1.5 text-[10px] font-bold px-2 py-0.5 rounded-md border transition-all cursor-pointer animate-pulse ${vehicleTireAlert.badgeClass}`}
                  title={`${vehicleTireAlert.title} (Toque para ver a gestão de pneus)`}
                >
                  <span className="relative flex h-2 w-2 shrink-0 items-center justify-center">
                    <span className={`absolute inline-flex h-full w-full rounded-full opacity-75 ${vehicleTireAlert.dotColor}`}></span>
                    <span className={`relative inline-flex rounded-full h-1.5 w-1.5 ${vehicleTireAlert.level === 'Replace' ? 'bg-rose-400' : 'bg-amber-400'}`}></span>
                  </span>
                  <Gauge className="w-3 h-3 shrink-0" />
                  <span>{vehicleTireAlert.badgeText}</span>
                </button>
              ) : (vehicleTireRotationStatus.needsRotation || vehicleTireRotationStatus.isNearRotation) ? (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setIsExpanded(true);
                    setActiveTab('pneus');
                  }}
                  className={`flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-md border transition-all cursor-pointer ${
                    vehicleTireRotationStatus.needsRotation
                      ? 'bg-orange-500/20 text-orange-300 border-orange-500/40 animate-pulse'
                      : 'bg-amber-500/10 text-amber-300 border-amber-500/25'
                  }`}
                  title="Pneus precisam de RODÍZIO!"
                >
                  <RotateCw className="w-3 h-3 shrink-0" />
                  <span>{vehicleTireRotationStatus.needsRotation ? 'PNEUS: RODÍZIO PENDENTE' : 'PNEUS: RODÍZIO PRÓXIMO'}</span>
                </button>
              ) : null}
              {revCountdown && revCountdown.isWithin3Days && (
                <button
                  type="button"
                  onClick={handleNavToAgenda}
                  className="flex items-center gap-1 text-[10px] font-semibold bg-amber-500/10 text-amber-300 hover:bg-amber-500/20 px-2 py-0.5 rounded-md border border-amber-500/25 font-mono cursor-pointer transition-all"
                  title="Clique para ir direto para a Revisão"
                >
                  <Clock className="w-3 h-3 shrink-0 text-amber-300" />
                  <span>
                    REVISÃO: {revCountdown.text} {revCountdown.days > 0 ? `(${revCountdown.days}d faltantes)` : ''}
                  </span>
                </button>
              )}
            </div>
            <h3 className="text-lg font-bold text-white mt-1 flex items-center gap-2 break-all break-words">
              {vehicle.brand} <span className="font-medium text-gray-300 break-all break-words">{vehicle.model}</span>
            </h3>
            <div className="text-xs text-gray-400 mt-1 flex flex-col sm:flex-row sm:items-center justify-between gap-2 flex-wrap min-w-0 max-w-full">
              <div className="flex flex-col gap-1 min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                  <User className="w-3.5 h-3.5 text-gray-500 shrink-0" />
                  <span>
                    Locatário:{' '}
                    <strong className={`font-semibold break-all ${vehicle.driver ? 'text-gray-200' : 'text-gray-500 italic'}`}>
                      {vehicle.driver || (monthResolution.isPastMonth ? 'Sem locatário neste mês' : 'Não definido')}
                    </strong>
                  </span>
                  {vehicle.driverPhone && (
                    <span className="text-[10px] text-gray-500 font-mono shrink-0">({vehicle.driverPhone})</span>
                  )}
                  {driverBirthdayInfo && driverBirthdayInfo.daysUntilBirthday >= -1 && driverBirthdayInfo.daysUntilBirthday <= 30 && (
                    <span className="text-[10px] text-pink-300/90 font-mono shrink-0" title={`Data de nascimento do motorista: ${driverBirthdayInfo.formattedBirthDateBr}`}>
                      🎂 {driverBirthdayInfo.formattedBirthDateBr}
                    </span>
                  )}
                  {monthResolution.isPastMonth && activeMonthPeriod && activeMonthPeriod.kind !== 'active' && (
                    <span
                      className="text-[9px] font-bold bg-amber-500/15 text-amber-300 border border-amber-500/30 px-1.5 py-0.5 rounded-md flex items-center gap-1 shrink-0"
                      title="Motorista preservado no histórico do mês selecionado"
                    >
                      <History className="w-2.5 h-2.5" />
                      <span>Histórico{activeMonthPeriod.periodLabel ? ` (${activeMonthPeriod.periodLabel})` : ''}</span>
                    </span>
                  )}
                </div>

                {monthResolution.periods.length > 1 && (
                  <div className="flex items-center gap-1 flex-wrap pl-5" onClick={(e) => e.stopPropagation()}>
                    <span className="text-[9px] text-gray-500 uppercase font-bold">Neste mês:</span>
                    {monthResolution.periods.map((p, idx) => (
                      <button
                        key={p.periodId}
                        type="button"
                        onClick={() => setSelectedPeriodIdx(idx)}
                        className={`text-[9px] px-2 py-0.5 rounded-md border font-semibold transition-all cursor-pointer ${
                          idx === safePeriodIdx
                            ? 'bg-blue-500/20 text-blue-300 border-blue-500/40'
                            : 'bg-white/[0.03] text-gray-400 border-white/10 hover:text-white'
                        }`}
                      >
                        {p.snapshot.driver || 'Motorista'}{p.periodLabel ? ` (${p.periodLabel})` : ''}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex items-center gap-1.5 flex-wrap shrink-0">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    if (!isExpanded) setIsExpanded(true);
                    setActiveTab('pagamentos');
                    openPaymentWhatsAppPanel(true);
                  }}
                  className="text-[10px] text-emerald-400 hover:text-white bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/20 px-2 py-0.5 rounded font-medium transition-all flex items-center gap-1 cursor-pointer shrink-0"
                  title="Enviar cobrança ou lembrete de pagamento via WhatsApp"
                >
                  <MessageCircle className="w-3 h-3 text-emerald-400" />
                  <span>Lembrete Pagamento</span>
                </button>

                {/* #2 Botão Pagamento Rápido */}
                {(() => {
                  const nextTarget = getNextTargetPendingPayment(vehicle);
                  const quickDisplayAmt = nextTarget?.amount || vehicle.valorSemanal || vehicle.valorRecebido || 0;
                  if (!(vehicle.valorSemanal || vehicle.valorRecebido > 0 || nextTarget)) return null;
                  return (
                    <button
                      type="button"
                      disabled={alreadyPaid}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (alreadyPaid) return;
                        if (quickDisplayAmt <= 0) return;
                        const now = new Date();
                        const todayLocal = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
                        setPaymentConfirmModal({
                          type: 'weekly',
                          title: nextTarget?.isResidual
                            ? 'Confirmar Pagamento Residual'
                            : nextTarget?.isProportional
                            ? `Confirmar Pagamento Proporcional (${nextTarget.proportionalDays}d)`
                            : 'Confirmar Pagamento Semanal',
                          amount: quickDisplayAmt,
                          paymentId: nextTarget?.id,
                          initialDate: todayLocal,
                          dueDate: nextTarget?.date,
                        });
                      }}
                      className={`text-[10px] text-amber-300 hover:text-slate-950 bg-amber-500/15 hover:bg-amber-400 border border-amber-500/30 px-2 py-0.5 rounded font-bold transition-all flex items-center gap-1 cursor-pointer shadow-xs shrink-0 ${alreadyPaid ? 'opacity-50 cursor-not-allowed' : ''}`}
                      title={alreadyPaid ? "Pagamento semanal já confirmado" : "Escolher a data no calendário e confirmar pagamento semanal"}
                    >
                      <Check className="w-3 h-3" />
                      <span>
                        {alreadyPaid
                          ? 'Confirmado'
                          : nextTarget?.isResidual
                          ? `Confirmar Residual (R$ ${quickDisplayAmt.toLocaleString('pt-BR', { minimumFractionDigits: 2 })})`
                          : nextTarget?.isProportional
                          ? `Confirmar Prop. (${nextTarget.proportionalDays}d: R$ ${quickDisplayAmt.toLocaleString('pt-BR', { minimumFractionDigits: 2 })})`
                          : `Confirmar Semanal (R$ ${quickDisplayAmt.toLocaleString('pt-BR')})`}
                      </span>
                    </button>
                  );
                })()}

                {/* #3 Botão Confirmar Próxima Promessa de Caução */}
                {nextPendingPromise && (
                  <button
                    type="button"
                    id={`btn-confirm-promise-header-${vehicle.id}`}
                    disabled={alreadyPaidPromiseThisWeek}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (alreadyPaidPromiseThisWeek) return;
                      const now = new Date();
                      const todayLocal = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
                      setPaymentConfirmModal({
                        type: 'promise',
                        title: nextPendingPromise.isResidual ? 'Confirmar Residual de Caução' : 'Confirmar Promessa de Caução',
                        amount: nextPendingPromise.amount || 0,
                        promiseId: nextPendingPromise.id,
                        initialDate: todayLocal,
                        dueDate: nextPendingPromise.date,
                      });
                    }}
                    className={`text-[10px] font-bold transition-all flex items-center gap-1 shadow-xs shrink-0 ${
                      alreadyPaidPromiseThisWeek
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 opacity-60 cursor-not-allowed'
                        : 'text-indigo-300 hover:text-white bg-indigo-500/20 hover:bg-indigo-600 border border-indigo-500/30 cursor-pointer'
                    }`}
                    title={alreadyPaidPromiseThisWeek ? "Parcela da promessa já confirmada nesta semana. Para alterar, acesse o cadastro do carro." : "Escolher a data no calendário e confirmar recebimento da promessa de caução"}
                  >
                    <Check className="w-3 h-3 text-emerald-400" />
                    <span>
                      {alreadyPaidPromiseThisWeek
                        ? 'Confirmado'
                        : nextPendingPromise.isResidual
                        ? `Confirmar Residual (R$ ${(nextPendingPromise.amount || 0).toLocaleString('pt-BR')})`
                        : `Confirmar Promessa (R$ ${(nextPendingPromise.amount || 0).toLocaleString('pt-BR')})`}
                    </span>
                  </button>
                )}
              </div>
            </div>
          </div>
          
          <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap self-end sm:self-auto shrink-0" onClick={(e) => e.stopPropagation()}>
            {/* Portal do Locatário button */}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                const baseUrl = getPublicWebBaseUrl();
                const portalLink = `${baseUrl}?mode=portal_motorista&placa=${encodeURIComponent(vehicle.plate)}`;
                navigator.clipboard.writeText(portalLink);
                setCopiedPortalLink(true);
                setTimeout(() => setCopiedPortalLink(false), 3000);
              }}
              className="px-2.5 py-1.5 text-xs font-bold text-emerald-300 bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 rounded-xl transition-all flex items-center gap-1.5 cursor-pointer shadow-sm shadow-emerald-500/10"
              title="Copiar link exclusivo do Portal do Locatário / Extrato do Motorista"
            >
              {copiedPortalLink ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Smartphone className="w-3.5 h-3.5 text-emerald-400" />}
              <span className="hidden sm:inline">{copiedPortalLink ? 'Link Copiado!' : 'Portal Locatário'}</span>
            </button>

            {/* Finalizar Contrato button */}
            {onFinalizeContract && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onFinalizeContract(liveVehicle);
                }}
                className="px-2.5 py-1.5 text-xs font-bold text-amber-300 bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 rounded-xl transition-all flex items-center gap-1.5 cursor-pointer shadow-sm shadow-amber-500/10"
                title="Finalizar contrato de locação (salva o histórico e mantém o veículo salvo no sistema)"
                id={`btn-finalize-contract-${vehicle.id}`}
              >
                <Archive className="w-3.5 h-3.5 text-amber-400" />
                <span className="hidden sm:inline">Finalizar Contrato</span>
              </button>
            )}

            {/* History Popover Button */}
            <div className="relative" ref={historyRef}>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setShowHistoryPopover(!showHistoryPopover);
                }}
                className={`p-2.5 rounded-xl transition-all cursor-pointer ${showHistoryPopover ? 'bg-blue-500/20 text-blue-400' : 'text-gray-400 hover:text-blue-400 hover:bg-blue-500/10'}`}
                title="Ver últimas vistorias"
                id={`btn-history-${vehicle.id}`}
              >
                <History className="w-5 h-5" />
              </button>
              
              {showHistoryPopover && (
                <div 
                  className="absolute right-0 top-full mt-2 w-80 bg-[#1a1a1a] border border-white/15 rounded-2xl shadow-2xl z-[100] p-4 animate-in fade-in zoom-in duration-200"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="flex items-center justify-between mb-4 px-1">
                    <h4 className="text-xs font-bold text-gray-300 uppercase tracking-wider">Histórico: 3 Últimas Vistorias</h4>
                    <History className="w-3 h-3 text-gray-600" />
                  </div>
                  
                  <div className="space-y-2">
                    {vehicleVistorias && vehicleVistorias.length > 0 ? (
                      [...vehicleVistorias]
                        .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
                        .slice(0, 3)
                        .map((v) => (
                          <div 
                            key={v.id} 
                            className="p-3 bg-white/[0.04] border border-white/5 rounded-xl hover:bg-white/[0.08] hover:border-blue-500/40 transition-all cursor-pointer group"
                            onClick={() => {
                              setIsExpanded(true);
                              setActiveTab('vistorias');
                              setExpandedVistoriaId(v.id);
                              setShowHistoryPopover(false);
                              // Smooth scroll to vistorias section after expansion
                              setTimeout(() => {
                                const el = document.getElementById(`vistoria-item-${v.id}`);
                                if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
                              }, 300);
                            }}
                          >
                            <div className="flex justify-between items-center mb-1.5">
                              <span className="text-xs font-bold text-blue-400">{v.type || 'Vistoria'}</span>
                              <span className="text-[10px] text-gray-400 font-mono">
                                {new Date(v.date + 'T12:00:00').toLocaleDateString('pt-BR')}
                              </span>
                            </div>
                            <div className="flex items-center gap-2">
                              <Gauge className="w-3.5 h-3.5 text-gray-500" />
                              <span className="text-xs text-gray-200 font-semibold">
                                {v.km ? `${v.km.toLocaleString('pt-BR')} KM` : 'KM não inf.'}
                              </span>
                            </div>
                            <div className="mt-2 flex items-center justify-between">
                              <span className="text-[10px] text-gray-500 group-hover:text-blue-400 transition-colors">Toque para ver detalhes</span>
                              {v.photos && v.photos.length > 0 && (
                                <span className="text-[10px] px-2 py-0.5 bg-blue-500/10 text-blue-300 rounded-md border border-blue-500/20">
                                  {v.photos.length} fotos
                                </span>
                              )}
                            </div>
                          </div>
                        ))
                    ) : (
                      <div className="py-4 text-center">
                        <p className="text-xs text-gray-500 italic">Nenhuma vistoria realizada.</p>
                      </div>
                    )}
                  </div>
                  
                  {vehicleVistorias && vehicleVistorias.length > 3 && (
                    <button 
                      className="w-full mt-3 py-2.5 text-xs text-blue-400 hover:text-blue-300 font-bold border-t border-white/10 pt-3 transition-colors flex items-center justify-center gap-2"
                      onClick={() => {
                        setIsExpanded(true);
                        setActiveTab('vistorias');
                        setShowHistoryPopover(false);
                      }}
                    >
                      <span>Ver histórico completo ({vehicleVistorias.length})</span>
                      <ChevronDown className="w-3 h-3" />
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Edit button */}
            <button
              onClick={(e) => {
                e.stopPropagation();
                onEdit(liveVehicle);
              }}
              className="p-2 text-gray-400 hover:text-white hover:bg-white/5 rounded-xl transition-colors cursor-pointer"
              title="Editar informações do veículo"
              id={`btn-edit-${vehicle.id}`}
            >
              <Edit3 className="w-4 h-4" />
            </button>

            {/* Delete button */}
            <button
              onClick={(e) => {
                e.stopPropagation();
                if (onShowDeleteConfirm) {
                  onShowDeleteConfirm("Excluir Veículo?", `Deseja realmente excluir o veículo ${vehicle.brand} ${vehicle.model} (${vehicle.plate})? Todos os dados vinculados serão perdidos.`, () => onDeleteVehicle(vehicle.id));
                } else if (window.confirm(`Deseja realmente excluir o veículo ${vehicle.brand} ${vehicle.model} (${vehicle.plate})?`)) {
                  onDeleteVehicle(vehicle.id);
                }
              }}
              className="p-2 text-gray-400 hover:text-rose-400 hover:bg-rose-500/10 rounded-xl transition-colors cursor-pointer"
              title="Excluir veículo"
              id={`btn-delete-vehicle-${vehicle.id}`}
            >
              <Trash2 className="w-4 h-4" />
            </button>
            
            {/* Collapse toggle button */}
            <button
              onClick={() => setIsExpanded(!isExpanded)}
              className="p-2 text-gray-400 hover:text-white hover:bg-white/5 rounded-xl transition-colors"
              title={isExpanded ? "Recolher detalhes" : "Detalhes"}
              id={`btn-toggle-expand-${vehicle.id}`}
            >
              {isExpanded ? <ChevronUp className="w-5 h-5 text-blue-400" /> : <ChevronDown className="w-5 h-5 text-gray-400" />}
            </button>
          </div>
        </div>

        {/* Collapsed state mini financial status summary */}
        {!isExpanded && (
          <div className="mt-4 pt-3 border-t border-white/5 flex justify-between items-center text-xs">
            <div className="text-gray-400 flex items-center gap-1.5">
              <TrendingUp className="w-3.5 h-3.5 text-emerald-400" />
              <span>Recebido: <strong className="text-white font-mono">{formatBRL(valorRecebido)}</strong></span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="text-gray-400">Sobra:</span>
              <span className={`font-mono font-bold px-2 py-0.5 rounded-md ${sobra >= 0 ? 'bg-emerald-500/10 text-emerald-400' : 'bg-rose-500/10 text-rose-400'}`}>
                {formatBRL(sobra)}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Expanded Details Panel */}
      {isExpanded && (
        <div className="flex-1 flex flex-col justify-between" id={`vehicle-card-details-${vehicle.id}`}>
          <div className="p-4 sm:p-5 space-y-4 flex-1">
            
            {/* Category Navigation Tabs */}
            <div className="flex items-center gap-1.5 p-1 bg-black/40 border border-white/10 rounded-xl overflow-x-auto no-scrollbar">
              <button
                type="button"
                onClick={() => setActiveTab('financeiro')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
                  activeTab === 'financeiro'
                    ? 'bg-zinc-800 text-white shadow-xs border border-zinc-700'
                    : 'text-zinc-400 hover:text-zinc-200 hover:bg-white/5'
                }`}
              >
                <DollarSign className="w-3.5 h-3.5 text-emerald-400/80" />
                <span>Custos & Resumo</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('pagamentos')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
                  activeTab === 'pagamentos'
                    ? 'bg-zinc-800 text-white shadow-xs border border-zinc-700'
                    : 'text-zinc-400 hover:text-zinc-200 hover:bg-white/5'
                }`}
              >
                <Calendar className="w-3.5 h-3.5 text-blue-400/80" />
                <span>Pagamentos</span>
                {(() => {
                  const currentMonthCount = (vehicle.weeklyPayments || []).filter((wp) => isCurrentMonth(wp.date)).length;
                  if (currentMonthCount <= 0) return null;
                  return (
                    <span className="text-[10px] bg-zinc-700 text-zinc-300 px-1.5 py-0.2 rounded-full font-mono">
                      {currentMonthCount}
                    </span>
                  );
                })()}
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('manutencao')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
                  activeTab === 'manutencao'
                    ? 'bg-zinc-800 text-white shadow-xs border border-zinc-700'
                    : 'text-zinc-400 hover:text-zinc-200 hover:bg-white/5'
                }`}
              >
                <Wrench className="w-3.5 h-3.5 text-amber-400/80" />
                <span>Manutenções</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('vistorias')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
                  activeTab === 'vistorias'
                    ? 'bg-zinc-800 text-white shadow-xs border border-zinc-700'
                    : 'text-zinc-400 hover:text-zinc-200 hover:bg-white/5'
                }`}
              >
                <ClipboardCheck className="w-3.5 h-3.5 text-purple-400/80" />
                <span>Vistorias</span>
                {vehicleVistorias.length > 0 && (
                  <span className="text-[10px] bg-zinc-700 text-zinc-300 px-1.5 py-0.2 rounded-full font-mono">
                    {vehicleVistorias.length}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('documentos')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
                  activeTab === 'documentos'
                    ? 'bg-zinc-800 text-white shadow-xs border border-zinc-700'
                    : 'text-zinc-400 hover:text-zinc-200 hover:bg-white/5'
                }`}
              >
                <FileText className="w-3.5 h-3.5 text-blue-400/80" />
                <span>Contrato & Docs</span>
                {(vehicle.documents || []).length > 0 && (
                  <span className="text-[10px] bg-zinc-700 text-zinc-300 px-1.5 py-0.2 rounded-full font-mono">
                    {(vehicle.documents || []).length}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('pneus')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
                  activeTab === 'pneus'
                    ? 'bg-zinc-800 text-white shadow-xs border border-zinc-700'
                    : 'text-zinc-400 hover:text-zinc-200 hover:bg-white/5'
                }`}
              >
                <Gauge className="w-3.5 h-3.5 text-orange-400/80" />
                <span>Pneus</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('sinistros')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
                  activeTab === 'sinistros'
                    ? 'bg-zinc-800 text-white shadow-xs border border-zinc-700'
                    : 'text-zinc-400 hover:text-zinc-200 hover:bg-white/5'
                }`}
              >
                <AlertTriangle className="w-3.5 h-3.5 text-rose-400/80" />
                <span>Sinistros</span>
                {sinistroLogs.length > 0 && (
                  <span className="text-[10px] bg-zinc-700 text-zinc-300 px-1.5 py-0.2 rounded-full font-mono">
                    {sinistroLogs.length}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('multas')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
                  activeTab === 'multas'
                    ? 'bg-zinc-800 text-white shadow-xs border border-zinc-700'
                    : 'text-zinc-400 hover:text-zinc-200 hover:bg-white/5'
                }`}
              >
                <AlertOctagon className="w-3.5 h-3.5 text-rose-400/80" />
                <span>Multas</span>
                {(vehicle.fines || []).length > 0 && (
                  <span className="text-[10px] bg-rose-900/50 text-rose-300 border border-rose-500/30 px-1.5 py-0.2 rounded-full font-mono">
                    {(vehicle.fines || []).length}
                  </span>
                )}
              </button>
            </div>

            {/* TAB 1: Financeiro / Custos */}
            {activeTab === 'financeiro' && (
              <div className="space-y-4 animate-in fade-in duration-150">
                {/* Financial Breakdown Section (with Click-To-Edit) */}
                <div className="bg-white/[0.02] p-4 rounded-xl border border-white/5 space-y-4">
                  <div className="flex justify-between items-center text-xs pb-2 border-b border-white/5">
                    <span className="font-bold text-gray-300 flex items-center gap-1.5 uppercase tracking-wider text-[10px]">
                      <DollarSign className="w-3.5 h-3.5 text-emerald-400" /> Demonstrativo Mensal
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setIsProfitabilityOpen(true)}
                        className="px-2.5 py-1 bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/30 text-emerald-300 rounded-lg text-[10px] font-bold flex items-center gap-1 transition-all cursor-pointer shadow-xs"
                        title="Ver Lucro Real, DRE e Margem Líquida"
                      >
                        <BarChart3 className="w-3 h-3 text-emerald-400" />
                        <span>DRE & Lucro Real</span>
                      </button>
                      <span className="text-[10px] text-gray-500 hidden sm:inline">Valores deste mês</span>
                    </div>
                  </div>

                  {/* Entradas / Receitas */}
                  <div className="space-y-2">
                    <span className="text-[10px] font-bold text-emerald-400/90 uppercase tracking-wider block">
                      Entradas (+)
                    </span>
                {/* Valor Semanal Fixado */}
                <div className="flex justify-between items-center text-xs bg-emerald-500/5 p-2 rounded-lg border border-emerald-500/10">
                  <span className="text-emerald-300 font-semibold flex items-center gap-1.5">
                    <DollarSign className="w-3.5 h-3.5 text-emerald-400" /> Valor Semanal Fixado:
                  </span>
                  <div className="text-emerald-400 font-mono text-xs font-bold">
                    <InlineEdit
                      value={vehicle.valorSemanal || 0}
                      label="Valor Semanal"
                      onSave={(val) => handleUpdateField('valorSemanal', val)}
                    />
                  </div>
                </div>

                {/* Valor Recebido */}
                <div className="space-y-1 p-1 px-2">
                  <div className="flex justify-between items-center text-xs">
                    <span className="text-gray-400 flex items-center gap-1.5 flex-wrap">
                      <TrendingUp className="w-3.5 h-3.5 text-emerald-400" /> Valor Recebido (+)
                      {hasWeeklyPaymentsInCurrentMonth && (
                        <span className="text-[9px] bg-emerald-500/10 text-emerald-400 px-1.5 py-0.5 rounded-sm font-medium border border-emerald-500/10" title="Calculado automaticamente a partir dos pagamentos semanais deste mês">
                          Auto (Semanas)
                        </span>
                      )}
                      {archivedRevenueInCurrentMonth > 0 && (
                        <span
                          className="text-[9px] bg-blue-500/10 text-blue-300 px-1.5 py-0.5 rounded-sm font-medium border border-blue-500/20"
                          title={`Inclui ${formatBRL(archivedRevenueInCurrentMonth)} de contrato(s) encerrado(s) neste mês apenas para cálculo de lucros e despesas`}
                        >
                          + Encerrado(s)
                        </span>
                      )}
                    </span>
                    <div className="text-emerald-400 font-mono text-sm font-black">
                      {hasWeeklyPaymentsInCurrentMonth || archivedRevenueInCurrentMonth > 0 ? (
                        <span
                          title={
                            archivedRevenueInCurrentMonth > 0
                              ? `Inclui ${formatBRL(archivedRevenueInCurrentMonth)} de contrato(s) encerrado(s) neste mês (não entra no novo contrato)`
                              : 'Calculado a partir de pagamentos semanais deste mês'
                          }
                          className="cursor-help"
                        >
                          {formatBRL(valorRecebido)}
                        </span>
                      ) : (
                        <InlineEdit
                          value={valorRecebido}
                          label="Valor Recebido"
                          onSave={(val) => handleUpdateField('valorRecebido', val)}
                        />
                      )}
                    </div>
                  </div>
                  {archivedRevenueInCurrentMonth > 0 && (
                    <p className="text-[10px] text-blue-300/80 pl-5">
                      Inclui {formatBRL(archivedRevenueInCurrentMonth)} de contrato(s) encerrado(s) no mês (apenas p/ lucros e despesas)
                    </p>
                  )}
                </div>
              </div>

              {/* Saídas / Despesas */}
              <div className="space-y-3 pt-3 border-t border-white/5">
                <button
                  type="button"
                  onClick={() => setIsDespesasFixasExpanded(!isDespesasFixasExpanded)}
                  className="flex justify-between items-center w-full text-left font-bold text-rose-400/90 gap-2 uppercase tracking-wider text-[10px] hover:text-rose-300 transition-colors cursor-pointer py-0.5"
                  title="Clique para alternar Despesas Fixas"
                >
                  <span className="flex items-center gap-1.5">
                    <span>Despesas Fixas (-)</span>
                    {(() => {
                      const totalFixas = (financiamento || 0) + (seguro || 0) + (ipva || 0) + (manutencaoPreventiva || 0) + (vehicle.extraExpenses || []).reduce((acc, ex) => acc + (ex.value || 0), 0) + (custoExtra || 0);
                      return totalFixas > 0 ? (
                        <span className="font-mono text-rose-400 text-xs font-black normal-case">
                          ({formatBRL(totalFixas)})
                        </span>
                      ) : (
                        <span className="text-gray-500 text-[10px] normal-case font-normal">(R$ 0,00)</span>
                      );
                    })()}
                  </span>
                  <span className="flex items-center gap-1 text-[10px] text-rose-400 font-semibold bg-rose-500/10 hover:bg-rose-500/20 px-2 py-0.5 rounded-md border border-rose-500/15 shrink-0">
                    {isDespesasFixasExpanded ? 'Recolher' : 'Expandir'}
                    {isDespesasFixasExpanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                  </span>
                </button>

                {isDespesasFixasExpanded && (
                  <div className="pl-2 space-y-2 border-l-2 border-white/10 text-xs">
                  {/* Financiamento */}
                  <div className="py-0.5 text-gray-400 hover:text-white transition-colors">
                    <div className="flex items-center justify-between gap-2">
                      <span className="shrink-0 font-medium text-gray-300">Financiamento (-)</span>
                      <div className="flex items-center gap-1.5 font-mono shrink-0">
                        <InlineEdit
                          value={financiamento}
                          label="Financiamento"
                          onSave={(val) => handleUpdateField('financiamento', val)}
                        />
                        {financiamento > 0 && (
                          <button
                            onClick={() => {
                              if (onShowDeleteConfirm) {
                                onShowDeleteConfirm("Zerar Financiamento?", "Deseja realmente zerar o valor do financiamento deste veículo?", () => handleUpdateField('financiamento', 0));
                              } else if (window.confirm("Deseja zerar o financiamento?")) {
                                handleUpdateField('financiamento', 0);
                              }
                            }}
                            className="text-gray-500 hover:text-rose-400 transition-colors p-0.5 rounded cursor-pointer"
                            title="Zerar Financiamento"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </div>
                    {vehicle.financiamentoParcelasTotais && vehicle.financiamentoParcelasTotais > 0 ? (
                      <div className="mt-1">
                        <button
                          type="button"
                          onClick={() => openParcelasModal('financiamento', 'Financiamento', vehicle.financiamentoParcelasPagas, vehicle.financiamentoParcelasTotais)}
                          className="text-[9px] font-mono bg-amber-500/10 text-amber-300 border border-amber-500/20 px-1.5 py-0.5 rounded-md font-bold hover:bg-amber-500/20 transition-all cursor-pointer flex items-center gap-1 shrink-0"
                          title="Clique para alterar parcelas do financiamento"
                        >
                          <span>Pagas: {vehicle.financiamentoParcelasPagas || 0}</span>
                          <span className="text-amber-500/40">|</span>
                          <span>Faltam: {Math.max(0, vehicle.financiamentoParcelasTotais - (vehicle.financiamentoParcelasPagas || 0))}</span>
                        </button>
                      </div>
                    ) : (
                      financiamento > 0 && (
                        <div className="mt-1">
                          <button
                            type="button"
                            onClick={() => openParcelasModal('financiamento', 'Financiamento', undefined, undefined)}
                            className="text-[9px] font-mono text-gray-500 hover:text-amber-300 transition-colors px-1.5 py-0.5 bg-white/5 hover:bg-white/10 rounded-md border border-white/10 flex items-center gap-1 cursor-pointer shrink-0"
                            title="Definir quantas parcelas foram pagas e quantas faltam"
                          >
                            <Layers className="w-2.5 h-2.5" /> + Parcelas
                          </button>
                        </div>
                      )
                    )}
                  </div>

                  {/* Seguro */}
                  <div className="py-0.5 text-gray-400 hover:text-white transition-colors">
                    <div className="flex items-center justify-between gap-2">
                      <span className="shrink-0 font-medium text-gray-300">Seguro (-)</span>
                      <div className="flex items-center gap-1.5 font-mono shrink-0">
                        <InlineEdit
                          value={seguro}
                          label="Seguro"
                          onSave={(val) => handleUpdateField('seguro', val)}
                        />
                        {seguro > 0 && (
                          <button
                            onClick={() => {
                              if (onShowDeleteConfirm) {
                                onShowDeleteConfirm("Zerar Seguro?", "Deseja realmente zerar o valor do seguro deste veículo?", () => handleUpdateField('seguro', 0));
                              } else if (window.confirm("Deseja zerar o seguro?")) {
                                handleUpdateField('seguro', 0);
                              }
                            }}
                            className="text-gray-500 hover:text-rose-400 transition-colors p-0.5 rounded cursor-pointer"
                            title="Zerar Seguro"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </div>
                    {vehicle.seguroParcelasTotais && vehicle.seguroParcelasTotais > 0 ? (
                      <div className="mt-1">
                        <button
                          type="button"
                          onClick={() => openParcelasModal('seguro', 'Seguro', vehicle.seguroParcelasPagas, vehicle.seguroParcelasTotais)}
                          className="text-[9px] font-mono bg-amber-500/10 text-amber-300 border border-amber-500/20 px-1.5 py-0.5 rounded-md font-bold hover:bg-amber-500/20 transition-all cursor-pointer flex items-center gap-1 shrink-0"
                          title="Clique para alterar parcelas do seguro"
                        >
                          <span>Pagas: {vehicle.seguroParcelasPagas || 0}</span>
                          <span className="text-amber-500/40">|</span>
                          <span>Faltam: {Math.max(0, vehicle.seguroParcelasTotais - (vehicle.seguroParcelasPagas || 0))}</span>
                        </button>
                      </div>
                    ) : (
                      seguro > 0 && (
                        <div className="mt-1">
                          <button
                            type="button"
                            onClick={() => openParcelasModal('seguro', 'Seguro', undefined, undefined)}
                            className="text-[9px] font-mono text-gray-500 hover:text-amber-300 transition-colors px-1.5 py-0.5 bg-white/5 hover:bg-white/10 rounded-md border border-white/10 flex items-center gap-1 cursor-pointer shrink-0"
                            title="Definir quantas parcelas foram pagas e quantas faltam"
                          >
                            <Layers className="w-2.5 h-2.5" /> + Parcelas
                          </button>
                        </div>
                      )
                    )}
                  </div>

                  {/* IPVA */}
                  <div className="py-0.5 text-gray-400 hover:text-white transition-colors">
                    <div className="flex items-center justify-between gap-2">
                      <span className="shrink-0 font-medium text-gray-300">IPVA (-)</span>
                      <div className="flex items-center gap-1.5 font-mono shrink-0">
                        <InlineEdit
                          value={ipva}
                          label="IPVA"
                          onSave={(val) => handleUpdateField('ipva', val)}
                        />
                        {ipva > 0 && (
                          <button
                            onClick={() => {
                              if (onShowDeleteConfirm) {
                                onShowDeleteConfirm("Zerar IPVA?", "Deseja realmente zerar o valor do IPVA deste veículo?", () => handleUpdateField('ipva', 0));
                              } else if (window.confirm("Deseja zerar o IPVA?")) {
                                handleUpdateField('ipva', 0);
                              }
                            }}
                            className="text-gray-500 hover:text-rose-400 transition-colors p-0.5 rounded cursor-pointer"
                            title="Zerar IPVA"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </div>
                    {vehicle.ipvaParcelasTotais && vehicle.ipvaParcelasTotais > 0 ? (
                      <div className="mt-1">
                        <button
                          type="button"
                          onClick={() => openParcelasModal('ipva', 'IPVA', vehicle.ipvaParcelasPagas, vehicle.ipvaParcelasTotais)}
                          className="text-[9px] font-mono bg-amber-500/10 text-amber-300 border border-amber-500/20 px-1.5 py-0.5 rounded-md font-bold hover:bg-amber-500/20 transition-all cursor-pointer flex items-center gap-1 shrink-0"
                          title="Clique para alterar parcelas do IPVA"
                        >
                          <span>Pagas: {vehicle.ipvaParcelasPagas || 0}</span>
                          <span className="text-amber-500/40">|</span>
                          <span>Faltam: {Math.max(0, vehicle.ipvaParcelasTotais - (vehicle.ipvaParcelasPagas || 0))}</span>
                        </button>
                      </div>
                    ) : (
                      ipva > 0 && (
                        <div className="mt-1">
                          <button
                            type="button"
                            onClick={() => openParcelasModal('ipva', 'IPVA', undefined, undefined)}
                            className="text-[9px] font-mono text-gray-500 hover:text-amber-300 transition-colors px-1.5 py-0.5 bg-white/5 hover:bg-white/10 rounded-md border border-white/10 flex items-center gap-1 cursor-pointer shrink-0"
                            title="Definir quantas parcelas foram pagas e quantas faltam"
                          >
                            <Layers className="w-2.5 h-2.5" /> + Parcelas
                          </button>
                        </div>
                      )
                    )}
                  </div>

                  {/* Manutenção Preventiva */}
                  <div className="py-0.5 text-gray-400 hover:text-white transition-colors">
                    <div className="flex items-center justify-between gap-2">
                      <span className="shrink-0 font-medium text-gray-300">Manut. Preventiva (-)</span>
                      <div className="flex items-center gap-1.5 font-mono shrink-0">
                        <InlineEdit
                          value={manutencaoPreventiva}
                          label="Manutenção Preventiva"
                          onSave={(val) => handleUpdateField('manutencaoPreventiva', val)}
                        />
                        {manutencaoPreventiva > 0 && (
                          <button
                            onClick={() => {
                              if (onShowDeleteConfirm) {
                                onShowDeleteConfirm("Zerar Manutenção?", "Deseja realmente zerar o valor da manutenção preventiva deste veículo?", () => handleUpdateField('manutencaoPreventiva', 0));
                              } else if (window.confirm("Deseja zerar a manutenção preventiva?")) {
                                handleUpdateField('manutencaoPreventiva', 0);
                              }
                            }}
                            className="text-gray-500 hover:text-rose-400 transition-colors p-0.5 rounded cursor-pointer"
                            title="Zerar Manutenção Preventiva"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </div>
                    {vehicle.manutencaoParcelasTotais && vehicle.manutencaoParcelasTotais > 0 ? (
                      <div className="mt-1">
                        <button
                          type="button"
                          onClick={() => openParcelasModal('manutencao', 'Manutenção Preventiva', vehicle.manutencaoParcelasPagas, vehicle.manutencaoParcelasTotais)}
                          className="text-[9px] font-mono bg-amber-500/10 text-amber-300 border border-amber-500/20 px-1.5 py-0.5 rounded-md font-bold hover:bg-amber-500/20 transition-all cursor-pointer flex items-center gap-1 shrink-0"
                          title="Clique para alterar parcelas da Manutenção Preventiva"
                        >
                          <span>Pagas: {vehicle.manutencaoParcelasPagas || 0}</span>
                          <span className="text-amber-500/40">|</span>
                          <span>Faltam: {Math.max(0, vehicle.manutencaoParcelasTotais - (vehicle.manutencaoParcelasPagas || 0))}</span>
                        </button>
                      </div>
                    ) : (
                      manutencaoPreventiva > 0 && (
                        <div className="mt-1">
                          <button
                            type="button"
                            onClick={() => openParcelasModal('manutencao', 'Manutenção Preventiva', undefined, undefined)}
                            className="text-[9px] font-mono text-gray-500 hover:text-amber-300 transition-colors px-1.5 py-0.5 bg-white/5 hover:bg-white/10 rounded-md border border-white/10 flex items-center gap-1 cursor-pointer shrink-0"
                            title="Definir quantas parcelas foram pagas e quantas faltam"
                          >
                            <Layers className="w-2.5 h-2.5" /> + Parcelas
                          </button>
                        </div>
                      )
                    )}
                  </div>

                  {/* Outras Despesas Fixas (extraExpenses) */}
                  {(vehicle.extraExpenses || []).map((exp) => {
                    const getDynamicParcela = () => {
                      if (!exp.parcelasTotais || exp.parcelasTotais <= 0) return null;
                      if (!exp.startDate || selectedMonth === undefined || selectedYear === undefined) {
                        return { current: exp.parcelasPagas || 0, total: exp.parcelasTotais };
                      }
                      
                      const [startYear, startMonth] = exp.startDate.split('-').map(Number);
                      const monthsDiff = (selectedYear - startYear) * 12 + (selectedMonth - (startMonth - 1));
                      const parcelaBase = exp.parcelasPagas || 1;
                      const current = parcelaBase + monthsDiff;
                      
                      return { current, total: exp.parcelasTotais };
                    };

                    const parcelaInfo = getDynamicParcela();
                    const isOver = parcelaInfo && parcelaInfo.current > parcelaInfo.total;
                    const isBefore = parcelaInfo && parcelaInfo.current < 1;
                    
                    if (isOver || isBefore) return null;

                    return (
                      <div key={exp.id} className="py-0.5 text-gray-400 hover:text-white transition-colors group">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex flex-col truncate">
                            <span className="truncate max-w-[140px] font-medium text-gray-300">{exp.label || 'Outra Despesa'} (-)</span>
                            {parcelaInfo ? (
                              <span className="text-[9px] font-mono text-amber-500/70 font-bold">
                                Parc: {parcelaInfo.current}/{parcelaInfo.total} (Faltam {Math.max(0, parcelaInfo.total - parcelaInfo.current)})
                              </span>
                            ) : null}
                          </div>
                          <div className="flex items-center gap-1.5 font-mono shrink-0">
                            <span className="text-gray-300 text-xs font-bold">
                              {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(exp.value || 0)}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                const confirmAction = () => {
                                  const updated = (vehicle.extraExpenses || []).filter((e) => e.id !== exp.id);
                                  onUpdateVehicle({
                                    ...vehicle,
                                    extraExpenses: updated,
                                    custoExtra: updated.reduce((s, e) => s + (e.value || 0), 0),
                                  });
                                };
                                if (onShowDeleteConfirm) {
                                  onShowDeleteConfirm("Excluir Despesa Fixa?", `Deseja realmente excluir a despesa "${exp.label}"?`, confirmAction);
                                } else if (window.confirm("Deseja excluir esta despesa fixa?")) {
                                  confirmAction();
                                }
                              }}
                              className="text-gray-500 hover:text-rose-400 transition-colors p-0.5 rounded cursor-pointer"
                              title="Excluir esta despesa"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}

                  {/* Fallback for old single custoExtra field if no extraExpenses exist */}
                  {(!vehicle.extraExpenses || vehicle.extraExpenses.length === 0) && custoExtra > 0 && (
                    <div className="py-0.5 text-gray-400 hover:text-white transition-colors">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate max-w-[140px] font-medium text-gray-300">{custoExtraLabel} (-)</span>
                        <div className="flex items-center gap-1.5 font-mono shrink-0">
                          <InlineEdit
                            value={custoExtra}
                            label={custoExtraLabel}
                            onSave={(val) => handleUpdateField('custoExtra', val)}
                          />
                          <button
                            onClick={() => {
                              if (onShowDeleteConfirm) {
                                onShowDeleteConfirm("Zerar Custo Extra?", "Deseja realmente zerar o valor do custo extra deste veículo?", () => handleUpdateField('custoExtra', 0));
                              } else if (window.confirm("Deseja zerar o custo extra?")) {
                                handleUpdateField('custoExtra', 0);
                              }
                            }}
                            className="text-gray-500 hover:text-rose-400 transition-colors p-0.5 rounded cursor-pointer"
                            title="Zerar Custo Extra"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                      {(() => {
                        const parsed = parseInstallmentInfo(custoExtraLabel);
                        const pagas = vehicle.custoExtraParcelasPagas ?? parsed?.pagas ?? 0;
                        const totais = vehicle.custoExtraParcelasTotais ?? parsed?.total ?? 0;
                        
                        if (totais > 0) {
                          return (
                            <div className="mt-1">
                              <button
                                type="button"
                                onClick={() => openParcelasModal('custoExtra', custoExtraLabel, pagas, totais)}
                                className="text-[9px] font-mono bg-amber-500/10 text-amber-300 border border-amber-500/20 px-1.5 py-0.5 rounded-md font-bold hover:bg-amber-500/20 transition-all cursor-pointer flex items-center gap-1 shrink-0"
                                title="Clique para alterar parcelas"
                              >
                                <span>Pagas: {pagas}</span>
                                <span className="text-amber-500/40">|</span>
                                <span>Faltam: {Math.max(0, totais - pagas)}</span>
                              </button>
                            </div>
                          );
                        }
                        return (
                          <div className="mt-1">
                            <button
                              type="button"
                              onClick={() => openParcelasModal('custoExtra', custoExtraLabel, undefined, undefined)}
                              className="text-[9px] font-mono text-gray-500 hover:text-amber-300 transition-colors px-1.5 py-0.5 bg-white/5 hover:bg-white/10 rounded-md border border-white/10 flex items-center gap-1 cursor-pointer shrink-0"
                              title="Definir quantas parcelas foram pagas e quantas faltam"
                            >
                              <Layers className="w-2.5 h-2.5" /> + Parcelas
                            </button>
                          </div>
                        );
                      })()}
                    </div>
                  )}
                </div>
                )}

                {/* Manutenções do Mês */}
                {vehicleMaintenancesInCurrentMonth.length > 0 && (
                  <div className="pt-2 border-t border-white/5 space-y-1.5">
                    <div className="flex justify-between items-center text-[10px] font-bold text-blue-400 uppercase tracking-wider">
                      <span>Manutenções do Mês ({vehicleMaintenancesInCurrentMonth.length})</span>
                    </div>
                    <div className="space-y-1 pr-0.5">
                      {vehicleMaintenancesInCurrentMonth.map((maint) => {
                        const inst = parseInstallmentInfo(maint.description);
                        return (
                          <div key={maint.id} className="flex justify-between items-center text-xs bg-blue-500/5 p-1.5 px-2 rounded-md group hover:bg-blue-500/10 border border-blue-500/10">
                            <div className="flex flex-col min-w-0 pr-2">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="text-blue-300 font-medium truncate" title={maint.description}>
                                  🛠️ [{maint.type}] {maint.description}
                                </span>
                                {inst && (
                                  <span className="text-[10px] font-mono bg-blue-500/10 text-blue-300 border border-blue-500/20 px-1.5 py-0.5 rounded font-bold shrink-0">
                                    Pagas: {inst.pagas} | Faltam: {inst.faltam}
                                  </span>
                                )}
                              </div>
                              <span className="text-[9px] text-gray-400 font-mono">
                                {new Date(maint.date + 'T12:00:00').toLocaleDateString('pt-BR')} {maint.shopName ? `• ${maint.shopName}` : ''}
                              </span>
                            </div>
                            <div className="flex items-center gap-2 shrink-0 font-mono">
                              <span className="text-rose-400 font-semibold text-xs">-{formatBRL(maint.cost)}</span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Despesas Eventuais do Veículo */}
                <div className="pt-2 border-t border-white/5 space-y-1.5">
                  <div className="flex justify-between items-center text-[10px] font-bold text-gray-400 uppercase tracking-wider">
                    <span>Despesas Eventuais ({vehicleExpenses.length})</span>
                  </div>

                  {vehicleExpenses.length > 0 ? (
                    <div className="space-y-1 pr-0.5">
                      {vehicleExpenses.map((expense) => {
                        const inst = parseInstallmentInfo(expense.description);
                        return (
                          <div key={expense.id} className="flex justify-between items-center text-xs bg-white/[0.02] p-1.5 px-2 rounded-md group hover:bg-white/[0.04]">
                            <div className="flex flex-col min-w-0 pr-2">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="text-gray-300 font-medium truncate" title={expense.description}>{expense.description}</span>
                                {inst && (
                                  <span className="text-[10px] font-mono bg-amber-500/10 text-amber-300 border border-amber-500/20 px-1.5 py-0.5 rounded font-bold shrink-0">
                                    Pagas: {inst.pagas} | Faltam: {inst.faltam}
                                  </span>
                                )}
                              </div>
                              <span className="text-[9px] text-gray-500 font-mono">
                                {new Date(expense.date + 'T12:00:00').toLocaleDateString('pt-BR')}
                              </span>
                            </div>
                            <div className="flex items-center gap-2 shrink-0 font-mono">
                              <span className="text-rose-400 font-semibold text-xs">-{formatBRL(expense.cost)}</span>
                              <button
                                onClick={() => {
                                  if (onShowDeleteConfirm) {
                                    onShowDeleteConfirm("Excluir Despesa?", `Deseja realmente excluir a despesa "${expense.description}" no valor de ${formatBRL(expense.cost)}?`, () => onDeleteExpense(expense.id));
                                  } else if (window.confirm("Deseja realmente excluir esta despesa?")) {
                                    onDeleteExpense(expense.id);
                                  }
                                }}
                                className="text-gray-500 hover:text-rose-400 transition-colors p-0.5 rounded cursor-pointer"
                                title="Excluir despesa"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="text-[10px] text-gray-500 italic py-1">Nenhuma despesa eventual registrada neste mês.</p>
                  )}
                </div>

                {/* Total Despesas + Botão + Novo */}
                <div className="flex justify-between items-center text-xs pt-2 border-t border-white/5">
                  <span className="text-gray-300 flex items-center gap-1.5 font-bold">
                    <TrendingDown className="w-3.5 h-3.5 text-rose-400" /> Total Despesas (-)
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="font-black text-rose-400 font-mono text-sm">{formatBRL(totalDespesas)}</span>
                    <button
                      type="button"
                      onClick={() => setShowAddExpense(!showAddExpense)}
                      className="text-xs text-amber-400 hover:text-amber-300 font-bold px-2.5 py-1 bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 rounded-lg flex items-center gap-1.5 cursor-pointer transition-all shadow-xs"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>{showAddExpense ? 'Fechar' : 'Novo'}</span>
                    </button>
                  </div>
                </div>

                {/* Form de Nova Despesa (Fixa ou Eventual com Data Inicial e Parcelamento em até 60x) */}
                {showAddExpense && (
                  <div className="p-3 bg-neutral-900 rounded-xl border border-amber-500/30 space-y-2.5 text-[11px] animate-in slide-in-from-top-1 duration-100 shadow-xl my-2">
                    <div className="flex items-center justify-between border-b border-white/10 pb-1.5">
                      <span className="text-xs font-bold text-amber-300">Nova Despesa</span>
                      <span className="text-[9px] text-gray-400">Escolha Fixa ou Eventual</span>
                    </div>

                    {/* Seletor Tipo: Eventual vs Fixa */}
                    <div className="flex bg-black/60 p-1 rounded-lg border border-white/10 gap-1">
                      <button
                        type="button"
                        onClick={() => setExpenseType('eventual')}
                        className={`flex-1 py-1.5 px-2.5 rounded-md text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                          expenseType === 'eventual'
                            ? 'bg-blue-600 text-white shadow-md'
                            : 'text-gray-400 hover:text-white hover:bg-white/5'
                        }`}
                      >
                        <span>Despesa Eventual</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setExpenseType('fixa')}
                        className={`flex-1 py-1.5 px-2.5 rounded-md text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                          expenseType === 'fixa'
                            ? 'bg-amber-600 text-white shadow-md'
                            : 'text-gray-400 hover:text-white hover:bg-white/5'
                        }`}
                      >
                        <span>Despesa Fixa</span>
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="text-[9px] text-gray-400 font-bold uppercase tracking-wider block mb-1">
                          {expenseType === 'fixa' ? 'Nome da Despesa Fixa' : 'Descrição'}
                        </label>
                        <input
                          type="text"
                          placeholder={expenseType === 'fixa' ? 'Ex: Seguro, IPVA, Rastreamento...' : 'Ex: Pneus, Funilaria, Conserto...'}
                          value={newExpenseDesc}
                          onChange={(e) => setNewExpenseDesc(e.target.value ? e.target.value.charAt(0).toUpperCase() + e.target.value.slice(1) : '')}
                          className="w-full text-xs bg-black border border-white/15 rounded-lg px-2.5 py-1.5 text-white focus:outline-hidden focus:border-amber-500"
                          autoFocus
                        />
                      </div>
                      <div>
                        <label className="text-[9px] text-gray-400 font-bold uppercase tracking-wider block mb-1">
                          {expenseType === 'fixa' ? 'Valor Mensal (R$)' : 'Valor (R$)'}
                        </label>
                        <CurrencyInput
                          placeholder="0,00"
                          value={newExpenseAmount}
                          onChange={setNewExpenseAmount}
                          className="w-full text-xs bg-black border border-white/15 rounded-lg px-2.5 py-1.5 text-white focus:outline-hidden font-mono focus:border-amber-500"
                        />
                      </div>
                    </div>

                    {/* Opção de Parcelamento em até 60x */}
                    <div className="p-2 bg-white/[0.03] border border-white/10 rounded-lg space-y-2">
                      <div className="flex items-center justify-between">
                        <label className="flex items-center gap-2 cursor-pointer text-xs font-bold text-amber-300">
                          <input
                            type="checkbox"
                            checked={isExpenseParcelado}
                            onChange={(e) => setIsExpenseParcelado(e.target.checked)}
                            className="w-4 h-4 rounded border-white/20 bg-black text-amber-500 focus:ring-amber-500 cursor-pointer"
                          />
                          <span>Parcelar em até 60x?</span>
                        </label>
                        {isExpenseParcelado && (
                          <span className="text-[10px] text-amber-400 font-mono font-bold bg-amber-500/10 px-2 py-0.5 rounded border border-amber-500/20">
                            {expenseInstallments}x parcelas
                          </span>
                        )}
                      </div>

                      {isExpenseParcelado && (
                        <div className="grid grid-cols-2 gap-2 pt-1.5 border-t border-white/10 animate-in fade-in duration-150">
                          <div>
                            <label className="text-[9px] text-gray-400 font-semibold uppercase tracking-wider block mb-1">
                              Nº de Parcelas
                            </label>
                            <select
                              value={expenseInstallments}
                              onChange={(e) => setExpenseInstallments(Number(e.target.value))}
                              className="w-full text-xs bg-black border border-white/15 rounded-lg px-2 py-1 text-white focus:outline-hidden font-mono"
                            >
                              {[2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 18, 24, 36, 48, 60].map((n) => (
                                <option key={n} value={n}>{n}x parcelas</option>
                              ))}
                            </select>
                          </div>

                          <div>
                            <label className="text-[9px] text-gray-400 font-semibold uppercase tracking-wider block mb-1">
                              Cálculo do Valor
                            </label>
                            <select
                              value={expenseInstallmentMode}
                              onChange={(e) => setExpenseInstallmentMode(e.target.value as 'total' | 'parcela')}
                              className="w-full text-xs bg-black border border-white/15 rounded-lg px-2 py-1 text-white focus:outline-hidden"
                            >
                              <option value="total">Valor Total</option>
                              <option value="parcela">Valor por Parcela</option>
                            </select>
                          </div>
                        </div>
                      )}

                      {isExpenseParcelado && newExpenseAmount > 0 && (
                        <div className="text-[10px] text-amber-300 font-medium bg-amber-500/10 p-1.5 rounded border border-amber-500/20">
                          💡 {expenseInstallments} parcelas de <strong>R$ {
                            (expenseInstallmentMode === 'total' 
                              ? (newExpenseAmount / expenseInstallments) 
                              : newExpenseAmount
                            ).toFixed(2).replace('.', ',')
                          }</strong> (1 por mês)
                        </div>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="text-[9px] text-gray-400 font-bold uppercase tracking-wider block mb-1">Data Inicial</label>
                        <input
                          type="date"
                          value={newExpenseDate}
                          onChange={(e) => setNewExpenseDate(e.target.value)}
                          className="w-full text-xs bg-black border border-white/15 rounded-lg px-2 py-1.5 text-white focus:outline-hidden font-mono"
                        />
                      </div>
                      <div className="flex items-end justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setShowAddExpense(false);
                            setNewExpenseDesc('');
                            setNewExpenseAmount(0);
                            setIsExpenseParcelado(false);
                          }}
                          className="px-2 py-1 text-xs text-gray-400 hover:text-white cursor-pointer"
                        >
                          Cancelar
                        </button>
                        <button
                          type="button"
                          onClick={handleSaveExpense}
                          className={`px-3 py-1.5 text-white font-bold rounded-lg transition-colors text-xs shadow-md cursor-pointer ${
                            expenseType === 'fixa'
                              ? 'bg-amber-600 hover:bg-amber-500 shadow-amber-600/20'
                              : 'bg-blue-600 hover:bg-blue-500 shadow-blue-600/20'
                          }`}
                        >
                          {expenseType === 'fixa'
                            ? 'Salvar Despesa Fixa'
                            : isExpenseParcelado
                            ? `Lançar ${expenseInstallments}x`
                            : 'Adicionar Eventual'}
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Resultado Líquido (Quanto Sobra) */}
              <div className={`p-3.5 rounded-xl flex justify-between items-center mt-3 ${sobra >= 0 ? 'bg-emerald-500/10 border border-emerald-500/20 shadow-xs' : 'bg-rose-500/10 border border-rose-500/20 shadow-xs'}`}>
                <span className="text-xs font-bold text-white flex items-center gap-2">
                  <Wallet className="w-4 h-4 text-blue-400" /> Quanto Sobra
                </span>
                <span className={`text-base font-black font-mono ${sobra >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                  {formatBRL(sobra)}
                </span>
              </div>

              {/* Sugestão 3: Rentabilidade & ROI (Histórico Acumulado) */}
              <div className="bg-blue-600/5 border border-blue-500/20 rounded-xl p-4 space-y-3 mt-4">
                <div className="flex justify-between items-center border-b border-blue-500/10 pb-2">
                  <span className="text-[10px] font-bold text-blue-400 uppercase tracking-wider flex items-center gap-1.5">
                    <BarChart3 className="w-3.5 h-3.5" /> Rentabilidade & ROI (Total)
                  </span>
                </div>
                
                {(() => {
                  const lifetimeRevenue = getVehicleTotalLifetimeRevenue(liveVehicle, finalizedContracts);
                  const lifetimeMaint = maintenanceLogs.reduce((sum, log) => sum + (log.cost || 0), 0);
                  const lifetimeExp = vehicleExpenses.reduce((sum, exp) => sum + (exp.cost || 0), 0);
                  const lifetimeSinistro = sinistroLogs.reduce((sum, s) => sum + (s.repairCost || 0), 0);
                  
                  // Simple monthly cost projection for ROI (Fixed costs * months active)
                  const earliestStartIso = getVehicleEarliestStartDate(liveVehicle, finalizedContracts);
                  const start = new Date(earliestStartIso + 'T00:00:00');
                  const now = new Date();
                  const monthsDiff = Math.max(1, (now.getFullYear() - start.getFullYear()) * 12 + (now.getMonth() - start.getMonth()));
                  
                  const lifetimeFixedCosts = (financiamento + seguro + ipva + manutencaoPreventiva) * monthsDiff;
                  const totalLifetimeCosts = lifetimeMaint + lifetimeExp + lifetimeSinistro + lifetimeFixedCosts;
                  const netLifetimeProfit = lifetimeRevenue - totalLifetimeCosts;
                  const roiPercent = totalLifetimeCosts > 0 ? (netLifetimeProfit / totalLifetimeCosts) * 100 : 0;

                  return (
                    <div className="space-y-3">
                      <div className="grid grid-cols-2 gap-3">
                        <div className="space-y-1">
                          <p className="text-[9px] text-gray-500 uppercase font-bold">Receita Total</p>
                          <p className="text-xs font-mono text-emerald-400 font-bold">{formatBRL(lifetimeRevenue)}</p>
                        </div>
                        <div className="space-y-1 text-right">
                          <p className="text-[9px] text-gray-500 uppercase font-bold">Custo Total</p>
                          <p className="text-xs font-mono text-rose-400 font-bold">{formatBRL(totalLifetimeCosts)}</p>
                        </div>
                      </div>
                      
                      <div className="p-2.5 bg-black/40 rounded-lg border border-white/5 flex justify-between items-center">
                        <div className="space-y-0.5">
                          <p className="text-[9px] text-gray-400 uppercase font-bold">ROI Acumulado</p>
                          <p className={`text-sm font-black font-mono ${roiPercent >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                            {roiPercent.toFixed(1)}%
                          </p>
                        </div>
                        <div className="text-right space-y-0.5">
                          <p className="text-[9px] text-gray-400 uppercase font-bold">Lucro Líquido</p>
                          <p className={`text-sm font-black font-mono ${netLifetimeProfit >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                            {formatBRL(netLifetimeProfit)}
                          </p>
                        </div>
                      </div>
                      
                      <p className="text-[8px] text-gray-500 leading-tight italic">
                        * O ROI é calculado somando todas as receitas (aluguéis) e subtraindo todos os custos (manutenção, fixos mensais e sinistros) desde {formatDateBR(vehicle.startDate)}.
                      </p>
                    </div>
                  );
                })()}
              </div>
            </div>

            {/* Caução de Garantia Section (Escondido por padrão, expande ao clicar) */}
            <div className="bg-white/[0.02] p-4 rounded-xl border border-white/5 space-y-3 relative mb-4">
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center text-xs pb-2 border-b border-white/5 gap-2">
                <button 
                  type="button"
                  onClick={() => setIsCaucaoExpanded(!isCaucaoExpanded)}
                  className="flex justify-between items-center w-full text-left font-bold text-gray-300 gap-2 uppercase tracking-wider text-[10px] hover:text-white transition-colors cursor-pointer py-0.5"
                  title="Clique para alternar a Caução"
                >
                  <span className="flex flex-wrap items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" /> 
                    <span>Caução de Garantia</span>
                    <span className="text-[9px] text-gray-400 font-normal lowercase">(Informativo - Não somar)</span>
                    {(() => {
                      const totalPaidPromises = (vehicle.promisePayments || [])
                        .filter(p => p.isPaid)
                        .reduce((acc, p) => acc + (p.amount || 0), 0);
                      const totalCaucao = (vehicle.caucaoValor || 0) + totalPaidPromises;
                      
                      return totalCaucao > 0 ? (
                        <span className="font-mono text-emerald-400 text-xs font-black normal-case">
                          ({formatBRL(totalCaucao)})
                        </span>
                      ) : (
                        <span className="text-gray-500 text-[10px] normal-case font-normal">
                          (Não cadastrado)
                        </span>
                      );
                    })()}
                  </span>
                  <span className="flex items-center gap-1 text-[10px] text-blue-400 font-semibold bg-blue-500/10 hover:bg-blue-500/20 px-2.5 py-1 rounded-md border border-blue-500/15 shrink-0">
                    {isCaucaoExpanded ? 'Recolher' : 'Caução'}
                    {isCaucaoExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                  </span>
                </button>
              </div>

              {isCaucaoExpanded && (
                <div className="space-y-3 pt-1 animate-in slide-in-from-top-1 duration-150">
                  <div className="bg-emerald-500/10 border border-emerald-500/20 rounded-xl p-2.5 text-[11px] text-emerald-300 flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span>
                      <strong>Garantia Caução:</strong> O valor total do caução (depósito inicial + promessas pagas) é mantido exclusivamente como garantia e <strong>nunca é somado</strong> à receita ou aos pagamentos semanais.
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {/* Valor do Caução */}
                    <div className="bg-white/[0.01] p-3 rounded-xl border border-white/5 flex flex-col justify-between hover:border-white/10 transition-colors">
                      {(() => {
                        const totalPaidPromises = (vehicle.promisePayments || [])
                          .filter(p => p.isPaid)
                          .reduce((acc, p) => acc + (p.amount || 0), 0);
                        const totalCaucao = (vehicle.caucaoValor || 0) + totalPaidPromises;

                        return (
                          <>
                            <div className="flex items-center justify-between mb-1">
                              <span className="text-[10px] text-gray-400 font-semibold">
                                {totalPaidPromises > 0 ? 'Caução Total (Inicial + Promessas)' : 'Valor do Caução'}
                              </span>
                              {totalPaidPromises > 0 && (
                                <span className="text-[9px] text-emerald-400 font-bold bg-emerald-500/10 px-1.5 py-0.5 rounded border border-emerald-500/20 font-mono">
                                  +{formatBRL(totalPaidPromises)} em promessas
                                </span>
                              )}
                            </div>

                            <div className="flex items-center justify-between">
                              <span className="text-gray-500"><DollarSign className="w-3.5 h-3.5 text-emerald-500" /></span>
                              {totalPaidPromises > 0 ? (
                                <span className="font-mono text-base font-extrabold text-emerald-400">
                                  {formatBRL(totalCaucao)}
                                </span>
                              ) : (
                                <InlineEdit
                                  value={vehicle.caucaoValor || 0}
                                  label="Valor do Caução"
                                  onSave={(val) => {
                                    onUpdateVehicle({
                                      ...vehicle,
                                      caucaoValor: val
                                    });
                                  }}
                                />
                              )}
                            </div>

                            {totalPaidPromises > 0 && (
                              <div className="pt-2 mt-2 border-t border-white/5 flex items-center justify-between text-[10px] text-gray-400">
                                <span className="flex items-center gap-1">
                                  <span>Inicial:</span>
                                  <span className="font-mono text-gray-300">{formatBRL(vehicle.caucaoValor || 0)}</span>
                                </span>
                                <div className="flex items-center gap-1">
                                  <span className="text-[9px] text-gray-500">Editar inicial:</span>
                                  <InlineEdit
                                    value={vehicle.caucaoValor || 0}
                                    label="Caução Pago Inicial"
                                    onSave={(val) => {
                                      onUpdateVehicle({
                                        ...vehicle,
                                        caucaoValor: val
                                      });
                                    }}
                                  />
                                </div>
                              </div>
                            )}
                          </>
                        );
                      })()}
                    </div>
                    {/* Botão de Promessa de Pagamento */}
                    <div className="bg-white/[0.01] p-3 rounded-xl border border-white/5">
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-[10px] text-gray-400 font-semibold block">Promessas de Pagamento (Caução)</span>
                        <div className="flex items-center gap-1.5">
                          {vehicle.promisePayments && vehicle.promisePayments.some(p => p.isPaid) && (
                            <button
                              type="button"
                              onClick={() => setShowPromiseHistory(!showPromiseHistory)}
                              className="text-[9px] text-emerald-300 hover:text-white bg-emerald-500/10 hover:bg-emerald-500/20 px-2 py-0.5 rounded border border-emerald-500/20 transition-colors cursor-pointer flex items-center gap-1"
                              title="Ver histórico de quando cada promessa foi paga"
                            >
                              <History className="w-3 h-3 text-emerald-400" />
                              <span>{showPromiseHistory ? 'Ocultar Histórico' : 'Histórico de Pagos'}</span>
                            </button>
                          )}
                          {vehicle.promisePayments && vehicle.promisePayments.length > 0 && (
                            <span className="text-[9px] text-emerald-400 bg-emerald-500/10 px-1.5 py-0.5 rounded border border-emerald-500/20 font-mono">
                              {vehicle.promisePayments.filter(p => p.isPaid).length}/{vehicle.promisePayments.length} pagas
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Histórico Consolidado de Pagamentos de Promessas */}
                      {showPromiseHistory && vehicle.promisePayments && (
                        <div className="p-2.5 bg-emerald-950/20 border border-emerald-500/20 rounded-xl space-y-1.5 mb-2.5 animate-in slide-in-from-top-1 duration-150">
                          <div className="flex items-center justify-between text-[11px] font-bold text-emerald-300 border-b border-emerald-500/20 pb-1">
                            <span className="flex items-center gap-1">
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                              <span>Histórico de Pagamentos Recebidos</span>
                            </span>
                            <span className="font-mono text-xs">
                              {formatBRL(vehicle.promisePayments.filter(p => p.isPaid).reduce((acc, p) => acc + (p.amount || 0), 0))}
                            </span>
                          </div>
                          <div className="space-y-1 max-h-36 overflow-y-auto scrollbar-thin">
                            {vehicle.promisePayments.filter(p => p.isPaid).map((p, idx) => (
                              <div key={p.id || idx} className="flex justify-between items-center text-[10px] text-gray-300 bg-black/40 px-2 py-1 rounded border border-white/5">
                                <div>
                                  <span className="font-bold text-white">Parcela {idx + 1}:</span> {formatBRL(p.amount)}
                                  <span className="text-gray-400 block text-[9px]">Vencimento previsto: {p.date}</span>
                                </div>
                                <div className="text-right">
                                  <span className="text-emerald-400 font-semibold block">✓ Pago</span>
                                  <span className="text-[9px] text-gray-400 font-mono">{p.paidAt || 'Data não registrada'}</span>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      <div className="space-y-2">
                        {(!vehicle.promisePayments || vehicle.promisePayments.length === 0) && !showAddPromise && !showBatchPromise && (
                          <p className="text-[10px] text-gray-500 italic py-1">Nenhuma promessa de pagamento registrada.</p>
                        )}

                        {vehicle.promisePayments?.map((p, idx) => {
                          const dateParts = (p.date || '').split('-');
                          const formattedDate = dateParts.length === 3 
                            ? `${dateParts[2]}/${dateParts[1]}/${dateParts[0]}`
                            : p.date;

                          return (
                            <div key={p.id || idx} className={`flex flex-col gap-1 text-xs p-2.5 rounded-lg border transition-all ${p.isPaid ? 'bg-emerald-950/20 border-emerald-500/20' : 'bg-white/[0.03] border-white/10 hover:border-white/20'}`}>
                              <div className="flex justify-between items-center gap-2">
                                <div className="flex flex-col min-w-0">
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    <span className="text-[10px] font-bold font-mono bg-white/10 px-1.5 py-0.5 rounded text-gray-300">
                                      #{idx + 1}
                                    </span>
                                    <span className={`font-mono text-xs ${p.isPaid ? 'line-through text-gray-400' : 'text-white font-bold'}`}>
                                      📅 {formattedDate} — R$ {(p.amount || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                    </span>
                                    {p.isPartial && (
                                      <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/30">
                                        Parcial
                                      </span>
                                    )}
                                    {!p.isPaid && p.isResidual && (
                                      <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-orange-500/20 text-orange-300 border border-orange-500/30">
                                        Residual
                                      </span>
                                    )}
                                  </div>
                                  {p.isPaid && (
                                    <span className="text-[10px] text-emerald-400 flex items-center gap-1 font-sans mt-0.5">
                                      <CheckCircle2 className="w-3 h-3 text-emerald-400 shrink-0" />
                                      <span>
                                        {p.isPartial ? 'Pago parcial em: ' : 'Pago em: '}
                                        <strong className="font-mono text-emerald-300">{p.paidAt || 'Registrado'}</strong>
                                      </span>
                                    </span>
                                  )}
                                </div>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  {!p.isPaid && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const driverPhone = vehicle.driverPhone || '';
                                        const msg = `Olá, *${vehicle.driver || 'Locatário'}*!\n\nLembrete da promessa de pagamento de caução (Parcela #${idx + 1}) referente ao veículo *${vehicle.brand} ${vehicle.model}* (${vehicle.plate}).\n\n💵 *Valor:* R$ ${(p.amount || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}\n📅 *Vencimento:* ${formattedDate}\n\nPor favor, envie o comprovante do pagamento quando realizado. Obrigado!`;
                                        openWhatsAppUrl(driverPhone, msg);
                                      }}
                                      className="p-1 text-emerald-400 hover:text-white bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/20 rounded transition-colors cursor-pointer"
                                      title="Enviar cobrança de parcela pelo WhatsApp"
                                    >
                                      <MessageCircle className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (!p.isPaid) {
                                        const now = new Date();
                                        const todayLocal = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
                                        setPaymentConfirmModal({
                                          type: 'promise',
                                          title: p.isResidual ? `Confirmar Residual #${idx + 1} do Caução` : `Confirmar Parcela #${idx + 1} do Caução`,
                                          amount: p.amount || 0,
                                          promiseId: p.id,
                                          initialDate: todayLocal,
                                          dueDate: p.date,
                                        });
                                        return;
                                      }
                                      onUpdateVehicle({
                                        ...vehicle,
                                        promisePayments: (vehicle.promisePayments || []).map(prev => prev.id === p.id ? { 
                                          ...prev, 
                                          isPaid: false,
                                          paidAt: undefined,
                                          paidDate: undefined
                                        } : prev)
                                      });
                                    }}
                                    className={`text-[10px] px-2.5 py-1 rounded-md font-bold cursor-pointer transition-all shadow-xs flex items-center gap-1 ${
                                      p.isPaid
                                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 hover:bg-emerald-500/30'
                                        : 'bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/30'
                                    }`}
                                    title={p.isPaid ? 'Clique para desmarcar como pago' : 'Clique para marcar como pago e somar ao caução total'}
                                  >
                                    <Check className="w-3 h-3" />
                                    <span>{p.isPaid ? '✓ Pago' : 'Confirmar Parcela'}</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      onUpdateVehicle({
                                        ...vehicle,
                                        promisePayments: (vehicle.promisePayments || []).filter(prev => prev.id !== p.id)
                                      });
                                    }}
                                    className="p-1 text-gray-500 hover:text-rose-400 transition-colors cursor-pointer rounded"
                                    title="Excluir promessa"
                                  >
                                    <Trash2 className="w-3 h-3" />
                                  </button>
                                </div>
                              </div>
                            </div>
                          );
                        })}

                        {/* Formulário Individual */}
                        {showAddPromise && (
                          <div className="p-3 bg-neutral-900 rounded-lg border border-blue-500/30 space-y-2 mb-2 animate-in slide-in-from-top-1 duration-150">
                            <span className="text-[10px] font-bold text-blue-400 block">+ Nova Promessa Individual</span>
                            <div className="grid grid-cols-2 gap-2">
                              <div>
                                <label className="text-[9px] text-gray-400 block mb-0.5">Data Prevista</label>
                                <input
                                  type="date"
                                  value={newPromiseDate}
                                  onChange={(e) => setNewPromiseDate(e.target.value)}
                                  className="w-full text-xs bg-black border border-white/10 rounded-md px-2 py-1 text-white focus:outline-hidden font-mono"
                                />
                              </div>
                              <div>
                                <label className="text-[9px] text-gray-400 block mb-0.5">Valor da Promessa (R$)</label>
                                <CurrencyInput
                                  value={newPromiseAmount}
                                  onChange={setNewPromiseAmount}
                                  placeholder="0,00"
                                  className="w-full text-xs bg-black border border-white/10 rounded-md px-2 py-1 text-white focus:outline-hidden font-mono"
                                  autoFocus
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter' && newPromiseAmount > 0) {
                                      e.preventDefault();
                                      const dateToUse = newPromiseDate || new Date().toISOString().split('T')[0];
                                      onUpdateVehicle({
                                        ...vehicle,
                                        promisePayments: [...(vehicle.promisePayments || []), { 
                                          id: `prom-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`, 
                                          date: dateToUse, 
                                          amount: Number(newPromiseAmount), 
                                          isPaid: false 
                                        }]
                                      });
                                      setShowAddPromise(false);
                                      setNewPromiseAmount(0);
                                    }
                                  }}
                                />
                              </div>
                            </div>
                            <div className="flex justify-end gap-1.5 text-[10px] pt-1">
                              <button
                                type="button"
                                onClick={() => {
                                  setShowAddPromise(false);
                                  setNewPromiseAmount(0);
                                }}
                                className="px-2.5 py-1 text-gray-400 hover:text-white cursor-pointer"
                              >
                                Cancelar
                              </button>
                              <button
                                type="button"
                                disabled={!newPromiseAmount || newPromiseAmount <= 0}
                                onClick={() => {
                                  if (newPromiseAmount > 0) {
                                    const dateToUse = newPromiseDate || new Date().toISOString().split('T')[0];
                                    onUpdateVehicle({
                                      ...vehicle,
                                      promisePayments: [...(vehicle.promisePayments || []), { 
                                        id: `prom-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`, 
                                        date: dateToUse, 
                                        amount: Number(newPromiseAmount), 
                                        isPaid: false 
                                      }]
                                    });
                                    setShowAddPromise(false);
                                    setNewPromiseAmount(0);
                                  }
                                }}
                                className={`px-3 py-1 rounded font-bold transition-all ${
                                  newPromiseAmount > 0
                                    ? 'bg-blue-600 hover:bg-blue-500 text-white cursor-pointer'
                                    : 'bg-white/10 text-gray-500 cursor-not-allowed'
                                }`}
                              >
                                Adicionar
                              </button>
                            </div>
                          </div>
                        )}

                        {/* Formulário Múltiplas Promessas (Em Lote / Parcelado) */}
                        {showBatchPromise && (
                          <div className="p-3 bg-neutral-900 rounded-xl border border-indigo-500/40 space-y-3 mb-2 animate-in slide-in-from-top-1 duration-150 shadow-xl">
                            <div className="flex items-center justify-between border-b border-indigo-500/20 pb-2">
                              <div className="flex items-center gap-1.5 text-indigo-300 font-bold text-xs">
                                <Layers className="w-4 h-4 text-indigo-400" />
                                <span>Salvar Múltiplas Promessas de Uma Vez</span>
                              </div>
                              <button
                                type="button"
                                onClick={() => setShowBatchPromise(false)}
                                className="text-gray-400 hover:text-white text-xs cursor-pointer"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>

                            {/* Gerador de Parcelas */}
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 bg-black/40 p-2.5 rounded-lg border border-white/5 text-[10px]">
                              <div>
                                <label className="text-gray-400 block mb-0.5">Qtd Parcelas</label>
                                <input
                                  type="number"
                                  min="1"
                                  max="52"
                                  value={batchCount}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    setBatchCount(val === '' ? '' : Math.max(1, Math.min(52, parseInt(val) || 1)));
                                  }}
                                  className="w-full bg-black border border-white/10 rounded px-2 py-1 text-white font-mono"
                                />
                              </div>

                              <div>
                                <label className="text-gray-400 block mb-0.5">Valor Parcela (R$)</label>
                                <CurrencyInput
                                  value={batchAmount}
                                  onChange={setBatchAmount}
                                  placeholder="0,00"
                                  className="w-full bg-black border border-white/10 rounded px-2 py-1 text-white font-mono"
                                />
                              </div>

                              <div>
                                <label className="text-gray-400 block mb-0.5">Frequência</label>
                                <select
                                  value={batchFrequency}
                                  onChange={(e) => setBatchFrequency(e.target.value as any)}
                                  className="w-full bg-black border border-white/10 rounded px-2 py-1 text-white"
                                >
                                  <option value="semanal">Semanal (+7 dias)</option>
                                  <option value="quinzenal">Quinzenal (+15 dias)</option>
                                  <option value="mensal">Mensal (+30 dias)</option>
                                </select>
                              </div>

                              <div>
                                <label className="text-gray-400 block mb-0.5">1ª Data</label>
                                <input
                                  type="date"
                                  value={batchStartDate}
                                  onChange={(e) => setBatchStartDate(e.target.value)}
                                  className="w-full bg-black border border-white/10 rounded px-2 py-1 text-white font-mono"
                                />
                              </div>

                              <div className="col-span-2 sm:col-span-4 pt-1 flex justify-end">
                                <button
                                  type="button"
                                  onClick={handleGenerateBatchItems}
                                  className="px-3 py-1 bg-indigo-600 hover:bg-indigo-500 text-white rounded font-bold text-xs flex items-center gap-1 cursor-pointer transition-all shadow-sm"
                                >
                                  <Sparkles className="w-3.5 h-3.5" />
                                  <span>Gerar {batchCount} Parcelas na Lista</span>
                                </button>
                              </div>
                            </div>

                            {/* Tabela de Parcelas a Salvar */}
                            {batchItems.length > 0 && (
                              <div className="space-y-1.5">
                                <div className="flex items-center justify-between text-[11px] text-gray-300 font-bold px-1">
                                  <span>Prévia das Promessas ({batchItems.length} parcelas)</span>
                                  <span className="text-emerald-400 font-mono">
                                    Total: {formatBRL(batchItems.reduce((acc, it) => acc + (it.amount || 0), 0))}
                                  </span>
                                </div>

                                <div className="max-h-48 overflow-y-auto space-y-1.5 border border-white/10 rounded-lg p-2 bg-black/50 scrollbar-thin">
                                  {batchItems.map((item, index) => (
                                    <div key={item.id} className="flex items-center gap-2 text-xs bg-white/[0.02] p-1.5 rounded border border-white/5">
                                      <span className="text-[10px] text-gray-400 font-mono w-6 text-center">#{index + 1}</span>
                                      <input
                                        type="date"
                                        value={item.date}
                                        onChange={(e) => {
                                          const next = [...batchItems];
                                          next[index].date = e.target.value;
                                          setBatchItems(next);
                                        }}
                                        className="bg-black border border-white/10 rounded px-2 py-0.5 text-white font-mono text-[11px]"
                                      />
                                      <div className="flex-1">
                                        <CurrencyInput
                                          value={item.amount}
                                          onChange={(val) => {
                                            const next = [...batchItems];
                                            next[index].amount = Number(val) || 0;
                                            setBatchItems(next);
                                          }}
                                          placeholder="0,00"
                                          className="w-full bg-black border border-white/10 rounded px-2 py-0.5 text-white font-mono text-[11px]"
                                        />
                                      </div>
                                      <button
                                        type="button"
                                        onClick={() => setBatchItems(batchItems.filter((_, idx) => idx !== index))}
                                        className="text-gray-500 hover:text-rose-400 p-1 cursor-pointer"
                                        title="Remover esta parcela"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    </div>
                                  ))}
                                </div>

                                <div className="flex items-center justify-between pt-1">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const lastDate = batchItems.length > 0 ? batchItems[batchItems.length - 1].date : batchStartDate;
                                      const d = new Date(lastDate + 'T12:00:00');
                                      const nextDate = new Date(d.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
                                      setBatchItems([...batchItems, {
                                        id: `batch-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
                                        date: nextDate,
                                        amount: Number(batchAmount) || 0
                                      }]);
                                    }}
                                    className="text-[10px] text-blue-400 hover:text-blue-300 font-semibold cursor-pointer"
                                  >
                                    + Adicionar Linha Avulsa
                                  </button>

                                  <div className="flex gap-2">
                                    <button
                                      type="button"
                                      onClick={() => setBatchItems([])}
                                      className="px-2.5 py-1 text-gray-400 hover:text-white text-[10px] cursor-pointer"
                                    >
                                      Limpar Lista
                                    </button>
                                    <button
                                      type="button"
                                      onClick={handleSaveBatchPromises}
                                      className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-bold cursor-pointer transition-all shadow-md flex items-center gap-1.5"
                                    >
                                      <CheckCircle2 className="w-3.5 h-3.5" />
                                      <span>Salvar Todas ({batchItems.length} Promessas)</span>
                                    </button>
                                  </div>
                                </div>
                              </div>
                            )}
                          </div>
                        )}

                        {/* Botões de Ação para Adicionar Promessas */}
                        <div className="grid grid-cols-2 gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => {
                              if (!showAddPromise) {
                                setNewPromiseDate(new Date().toISOString().split('T')[0]);
                                setNewPromiseAmount(0);
                                setShowBatchPromise(false);
                              }
                              setShowAddPromise(!showAddPromise);
                            }}
                            className="text-xs text-blue-400 border border-blue-400/30 rounded py-1.5 hover:bg-blue-400/10 cursor-pointer font-medium transition-colors text-center"
                          >
                            {showAddPromise ? 'Fechar Formulário' : '+ 1 Promessa'}
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              if (!showBatchPromise) {
                                setShowAddPromise(false);
                                if (batchItems.length === 0) {
                                  handleGenerateBatchItems();
                                }
                              }
                              setShowBatchPromise(!showBatchPromise);
                            }}
                            className="text-xs text-indigo-400 border border-indigo-400/30 bg-indigo-500/10 rounded py-1.5 hover:bg-indigo-500/20 cursor-pointer font-semibold transition-colors flex items-center justify-center gap-1.5 text-center shadow-xs"
                          >
                            <Layers className="w-3.5 h-3.5" />
                            <span>{showBatchPromise ? 'Fechar Lote' : '⚡ Salvar Múltiplas'}</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>

                    {/* Data do Caução */}
                    <div className="bg-white/[0.01] p-3 rounded-xl border border-white/5 flex flex-col justify-between hover:border-white/10 transition-colors">
                      <span className="text-[10px] text-gray-400 font-semibold mb-1">Data de Depósito</span>
                      <div className="flex items-center justify-between">
                        <span className="text-gray-500"><Calendar className="w-3.5 h-3.5 text-emerald-500" /></span>
                        <InlineDateEdit
                          value={vehicle.caucaoData || '2026-07-19'}
                          onSave={(val) => {
                            onUpdateVehicle({
                              ...vehicle,
                              caucaoData: val
                            });
                          }}
                        />
                      </div>
                    </div>
                  </div>
                )}
                {/* Observações com Balão */}
                  <div className="bg-white/[0.01] p-3 rounded-xl border border-white/5 space-y-1.5 hover:border-white/10 transition-all">
                    <div className="flex justify-between items-center">
                      <span className="text-[10px] text-gray-400 font-semibold flex items-center gap-1">
                        <MessageSquare className="w-3.5 h-3.5 text-emerald-400" /> Observações do Caução
                      </span>
                    </div>
                    
                    {/* Visual "balloon"/bubble for notes */}
                    <div className="relative mt-1">
                      <div className="bg-emerald-500/5 text-emerald-100 rounded-xl p-3 border border-emerald-500/10 text-xs leading-relaxed italic relative before:content-[''] before:absolute before:top-[-6px] before:left-4 before:w-3 before:h-3 before:bg-emerald-900/10 before:border-t before:border-l before:border-emerald-500/10 before:rotate-45">
                        <textarea
                          value={vehicle.caucaoObservacoes || ''}
                          onChange={(e) => {
                            onUpdateVehicle({
                              ...vehicle,
                              caucaoObservacoes: e.target.value
                            });
                          }}
                          placeholder="Sem observações registradas. Digite aqui para adicionar notas sobre o caução..."
                          className="w-full bg-transparent focus:outline-hidden text-emerald-200 placeholder-emerald-700/60 resize-none h-16 text-xs scrollbar-thin scrollbar-thumb-white/10 scrollbar-track-transparent"
                        />
                  </div>
                </div>
              </div>
            </div>
            </div>
          )}


          {/* TAB 2: Pagamentos Semanais */}
          {activeTab === 'pagamentos' && (
            <div className="space-y-4 animate-in fade-in duration-150">
              {/* Comprovantes de Pagamento Pendentes */}
              {vehicle.pendingReceipts && vehicle.pendingReceipts.length > 0 && (
                <div className="p-3 bg-amber-950/20 border border-amber-500/30 rounded-xl space-y-2 mb-4">
                  <div className="flex items-center justify-between pb-1.5 border-b border-amber-500/20">
                    <span className="text-xs font-bold text-amber-300 flex items-center gap-1.5">
                      <FileText className="w-3.5 h-3.5" />
                      Comprovantes Pendentes de Aprovação ({vehicle.pendingReceipts.length})
                    </span>
                  </div>
                  <div className="space-y-2">
                    {vehicle.pendingReceipts.map(rec => (
                      <div key={rec.id} className="bg-black/60 p-2.5 rounded-lg border border-amber-500/20 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          {rec.photoUrl && (
                            <img 
                              src={rec.photoUrl} 
                              alt="Comprovante" 
                              className="w-12 h-12 object-cover rounded-md border border-white/20 cursor-pointer hover:scale-105 transition-transform"
                              onClick={() => setPreviewEnlargedPhoto({ photos: [rec.photoUrl], index: 0, title: `Comprovante - ${rec.date}` })}
                              title="Clique para ampliar"
                            />
                          )}
                          <div>
                            <p className="text-xs font-bold text-white">
                              {rec.driverName || vehicle.driver || 'Locatário'} • R$ {(rec.amount || vehicle.valorSemanal || 0).toLocaleString('pt-BR', {minimumFractionDigits: 2})}
                            </p>
                            <p className="text-[10px] text-gray-400">
                              Enviado em {new Date(rec.date + 'T12:00:00').toLocaleDateString('pt-BR')} {rec.notes ? `• "${rec.notes}"` : ''}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 w-full sm:w-auto justify-end">
                          {rec.photoUrl && (
                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                  const res = await fetch('/api/ocr-image', {
                                    method: 'POST',
                                    headers: { 'Content-Type': 'application/json' },
                                    body: JSON.stringify({ imageBase64: rec.photoUrl, mode: 'receipt' })
                                  });
                                  const json = await res.json();
                                  if (json.success && json.data?.amount) {
                                    const updatedPending = (vehicle.pendingReceipts || []).map(item =>
                                      item.id === rec.id
                                        ? {
                                            ...item,
                                            amount: Number(json.data.amount),
                                            date: json.data.date || item.date,
                                            notes: json.data.summary || item.notes
                                          }
                                        : item
                                    );
                                    onUpdateVehicle({
                                      ...vehicle,
                                      pendingReceipts: updatedPending
                                    });
                                  } else {
                                    alert('Não foi possível extrair o valor automaticamente desta imagem.');
                                  }
                                } catch (e) {
                                  console.warn('OCR receipt error:', e);
                                }
                              }}
                              className="px-2.5 py-1.5 bg-blue-600/20 hover:bg-blue-600/35 border border-blue-500/30 text-blue-300 rounded-lg text-[10px] font-bold flex items-center gap-1 transition-all cursor-pointer"
                              title="Ler valor e data do comprovante Pix por IA"
                            >
                              <Sparkles className="w-3 h-3 text-blue-400" />
                              <span>Ler Pix (IA)</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleApproveReceipt(rec)}
                            className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-[11px] font-bold flex items-center gap-1 shadow-md shadow-emerald-500/20 transition-all cursor-pointer justify-center"
                          >
                            <Check className="w-3.5 h-3.5" /> Aprovar Comprovante
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Weekly Payments Section */}
              <div className="bg-white/[0.02] p-4 rounded-xl border border-white/5 space-y-3 mb-4">
                <div className="flex justify-between items-center text-xs pb-1.5 border-b border-white/5 flex-wrap gap-2">
                  <span className="font-bold text-gray-300 flex items-center gap-1.5 uppercase tracking-wider text-[10px]">
                    <Calendar className="w-3.5 h-3.5 text-blue-400" /> Pagamentos Semanais
                  </span>
                <div className="flex items-center gap-1.5 flex-wrap">
                  <button
                    type="button"
                    onClick={() => openPaymentWhatsAppPanel()}
                    className="text-[11px] text-emerald-400 hover:text-emerald-300 font-bold flex items-center gap-1 px-2 py-0.5 bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/20 rounded-md transition-all cursor-pointer"
                    title="Enviar cobrança ou lembrete de pagamento semanal via WhatsApp"
                    id={`btn-whatsapp-payment-${vehicle.id}`}
                  >
                    <MessageCircle className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Lembrete WhatsApp</span>
                  </button>
                  <button
                    type="button"
                    onClick={openPaymentPromisePanel}
                    className={`text-[11px] font-bold flex items-center gap-1 px-2 py-0.5 rounded-md border transition-all cursor-pointer ${
                      showPaymentPromise
                        ? 'bg-violet-500/25 text-violet-200 border-violet-400/50'
                        : 'bg-violet-500/10 hover:bg-violet-500/20 text-violet-300 hover:text-violet-200 border-violet-500/25'
                    }`}
                    title="Selecionar pagamentos e pedágios para firmar promessa de pagamento com o motorista"
                    id={`btn-payment-promise-${vehicle.id}`}
                  >
                    <Clock className="w-3.5 h-3.5 text-violet-300" />
                    <span>Promessa de Pagamento</span>
                  </button>
                  {onOpenInterestCalculator && (
                    <button
                      type="button"
                      onClick={() => onOpenInterestCalculator(vehicle)}
                      className="text-[11px] text-amber-300 hover:text-amber-200 font-bold flex items-center gap-1 px-2 py-0.5 bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/20 rounded-md transition-all cursor-pointer"
                      title="Calcular juros e multa por atraso no aluguel"
                    >
                      <Calculator className="w-3.5 h-3.5 text-amber-400" />
                      <span>Calc. Juros</span>
                    </button>
                  )}
                  <button
                    onClick={() => {
                      const nextState = !showAddPayment;
                      setShowAddPayment(nextState);
                      setShowPaymentWhatsApp(false);
                      setShowPaymentPromise(false);
                      setShowMaintenanceWhatsApp(false);
                      setShowScheduleVistoria(false);
                      setShowAddVistoria(false);
                      setIsRequestingNewVistoria(false);
                      setSharingVistoria(null);
                      if (nextState) {
                        setNewPaymentDate(new Date().toISOString().split('T')[0]);
                        setNewPaymentTollAmount(0);
                        if (vehicle.valorSemanal) {
                          setNewPaymentAmount(vehicle.valorSemanal);
                        }
                      }
                    }}
                    className="text-[11px] text-blue-400 hover:text-blue-300 font-bold flex items-center gap-1 px-1.5 py-0.5 bg-blue-500/10 rounded-md border border-blue-500/10 hover:border-blue-500/20 cursor-pointer"
                  >
                    {showAddPayment ? 'Fechar' : 'Novo'}
                  </button>
                </div>
              </div>

              {/* Programação Automática do Cadastro */}
              {(() => {
                const resolvedDay = resolveVehiclePaymentDayOfWeek(vehicle);
                const weeklyAmt = Number(vehicle.valorSemanal) || Number(vehicle.valorRecebido) || 0;
                return (
                  <div className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-2 rounded-lg bg-black/40 border border-white/5 text-[10px]">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-gray-400 font-semibold">Regra do Cadastro:</span>
                      <span className="font-mono font-bold text-emerald-300">
                        R$ {weeklyAmt.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                      </span>
                      <span className="text-gray-600">•</span>
                      <span className="text-blue-300 font-semibold">
                        Dia: {resolvedDay !== null ? getWeekdayLabel(resolvedDay) : 'Não definido'}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <select
                        value={vehicle.paymentDayOfWeek !== undefined ? String(vehicle.paymentDayOfWeek) : (resolvedDay !== null ? String(resolvedDay) : '')}
                        onChange={(e) => {
                          const val = e.target.value;
                          if (val === '') return;
                          const dayNum = Number(val);
                          const previousPaymentDayOfWeek = resolveVehiclePaymentDayOfWeek(vehicle);
                          const syncedVehicle = syncVehiclePaymentsOnCadastroChange(
                            {
                              ...vehicle,
                              paymentDayOfWeek: dayNum,
                              dueDay: getDueDayTextFromWeekday(dayNum),
                            },
                            currentMonth,
                            currentYear,
                            { previousPaymentDayOfWeek }
                          );
                          const nextTarget = getNextTargetPendingPayment(syncedVehicle);
                          if (nextTarget) {
                            setPaymentWhatsAppAmount(getWeeklyBaseFromPayment(nextTarget, syncedVehicle));
                            setPaymentWhatsAppTollAmount(Number(nextTarget.tollAmount) || 0);
                            setPaymentWhatsAppDueDate(nextTarget.date);
                          }
                          onUpdateVehicle(syncedVehicle);
                        }}
                        className="bg-neutral-900 border border-white/10 text-gray-200 rounded px-2 py-0.5 text-[10px] font-semibold cursor-pointer focus:outline-hidden focus:border-blue-500"
                        title="Alterar dia da semana do pagamento"
                      >
                        <option value="">Dia da semana...</option>
                        {WEEKDAY_OPTIONS.map((w) => (
                          <option key={w.value} value={w.value}>
                            {w.label}
                          </option>
                        ))}
                      </select>
                      <span className="text-[9px] text-emerald-400/90 font-semibold whitespace-nowrap">
                        Automático todo mês
                      </span>
                    </div>
                  </div>
                );
              })()}

              {/* WhatsApp Payment Reminder Panel */}
              {showPaymentWhatsApp && (
                <div className="p-3 bg-[#0d1f17] rounded-xl border border-emerald-500/30 space-y-3 animate-in slide-in-from-top-1 duration-150 shadow-lg text-xs">
                  <div className="flex justify-between items-center pb-2 border-b border-emerald-500/20">
                    <div className="flex items-center gap-2">
                      <MessageCircle className="w-4 h-4 text-emerald-400" />
                      <span className="text-xs font-bold text-emerald-300 uppercase tracking-wider">
                        Lembrete / Cobrança por WhatsApp
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowPaymentWhatsApp(false)}
                      className="text-gray-400 hover:text-white"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Seletor de Parcelas Vencidas (exibido quando há parcelas vencidas) */}
                  {(() => {
                    const { todayIso, pendingPayments, overduePayments } = getPendingAndOverduePaymentsForReminder(vehicle);
                    if (overduePayments.length === 0) return null;

                    const allOverdueIds = overduePayments.map((p) => p.id);
                    const allOverdueSelected = allOverdueIds.every((id) =>
                      selectedWhatsAppPaymentIds.includes(id)
                    );

                    const toggleWhatsAppPayment = (id: string) => {
                      const nextIds = selectedWhatsAppPaymentIds.includes(id)
                        ? selectedWhatsAppPaymentIds.filter((item) => item !== id)
                        : [...selectedWhatsAppPaymentIds, id];
                      applySelectedWhatsAppPayments(nextIds);
                    };

                    return (
                      <div className="p-2.5 bg-rose-950/25 border border-rose-500/30 rounded-lg space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[10px] font-bold text-rose-300 uppercase tracking-wider flex items-center gap-1.5">
                            <AlertTriangle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                            <span>
                              Parcelas Vencidas ({overduePayments.length}) — selecione para incluir no lembrete
                            </span>
                          </span>
                          <div className="flex items-center gap-1.5">
                            {overduePayments.length > 1 && !allOverdueSelected && (
                              <button
                                type="button"
                                onClick={() => applySelectedWhatsAppPayments(allOverdueIds)}
                                className="px-2 py-0.5 rounded bg-rose-500/20 hover:bg-rose-500/35 text-rose-200 border border-rose-500/35 text-[9px] font-bold cursor-pointer transition-colors"
                              >
                                Selecionar todas vencidas ({overduePayments.length})
                              </button>
                            )}
                            {selectedWhatsAppPaymentIds.length > 0 && (
                              <button
                                type="button"
                                onClick={() => applySelectedWhatsAppPayments([])}
                                className="px-2 py-0.5 rounded bg-white/5 hover:bg-white/10 text-gray-300 border border-white/10 text-[9px] font-semibold cursor-pointer"
                              >
                                Limpar
                              </button>
                            )}
                          </div>
                        </div>

                        <div className="space-y-1 max-h-36 overflow-y-auto pr-0.5">
                          {pendingPayments.map((p) => {
                            const isChecked = selectedWhatsAppPaymentIds.includes(p.id);
                            const isOverdue = p.date < todayIso;
                            const isDueToday = p.date === todayIso;
                            const daysOverdue = isOverdue ? computeReminderDaysLate(p.date, todayIso) : 0;
                            const tollVal = roundCurrencyVal(Number(p.tollAmount) || 0);

                            return (
                              <button
                                key={p.id}
                                type="button"
                                onClick={() => toggleWhatsAppPayment(p.id)}
                                className={`w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg border text-left transition-all cursor-pointer ${
                                  isChecked
                                    ? isOverdue
                                      ? 'bg-rose-500/20 border-rose-400/50 text-white'
                                      : 'bg-emerald-500/20 border-emerald-400/50 text-white'
                                    : 'bg-black/45 border-white/10 text-gray-300 hover:border-white/25'
                                }`}
                              >
                                <div className="flex items-center gap-2 min-w-0 flex-wrap">
                                  {isChecked ? (
                                    <CheckSquare
                                      className={`w-3.5 h-3.5 shrink-0 ${
                                        isOverdue ? 'text-rose-300' : 'text-emerald-300'
                                      }`}
                                    />
                                  ) : (
                                    <Square className="w-3.5 h-3.5 text-gray-500 shrink-0" />
                                  )}
                                  <span className="text-[11px] font-mono font-semibold whitespace-nowrap">
                                    {formatBrDateShort(p.date)}
                                  </span>
                                  {isOverdue ? (
                                    <span className="text-[9px] font-bold text-rose-300 bg-rose-500/15 border border-rose-500/30 px-1.5 py-0.2 rounded whitespace-nowrap">
                                      Vencida ({daysOverdue}d)
                                    </span>
                                  ) : isDueToday ? (
                                    <span className="text-[9px] font-bold text-amber-300 bg-amber-500/15 border border-amber-500/30 px-1.5 py-0.2 rounded whitespace-nowrap">
                                      Vence Hoje
                                    </span>
                                  ) : (
                                    <span className="text-[9px] font-semibold text-sky-300 bg-sky-500/10 border border-sky-500/20 px-1.5 py-0.2 rounded whitespace-nowrap">
                                      Prevista
                                    </span>
                                  )}
                                  {p.isResidual && (
                                    <span className="text-[9px] font-bold text-orange-300 bg-orange-500/15 border border-orange-500/30 px-1.5 py-0.2 rounded whitespace-nowrap">
                                      Residual
                                    </span>
                                  )}
                                  {tollVal > 0 && (
                                    <span className="text-[9px] text-amber-300 font-medium whitespace-nowrap">
                                      + Pedágio {formatBRL(tollVal)}
                                    </span>
                                  )}
                                </div>
                                <span className="font-mono font-bold text-[11px] text-emerald-300 shrink-0 tabular-nums">
                                  {formatBRL(p.amount)}
                                </span>
                              </button>
                            );
                          })}
                        </div>

                        {selectedWhatsAppPaymentIds.length > 1 && (
                          <div className="flex items-center justify-between text-[10px] pt-1 border-t border-rose-500/20 text-rose-200">
                            <span>
                              <strong>{selectedWhatsAppPaymentIds.length} parcelas</strong> selecionadas na cobrança
                            </span>
                            <span className="font-mono font-bold text-emerald-300">
                              Total: {formatBRL(roundCurrencyVal(paymentWhatsAppAmount + paymentWhatsAppTollAmount))}
                            </span>
                          </div>
                        )}
                      </div>
                    );
                  })()}

                  {/* Type Selector Tabs */}
                  <div>
                    <label className="text-[10px] text-emerald-300 block mb-1 font-bold uppercase tracking-wider">
                      Selecione o Tipo de Mensagem *
                    </label>
                    <div className="grid grid-cols-3 sm:grid-cols-6 gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setPaymentWhatsAppType('lembrete');
                          setCustomPaymentMsgText(
                            buildPaymentWhatsAppMessage(
                              'lembrete',
                              paymentWhatsAppAmount || vehicle.valorRecebido || 0,
                              paymentWhatsAppTollAmount,
                              paymentWhatsAppDueDate
                            )
                          );
                        }}
                        className={`py-1.5 px-2 rounded-lg border text-[10px] font-bold transition-all flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
                          paymentWhatsAppType === 'lembrete'
                            ? 'bg-blue-500/20 text-blue-300 border-blue-500/40 shadow-xs'
                            : 'bg-black/40 text-gray-400 border-white/10 hover:border-white/20 hover:text-white'
                        }`}
                      >
                        <span>📅 Lembrete</span>
                        <span className="text-[8px] opacity-70 font-normal">Pagamento</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setPaymentWhatsAppType('hoje');
                          setCustomPaymentMsgText(
                            buildPaymentWhatsAppMessage(
                              'hoje',
                              paymentWhatsAppAmount || vehicle.valorRecebido || 0,
                              paymentWhatsAppTollAmount,
                              paymentWhatsAppDueDate
                            )
                          );
                        }}
                        className={`py-1.5 px-2 rounded-lg border text-[10px] font-bold transition-all flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
                          paymentWhatsAppType === 'hoje'
                            ? 'bg-amber-500/20 text-amber-300 border-amber-500/40 shadow-xs'
                            : 'bg-black/40 text-gray-400 border-white/10 hover:border-white/20 hover:text-white'
                        }`}
                      >
                        <span>🔔 Hoje</span>
                        <span className="text-[8px] opacity-70 font-normal">Vence Hoje</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setPaymentWhatsAppType('atrasado');
                          setCustomPaymentMsgText(
                            buildPaymentWhatsAppMessage(
                              'atrasado',
                              paymentWhatsAppAmount || vehicle.valorRecebido || 0,
                              paymentWhatsAppTollAmount,
                              paymentWhatsAppDueDate
                            )
                          );
                        }}
                        className={`py-1.5 px-2 rounded-lg border text-[10px] font-bold transition-all flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
                          paymentWhatsAppType === 'atrasado'
                            ? 'bg-rose-500/20 text-rose-300 border-rose-500/40 shadow-xs'
                            : 'bg-black/40 text-gray-400 border-white/10 hover:border-white/20 hover:text-white'
                        }`}
                      >
                        <span>⚠️ Atraso</span>
                        <span className="text-[8px] opacity-70 font-normal">Simples</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setPaymentWhatsAppType('atrasado_com_juros');
                          setCustomPaymentMsgText(
                            buildPaymentWhatsAppMessage(
                              'atrasado_com_juros',
                              paymentWhatsAppAmount || vehicle.valorRecebido || 0,
                              paymentWhatsAppTollAmount,
                              paymentWhatsAppDueDate
                            )
                          );
                        }}
                        className={`py-1.5 px-1.5 rounded-lg border text-[10px] font-bold transition-all flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
                          paymentWhatsAppType === 'atrasado_com_juros'
                            ? 'bg-rose-700/20 text-rose-200 border-rose-700/40 shadow-xs'
                            : 'bg-black/40 text-gray-400 border-white/10 hover:border-white/20 hover:text-white'
                        }`}
                      >
                        <span>📈 Atraso</span>
                        <span className="text-[7.5px] opacity-70 font-normal">C/ Juros</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setPaymentWhatsAppType('bloqueado');
                          setCustomPaymentMsgText(
                            buildPaymentWhatsAppMessage(
                              'bloqueado',
                              paymentWhatsAppAmount || vehicle.valorRecebido || 0,
                              paymentWhatsAppTollAmount,
                              paymentWhatsAppDueDate
                            )
                          );
                        }}
                        className={`py-1.5 px-1.5 rounded-lg border text-[10px] font-bold transition-all flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
                          paymentWhatsAppType === 'bloqueado'
                            ? 'bg-rose-900/30 text-rose-300 border-rose-600 shadow-xs'
                            : 'bg-black/40 text-gray-400 border-white/10 hover:border-white/20 hover:text-white'
                        }`}
                      >
                        <span>🔒 Bloqueio</span>
                        <span className="text-[7.5px] opacity-70 font-normal">Falta Pagamento</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setPaymentWhatsAppType('renovacao');
                          const renewalDate = vehicle.endDate || paymentWhatsAppDueDate;
                          setCustomPaymentMsgText(
                            buildPaymentWhatsAppMessage(
                              'renovacao',
                              paymentWhatsAppAmount || vehicle.valorSemanal || vehicle.valorRecebido || 0,
                              paymentWhatsAppTollAmount,
                              renewalDate
                            )
                          );
                        }}
                        className={`py-1.5 px-1.5 rounded-lg border text-[10px] font-bold transition-all flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
                          paymentWhatsAppType === 'renovacao'
                            ? 'bg-indigo-500/20 text-indigo-300 border-indigo-500/40 shadow-xs'
                            : 'bg-black/40 text-gray-400 border-white/10 hover:border-white/20 hover:text-white'
                        }`}
                      >
                        <span>🔄 Renovação</span>
                        <span className="text-[7.5px] opacity-70 font-normal">Contrato</span>
                      </button>
                    </div>
                  </div>

                  {/* Input details */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                    <div>
                      <label className="text-[9px] text-gray-300 block mb-0.5 font-semibold uppercase tracking-wider">
                        Telefone (WhatsApp) *
                      </label>
                      <div className="relative flex items-center">
                        <span className="absolute left-2 font-mono text-[10px] text-gray-500 select-none font-semibold">
                          +55
                        </span>
                        <input
                          type="text"
                          placeholder="11999991234"
                          value={paymentWhatsAppPhone}
                          onChange={(e) => {
                            let val = e.target.value.replace(/\D/g, '');
                            if (val.startsWith('55') && val.length > 2) {
                              val = val.substring(2);
                            }
                            setPaymentWhatsAppPhone(val);
                          }}
                          className="w-full text-xs bg-black border border-white/15 rounded-lg pl-9 pr-2 py-1.5 text-white focus:outline-hidden focus:border-emerald-500 font-mono"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="text-[9px] text-gray-300 block mb-0.5 font-semibold uppercase tracking-wider">
                        Valor Semanal (R$)
                      </label>
                      <CurrencyInput
                        value={paymentWhatsAppAmount}
                        onChange={(newAmt) => {
                          setPaymentWhatsAppAmount(newAmt);
                          setCustomPaymentMsgText(
                            buildPaymentWhatsAppMessage(
                              paymentWhatsAppType,
                              newAmt,
                              paymentWhatsAppTollAmount,
                              paymentWhatsAppDueDate
                            )
                          );
                        }}
                        placeholder="0,00"
                        className="w-full text-xs bg-black border border-white/15 rounded-lg px-2.5 py-1.5 text-white focus:outline-hidden focus:border-emerald-500 font-mono"
                      />
                    </div>

                    <div>
                      <label className="text-[9px] text-amber-300 block mb-0.5 font-semibold uppercase tracking-wider">
                        Pedágio / Tag (R$)
                      </label>
                      <CurrencyInput
                        value={paymentWhatsAppTollAmount}
                        onChange={(newToll) => {
                          setPaymentWhatsAppTollAmount(newToll);
                          setCustomPaymentMsgText(
                            buildPaymentWhatsAppMessage(
                              paymentWhatsAppType,
                              paymentWhatsAppAmount,
                              newToll,
                              paymentWhatsAppDueDate
                            )
                          );
                        }}
                        placeholder="0,00"
                        className="w-full text-xs bg-black border border-amber-500/35 rounded-lg px-2.5 py-1.5 text-amber-200 focus:outline-hidden focus:border-amber-400 font-mono"
                      />
                    </div>

                    <div>
                      <label className="text-[9px] text-gray-300 block mb-0.5 font-semibold uppercase tracking-wider">
                        Data de Vencimento
                      </label>
                      <input
                        type="date"
                        value={paymentWhatsAppDueDate}
                        onChange={(e) => {
                          const newDate = e.target.value;
                          setPaymentWhatsAppDueDate(newDate);
                          setCustomPaymentMsgText(
                            buildPaymentWhatsAppMessage(
                              paymentWhatsAppType,
                              paymentWhatsAppAmount,
                              paymentWhatsAppTollAmount,
                              newDate
                            )
                          );
                        }}
                        className="w-full text-xs bg-black border border-white/15 rounded-lg px-2 py-1.5 text-white focus:outline-hidden focus:border-emerald-500 font-mono"
                      />
                    </div>
                  </div>

                  {/* Resumo Semanal + Pedágio/Tag & Inclusão na Parcela */}
                  <div className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-amber-500/10 border border-amber-500/25 text-[10px]">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-gray-300">
                        Semanal: <strong className="font-mono text-white">{formatBRL(paymentWhatsAppAmount)}</strong>
                      </span>
                      <span className="text-amber-300">
                        + Pedágio/Tag: <strong className="font-mono">{formatBRL(paymentWhatsAppTollAmount)}</strong>
                      </span>
                      <span className="text-emerald-300 font-bold">
                        = Total: <strong className="font-mono">{formatBRL(roundCurrencyVal(paymentWhatsAppAmount + paymentWhatsAppTollAmount))}</strong>
                      </span>
                    </div>
                    {selectedWhatsAppPaymentIds.length > 1 ? (
                      <span className="text-[9px] text-rose-200 font-semibold">
                        {selectedWhatsAppPaymentIds.length} parcelas somadas
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          const changed = syncWhatsAppValuesToPendingPayment(
                            paymentWhatsAppAmount,
                            paymentWhatsAppTollAmount,
                            paymentWhatsAppDueDate,
                            true
                          );
                          setPaymentTemplateSavedStatus(
                            changed
                              ? '✅ Pedágio/Tag incluído junto à parcela semanal!'
                              : '✅ Valor semanal + pedágio/tag já está atualizado na parcela!'
                          );
                          setTimeout(() => setPaymentTemplateSavedStatus(null), 2500);
                        }}
                        className="px-2 py-0.5 rounded bg-amber-500/20 hover:bg-amber-500/35 text-amber-200 border border-amber-500/40 font-bold text-[9px] transition-all cursor-pointer"
                        title="Salvar este valor (Semanal + Pedágio/Tag) na parcela semanal correspondente"
                      >
                        Incluir na Semanal
                      </button>
                    )}
                  </div>

                  {paymentWhatsAppType === 'atrasado_com_juros' && (
                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <label className="text-[9px] text-gray-300 block mb-0.5 font-semibold uppercase tracking-wider">
                          Multa Mora (%)
                        </label>
                        <input
                          type="number"
                          value={jurosMoraPercentage}
                          onChange={(e) => {
                            const newPct = Number(e.target.value);
                            setJurosMoraPercentage(newPct);
                            setCustomPaymentMsgText(
                              buildPaymentWhatsAppMessage(
                                paymentWhatsAppType,
                                paymentWhatsAppAmount,
                                paymentWhatsAppTollAmount,
                                paymentWhatsAppDueDate,
                                newPct,
                                jurosMoratoriosPercentage,
                                diasAtraso
                              )
                            );
                          }}
                          className="w-full text-xs bg-black border border-white/15 rounded-lg px-2.5 py-1.5 text-white focus:outline-hidden focus:border-emerald-500 font-mono"
                        />
                      </div>
                      <div>
                        <label className="text-[9px] text-gray-300 block mb-0.5 font-semibold uppercase tracking-wider">
                          Juros Mensal (%)
                        </label>
                        <input
                          type="number"
                          value={jurosMoratoriosPercentage}
                          onChange={(e) => {
                            const newPct = Number(e.target.value);
                            setJurosMoratoriosPercentage(newPct);
                            setCustomPaymentMsgText(
                              buildPaymentWhatsAppMessage(
                                paymentWhatsAppType,
                                paymentWhatsAppAmount,
                                paymentWhatsAppTollAmount,
                                paymentWhatsAppDueDate,
                                jurosMoraPercentage,
                                newPct,
                                diasAtraso
                              )
                            );
                          }}
                          className="w-full text-xs bg-black border border-white/15 rounded-lg px-2.5 py-1.5 text-white focus:outline-hidden focus:border-emerald-500 font-mono"
                        />
                      </div>
                      <div>
                        <label className="text-[9px] text-gray-300 block mb-0.5 font-semibold uppercase tracking-wider">
                          Dias Atraso
                        </label>
                        <input
                          type="number"
                          value={diasAtraso}
                          onChange={(e) => {
                            const newDias = Number(e.target.value);
                            setDiasAtraso(newDias);
                            setCustomPaymentMsgText(
                              buildPaymentWhatsAppMessage(
                                paymentWhatsAppType,
                                paymentWhatsAppAmount,
                                paymentWhatsAppTollAmount,
                                paymentWhatsAppDueDate,
                                jurosMoraPercentage,
                                jurosMoratoriosPercentage,
                                newDias
                              )
                            );
                          }}
                          className="w-full text-xs bg-black border border-white/15 rounded-lg px-2.5 py-1.5 text-white focus:outline-hidden focus:border-emerald-500 font-mono"
                        />
                      </div>
                    </div>
                  )}

                  {/* Textarea */}
                  <div>
                    <div className="flex justify-between items-center mb-1">
                      <label className="text-[9px] text-gray-300 font-semibold uppercase tracking-wider">
                        Texto da Mensagem
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          saveWhatsAppTemplate(paymentWhatsAppType, customPaymentMsgText);
                          setPaymentTemplateSavedStatus('✅ Modelo salvo como padrão para este tipo!');
                          setTimeout(() => setPaymentTemplateSavedStatus(null), 2000);
                        }}
                        className="text-[9px] bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 px-2 py-0.5 rounded border border-emerald-500/20 font-bold transition-all cursor-pointer"
                        title="Salva as alterações feita nesta mensagem como novo padrão para este tipo de lembrete"
                      >
                        💾 Salvar como Padrão
                      </button>
                    </div>
                    <textarea
                      value={customPaymentMsgText}
                      onChange={(e) => setCustomPaymentMsgText(e.target.value)}
                      className="w-full text-xs bg-black border border-white/15 rounded-lg p-2.5 text-white focus:outline-hidden focus:border-emerald-500 h-28 resize-none font-mono text-[11px] leading-relaxed"
                    />
                    {paymentTemplateSavedStatus && (
                      <div className="mt-1 text-[10px] text-emerald-400 font-bold bg-emerald-500/10 border border-emerald-500/20 px-2 py-1 rounded-md text-center animate-pulse">
                        {paymentTemplateSavedStatus}
                      </div>
                    )}
                  </div>

                  {/* Actions */}
                  <div className="flex justify-between items-center pt-2 border-t border-emerald-500/15">
                    <span className="text-[9px] text-gray-400 italic">
                      O texto será copiado e o WhatsApp será aberto
                    </span>
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => setShowPaymentWhatsApp(false)}
                        className="px-2.5 py-1.5 text-gray-400 hover:text-white text-[10px]"
                      >
                        Cancelar
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          let cleanPhone = paymentWhatsAppPhone.replace(/\D/g, '');
                          if (!cleanPhone) {
                            alert('Por favor, informe o número de telefone do locatário.');
                            return;
                          }
                          if (!cleanPhone.startsWith('55')) {
                            cleanPhone = '55' + cleanPhone;
                          }


                          const sentEntry: SentPaymentMessage = {
                            id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
                            type: paymentWhatsAppType,
                            text: customPaymentMsgText,
                            sentAt: new Date().toISOString(),
                            phone: cleanPhone,
                          };

                          syncWhatsAppValuesToPendingPayment(
                            paymentWhatsAppAmount,
                            paymentWhatsAppTollAmount,
                            paymentWhatsAppDueDate,
                            false,
                            sentEntry,
                            paymentWhatsAppType
                          );

                          const url = `https://wa.me/${cleanPhone}?text=${encodeURIComponent(customPaymentMsgText)}`;
                          const a = document.createElement('a');
                          a.href = url;
                          a.target = '_blank';
                          a.rel = 'noopener noreferrer';
                          document.body.appendChild(a);
                          a.click();
                          document.body.removeChild(a);
                        }}
                        className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg font-bold text-[11px] flex items-center gap-1.5 shadow-md shadow-emerald-500/15 transition-all cursor-pointer"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>Enviar p/ WhatsApp</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Painel: Criar Promessa de Pagamento (Selecionar pagamentos e pedágios + msg WhatsApp) */}
              {showPaymentPromise && (() => {
                const { paymentChoices, paymentTollChoices, expenseTollChoices } = getPromiseCatalog();
                const allSelectableTollKeys = [
                  ...paymentTollChoices.map((t) => t.key),
                  ...expenseTollChoices.map((t) => t.key),
                ];
                const selectedItems = resolveSelectedPromiseItems(
                  selectedPromiseKeys,
                  includeCustomPromiseToll,
                  customPromiseTollLabel,
                  customPromiseTollAmount
                );
                const promiseTotalAmount = roundCurrencyVal(
                  selectedItems.reduce((acc, it) => acc + it.amount, 0)
                );

                const togglePromiseKey = (key: string) => {
                  const nextKeys = selectedPromiseKeys.includes(key)
                    ? selectedPromiseKeys.filter((k) => k !== key)
                    : [...selectedPromiseKeys, key];
                  setSelectedPromiseKeys(nextKeys);
                  setPromiseError(null);
                  syncPromiseMessageIfNotEdited(
                    nextKeys,
                    includeCustomPromiseToll,
                    customPromiseTollLabel,
                    customPromiseTollAmount,
                    promiseTargetDate,
                    promiseNotes
                  );
                };

                const selectAllPendingItems = () => {
                  const allKeys = [
                    ...paymentChoices.map((c) => c.key),
                    ...allSelectableTollKeys,
                  ];
                  setSelectedPromiseKeys(allKeys);
                  setPromiseError(null);
                  syncPromiseMessageIfNotEdited(
                    allKeys,
                    includeCustomPromiseToll,
                    customPromiseTollLabel,
                    customPromiseTollAmount,
                    promiseTargetDate,
                    promiseNotes
                  );
                };

                const clearAllSelectedItems = () => {
                  setSelectedPromiseKeys([]);
                  setIncludeCustomPromiseToll(false);
                  setPromiseError(null);
                  syncPromiseMessageIfNotEdited(
                    [],
                    false,
                    customPromiseTollLabel,
                    customPromiseTollAmount,
                    promiseTargetDate,
                    promiseNotes
                  );
                };

                return (
                  <div className="p-3 bg-[#150f24] rounded-xl border border-violet-500/35 space-y-3 animate-in slide-in-from-top-1 duration-150 shadow-lg text-xs">
                    <div className="flex justify-between items-center pb-2 border-b border-violet-500/20 gap-2">
                      <div className="flex items-center gap-2">
                        <Clock className="w-4 h-4 text-violet-300 shrink-0" />
                        <span className="text-xs font-bold text-violet-200 uppercase tracking-wider">
                          Promessa / Acordo de Pagamento
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowPaymentPromise(false)}
                        className="text-gray-400 hover:text-white cursor-pointer"
                        title="Fechar painel"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {/* Ações rápidas de seleção */}
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[10px]">
                      <span className="text-gray-300 font-semibold">
                        Selecione o que entra na conta desta promessa:
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={selectAllPendingItems}
                          className="px-2 py-0.5 rounded bg-violet-500/20 hover:bg-violet-500/30 text-violet-200 border border-violet-500/30 font-bold cursor-pointer"
                        >
                          Selecionar tudo
                        </button>
                        <button
                          type="button"
                          onClick={clearAllSelectedItems}
                          className="px-2 py-0.5 rounded bg-white/5 hover:bg-white/10 text-gray-300 border border-white/10 font-semibold cursor-pointer"
                        >
                          Limpar
                        </button>
                      </div>
                    </div>

                    {/* 1. Pagamentos em Aberto / Previstos */}
                    <div className="space-y-1.5">
                      <label className="text-[10px] text-violet-300 font-bold uppercase tracking-wider flex items-center gap-1.5">
                        <Calendar className="w-3 h-3" />
                        <span>Pagamentos Semanais em Aberto ({paymentChoices.length})</span>
                      </label>
                      {paymentChoices.length === 0 ? (
                        <p className="text-[10px] text-gray-400 italic bg-black/30 rounded-lg px-2.5 py-2 border border-white/5">
                          Nenhum pagamento semanal pendente no momento.
                        </p>
                      ) : (
                        <div className="space-y-1 max-h-40 overflow-y-auto pr-0.5">
                          {paymentChoices.map((c) => {
                            const checked = selectedPromiseKeys.includes(c.key);
                            return (
                              <button
                                key={c.key}
                                type="button"
                                onClick={() => togglePromiseKey(c.key)}
                                className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border text-left transition-all cursor-pointer ${
                                  checked
                                    ? 'bg-violet-500/20 border-violet-400/50 text-white'
                                    : 'bg-black/40 border-white/10 text-gray-300 hover:border-white/20'
                                }`}
                              >
                                <div className="flex items-center gap-2 min-w-0">
                                  {checked ? (
                                    <CheckSquare className="w-3.5 h-3.5 text-violet-300 shrink-0" />
                                  ) : (
                                    <Square className="w-3.5 h-3.5 text-gray-500 shrink-0" />
                                  )}
                                  <span className="text-[11px] font-semibold truncate">{c.label}</span>
                                  {c.isOverdue ? (
                                    <span className="text-[9px] font-bold text-rose-300 bg-rose-500/15 border border-rose-500/30 px-1.5 py-0.2 rounded shrink-0">
                                      Atrasado
                                    </span>
                                  ) : c.isDueToday ? (
                                    <span className="text-[9px] font-bold text-amber-300 bg-amber-500/15 border border-amber-500/30 px-1.5 py-0.2 rounded shrink-0">
                                      Hoje
                                    </span>
                                  ) : (
                                    <span className="text-[9px] font-semibold text-sky-300 bg-sky-500/10 border border-sky-500/20 px-1.5 py-0.2 rounded shrink-0">
                                      Previsto
                                    </span>
                                  )}
                                </div>
                                <span className="font-mono font-bold text-[11px] text-emerald-300 shrink-0 tabular-nums">
                                  {formatBRL(c.amount)}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    {/* 2. Pedágios / Tag */}
                    <div className="space-y-1.5 pt-1 border-t border-violet-500/15">
                      <label className="text-[10px] text-amber-300 font-bold uppercase tracking-wider flex items-center gap-1.5">
                        <Tag className="w-3 h-3" />
                        <span>
                          Pedágios / Tag ({paymentTollChoices.length + expenseTollChoices.length})
                        </span>
                      </label>

                      {(paymentTollChoices.length > 0 || expenseTollChoices.length > 0) && (
                        <div className="space-y-1 max-h-36 overflow-y-auto pr-0.5">
                          {paymentTollChoices.map((t) => {
                            const checked = selectedPromiseKeys.includes(t.key);
                            return (
                              <button
                                key={t.key}
                                type="button"
                                onClick={() => togglePromiseKey(t.key)}
                                className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border text-left transition-all cursor-pointer ${
                                  checked
                                    ? 'bg-amber-500/20 border-amber-400/50 text-amber-100'
                                    : 'bg-black/40 border-white/10 text-gray-300 hover:border-white/20'
                                }`}
                              >
                                <div className="flex items-center gap-2 min-w-0">
                                  {checked ? (
                                    <CheckSquare className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                                  ) : (
                                    <Square className="w-3.5 h-3.5 text-gray-500 shrink-0" />
                                  )}
                                  <span className="text-[11px] font-semibold truncate">{t.label}</span>
                                </div>
                                <span className="font-mono font-bold text-[11px] text-amber-300 shrink-0 tabular-nums">
                                  {formatBRL(t.amount)}
                                </span>
                              </button>
                            );
                          })}
                          {expenseTollChoices.map((t) => {
                            const checked = selectedPromiseKeys.includes(t.key);
                            return (
                              <button
                                key={t.key}
                                type="button"
                                onClick={() => togglePromiseKey(t.key)}
                                className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border text-left transition-all cursor-pointer ${
                                  checked
                                    ? 'bg-amber-500/20 border-amber-400/50 text-amber-100'
                                    : 'bg-black/40 border-white/10 text-gray-300 hover:border-white/20'
                                }`}
                              >
                                <div className="flex items-center gap-2 min-w-0">
                                  {checked ? (
                                    <CheckSquare className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                                  ) : (
                                    <Square className="w-3.5 h-3.5 text-gray-500 shrink-0" />
                                  )}
                                  <span className="text-[11px] font-semibold truncate">{t.label}</span>
                                </div>
                                <span className="font-mono font-bold text-[11px] text-amber-300 shrink-0 tabular-nums">
                                  {formatBRL(t.amount)}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      )}

                      {/* Pedágio / Tag Avulso (caso ainda não esteja lançado nas despesas/semanal) */}
                      <div className="flex flex-wrap items-center gap-2 bg-black/40 border border-amber-500/25 rounded-lg px-2.5 py-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            const nextUse = !includeCustomPromiseToll;
                            setIncludeCustomPromiseToll(nextUse);
                            setPromiseError(null);
                            syncPromiseMessageIfNotEdited(
                              selectedPromiseKeys,
                              nextUse,
                              customPromiseTollLabel,
                              customPromiseTollAmount,
                              promiseTargetDate,
                              promiseNotes
                            );
                          }}
                          className="flex items-center gap-1.5 text-[11px] font-semibold text-amber-200 cursor-pointer shrink-0"
                        >
                          {includeCustomPromiseToll ? (
                            <CheckSquare className="w-3.5 h-3.5 text-amber-300" />
                          ) : (
                            <Square className="w-3.5 h-3.5 text-gray-500" />
                          )}
                          <span>+ Pedágio avulso:</span>
                        </button>
                        <input
                          type="text"
                          value={customPromiseTollLabel}
                          onChange={(e) => {
                            const nextLbl = e.target.value;
                            setCustomPromiseTollLabel(nextLbl);
                            syncPromiseMessageIfNotEdited(
                              selectedPromiseKeys,
                              includeCustomPromiseToll,
                              nextLbl,
                              customPromiseTollAmount,
                              promiseTargetDate,
                              promiseNotes
                            );
                          }}
                          placeholder="Descrição do pedágio"
                          className="flex-1 min-w-[120px] text-[11px] bg-black border border-white/15 rounded px-2 py-1 text-white focus:outline-hidden focus:border-amber-400"
                        />
                        <div className="w-24 shrink-0">
                          <CurrencyInput
                            value={customPromiseTollAmount}
                            onChange={(val) => {
                              const nextUse = val > 0 ? true : includeCustomPromiseToll;
                              if (val > 0 && !includeCustomPromiseToll) {
                                setIncludeCustomPromiseToll(true);
                              }
                              setCustomPromiseTollAmount(val);
                              setPromiseError(null);
                              syncPromiseMessageIfNotEdited(
                                selectedPromiseKeys,
                                nextUse,
                                customPromiseTollLabel,
                                val,
                                promiseTargetDate,
                                promiseNotes
                              );
                            }}
                            placeholder="0,00"
                            className="w-full text-[11px] bg-black border border-amber-500/35 rounded px-2 py-1 text-amber-200 font-mono focus:outline-hidden focus:border-amber-400"
                          />
                        </div>
                      </div>
                    </div>

                    {/* Resumo do Valor Total na Conta */}
                    <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-violet-500/15 border border-violet-500/30">
                      <span className="text-[11px] text-violet-200 font-semibold">
                        Itens selecionados na conta: <strong className="text-white">{selectedItems.length}</strong>
                      </span>
                      <span className="text-xs font-black text-emerald-300 font-mono tabular-nums">
                        Total da Promessa: {formatBRL(promiseTotalAmount)}
                      </span>
                    </div>

                    {/* Data Combinada, Telefone e Observação */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <div>
                        <label className="text-[9px] text-gray-300 block mb-0.5 font-semibold uppercase tracking-wider">
                          Data Combinada p/ Pagar *
                        </label>
                        <input
                          type="date"
                          value={promiseTargetDate}
                          onChange={(e) => {
                            const nextDate = e.target.value;
                            setPromiseTargetDate(nextDate);
                            setPromiseError(null);
                            syncPromiseMessageIfNotEdited(
                              selectedPromiseKeys,
                              includeCustomPromiseToll,
                              customPromiseTollLabel,
                              customPromiseTollAmount,
                              nextDate,
                              promiseNotes
                            );
                          }}
                          className="w-full text-xs bg-black border border-white/15 rounded-lg px-2 py-1.5 text-white focus:outline-hidden focus:border-violet-400 font-mono scheme-dark"
                        />
                      </div>

                      <div>
                        <label className="text-[9px] text-gray-300 block mb-0.5 font-semibold uppercase tracking-wider">
                          Telefone (WhatsApp)
                        </label>
                        <div className="relative flex items-center">
                          <span className="absolute left-2 font-mono text-[10px] text-gray-500 select-none font-semibold">
                            +55
                          </span>
                          <input
                            type="text"
                            placeholder="11999991234"
                            value={promisePhone}
                            onChange={(e) => {
                              let val = e.target.value.replace(/\D/g, '');
                              if (val.startsWith('55') && val.length > 2) {
                                val = val.substring(2);
                              }
                              setPromisePhone(val);
                              setPromiseError(null);
                            }}
                            className="w-full text-xs bg-black border border-white/15 rounded-lg pl-9 pr-2 py-1.5 text-white focus:outline-hidden focus:border-violet-400 font-mono"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="text-[9px] text-gray-300 block mb-0.5 font-semibold uppercase tracking-wider">
                          Observação (Opcional)
                        </label>
                        <input
                          type="text"
                          value={promiseNotes}
                          onChange={(e) => {
                            const nextNotes = e.target.value;
                            setPromiseNotes(nextNotes);
                            syncPromiseMessageIfNotEdited(
                              selectedPromiseKeys,
                              includeCustomPromiseToll,
                              customPromiseTollLabel,
                              customPromiseTollAmount,
                              promiseTargetDate,
                              nextNotes
                            );
                          }}
                          placeholder="Ex: Pagar até 18h via PIX"
                          className="w-full text-xs bg-black border border-white/15 rounded-lg px-2.5 py-1.5 text-white focus:outline-hidden focus:border-violet-400"
                        />
                      </div>
                    </div>

                    {/* Mensagem para WhatsApp firmando a promessa */}
                    <div>
                      <div className="flex justify-between items-center mb-1 gap-2">
                        <label className="text-[9px] text-violet-200 font-semibold uppercase tracking-wider">
                          Mensagem para Firmar a Promessa (WhatsApp)
                        </label>
                        {isPromiseMsgEdited && (
                          <button
                            type="button"
                            onClick={() => {
                              setIsPromiseMsgEdited(false);
                              syncPromiseMessageIfNotEdited(
                                selectedPromiseKeys,
                                includeCustomPromiseToll,
                                customPromiseTollLabel,
                                customPromiseTollAmount,
                                promiseTargetDate,
                                promiseNotes,
                                true
                              );
                            }}
                            className="text-[9px] bg-violet-500/15 hover:bg-violet-500/25 text-violet-200 px-2 py-0.5 rounded border border-violet-500/30 font-bold cursor-pointer"
                          >
                            ↻ Atualizar pelos itens
                          </button>
                        )}
                      </div>
                      <textarea
                        value={promiseMsgText}
                        onChange={(e) => {
                          setIsPromiseMsgEdited(true);
                          setPromiseMsgText(e.target.value);
                        }}
                        className="w-full text-xs bg-black border border-white/15 rounded-lg p-2.5 text-white focus:outline-hidden focus:border-violet-400 h-32 resize-none font-mono text-[11px] leading-relaxed"
                      />
                    </div>

                    {promiseError && (
                      <div className="text-[10px] text-rose-300 font-bold bg-rose-500/15 border border-rose-500/30 px-2.5 py-1.5 rounded-lg">
                        {promiseError}
                      </div>
                    )}

                    {/* Botões de Ação */}
                    <div className="flex flex-wrap items-center justify-end gap-1.5 pt-2 border-t border-violet-500/20">
                      <button
                        type="button"
                        onClick={() => setShowPaymentPromise(false)}
                        className="px-2.5 py-1.5 text-gray-400 hover:text-white text-[10px] cursor-pointer"
                      >
                        Cancelar
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSavePaymentPromise(false)}
                        className="px-3 py-1.5 bg-violet-600/25 hover:bg-violet-600/40 text-violet-200 border border-violet-500/40 rounded-lg font-bold text-[11px] flex items-center gap-1 cursor-pointer transition-all"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Salvar Promessa</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSavePaymentPromise(true)}
                        className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg font-bold text-[11px] flex items-center gap-1.5 shadow-md shadow-emerald-500/15 cursor-pointer transition-all"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>Firmar e Enviar WhatsApp</span>
                      </button>
                    </div>
                  </div>
                );
              })()}

              {promiseSavedNotice && (
                <div className="text-[11px] text-emerald-300 font-bold bg-emerald-500/15 border border-emerald-500/30 px-3 py-1.5 rounded-lg text-center">
                  {promiseSavedNotice}
                </div>
              )}

              {/* Lista de Promessas de Pagamento Registradas */}
              {vehicle.paymentPromises && vehicle.paymentPromises.length > 0 && (() => {
                const todayIso = getLocalTodayIso();
                const sortedPromises = vehicle.paymentPromises
                  .slice()
                  .sort((a, b) => {
                    if (a.status !== b.status) return a.status === 'pending' ? -1 : 1;
                    return (b.promisedDate || '').localeCompare(a.promisedDate || '');
                  });
                const pendingCount = sortedPromises.filter((pr) => pr.status === 'pending').length;

                return (
                  <div className="p-2.5 bg-violet-950/20 border border-violet-500/25 rounded-xl space-y-2">
                    <div className="flex items-center justify-between gap-2 pb-1 border-b border-violet-500/15">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-violet-200 flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 text-violet-300" />
                        <span>Promessas de Pagamento ({sortedPromises.length})</span>
                      </span>
                      {pendingCount > 0 && (
                        <span className="text-[9px] font-bold bg-violet-500/25 text-violet-200 border border-violet-400/30 px-1.5 py-0.5 rounded">
                          {pendingCount} pendente(s)
                        </span>
                      )}
                    </div>

                    <div className="space-y-1.5">
                      {sortedPromises.map((prom) => {
                        const isFulfilled = prom.status === 'fulfilled';
                        const isOverdue = !isFulfilled && Boolean(prom.promisedDate) && prom.promisedDate < todayIso;
                        const isDueToday = !isFulfilled && prom.promisedDate === todayIso;

                        return (
                          <div
                            key={prom.id}
                            className={`p-2 rounded-lg border space-y-1.5 ${
                              isFulfilled
                                ? 'bg-emerald-950/15 border-emerald-500/20'
                                : isOverdue
                                ? 'bg-rose-950/20 border-rose-500/30'
                                : isDueToday
                                ? 'bg-amber-950/20 border-amber-500/30'
                                : 'bg-black/45 border-violet-500/20'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2 flex-wrap">
                              <div className="flex items-center gap-2 flex-wrap">
                                {isFulfilled ? (
                                  <span className="text-[10px] font-bold text-emerald-300">✓ Cumprida</span>
                                ) : isOverdue ? (
                                  <span className="text-[10px] font-bold text-rose-300">⚠️ Promessa Atrasada</span>
                                ) : isDueToday ? (
                                  <span className="text-[10px] font-bold text-amber-300">🔔 Combinado p/ Hoje</span>
                                ) : (
                                  <span className="text-[10px] font-bold text-violet-300">⏳ Pendente</span>
                                )}
                                <span className="text-[10px] text-gray-300 font-mono">
                                  Para: <strong>{formatBrDateShort(prom.promisedDate)}</strong>
                                </span>
                                {prom.sentAt && (
                                  <span className="text-[9px] text-emerald-300/80 font-semibold">
                                    • Msg enviada
                                  </span>
                                )}
                              </div>
                              <span className="text-xs font-black font-mono text-white tabular-nums">
                                {formatBRL(prom.totalAmount)}
                              </span>
                            </div>

                            {prom.items && prom.items.length > 0 && (
                              <div className="flex flex-wrap gap-1">
                                {prom.items.map((it) => (
                                  <span
                                    key={it.id}
                                    className={`text-[9px] px-1.5 py-0.5 rounded border font-medium ${
                                      it.kind === 'toll'
                                        ? 'bg-amber-500/10 border-amber-500/25 text-amber-200'
                                        : 'bg-white/5 border-white/10 text-gray-200'
                                    }`}
                                  >
                                    {it.label}: {formatBRL(it.amount)}
                                  </span>
                                ))}
                              </div>
                            )}

                            {prom.notes && (
                              <p className="text-[10px] text-gray-400 italic">Obs.: {prom.notes}</p>
                            )}

                            <div className="flex items-center justify-end gap-1.5 pt-1 border-t border-white/5">
                              <button
                                type="button"
                                onClick={() =>
                                  openWhatsAppUrl(
                                    prom.phone || vehicle.driverPhone,
                                    prom.messageText
                                  )
                                }
                                className="px-2 py-0.5 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/30 rounded text-[9px] font-bold flex items-center gap-1 cursor-pointer"
                                title="Enviar / reenviar mensagem do acordo no WhatsApp"
                              >
                                <MessageCircle className="w-3 h-3" />
                                <span>WhatsApp</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleTogglePromiseFulfilled(prom.id)}
                                className={`px-2 py-0.5 rounded border text-[9px] font-bold flex items-center gap-1 cursor-pointer ${
                                  isFulfilled
                                    ? 'bg-white/5 hover:bg-white/10 text-gray-300 border-white/15'
                                    : 'bg-emerald-500/20 hover:bg-emerald-500/35 text-emerald-300 border-emerald-500/35'
                                }`}
                              >
                                <Check className="w-3 h-3" />
                                <span>{isFulfilled ? 'Reabrir' : 'Marcar Cumprida'}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  if (onShowDeleteConfirm) {
                                    onShowDeleteConfirm(
                                      'Excluir Promessa?',
                                      `Deseja realmente excluir esta promessa de pagamento de ${formatBRL(prom.totalAmount)}?`,
                                      () => handleDeletePaymentPromise(prom.id)
                                    );
                                  } else {
                                    handleDeletePaymentPromise(prom.id);
                                  }
                                }}
                                className="text-gray-500 hover:text-rose-400 p-0.5 rounded cursor-pointer"
                                title="Excluir promessa"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}

              {showAddPayment && (
                <div className="p-3 bg-neutral-900 rounded-lg border border-white/10 space-y-2">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <div>
                      <label className="text-[9px] text-gray-400 block mb-0.5">Data</label>
                      <input
                        type="date"
                        value={newPaymentDate}
                        onChange={(e) => setNewPaymentDate(e.target.value)}
                        className="w-full text-xs bg-black border border-white/10 rounded-md px-2 py-1 text-white focus:outline-hidden font-mono"
                      />
                    </div>
                    <div>
                      <label className="text-[9px] text-gray-400 block mb-0.5">Valor Semanal (R$)</label>
                      <CurrencyInput
                        value={newPaymentAmount}
                        onChange={setNewPaymentAmount}
                        placeholder="0,00"
                        className="w-full text-xs bg-black border border-white/10 rounded-md px-2 py-1 text-white focus:outline-hidden font-mono"
                        autoFocus
                      />
                    </div>
                    <div>
                      <label className="text-[9px] text-amber-300 block mb-0.5">Pedágio / Tag (R$)</label>
                      <CurrencyInput
                        value={newPaymentTollAmount}
                        onChange={setNewPaymentTollAmount}
                        placeholder="0,00"
                        className="w-full text-xs bg-black border border-amber-500/35 rounded-md px-2 py-1 text-amber-200 focus:outline-hidden focus:border-amber-400 font-mono"
                      />
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] pt-1">
                    <span className="text-gray-300">
                      Total c/ Pedágio:{' '}
                      <strong className="font-mono text-emerald-400">
                        {formatBRL(roundCurrencyVal((Number(newPaymentAmount) || 0) + (Number(newPaymentTollAmount) || 0)))}
                      </strong>
                    </span>
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setShowAddPayment(false);
                          setNewPaymentAmount(0);
                          setNewPaymentTollAmount(0);
                        }}
                        className="px-2 py-1 text-gray-400 hover:text-white"
                      >
                        Cancelar
                      </button>
                      <button
                        type="button"
                        onClick={handleAddPayment}
                        className="px-3 py-1 bg-blue-600 hover:bg-blue-500 text-white rounded font-bold cursor-pointer"
                      >
                        Adicionar
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Pagamentos do Mês Sempre Visível + Meses Futuros + Meses Anteriores Arquivados */}
              {(() => {
                const nowLocal = new Date();
                const todayLocalIso = `${nowLocal.getFullYear()}-${String(nowLocal.getMonth() + 1).padStart(2, '0')}-${String(nowLocal.getDate()).padStart(2, '0')}`;
                const selectedMonthKey = `${currentYear}-${String(currentMonth + 1).padStart(2, '0')}`;
                const getMonthKey = (dateStr?: string) =>
                  typeof dateStr === 'string' && dateStr.length >= 7 ? dateStr.slice(0, 7) : '';

                const allPayments = (vehicle.weeklyPayments || []).slice().sort((a, b) => b.date.localeCompare(a.date));
                const currentMonthPayments = allPayments.filter((wp) => isCurrentMonth(wp.date));
                const archivedPayments = allPayments.filter((wp) => {
                  const mk = getMonthKey(wp.date);
                  return mk !== '' && mk < selectedMonthKey;
                });
                const futurePayments = allPayments
                  .filter((wp) => {
                    const mk = getMonthKey(wp.date);
                    return mk !== '' && mk > selectedMonthKey;
                  })
                  .slice()
                  .sort((a, b) => a.date.localeCompare(b.date));

                const archivedOverdueCount = archivedPayments.filter(
                  (p) => !isWeeklyPaymentPaid(p) && !isWeeklyPaymentPreviousContract(p) && p.date < todayLocalIso
                ).length;

                const paidMonthPayments = currentMonthPayments.filter((p) => isWeeklyPaymentPaid(p));
                const pendingMonthPayments = currentMonthPayments.filter(
                  (p) => !isWeeklyPaymentPaid(p) && !isWeeklyPaymentPreviousContract(p)
                );
                const totalMonthPaid = paidMonthPayments.reduce((acc, p) => acc + (p.amount || 0), 0);
                const totalMonthPending = pendingMonthPayments.reduce((acc, p) => acc + (p.amount || 0), 0);
                const totalAllPaid = allPayments.filter((p) => isWeeklyPaymentPaid(p)).reduce((acc, p) => acc + getRentAmountFromPayment(p, vehicle), 0);
                const monthAccrual = calculateMonthProportionalAccrual(vehicle, currentMonth, currentYear);
                const dailyBalance = calculateVehicleDailyBalance(vehicle, todayLocalIso);
                const selectedMonthLabel = new Date(currentYear, currentMonth, 1, 12, 0, 0).toLocaleDateString('pt-BR', {
                  month: 'long',
                  year: 'numeric',
                });

                const firstWeeklyTollIds = new Set<string>();
                const registerFirstWeeklyTollForList = (list: WeeklyPayment[]) => {
                  const activeAsc = list
                    .filter((wp) => !isWeeklyPaymentPreviousContract(wp))
                    .slice()
                    .sort((a, b) => a.date.localeCompare(b.date));
                  if (activeAsc.length === 0) return;
                  const target = activeAsc[0];
                  if (target?.id) {
                    firstWeeklyTollIds.add(target.id);
                  }
                };
                registerFirstWeeklyTollForList(currentMonthPayments);
                const futureMonthKeys = Array.from(new Set(futurePayments.map((wp) => getMonthKey(wp.date)).filter(Boolean)));
                for (const mk of futureMonthKeys) {
                  registerFirstWeeklyTollForList(futurePayments.filter((wp) => getMonthKey(wp.date) === mk));
                }

                const renderPaymentRow = (p: WeeklyPayment, sectionType: 'current' | 'archived' | 'future') => {
                  const isArchivedRow = sectionType === 'archived';
                  const isFutureRow = sectionType === 'future';
                  const isPaid = isWeeklyPaymentPaid(p);
                  const isPrevContract = isWeeklyPaymentPreviousContract(p);
                  const dateObj = new Date(p.date + 'T12:00:00');
                  const monthYearStr = dateObj.toLocaleDateString('pt-BR', { month: 'short', year: 'numeric' });
                  const isOverdue = !isPaid && !isPrevContract && p.date < todayLocalIso;
                  const isDueToday = !isPaid && !isPrevContract && p.date === todayLocalIso;
                  const tollVal = Number(p.tollAmount) || 0;
                  const canAddSingleToll =
                    !isArchivedRow &&
                    !isPrevContract &&
                    tollVal <= 0 &&
                    firstWeeklyTollIds.has(p.id);

                  return (
                    <div
                      key={p.id}
                      className={`p-2.5 sm:p-3 rounded-xl border transition-colors space-y-2 ${
                        isPrevContract
                          ? 'bg-teal-950/15 border-teal-500/20 hover:bg-teal-950/25'
                          : !isPaid
                          ? isOverdue
                            ? 'bg-rose-950/20 border-rose-500/25 hover:bg-rose-950/30'
                            : isDueToday
                            ? 'bg-amber-950/20 border-amber-500/30 hover:bg-amber-950/30'
                            : 'bg-white/[0.02] border-white/10 hover:bg-white/[0.04]'
                          : isArchivedRow
                          ? 'bg-purple-950/15 hover:bg-purple-950/25 border-purple-500/15'
                          : 'bg-emerald-950/10 border-emerald-500/15 hover:bg-emerald-950/20'
                      }`}
                    >
                      {/* Linha 1: Data + Status à esquerda | Valor total à direita */}
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0 flex-wrap">
                          <input
                            type="date"
                            value={p.date}
                            onChange={(e) => handleEditPaymentDate(p.id, e.target.value)}
                            className="w-[122px] shrink-0 bg-black/50 border border-white/15 rounded-lg px-2 py-1 text-[11px] text-gray-200 font-mono focus:outline-hidden focus:border-blue-500 scheme-dark cursor-pointer"
                            title="Editar data do pagamento"
                          />
                          {isPrevContract ? (
                            <span className="text-[10px] font-bold text-teal-300 whitespace-nowrap shrink-0">
                              ✓ Pago (Contrato Anterior)
                            </span>
                          ) : isPaid ? (
                            <span className={`text-[10px] font-bold whitespace-nowrap shrink-0 ${p.isPartial ? 'text-amber-300' : 'text-emerald-300'}`}>
                              {p.isPartial ? '✓ Pago Parcial' : '✓ Pago'}
                            </span>
                          ) : isOverdue ? (
                            <span className="text-[10px] font-bold text-rose-300 whitespace-nowrap shrink-0">
                              • Atrasado{p.isResidual ? ' (Residual)' : ''}
                            </span>
                          ) : isDueToday ? (
                            <span className="text-[10px] font-bold text-amber-300 whitespace-nowrap shrink-0">
                              • Vence Hoje{p.isResidual ? ' (Residual)' : ''}
                            </span>
                          ) : (
                            <span className="text-[10px] font-bold text-sky-300 whitespace-nowrap shrink-0">
                              • Previsto{p.isResidual ? ' (Residual)' : ''}
                            </span>
                          )}
                        </div>

                        <div className="shrink-0 tabular-nums font-bold text-xs text-white whitespace-nowrap">
                          <InlineEdit
                            value={p.amount}
                            label="Pagamento Semanal"
                            onSave={(val) => handleEditPayment(p.id, val)}
                          />
                        </div>
                      </div>

                      {/* Linha 2: Detalhes à esquerda | Ações sem sobreposição à direita */}
                      <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-white/5 flex-wrap">
                        <div className="flex items-center gap-2 flex-wrap text-[10px] text-gray-400 min-w-0">
                          {(() => {
                            const periodInfo = getPaymentPeriodInfo(p, vehicle);
                            const share = getPaymentMonthShare(p, currentMonth, currentYear, vehicle);
                            const shortBr = (iso: string) => {
                              const pts = iso.split('-');
                              return pts.length === 3 ? `${pts[2]}/${pts[1]}` : iso;
                            };
                            return (
                              <>
                                <span className="text-gray-400 font-mono whitespace-nowrap" title="Período de diárias coberto por esta parcela">
                                  {shortBr(periodInfo.startIso)}–{shortBr(periodInfo.endIso)} ({periodInfo.days}d)
                                </span>
                                {sectionType === 'current' && share.isCrossMonth && (
                                  <span
                                    className="text-cyan-300 font-mono font-semibold whitespace-nowrap"
                                    title={`Competência proporcional neste mês (${shortBr(share.overlapStartIso)} a ${shortBr(share.overlapEndIso)})`}
                                  >
                                    • No mês: {share.daysInMonth}/{share.totalDays}d ({formatBRL(share.proportionalRent)})
                                  </span>
                                )}
                              </>
                            );
                          })()}
                          {isPaid && !isPrevContract && p.paidDate && p.paidDate !== p.date && (
                            <span className="whitespace-nowrap">
                              Pago em {new Date(p.paidDate + 'T12:00:00').toLocaleDateString('pt-BR')}
                            </span>
                          )}
                          {isArchivedRow && (
                            <span className="text-purple-300 font-mono font-semibold whitespace-nowrap">
                              Arquivado ({monthYearStr})
                            </span>
                          )}
                          {isFutureRow && (
                            <span className="text-sky-300 font-mono font-semibold whitespace-nowrap">
                              {monthYearStr}
                            </span>
                          )}
                          {isPaid && p.isPartial && p.originalAmount && (
                            <span className="text-amber-300/90 font-semibold whitespace-nowrap">
                              Pago parcial de {formatBRL(p.originalAmount)}
                            </span>
                          )}
                          {!isPaid && p.isResidual && p.residualOriginalAmount && (
                            <span className="text-orange-300 font-semibold whitespace-nowrap">
                              Restante de {formatBRL(p.residualOriginalAmount)}
                            </span>
                          )}
                          {p.isProportional && p.proportionalDays && (
                            <span
                              className="text-indigo-300 font-semibold whitespace-nowrap"
                              title={
                                p.proportionalBaseDate
                                  ? `Cobrança proporcional de ${p.proportionalDays} dia(s) (${new Date(p.proportionalBaseDate + 'T12:00:00').toLocaleDateString('pt-BR')} até ${new Date(p.date + 'T12:00:00').toLocaleDateString('pt-BR')})`
                                  : `Cobrança proporcional de ${p.proportionalDays} dia(s)`
                              }
                            >
                              Proporcional ({p.proportionalDays}d)
                            </span>
                          )}
                          {tollVal > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingTollPaymentId(p.id);
                                setEditingTollAmount(tollVal);
                              }}
                              className="text-amber-300 hover:text-amber-200 font-semibold whitespace-nowrap underline decoration-amber-500/40 underline-offset-2 cursor-pointer"
                              title="Clique para editar ou zerar o valor de Pedágio/Tag"
                            >
                              Semanal {formatBRL(getWeeklyBaseFromPayment(p, vehicle))} + Pedágio {formatBRL(tollVal)}
                            </button>
                          )}
                          {p.sentMessages && p.sentMessages.length > 0 && (
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedSentMsgsPaymentId((prev) => (prev === p.id ? null : p.id))
                              }
                              className="inline-flex items-center gap-1 text-emerald-300 hover:text-emerald-200 font-semibold whitespace-nowrap underline decoration-emerald-500/40 underline-offset-2 cursor-pointer"
                              title="Ver mensagens de cobrança enviadas para este pagamento"
                            >
                              <MessageCircle className="w-3 h-3" />
                              <span>
                                {p.sentMessages.length === 1
                                  ? '1 msg enviada'
                                  : `${p.sentMessages.length} msgs enviadas`}
                              </span>
                            </button>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0 ml-auto">
                          {canAddSingleToll && editingTollPaymentId !== p.id && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingTollPaymentId(p.id);
                                setEditingTollAmount(0);
                              }}
                              className="px-2 py-1 bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/30 rounded-lg text-[10px] font-bold whitespace-nowrap cursor-pointer transition-colors"
                              title="Adicionar Pedágio / Tag na 1ª semanal do mês"
                            >
                              + Pedágio
                            </button>
                          )}
                          {isPrevContract ? null : !isPaid ? (
                            <button
                              type="button"
                              onClick={() => {
                                setPaymentConfirmModal({
                                  type: 'weekly',
                                  title: p.isResidual ? 'Confirmar Pagamento Residual' : 'Confirmar Pagamento Semanal',
                                  amount: p.amount,
                                  paymentId: p.id,
                                  initialDate: todayLocalIso,
                                  dueDate: p.date,
                                });
                              }}
                              className="px-2.5 py-1 bg-amber-500/20 hover:bg-amber-400 text-amber-300 hover:text-slate-950 border border-amber-500/40 rounded-lg text-[10px] font-bold flex items-center gap-1 whitespace-nowrap transition-all cursor-pointer"
                              title="Escolher o dia em que foi pago no calendário e confirmar recebimento"
                            >
                              <Check className="w-3 h-3" />
                              <span>Confirmar</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                  const { doc, fileName, whatsappText } = await generatePaymentReceiptPDF(vehicle, p);
                                  doc.save(fileName);
                                  let cleanPhone = (vehicle.driverPhone || '').replace(/\D/g, '');
                                  if (cleanPhone && !cleanPhone.startsWith('55')) {
                                    cleanPhone = '55' + cleanPhone;
                                  }
                                  const waUrl = cleanPhone
                                    ? `https://wa.me/${cleanPhone}?text=${encodeURIComponent(whatsappText)}`
                                    : `https://wa.me/?text=${encodeURIComponent(whatsappText)}`;
                                  window.open(waUrl, '_blank');
                                } catch (err) {
                                  console.error('Erro ao gerar recibo:', err);
                                }
                              }}
                              className="px-2.5 py-1 bg-emerald-500/15 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/30 rounded-lg text-[10px] font-bold flex items-center gap-1 whitespace-nowrap transition-colors cursor-pointer"
                              title="Baixar Recibo em PDF e enviar confirmação no WhatsApp do motorista"
                            >
                              <FileText className="w-3 h-3" />
                              <span>Recibo</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              if (onShowDeleteConfirm) {
                                onShowDeleteConfirm("Excluir Pagamento?", `Deseja realmente excluir este registro de pagamento de ${formatBRL(p.amount)}?`, () => handleDeletePayment(p.id));
                              } else if (window.confirm("Deseja realmente excluir este pagamento?")) {
                                handleDeletePayment(p.id);
                              }
                            }}
                            className="text-gray-500 hover:text-rose-400 transition-colors p-1 rounded cursor-pointer shrink-0"
                            title="Excluir pagamento"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Editor inline dedicado para Pedágio/Tag (sem comprimir a linha) */}
                      {editingTollPaymentId === p.id && (
                        <div className="pt-2 border-t border-amber-500/25 flex flex-wrap items-center justify-between gap-2 bg-black/40 rounded-lg px-2.5 py-2">
                          <span className="text-[10px] text-amber-300 font-bold whitespace-nowrap">
                            Pedágio / Tag (1ª Semanal):
                          </span>
                          <div className="flex items-center gap-1.5 ml-auto">
                            <CurrencyInput
                              value={editingTollAmount}
                              onChange={setEditingTollAmount}
                              placeholder="0,00"
                              className="w-24 text-xs bg-black border border-amber-500/40 rounded-md px-2 py-1 text-amber-200 font-mono focus:outline-hidden focus:border-amber-400"
                              autoFocus
                            />
                            <button
                              type="button"
                              onClick={() => handleEditPaymentToll(p.id, editingTollAmount)}
                              className="px-2.5 py-1 bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-md text-[10px] font-bold whitespace-nowrap cursor-pointer"
                              title="Somar Pedágio/Tag junto à semanal"
                            >
                              Somar
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingTollPaymentId(null)}
                              className="text-gray-400 hover:text-white p-1 cursor-pointer"
                              title="Cancelar"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      )}

                      {/* Mensagens de cobrança enviadas e salvas neste pagamento */}
                      {expandedSentMsgsPaymentId === p.id && p.sentMessages && p.sentMessages.length > 0 && (
                        <div className="pt-2 border-t border-emerald-500/20 space-y-2">
                          <div className="flex items-center justify-between text-[10px]">
                            <span className="text-emerald-300 font-bold flex items-center gap-1">
                              <MessageCircle className="w-3 h-3" />
                              Mensagens enviadas ({p.sentMessages.length})
                            </span>
                            <button
                              type="button"
                              onClick={() => setExpandedSentMsgsPaymentId(null)}
                              className="text-gray-400 hover:text-white p-0.5 cursor-pointer"
                              title="Fechar mensagens enviadas"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          <div className="space-y-1.5 max-h-56 overflow-y-auto pr-0.5">
                            {[...p.sentMessages].reverse().map((msg) => {
                              const sentDateObj = msg.sentAt ? new Date(msg.sentAt) : null;
                              const sentFormatted =
                                sentDateObj && !isNaN(sentDateObj.getTime())
                                  ? `${sentDateObj.toLocaleDateString('pt-BR')} às ${sentDateObj.toLocaleTimeString('pt-BR', {
                                      hour: '2-digit',
                                      minute: '2-digit',
                                    })}`
                                  : '';
                              return (
                                <div
                                  key={msg.id}
                                  className="p-2 rounded-lg bg-black/50 border border-emerald-500/15 space-y-1"
                                >
                                  <div className="flex items-center justify-between gap-2 text-[9px] text-gray-400 flex-wrap">
                                    <span className="font-bold text-emerald-300">
                                      {getSentPaymentMessageTypeLabel(msg.type)}
                                    </span>
                                    {sentFormatted && (
                                      <span className="font-mono text-gray-400">{sentFormatted}</span>
                                    )}
                                  </div>
                                  <pre className="text-[11px] text-gray-200 whitespace-pre-wrap font-sans leading-relaxed break-words">
                                    {msg.text}
                                  </pre>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                };

                return (
                  <div className="space-y-3">
                    {/* Seção sempre visível: Pagamentos do Mês Atual */}
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2 pt-1">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-blue-300 flex items-center gap-1.5">
                          <Calendar className="w-3.5 h-3.5 text-blue-400" />
                          <span>Pagamentos de {selectedMonthLabel} ({currentMonthPayments.length})</span>
                        </span>
                      </div>

                      <div className="space-y-2">
                        {currentMonthPayments.length === 0 ? (
                          <p className="text-[10px] text-gray-500 italic text-center py-3">
                            Nenhum pagamento registrado neste mês.
                          </p>
                        ) : (
                          currentMonthPayments.map((p) => renderPaymentRow(p, 'current'))
                        )}
                      </div>
                    </div>

                    {/* Totais do Mês Atual + Competência Proporcional + Saldo de Diárias */}
                    {(allPayments.length > 0 || dailyBalance.weeklyRate > 0) && (
                      <div className="space-y-2.5 pt-2 border-t border-white/5">
                        {allPayments.length > 0 && (
                          <div className="flex flex-col gap-1.5 text-[11px] text-gray-400">
                            <div className="flex items-center justify-between gap-2">
                              <span>
                                Receita Proporcional no Mês ({monthAccrual.paidDaysInMonth}d pagos):
                              </span>
                              <span className="font-mono tabular-nums text-emerald-400 font-bold text-xs whitespace-nowrap">
                                {formatBRL(monthAccrual.paidTotalCompetencia)}
                              </span>
                            </div>
                            {Math.abs(totalMonthPaid - monthAccrual.paidTotalCompetencia) > 0.01 && (
                              <div className="flex items-center justify-between gap-2 text-[10px] text-gray-400">
                                <span>Recebido por Data no Mês ({paidMonthPayments.length} pago(s)):</span>
                                <span className="font-mono tabular-nums text-gray-200 whitespace-nowrap">
                                  {formatBRL(totalMonthPaid)}
                                </span>
                              </div>
                            )}
                            {monthAccrual.crossMonthContributions.length > 0 && (
                              <div className="text-[10px] text-cyan-300/90 bg-cyan-500/10 border border-cyan-500/20 rounded-lg px-2.5 py-1.5 space-y-0.5">
                                {monthAccrual.crossMonthContributions.map(({ payment, share, isPaid }) => {
                                  const fmt = (iso: string) => {
                                    const pts = iso.split('-');
                                    return pts.length === 3 ? `${pts[2]}/${pts[1]}` : iso;
                                  };
                                  return (
                                    <div key={`cm-${payment.id}`} className="flex items-center justify-between gap-2">
                                      <span className="truncate">
                                        {isPaid ? '✓' : '•'} {share.daysInMonth}d ({fmt(share.overlapStartIso)}–{fmt(share.overlapEndIso)}) da parcela de {fmt(payment.date)}
                                      </span>
                                      <span className="font-mono tabular-nums shrink-0">
                                        {formatBRL(share.proportionalRent)}
                                      </span>
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                            {(archivedPayments.length > 0 || futurePayments.some((p) => isWeeklyPaymentPaid(p))) && (
                              <div className="flex items-center justify-between gap-2 text-[10px] text-gray-500">
                                <span>Total Aluguel Pago (Contrato):</span>
                                <span className="font-mono tabular-nums whitespace-nowrap">{formatBRL(totalAllPaid)}</span>
                              </div>
                            )}
                            {(pendingMonthPayments.length > 0 || monthAccrual.pendingTotalCompetencia > 0) && (
                              <div className="flex items-center justify-between gap-2 text-[11px] text-amber-300/90">
                                <span>
                                  Em aberto / Previsto no Mês ({monthAccrual.pendingDaysInMonth}d):
                                </span>
                                <span className="font-mono tabular-nums font-bold whitespace-nowrap">
                                  {formatBRL(monthAccrual.pendingTotalCompetencia || totalMonthPending)}
                                </span>
                              </div>
                            )}
                          </div>
                        )}

                        {dailyBalance.weeklyRate > 0 && dailyBalance.daysElapsed > 0 && (
                          <div className="p-2.5 rounded-xl bg-black/40 border border-white/10 space-y-1.5 text-[10px]">
                            <div className="flex items-center justify-between gap-2 flex-wrap">
                              <span className="font-bold text-gray-300 uppercase tracking-wider text-[9px]">
                                Saldo Proporcional de Diárias (Contrato)
                              </span>
                              <span className="font-mono text-gray-400 text-[9px]">
                                Diária: {formatBRL(dailyBalance.dailyRate)}/dia
                              </span>
                            </div>
                            <div className="grid grid-cols-3 gap-2 pt-1 border-t border-white/5">
                              <div>
                                <span className="text-gray-400 block text-[9px]">
                                  Devido ({dailyBalance.daysElapsed}d)
                                </span>
                                <span className="font-mono tabular-nums font-bold text-gray-200">
                                  {formatBRL(dailyBalance.expectedRentToDate)}
                                </span>
                              </div>
                              <div>
                                <span className="text-gray-400 block text-[9px]">
                                  Pago ({dailyBalance.paidDaysEquivalent}d)
                                </span>
                                <span className="font-mono tabular-nums font-bold text-emerald-300">
                                  {formatBRL(dailyBalance.totalRentPaid)}
                                </span>
                              </div>
                              <div className="text-right">
                                <span className="text-gray-400 block text-[9px]">
                                  {dailyBalance.status === 'credit'
                                    ? `Sobra (+${dailyBalance.balanceDaysEquivalent}d)`
                                    : dailyBalance.status === 'debt'
                                    ? `Falta (-${dailyBalance.balanceDaysEquivalent}d)`
                                    : 'Em dia'}
                                </span>
                                <span
                                  className={`font-mono tabular-nums font-bold ${
                                    dailyBalance.status === 'credit'
                                      ? 'text-emerald-400'
                                      : dailyBalance.status === 'debt'
                                      ? 'text-rose-400'
                                      : 'text-emerald-400'
                                  }`}
                                >
                                  {dailyBalance.status === 'credit'
                                    ? `+${formatBRL(dailyBalance.balance)}`
                                    : dailyBalance.status === 'debt'
                                    ? `-${formatBRL(Math.abs(dailyBalance.balance))}`
                                    : 'R$ 0,00'}
                                </span>
                              </div>
                            </div>
                            {dailyBalance.totalTollPaid > 0 && (
                              <p className="text-[9px] text-amber-300/80 pt-0.5">
                                * Aluguel líquido: exclui {formatBRL(dailyBalance.totalTollPaid)} de pedágio/tag já pago.
                              </p>
                            )}
                          </div>
                        )}
                      </div>
                    )}

                    {/* Meses Futuros (colapsado por padrão, sem ocultar o mês atual) */}
                    {futurePayments.length > 0 && (
                      <div className="pt-1 border-t border-white/5 space-y-2">
                        <button
                          type="button"
                          onClick={() => setShowFuturePayments((prev) => !prev)}
                          className="w-full text-left p-2.5 bg-sky-500/10 hover:bg-sky-500/15 border border-sky-500/25 rounded-xl text-[10px] text-sky-300 flex items-center justify-between gap-2 transition-colors cursor-pointer shadow-xs"
                        >
                          <span className="flex items-center gap-1.5 font-semibold flex-wrap">
                            <Calendar className="w-3.5 h-3.5 shrink-0 text-sky-400" />
                            <span>Meses Futuros ({futurePayments.length})</span>
                          </span>
                          <span className="font-bold underline text-[9px] uppercase tracking-wide shrink-0 whitespace-nowrap">
                            {showFuturePayments ? 'Ocultar' : 'Ver Futuros'}
                          </span>
                        </button>

                        {showFuturePayments && (
                          <div className="space-y-2 pt-1">
                            {futurePayments.map((p) => renderPaymentRow(p, 'future'))}
                          </div>
                        )}
                      </div>
                    )}

                    {/* Meses Anteriores / Arquivados (colapsado por padrão, sem ocultar o mês atual) */}
                    {archivedPayments.length > 0 && (
                      <div className="pt-1 border-t border-white/5 space-y-2">
                        <button
                          type="button"
                          onClick={() => setShowArchivedPayments((prev) => !prev)}
                          className="w-full text-left p-2.5 bg-amber-500/10 hover:bg-amber-500/15 border border-amber-500/25 rounded-xl text-[10px] text-amber-300 flex items-center justify-between gap-2 transition-colors cursor-pointer shadow-xs"
                        >
                          <span className="flex items-center gap-1.5 font-semibold flex-wrap">
                            <Archive className="w-3.5 h-3.5 shrink-0 text-amber-400" />
                            <span>Meses Anteriores Arquivados ({archivedPayments.length})</span>
                            {archivedOverdueCount > 0 && (
                              <span className="text-[9px] bg-rose-500/20 text-rose-300 border border-rose-500/30 px-1.5 py-0.2 rounded font-bold whitespace-nowrap">
                                {archivedOverdueCount} em atraso
                              </span>
                            )}
                          </span>
                          <span className="font-bold underline text-[9px] uppercase tracking-wide shrink-0 whitespace-nowrap">
                            {showArchivedPayments ? 'Ocultar' : 'Ver Arquivados'}
                          </span>
                        </button>

                        {showArchivedPayments && (
                          <div className="space-y-2 pt-1">
                            {archivedPayments.map((p) => renderPaymentRow(p, 'archived'))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>
          </div>
        )}

          {/* TAB 3: Manutenções */}
          {activeTab === 'manutencao' && (
            <div className="space-y-4 animate-in fade-in duration-150">
              {/* Lock Banner if vehicle is locked due to overdue KM (> 600 KM past limit) */}
              {isVehicleLocked && (
                <div className="p-3.5 bg-rose-950/40 border border-rose-500/50 rounded-xl space-y-2.5 mb-4 shadow-lg">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="text-xs font-bold text-rose-300 flex items-center gap-1.5">
                      <AlertOctagon className="w-4 h-4 text-rose-400 shrink-0" />
                      <span>🔒 VEÍCULO TRAVADO POR KM VENCIDO (+600 KM ALÉM DO LIMITE)</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const nowCur = vehicle.preventiveMaintCurrentKm || vehicle.currentKm || 0;
                        onUpdateVehicle({
                          ...vehicle,
                          preventiveMaintLastKm: nowCur,
                          preventiveMaintNextKm: nowCur + 7000,
                          preventiveMaintIntervalKm: 7000,
                        });
                        alert(`✅ Revisão confirmada com sucesso! KM da última preventiva atualizado para ${nowCur.toLocaleString('pt-BR')} KM e veículo destravado.`);
                      }}
                      className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 shadow-md shadow-emerald-500/20 cursor-pointer transition-all"
                    >
                      <Check className="w-4 h-4" /> Confirmar Revisão & Destravar
                    </button>
                  </div>
                  <p className="text-[11px] text-rose-200 leading-relaxed">
                    A quilometragem atual ({activeCurrentKm.toLocaleString('pt-BR')} KM) ultrapassou o limite da revisão ({reviewLimitKm.toLocaleString('pt-BR')} KM) em mais de 600 KM. A edição e alteração de dados do veículo estão totalmente bloqueadas até que a revisão seja realizada e confirmada.
                  </p>
                </div>
              )}

              {/* Agenda de Manutenção Preventiva */}
              <div id={`agenda-section-${vehicle.id}`} className="bg-white/[0.02] p-4 rounded-xl border border-white/5 space-y-3 mb-4">
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center text-xs pb-2 border-b border-white/5 gap-2">
                <button
                  type="button"
                  onClick={() => setIsAgendaExpanded(!isAgendaExpanded)}
                  className="flex justify-between items-center w-full text-left font-bold text-gray-300 gap-2 uppercase tracking-wider text-[10px] hover:text-white transition-colors cursor-pointer py-0.5"
                  title="Clique para alternar a Agenda de Manutenção"
                >
                  <span className="flex flex-wrap items-center gap-1.5">
                    <Wrench className="w-3.5 h-3.5 text-emerald-400 shrink-0" /> 
                    <span>Agenda de Manutenção Preventiva (De 7 em 7 Mil KM)</span>
                    {vehicle.preventiveMaintCurrentKm ? (
                      <span className="text-gray-400 text-[10px] normal-case font-mono">
                        (KM: {vehicle.preventiveMaintCurrentKm.toLocaleString('pt-BR')})
                      </span>
                    ) : null}
                  </span>
                  <span className="flex items-center gap-1.5 text-[10px] text-blue-400 font-semibold bg-blue-500/10 hover:bg-blue-500/20 px-2.5 py-1 rounded-md border border-blue-500/15 shrink-0">
                    {revCountdown && revCountdown.isWithin3Days && !isAgendaExpanded && (
                      <span className="text-[9px] text-amber-300 bg-amber-500/20 border border-amber-500/30 px-1.5 py-0.5 rounded font-mono font-bold animate-pulse">
                        ⏱️ REVISÃO EM: {revCountdown.text}
                      </span>
                    )}
                    <span>{isAgendaExpanded ? 'Recolher' : 'Agenda'}</span>
                    {isAgendaExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                  </span>
                </button>
                {(vehicle.preventiveMaintNextKm || vehicle.preventiveMaintDate || vehicle.preventiveMaintCurrentKm) && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onUpdateVehicle({
                        ...vehicle,
                        preventiveMaintLastKm: undefined,
                        preventiveMaintCurrentKm: undefined,
                        preventiveMaintNextKm: undefined,
                        preventiveMaintDate: undefined,
                      });
                    }}
                    className="sm:ml-2 px-2.5 py-1 bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 font-bold rounded-lg border border-rose-500/20 text-[10px] flex items-center gap-1 transition-all shrink-0 cursor-pointer self-end sm:self-center"
                    title="Excluir Agenda de Manutenção Preventiva"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Excluir</span>
                  </button>
                )}
              </div>

              {isAgendaExpanded && (
                <div className="space-y-3 pt-1 animate-in slide-in-from-top-1 duration-150">
                  {/* KM da Última Preventiva, KM Atual e KM Limite (7 em 7 mil) + Botão Salvar Dados */}
                  <div className="bg-black/40 p-3.5 rounded-xl border border-white/10 space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="text-[10px] text-gray-300 font-semibold mb-1 block uppercase tracking-wider">
                          KM da Última Preventiva
                        </label>
                        <div className="text-xs bg-black/80 border border-white/20 rounded-lg px-2.5 py-2 text-white font-mono font-bold flex items-center justify-between">
                          <span>{lastKmVal.toLocaleString('pt-BR')} KM</span>
                          <span className="text-[9px] text-gray-400 font-normal">Fixo</span>
                        </div>
                      </div>
                      <div>
                        <label className="text-[10px] text-gray-300 font-semibold mb-1 block uppercase tracking-wider">
                          KM Atual
                        </label>
                        <input
                          type="number"
                          value={editCurrentKm === 0 ? '' : editCurrentKm}
                          onChange={(e) => setEditCurrentKm(e.target.value === '' ? 0 : Number(e.target.value))}
                          disabled={isVehicleLocked}
                          className="w-full text-xs bg-black border border-white/20 rounded-lg px-2.5 py-2 text-white font-mono focus:outline-hidden focus:border-emerald-500 disabled:opacity-50"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] text-blue-300 font-semibold mb-1 block uppercase tracking-wider">
                          KM Limite Pra Revisão (+7.000 KM)
                        </label>
                        <div className="text-xs bg-black/80 border border-blue-500/35 rounded-lg px-2.5 py-2 text-blue-300 font-mono font-bold flex items-center justify-between">
                          <span>{(lastKmVal + 7000).toLocaleString('pt-BR')} KM</span>
                          <span className="text-[9px] text-gray-400 font-normal">7 em 7 mil</span>
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-white/5">
                      <div>
                        <label className="text-[10px] text-gray-300 font-semibold mb-1 block uppercase tracking-wider">
                          Data da Preventiva
                        </label>
                        <input
                          type="date"
                          value={editMaintDate}
                          onChange={(e) => setEditMaintDate(e.target.value)}
                          disabled={isVehicleLocked}
                          className="w-full text-xs bg-black border border-white/20 rounded-lg px-2.5 py-2 text-white font-mono focus:outline-hidden focus:border-emerald-500 disabled:opacity-50"
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-white/5">
                      <button
                        type="button"
                        onClick={() => {
                          const nextLimit = lastKmVal + 7000;
                          onUpdateVehicle({
                            ...vehicle,
                            preventiveMaintCurrentKm: editCurrentKm,
                            currentKm: editCurrentKm,
                            preventiveMaintIntervalKm: 7000,
                            preventiveMaintNextKm: nextLimit,
                            preventiveMaintDate: editMaintDate,
                          });
                          setMaintSaveNotice('✅ Dados de manutenção salvos com sucesso!');
                          setTimeout(() => setMaintSaveNotice(null), 2500);
                        }}
                        disabled={isVehicleLocked}
                        className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 shadow-md shadow-emerald-500/20 cursor-pointer transition-all disabled:opacity-50"
                      >
                        <Check className="w-3.5 h-3.5" /> Salvar Dados
                      </button>
                      {maintSaveNotice && (
                        <span className="text-[10px] text-emerald-300 font-bold animate-pulse">{maintSaveNotice}</span>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {/* Data de Serviço / Revisão */}
                    <div className={`p-3 rounded-xl border flex flex-col justify-between transition-colors ${
                      revCountdown && revCountdown.isWithin3Days
                        ? 'bg-amber-500/10 border-amber-500/30 shadow-[0_0_12px_rgba(245,158,11,0.15)]'
                        : 'bg-white/[0.01] border-white/5 hover:border-white/10'
                    }`}>
                      <div className="flex justify-between items-center mb-1">
                        <span className="text-[10px] text-gray-400 font-semibold">Data do Serviço</span>
                        {revCountdown && revCountdown.isWithin3Days && (
                          <span className="text-[9px] font-bold text-amber-300 bg-amber-500/20 border border-amber-500/30 px-1.5 py-0.5 rounded font-mono animate-pulse">
                            ⏱️ {revCountdown.text}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-gray-500"><Calendar className="w-3.5 h-3.5" /></span>
                        <InlineDateEdit
                          value={vehicle.preventiveMaintDate || '2026-07-19'}
                          onSave={(val) => {
                            onUpdateVehicle({
                              ...vehicle,
                              preventiveMaintDate: val,
                            });
                          }}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Notification Schedule Bar */}
                  <div className="pt-1 flex flex-col sm:flex-row items-center justify-between gap-2 text-[10px] bg-blue-500/10 border border-blue-500/20 p-2.5 rounded-xl">
                    <span className="text-gray-300 flex items-center gap-1.5 font-medium">
                      <Bell className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                      Notificação por KM: <strong className="text-white font-mono">{vehicle.preventiveMaintNextKm ? `${vehicle.preventiveMaintNextKm.toLocaleString('pt-BR')} KM` : 'Não definido'}</strong>
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          const nextState = !showMaintenanceWhatsApp;
                          setShowMaintenanceWhatsApp(nextState);
                          setShowPaymentWhatsApp(false);
                          setShowAddPayment(false);
                          setShowScheduleVistoria(false);
                          setShowAddVistoria(false);
                          setIsRequestingNewVistoria(false);
                          setSharingVistoria(null);
                          if (nextState) {
                            const rawTpl = localStorage.getItem(`fleet_maint_msg_${maintenanceWhatsAppType}`) || DEFAULT_MAINTENANCE_TEMPLATES[maintenanceWhatsAppType];
                            const text = formatMaintenanceTemplateText(
                              rawTpl,
                              vehicle.driver || '',
                              vehicle.brand || '',
                              vehicle.model || '',
                              vehicle.plate || '',
                              vehicle.preventiveMaintCurrentKm || vehicle.currentKm || 0,
                              vehicle.preventiveMaintNextKm || 0,
                              vehicle.preventiveMaintDate || ''
                            );
                            setCustomMaintenanceMsgText(text);
                            if (vehicle.driverPhone) setMaintenanceWhatsAppPhone(vehicle.driverPhone);
                          }
                        }}
                        className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-lg transition-all cursor-pointer shadow-xs flex items-center gap-1"
                        title="Enviar lembrete de manutenção preventiva via WhatsApp com mensagens prontas"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>Enviar WhatsApp</span>
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          const granted = await requestNotificationPermission();
                          if (granted) {
                            const curKm = vehicle.preventiveMaintCurrentKm || vehicle.currentKm || 0;
                            const nextKm = vehicle.preventiveMaintNextKm || 0;
                            const diff = nextKm - curKm;
                            let msg = `Quilometragem Atual: ${curKm.toLocaleString('pt-BR')} KM. Próxima Manutenção: ${nextKm.toLocaleString('pt-BR')} KM.`;
                            if (nextKm > 0 && curKm >= nextKm) {
                              msg = `🚨 ALERTA: MANUTENÇÃO VENCIDA! Veículo com ${curKm.toLocaleString('pt-BR')} KM (ultrapassou ${nextKm.toLocaleString('pt-BR')} KM).`;
                            } else if (nextKm > 0 && diff <= 500) {
                              msg = `⚠️ ATENÇÃO: Revisão próxima! Faltam apenas ${diff.toLocaleString('pt-BR')} KM.`;
                            }
                            await sendAppNotification(`🚗 Lembrete de Manutenção: ${vehicle.brand} ${vehicle.model} (${vehicle.plate})`, {
                              body: msg,
                              eventKey: nextKm > 0 && curKm >= nextKm ? 'maint_overdue' : 'maint_near',
                              force: true,
                            });
                          } else {
                            alert('Permissão de notificação não concedida. Por favor, habilite as permissões para receber alertas.');
                          }
                        }}
                        className="px-2.5 py-1.5 bg-blue-600 hover:bg-blue-500 text-white font-bold rounded-lg transition-all cursor-pointer shadow-xs flex items-center gap-1"
                        title="Disparar/Agendar notificação de manutenção preventiva"
                      >
                        <Bell className="w-3 h-3" />
                        <span>Agendar Lembrete</span>
                      </button>
                    </div>
                  </div>

                  {/* Maintenance WhatsApp Reminder Panel */}
                  {showMaintenanceWhatsApp && (
                    <div className="mt-2.5 p-3 bg-[#0d1f17] rounded-xl border border-emerald-500/30 space-y-3 animate-in slide-in-from-top-1 duration-150 shadow-lg text-xs">
                      <div className="flex justify-between items-center pb-2 border-b border-emerald-500/20">
                        <div className="flex items-center gap-2">
                          <MessageCircle className="w-4 h-4 text-emerald-400" />
                          <span className="text-xs font-bold text-emerald-300 uppercase tracking-wider">
                            Lembrete de Manutenção por WhatsApp
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setShowMaintenanceWhatsApp(false)}
                          className="text-gray-400 hover:text-white"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {/* Type Selector Tabs */}
                      <div>
                        <label className="text-[10px] text-emerald-300 block mb-1 font-bold uppercase tracking-wider">
                          Modelos Prontos de Manutenção *
                        </label>
                        <div className="grid grid-cols-3 gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setMaintenanceWhatsAppType('proxima');
                              const rawTpl = localStorage.getItem('fleet_maint_msg_proxima') || DEFAULT_MAINTENANCE_TEMPLATES.proxima;
                              const text = formatMaintenanceTemplateText(
                                rawTpl,
                                vehicle.driver || '',
                                vehicle.brand || '',
                                vehicle.model || '',
                                vehicle.plate || '',
                                vehicle.preventiveMaintCurrentKm || vehicle.currentKm || 0,
                                vehicle.preventiveMaintNextKm || 0,
                                vehicle.preventiveMaintDate || ''
                              );
                              setCustomMaintenanceMsgText(text);
                            }}
                            className={`py-1.5 px-2 rounded-lg border text-[10px] font-bold transition-all flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
                              maintenanceWhatsAppType === 'proxima'
                                ? 'bg-blue-500/20 text-blue-300 border-blue-500/40 shadow-xs'
                                : 'bg-black/40 text-gray-400 border-white/10 hover:border-white/20 hover:text-white'
                            }`}
                          >
                            <span>🚗 Revisão Próxima</span>
                            <span className="text-[8px] opacity-70 font-normal">Aviso de KM</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setMaintenanceWhatsAppType('vencida');
                              const rawTpl = localStorage.getItem('fleet_maint_msg_vencida') || DEFAULT_MAINTENANCE_TEMPLATES.vencida;
                              const text = formatMaintenanceTemplateText(
                                rawTpl,
                                vehicle.driver || '',
                                vehicle.brand || '',
                                vehicle.model || '',
                                vehicle.plate || '',
                                vehicle.preventiveMaintCurrentKm || vehicle.currentKm || 0,
                                vehicle.preventiveMaintNextKm || 0,
                                vehicle.preventiveMaintDate || ''
                              );
                              setCustomMaintenanceMsgText(text);
                            }}
                            className={`py-1.5 px-2 rounded-lg border text-[10px] font-bold transition-all flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
                              maintenanceWhatsAppType === 'vencida'
                                ? 'bg-rose-500/20 text-rose-300 border-rose-500/40 shadow-xs'
                                : 'bg-black/40 text-gray-400 border-white/10 hover:border-white/20 hover:text-white'
                            }`}
                          >
                            <span>🚨 Manutenção Vencida</span>
                            <span className="text-[8px] opacity-70 font-normal">Alerta Urgente</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setMaintenanceWhatsAppType('agendada');
                              const rawTpl = localStorage.getItem('fleet_maint_msg_agendada') || DEFAULT_MAINTENANCE_TEMPLATES.agendada;
                              const text = formatMaintenanceTemplateText(
                                rawTpl,
                                vehicle.driver || '',
                                vehicle.brand || '',
                                vehicle.model || '',
                                vehicle.plate || '',
                                vehicle.preventiveMaintCurrentKm || vehicle.currentKm || 0,
                                vehicle.preventiveMaintNextKm || 0,
                                vehicle.preventiveMaintDate || ''
                              );
                              setCustomMaintenanceMsgText(text);
                            }}
                            className={`py-1.5 px-2 rounded-lg border text-[10px] font-bold transition-all flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
                              maintenanceWhatsAppType === 'agendada'
                                ? 'bg-amber-500/20 text-amber-300 border-amber-500/40 shadow-xs'
                                : 'bg-black/40 text-gray-400 border-white/10 hover:border-white/20 hover:text-white'
                            }`}
                          >
                            <span>📅 Agendamento</span>
                            <span className="text-[8px] opacity-70 font-normal">Data Marcada</span>
                          </button>
                        </div>
                      </div>

                      {/* Input Phone */}
                      <div>
                        <label className="text-[9px] text-gray-300 block mb-0.5 font-semibold uppercase tracking-wider">
                          Telefone do Locatário (WhatsApp) *
                        </label>
                        <div className="relative flex items-center">
                          <span className="absolute left-2 font-mono text-[10px] text-gray-500 select-none font-semibold">
                            +55
                          </span>
                          <input
                            type="text"
                            placeholder="11999991234"
                            value={maintenanceWhatsAppPhone}
                            onChange={(e) => {
                              let val = e.target.value.replace(/\D/g, '');
                              if (val.startsWith('55') && val.length > 2) {
                                val = val.substring(2);
                              }
                              setMaintenanceWhatsAppPhone(val);
                            }}
                            className="w-full text-xs bg-black border border-white/15 rounded-lg pl-9 pr-2 py-1.5 text-white focus:outline-hidden focus:border-emerald-500 font-mono"
                          />
                        </div>
                      </div>

                      {/* Textarea */}
                      <div>
                        <div className="flex justify-between items-center mb-1">
                          <label className="text-[9px] text-gray-300 font-semibold uppercase tracking-wider">
                            Texto da Mensagem Pronta
                          </label>
                          <button
                            type="button"
                            onClick={() => {
                              localStorage.setItem(`fleet_maint_msg_${maintenanceWhatsAppType}`, customMaintenanceMsgText);
                              setMaintenanceTemplateSavedStatus('✅ Modelo salvo como padrão para este tipo!');
                              setTimeout(() => setMaintenanceTemplateSavedStatus(null), 2000);
                            }}
                            className="text-[9px] bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 px-2 py-0.5 rounded border border-emerald-500/20 font-bold transition-all cursor-pointer"
                          >
                            💾 Salvar como Padrão
                          </button>
                        </div>
                        <textarea
                          value={customMaintenanceMsgText}
                          onChange={(e) => setCustomMaintenanceMsgText(e.target.value)}
                          className="w-full text-xs bg-black border border-white/15 rounded-lg p-2.5 text-white focus:outline-hidden focus:border-emerald-500 h-28 resize-none font-mono text-[11px] leading-relaxed"
                        />
                        {maintenanceTemplateSavedStatus && (
                          <div className="mt-1 text-[10px] text-emerald-400 font-bold bg-emerald-500/10 border border-emerald-500/20 px-2 py-1 rounded-md text-center animate-pulse">
                            {maintenanceTemplateSavedStatus}
                          </div>
                        )}
                      </div>

                      {/* Actions */}
                      <div className="flex justify-between items-center pt-2 border-t border-emerald-500/15">
                        <span className="text-[9px] text-gray-400 italic">
                          O WhatsApp será aberto com a mensagem pronta
                        </span>
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => setShowMaintenanceWhatsApp(false)}
                            className="px-2.5 py-1.5 text-gray-400 hover:text-white text-[10px]"
                          >
                            Cancelar
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              let cleanPhone = maintenanceWhatsAppPhone.replace(/\D/g, '');
                              if (!cleanPhone) {
                                alert('Por favor, informe o número de telefone do locatário.');
                                return;
                              }
                              if (!cleanPhone.startsWith('55')) {
                                cleanPhone = '55' + cleanPhone;
                              }


                              const url = `https://wa.me/${cleanPhone}?text=${encodeURIComponent(customMaintenanceMsgText)}`;
                              window.open(url, '_blank');
                            }}
                            className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg font-bold text-[11px] flex items-center gap-1.5 shadow-md shadow-emerald-500/15 transition-all cursor-pointer"
                          >
                            <Send className="w-3.5 h-3.5" />
                            <span>Enviar p/ WhatsApp</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
            </div>
          )}

          {/* TAB 4: Vistorias */}
          {activeTab === 'vistorias' && (
            <div className="space-y-4 animate-in fade-in duration-150">
              {/* Vistorias (Laudos de Inspeção) */}
              <div id={`vistorias-section-${vehicle.id}`} className="bg-white/[0.02] p-4 rounded-xl border border-white/5 space-y-3 mb-4">
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center text-xs pb-1.5 border-b border-white/5 gap-2">
                <button
                  type="button"
                  onClick={() => setIsVistoriaExpanded(!isVistoriaExpanded)}
                  className="flex items-center justify-between text-xs text-left cursor-pointer group w-full sm:w-auto"
                  title="Clique para alternar as Vistorias"
                >
                  <span className="font-bold text-gray-300 flex items-center gap-1.5 uppercase tracking-wider text-[10px] group-hover:text-white transition-colors">
                    <ClipboardCheck className="w-3.5 h-3.5 text-purple-400" /> Vistorias (Checklist)
                    {vehicleVistorias.length > 0 && (
                      <span className="text-gray-400 text-[10px] normal-case font-mono">
                        ({vehicleVistorias.length})
                      </span>
                    )}
                  </span>
                  <span className="flex items-center gap-1.5 text-[10px] text-purple-400 font-semibold bg-purple-500/10 hover:bg-purple-500/20 px-2 py-0.5 rounded-md border border-purple-500/15 ml-3">
                    <span>{isVistoriaExpanded ? 'Recolher' : 'Vistorias'}</span>
                    {isVistoriaExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                  </span>
                </button>

                <div className="flex flex-wrap items-center gap-1.5 w-full sm:w-auto shrink-0" onClick={(e) => e.stopPropagation()}>
                  {/* Botão 1: Entrega (Link p/ Motorista) */}
                  <button
                    type="button"
                    onClick={() => {
                      if (!isVistoriaExpanded) setIsVistoriaExpanded(true);
                      handleInitiateRequestVistoria('entrega');
                    }}
                    className={`text-[11px] font-bold flex items-center justify-center gap-1 px-2.5 py-1 rounded-md border transition-all cursor-pointer ${
                      isRequestingNewVistoria && requestVistoriaType === 'entrega'
                        ? 'bg-emerald-500 text-slate-950 border-emerald-400 shadow-md shadow-emerald-500/20'
                        : 'bg-emerald-500/10 text-emerald-400 hover:text-emerald-300 border-emerald-500/20 hover:bg-emerald-500/20'
                    }`}
                    id={`btn-vistoria-entrega-${vehicle.id}`}
                    title="Enviar link único (uso único) para o motorista realizar a Vistoria de Entrega"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Entrega</span>
                  </button>

                  {/* Botão 1B: Subir Fotos Entrega (Realizada pelo Gestor) */}
                  <button
                    type="button"
                    onClick={handleOpenManualEntregaVistoria}
                    className={`text-[11px] font-bold flex items-center justify-center gap-1 px-2.5 py-1 rounded-md border transition-all cursor-pointer ${
                      showAddVistoria && newVistoriaType === 'entrega'
                        ? 'bg-cyan-600 text-white border-cyan-400 shadow-md shadow-cyan-600/20'
                        : 'bg-cyan-500/10 text-cyan-300 hover:text-cyan-200 border-cyan-500/25 hover:bg-cyan-500/20'
                    }`}
                    id={`btn-vistoria-entrega-fotos-${vehicle.id}`}
                    title="Subir fotos e registrar a Vistoria de Entrega diretamente pelo sistema"
                  >
                    <Camera className="w-3.5 h-3.5" />
                    <span>+ Fotos Entrega</span>
                  </button>

                  {/* Botão 2: periódica (Link p/ Motorista) */}
                  <button
                    type="button"
                    onClick={() => {
                      if (!isVistoriaExpanded) setIsVistoriaExpanded(true);
                      handleInitiateRequestVistoria('periódica');
                    }}
                    className={`text-[11px] font-bold flex items-center justify-center gap-1 px-2.5 py-1 rounded-md border transition-all cursor-pointer ${
                      isRequestingNewVistoria && requestVistoriaType === 'periódica'
                        ? 'bg-blue-500 text-white border-blue-400 shadow-md shadow-blue-500/20'
                        : 'bg-blue-500/10 text-blue-400 hover:text-blue-300 border-blue-500/20 hover:bg-blue-500/20'
                    }`}
                    id={`btn-vistoria-periodica-${vehicle.id}`}
                    title="Enviar link único (uso único) para o motorista realizar a vistoria periódica"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    <span>periódica</span>
                  </button>

                  {/* Botão 3: Devolução (Realizada pelo Gestor) */}
                  <button
                    type="button"
                    onClick={() => {
                      if (!isVistoriaExpanded) setIsVistoriaExpanded(true);
                      const nextState = !showAddVistoria || newVistoriaType !== 'devolução';
                      setNewVistoriaType('devolução');
                      const devItems = getChecklistForVistoriaType('devolução', checklistConfig);
                      const initCheck: Record<string, boolean> = {};
                      devItems.forEach(it => { initCheck[it] = true; });
                      setNewVistoriaChecklist(initCheck);
                      setShowAddVistoria(nextState);
                      setShowScheduleVistoria(false);
                      setShowPaymentWhatsApp(false);
                      setShowAddPayment(false);
                      setShowMaintenanceWhatsApp(false);
                      setIsRequestingNewVistoria(false);
                      setSharingVistoria(null);
                    }}
                    className={`text-[11px] font-bold flex items-center justify-center gap-1 px-2.5 py-1 rounded-md border transition-all cursor-pointer ${
                      showAddVistoria && newVistoriaType === 'devolução'
                        ? 'bg-purple-600 text-white border-purple-400 shadow-md shadow-purple-600/20'
                        : 'bg-purple-500/10 text-purple-400 hover:text-purple-300 border-purple-500/20 hover:bg-purple-500/20'
                    }`}
                    id={`btn-vistoria-devolucao-${vehicle.id}`}
                    title="Fazer vistoria de Devolução presencialmente (Gestor)"
                  >
                    <ClipboardCheck className="w-3.5 h-3.5" />
                    <span>Devolução</span>
                  </button>

                  {/* Botão Agendar Data */}
                  <button
                    type="button"
                    onClick={() => {
                      if (!isVistoriaExpanded) setIsVistoriaExpanded(true);
                      const nextState = !showScheduleVistoria;
                      setShowScheduleVistoria(nextState);
                      setShowAddVistoria(false);
                      setShowPaymentWhatsApp(false);
                      setShowAddPayment(false);
                      setShowMaintenanceWhatsApp(false);
                      setIsRequestingNewVistoria(false);
                      setSharingVistoria(null);
                      setScheduleDateInput(vehicle.nextVistoriaDate || new Date().toISOString().split('T')[0]);
                    }}
                    className={`text-[11px] font-bold flex items-center justify-center gap-1 px-2.5 py-1 rounded-md border transition-all cursor-pointer ${
                      vehicle.nextVistoriaDate
                        ? 'bg-amber-500/20 text-amber-300 border-amber-500/30 hover:bg-amber-500/30'
                        : 'bg-white/5 text-gray-400 border-white/10 hover:bg-white/10 hover:text-white'
                    }`}
                    id={`btn-schedule-vistoria-${vehicle.id}`}
                    title="Agendar data para a realização da vistoria"
                  >
                    <Calendar className="w-3.5 h-3.5 text-amber-400" />
                    <span>{showScheduleVistoria ? 'Fechar' : (vehicle.nextVistoriaDate ? 'Agendada' : 'Agendar')}</span>
                  </button>

                  {/* Botão Comparar */}
                  <button
                    type="button"
                    onClick={() => setIsComparatorOpen(true)}
                    className="text-[11px] text-zinc-300 hover:text-white font-bold flex items-center justify-center gap-1 px-2.5 py-1 bg-white/5 hover:bg-white/10 rounded-md border border-white/10 transition-all cursor-pointer"
                    title="Comparar vistorias lado a lado (Entrega vs Devolução)"
                  >
                    <GitCompare className="w-3.5 h-3.5 text-purple-400" />
                    <span>Comparar</span>
                  </button>
                </div>
              </div>
            </div>

              {isVistoriaExpanded && (
                <div className="space-y-3 pt-1 animate-in slide-in-from-top-1 duration-150">

              {/* Lembrete / Painel de Agendamento de Vistoria */}
              {showScheduleVistoria && (
                <div className="p-3 bg-neutral-900/90 rounded-xl border border-blue-500/30 space-y-3 animate-in slide-in-from-top-1 duration-150 shadow-lg">
                  <div className="flex items-center justify-between pb-2 border-b border-white/10">
                    <div className="flex items-center gap-2">
                      <Calendar className="w-4 h-4 text-blue-400" />
                      <span className="text-xs font-bold text-white uppercase tracking-wider">
                        Agendar Vistoria do Veículo
                      </span>
                    </div>
                    {vehicle.nextVistoriaDate && (
                      <span className="text-[10px] text-emerald-400 font-bold bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 rounded-md">
                        Data Atual: {new Date(vehicle.nextVistoriaDate + 'T12:00:00').toLocaleDateString('pt-BR')}
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                    <div>
                      <label className="text-[10px] text-gray-300 block mb-1 font-semibold uppercase tracking-wider">
                        Data Agendada para a Vistoria *
                      </label>
                      <input
                        type="date"
                        value={scheduleDateInput}
                        onChange={(e) => setScheduleDateInput(e.target.value)}
                        className="w-full text-xs bg-black border border-white/15 rounded-lg px-3 py-2 text-white focus:outline-hidden focus:border-blue-500 font-mono"
                      />
                    </div>

                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          if (!scheduleDateInput) return;
                          onUpdateVehicle({
                            ...vehicle,
                            nextVistoriaDate: scheduleDateInput,
                          });
                          setScheduleFeedback('✅ Vistoria agendada com sucesso!');
                          setTimeout(() => {
                            setScheduleFeedback(null);
                            setShowScheduleVistoria(false);
                          }, 1800);
                        }}
                        className="flex-1 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-lg font-bold text-xs transition-all shadow-md shadow-blue-500/10 flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Confirmar Agendamento</span>
                      </button>

                      {vehicle.nextVistoriaDate && (
                        <button
                          type="button"
                          onClick={() => {
                            onUpdateVehicle({
                              ...vehicle,
                              nextVistoriaDate: undefined,
                            });
                            setScheduleFeedback('Agendamento removido.');
                            setTimeout(() => {
                              setScheduleFeedback(null);
                              setShowScheduleVistoria(false);
                            }, 1200);
                          }}
                          className="px-3 py-2 bg-rose-500/15 hover:bg-rose-500/25 text-rose-400 border border-rose-500/20 rounded-lg font-bold text-xs transition-all cursor-pointer flex items-center gap-1"
                          title="Remover data agendada"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Desagendar</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {scheduleFeedback && (
                    <p className="text-xs text-emerald-400 font-bold bg-emerald-500/10 border border-emerald-500/20 p-2 rounded-lg text-center animate-pulse">
                      {scheduleFeedback}
                    </p>
                  )}
                </div>
              )}

              {/* Status de Agendamento da Vistoria */}
              {vehicle.nextVistoriaDate && !showScheduleVistoria && (
                <div className="bg-blue-950/30 border border-blue-500/25 rounded-xl p-2.5 flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2">
                    <Calendar className="w-4 h-4 text-blue-400 shrink-0" />
                    <span className="text-blue-200 text-[11px] leading-tight">
                      <strong>📅 Vistoria Agendada:</strong> {new Date(vehicle.nextVistoriaDate + 'T12:00:00').toLocaleDateString('pt-BR')}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setShowScheduleVistoria(true)}
                      className="text-[10px] text-blue-300 hover:text-white bg-blue-500/20 hover:bg-blue-500/30 border border-blue-500/30 px-2 py-0.5 rounded font-bold transition-all cursor-pointer"
                    >
                      Alterar Data
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onUpdateVehicle({
                          ...vehicle,
                          nextVistoriaDate: undefined,
                        });
                      }}
                      className="text-[10px] text-rose-400 hover:text-white bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/25 px-2 py-0.5 rounded font-bold transition-all cursor-pointer"
                      title="Desagendar vistoria"
                    >
                      Desagendar
                    </button>
                  </div>
                </div>
              )}

              {/* Lembrete de Vistoria de Sexta-Feira */}
              <div className="bg-purple-950/20 border border-purple-500/20 rounded-xl p-2.5 flex items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-purple-400 shrink-0" />
                  <span className="text-purple-200 text-[11px] leading-tight">
                    <strong>📅 Lembrete Semanal:</strong> Enviar vistoria em todos os carros <strong>toda Sexta-Feira</strong>.
                  </span>
                </div>
              </div>

              {showAddVistoria && (
                <div className="p-3 bg-neutral-900 rounded-lg border border-white/10 space-y-3 animate-in slide-in-from-top-1 duration-150">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <div>
                      <label className="text-[9px] text-gray-400 block mb-1 font-semibold uppercase tracking-wider">Tipo de Vistoria (Gestor) *</label>
                      <select
                        value={newVistoriaType}
                        onChange={(e) => {
                          const nextType = e.target.value as any;
                          setNewVistoriaType(nextType);
                          const itemsForType = getChecklistForVistoriaType(nextType, checklistConfig);
                          const updatedChecklist: Record<string, boolean> = {};
                          itemsForType.forEach(item => {
                            updatedChecklist[item] = true;
                          });
                          setNewVistoriaChecklist(updatedChecklist);
                        }}
                        className="w-full text-xs bg-black border border-white/10 rounded-md px-2.5 py-1.5 text-white focus:outline-hidden focus:border-purple-500/50 cursor-pointer font-medium"
                      >
                        <option value="devolução">devolução</option>
                        <option value="entrega">entrega</option>
                        <option value="periódica">periódica</option>
                      </select>
                    </div>
                    <div>
                      <label className="text-[9px] text-gray-400 block mb-1 font-semibold uppercase tracking-wider">Data da Vistoria</label>
                      <input
                        type="date"
                        value={newVistoriaDate}
                        onChange={(e) => setNewVistoriaDate(e.target.value)}
                        className="w-full text-xs bg-black border border-white/10 rounded-md px-2.5 py-1.5 text-white focus:outline-hidden focus:border-purple-500/50 font-mono"
                      />
                    </div>
                    <div>
                      <label className="text-[9px] text-gray-400 block mb-1 font-semibold uppercase tracking-wider">Odômetro / KM *</label>
                      <div className="relative flex items-center">
                        <input
                          type="number"
                          min="0"
                          placeholder="Ex: 50000"
                          value={newVistoriaKm}
                          onChange={(e) => setNewVistoriaKm(e.target.value)}
                          className="w-full text-xs bg-black border border-white/10 rounded-md pl-2.5 pr-8 py-1.5 text-white focus:outline-hidden focus:border-emerald-500/50 font-mono font-bold"
                        />
                        <span className="absolute right-2 text-[10px] font-mono text-gray-500 font-bold select-none">KM</span>
                      </div>
                    </div>
                  </div>

                  {/* Checklist Items */}
                  <div className="space-y-1.5">
                    <label className="text-[9px] text-gray-400 block font-semibold uppercase tracking-wider">Itens de Inspeção</label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {availableChecklistItems.map((item) => {
                        const isTracker = item.toLowerCase().includes('rastreador');
                        const isTag = /\btag\b/i.test(item);
                        const isChecked = newVistoriaChecklist[item] ?? true;

                        if (isTracker || isTag) {
                          return (
                            <div
                              key={item}
                              className="flex items-center justify-between p-2 rounded-lg border bg-white/5 border-white/10 sm:col-span-2"
                            >
                              <div className="flex items-center gap-2">
                                {isTag ? (
                                  <Tag className="w-4 h-4 text-amber-400 shrink-0" />
                                ) : (
                                  <Radio className="w-4 h-4 text-indigo-400 shrink-0" />
                                )}
                                <div className="flex flex-col">
                                  <span className="text-[11px] font-bold text-white">{item}</span>
                                  <span className="text-[9px] text-gray-400">
                                    {isTag
                                      ? 'Confirmar se a Tag de pedágio está instalada e funcionando'
                                      : 'Status operacional do rastreador'}
                                  </span>
                                </div>
                              </div>
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setNewVistoriaChecklist(prev => ({ ...prev, [item]: true }))}
                                  className={`px-3 py-1 rounded-md text-xs font-bold border transition-all cursor-pointer ${
                                    isChecked
                                      ? 'bg-emerald-500 text-slate-950 border-emerald-400 shadow-xs font-black'
                                      : 'bg-white/5 text-gray-400 border-white/10 hover:bg-white/10'
                                  }`}
                                >
                                  Sim
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setNewVistoriaChecklist(prev => ({ ...prev, [item]: false }))}
                                  className={`px-3 py-1 rounded-md text-xs font-bold border transition-all cursor-pointer ${
                                    !isChecked
                                      ? 'bg-rose-500 text-white border-rose-400 shadow-xs font-black'
                                      : 'bg-white/5 text-gray-400 border-white/10 hover:bg-white/10'
                                  }`}
                                >
                                  Não
                                </button>
                              </div>
                            </div>
                          );
                        }

                        return (
                          <button
                            key={item}
                            type="button"
                            onClick={() => setNewVistoriaChecklist(prev => ({ ...prev, [item]: !isChecked }))}
                            className={`flex items-center gap-2 p-2 rounded-lg border text-left transition-all cursor-pointer ${
                              isChecked 
                                ? 'bg-emerald-500/5 text-emerald-400 border-emerald-500/10' 
                                : 'bg-rose-500/5 text-rose-400 border-rose-500/10'
                            }`}
                          >
                            {isChecked ? (
                              <CheckSquare className="w-4 h-4 shrink-0 text-emerald-400 animate-in zoom-in-50 duration-100" />
                            ) : (
                              <Square className="w-4 h-4 shrink-0 text-rose-400" />
                            )}
                            <span className="text-[11px] font-medium leading-none">{item}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>



                  {/* Vistoria Photos Upload */}
                  <div>
                    <label className="text-[9px] text-gray-400 block mb-1 font-semibold uppercase tracking-wider">Fotos da Vistoria</label>
                    <div className="mb-2 p-2 bg-blue-500/10 border border-blue-500/20 rounded-md">
                      <p className="text-[10px] font-bold text-blue-400 mb-1">📸 ATENÇÃO - ITENS E FOTOS OBRIGATÓRIAS:</p>
                      <ul className="text-[10px] text-blue-200/80 space-y-0.5 ml-4 list-disc">
                        <li>Foto da <strong>câmera do carro</strong> instalada.</li>
                        <li>Foto do <strong>cartão de memória</strong>.</li>
                        <li>Verificação / Questionamento se o <strong>rastreador está funcionando</strong>.</li>
                        <li>Confirmação se a <strong>Tag de pedágio</strong> está instalada e funcionando.</li>
                        <li>Foto do <strong>painel com quilometragem</strong>.</li>
                        <li>Foto da <strong>lataria</strong> (frente, traseira e laterais).</li>
                      </ul>
                    </div>
                    <div 
                      className={`relative border border-dashed rounded-lg p-4 text-center transition-all ${
                        isDraggingPhoto ? 'border-purple-500 bg-purple-500/10' : 'border-white/10 hover:border-white/20 hover:bg-white/5'
                      }`}
                      onDragOver={handleVistoriaDragOver}
                      onDragLeave={handleVistoriaDragLeave}
                      onDrop={handleVistoriaDrop}
                    >
                      <input 
                        type="file" 
                        accept="image/*"
                        multiple
                        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                        onChange={handleVistoriaFileSelect}
                        title="Escolha as fotos ou arraste-as aqui"
                      />
                      <Camera className="w-5 h-5 mx-auto text-gray-500 mb-2" />
                      <p className="text-xs text-gray-400">Arraste fotos ou clique para enviar</p>
                      <p className="text-[10px] text-gray-600 mt-1">Imagens anexadas serão incluídas no laudo PDF</p>
                    </div>
                    {newVistoriaPhotos.length > 0 && (
                      <div className="mt-2 flex gap-2 overflow-x-auto pb-2 custom-scrollbar">
                        {newVistoriaPhotos.map((photo, pIdx) => (
                          <div key={pIdx} className="relative shrink-0 group">
                            <img src={photo} alt="Upload preview" className="w-14 h-14 object-cover rounded-md border border-white/10" />
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setNewVistoriaPhotos(prev => prev.filter((_, i) => i !== pIdx));
                              }}
                              className="absolute -top-1.5 -right-1.5 w-5 h-5 bg-rose-500 text-white rounded-full flex items-center justify-center shadow-lg shadow-rose-500/30 opacity-0 group-hover:opacity-100 transition-opacity z-10"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Notes */}
                  <div>
                    <label className="text-[9px] text-gray-400 block mb-1 font-semibold uppercase tracking-wider">Observações / Pendências</label>
                    <textarea
                      placeholder="Ex: Riscos leves no para-choque traseiro, banco traseiro com pequena mancha..."
                      value={newVistoriaNotes}
                      onChange={(e) => setNewVistoriaNotes(e.target.value)}
                      className="w-full text-xs bg-black border border-white/10 rounded-md px-2.5 py-1.5 text-white focus:outline-hidden focus:border-purple-500/50 h-16 resize-none"
                    />
                  </div>

                  {/* Actions */}
                  <div className="flex justify-end gap-1.5 text-[10px] pt-1 border-t border-white/5">
                    <button
                      type="button"
                      onClick={() => {
                        setShowAddVistoria(false);
                        setNewVistoriaPhotos([]);
                        setNewVistoriaNotes('');
                        const resetChecklist: Record<string, boolean> = {};
                        availableChecklistItems.forEach(item => {
                          resetChecklist[item] = true;
                        });
                        setNewVistoriaChecklist(resetChecklist);
                      }}
                      className="px-2.5 py-1.5 text-gray-400 hover:text-white transition-colors"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      onClick={handleAddVistoriaSubmit}
                      className="px-3 py-1.5 bg-purple-600 hover:bg-purple-500 text-white rounded-md font-bold transition-colors shadow-md shadow-purple-500/10"
                    >
                      Salvar Vistoria
                    </button>
                  </div>
                </div>
              )}

              {/* Vistorias List */}
              {vistorias && vistorias.length > 0 && (
                <div className="flex items-center justify-between pb-1.5 border-b border-white/5 mb-2">
                  <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider flex items-center gap-1.5">
                    <ClipboardCheck className="w-3.5 h-3.5 text-purple-400" />
                    <span>Histórico ({vistorias.length} vistorias)</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const confirmAction = () => {
                        if (onDeleteAllVistorias) {
                          onDeleteAllVistorias(vehicle.id);
                        } else if (onDeleteVistoria) {
                          vistorias.forEach((v) => onDeleteVistoria(v.id));
                        }
                      };
                      if (onShowDeleteConfirm) {
                        onShowDeleteConfirm("Excluir Todas as Vistorias?", `Tem certeza que deseja apagar permanentemente todas as ${vistorias.length} vistorias deste veículo?`, confirmAction);
                      } else {
                        confirmAction();
                      }
                    }}
                    className="text-[10px] text-rose-400 hover:text-white font-bold flex items-center gap-1 px-2.5 py-1 bg-rose-500/15 hover:bg-rose-500/30 border border-rose-500/30 rounded-md transition-all cursor-pointer shadow-sm"
                    title="Excluir todas as vistorias deste veículo"
                  >
                    <Trash2 className="w-3 h-3 text-rose-400" />
                    <span>Excluir Todas</span>
                  </button>
                </div>
              )}

              <div className="space-y-2 pr-1">
                {(!vistorias || vistorias.length === 0) ? (
                  <div className="text-center py-6 border border-dashed border-white/5 rounded-lg bg-black/10">
                    <ClipboardCheck className="w-5 h-5 mx-auto text-gray-600 mb-1" />
                    <p className="text-[10px] text-gray-500 italic">Nenhuma vistoria registrada para este veículo.</p>
                  </div>
                ) : (
                  [...vistorias]
                    .sort((a, b) => b.date.localeCompare(a.date))
                    .map((v) => {
                      const totalItems = Object.keys(v.checklist).length;
                      const approvedCount = Object.values(v.checklist).filter(Boolean).length;
                      const isFullApproved = approvedCount === totalItems;
                      const isExpanded = expandedVistoriaId === v.id;

                      return (
                        <div key={v.id} className="border border-white/5 rounded-lg bg-white/[0.01] hover:bg-white/[0.02] p-2 text-xs transition-all">
                          <div 
                            className="flex flex-col sm:flex-row sm:justify-between sm:items-start gap-2 cursor-pointer select-none"
                            onClick={() => setExpandedVistoriaId(isExpanded ? null : v.id)}
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="font-mono text-gray-300 font-semibold">
                                  {new Date(v.date + 'T12:00:00').toLocaleDateString('pt-BR')}
                                </span>
                                {v.type && (
                                  <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-sm bg-purple-500/10 text-purple-300 border border-purple-500/20">
                                    {v.type.toLowerCase().includes('devolu') 
                                      ? 'Devolução' 
                                      : v.type.toLowerCase().includes('entrega') 
                                      ? 'Entrega' 
                                      : 'periódica'}
                                  </span>
                                )}
                                {v.km !== undefined && v.km > 0 && (
                                  <span className="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded-sm bg-zinc-800 text-zinc-200 border border-zinc-700/60 flex items-center gap-1" title="Quilometragem registrada nesta vistoria">
                                    <Gauge className="w-2.5 h-2.5 text-emerald-400" />
                                    <span>{v.km.toLocaleString('pt-BR')} KM</span>
                                  </span>
                                )}
                                <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded-sm ${
                                  v.status === 'approved'
                                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                                    : v.status === 'requested'
                                    ? 'bg-blue-500/20 text-blue-300 border border-blue-500/40 animate-pulse'
                                    : isFullApproved 
                                    ? 'bg-amber-500/15 text-amber-300 border border-amber-500/30' 
                                    : 'bg-amber-500/10 text-amber-400 border border-amber-500/10'
                                }`}>
                                  {v.status === 'approved' 
                                    ? '✅ Aprovada & Arquivada' 
                                    : v.status === 'requested'
                                    ? '📤 Link Enviado (Aguardando Motorista)'
                                    : `⏳ Aguardando Aprovação (${approvedCount}/${totalItems})`}
                                </span>
                                {v.photos && v.photos.length > 0 && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setExpandedVistoriaId(isExpanded ? null : v.id);
                                    }}
                                    className="text-[9px] font-bold px-1.5 py-0.5 rounded-sm bg-blue-500/15 text-blue-300 border border-blue-500/20 flex items-center gap-1 hover:bg-blue-500/25 transition-colors cursor-pointer"
                                    title="Clique para ver as fotos da vistoria"
                                  >
                                    <Camera className="w-2.5 h-2.5 text-blue-400" />
                                    <span>{v.photos.length} foto(s)</span>
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleSendVistoriaWhatsApp(v);
                                  }}
                                  className="text-[9px] font-bold px-1.5 py-0.5 rounded-sm bg-emerald-500/15 text-emerald-400 border border-emerald-500/20 flex items-center gap-1 hover:bg-emerald-500/25 transition-colors cursor-pointer"
                                  title="Enviar resumo desta vistoria via WhatsApp para o motorista"
                                >
                                  <MessageCircle className="w-2.5 h-2.5 text-emerald-400" />
                                  <span>WhatsApp</span>
                                </button>
                              </div>
                              {v.notes && (
                                <p className="text-gray-400 text-[10px] mt-1 line-clamp-1 italic">{v.notes}</p>
                              )}
                            </div>

                            <div className="flex items-center gap-1.5 flex-wrap justify-start sm:justify-end w-full sm:w-auto pt-1 sm:pt-0 border-t border-white/5 sm:border-0" onClick={(e) => e.stopPropagation()}>
                              {onSaveVistoria && (
                                <label
                                  className="px-2 py-0.5 bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-300 rounded border border-cyan-500/30 font-bold transition-all text-[10px] flex items-center gap-1 cursor-pointer"
                                  title="Subir fotos diretamente para esta vistoria"
                                >
                                  <Camera className="w-3 h-3 text-cyan-300" />
                                  <span>+ Fotos</span>
                                  <input
                                    type="file"
                                    accept="image/*"
                                    multiple
                                    className="hidden"
                                    onChange={(e) => {
                                      void handleUploadPhotosToExistingVistoria(v, e.target.files);
                                      e.target.value = '';
                                    }}
                                  />
                                </label>
                              )}
                              {v.status !== 'approved' && onApproveVistoria && (
                                <button
                                  type="button"
                                  onClick={() => onApproveVistoria(v)}
                                  className="px-2 py-0.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded border border-emerald-400/40 font-bold transition-all text-[10px] flex items-center gap-1 cursor-pointer shadow-sm shadow-emerald-500/20"
                                  title="Aprovar vistoria e arquivar junto aos documentos e contratos"
                                >
                                  <CheckCircle2 className="w-3 h-3" />
                                  <span>Aprovar</span>
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => handleDownloadVistoriaPdf(v)}
                                className="px-2 py-0.5 bg-blue-500/10 hover:bg-blue-500/20 rounded border border-blue-500/20 text-blue-300 transition-all text-[10px] flex items-center gap-1 cursor-pointer"
                                title="Baixar PDF desta Vistoria"
                              >
                                <Download className="w-3 h-3 text-blue-400" />
                                <span>PDF</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handlePrintVistoriaPdf(v)}
                                className="px-2 py-0.5 bg-white/5 hover:bg-white/10 rounded border border-white/10 text-gray-300 hover:text-white transition-all text-[10px] flex items-center gap-1 cursor-pointer"
                                title="Visualizar e Imprimir Laudo de Vistoria"
                              >
                                <Printer className="w-3 h-3 text-amber-400" />
                                <span>Imprimir</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setExpandedVistoriaId(isExpanded ? null : v.id)}
                                className="px-2 py-0.5 bg-white/5 hover:bg-white/10 rounded border border-white/5 text-gray-400 hover:text-white transition-all text-[10px] cursor-pointer"
                              >
                                {isExpanded ? 'Recolher' : 'Detalhes'}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleInitiateShareVistoria(v)}
                                className="px-2 py-0.5 bg-emerald-500/10 hover:bg-emerald-500/20 rounded border border-emerald-500/10 hover:border-emerald-500/20 text-emerald-400 hover:text-emerald-300 transition-all text-[10px] flex items-center gap-1 cursor-pointer"
                                title="Enviar Laudo por WhatsApp"
                              >
                                <MessageCircle className="w-3 h-3 text-emerald-400" />
                                <span>Enviar</span>
                              </button>
                              {onDeleteVistoria && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    const confirmAction = () => onDeleteVistoria(v.id);
                                    if (onShowDeleteConfirm) {
                                      onShowDeleteConfirm("Excluir Vistoria?", `Deseja realmente excluir esta vistoria do dia ${new Date(v.date + 'T12:00:00').toLocaleDateString('pt-BR')}?`, confirmAction);
                                    } else {
                                      confirmAction();
                                    }
                                  }}
                                  className="px-2 py-0.5 text-rose-400 hover:text-white bg-rose-500/10 hover:bg-rose-500/30 border border-rose-500/20 rounded text-[10px] font-bold transition-all flex items-center gap-1 cursor-pointer"
                                  title="Excluir Vistoria"
                                >
                                  <Trash2 className="w-3 h-3 text-rose-400" />
                                  <span>Excluir</span>
                                </button>
                              )}
                            </div>
                          </div>

                          {/* Expanded Inspection Checklist Details */}
                          {isExpanded && (
                            <div className="mt-2.5 pt-2.5 border-t border-white/5 space-y-2.5 animate-in slide-in-from-top-1 duration-150">
                              <div>
                                <h4 className="text-[9px] font-bold text-gray-400 uppercase tracking-wider mb-1">Checklist Detalhado</h4>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                                  {(() => {
                                    const legacyLabels: Record<string, string> = {
                                      pneusEstepe: 'Pneus e estepe',
                                      faroisLanternas: 'Faróis e lanternas',
                                      estofadosBancos: 'Estofados e bancos',
                                      pinturaLataria: 'Pintura e lataria',
                                      documentosVeiculo: 'Documentos no veículo (CRLV)',
                                      nivelBateria: 'Nível de combustível',
                                      limpeza: 'Limpeza interna e externa',
                                      trianguloMacaco: 'Triângulo e macaco',
                                      painelLuzes: 'Painel sem luzes de alerta',
                                      chavesControles: 'Chaves e controles',
                                    };
                                    const entries = Object.entries(v.checklist || {});
                                    const listToRender = entries.length > 0
                                      ? entries.map(([k, val]) => [legacyLabels[k] || k, val] as [string, boolean])
                                      : Object.entries(legacyLabels).map(([k, label]) => [label, Boolean(v.checklist?.[k as keyof typeof v.checklist])] as [string, boolean]);
                                    return listToRender.map(([itemLabel, isOk]) => {
                                      const isSimNao = itemLabel.toLowerCase().includes('rastreador') || /\btag\b/i.test(itemLabel);
                                      return (
                                        <div key={itemLabel} className="flex items-center gap-1.5 text-[10px]">
                                          {isOk ? (
                                            <Check className="w-3 h-3 text-emerald-400 shrink-0" />
                                          ) : (
                                            <X className="w-3 h-3 text-rose-400 shrink-0" />
                                          )}
                                          <span className={isOk ? 'text-gray-300' : 'text-gray-500 line-through'}>
                                            {itemLabel}
                                          </span>
                                          {isSimNao && (
                                            <span className={`text-[9px] font-bold px-1 rounded ${isOk ? 'bg-emerald-500/15 text-emerald-300' : 'bg-rose-500/15 text-rose-300'}`}>
                                              {isOk ? 'Sim' : 'Não'}
                                            </span>
                                          )}
                                        </div>
                                      );
                                    });
                                  })()}
                                </div>
                              </div>

                              {v.photos && v.photos.length > 0 ? (
                                <div>
                                  <div className="flex items-center justify-between gap-2 mb-1.5 flex-wrap">
                                    <h4 className="text-[9px] font-bold text-blue-400 uppercase tracking-wider flex items-center gap-1">
                                      <Camera className="w-3 h-3 text-blue-400" />
                                      Fotos Registradas ({v.photos.length}) - Clique para ampliar
                                    </h4>
                                    {onSaveVistoria && (
                                      <label className="px-2 py-0.5 bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/30 text-cyan-300 rounded text-[10px] font-bold flex items-center gap-1 cursor-pointer transition-all">
                                        <UploadCloud className="w-3 h-3" />
                                        <span>Adicionar Mais Fotos</span>
                                        <input
                                          type="file"
                                          accept="image/*"
                                          multiple
                                          className="hidden"
                                          onChange={(e) => {
                                            void handleUploadPhotosToExistingVistoria(v, e.target.files);
                                            e.target.value = '';
                                          }}
                                        />
                                      </label>
                                    )}
                                  </div>
                                  <div className="flex gap-2 flex-wrap">
                                    {v.photos.map((ph, pIdx) => (
                                      <div 
                                        key={pIdx} 
                                        className="w-16 h-16 rounded-md overflow-hidden border border-white/10 cursor-pointer hover:border-blue-400 hover:scale-105 transition-all relative group"
                                        onClick={() => {
                                          setPreviewEnlargedPhoto({
                                            photos: v.photos,
                                            index: pIdx,
                                            title: `Vistoria (${v.type || 'Geral'}) - ${new Date(v.date + 'T12:00:00').toLocaleDateString('pt-BR')}`
                                          });
                                        }}
                                      >
                                        <img src={ph} alt="foto vistoria" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                                        <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                                          <Camera className="w-4 h-4 text-white" />
                                        </div>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              ) : (
                                <div className="p-2.5 bg-black/20 rounded border border-white/5 flex items-center justify-between gap-2 flex-wrap text-[10px] text-gray-400">
                                  <div className="flex items-center gap-2">
                                    <Camera className="w-3.5 h-3.5 text-gray-500 shrink-0" />
                                    <span>Nenhuma foto foi anexada durante o registro desta vistoria.</span>
                                  </div>
                                  {onSaveVistoria && (
                                    <label className="px-2.5 py-1 bg-cyan-600/20 hover:bg-cyan-600/30 border border-cyan-500/30 text-cyan-300 rounded-md text-[10px] font-bold flex items-center gap-1.5 cursor-pointer transition-all">
                                      <UploadCloud className="w-3.5 h-3.5" />
                                      <span>Subir Fotos Agora</span>
                                      <input
                                        type="file"
                                        accept="image/*"
                                        multiple
                                        className="hidden"
                                        onChange={(e) => {
                                          void handleUploadPhotosToExistingVistoria(v, e.target.files);
                                          e.target.value = '';
                                        }}
                                      />
                                    </label>
                                  )}
                                </div>
                              )}

                              {v.notes && (
                                <div className="p-2 bg-black/40 rounded border border-white/5">
                                  <h4 className="text-[9px] font-bold text-gray-400 uppercase tracking-wider mb-0.5">Observações</h4>
                                  <p className="text-[10px] text-gray-300 whitespace-pre-wrap">{v.notes}</p>
                                </div>
                              )}

                              <div className="pt-2 border-t border-white/5 flex flex-wrap items-center justify-between gap-2">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  {v.status !== 'approved' && onApproveVistoria ? (
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        onApproveVistoria(v);
                                      }}
                                      className="px-3 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-[11px] font-bold flex items-center gap-1.5 transition-all cursor-pointer shadow-md shadow-emerald-600/20"
                                    >
                                      <CheckCircle2 className="w-3.5 h-3.5" />
                                      <span>Aprovar e Arquivar Vistoria</span>
                                    </button>
                                  ) : (
                                    <span className="px-2.5 py-1 bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 rounded-lg text-[10px] font-bold flex items-center gap-1">
                                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                                      <span>Arquivada em Documentos & Contratos</span>
                                    </span>
                                  )}
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleDownloadVistoriaPdf(v);
                                    }}
                                    className="px-2.5 py-1 bg-blue-500/15 hover:bg-blue-500/25 border border-blue-500/30 text-blue-300 rounded-lg text-[11px] font-bold flex items-center gap-1 transition-all cursor-pointer"
                                  >
                                    <Download className="w-3.5 h-3.5" />
                                    <span>Salvar PDF</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handlePrintVistoriaPdf(v);
                                    }}
                                    className="px-2.5 py-1 bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-300 rounded-lg text-[11px] font-bold flex items-center gap-1 transition-all cursor-pointer"
                                  >
                                    <Printer className="w-3.5 h-3.5" />
                                    <span>Imprimir</span>
                                  </button>
                                </div>
                                {onDeleteVistoria && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      const confirmAction = () => onDeleteVistoria(v.id);
                                      if (onShowDeleteConfirm) {
                                        onShowDeleteConfirm("Excluir Vistoria?", `Deseja realmente excluir esta vistoria?`, confirmAction);
                                      } else {
                                        confirmAction();
                                      }
                                    }}
                                    className="px-3 py-1 bg-rose-500/15 hover:bg-rose-500/30 border border-rose-500/30 text-rose-300 rounded-lg text-[11px] font-bold flex items-center gap-1.5 transition-all cursor-pointer shadow-xs"
                                  >
                                    <Trash2 className="w-3.5 h-3.5 text-rose-400" />
                                    <span>Excluir esta Vistoria</span>
                                  </button>
                                )}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })
                )}
              </div>

              {(sharingVistoria || isRequestingNewVistoria) && (
                <div className="p-3 bg-emerald-950/20 rounded-lg border border-emerald-500/20 space-y-3 mt-3 animate-in fade-in duration-150 text-xs">
                  <div className="flex justify-between items-center pb-1.5 border-b border-emerald-500/10">
                    <span className="text-[11px] font-bold text-emerald-400 flex items-center gap-1.5">
                      <MessageCircle className="w-3.5 h-3.5" /> 
                      {isRequestingNewVistoria ? 'Solicitar Vistoria' : 'Enviar Laudo de Vistoria'}
                    </span>
                    <button
                      onClick={() => {
                        setSharingVistoria(null);
                        setIsRequestingNewVistoria(false);
                      }}
                      className="text-gray-400 hover:text-white"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>

                  <div className="space-y-2.5 text-xs text-white">
                    {isRequestingNewVistoria && (
                      <div className="space-y-3">
                        <div className="bg-emerald-900/30 border border-emerald-500/30 p-2.5 rounded-lg space-y-1.5">
                          <div className="flex items-center justify-between flex-wrap gap-1">
                            <label className="text-[10px] text-emerald-300 block font-bold uppercase tracking-wider">
                              1. Selecione o Tipo de Vistoria (Realizada pelo Motorista) *
                            </label>
                            <span className="text-[9px] font-mono bg-emerald-500/20 text-emerald-300 px-2 py-0.5 rounded border border-emerald-500/30 font-bold">
                              🔒 Link Único: #{vistoriaRequestToken}
                            </span>
                          </div>
                          <select
                            value={requestVistoriaType === 'devolução' ? 'entrega' : requestVistoriaType}
                            onChange={(e) => {
                              const newType = e.target.value as 'entrega' | 'periódica';
                              const freshToken = `${Date.now().toString(36)}-${Math.random().toString(36).substring(2, 6)}`;
                              setVistoriaRequestToken(freshToken);
                              setRequestVistoriaType(newType);
                              const newItems = getChecklistForVistoriaType(newType, checklistConfig);
                              setSelectedRequestItems(newItems);
                              const savedTemplate = DEFAULT_REQUEST_TEMPLATE;
                              const formatted = formatTemplateText(savedTemplate, false, null, newType, newItems, freshToken);
                              setCustomVistoriaMsgText(formatted);
                            }}
                            className="w-full text-xs bg-black border border-emerald-500/40 rounded-md px-2.5 py-1.5 text-white focus:outline-hidden focus:border-emerald-400 font-semibold cursor-pointer"
                            id={`select-request-vistoria-type-${vehicle.id}`}
                          >
                            <option value="entrega">entrega</option>
                            <option value="periódica">periódica</option>
                          </select>
                          <p className="text-[9px] text-emerald-400/90 italic">
                            Nas vistorias de <strong>entrega</strong> e <strong>periódica</strong>, o link único de utilização única é enviado ao motorista. A vistoria de <strong>devolução</strong> é feita diretamente por você no botão <strong>"+ Fazer devolução"</strong>.
                          </p>
                          {requestVistoriaType === 'entrega' && (
                            <button
                              type="button"
                              onClick={handleOpenManualEntregaVistoria}
                              className="mt-1 w-full py-1.5 px-2.5 bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/30 text-cyan-300 rounded-md text-[10px] font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                            >
                              <Camera className="w-3.5 h-3.5" />
                              <span>Prefere subir as fotos agora? Abrir Vistoria de Entrega pelo aparelho</span>
                            </button>
                          )}
                        </div>

                        {/* 2. Seleção dos Itens a Vistoriar */}
                        <div className="bg-neutral-900/90 border border-emerald-500/25 p-3 rounded-lg space-y-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-2 pb-1.5 border-b border-white/10">
                            <div>
                              <span className="text-[10px] font-bold text-emerald-400 uppercase tracking-wider flex items-center gap-1.5">
                                <ListChecks className="w-3.5 h-3.5" />
                                <span>2. Escolha os Itens para Vistoriar ({selectedRequestItems.length}/{availableChecklistItems.length})</span>
                              </span>
                              <p className="text-[9px] text-gray-400 mt-0.5">
                                Marque os itens que deseja vistoriar nesta vistoria periódica. A mensagem e o link do motorista serão atualizados instantaneamente.
                              </p>
                            </div>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={handleSelectAllRequestItems}
                                className="px-2 py-0.5 text-[9px] font-bold bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-300 rounded border border-emerald-500/20 transition-colors cursor-pointer"
                              >
                                Marcar Todos
                              </button>
                              <button
                                type="button"
                                onClick={handleDeselectAllRequestItems}
                                className="px-2 py-0.5 text-[9px] font-bold bg-white/5 hover:bg-white/10 text-gray-400 hover:text-white rounded border border-white/10 transition-colors cursor-pointer"
                              >
                                Desmarcar Todos
                              </button>
                            </div>
                          </div>

                          <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 pr-1">
                            {availableChecklistItems.map((item) => {
                              const isSelected = selectedRequestItems.includes(item);
                              return (
                                <button
                                  key={item}
                                  type="button"
                                  onClick={() => handleToggleRequestItem(item)}
                                  className={`flex items-center gap-2 p-2 rounded-md border text-left transition-all text-xs cursor-pointer ${
                                    isSelected
                                      ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300 font-semibold shadow-xs'
                                      : 'bg-white/[0.02] border-white/10 text-gray-400 hover:bg-white/[0.05] hover:text-gray-200'
                                  }`}
                                >
                                  {isSelected ? (
                                    <CheckSquare className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                                  ) : (
                                    <Square className="w-3.5 h-3.5 text-gray-500 shrink-0" />
                                  )}
                                  <span className="text-[11px] truncate leading-tight">{item}</span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <div>
                        <label className="text-[9px] text-gray-400 block mb-1 font-semibold uppercase tracking-wider">Telefone do Locatário</label>
                        <div className="relative flex items-center">
                          <span className="absolute left-2.5 font-mono text-xs text-gray-500 select-none font-semibold">
                            +55
                          </span>
                          <input
                            type="text"
                            placeholder="Ex: 11999991234"
                            value={whatsappVistoriaPhone}
                            onChange={(e) => {
                              let val = e.target.value.replace(/\D/g, '');
                              if (val.startsWith('55') && val.length > 2) {
                                val = val.substring(2);
                              }
                              setWhatsappVistoriaPhone(val);
                            }}
                            className="w-full text-xs bg-black border border-white/10 rounded-md pl-10 pr-2.5 py-1.5 text-white focus:outline-hidden focus:border-emerald-500/50 font-mono"
                          />
                        </div>
                      </div>
                      <div>
                        <label className="text-[9px] text-gray-400 block mb-1 font-semibold uppercase tracking-wider">Link para Retorno de Fotos</label>
                        <input
                          type="text"
                          placeholder="Ex: https://form.jotform.com/sua-vistoria"
                          value={vistoriaReturnLink}
                          onChange={(e) => setVistoriaReturnLink(e.target.value)}
                          className="w-full text-xs bg-black border border-white/10 rounded-md px-2.5 py-1.5 text-white focus:outline-hidden focus:border-emerald-500/50 font-mono"
                        />
                      </div>
                    </div>

                    <div>
                      <div className="flex justify-between items-center mb-1">
                        <label className="text-[9px] text-gray-400 font-semibold uppercase tracking-wider">Mensagem pré-preenchida</label>
                        <button
                          type="button"
                          onClick={() => saveTemplateFromText(customVistoriaMsgText, !!sharingVistoria)}
                          className="text-[9px] bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 px-2 py-0.5 rounded border border-emerald-500/20 font-bold transition-all"
                          title="Salva as alterações feitas nesta mensagem para ser o novo padrão nos próximos envios"
                        >
                          💾 Salvar como Padrão
                        </button>
                      </div>
                      <textarea
                        value={customVistoriaMsgText}
                        onChange={(e) => setCustomVistoriaMsgText(e.target.value)}
                        className="w-full text-xs bg-black border border-white/10 rounded-md px-2.5 py-1.5 text-white focus:outline-hidden focus:border-emerald-500/50 h-32 resize-none font-mono text-[10px]"
                      />
                      {templateSavedStatus && (
                        <div className="mt-1 text-[10px] text-emerald-400 font-bold bg-emerald-500/10 border border-emerald-500/20 px-2 py-1 rounded-md text-center animate-pulse">
                          {templateSavedStatus}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex justify-between items-center pt-2 border-t border-emerald-500/10">
                    <span className="text-[9px] text-gray-400 italic">O texto será copiado para sua área de transferência</span>
                    <div className="flex gap-1.5">
                      <button
                        onClick={() => {
                          setSharingVistoria(null);
                          setIsRequestingNewVistoria(false);
                        }}
                        className="px-2.5 py-1.5 text-gray-400 hover:text-white text-[10px]"
                      >
                        Cancelar
                      </button>
                      <button
                        onClick={handleSendVistoriaWhatsAppSubmit}
                        className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-md font-bold text-[10px] flex items-center gap-1.5 shadow-md shadow-emerald-500/10 transition-colors"
                      >
                        <Send className="w-3 h-3" />
                        Enviar p/ WhatsApp
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

          {/* TAB 5: Contrato & Documentos */}
          {activeTab === 'documentos' && (
            <div className="space-y-4 animate-in fade-in duration-150">
              {/* Dados do Contrato Section */}
              <div className="bg-white/[0.02] p-4 rounded-xl border border-white/5 space-y-3 relative mb-4">
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center text-xs pb-2 border-b border-white/5 gap-2">
                  <button 
                    type="button"
                    onClick={() => setIsContractExpanded(!isContractExpanded)}
                    className="flex justify-between items-center w-full text-left font-bold text-gray-300 gap-2 uppercase tracking-wider text-[10px] hover:text-white transition-colors cursor-pointer py-0.5"
                    title="Clique para alternar os dados do contrato"
                  >
                    <span className="flex flex-wrap items-center gap-1.5">
                      <FileText className="w-3.5 h-3.5 text-blue-400 shrink-0" /> 
                      <span>Dados do Contrato</span>
                      {vehicle.startDate || vehicle.initialKm || vehicle.contractNumber ? (
                        <span className="font-mono text-blue-400 text-[10px] font-medium normal-case break-all">
                          ({vehicle.contractNumber ? `N° ${vehicle.contractNumber} | ` : ''}Início: {vehicle.startDate ? new Date(vehicle.startDate + 'T12:00:00').toLocaleDateString('pt-BR') : 'N/I'} | KM Início: {vehicle.initialKm ? `${vehicle.initialKm.toLocaleString('pt-BR')} km` : 'N/I'})
                        </span>
                      ) : (
                        <span className="text-gray-500 text-[10px] normal-case font-normal">
                          (Não cadastrado)
                        </span>
                      )}
                    </span>
                    <span className="flex items-center gap-1 text-[10px] text-blue-400 font-semibold bg-blue-500/10 hover:bg-blue-500/20 px-2.5 py-1 rounded-md border border-blue-500/15 shrink-0">
                      {isContractExpanded ? 'Recolher' : 'Contrato'}
                      {isContractExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                    </span>
                  </button>
                </div>

                {isContractExpanded && (
                  <div className="space-y-3 pt-1 animate-in slide-in-from-top-1 duration-150">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {/* Data de Início */}
                      <div className="bg-white/[0.01] p-3 rounded-xl border border-white/5 flex flex-col justify-between hover:border-white/10 transition-colors">
                        <span className="text-[10px] text-gray-400 font-semibold mb-1 flex items-center gap-1">
                          <Calendar className="w-3.5 h-3.5 text-blue-400" /> Data de Início
                        </span>
                        <div className="flex items-center justify-between mt-1">
                          <InlineDateEdit
                            value={vehicle.startDate}
                            onSave={(val) => handleUpdateField('startDate', val)}
                          />
                        </div>
                        {vehicle.startDate && (
                          <div className="mt-2 pt-1.5 border-t border-white/5 text-[10px] text-emerald-400 font-mono font-medium flex items-center gap-1">
                            <Clock className="w-3 h-3 text-emerald-400 shrink-0" />
                            <span>1º Venc. Semanal: <strong>{formatDateBR(getNextWeekDate(vehicle.startDate))}</strong></span>
                          </div>
                        )}
                      </div>

                      {/* KM de Início (Entrada) */}
                      <div className="bg-white/[0.01] p-3 rounded-xl border border-white/5 flex flex-col justify-between hover:border-white/10 transition-colors">
                        <span className="text-[10px] text-gray-400 font-semibold mb-1 flex items-center gap-1">
                          <Gauge className="w-3.5 h-3.5 text-emerald-400" /> KM de Início (Entrada)
                        </span>
                        <div className="flex items-center justify-between mt-1">
                          <InlineEdit
                            value={vehicle.initialKm || 0}
                            label="KM Início"
                            isCurrency={false}
                            onSave={(val) => handleUpdateField('initialKm', val)}
                          />
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {/* Número do Contrato */}
                      <div className="bg-white/[0.01] p-3 rounded-xl border border-white/5 space-y-1 hover:border-white/10 transition-all">
                        <span className="text-[10px] text-gray-400 font-semibold flex items-center gap-1">
                          <FileText className="w-3.5 h-3.5 text-amber-400" /> N° do Contrato / Código
                        </span>
                        <div className="pt-1">
                          <InlineTextEdit
                            value={vehicle.contractNumber || ''}
                            label="Número do Contrato"
                            placeholder="Ex: CT-GKD-ABC2323-08-2026-01"
                            onSave={(val) => handleUpdateField('contractNumber', val)}
                          />
                        </div>
                      </div>

                      {/* Locadora / Empresa Responsável */}
                      <div className="bg-white/[0.01] p-3 rounded-xl border border-white/5 space-y-1 hover:border-white/10 transition-all">
                        <span className="text-[10px] text-gray-400 font-semibold flex items-center gap-1">
                          <Building2 className="w-3.5 h-3.5 text-indigo-400" /> Locadora / Empresa
                        </span>
                        <div className="pt-1">
                          <InlineTextEdit
                            value={vehicle.rentalCompany || ''}
                            label="Empresa Locadora"
                            placeholder="Ex: Localiza, Movida, Frota Própria"
                            onSave={(val) => handleUpdateField('rentalCompany', val)}
                          />
                        </div>
                      </div>

                      {/* Tabela FIPE Card */}
                      <div className="bg-gradient-to-r from-blue-950/40 via-indigo-950/40 to-blue-900/40 border border-blue-500/30 p-3 rounded-xl space-y-2 col-span-1 sm:col-span-2">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <div className="flex items-center gap-1.5">
                            <span className="p-1 bg-blue-500/20 text-blue-300 rounded-lg border border-blue-500/30">
                              <Building2 className="w-3.5 h-3.5" />
                            </span>
                            <div>
                              <div className="flex items-center gap-1.5">
                                <p className="text-[10px] font-bold text-blue-300 uppercase tracking-wider">Valor Tabela FIPE (Oficial)</p>
                                <a
                                  href="https://veiculos.fipe.org.br/"
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-[9px] text-blue-400 hover:text-blue-300 underline font-bold"
                                  title="Abrir Site Oficial da FIPE em nova aba"
                                >
                                  (Site Oficial)
                                </a>
                              </div>
                              <p className="text-[10px] text-gray-400">Ref: {vehicle.fipeRefMonth || 'Busca Mensal'}</p>
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setManualFipeValue(vehicle.fipeValue || 0);
                                setFipeErrorMsg('');
                                setIsEditingFipeManual((prev) => !prev);
                              }}
                              className="px-2 py-1 bg-white/5 hover:bg-white/10 text-gray-300 hover:text-white border border-white/10 rounded-lg text-[10px] font-bold flex items-center gap-1 transition-all cursor-pointer"
                              title="Digitar valor FIPE manualmente"
                            >
                              <Edit3 className="w-3 h-3" />
                              <span>Manual</span>
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                setIsLoadingFipe(true);
                                setFipeErrorMsg('');
                                try {
                                  const { updatedVehicle, updated } = await syncVehicleFipe(vehicle, true);
                                  if (updated) {
                                    setIsEditingFipeManual(false);
                                    onUpdateVehicle?.(updatedVehicle);
                                    sendAppNotification(`🚘 FIPE Atualizada: ${vehicle.brand} ${vehicle.model}`, {
                                      body: `Valor de mercado FIPE: R$ ${(updatedVehicle.fipeValue || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })} (${updatedVehicle.fipeRefMonth || ''})`,
                                      eventKey: 'fipe_updated'
                                    });
                                  } else {
                                    setManualFipeValue(vehicle.fipeValue || 0);
                                    setIsEditingFipeManual(true);
                                    setFipeErrorMsg('Não foi possível consultar automaticamente. Digite o valor FIPE manualmente abaixo.');
                                  }
                                } catch (e) {
                                  console.error('Erro ao atualizar FIPE:', e);
                                  setManualFipeValue(vehicle.fipeValue || 0);
                                  setIsEditingFipeManual(true);
                                  setFipeErrorMsg('Servidor FIPE indisponível no momento. Digite o valor manualmente abaixo.');
                                } finally {
                                  setIsLoadingFipe(false);
                                }
                              }}
                              disabled={isLoadingFipe}
                              className="px-2.5 py-1 bg-blue-600/30 hover:bg-blue-600/50 text-blue-200 border border-blue-500/30 rounded-lg text-[10px] font-bold flex items-center gap-1 transition-all cursor-pointer disabled:opacity-50"
                              title="Consultar Tabela FIPE oficial do Governo agora"
                            >
                              <Sparkles className={`w-3 h-3 ${isLoadingFipe ? 'animate-spin' : ''}`} />
                              <span>{isLoadingFipe ? 'Consultando...' : '🔄 Atualizar FIPE'}</span>
                            </button>
                          </div>
                        </div>

                        {fipeErrorMsg && (
                          <div className="p-2 bg-amber-500/10 border border-amber-500/30 rounded-lg text-[10px] text-amber-300 flex items-center justify-between gap-2">
                            <span>{fipeErrorMsg}</span>
                            <button
                              type="button"
                              onClick={() => setFipeErrorMsg('')}
                              className="text-amber-300/70 hover:text-amber-200 shrink-0 cursor-pointer"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </div>
                        )}

                        {isEditingFipeManual ? (
                          <div className="pt-2 border-t border-white/10 flex flex-wrap items-center gap-2">
                            <div className="flex-1 min-w-[140px]">
                              <CurrencyInput
                                value={manualFipeValue}
                                onChange={setManualFipeValue}
                                placeholder="0,00"
                                className="w-full text-xs bg-black/50 border border-blue-500/40 rounded-lg px-2.5 py-1.5 text-emerald-400 font-mono font-bold focus:outline-hidden"
                              />
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                const updated = applyManualFipeOverride(vehicle, manualFipeValue);
                                onUpdateVehicle?.(updated);
                                setIsEditingFipeManual(false);
                                setFipeErrorMsg('');
                              }}
                              className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                            >
                              <Check className="w-3 h-3" />
                              <span>Salvar</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setIsEditingFipeManual(false);
                                setFipeErrorMsg('');
                              }}
                              className="px-2 py-1.5 bg-white/5 hover:bg-white/10 text-gray-300 rounded-lg text-[10px] font-bold cursor-pointer"
                            >
                              Cancelar
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-baseline justify-between pt-1 border-t border-white/10">
                            <div>
                              <span className="text-base sm:text-lg font-bold font-mono text-emerald-400">
                                {vehicle.fipeValue ? `R$ ${vehicle.fipeValue.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}` : 'Não Consultado (Clique para atualizar ou Manual)'}
                              </span>
                              {vehicle.fipeCode && (
                                <span className="ml-2 text-[10px] font-mono text-gray-400 bg-black/40 px-1.5 py-0.5 rounded border border-white/10">
                                  Cód: {vehicle.fipeCode}
                                </span>
                              )}
                            </div>
                            {vehicle.fipeHistory && vehicle.fipeHistory.length > 0 && (
                              <div className="text-[10px] text-blue-300 font-mono flex items-center gap-1">
                                <span>Histórico: {vehicle.fipeHistory.length} mês(es)</span>
                              </div>
                            )}
                          </div>
                        )}

                        <div className="flex items-center justify-between pt-1.5 border-t border-white/10 text-[11px]">
                          <span className="text-gray-300 font-semibold">Valor do carro que devo ainda:</span>
                          <span className="text-amber-300">
                            <InlineEdit
                              value={vehicle.fipeDebtValue || 0}
                              label="Clique para informar o valor do carro que ainda deve"
                              onSave={(val) => handleUpdateField('fipeDebtValue', val)}
                            />
                          </span>
                        </div>

                        {(() => {
                          const ipvaSeason = getSeasonalNextYearIpvaInfo();
                          if (!ipvaSeason.isVisible) return null;
                          const savedIpva =
                            vehicle.nextYearIpvaYear === ipvaSeason.targetYear
                              ? (vehicle.nextYearIpvaValue || 0)
                              : 0;
                          const savedPaymentInfo =
                            vehicle.nextYearIpvaPaymentInfo?.year === ipvaSeason.targetYear
                              ? vehicle.nextYearIpvaPaymentInfo
                              : undefined;
                          const effectiveIpva =
                            savedIpva > 0
                              ? savedIpva
                              : estimateIpvaValueFromFipe(
                                  vehicle.fipeValue || 0,
                                  savedPaymentInfo?.stateUf || ipvaStateUf
                                );
                          const breakdown = savedPaymentInfo
                            ? calculateIpvaPaymentBreakdown(effectiveIpva, savedPaymentInfo)
                            : null;

                          return (
                            <div className="pt-1.5 border-t border-white/10 space-y-2">
                              <div className="flex items-center justify-between text-[11px]">
                                <span className="text-sky-300 font-semibold">Valor do IPVA {ipvaSeason.targetYear}:</span>
                                <span className="text-sky-300">
                                  <InlineEdit
                                    value={savedIpva > 0 ? savedIpva : effectiveIpva}
                                    label={`Clique para informar o valor do IPVA ${ipvaSeason.targetYear}`}
                                    onSave={(val) =>
                                      onUpdateVehicle?.({
                                        ...vehicle,
                                        nextYearIpvaValue: val,
                                        nextYearIpvaYear: ipvaSeason.targetYear,
                                      })
                                    }
                                  />
                                </span>
                              </div>

                              <div className="flex items-center justify-between gap-2 flex-wrap">
                                <div className="flex items-center gap-1.5">
                                  <span className="text-[10px] text-gray-400 font-semibold">Estado (UF):</span>
                                  <select
                                    value={ipvaStateUf}
                                    onChange={(e) => {
                                      const nextUf = e.target.value;
                                      setIpvaStateUf(nextUf);
                                      setIpvaPaymentError('');
                                      onUpdateVehicle?.({
                                        ...vehicle,
                                        nextYearIpvaState: nextUf,
                                      });
                                    }}
                                    className="bg-black/40 border border-sky-500/30 rounded-lg px-2 py-1 text-[10px] font-bold text-sky-200 focus:outline-hidden cursor-pointer"
                                  >
                                    {BR_STATES.map((st) => (
                                      <option key={st.uf} value={st.uf} className="bg-gray-900 text-white">
                                        {st.uf} - {st.name}
                                      </option>
                                    ))}
                                  </select>
                                </div>

                                <button
                                  type="button"
                                  disabled={isLoadingIpvaPayment}
                                  onClick={async () => {
                                    setIsLoadingIpvaPayment(true);
                                    setIpvaPaymentError('');
                                    try {
                                      const info = await fetchIpvaPaymentOptions(ipvaStateUf, ipvaSeason.targetYear);
                                      const estimatedIpva =
                                        savedIpva > 0
                                          ? savedIpva
                                          : estimateIpvaValueFromFipe(vehicle.fipeValue || 0, ipvaStateUf);
                                      onUpdateVehicle?.({
                                        ...vehicle,
                                        nextYearIpvaState: ipvaStateUf,
                                        nextYearIpvaPaymentInfo: info,
                                        ...(estimatedIpva > 0
                                          ? {
                                              nextYearIpvaValue: estimatedIpva,
                                              nextYearIpvaYear: ipvaSeason.targetYear,
                                            }
                                          : {}),
                                      });
                                    } catch (err: any) {
                                      setIpvaPaymentError(
                                        err?.message || 'Não foi possível consultar as formas de pagamento.'
                                      );
                                    } finally {
                                      setIsLoadingIpvaPayment(false);
                                    }
                                  }}
                                  className="px-2.5 py-1 bg-sky-600/30 hover:bg-sky-600/50 text-sky-200 border border-sky-500/30 rounded-lg text-[10px] font-bold flex items-center gap-1 transition-all cursor-pointer disabled:opacity-50"
                                  title="Buscar desconto à vista e parcelamento sem juros do estado"
                                >
                                  <Search className={`w-3 h-3 ${isLoadingIpvaPayment ? 'animate-spin' : ''}`} />
                                  <span>{isLoadingIpvaPayment ? 'Buscando...' : 'Buscar Formas'}</span>
                                </button>
                              </div>

                              {ipvaPaymentError && (
                                <div className="p-2 bg-amber-500/10 border border-amber-500/30 rounded-lg text-[10px] text-amber-300 flex items-center justify-between gap-2">
                                  <span>{ipvaPaymentError}</span>
                                  <button
                                    type="button"
                                    onClick={() => setIpvaPaymentError('')}
                                    className="text-amber-300/70 hover:text-amber-200 shrink-0 cursor-pointer"
                                  >
                                    <X className="w-3 h-3" />
                                  </button>
                                </div>
                              )}

                              {savedPaymentInfo && breakdown && (
                                <div className="bg-black/30 border border-sky-500/20 rounded-lg p-2 space-y-1.5 text-[10px]">
                                  {effectiveIpva > 0 && (
                                    <div className="flex items-center justify-between gap-2 pb-1 border-b border-white/10">
                                      <span className="text-gray-400">
                                        IPVA {ipvaSeason.targetYear}
                                        {savedIpva <= 0 && savedPaymentInfo.aliquotaPercent
                                          ? ` (estimado ${savedPaymentInfo.aliquotaPercent}% FIPE)`
                                          : ''}:
                                      </span>
                                      <span className="font-mono font-bold text-white">
                                        R$ {effectiveIpva.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                                      </span>
                                    </div>
                                  )}

                                  <div className="flex items-start justify-between gap-2">
                                    <div className="space-y-0.5">
                                      <p className="font-bold text-emerald-300">
                                        À vista ({breakdown.cashDiscountPercent > 0 ? `${breakdown.cashDiscountPercent}% desc. ${savedPaymentInfo.stateUf}` : `sem desconto ${savedPaymentInfo.stateUf}`})
                                      </p>
                                      {savedPaymentInfo.cashDeadlineNote && (
                                        <p className="text-[9px] text-gray-400">{savedPaymentInfo.cashDeadlineNote}</p>
                                      )}
                                    </div>
                                    <div className="text-right shrink-0">
                                      {effectiveIpva > 0 ? (
                                        <>
                                          <p className="font-mono font-bold text-emerald-400">
                                            R$ {breakdown.cashFinalValue.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                                          </p>
                                          {breakdown.cashDiscountAmount > 0 && (
                                            <p className="text-[9px] text-emerald-300/80 font-mono">
                                              -R$ {breakdown.cashDiscountAmount.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                                            </p>
                                          )}
                                        </>
                                      ) : (
                                        <p className="font-mono font-bold text-emerald-400">
                                          {breakdown.cashDiscountPercent > 0 ? `${breakdown.cashDiscountPercent}% desc.` : 'Integral'}
                                        </p>
                                      )}
                                    </div>
                                  </div>

                                  <div className="flex items-start justify-between gap-2 pt-1.5 border-t border-white/10">
                                    <div className="space-y-0.5">
                                      <p className="font-bold text-sky-300">
                                        Parcelado sem juros (até {breakdown.maxInstallmentsNoInterest}x)
                                      </p>
                                      {savedPaymentInfo.installmentNote && (
                                        <p className="text-[9px] text-gray-400">{savedPaymentInfo.installmentNote}</p>
                                      )}
                                    </div>
                                    <div className="text-right shrink-0">
                                      {effectiveIpva > 0 ? (
                                        <p className="font-mono font-bold text-sky-200">
                                          {breakdown.maxInstallmentsNoInterest}x de R${' '}
                                          {breakdown.installmentValue.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                                        </p>
                                      ) : (
                                        <p className="font-mono font-bold text-sky-200">
                                          Até {breakdown.maxInstallmentsNoInterest}x
                                        </p>
                                      )}
                                    </div>
                                  </div>

                                  {savedPaymentInfo.summary && (
                                    <p className="text-[9px] text-gray-400 pt-1 border-t border-white/5">
                                      {savedPaymentInfo.summary}
                                    </p>
                                  )}

                                  {savedPaymentInfo.sources && savedPaymentInfo.sources.length > 0 && (
                                    <div className="flex flex-wrap items-center gap-2 pt-1">
                                      <span className="text-[9px] text-gray-500">Fonte:</span>
                                      {savedPaymentInfo.sources.map((src, idx) => (
                                        <a
                                          key={`${src.uri}-${idx}`}
                                          href={src.uri}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          className="text-[9px] text-sky-400 hover:text-sky-300 underline inline-flex items-center gap-0.5"
                                        >
                                          <span className="max-w-[140px] truncate">{src.title}</span>
                                          <ExternalLink className="w-2.5 h-2.5 shrink-0" />
                                        </a>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              )}
                            </div>
                          );
                        })()}
                      </div>
                    </div>

                    <div className="pt-2 border-t border-white/5 space-y-2">
                      <div className="flex items-center justify-between bg-purple-500/10 border border-purple-500/20 rounded-xl px-3 py-2">
                        <span className="text-[10px] font-bold text-purple-300 uppercase tracking-wider">
                          Renovação Rápida de Contrato:
                        </span>
                        <div className="flex items-center gap-1.5">
                          {[30, 90].map((days) => (
                            <button
                              key={days}
                              type="button"
                              onClick={() => {
                                const baseStr = vehicle.endDate || vehicle.startDate || new Date().toISOString().split('T')[0];
                                const d = new Date(baseStr + 'T12:00:00');
                                if (isNaN(d.getTime())) {
                                  const fallback = new Date();
                                  fallback.setDate(fallback.getDate() + days);
                                  handleUpdateField('endDate', fallback.toISOString().split('T')[0]);
                                } else {
                                  d.setDate(d.getDate() + days);
                                  handleUpdateField('endDate', d.toISOString().split('T')[0]);
                                }
                              }}
                              className="px-2.5 py-1 bg-purple-600 hover:bg-purple-500 text-white rounded-lg text-[10px] font-bold transition-colors cursor-pointer"
                              title={`Prorrogar data de término do contrato por +${days} dias`}
                            >
                              Renovar +{days} dias
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => onOpenRentalContract?.(vehicle)}
                          className="w-full py-2.5 bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-400 font-bold text-xs rounded-xl flex items-center justify-center gap-2 border border-emerald-500/30 transition-all cursor-pointer shadow-md shadow-emerald-500/10"
                        >
                          <FileText className="w-4 h-4 text-emerald-400" />
                          <span>Gerar / Alterar Contrato (PDF)</span>
                        </button>

                        {onFinalizeContract && (
                          <button
                            type="button"
                            onClick={() => onFinalizeContract(liveVehicle)}
                            className="w-full py-2.5 bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 font-bold text-xs rounded-xl flex items-center justify-center gap-2 border border-amber-500/30 transition-all cursor-pointer shadow-md shadow-amber-500/10"
                          >
                            <Archive className="w-4 h-4 text-amber-400" />
                            <span>Finalizar Contrato + Acerto Caução</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Documentos do Veículo */}
              <div className="bg-white/[0.02] p-3 sm:p-4 rounded-xl border border-white/5 space-y-3 mb-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between text-xs pb-2 border-b border-white/5 gap-2">
                <button
                  type="button"
                  onClick={() => setIsDocExpanded(!isDocExpanded)}
                  className="flex items-center justify-between text-xs text-left cursor-pointer group flex-1 w-full sm:w-auto"
                  title="Clique para alternar os Documentos"
                >
                  <span className="font-bold text-gray-300 flex items-center gap-1.5 uppercase tracking-wider text-[10px] group-hover:text-white transition-colors">
                    <Paperclip className="w-3.5 h-3.5 text-blue-400 shrink-0" /> Documentos do Veículo
                    {(vehicle.documents || []).length > 0 && (
                      <span className="text-gray-400 text-[10px] normal-case font-mono">
                        ({(vehicle.documents || []).length})
                      </span>
                    )}
                  </span>
                  <span className="flex items-center gap-1.5 text-[10px] text-blue-400 font-semibold bg-blue-500/10 hover:bg-blue-500/20 px-2 py-0.5 rounded-md border border-blue-500/15 sm:mr-2">
                    <span>{isDocExpanded ? 'Recolher' : 'Documentos'}</span>
                    {isDocExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                  </span>
                </button>

                <div className="flex items-center gap-1.5 flex-wrap justify-end shrink-0">
                  <button
                    type="button"
                    onClick={() => onOpenRentalContract?.(vehicle)}
                    className="text-[11px] text-emerald-400 hover:text-emerald-300 font-bold flex items-center gap-1 px-2.5 py-1 bg-emerald-500/10 hover:bg-emerald-500/20 rounded-md border border-emerald-500/20 transition-all cursor-pointer"
                    title="Gerar contrato de locação e anexar em PDF"
                  >
                    <FileText className="w-3 h-3" />
                    <span>Gerar Contrato</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      if (!isDocExpanded) setIsDocExpanded(true);
                      setShowAddDoc(!showAddDoc);
                    }}
                    className="text-[11px] text-blue-400 hover:text-blue-300 font-bold flex items-center gap-1 px-2.5 py-1 bg-blue-500/10 rounded-md border border-blue-500/10 hover:border-blue-500/20 transition-all cursor-pointer"
                  >
                    {showAddDoc ? 'Fechar' : '+ Anexo'}
                  </button>
                </div>
              </div>

              {isDocExpanded && (
                <div className="space-y-3 pt-1 animate-in slide-in-from-top-1 duration-150">

              {showAddDoc && (
                <div className="p-3 bg-neutral-900 rounded-lg border border-white/10 space-y-3">
                  {/* File Upload zone with Drag and Drop */}
                  <div
                    onDragOver={handleDragOver}
                    onDragLeave={handleDragLeave}
                    onDrop={handleDrop}
                    onClick={() => document.getElementById(`file-input-${vehicle.id}`)?.click()}
                    className={`border-2 border-dashed rounded-lg p-4 text-center cursor-pointer transition-all ${
                      isDragging 
                        ? 'border-blue-500 bg-blue-500/10' 
                        : 'border-white/10 hover:border-white/20 bg-black/40 hover:bg-black/60'
                    }`}
                  >
                    <input
                      type="file"
                      id={`file-input-${vehicle.id}`}
                      onChange={handleFileSelect}
                      className="hidden"
                      accept=".pdf,.png,.jpg,.jpeg,.doc,.docx,.txt"
                    />
                    <UploadCloud className="w-7 h-7 mx-auto text-gray-400 mb-2 transition-transform" />
                    <p className="text-xs text-gray-300 font-semibold">Arraste e solte o arquivo aqui</p>
                    <p className="text-[10px] text-gray-500 mt-0.5">Ou clique para navegar nos seus arquivos</p>
                  </div>

                  {newDocName && (
                    <div className="p-2 bg-white/[0.02] border border-white/5 rounded-md flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2 overflow-hidden">
                        <FileText className="w-4 h-4 text-blue-400 shrink-0" />
                        <span className="text-gray-300 truncate font-mono">{newDocName}</span>
                      </div>
                      <span className="text-[9px] text-gray-500 font-mono font-semibold shrink-0 ml-2">{newDocSize || '---'}</span>
                    </div>
                  )}

                  <div className="space-y-2">
                    <div>
                      <label className="text-[9px] text-gray-400 block mb-1 font-semibold uppercase tracking-wider">Nome do Documento</label>
                      <input
                        type="text"
                        placeholder="Ex: Contrato de Locação 2026"
                        value={newDocName}
                        onChange={(e) => setNewDocName(e.target.value ? e.target.value.charAt(0).toUpperCase() + e.target.value.slice(1) : '')}
                        className="w-full text-xs bg-black border border-white/10 rounded-md px-2.5 py-1.5 text-white focus:outline-hidden focus:border-blue-500/50 transition-colors"
                      />
                    </div>

                    <div>
                      <label className="text-[9px] text-gray-400 block mb-1 font-semibold uppercase tracking-wider">Categoria</label>
                      <select
                        value={newDocCategory}
                        onChange={(e) => setNewDocCategory(e.target.value)}
                        className="w-full text-xs bg-black border border-white/10 rounded-md px-2 py-1.5 text-white focus:outline-hidden focus:border-blue-500/50 transition-colors"
                      >
                        <option value="Contrato">Contrato</option>
                        <option value="CRLV">CRLV</option>
                        <option value="Vistoria">Vistoria</option>
                        <option value="Comprovante">Comprovante</option>
                        <option value="Outros">Outros (Personalizado)</option>
                      </select>
                    </div>

                    {newDocCategory === 'Outros' && (
                      <div className="animate-in fade-in duration-100">
                        <label className="text-[9px] text-gray-400 block mb-1 font-semibold uppercase tracking-wider">Nome da Categoria Customizada *</label>
                        <input
                          type="text"
                          placeholder="Ex: Nota Fiscal, Laudo Técnico..."
                          value={customCategoryName}
                          onChange={(e) => setCustomCategoryName(e.target.value)}
                          className="w-full text-xs bg-black border border-white/10 rounded-md px-2.5 py-1.5 text-white focus:outline-hidden focus:border-blue-500/50 transition-colors"
                        />
                      </div>
                    )}
                  </div>

                  <div className="flex justify-end gap-1.5 text-[10px] pt-1 border-t border-white/5">
                    <button
                      onClick={() => {
                        setShowAddDoc(false);
                        setNewDocName('');
                        setNewDocCategory('Contrato');
                        setNewDocDataUrl('');
                        setNewDocSize('');
                      }}
                      className="px-2.5 py-1.5 text-gray-400 hover:text-white transition-colors"
                    >
                      Cancelar
                    </button>
                    <button
                      onClick={handleAddDocSubmit}
                      className="px-3 py-1.5 bg-blue-600 hover:bg-blue-500 text-white rounded-md font-bold transition-colors shadow-md shadow-blue-500/10"
                    >
                      Salvar Documento
                    </button>
                  </div>
                </div>
              )}

              {sharingDoc && (
                <div className="p-3 bg-emerald-950/20 rounded-lg border border-emerald-500/20 space-y-3 animate-in fade-in duration-150">
                  <div className="flex justify-between items-center pb-1.5 border-b border-emerald-500/10">
                    <span className="text-[11px] font-bold text-emerald-400 flex items-center gap-1.5">
                      <MessageCircle className="w-3.5 h-3.5" /> Enviar via WhatsApp
                    </span>
                    <button
                      onClick={() => {
                        setSharingDoc(null);
                        setWhatsappPhone('');
                      }}
                      className="text-gray-400 hover:text-white"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                  
                  <div className="space-y-2.5 text-xs text-white">
                    <div>
                      <p className="text-[10px] text-gray-400 font-semibold mb-1 uppercase tracking-wider">Documento Selecionado</p>
                      <div className="p-2 bg-black/40 border border-white/5 rounded-md flex items-center gap-2 font-mono text-[11px]">
                        <FileText className="w-4 h-4 text-emerald-400" />
                        <span className="truncate">{sharingDoc.name}</span>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <div>
                        <label className="text-[9px] text-gray-400 block mb-1 font-semibold uppercase tracking-wider">Telefone do Locatário</label>
                        <div className="relative flex items-center">
                          <span className="absolute left-2.5 font-mono text-xs text-gray-500 select-none font-semibold">
                            +55
                          </span>
                          <input
                            type="text"
                            placeholder="Ex: 11999991234"
                            value={whatsappPhone}
                            onChange={(e) => {
                              let val = e.target.value.replace(/\D/g, '');
                              if (val.startsWith('55') && val.length > 2) {
                                val = val.substring(2);
                              }
                              setWhatsappPhone(val);
                            }}
                            className="w-full text-xs bg-black border border-white/10 rounded-md pl-10 pr-2.5 py-1.5 text-white focus:outline-hidden focus:border-emerald-500/50 font-mono"
                          />
                        </div>
                      </div>
                      <div>
                        <label className="text-[9px] text-gray-400 block mb-1 font-semibold uppercase tracking-wider">Locatário Responsável</label>
                        <div className="p-2 bg-white/[0.02] border border-white/5 rounded-md text-gray-300 font-semibold py-1.5">
                          {vehicle.driver || 'Não definido'}
                        </div>
                      </div>
                    </div>

                    <div>
                      <label className="text-[9px] text-gray-400 block mb-1 font-semibold uppercase tracking-wider">Mensagem pré-preenchida</label>
                      <textarea
                        value={customMsgText}
                        onChange={(e) => setCustomMsgText(e.target.value)}
                        className="w-full text-xs bg-black border border-white/10 rounded-md px-2.5 py-1.5 text-white focus:outline-hidden focus:border-emerald-500/50 h-20 resize-none font-mono text-[10px]"
                      />
                    </div>

                    <div className="p-2.5 bg-emerald-500/10 border border-emerald-500/20 rounded-md text-[10px] text-emerald-300 leading-relaxed space-y-1.5">
                      <p className="font-bold flex items-center gap-1 text-emerald-400 text-[11px]">
                        <Paperclip className="w-3.5 h-3.5 shrink-0" />
                        Como anexar o documento no WhatsApp:
                      </p>
                      <p className="text-gray-300">
                        1. O WhatsApp não permite anexar arquivos automaticamente por link.<br />
                        2. Ao clicar em <strong>Enviar p/ WhatsApp</strong>, a mensagem é copiada e o arquivo é baixado.<br />
                        3. No WhatsApp, basta colar a mensagem e anexar o arquivo que acabou de ser baixado.<br />
                        4. 💡 <strong>Dica:</strong> Use o botão <strong>Compartilhar Arquivo</strong> para enviar o arquivo e o texto juntos (funciona melhor em celulares).
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row justify-between items-center gap-2 pt-2 border-t border-emerald-500/10">
                    <button
                      onClick={() => {
                        setSharingDoc(null);
                        setWhatsappPhone('');
                      }}
                      className="px-2.5 py-1.5 text-gray-400 hover:text-white text-[10px] font-semibold"
                    >
                      Cancelar
                    </button>
                    <div className="flex gap-1.5 w-full sm:w-auto justify-end">
                      <button
                        onClick={handleNativeShareDoc}
                        className="px-2.5 py-1.5 bg-white/5 hover:bg-white/10 text-white rounded-md font-bold text-[10px] flex items-center gap-1.5 border border-white/10 transition-colors"
                        title="Abrir menu do dispositivo para compartilhar o arquivo físico e mensagem"
                      >
                        <Share2 className="w-3 h-3 text-blue-400" />
                        <span>Compartilhar Arquivo</span>
                      </button>
                      <button
                        onClick={handleSendWhatsAppSubmit}
                        className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-md font-bold text-[10px] flex items-center gap-1.5 shadow-md shadow-emerald-500/10 transition-colors"
                      >
                        <Send className="w-3 h-3" />
                        <span>Enviar p/ WhatsApp</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Filtros de Categoria */}
              <div className="flex flex-wrap gap-1.5 pb-1 text-[10px]">
                {['Todos', 'Contrato', 'CRLV', 'Vistoria', 'Comprovante', 'Outros'].map((cat) => {
                  const count = cat === 'Todos' 
                    ? (vehicle.documents || []).length 
                    : cat === 'Outros'
                    ? (vehicle.documents || []).filter(d => d.category === 'Outros' || !['Contrato', 'CRLV', 'Vistoria', 'Comprovante'].includes(d.category)).length
                    : (vehicle.documents || []).filter(d => d.category === cat).length;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setDocCategoryFilter(cat)}
                      className={`px-2.5 py-1 rounded-md border transition-all font-semibold cursor-pointer ${
                        docCategoryFilter === cat
                          ? 'bg-blue-500/15 text-blue-300 border-blue-500/30 shadow-xs'
                          : 'bg-white/[0.02] text-gray-400 border-white/5 hover:border-white/10 hover:text-gray-200'
                      }`}
                    >
                      {cat} <span className="opacity-70 font-mono">({count})</span>
                    </button>
                  );
                })}
              </div>

              <div className="space-y-1.5 pr-1">
                {(!vehicle.documents || vehicle.documents.length === 0) ? (
                  <div className="text-center py-6 border border-dashed border-white/5 rounded-lg bg-black/10">
                    <FileText className="w-5 h-5 mx-auto text-gray-600 mb-1" />
                    <p className="text-[10px] text-gray-500 italic">Nenhum documento anexado a este veículo.</p>
                  </div>
                ) : filteredDocs.length === 0 ? (
                  <div className="text-center py-6 border border-dashed border-white/5 rounded-lg bg-black/10">
                    <FileText className="w-5 h-5 mx-auto text-gray-600 mb-1" />
                    <p className="text-[10px] text-gray-500 italic">Nenhum documento na categoria "{docCategoryFilter}".</p>
                  </div>
                ) : (
                  filteredDocs.map((doc) => (
                    <div 
                      key={doc.id} 
                      className="flex justify-between items-center text-[11px] p-2 bg-white/[0.01] hover:bg-white/[0.03] border border-white/5 hover:border-white/10 rounded-lg transition-all"
                    >
                      <div className="flex items-center gap-2 overflow-hidden flex-1">
                        <button
                          onClick={() => setPreviewDoc(doc)}
                          className="p-1 bg-blue-500/5 hover:bg-blue-500/10 text-blue-400 rounded border border-blue-500/10 shrink-0 transition-colors"
                          title="Visualizar Anexo"
                        >
                          <FileText className="w-3.5 h-3.5" />
                        </button>
                        <div className="flex flex-col overflow-hidden text-left">
                          <span 
                            onClick={() => setPreviewDoc(doc)}
                            className="text-gray-200 font-medium truncate font-mono cursor-pointer hover:text-blue-400 hover:underline transition-colors" 
                            title="Clique para visualizar o anexo"
                          >
                            {doc.name}
                          </span>
                          <div className="flex items-center gap-1.5 text-[9px] text-gray-500 mt-0.5">
                            <span className="bg-white/5 px-1 rounded-sm text-[8px] font-semibold text-gray-400 border border-white/5 uppercase">
                              {doc.category}
                            </span>
                            <span>•</span>
                            <span>{doc.fileSize || '---'}</span>
                            <span>•</span>
                            <span>{doc.uploadDate}</span>
                          </div>
                        </div>
                      </div>
                      
                      <div className="flex items-center gap-1 shrink-0 ml-2">
                        <button
                          onClick={() => setPreviewDoc(doc)}
                          className="text-gray-400 hover:text-blue-400 bg-white/5 hover:bg-blue-500/10 border border-white/5 transition-colors p-1 rounded-md"
                          title="Visualizar Anexo"
                        >
                          <Eye className="w-3.5 h-3.5 text-blue-400" />
                        </button>
                        <button
                          onClick={() => handleDownloadDoc(doc)}
                          className="text-gray-400 hover:text-white bg-white/5 hover:bg-white/10 border border-white/5 transition-colors p-1 rounded-md cursor-pointer"
                          title="Baixar Documento Direto"
                        >
                          <Download className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => handleShareDocAttachment(doc)}
                          className="text-gray-400 hover:text-indigo-400 bg-white/5 hover:bg-indigo-500/10 border border-white/5 hover:border-indigo-500/20 transition-colors p-1 rounded-md cursor-pointer"
                          title="Compartilhar com Anexo"
                        >
                          <Share2 className="w-3.5 h-3.5 text-indigo-400" />
                        </button>
                        <button
                          onClick={() => handleInitiateShare(doc)}
                          className="text-gray-400 hover:text-emerald-400 bg-white/5 hover:bg-emerald-500/10 border border-white/5 hover:border-emerald-500/10 transition-colors p-1 rounded-md cursor-pointer"
                          title="Enviar p/ WhatsApp"
                        >
                          <MessageCircle className="w-3.5 h-3.5 text-emerald-400" />
                        </button>
                        {doc.category === 'Contrato' ? (
                          <button
                            type="button"
                            onClick={() => handleDeleteDoc(doc.id)}
                            className="text-gray-400 hover:text-rose-400 bg-white/5 hover:bg-rose-500/10 border border-white/5 hover:border-rose-500/10 transition-colors p-1 rounded-md cursor-pointer"
                            title="Excluir Contrato"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleDeleteDoc(doc.id)}
                            className="text-gray-400 hover:text-rose-400 bg-white/5 hover:bg-rose-500/10 border border-white/5 hover:border-rose-500/10 transition-colors p-1 rounded-md cursor-pointer"
                            title="Excluir Documento"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    )}

          {/* TAB 6: Pneus */}
          {activeTab === 'pneus' && (
            <div className="space-y-4 animate-in fade-in duration-150">
              <div className="bg-white/[0.02] p-4 rounded-xl border border-white/5 space-y-4">
                <div className="flex justify-between items-center border-b border-white/5 pb-2">
                  <span className="font-bold text-gray-300 flex items-center gap-1.5 uppercase tracking-wider text-[10px]">
                    <Gauge className="w-3.5 h-3.5 text-orange-400" /> Gestão de Pneus
                  </span>
                  <button
                    type="button"
                    onClick={() => setIsTiresModalOpen(true)}
                    className="px-2.5 py-1 bg-orange-600/20 hover:bg-orange-600/30 border border-orange-500/30 text-orange-300 rounded-lg text-[10px] font-bold flex items-center gap-1 transition-all cursor-pointer shadow-xs"
                    title="Abrir mapa visual do chassi e rodízio"
                  >
                    <CircleDot className="w-3 h-3 text-orange-400" />
                    <span>Mapa Visual & Rodízio</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-3">
                    <h4 className="text-[10px] font-bold text-gray-400 uppercase">Eixo Dianteiro</h4>
                    <div className="space-y-2">
                      {['Frontal Esquerdo', 'Frontal Direito'].map(pos => {
                        const tire = (vehicle.tires || []).find(t => t.position === pos);
                        return (
                          <div 
                            key={pos} 
                            onClick={() => handleOpenEditTire(pos as TireState['position'])}
                            className="p-2.5 bg-black/40 hover:bg-white/[0.04] border border-white/5 hover:border-white/10 rounded-lg flex justify-between items-center cursor-pointer transition-all group"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <p className="text-[10px] font-bold text-white group-hover:text-blue-300 transition-colors">{pos}</p>
                                {tire && (() => {
                                  const status = getTireStatus(tire);
                                  return (
                                    <span className={`text-[8px] font-bold px-1.5 py-0.2 rounded border ${status.categorySpec.badgeClass}`}>
                                      {status.categorySpec.shortLabel}
                                    </span>
                                  );
                                })()}
                              </div>
                              <p className="text-[9px] text-gray-500 truncate">
                                {tire
                                  ? (() => {
                                      const status = getTireStatus(tire);
                                      return `${tire.brand}${tire.model ? ` • ${tire.model}` : ''} • ${status.drivenKm.toLocaleString('pt-BR')}/${status.expectedLifeKm.toLocaleString('pt-BR')} km`;
                                    })()
                                  : 'Não registrado (toque para configurar)'}
                              </p>
                            </div>
                            <div className="flex items-center gap-2">
                              {tire && (() => {
                                const status = getTireStatus(tire);
                                return (
                                  <div className="flex items-center gap-1.5">
                                    {status.needsReplacement ? (
                                      <span className="text-[8px] bg-rose-500/20 text-rose-300 px-1 rounded border border-rose-500/30 font-bold">
                                        TROCAR
                                      </span>
                                    ) : status.needsRotation ? (
                                      <span className="text-[8px] bg-amber-500/20 text-amber-300 px-1 rounded border border-amber-500/20 font-bold animate-pulse">
                                        RODÍZIO
                                      </span>
                                    ) : null}
                                    <div className={`w-2 h-2 rounded-full ${status.needsReplacement ? 'bg-rose-500' : status.isWarning || status.needsRotation ? 'bg-amber-500' : 'bg-emerald-500'}`} />
                                  </div>
                                );
                              })()}
                              <button 
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleOpenEditTire(pos as TireState['position']);
                                }}
                                className="p-1.5 bg-white/5 hover:bg-blue-600/20 rounded-md transition-colors cursor-pointer text-blue-400"
                                title="Editar pneu"
                              >
                                <Edit3 className="w-3 h-3 text-blue-400" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-3">
                    <h4 className="text-[10px] font-bold text-gray-400 uppercase">Eixo Traseiro & Estepe</h4>
                    <div className="space-y-2">
                      {['Traseiro Esquerdo', 'Traseiro Direito', 'Estepe'].map(pos => {
                        const tire = (vehicle.tires || []).find(t => t.position === pos);
                        return (
                          <div 
                            key={pos} 
                            onClick={() => handleOpenEditTire(pos as TireState['position'])}
                            className="p-2.5 bg-black/40 hover:bg-white/[0.04] border border-white/5 hover:border-white/10 rounded-lg flex justify-between items-center cursor-pointer transition-all group"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <p className="text-[10px] font-bold text-white group-hover:text-blue-300 transition-colors">{pos}</p>
                                {tire && (() => {
                                  const status = getTireStatus(tire);
                                  return (
                                    <span className={`text-[8px] font-bold px-1.5 py-0.2 rounded border ${status.categorySpec.badgeClass}`}>
                                      {status.categorySpec.shortLabel}
                                    </span>
                                  );
                                })()}
                              </div>
                              <p className="text-[9px] text-gray-500 truncate">
                                {tire
                                  ? (() => {
                                      const status = getTireStatus(tire);
                                      return `${tire.brand}${tire.model ? ` • ${tire.model}` : ''} • ${status.drivenKm.toLocaleString('pt-BR')}/${status.expectedLifeKm.toLocaleString('pt-BR')} km`;
                                    })()
                                  : 'Não registrado (toque para configurar)'}
                              </p>
                            </div>
                            <div className="flex items-center gap-2">
                              {tire && (() => {
                                const status = getTireStatus(tire);
                                return (
                                  <div className="flex items-center gap-1.5">
                                    {status.needsReplacement ? (
                                      <span className="text-[8px] bg-rose-500/20 text-rose-300 px-1 rounded border border-rose-500/30 font-bold">
                                        TROCAR
                                      </span>
                                    ) : status.needsRotation ? (
                                      <span className="text-[8px] bg-amber-500/20 text-amber-300 px-1 rounded border border-amber-500/20 font-bold animate-pulse">
                                        RODÍZIO
                                      </span>
                                    ) : null}
                                    <div className={`w-2 h-2 rounded-full ${status.needsReplacement ? 'bg-rose-500' : status.isWarning || status.needsRotation ? 'bg-amber-500' : 'bg-emerald-500'}`} />
                                  </div>
                                );
                              })()}
                              <button 
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleOpenEditTire(pos as TireState['position']);
                                }}
                                className="p-1.5 bg-white/5 hover:bg-blue-600/20 rounded-md transition-colors cursor-pointer text-blue-400"
                                title="Editar pneu"
                              >
                                <Edit3 className="w-3 h-3 text-blue-400" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Realizar Rodízio & Lembretes de Troca (Push Ativo) */}
                <div className="p-3.5 bg-black/40 border border-orange-500/25 rounded-xl space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-white/10">
                    <div>
                      <h4 className="text-[11px] font-bold text-orange-300 uppercase tracking-wider flex items-center gap-1.5">
                        <RotateCw className="w-3.5 h-3.5 text-orange-400" />
                        <span>Realizar Rodízio & Lembretes de Troca</span>
                      </h4>
                      <p className="text-[10px] text-gray-400">
                        Econômico: 25–40 mil km • Intermediário: 35–50 mil km • Premium: 50–70 mil km
                      </p>
                    </div>
                    <label className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/5 border border-white/10 text-[10px] font-bold cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={tirePushEnabled}
                        onChange={(e) => setTirePushEnabled(e.target.checked)}
                        className="w-3.5 h-3.5 rounded accent-orange-500 cursor-pointer"
                      />
                      <Bell className={`w-3 h-3 ${tirePushEnabled ? 'text-emerald-400' : 'text-gray-500'}`} />
                      <span className={tirePushEnabled ? 'text-emerald-300' : 'text-gray-400'}>
                        {tirePushEnabled ? 'Push Ativo' : 'Push Pausado'}
                      </span>
                    </label>
                  </div>

                  {/* Status summary alerts */}
                  {(() => {
                    const rotSt = getVehicleTireRotationStatus({
                      ...vehicle,
                      tireRotationIntervalKm: Number(tireRotIntervalKm) || 10000,
                      tireRotationLastKm: tireRotLastKm === '' ? vehicle.tireRotationLastKm : Number(tireRotLastKm),
                      tireRotationNextKm: tireRotNextKm === '' ? undefined : Number(tireRotNextKm),
                      tireRotationNextDate: tireRotNextDate || undefined,
                    });
                    const repSm = getVehicleTireReplacementSummary({
                      ...vehicle,
                      tireReplacementReminderDate: tireReplaceReminderDate || undefined,
                    });
                    return (
                      <div className="flex flex-wrap gap-2 text-[10px]">
                        <span className={`px-2 py-1 rounded-lg border font-semibold ${
                          rotSt.needsRotation
                            ? 'bg-rose-500/15 border-rose-500/30 text-rose-300'
                            : rotSt.isNearRotation
                            ? 'bg-amber-500/15 border-amber-500/30 text-amber-300'
                            : 'bg-white/5 border-white/10 text-gray-300'
                        }`}>
                          {rotSt.kmRemaining !== null
                            ? rotSt.kmRemaining <= 0
                              ? `Rodízio vencido há ${Math.abs(rotSt.kmRemaining).toLocaleString('pt-BR')} km`
                              : `Próximo rodízio em ${rotSt.kmRemaining.toLocaleString('pt-BR')} km`
                            : 'Defina o KM do último rodízio'}
                        </span>
                        {(repSm.needsReplacement || repSm.isNearReplacement) && (
                          <span className={`px-2 py-1 rounded-lg border font-semibold ${
                            repSm.needsReplacement
                              ? 'bg-rose-500/15 border-rose-500/30 text-rose-300'
                              : 'bg-amber-500/15 border-amber-500/30 text-amber-300'
                          }`}>
                            {repSm.replaceCount > 0
                              ? `${repSm.replaceCount} pneu(s) para troca`
                              : repSm.warningCount > 0
                              ? `${repSm.warningCount} pneu(s) em atenção`
                              : 'Lembrete de troca próximo/hoje'}
                          </span>
                        )}
                      </div>
                    );
                  })()}

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    <div>
                      <label className="text-[9px] font-bold text-gray-400 uppercase block mb-1">
                        KM Último Rodízio
                      </label>
                      <input
                        type="number"
                        value={tireRotLastKm}
                        onChange={(e) => {
                          const val = e.target.value === '' ? '' : Number(e.target.value);
                          setTireRotLastKm(val);
                          if (val !== '') {
                            setTireRotNextKm(Number(val) + (Number(tireRotIntervalKm) || 10000));
                          }
                        }}
                        placeholder={String(vehicle.currentKm || 0)}
                        className="w-full text-xs bg-black border border-white/15 rounded-lg px-2.5 py-1.5 text-white font-mono focus:outline-hidden focus:border-orange-500"
                      />
                    </div>
                    <div>
                      <label className="text-[9px] font-bold text-gray-400 uppercase block mb-1">
                        Data Último Rodízio
                      </label>
                      <input
                        type="date"
                        value={tireRotLastDate}
                        onChange={(e) => setTireRotLastDate(e.target.value)}
                        className="w-full text-xs bg-black border border-white/15 rounded-lg px-2.5 py-1.5 text-white font-mono focus:outline-hidden focus:border-orange-500 scheme-dark"
                      />
                    </div>
                    <div>
                      <label className="text-[9px] font-bold text-gray-400 uppercase block mb-1">
                        Intervalo Rodízio (KM)
                      </label>
                      <input
                        type="number"
                        value={tireRotIntervalKm}
                        onChange={(e) => {
                          const interval = Number(e.target.value) || 10000;
                          setTireRotIntervalKm(interval);
                          if (tireRotLastKm !== '') {
                            setTireRotNextKm(Number(tireRotLastKm) + interval);
                          }
                        }}
                        placeholder="10000"
                        className="w-full text-xs bg-black border border-white/15 rounded-lg px-2.5 py-1.5 text-white font-mono focus:outline-hidden focus:border-orange-500"
                      />
                    </div>
                    <div>
                      <label className="text-[9px] font-bold text-orange-300 uppercase block mb-1">
                        Próximo Rodízio (KM)
                      </label>
                      <input
                        type="number"
                        value={tireRotNextKm}
                        onChange={(e) => setTireRotNextKm(e.target.value === '' ? '' : Number(e.target.value))}
                        placeholder="Ex: 60000"
                        className="w-full text-xs bg-black border border-orange-500/30 rounded-lg px-2.5 py-1.5 text-white font-mono focus:outline-hidden focus:border-orange-400"
                      />
                    </div>
                    <div>
                      <label className="text-[9px] font-bold text-orange-300 uppercase block mb-1">
                        Lembrete Rodízio (Data Push)
                      </label>
                      <input
                        type="date"
                        value={tireRotNextDate}
                        onChange={(e) => setTireRotNextDate(e.target.value)}
                        className="w-full text-xs bg-black border border-orange-500/30 rounded-lg px-2.5 py-1.5 text-white font-mono focus:outline-hidden focus:border-orange-400 scheme-dark"
                      />
                    </div>
                    <div>
                      <label className="text-[9px] font-bold text-amber-300 uppercase block mb-1">
                        Lembrete Troca Pneus (Data Push)
                      </label>
                      <input
                        type="date"
                        value={tireReplaceReminderDate}
                        onChange={(e) => setTireReplaceReminderDate(e.target.value)}
                        className="w-full text-xs bg-black border border-amber-500/30 rounded-lg px-2.5 py-1.5 text-white font-mono focus:outline-hidden focus:border-amber-400 scheme-dark"
                      />
                    </div>
                  </div>

                  {tireRotSavedMsg && (
                    <div className="px-2.5 py-1.5 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-[10px] font-bold">
                      {tireRotSavedMsg}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={handlePerformTireRotationNow}
                      className="px-3 py-1.5 bg-orange-600/20 hover:bg-orange-600/35 border border-orange-500/40 text-orange-300 rounded-lg text-[10px] font-bold flex items-center gap-1.5 transition-all cursor-pointer"
                      title="Alternar pneus dianteiros/traseiros e registrar rodízio no KM atual"
                    >
                      <RotateCw className="w-3.5 h-3.5" />
                      <span>Realizar Rodízio Agora ({(vehicle.currentKm || 0).toLocaleString('pt-BR')} km)</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleSaveTireRotationAndReminders}
                      className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-[10px] font-bold flex items-center gap-1.5 transition-all cursor-pointer shadow-xs"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Salvar Rodízio & Lembretes</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 7: Sinistros */}
          {activeTab === 'sinistros' && (
            <div className="space-y-4 animate-in fade-in duration-150">
              <div className="bg-white/[0.02] p-4 rounded-xl border border-white/5 space-y-4">
                <div className="flex justify-between items-center border-b border-white/5 pb-2">
                  <span className="font-bold text-gray-300 flex items-center gap-1.5 uppercase tracking-wider text-[10px]">
                    <AlertTriangle className="w-3.5 h-3.5 text-rose-400" /> Registro de Sinistros
                  </span>
                  <button 
                    onClick={() => onOpenLogForm?.('sinistro', vehicle.id)}
                    className="flex items-center gap-1 text-[10px] bg-rose-500/20 text-rose-300 hover:bg-rose-500/30 px-2.5 py-1 rounded-md border border-rose-500/30 font-bold transition-all cursor-pointer"
                  >
                    <Plus className="w-3 h-3" /> Novo Sinistro
                  </button>
                </div>

                <div className="space-y-3">
                  {sinistroLogs.length === 0 ? (
                    <div className="text-center py-8 bg-black/20 rounded-lg border border-dashed border-white/5">
                      <AlertTriangle className="w-8 h-8 text-gray-700 mx-auto mb-2" />
                      <p className="text-xs text-gray-500">Nenhum sinistro registrado para este veículo.</p>
                    </div>
                  ) : (
                    sinistroLogs.map(log => (
                      <div key={log.id} className="p-3 bg-black/40 border border-white/5 rounded-xl space-y-2 group relative">
                        <div className="flex justify-between items-start">
                          <div>
                            <span className="text-[10px] font-mono text-gray-500">{new Date(log.date + 'T12:00:00').toLocaleDateString('pt-BR')}</span>
                            <h5 className="text-xs font-bold text-white mt-0.5">{log.description}</h5>
                            {log.location && (
                              <p className="text-[10px] text-gray-400 flex items-center gap-1 mt-0.5">
                                <Smartphone className="w-3 h-3" /> {log.location}
                              </p>
                            )}
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-bold text-rose-400 font-mono">{formatBRL(log.repairCost)}</span>
                            <button 
                              onClick={() => {
                                if (onShowDeleteConfirm) {
                                  onShowDeleteConfirm("Excluir Sinistro?", `Deseja realmente excluir este registro de sinistro?`, () => onDeleteSinistro?.(log.id));
                                } else if (window.confirm("Deseja realmente excluir este sinistro?")) {
                                  onDeleteSinistro?.(log.id);
                                }
                              }}
                              className="p-1.5 text-gray-600 hover:text-rose-400 opacity-0 group-hover:opacity-100 transition-all"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                        
                        {log.photos && log.photos.length > 0 && (
                          <div className="flex gap-1.5 overflow-x-auto py-1 scrollbar-hide">
                            {log.photos.map((ph, idx) => (
                              <img 
                                key={idx} 
                                src={ph} 
                                alt="sinistro" 
                                className="w-14 h-14 rounded-md object-cover border border-white/10 hover:border-white/30 cursor-pointer"
                                onClick={() => setPreviewEnlargedPhoto({ photos: log.photos, index: idx, title: `Sinistro - ${log.date}` })}
                              />
                            ))}
                          </div>
                        )}

                        {log.boUrl && (
                          <a 
                            href={log.boUrl} 
                            target="_blank" 
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 text-[10px] text-blue-400 hover:underline font-semibold"
                          >
                            <FileText className="w-3 h-3" /> Ver Boletim de Ocorrência
                          </a>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 8: Multas */}
          {activeTab === 'multas' && (
            <div className="space-y-4 animate-in fade-in duration-150">
              <div className="bg-white/[0.02] p-4 rounded-xl border border-white/5 space-y-4">
                <div className="flex justify-between items-center border-b border-white/5 pb-2">
                  <span className="font-bold text-gray-300 flex items-center gap-1.5 uppercase tracking-wider text-[10px]">
                    <AlertOctagon className="w-3.5 h-3.5 text-rose-400" /> Central de Multas & Infrações
                  </span>
                  <button 
                    type="button"
                    onClick={() => setIsFinesModalOpen(true)}
                    className="flex items-center gap-1 text-[10px] bg-rose-500/20 text-rose-300 hover:bg-rose-500/30 px-2.5 py-1 rounded-md border border-rose-500/30 font-bold transition-all cursor-pointer"
                  >
                    <Plus className="w-3 h-3" /> Gerenciar / Lançar Multa
                  </button>
                </div>

                <div className="space-y-3">
                  {(vehicle.fines || []).length === 0 ? (
                    <div className="text-center py-8 bg-black/20 rounded-lg border border-dashed border-white/5">
                      <AlertOctagon className="w-8 h-8 text-gray-700 mx-auto mb-2" />
                      <p className="text-xs text-gray-500">Nenhuma multa registrada para este veículo.</p>
                    </div>
                  ) : (
                    (vehicle.fines || []).map(fine => {
                      const adminFee = getFineAdminFee(fine);
                      const extraAdmin = fine.extraAdminFineAmount || 0;
                      const fineTotal = getFineTotal(fine);
                      return (
                      <div key={fine.id} className="p-3 bg-black/40 border border-white/5 rounded-xl space-y-2 group relative">
                        <div className="flex justify-between items-start gap-2">
                          <div>
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-[10px] font-mono text-gray-400">{fine.dataHora}</span>
                              {fine.applyAdminFee && (
                                <span className="text-[9px] px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30 font-bold">
                                  +Taxa Adm {fine.adminFeePct ?? 20}%
                                </span>
                              )}
                              {extraAdmin > 0 && (
                                <span className="text-[9px] px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-300 border border-rose-500/30 font-bold">
                                  +Multa Adm Contratual
                                </span>
                              )}
                            </div>
                            <h5 className="text-xs font-bold text-white mt-1">{fine.descricao}</h5>
                            <p className="text-[10px] text-gray-400">
                              Motorista: <strong>{fine.driverName || vehicle.driver || 'Não informado'}</strong> • Status: <span className="text-amber-400 font-bold">{fine.status}</span>
                            </p>
                            {(adminFee > 0 || extraAdmin > 0) && (
                              <p className="text-[9px] text-amber-300/90 mt-0.5 font-mono">
                                Nominal R$ {(fine.valor || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                                {adminFee > 0 ? ` + Taxa Adm R$ ${adminFee.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}` : ''}
                                {extraAdmin > 0 ? ` + Multa Adm R$ ${extraAdmin.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}${fine.extraAdminFineReason ? ` (${fine.extraAdminFineReason})` : ''}` : ''}
                              </p>
                            )}
                          </div>
                          <div className="text-right shrink-0">
                            <span className="text-xs font-bold text-rose-400 font-mono">
                              R$ {fineTotal.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                            </span>
                            <span className="block text-[9px] text-amber-400 font-bold">
                              {fine.gravidade || 'Média'} ({fine.pontos || 4} pts)
                            </span>
                          </div>
                        </div>
                      </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    )}

      {/* Document Preview Modal */}
      {previewDoc && (
        <div 
          className="fixed inset-0 bg-black/95 backdrop-blur-xs flex items-center justify-center z-50 p-0 sm:p-4" 
          onClick={() => setPreviewDoc(null)}
        >
          <div 
            className="bg-[#0f0f0f] border border-white/10 sm:rounded-2xl w-full h-full sm:h-auto sm:max-w-4xl sm:max-h-[92vh] overflow-hidden flex flex-col shadow-2xl animate-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="p-4 border-b border-white/10 flex justify-between items-center bg-[#141414]">
              <div className="flex items-center gap-2">
                <div className="p-2 bg-blue-500/10 text-blue-400 rounded-xl">
                  <FileText className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-xs font-bold text-white truncate max-w-[200px] sm:max-w-md">{previewDoc.name}</h2>
                  <p className="text-[10px] text-gray-400">{previewDoc.category} • Adicionado em {previewDoc.uploadDate}</p>
                </div>
              </div>
              <button
                onClick={() => setPreviewDoc(null)}
                className="text-gray-400 hover:text-white p-1.5 rounded-lg hover:bg-white/5 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Content Preview Body */}
            <div className="overflow-y-auto flex-1 bg-black/60 flex items-center justify-center p-2 sm:p-4 min-h-[300px]">
              {previewDoc.contentUrl ? (
                previewDoc.contentUrl.startsWith('data:application/pdf') || previewDoc.fileType === 'pdf' || previewDoc.name.toLowerCase().endsWith('.pdf') ? (
                  <div className="w-full h-[82vh]">
                    <PdfViewer 
                      pdfDataUrl={previewDoc.contentUrl} 
                      fileName={previewDoc.name} 
                    />
                  </div>
                ) : previewDoc.contentUrl.startsWith('data:image/') || previewDoc.fileType === 'image' || previewDoc.name.toLowerCase().endsWith('.png') || previewDoc.name.toLowerCase().endsWith('.jpg') || previewDoc.name.toLowerCase().endsWith('.jpeg') ? (
                  <img 
                    src={previewDoc.contentUrl} 
                    alt={previewDoc.name} 
                    referrerPolicy="no-referrer"
                    className="w-full h-full max-h-[82vh] object-contain rounded-lg border border-white/5 shadow-lg"
                  />
                ) : previewDoc.contentUrl.startsWith('data:text/') || previewDoc.name.toLowerCase().endsWith('.txt') ? (
                  <pre className="text-xs text-gray-300 font-mono p-4 bg-zinc-900 border border-white/5 rounded-xl w-full whitespace-pre-wrap select-all max-h-[50vh] overflow-y-auto m-4">
                    {(() => {
                      try {
                        if (previewDoc.contentUrl.includes('base64,')) {
                          const base64 = previewDoc.contentUrl.split('base64,')[1];
                          return decodeURIComponent(escape(window.atob(base64)));
                        }
                        return 'Texto do documento disponível.';
                      } catch (err) {
                        try {
                          return window.atob(previewDoc.contentUrl.split('base64,')[1]);
                        } catch (e) {
                          return 'Conteúdo legível.';
                        }
                      }
                    })()}
                  </pre>
                ) : (
                  <div className="text-center space-y-4">
                    <FileText className="w-16 h-16 mx-auto text-blue-500 animate-pulse" />
                    <div className="space-y-1">
                      <p className="text-sm font-bold text-white">Visualização Pronta</p>
                      <p className="text-xs text-gray-400">Este é um documento do tipo {previewDoc.category || 'PDF/Arquivo'}.</p>
                    </div>
                    <div className="flex gap-2 justify-center">
                      <button
                        onClick={() => handleDownloadDoc(previewDoc)}
                        className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors"
                      >
                        <Download className="w-4 h-4" /> Baixar Documento
                      </button>
                      <button
                        type="button"
                        onClick={() => openFileExternal(previewDoc.contentUrl || '', previewDoc.name)}
                        className="px-4 py-2 bg-white/5 hover:bg-white/10 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <Share2 className="w-4 h-4" /> Abrir em Nova Guia
                      </button>
                    </div>
                  </div>
                )
              ) : (
                <div className="text-center space-y-3">
                  <FileText className="w-12 h-12 mx-auto text-gray-600" />
                  <p className="text-gray-400 text-xs font-semibold">Anexo de demonstração sem URL de visualização física.</p>
                  <button
                    onClick={() => handleDownloadDoc(previewDoc)}
                    className="px-3 py-1.5 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-xs font-bold"
                  >
                    Gerar e Baixar Documento
                  </button>
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="p-3 bg-[#111111] border-t border-white/5 flex flex-wrap justify-between items-center gap-2 text-xs px-4">
              <span className="text-[10px] text-emerald-400 font-mono font-bold">
                {docDownloadFeedback || <span className="text-gray-500 font-normal">{previewDoc.fileSize || '---'}</span>}
              </span>
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={() => handleDownloadDoc(previewDoc)}
                  className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 active:bg-emerald-700 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                  title="Baixar o arquivo diretamente para a pasta Downloads do aparelho"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{docDownloadFeedback ? 'Baixado!' : 'Salvar / Baixar'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleShareDocAttachment(previewDoc)}
                  className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 active:bg-indigo-700 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                  title="Compartilhar o arquivo em anexo (WhatsApp, Drive, etc.)"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span>Compartilhar</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (previewDoc.contentUrl) {
                      if (previewDoc.contentUrl.startsWith('data:image/') || previewDoc.fileType === 'image') {
                        printImage(previewDoc.contentUrl, previewDoc.name);
                      } else {
                        printPdfDataUrl(previewDoc.contentUrl, previewDoc.name);
                      }
                    } else {
                      window.print();
                    }
                  }}
                  className="px-3 py-1.5 bg-blue-600 hover:bg-blue-500 active:bg-blue-700 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                  title="Abrir opções de impressão nativa do celular / impressora"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Imprimir</span>
                </button>
                {previewDoc.category !== 'Contrato' && (
                  <button
                    type="button"
                    onClick={() => handleDeleteDoc(previewDoc.id)}
                    className="px-3 py-1.5 bg-rose-600/20 hover:bg-rose-600 text-rose-300 hover:text-white border border-rose-500/30 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                    title="Excluir documento permanentemente"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Excluir</span>
                  </button>
                )}
                <button
                  onClick={() => setPreviewDoc(null)}
                  className="px-3 py-1.5 bg-white/10 hover:bg-white/15 text-gray-200 hover:text-white rounded-lg font-semibold cursor-pointer"
                >
                  Fechar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal para Ajustar Parcelas (Pagas / Faltam) */}
      {parcelasModalData?.isOpen && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-in fade-in duration-150">
          <div className="bg-neutral-900 border border-amber-500/30 rounded-2xl p-5 max-w-sm w-full space-y-4 shadow-2xl">
            <div className="flex justify-between items-center border-b border-white/10 pb-3">
              <div className="flex items-center gap-2">
                <Layers className="w-4 h-4 text-amber-400" />
                <h3 className="text-sm font-bold text-amber-300">Parcelas - {parcelasModalData.title}</h3>
              </div>
              <button
                onClick={() => setParcelasModalData(null)}
                className="text-gray-400 hover:text-white p-1 rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <p className="text-xs text-gray-400">
                Informe quantas parcelas foram pagas até o momento e qual o total de parcelas.
              </p>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[10px] font-bold text-gray-300 uppercase tracking-wider block mb-1">
                    Parcelas Pagas
                  </label>
                  <input
                    type="number"
                    min="0"
                    placeholder="Ex: 1"
                    value={parcelasModalData.pagas === 0 ? '' : parcelasModalData.pagas}
                    onChange={(e) => {
                      const val = e.target.value;
                      setParcelasModalData({
                        ...parcelasModalData,
                        pagas: val === '' ? '' : Math.max(0, parseInt(val, 10) || 0),
                      });
                    }}
                    onFocus={(e) => e.target.select()}
                    onClick={(e) => (e.target as HTMLInputElement).select()}
                    className="w-full text-xs bg-black border border-white/20 rounded-lg px-3 py-2 text-white font-mono focus:outline-hidden focus:border-amber-500"
                    autoFocus
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-gray-300 uppercase tracking-wider block mb-1">
                    Total de Parcelas
                  </label>
                  <input
                    type="number"
                    min="1"
                    placeholder="Ex: 12"
                    value={parcelasModalData.totais}
                    onChange={(e) => {
                      const val = e.target.value;
                      setParcelasModalData({
                        ...parcelasModalData,
                        totais: val === '' ? '' : Math.max(0, parseInt(val, 10) || 0),
                      });
                    }}
                    onFocus={(e) => e.target.select()}
                    onClick={(e) => (e.target as HTMLInputElement).select()}
                    className="w-full text-xs bg-black border border-white/20 rounded-lg px-3 py-2 text-white font-mono focus:outline-hidden focus:border-amber-500"
                  />
                </div>
              </div>

              {(parcelasModalData.totais !== '' && Number(parcelasModalData.totais) > 0) && (
                <div className="p-2.5 bg-amber-500/10 border border-amber-500/20 rounded-xl flex justify-between items-center text-xs text-amber-300 font-mono">
                  <span>Resumo:</span>
                  <div className="font-bold flex items-center gap-2">
                    <span className="text-emerald-400">Pagas: {parcelasModalData.pagas === '' ? 0 : parcelasModalData.pagas}</span>
                    <span className="text-white/20">|</span>
                    <span className="text-rose-400">Faltam: {Math.max(0, Number(parcelasModalData.totais) - (parcelasModalData.pagas === '' ? 0 : Number(parcelasModalData.pagas)))}</span>
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-white/10">
              <button
                type="button"
                onClick={handleRemoveParcelasModal}
                className="text-xs text-rose-400 hover:text-rose-300 hover:underline cursor-pointer"
              >
                Remover Parcelas
              </button>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setParcelasModalData(null)}
                  className="px-3 py-1.5 text-xs text-gray-400 hover:text-white cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={handleSaveParcelasModal}
                  className="px-4 py-1.5 bg-amber-600 hover:bg-amber-500 text-white font-bold text-xs rounded-lg shadow-md cursor-pointer transition-all"
                >
                  Salvar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      {/* Enlarged Photo Modal with Swipe / Arrows */}
      {previewEnlargedPhoto && (
        <div 
          className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-4 bg-black/95 backdrop-blur-md animate-in fade-in duration-200 select-none"
          onClick={() => setPreviewEnlargedPhoto(null)}
        >
          <div 
            className="relative max-w-3xl w-full max-h-[92vh] flex flex-col items-center justify-center p-3 sm:p-4 bg-zinc-950 rounded-2xl border border-white/20 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-full flex items-center justify-between pb-2.5 mb-2 border-b border-white/10 text-white">
              <span className="font-bold text-sm tracking-wide text-emerald-400">
                {previewEnlargedPhoto.title || 'Foto'} ({previewEnlargedPhoto.index + 1} de {previewEnlargedPhoto.photos.length})
              </span>
              <button
                type="button"
                onClick={() => setPreviewEnlargedPhoto(null)}
                className="p-2 bg-white/10 hover:bg-white/20 text-white rounded-full transition-colors cursor-pointer"
                title="Fechar visualização"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            
            <div 
              className="relative w-full flex items-center justify-center p-2 bg-black rounded-xl overflow-hidden min-h-[300px] max-h-[70vh] touch-pan-y cursor-grab active:cursor-grabbing select-none"
              onTouchStart={handleTouchStart}
              onTouchEnd={handleTouchEnd}
              onMouseDown={handleMouseDown}
              onMouseUp={handleMouseUp}
            >
              {previewEnlargedPhoto.photos.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setPreviewEnlargedPhoto(prev => prev ? { 
                        ...prev, 
                        index: (prev.index - 1 + prev.photos.length) % prev.photos.length,
                        title: `Foto ${((prev.index - 1 + prev.photos.length) % prev.photos.length) + 1} de ${prev.photos.length}`
                      } : null);
                    }}
                    className="absolute left-2 sm:left-4 z-40 w-11 h-11 bg-black/85 hover:bg-emerald-600 active:bg-emerald-700 text-white rounded-full border border-white/30 shadow-2xl flex items-center justify-center text-lg font-bold transition-all cursor-pointer"
                    title="Foto Anterior"
                  >
                    ❮
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setPreviewEnlargedPhoto(prev => prev ? { 
                        ...prev, 
                        index: (prev.index + 1) % prev.photos.length,
                        title: `Foto ${((prev.index + 1) % prev.photos.length) + 1} de ${prev.photos.length}`
                      } : null);
                    }}
                    className="absolute right-2 sm:right-4 z-40 w-11 h-11 bg-black/85 hover:bg-emerald-600 active:bg-emerald-700 text-white rounded-full border border-white/30 shadow-2xl flex items-center justify-center text-lg font-bold transition-all cursor-pointer"
                    title="Próxima Foto"
                  >
                    ❯
                  </button>
                </>
              )}
              <img
                src={previewEnlargedPhoto.photos[previewEnlargedPhoto.index]}
                alt={previewEnlargedPhoto.title}
                className="max-h-[65vh] w-auto max-w-full object-contain rounded-lg select-none pointer-events-none"
                draggable={false}
              />
            </div>

            {/* Pagination dots */}
            {previewEnlargedPhoto.photos.length > 1 && (
              <div className="flex items-center justify-center gap-1.5 mt-2.5 overflow-x-auto max-w-full py-1">
                {previewEnlargedPhoto.photos.map((_, dotIdx) => (
                  <button
                    key={dotIdx}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setPreviewEnlargedPhoto(prev => prev ? { 
                        ...prev, 
                        index: dotIdx,
                        title: `Foto ${dotIdx + 1} de ${prev.photos.length}`
                      } : null);
                    }}
                    className={`h-2 rounded-full transition-all cursor-pointer ${
                      dotIdx === previewEnlargedPhoto.index 
                        ? 'w-6 bg-emerald-400' 
                        : 'w-2 bg-white/20 hover:bg-white/40'
                    }`}
                    title={`Ir para foto ${dotIdx + 1}`}
                  />
                ))}
              </div>
            )}

            <div className="mt-1.5 text-center text-[11px] text-gray-400 font-medium">
              👆 Arraste para o lado ou use as setas ❮ ❯ para navegar entre as fotos
            </div>
          </div>
        </div>
      )}

      {/* Vistoria Comparator Modal */}
      <VistoriaComparatorModal
        isOpen={isComparatorOpen}
        onClose={() => setIsComparatorOpen(false)}
        vehicle={vehicle}
        vistorias={vistorias}
      />

      {/* Vehicle Profitability / DRE Modal */}
      <VehicleProfitabilityModal
        isOpen={isProfitabilityOpen}
        onClose={() => setIsProfitabilityOpen(false)}
        vehicle={liveVehicle}
        finalizedContracts={finalizedContracts}
        maintenanceLogs={maintenanceLogs}
        expenseLogs={vehicleExpenses}
        selectedMonth={selectedMonth}
        selectedYear={selectedYear}
      />

      {/* Tires Management Modal */}
      <TiresManagementModal
        isOpen={isTiresModalOpen}
        onClose={() => setIsTiresModalOpen(false)}
        vehicle={vehicle}
        onUpdateVehicle={onUpdateVehicle}
      />

      {/* Tire Edit Modal */}
      {editingTireModal && (
        <div 
          className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/80 backdrop-blur-xs animate-in fade-in duration-150"
          onClick={() => setEditingTireModal(null)}
        >
          <div 
            className="bg-[#141416] border border-white/15 rounded-2xl w-full max-w-md p-5 space-y-4 shadow-2xl animate-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-orange-500/15 border border-orange-500/30 flex items-center justify-center text-orange-400">
                  <Gauge className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white">
                    Editar Pneu: {editingTireModal.position}
                  </h3>
                  <p className="text-[11px] text-gray-400">
                    {vehicle.brand} {vehicle.model} • {vehicle.plate}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEditingTireModal(null)}
                className="text-gray-400 hover:text-white p-1 rounded-lg hover:bg-white/5 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Form */}
            <form onSubmit={handleSaveTireModal} className="space-y-3.5 max-h-[75vh] overflow-y-auto pr-1">
              {/* Classificação do Pneu */}
              <div>
                <label className="text-[10px] font-bold text-gray-400 uppercase block mb-1.5">
                  Classificação do Pneu (Durabilidade Estimada)
                </label>
                <div className="grid grid-cols-1 gap-1.5">
                  {TIRE_CATEGORY_LIST.map((cat) => {
                    const isSelected = editingTireModal.category === cat.key;
                    return (
                      <button
                        key={cat.key}
                        type="button"
                        onClick={() =>
                          setEditingTireModal({
                            ...editingTireModal,
                            category: cat.key,
                            expectedLifeKm: cat.defaultKm,
                          })
                        }
                        className={`px-3 py-2 rounded-xl border text-left transition-all cursor-pointer flex items-center justify-between ${
                          isSelected
                            ? 'bg-orange-500/20 border-orange-500/50 text-white'
                            : 'bg-black/60 border-white/10 text-gray-400 hover:border-white/25 hover:text-white'
                        }`}
                      >
                        <span className="text-[11px] font-bold">{cat.label}</span>
                        <span className="text-[10px] font-mono text-orange-300">{cat.rangeText}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Quick Brand suggestions */}
              <div>
                <label className="text-[10px] font-bold text-gray-400 uppercase block mb-1">
                  Marca do Pneu
                </label>
                <input
                  type="text"
                  value={editingTireModal.brand}
                  onChange={(e) => setEditingTireModal({ ...editingTireModal, brand: e.target.value })}
                  placeholder="Ex: Pirelli, Goodyear, Michelin, Bridgestone"
                  className="w-full text-xs bg-black/60 border border-white/15 rounded-xl p-2.5 text-white font-medium focus:outline-hidden focus:border-orange-500"
                  required
                  autoFocus
                />
                <div className="flex flex-wrap gap-1.5 mt-1.5">
                  {['Pirelli', 'Goodyear', 'Michelin', 'Bridgestone', 'Continental', 'Firestone'].map((b) => (
                    <button
                      key={b}
                      type="button"
                      onClick={() => setEditingTireModal({ ...editingTireModal, brand: b })}
                      className={`text-[10px] px-2 py-0.5 rounded-md border transition-all cursor-pointer ${
                        editingTireModal.brand.toLowerCase() === b.toLowerCase()
                          ? 'bg-orange-500/20 border-orange-500/40 text-orange-300 font-bold'
                          : 'bg-white/5 border-white/10 text-gray-400 hover:text-white hover:bg-white/10'
                      }`}
                    >
                      {b}
                    </button>
                  ))}
                </div>
              </div>

              {/* Model / Measure */}
              <div>
                <label className="text-[10px] font-bold text-gray-400 uppercase block mb-1">
                  Modelo / Medida (Opcional)
                </label>
                <input
                  type="text"
                  value={editingTireModal.model}
                  onChange={(e) => setEditingTireModal({ ...editingTireModal, model: e.target.value })}
                  placeholder="Ex: 185/65 R15 Cinturato P1"
                  className="w-full text-xs bg-black/60 border border-white/15 rounded-xl p-2.5 text-white font-medium focus:outline-hidden focus:border-orange-500"
                />
              </div>

              {/* KM Instalação & Vida Estimada */}
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-[10px] font-bold text-gray-400 uppercase block">
                      KM Instalação
                    </label>
                    <button
                      type="button"
                      onClick={() => setEditingTireModal({ ...editingTireModal, installedKm: vehicle.currentKm || 0 })}
                      className="text-[9px] text-blue-400 hover:underline cursor-pointer"
                    >
                      Usar KM atual
                    </button>
                  </div>
                  <input
                    type="number"
                    value={editingTireModal.installedKm}
                    onChange={(e) => setEditingTireModal({ ...editingTireModal, installedKm: Number(e.target.value) })}
                    placeholder="0"
                    className="w-full text-xs bg-black/60 border border-white/15 rounded-xl p-2.5 text-white font-mono font-bold focus:outline-hidden focus:border-orange-500"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-gray-400 uppercase block mb-1">
                    Vida Estimada (KM)
                  </label>
                  <input
                    type="number"
                    value={editingTireModal.expectedLifeKm}
                    onChange={(e) => setEditingTireModal({ ...editingTireModal, expectedLifeKm: Number(e.target.value) })}
                    placeholder="45000"
                    className="w-full text-xs bg-black/60 border border-white/15 rounded-xl p-2.5 text-white font-mono font-bold focus:outline-hidden focus:border-orange-500"
                  />
                  <span className="text-[9px] text-gray-500 block mt-0.5">
                    Faixa {TIRE_CATEGORIES[editingTireModal.category].shortLabel}: {TIRE_CATEGORIES[editingTireModal.category].rangeText}
                  </span>
                </div>
              </div>

              {/* TWI & Data */}
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="text-[10px] font-bold text-gray-400 uppercase block mb-1">
                    Sulco TWI (mm)
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    value={editingTireModal.twiMm}
                    onChange={(e) => setEditingTireModal({ ...editingTireModal, twiMm: e.target.value === '' ? '' : Number(e.target.value) })}
                    placeholder="Ex: 5.5"
                    className="w-full text-xs bg-black/60 border border-white/15 rounded-xl p-2.5 text-white font-mono font-bold focus:outline-hidden focus:border-orange-500"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-gray-400 uppercase block mb-1">
                    Data da Troca / Instalação
                  </label>
                  <input
                    type="date"
                    value={editingTireModal.installedDate}
                    onChange={(e) => setEditingTireModal({ ...editingTireModal, installedDate: e.target.value })}
                    className="w-full text-xs bg-black/60 border border-white/15 rounded-xl p-2.5 text-white font-medium focus:outline-hidden focus:border-orange-500 scheme-dark"
                  />
                </div>
              </div>

              {/* Lembrete de Troca do Pneu (Push) */}
              <div>
                <label className="text-[10px] font-bold text-amber-300 uppercase block mb-1">
                  Lembrete de Troca deste Pneu (Data Push)
                </label>
                <input
                  type="date"
                  value={editingTireModal.replacementReminderDate}
                  onChange={(e) => setEditingTireModal({ ...editingTireModal, replacementReminderDate: e.target.value })}
                  className="w-full text-xs bg-black/60 border border-amber-500/30 rounded-xl p-2.5 text-white font-medium focus:outline-hidden focus:border-amber-400 scheme-dark"
                />
              </div>

              {/* Actions */}
              <div className="flex items-center justify-end gap-2 pt-3 border-t border-white/10">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingTireModal(null)}
                    className="px-3.5 py-2 bg-white/5 hover:bg-white/10 text-gray-300 hover:text-white rounded-xl text-xs font-semibold transition-colors cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 bg-orange-600 hover:bg-orange-500 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors shadow-lg shadow-orange-900/20 cursor-pointer"
                  >
                    <Check className="w-4 h-4" />
                    <span>Salvar Pneu</span>
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Fines Management Modal */}
      <FinesManagementModal
        isOpen={isFinesModalOpen}
        onClose={() => setIsFinesModalOpen(false)}
        vehicle={vehicle}
        onUpdateVehicle={onUpdateVehicle}
      />

      {/* Double Confirmation Modal for Document Deletion */}
      <ConfirmDeleteModal
        isOpen={!!docPendingDelete}
        title="Excluir Documento? (1/2)"
        description={`Deseja excluir o documento "${docPendingDelete?.name}" (${docPendingDelete?.category}) do veículo ${vehicle.brand} ${vehicle.model} (${vehicle.plate})?`}
        warningNote="Na próxima etapa será solicitada uma segunda confirmação antes de apagar o arquivo."
        requireDoubleConfirmation={true}
        secondTitle="Confirmação Final de Exclusão (2/2)"
        secondDescription={`Tem certeza absoluta que deseja apagar permanentemente o documento "${docPendingDelete?.name}"? Esta ação não pode ser desfeita.`}
        secondConfirmButtonText="Sim, Excluir Definitivamente"
        onConfirm={handleConfirmDeleteDoc}
        onCancel={() => setDocPendingDelete(null)}
      />

      {/* Pop-up Modal for Contract Deletion Restriction */}
      {contractDeleteBlockModal && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-black/80 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="bg-[#141414] border border-white/15 rounded-2xl w-full max-w-md p-5 space-y-4 shadow-2xl animate-in zoom-in-95 duration-150">
            <div className="flex items-start justify-between gap-3 border-b border-white/10 pb-3">
              <div className="flex items-center gap-2.5">
                <div className={`p-2 rounded-xl border ${contractDeleteBlockModal.type === 'generated' ? 'bg-amber-500/15 text-amber-400 border-amber-500/30' : 'bg-rose-500/15 text-rose-400 border-rose-500/30'}`}>
                  <FileText className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white">
                    {contractDeleteBlockModal.type === 'generated'
                      ? 'Envie o Contrato Assinado Primeiro'
                      : 'Exclusão Não Permitida'}
                  </h3>
                  <p className="text-[11px] text-gray-400 truncate max-w-[240px]">
                    {contractDeleteBlockModal.docName}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setContractDeleteBlockModal(null)}
                className="text-gray-400 hover:text-white p-1 rounded-lg hover:bg-white/5 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="text-xs text-gray-300 leading-relaxed space-y-2">
              {contractDeleteBlockModal.type === 'generated' ? (
                <p>
                  Este contrato foi apenas gerado pelo sistema. Para excluí-lo, por favor <strong>faça primeiro o upload do documento assinado</strong> no veículo. Assim que o contrato assinado for anexado, você poderá excluir este rascunho gerado.
                </p>
              ) : (
                <p>
                  Este documento já foi assinado e enviado por upload. <strong>O veículo não pode ficar sem documento de contrato vinculado.</strong> Para substituí-lo, anexe o novo contrato primeiro antes de excluir este.
                </p>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-white/10">
              <button
                type="button"
                onClick={() => setContractDeleteBlockModal(null)}
                className="px-3.5 py-2 bg-white/5 hover:bg-white/10 text-gray-300 hover:text-white rounded-xl text-xs font-semibold transition-colors cursor-pointer"
              >
                Fechar
              </button>
              {contractDeleteBlockModal.type === 'generated' && (
                <button
                  type="button"
                  onClick={() => {
                    setContractDeleteBlockModal(null);
                    setIsDocExpanded(true);
                    setNewDocCategory('Contrato');
                    setShowAddDoc(true);
                  }}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors shadow-md shadow-blue-500/20 cursor-pointer"
                >
                  <UploadCloud className="w-4 h-4" />
                  <span>Fazer Upload do Assinado</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      <PaymentDateConfirmModal
        isOpen={Boolean(paymentConfirmModal)}
        title={paymentConfirmModal?.title || 'Confirmar Pagamento'}
        subtitle={`${vehicle.brand} ${vehicle.model} (${vehicle.plate})${vehicle.driver ? ` • ${vehicle.driver}` : ''}`}
        amount={paymentConfirmModal?.amount}
        initialDate={paymentConfirmModal?.initialDate}
        dueDate={paymentConfirmModal?.dueDate}
        onConfirm={handleConfirmPaymentWithDate}
        onClose={() => setPaymentConfirmModal(null)}
      />
    </div>
  );
};
