import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Vehicle, FuelLog, MaintenanceLog, ExpenseLog, AgendaContact, Vistoria, VehicleDocument, FinalizedContract, SinistroLog, LateContractDebit, CustomReminder, TireState, isWeeklyPaymentPaid, getFineAdminFee, getFineTotal } from './types';
import { decodeVistoriaParams } from './utils/vistoriaUrl';
import { 
  INITIAL_VEHICLES, 
  INITIAL_FUEL_LOGS, 
  INITIAL_MAINTENANCE_LOGS, 
  INITIAL_EXPENSE_LOGS,
  INITIAL_VISTORIAS
} from './mockData';
import { db, isPreview, isCloudConnectionAllowed, isCloudConnectionProhibited, assertCloudConnectionAllowed } from './firebase';
import { doc, getDoc, setDoc, deleteDoc, onSnapshot, collection } from 'firebase/firestore';
import { Capacitor, registerPlugin } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
const Filesystem = registerPlugin<any>('Filesystem');
const Share = registerPlugin<any>('Share');
const Directory = { Cache: 'CACHE', Documents: 'DOCUMENTS', Data: 'DATA' };
const Encoding = { UTF8: 'utf8' };

// Component Imports
import { DashboardStats } from './components/DashboardStats';
import { VehicleCard } from './components/VehicleCard';
import { LogForms } from './components/LogForms';
import { HistoryLogs } from './components/HistoryLogs';
import { VisualCharts } from './components/VisualCharts';
import { ReportsAndHistoryModal } from './components/ReportsAndHistoryModal';
import { AgendaModal } from './components/AgendaModal';
import { DocumentUploadModal } from './components/DocumentUploadModal';
import { DriverVistoriaForm } from './components/DriverVistoriaForm';
import { DriverPortalView } from './components/DriverPortalView';
import { HelpModal } from './components/HelpModal';
import { DashboardCalendar } from './components/DashboardCalendar';
import { FinalizedContractsModal } from './components/FinalizedContractsModal';
import { HeaderActionsMenu } from './components/HeaderActionsMenu';
import { syncVehicleFipe } from './utils/fipeService';
import { SettingsModal } from './components/SettingsModal';
import { NotificationCenterModal } from './components/NotificationCenterModal';
import { ChecklistConfigModal } from './components/ChecklistConfigModal';
import { RentalContractModal } from './components/RentalContractModal';
import { ConfirmDeleteModal } from './components/ConfirmDeleteModal';
import { ConfirmFinalizeContractModal, CaucaoSettlementData } from './components/ConfirmFinalizeContractModal';
import { AboutAppModal } from './components/AboutAppModal';
import { LogoViewerModal } from './components/LogoViewerModal';
import { GlobalVoiceAssistant } from './components/GlobalVoiceAssistant';
import { BatchOdometerModal } from './components/BatchOdometerModal';
import { InterestCalculatorModal } from './components/InterestCalculatorModal';
import { RegisterDriverModal } from './components/RegisterDriverModal';
import { ContractEditorModal } from './components/ContractEditorModal';
import { generateVehiclePDF, generateVistoriaPDF, generateExecutiveMonthlyPDF, generateTermoEncerramentoPDF, generateTermoQuitacaoPDF } from './utils/pdfGenerator';
import { getSavedContractClauses, saveContractClauses, getFullContractTextTemplate, saveFullContractTextTemplate } from './utils/contractClauses';
import { sendAppNotification, requestNotificationPermission, scheduleVistoriaReminders, cancelVistoriaReminders, VISTORIA_REMINDER_SLOTS, isNotificationEventEnabled, schedule30DayQuitationReminder, cancel30DayQuitationReminder, scheduleCustomReminderNotification, cancelCustomReminderNotification, isLastDayOfMonth, scheduleMonthEndTollNotification, isFirstDayOfMonth, scheduleFirstOfMonthTollNotification, syncFleetScheduledNotifications, checkAndNotifyVehicleTireUpdate, checkDailyFleetTireNotifications, checkDailyDriverBirthdayNotifications } from './utils/notifications';
import { generateMonthlyPaymentsForVehicle, resolveVehiclePaymentDayOfWeek, syncVehiclePaymentsOnCadastroChange } from './utils/paymentSchedule';
import { archivePreviousDriverIfChanged, createDriverHistorySnapshot, getTodayIsoLocal, sanitizeVehicleFinesFromPreviousContracts, doesFineBelongToDriver } from './utils/driverHistory';
import { buildContactFromVehicle, isActiveContractVehicle, syncDriverToDevicePhonebook, upsertContactInList } from './utils/agendaSync';
import { collectDriverBirthdays } from './utils/birthdays';
import { formatBirthdayWhatsAppMessage } from './utils/whatsappTemplates';
import { openWhatsAppUrl } from './utils/whatsapp';
import logoImg from './assets/logo.png';

// Icons
import { 
  Car, 
  Plus, 
  Download, 
  Upload, 
  RefreshCw, 
  TrendingUp, 
  Info,
  Layers,
  Sparkles,
  Users,
  BookOpen,
  Paperclip,
  HelpCircle,
  Calendar,
  ClipboardCheck,
  Send,
  CheckCircle2,
  FolderArchive,
  BarChart3,
  MessageCircle,
  ZoomIn,
  Wrench,
  Fuel,
  Coins,
  Map,
  BellRing,
  Gauge,
  FileDown,
  ChevronLeft,
  ChevronRight,
  Check,
  Clock,
  Trash2,
  Bell
} from 'lucide-react';

function ensureFuturePaymentsForVehicles(vehicles: Vehicle[]): Vehicle[] {
  return vehicles.map(vehicle => {
    let payments = [...(vehicle.weeklyPayments || [])];
    
    // July is Month 6, August is Month 7, September is Month 8 (0-indexed)
    const julyPayments = payments.filter(p => {
      const d = new Date(p.date + 'T12:00:00');
      return d.getMonth() === 6 && d.getFullYear() === 2026;
    });
    
    const augustPayments = payments.filter(p => {
      const d = new Date(p.date + 'T12:00:00');
      return d.getMonth() === 7 && d.getFullYear() === 2026;
    });
    
    // Copy July payments to August (shift by +28 days)
    if (julyPayments.length > 0 && augustPayments.length === 0) {
      const clonedAugust = julyPayments.map((p, index) => {
        const originalDate = new Date(p.date + 'T12:00:00');
        const targetDate = new Date(originalDate.getTime() + 28 * 24 * 60 * 60 * 1000);
        const dateStr = targetDate.toISOString().split('T')[0];
        return {
          id: `cloned-aug-${index}-${Date.now()}`,
          date: dateStr,
          amount: p.amount
        };
      });
      payments = [...payments, ...clonedAugust];
    }
    
    // Re-evaluate August payments
    const updatedAugustPayments = payments.filter(p => {
      const d = new Date(p.date + 'T12:00:00');
      return d.getMonth() === 7 && d.getFullYear() === 2026;
    });
    
    const septemberPayments = payments.filter(p => {
      const d = new Date(p.date + 'T12:00:00');
      return d.getMonth() === 8 && d.getFullYear() === 2026;
    });
    
    // Copy August payments to September (shift by +35 days to align Sundays properly)
    if (updatedAugustPayments.length > 0 && septemberPayments.length === 0) {
      const clonedSeptember = updatedAugustPayments.map((p, index) => {
        const originalDate = new Date(p.date + 'T12:00:00');
        const targetDate = new Date(originalDate.getTime() + 35 * 24 * 60 * 60 * 1000);
        const dateStr = targetDate.toISOString().split('T')[0];
        return {
          id: `cloned-sept-${index}-${Date.now()}`,
          date: dateStr,
          amount: p.amount
        };
      });
      payments = [...payments, ...clonedSeptember];
    }
    
    const normalizedPromises = (vehicle.promisePayments || []).map((p, idx) => ({
      ...p,
      id: p.id || `prom-${idx}-${Date.now()}`
    }));
    
    return {
      ...vehicle,
      weeklyPayments: payments,
      promisePayments: normalizedPromises
    };
  });
}

function sanitizeForCloud<T>(data: T): T {
  if (data === undefined) return null as any;
  try {
    return JSON.parse(JSON.stringify(data));
  } catch (err) {
    console.warn('Error sanitizing data for cloud:', err);
    return data;
  }
}

function cleanVehiclesForCloud(vehiclesList: Vehicle[]): Vehicle[] {
  if (!Array.isArray(vehiclesList)) return [];
  return vehiclesList.map(v => {
    const rawDocs = v.documents || [];
    const cleanDocs = rawDocs.map(d => {
      // Truncate excessively large base64 data URLs to prevent Firestore 1MB rejection
      if (d.contentUrl && d.contentUrl.length > 250000) {
        return {
          ...d,
          contentUrl: '' // keep metadata like name, uploadDate, fileSize, fileType
        };
      }
      return d;
    });
    return {
      ...v,
      documents: cleanDocs
    };
  });
}

function cleanVistoriasForCloud(vistoriasList: Vistoria[]): Vistoria[] {
  if (!Array.isArray(vistoriasList)) return [];
  return vistoriasList.map(v => {
    const cleanPhotos = (v.photos || []).map(p => {
      // Truncate excessively long base64 data URLs in the monolithic fleetData/main document
      // (Full photos are safely stored in completedVistorias collection)
      if (typeof p === 'string' && p.length > 150000) {
        return '';
      }
      return p;
    }).filter(Boolean);
    return {
      ...v,
      photos: cleanPhotos
    };
  });
}

function cleanFinalizedContractsForCloud(contractsList: FinalizedContract[]): FinalizedContract[] {
  if (!Array.isArray(contractsList)) return [];
  return contractsList.map((c) => {
    const cleanSnapshot = c.vehicleSnapshot
      ? {
          ...c.vehicleSnapshot,
          documents: (c.vehicleSnapshot.documents || []).map((docItem) =>
            docItem.contentUrl && docItem.contentUrl.length > 150000
              ? { ...docItem, contentUrl: '' }
              : docItem
          ),
        }
      : c.vehicleSnapshot;
    const cleanLateDebits = (c.lateDebits || []).map((d) =>
      d.attachmentUrl && d.attachmentUrl.length > 200000
        ? { ...d, attachmentUrl: '' }
        : d
    );
    return {
      ...c,
      pdfDataUrl: c.pdfDataUrl && c.pdfDataUrl.length > 350000 ? '' : c.pdfDataUrl,
      preFinalizePdfDataUrl:
        c.preFinalizePdfDataUrl && c.preFinalizePdfDataUrl.length > 350000 ? '' : c.preFinalizePdfDataUrl,
      vehicleSnapshot: cleanSnapshot,
      lateDebits: cleanLateDebits,
    };
  });
}

export default function App() {
  // State for vehicles, initialized clean with zero values and resilient recovery
  const [vehicles, setVehicles] = useState<Vehicle[]>(() => {
    const saved = localStorage.getItem('fleet_vehicles');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return ensureFuturePaymentsForVehicles(parsed);
      } catch (e) {
        console.error('Error parsing fleet_vehicles', e);
      }
    }
    const backup = localStorage.getItem('fleet_vehicles_last_known');
    if (backup) {
      try {
        const parsedBackup = JSON.parse(backup);
        if (Array.isArray(parsedBackup) && parsedBackup.length > 0) return ensureFuturePaymentsForVehicles(parsedBackup);
      } catch (e) {}
    }
    return ensureFuturePaymentsForVehicles(INITIAL_VEHICLES);
  });

  const [fuelLogs, setFuelLogs] = useState<FuelLog[]>(() => {
    const saved = localStorage.getItem('fleet_fuel_logs');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      } catch (e) {}
    }
    return INITIAL_FUEL_LOGS;
  });

  const [maintenanceLogs, setMaintenanceLogs] = useState<MaintenanceLog[]>(() => {
    const saved = localStorage.getItem('fleet_maint_logs');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      } catch (e) {}
    }
    return INITIAL_MAINTENANCE_LOGS;
  });

  const [expenseLogs, setExpenseLogs] = useState<ExpenseLog[]>(() => {
    const saved = localStorage.getItem('fleet_expense_logs');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      } catch (e) {}
    }
    return INITIAL_EXPENSE_LOGS;
  });

  const [vistorias, setVistorias] = useState<Vistoria[]>(() => {
    const saved = localStorage.getItem('fleet_vistorias');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      } catch (e) {}
    }
    return INITIAL_VISTORIAS;
  });

  const [sinistroLogs, setSinistroLogs] = useState<SinistroLog[]>(() => {
    const saved = localStorage.getItem('fleet_sinistro_logs');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      } catch (e) {}
    }
    return [];
  });

  const [selectedMonth, setSelectedMonth] = useState<number>(() => new Date().getMonth());
  const [selectedYear, setSelectedYear] = useState<number>(() => new Date().getFullYear());
  const selectedMonthRef = useRef(selectedMonth);
  const selectedYearRef = useRef(selectedYear);
  selectedMonthRef.current = selectedMonth;
  selectedYearRef.current = selectedYear;
  const lastRealMonthRef = useRef<{ month: number; year: number }>({
    month: new Date().getMonth(),
    year: new Date().getFullYear(),
  });

  useEffect(() => {
    const checkMonthRollover = () => {
      const d = new Date();
      const realMonth = d.getMonth();
      const realYear = d.getFullYear();
      const prevReal = lastRealMonthRef.current;
      if (realMonth !== prevReal.month || realYear !== prevReal.year) {
        if (selectedMonthRef.current === prevReal.month && selectedYearRef.current === prevReal.year) {
          setSelectedMonth(realMonth);
          setSelectedYear(realYear);
        }
        lastRealMonthRef.current = { month: realMonth, year: realYear };
      }
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') checkMonthRollover();
    };
    window.addEventListener('focus', checkMonthRollover);
    document.addEventListener('visibilitychange', onVisibility);
    const interval = window.setInterval(checkMonthRollover, 60000);
    return () => {
      window.removeEventListener('focus', checkMonthRollover);
      document.removeEventListener('visibilitychange', onVisibility);
      window.clearInterval(interval);
    };
  }, []);
  
  // Vistoria scheduled days and hours check (Wednesday 10h+, Thursday 11h+, Friday 10h+)
  const now = new Date();
  const currentDay = now.getDay();
  const currentHour = now.getHours();
  const isVistoriaReminderDay = currentDay === 3 || currentDay === 4 || currentDay === 5;
  const isVistoriaReminderHour = (
    (currentDay === 3 && currentHour >= 10) ||
    (currentDay === 4 && currentHour >= 11) ||
    (currentDay === 5 && currentHour >= 10)
  );
  const isVistoriaReminderActive = isVistoriaReminderDay && isVistoriaReminderHour;
  const todayDateStr = new Date().toISOString().split('T')[0];
  const [fridayReminderDoneDate, setFridayReminderDoneDate] = useState<string>(() => {
    return localStorage.getItem('fleet_friday_reminder_done_date') || '';
  });
  const [disableFridayReminder, setDisableFridayReminder] = useState<boolean>(() => {
    return localStorage.getItem('fleet_disable_friday_reminder') === 'true';
  });

  const handleToggleFridayReminder = (disabled: boolean) => {
    setDisableFridayReminder(disabled);
    localStorage.setItem('fleet_disable_friday_reminder', disabled ? 'true' : 'false');
  };

  const handleCompleteFridayReminder = () => {
    setFridayReminderDoneDate(todayDateStr);
    localStorage.setItem('fleet_friday_reminder_done_date', todayDateStr);
  };

  const isTodayLastDayOfMonth = isLastDayOfMonth(now);
  const currentYearMonthLocal = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const [tollReminderDoneMonth, setTollReminderDoneMonth] = useState<string>(() => {
    return localStorage.getItem('fleet_toll_reminder_done_month') || '';
  });

  const handleCompleteTollReminder = () => {
    setTollReminderDoneMonth(currentYearMonthLocal);
    localStorage.setItem('fleet_toll_reminder_done_month', currentYearMonthLocal);
  };

  const isTodayFirstDayOfMonth = isFirstDayOfMonth(now);
  const [tollDay1ReminderDoneMonth, setTollDay1ReminderDoneMonth] = useState<string>(() => {
    return localStorage.getItem('fleet_toll_day1_done_month') || '';
  });

  const handleCompleteTollDay1Reminder = () => {
    setTollDay1ReminderDoneMonth(currentYearMonthLocal);
    localStorage.setItem('fleet_toll_day1_done_month', currentYearMonthLocal);
  };

  const [is30DayQuitationPopupOpen, setIs30DayQuitationPopupOpen] = useState(false);
  const scheduledQuitationPushRef = useRef<Set<string>>(new Set());

  // Helper to determine if a vehicle is currently rented
  const isVehicleRented = (v: Vehicle): boolean => {
    const driver = (v.driver || '').trim();
    const hasDriver = driver !== '' && driver.toLowerCase() !== 'não definido' && driver.toLowerCase() !== 'não informado';
    const hasContract = Boolean(v.contractNumber && v.contractNumber.trim());
    const hasStartDate = Boolean(v.startDate && v.startDate.trim());
    const hasActivePayments = Boolean(v.weeklyPayments && v.weeklyPayments.length > 0);
    return hasDriver || hasContract || hasStartDate || hasActivePayments;
  };

  // Carros alugados devem ficar no topo da página
  const sortedVehicles = useMemo(() => {
    return [...vehicles].sort((a, b) => {
      const aRented = isVehicleRented(a) ? 1 : 0;
      const bRented = isVehicleRented(b) ? 1 : 0;
      if (aRented !== bRented) {
        return bRented - aRented; // Rented first (1 before 0)
      }
      return 0;
    });
  }, [vehicles]);

  // Preventive Maintenance Browser Notifications State
  const [maintNotificationsEnabled, setMaintNotificationsEnabled] = useState<boolean>(() => {
    return localStorage.getItem('fleet_maint_notif_enabled') === 'true';
  });
  const [isSettingsOpen, setIsSettingsOpen] = useState<boolean>(false);
  const [settingsInitialTab, setSettingsInitialTab] = useState<'settings' | 'calendar' | 'charts' | 'history' | 'contract'>('settings');
  const [settingsSubModal, setSettingsSubModal] = useState<'whatsapp' | 'reminders' | null>(null);
  const [customReminders, setCustomReminders] = useState<CustomReminder[]>(() => {
    const saved = localStorage.getItem('fleet_custom_reminders');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      } catch {}
    }
    return [];
  });
  const [isNotificationCenterOpen, setIsNotificationCenterOpen] = useState<boolean>(false);
  const [isChecklistConfigOpen, setIsChecklistConfigOpen] = useState<boolean>(false);
  const [isRentalContractOpen, setIsRentalContractOpen] = useState<boolean>(false);
  const [isReportsModalOpen, setIsReportsModalOpen] = useState<boolean>(false);
  const [reportsModalTab, setReportsModalTab] = useState<'charts' | 'history' | 'tolls'>('history');
  const [isBatchOdometerOpen, setIsBatchOdometerOpen] = useState<boolean>(false);
  const [isAboutModalOpen, setIsAboutModalOpen] = useState<boolean>(false);
  const [isLogoViewerOpen, setIsLogoViewerOpen] = useState<boolean>(false);
  const [selectedContractVehicle, setSelectedContractVehicle] = useState<Vehicle | null>(null);
  const [vehiclePendingFinalize, setVehiclePendingFinalize] = useState<Vehicle | null>(null);
  const [isInterestCalcOpen, setIsInterestCalcOpen] = useState<boolean>(false);
  const [interestCalcVehicle, setInterestCalcVehicle] = useState<Vehicle | null>(null);
  const [isRegisterDriverOpen, setIsRegisterDriverOpen] = useState<boolean>(false);
  const [driverToEdit, setDriverToEdit] = useState<AgendaContact | null>(null);
  const [preSelectedVehicleIdForDriver, setPreSelectedVehicleIdForDriver] = useState<string>('');
  const [isContractEditorOpen, setIsContractEditorOpen] = useState<boolean>(false);

  const [checklistConfig, setChecklistConfig] = useState<string[]>(() => {
    const defaultList = [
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
      'Câmera do carro (Tirar foto)',
      'Cartão de memória (Tirar foto)',
      'Rastreador está funcionando?',
      'Tag'
    ];
    const saved = localStorage.getItem('fleet_checklist_config');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          let changed = false;
          const normalized = parsed.reduce<string[]>((acc, item) => {
            const nextItem = item.trim().toLowerCase() === 'confirmação de tag' ? 'Tag' : item;
            if (nextItem !== item) changed = true;
            if (!acc.includes(nextItem)) acc.push(nextItem);
            return acc;
          }, []);

          const hasAnyTriangulo = normalized.some(item => item.toLowerCase().includes('triângulo') || item.toLowerCase().includes('triangulo'));
          const hasAnyCamera = normalized.some(item => item.toLowerCase().includes('câmera') || item.toLowerCase().includes('camera'));
          const hasAnySd = normalized.some(item => item.toLowerCase().includes('cartão') || item.toLowerCase().includes('cartao') || item.toLowerCase().includes('memória') || item.toLowerCase().includes('memoria'));
          const hasAnyTracker = normalized.some(item => item.toLowerCase().includes('rastreador'));
          const hasAnyTag = normalized.some(item => /\btag\b/i.test(item));

          const toAdd: string[] = [];
          if (!hasAnyTriangulo) toAdd.push('Triângulo');
          if (!hasAnyCamera) toAdd.push('Câmera do carro (Tirar foto)');
          if (!hasAnySd) toAdd.push('Cartão de memória (Tirar foto)');
          if (!hasAnyTracker) toAdd.push('Rastreador está funcionando?');
          if (!hasAnyTag) toAdd.push('Tag');

          if (toAdd.length > 0 || changed) {
            const merged = [...normalized, ...toAdd];
            localStorage.setItem('fleet_checklist_config', JSON.stringify(merged));
            return merged;
          }
          return normalized;
        }
      } catch (e) {}
    }
    return defaultList;
  });

  const handleToggleMaintNotifications = (enabled: boolean) => {
    setMaintNotificationsEnabled(enabled);
    localStorage.setItem('fleet_maint_notif_enabled', enabled ? 'true' : 'false');
  };

  React.useEffect(() => {
    requestNotificationPermission().then((granted) => {
      if (!granted) return;

      // 1. Check & Schedule Vistoria Reminders exclusively on:
      // Quarta (10h e 16h), Quinta (11h e 20h) e Sexta (10h, 13h e 17h)
      if (disableFridayReminder) {
        cancelVistoriaReminders();
      } else {
        scheduleVistoriaReminders();
      }
    });
  }, [disableFridayReminder]);

  // Automatic Monthly Payments Generator for all rented vehicles (on startup, current & future months)
  React.useEffect(() => {
    const todayNow = new Date();
    const curMonth = todayNow.getMonth();
    const curYear = todayNow.getFullYear();
    const isPastSelectedMonth =
      selectedYear < curYear ||
      (selectedYear === curYear && selectedMonth < curMonth);

    // Always ensure the real current month is generated at startup, plus selectedMonth (if current/future) and next 2 future months
    const targetPeriods: Array<{ month: number; year: number }> = [];
    const seenPeriodKeys: Record<string, boolean> = {};
    const addTargetPeriod = (month: number, year: number) => {
      const key = `${year}-${String(month + 1).padStart(2, '0')}`;
      if (!seenPeriodKeys[key]) {
        seenPeriodKeys[key] = true;
        targetPeriods.push({ month, year });
      }
    };

    addTargetPeriod(curMonth, curYear);
    for (let offset = 1; offset <= 2; offset++) {
      const futureRef = new Date(curYear, curMonth + offset, 1, 12, 0, 0);
      addTargetPeriod(futureRef.getMonth(), futureRef.getFullYear());
    }
    if (!isPastSelectedMonth) {
      addTargetPeriod(selectedMonth, selectedYear);
      for (let offset = 1; offset <= 2; offset++) {
        const futureSel = new Date(selectedYear, selectedMonth + offset, 1, 12, 0, 0);
        addTargetPeriod(futureSel.getMonth(), futureSel.getFullYear());
      }
    }

    let anyChanged = false;
    const nextVehicles = vehicles.map((v) => {
      if (!isVehicleRented(v)) return v;
      const amt = Number(v.valorSemanal) || Number(v.valorRecebido) || 0;
      const day = resolveVehiclePaymentDayOfWeek(v);
      if (amt <= 0 || day === null) return v;

      let updatedV = v;
      let vehChanged = false;
      for (const period of targetPeriods) {
        const res = generateMonthlyPaymentsForVehicle(updatedV, period.month, period.year);
        if (res.changed) {
          updatedV = res.vehicle;
          vehChanged = true;
        }
      }

      if (vehChanged) {
        anyChanged = true;
        return updatedV;
      }
      return v;
    });

    if (anyChanged) {
      setVehicles(nextVehicles);
    }
  }, [selectedMonth, selectedYear, vehicles]);


  // Agenda State
  const [contacts, setContacts] = useState<AgendaContact[]>(() => {
    const saved = localStorage.getItem('fleet_contacts');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      } catch (e) {}
    }
    return [];
  });

  const fleetScheduleSignature = useMemo(() => {
    const vehSig = vehicles
      .map((v) => {
        const unpaidDates = (v.weeklyPayments || [])
          .filter((p) => !isWeeklyPaymentPaid(p))
          .map((p) => `${p.date}:${p.amount}`)
          .slice(0, 12)
          .join(',');
        return [
          v.id,
          v.driver || '',
          v.startDate || '',
          v.endDate || '',
          v.valorSemanal || 0,
          v.preventiveMaintDate || '',
          v.nextVistoriaDate || '',
          v.driverCnhExpiration || '',
          v.driverBirthDate || '',
          v.insuranceExpirationDate || v.seguroVencimento || '',
          v.tireRotationNextDate || '',
          v.tireReplacementReminderDate || '',
          String(v.tireRemindersPushEnabled !== false),
          (v.tires || []).map((t) => t.replacementReminderDate || '').join(','),
          unpaidDates
        ].join('|');
      })
      .join(';;');
    const contactBdaySig = contacts
      .filter((c) => c.birthDate)
      .map((c) => `${c.id}:${c.name}:${c.birthDate}:${c.activeVehiclePlate || ''}`)
      .join('|');
    return `${vehSig}##${contactBdaySig}`;
  }, [vehicles, contacts]);

  React.useEffect(() => {
    requestNotificationPermission().then((granted) => {
      if (!granted) return;
      syncFleetScheduledNotifications(vehicles, contacts);
      checkDailyDriverBirthdayNotifications(vehicles, contacts);
    });
  }, [fleetScheduleSignature]);

  React.useEffect(() => {
    requestNotificationPermission().then((granted) => {
      if (!granted) return;

      const todayDateStr = getTodayIsoLocal();

      // 2. Check Daily Scheduled & Alert Conditions on Startup
      const lastMaintCheck = localStorage.getItem('fleet_last_maint_check');
      if (lastMaintCheck !== todayDateStr) {
        localStorage.setItem('fleet_last_maint_check', todayDateStr);

        vehicles.forEach((v) => {
          const cur = v.preventiveMaintCurrentKm || v.currentKm || 0;
          const next = v.preventiveMaintNextKm || 0;

          // #1 & #2 Maintenance KM Alerts (< 800 KM and Vencida)
          if (next > 0) {
            const diff = next - cur;
            if (diff <= 0) {
              sendAppNotification(`🚨 MANUTENÇÃO VENCIDA: ${v.brand} (${v.plate})`, {
                body: `O veículo atingiu ${cur.toLocaleString('pt-BR')} KM (limite era ${next.toLocaleString('pt-BR')} KM). Providencie a revisão!`,
                eventKey: 'maint_overdue',
                force: true,
              });
            } else if (diff <= 800) {
              sendAppNotification(`⚠️ ATENÇÃO: Revisão Próxima (< 800 KM) - ${v.brand} (${v.plate})`, {
                body: `Faltam apenas ${diff.toLocaleString('pt-BR')} KM para a revisão preventiva (${next.toLocaleString('pt-BR')} KM)!`,
                eventKey: 'maint_near',
                force: true,
              });
            }
          }

          // #3 Scheduled Maintenance Date (catch-up caso já tenha passado das 09h)
          if (v.preventiveMaintDate === todayDateStr && new Date().getHours() >= 9) {
            sendAppNotification(`🔧 Revisão Programada para Hoje: ${v.brand} (${v.plate})`, {
              body: `A manutenção preventiva do veículo ${v.brand} ${v.model} está agendada para hoje.`,
              eventKey: 'maint_scheduled_date',
            });
          }

          // #7 Scheduled Vistoria Date (catch-up caso já tenha passado das 09h)
          if (v.nextVistoriaDate === todayDateStr && new Date().getHours() >= 9) {
            sendAppNotification(`📅 Vistoria Agendada para Hoje: ${v.brand} (${v.plate})`, {
              body: `Lembrete: Há uma vistoria programada hoje para o motorista ${v.driver || 'responsável'}.`,
              eventKey: 'vistoria_scheduled_date',
            });
          }

          // #14 Contract Expiring (within 7 days or expired)
          if (v.endDate) {
            const endMs = new Date(v.endDate + 'T12:00:00').getTime();
            const nowMs = new Date(todayDateStr + 'T12:00:00').getTime();
            const diffDays = Math.round((endMs - nowMs) / (1000 * 60 * 60 * 24));
            if (diffDays <= 7 && diffDays >= -3) {
              sendAppNotification(`⏳ Contrato Vencendo: ${v.brand} (${v.plate})`, {
                body: diffDays < 0
                  ? `O contrato do motorista ${v.driver || ''} venceu há ${Math.abs(diffDays)} dia(s).`
                  : diffDays === 0
                  ? `O contrato do motorista ${v.driver || ''} vence hoje!`
                  : `O contrato do motorista ${v.driver || ''} vence em ${diffDays} dia(s).`,
                eventKey: 'contract_expiring',
              });
            }
          }

          // #16 CNH Expiring (within 30 days or expired)
          if (v.driverCnhExpiration) {
            const cnhMs = new Date(v.driverCnhExpiration + 'T12:00:00').getTime();
            const nowMs = new Date(todayDateStr + 'T12:00:00').getTime();
            const diffDays = Math.round((cnhMs - nowMs) / (1000 * 60 * 60 * 24));
            if (diffDays <= 30) {
              sendAppNotification(`🪪 Alerta de CNH: ${v.driver || v.plate}`, {
                body: diffDays < 0
                  ? `A CNH do motorista do veículo ${v.brand} (${v.plate}) está vencida!`
                  : `A CNH do motorista do veículo ${v.brand} (${v.plate}) vence em ${diffDays} dia(s).`,
                eventKey: 'cnh_expiring',
              });
            }
          }

          // #10 Lembrete de Pagamento de Aluguel - Exatamente 1 DIA ANTES do Vencimento (catch-up após 09h)
          const tomorrowDate = new Date();
          tomorrowDate.setDate(tomorrowDate.getDate() + 1);
          const tomorrowDateStr = `${tomorrowDate.getFullYear()}-${String(tomorrowDate.getMonth() + 1).padStart(2, '0')}-${String(tomorrowDate.getDate()).padStart(2, '0')}`;

          const paymentTomorrow = (v.weeklyPayments || []).find((p) => p.date === tomorrowDateStr);
          const isTomorrowAlreadyPaid = paymentTomorrow ? isWeeklyPaymentPaid(paymentTomorrow) : false;
          const isRented = Boolean(v.driver && v.driver.trim() && v.driver.toLowerCase() !== 'não informado' && v.driver.toLowerCase() !== 'não definido');

          if (new Date().getHours() >= 9 && ((paymentTomorrow && !isTomorrowAlreadyPaid) || (!isTomorrowAlreadyPaid && isRented && v.startDate && (() => {
            const startMs = new Date(v.startDate + 'T12:00:00').getTime();
            const tomorrowMs = new Date(tomorrowDateStr + 'T12:00:00').getTime();
            if (tomorrowMs < startMs) return false;
            const diffDays = Math.round((tomorrowMs - startMs) / (1000 * 60 * 60 * 24));
            return diffDays % 7 === 0;
          })()))) {
            const val = paymentTomorrow?.amount || v.valorSemanal || 0;
            const valStr = val > 0 ? ` de R$ ${val.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}` : '';
            sendAppNotification(`💰 Lembrete de Pagamento Amanhã: ${v.brand} (${v.plate})`, {
              body: `Amanhã (${tomorrowDate.toLocaleDateString('pt-BR')}) é a data do pagamento semanal${valStr} do motorista ${v.driver || 'responsável'}.`,
              eventKey: 'payment_reminder',
            });
          }

          // Insurance Expiring (within 15 days or expired)
          const insDate = v.insuranceExpirationDate || v.seguroVencimento;
          if (insDate) {
            const insMs = new Date(insDate + 'T12:00:00').getTime();
            const nowMs = new Date(todayDateStr + 'T12:00:00').getTime();
            const diffDays = Math.round((insMs - nowMs) / (1000 * 60 * 60 * 24));
            if (diffDays <= 15) {
              sendAppNotification(`🛡️ Alerta de Seguro: ${v.brand} (${v.plate})`, {
                body: diffDays < 0
                  ? `O seguro do veículo ${v.brand} (${v.plate}) venceu há ${Math.abs(diffDays)} dia(s)! Providencie a renovação.`
                  : diffDays === 0
                  ? `O seguro do veículo ${v.brand} (${v.plate}) vence HOJE! Providencie a renovação da apólice.`
                  : `O seguro do veículo ${v.brand} (${v.plate}) vence em ${diffDays} dia(s). Lembre-se de renovar a apólice.`,
                eventKey: 'insurance_expiring',
              });
            }
          }
        });
        checkDailyFleetTireNotifications(vehicles);
        checkDailyDriverBirthdayNotifications(vehicles, contacts);
      }

      // Agendamento automático e catch-up após 09h no último dia do mês e todo dia 01 para cobrança de pedágio/tag
      scheduleMonthEndTollNotification();
      scheduleFirstOfMonthTollNotification();
      const nowLocal = new Date();
      const monthKeyLocal = `${nowLocal.getFullYear()}-${String(nowLocal.getMonth() + 1).padStart(2, '0')}`;
      if (
        nowLocal.getHours() >= 9 &&
        isLastDayOfMonth(nowLocal) &&
        isNotificationEventEnabled('toll_monthly_reminder') &&
        localStorage.getItem('fleet_toll_reminder_notified_month') !== monthKeyLocal &&
        localStorage.getItem('fleet_toll_reminder_done_month') !== monthKeyLocal
      ) {
        localStorage.setItem('fleet_toll_reminder_notified_month', monthKeyLocal);
        sendAppNotification('🛣️ Último Dia do Mês: Cobrar Pedágio / Tag', {
          id: 888902,
          body: 'Hoje é o último dia do mês! Lembre-se de conferir e cobrar o pedágio/tag dos motoristas da frota.',
          eventKey: 'toll_monthly_reminder',
          extra: { type: 'toll_monthly_reminder', month: monthKeyLocal },
        });
      }
      if (
        nowLocal.getHours() >= 9 &&
        isFirstDayOfMonth(nowLocal) &&
        isNotificationEventEnabled('toll_day1_reminder') &&
        localStorage.getItem('fleet_toll_day1_notified_month') !== monthKeyLocal &&
        localStorage.getItem('fleet_toll_day1_done_month') !== monthKeyLocal
      ) {
        localStorage.setItem('fleet_toll_day1_notified_month', monthKeyLocal);
        sendAppNotification('🛣️ Dia 01 do Mês: Cobrar Pedágio / Tag', {
          id: 888904,
          body: 'Hoje é dia 01! Lembre-se de adicionar o valor do pedágio/tag nos pagamentos e incluir junto à cobrança semanal.',
          eventKey: 'toll_day1_reminder',
          extra: { type: 'toll_day1_reminder', month: monthKeyLocal },
        });
      }
    });
  }, [vehicles.length]);

  // 3. Background Monthly Automatic FIPE Sync
  useEffect(() => {
    if (vehicles.length === 0) return;
    const now = new Date();
    const currentMonthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const lastFipeSync = localStorage.getItem('fleet_last_fipe_sync');

    if (lastFipeSync !== currentMonthKey) {
      localStorage.setItem('fleet_last_fipe_sync', currentMonthKey);
      (async () => {
        let updatedCount = 0;
        const updatedVehicles = await Promise.all(
          vehicles.map(async (v) => {
            try {
              const { updatedVehicle, updated } = await syncVehicleFipe(v);
              if (updated) updatedCount++;
              return updatedVehicle;
            } catch (e) {
              return v;
            }
          })
        );
        if (updatedCount > 0) {
          setVehicles(updatedVehicles);
          sendAppNotification(`🚘 Tabela FIPE Atualizada (${currentMonthKey})`, {
            body: `Os valores de mercado da Tabela FIPE do Governo foram atualizados para ${updatedCount} veículo(s) da frota.`,
            eventKey: 'fipe_monthly_sync'
          });
        }
      })();
    }
  }, [vehicles.length]);

  React.useEffect(() => {
    localStorage.setItem('fleet_checklist_config', JSON.stringify(checklistConfig));
  }, [checklistConfig]);

  const triggerMaintNotificationCheck = async () => {
    const needyVehicles = vehicles.filter((v) => {
      const cur = v.preventiveMaintCurrentKm || v.currentKm || 0;
      const next = v.preventiveMaintNextKm || 0;
      return next > 0 && (next - cur) <= 800;
    });

    if (needyVehicles.length === 0) {
      await sendAppNotification('🚗 Frota em Dia com Manutenção', {
        body: 'Nenhum veículo está a menos de 800 KM de atingir o limite de revisão preventiva no momento.',
        force: true,
      });
    } else {
      for (const v of needyVehicles) {
        const cur = v.preventiveMaintCurrentKm || v.currentKm || 0;
        const next = v.preventiveMaintNextKm || 0;
        const diff = next - cur;
        const isOverdue = diff <= 0;
        await sendAppNotification(
          isOverdue
            ? `🚨 ALERTA: MANUTENÇÃO VENCIDA - ${v.brand} (${v.plate})`
            : `⚠️ ATENÇÃO: Revisão Próxima (< 800 KM) - ${v.brand} (${v.plate})`,
          {
            body: isOverdue
              ? `O veículo atingiu ${cur.toLocaleString('pt-BR')} KM (limite era ${next.toLocaleString('pt-BR')} KM). Providencie a revisão!`
              : `Atual: ${cur.toLocaleString('pt-BR')} KM. Próxima revisão: ${next.toLocaleString('pt-BR')} KM (faltam ${ diff.toLocaleString('pt-BR') } KM).`,
            eventKey: isOverdue ? 'maint_overdue' : 'maint_near',
            force: true,
          }
        );
      }
    }
  };

  const [dismissedBirthdayKeys, setDismissedBirthdayKeys] = useState<Record<string, boolean>>(() => {
    try {
      const saved = localStorage.getItem('fleet_dismissed_birthdays_v1');
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });

  const handleDismissBirthdayAlert = (driverKey: string, nextBirthdayIso: string) => {
    const key = `${driverKey}:${nextBirthdayIso}`;
    setDismissedBirthdayKeys((prev) => {
      const next = { ...prev, [key]: true };
      try {
        localStorage.setItem('fleet_dismissed_birthdays_v1', JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  const upcomingBirthdayAlerts = useMemo(() => {
    return collectDriverBirthdays(vehicles, contacts).filter((b) => {
      if (b.daysUntilBirthday < -1 || b.daysUntilBirthday > 30) return false;
      const dismissKey = `${b.driverKey}:${b.nextBirthdayIso}`;
      return !dismissedBirthdayKeys[dismissKey];
    });
  }, [vehicles, contacts, dismissedBirthdayKeys]);

  // Finalized Contracts Folder State
  const [finalizedContracts, setFinalizedContracts] = useState<FinalizedContract[]>(() => {
    const saved = localStorage.getItem('fleet_finalized_contracts');
    return saved ? JSON.parse(saved) : [];
  });

  // Clean up any leftover fines belonging to already-finalized or archived previous drivers
  useEffect(() => {
    const res = sanitizeVehicleFinesFromPreviousContracts(vehicles, finalizedContracts);
    if (res.changed) {
      const nowTs = Date.now();
      res.vehicles.forEach((nextV, idx) => {
        const prevV = vehicles[idx];
        if (prevV && (prevV.fines?.length || 0) !== (nextV.fines?.length || 0)) {
          lastUpdateTimestampRef.current[nextV.id] = nowTs;
        }
      });
      setVehicles(res.vehicles);
    }
  }, [vehicles, finalizedContracts]);

  const due30DayContracts = useMemo(() => {
    const todayIso = getTodayIsoLocal();
    const todayMs = new Date(`${todayIso}T12:00:00`).getTime();
    return finalizedContracts
      .filter((c) => c.status === 'pre_finalized')
      .map((c) => {
        const returnIso = c.returnDate || c.settlement?.returnDate || todayIso;
        const dueIso =
          c.dueDate30Days ||
          (() => {
            const d = new Date(`${returnIso}T12:00:00`);
            d.setDate(d.getDate() + 30);
            return d.toISOString().split('T')[0];
          })();
        const dueMs = new Date(`${dueIso}T12:00:00`).getTime();
        const daysRemaining = Math.ceil((dueMs - todayMs) / (1000 * 60 * 60 * 24));
        return { contract: c, dueIso, daysRemaining };
      });
  }, [finalizedContracts]);

  const matured30DayContracts = useMemo(
    () => due30DayContracts.filter((item) => item.daysRemaining <= 0),
    [due30DayContracts]
  );

  const expiringContracts = useMemo(() => {
    const todayIso = getTodayIsoLocal();
    const todayMs = new Date(`${todayIso}T12:00:00`).getTime();
    const list: { vehicle: Vehicle; daysRemaining: number; endDateStr: string }[] = [];
    vehicles.forEach((v) => {
      if (!v.endDate) return;
      const endMs = new Date(`${v.endDate}T12:00:00`).getTime();
      if (isNaN(endMs)) return;
      const daysRemaining = Math.ceil((endMs - todayMs) / (1000 * 60 * 60 * 24));
      // Show when contract is expiring within 7 days or overdue by up to 30 days
      if (daysRemaining <= 7 && daysRemaining >= -30) {
        list.push({ vehicle: v, daysRemaining, endDateStr: v.endDate });
      }
    });
    return list.sort((a, b) => a.daysRemaining - b.daysRemaining);
  }, [vehicles]);

  // Monitoramento de prazo de 30 dias para Quitação, Lembretes Push e Pop-up de Devolução da Caução
  useEffect(() => {
    if (due30DayContracts.length === 0) return;

    due30DayContracts.forEach(({ contract, dueIso }) => {
      const scheduleKey = `${contract.id}:${dueIso}:${contract.settlement?.saldoFinal ?? 0}`;
      if (!scheduledQuitationPushRef.current.has(scheduleKey)) {
        scheduledQuitationPushRef.current.add(scheduleKey);
        schedule30DayQuitationReminder({
          contractId: contract.id,
          vehicleLabel: `${contract.brand} ${contract.model} (${contract.plate})`,
          driverName: contract.driver,
          dueDate30DaysIso: dueIso,
          saldoFinal: contract.settlement?.saldoFinal
        });
      }
    });

    const todayIso = getTodayIsoLocal();
    const lastCheckKey = localStorage.getItem('fleet_last_30d_quitation_check');
    if (lastCheckKey !== todayIso && isNotificationEventEnabled('contract_30d_quitation')) {
      localStorage.setItem('fleet_last_30d_quitation_check', todayIso);
      due30DayContracts.forEach(({ contract, dueIso, daysRemaining }) => {
        const saldo = contract.settlement?.saldoFinal ?? 0;
        const saldoLabel =
          saldo >= 0
            ? `Caução a devolver: R$ ${saldo.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`
            : `Saldo devedor do motorista: R$ ${Math.abs(saldo).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`;

        if (daysRemaining <= 0) {
          sendAppNotification(`✅ 30 Dias Concluídos — Devolver Caução: ${contract.brand} (${contract.plate})`, {
            body: `Motorista ${contract.driver}: completou 30 dias da devolução! ${saldoLabel}. Gere o Termo de Encerramento e Quitação de Débitos.`,
            eventKey: 'contract_30d_quitation',
          });
        } else if (daysRemaining <= 5) {
          sendAppNotification(`⏳ Faltam ${daysRemaining}d p/ Devolução da Caução: ${contract.brand} (${contract.plate})`, {
            body: `Prazo de 30 dias de ${contract.driver} vence em ${new Date(`${dueIso}T12:00:00`).toLocaleDateString('pt-BR')}. ${saldoLabel}.`,
            eventKey: 'contract_30d_quitation',
          });
        }
      });
    }

    const dismissedPopupDate = localStorage.getItem('fleet_30d_popup_dismissed_date');
    if (
      matured30DayContracts.length > 0 &&
      dismissedPopupDate !== todayIso &&
      isNotificationEventEnabled('contract_30d_quitation')
    ) {
      setIs30DayQuitationPopupOpen(true);
    }
  }, [due30DayContracts, matured30DayContracts.length]);

  const scheduledCustomReminderIdsRef = useRef<Set<string>>(new Set());

  // Agendamento de Push e Verificação de Vencimento dos Lembretes Personalizados
  useEffect(() => {
    const checkAndScheduleReminders = () => {
      const nowMs = Date.now();
      const newlyNotifiedIds: string[] = [];

      customReminders.forEach((rem) => {
        if (rem.completed || !rem.pushEnabled || !rem.dueDate) return;
        const scheduleKey = `${rem.id}:${rem.dueDate}:${rem.dueTime || '09:00'}:${rem.title}:${rem.notes || ''}`;
        if (!scheduledCustomReminderIdsRef.current.has(scheduleKey)) {
          scheduledCustomReminderIdsRef.current.add(scheduleKey);
          scheduleCustomReminderNotification(rem);
        }

        if (!rem.notifiedAt && isNotificationEventEnabled('custom_reminder')) {
          const timePart = rem.dueTime && /^\d{2}:\d{2}$/.test(rem.dueTime) ? rem.dueTime : '09:00';
          const targetDate = new Date(`${rem.dueDate}T${timePart}:00`);
          if (!Number.isNaN(targetDate.getTime()) && targetDate.getTime() <= nowMs) {
            newlyNotifiedIds.push(rem.id);
            const dateBR = new Date(`${rem.dueDate}T12:00:00`).toLocaleDateString('pt-BR');
            sendAppNotification(`📌 Lembrete: ${rem.title}`, {
              body: rem.notes?.trim()
                ? `${rem.notes.trim()} (${dateBR} às ${timePart})`
                : `Agendado para ${dateBR} às ${timePart}.`,
              eventKey: 'custom_reminder'
            });
          }
        }
      });

      if (newlyNotifiedIds.length > 0) {
        const nowIso = new Date().toISOString();
        setCustomReminders((prev) =>
          prev.map((r) => (newlyNotifiedIds.includes(r.id) ? { ...r, notifiedAt: nowIso } : r))
        );
      }
    };

    checkAndScheduleReminders();
    const timer = window.setInterval(checkAndScheduleReminders, 60000);
    return () => window.clearInterval(timer);
  }, [customReminders]);

  const handleAddCustomReminder = async (input: Omit<CustomReminder, 'id' | 'createdAt' | 'completed'>) => {
    const newRem: CustomReminder = {
      id: `rem-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: input.title,
      notes: input.notes,
      dueDate: input.dueDate,
      dueTime: input.dueTime || '09:00',
      pushEnabled: input.pushEnabled,
      completed: false,
      createdAt: new Date().toISOString()
    };
    setCustomReminders((prev) => [newRem, ...prev]);
    if (newRem.pushEnabled) {
      await scheduleCustomReminderNotification(newRem);
    }
  };

  const handleToggleCustomReminder = (id: string) => {
    setCustomReminders((prev) =>
      prev.map((r) => {
        if (r.id !== id) return r;
        const nextCompleted = !r.completed;
        const updated: CustomReminder = {
          ...r,
          completed: nextCompleted,
          completedAt: nextCompleted ? new Date().toISOString() : undefined
        };
        if (nextCompleted) {
          cancelCustomReminderNotification(id);
        } else if (updated.pushEnabled) {
          scheduleCustomReminderNotification(updated);
        }
        return updated;
      })
    );
  };

  const handleDeleteCustomReminder = (id: string) => {
    cancelCustomReminderNotification(id);
    setCustomReminders((prev) => prev.filter((r) => r.id !== id));
  };

  const handleUpdateCustomReminder = async (updated: CustomReminder) => {
    setCustomReminders((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
    if (updated.pushEnabled && !updated.completed) {
      await scheduleCustomReminderNotification(updated);
    } else {
      await cancelCustomReminderNotification(updated.id);
    }
  };

  const syncedActiveContractKeysRef = useRef<Set<string>>(new Set());

  // Sincroniza automaticamente todos os contratos ativos (motoristas atuais dos veículos) para a Agenda Telefônica
  useEffect(() => {
    const activeContactsToSync: { contact: AgendaContact; signature: string; vehiclePlate: string }[] = [];

    vehicles.forEach((v) => {
      if (!isActiveContractVehicle(v)) return;
      const contact = buildContactFromVehicle(v);
      if (!contact) return;

      const sig = [
        v.id,
        contact.name,
        contact.phone,
        contact.cpfCnpj || '',
        contact.rg || '',
        contact.cnh || '',
        contact.email || '',
        contact.address || '',
        contact.birthDate || '',
        v.plate || '',
      ].join('|');

      if (!syncedActiveContractKeysRef.current.has(sig)) {
        syncedActiveContractKeysRef.current.add(sig);
        activeContactsToSync.push({ contact, signature: sig, vehiclePlate: v.plate });
      }
    });

    if (activeContactsToSync.length === 0) return;

    setContacts((prev) => {
      let next = prev;
      let anyChanged = false;
      activeContactsToSync.forEach(({ contact }) => {
        const res = upsertContactInList(next, contact);
        if (res.changed) {
          next = res.next;
          anyChanged = true;
        }
      });
      return anyChanged ? next : prev;
    });

    activeContactsToSync.forEach(({ contact, vehiclePlate }) => {
      if (contact.phone) {
        syncDriverToDevicePhonebook({
          name: contact.name,
          phone: contact.phone,
          email: contact.email,
          cpfCnpj: contact.cpfCnpj,
          cnh: contact.cnh,
          address: contact.address,
          plate: vehiclePlate,
        });
      }
    });
  }, [vehicles]);

  const [isAgendaOpen, setIsAgendaOpen] = useState(false);
  const [isFinalizedContractsOpen, setIsFinalizedContractsOpen] = useState(false);
  const [agendaPreFill, setAgendaPreFill] = useState<{ name: string; phone: string } | null>(null);
  const [isUploadDocOpen, setIsUploadDocOpen] = useState(false);
  const [isHelpOpen, setIsHelpOpen] = useState(false);

  // Deletion & Reset Confirmation Modals
  const [vehiclePendingDelete, setVehiclePendingDelete] = useState<Vehicle | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState<{
    isOpen: boolean;
    title: string;
    description: string;
    onConfirm: () => void;
  } | null>(null);
  const [isResetConfirmOpen, setIsResetConfirmOpen] = useState<boolean>(false);
  const [deleteToastMsg, setDeleteToastMsg] = useState<string | null>(null);

  // Global AI State
  const [globalPrefilledData, setGlobalPrefilledData] = useState<any>(null);

  const handleGlobalDataExtracted = (type: 'vehicle' | 'fuel' | 'maintenance' | 'expense', data: any) => {
    setGlobalPrefilledData(data);
    setActiveFormType(type);
    setIsFormOpen(true);
  };

  // Helper para pegar params de forma case-insensitive
  const getParamCI = (p: URLSearchParams, key: string): string => {
    for (const [k, v] of p.entries()) {
      if (k.toLowerCase() === key.toLowerCase()) return v;
    }
    return '';
  };

  const getPlacaFromParams = (p: URLSearchParams): string => {
    const val = getParamCI(p, 'placa') || 
                getParamCI(p, 'plate') || 
                getParamCI(p, 'vistoria') || 
                getParamCI(p, 'car') || 
                getParamCI(p, 'veiculo') || 
                getParamCI(p, 'v') || '';
    return val.trim();
  };

  const [urlHref, setUrlHref] = useState(typeof window !== 'undefined' ? window.location.href : '');

  useEffect(() => {
    const handleUrlChange = () => setUrlHref(window.location.href);
    window.addEventListener('popstate', handleUrlChange);
    window.addEventListener('hashchange', handleUrlChange);
    return () => {
      window.removeEventListener('popstate', handleUrlChange);
      window.removeEventListener('hashchange', handleUrlChange);
    };
  }, []);

  // PARSE PARAMS ONCE (Synchronously)
  const activeParams = useMemo(() => {
    if (typeof window === 'undefined') return new URLSearchParams();
    
    // Get search string from either .search or .hash or .href
    let searchStr = window.location.search;
    if (!searchStr && window.location.hash.includes('?')) {
      searchStr = '?' + window.location.hash.split('?')[1];
    }
    if (!searchStr && window.location.href.includes('?')) {
      searchStr = '?' + window.location.href.split('?')[1];
    }

    const params = new URLSearchParams(searchStr);
    
    // If we have encoded data, decode it and return those params instead
    if (params.has('data')) {
      try {
        const decoded = decodeVistoriaParams(params.get('data')!);
        if (decoded) {
          const dParams = new URLSearchParams();
          Object.entries(decoded).forEach(([k, v]) => dParams.set(k, v as string));
          return dParams;
        }
      } catch (e) {
        console.error('Failed to decode data param', e);
      }
    }
    
    return params;
  }, [urlHref]);

  // Public Driver Vistoria mode states
  const isVistoriaMode = useMemo(() => {
    const mode = getParamCI(activeParams, 'mode');
    const placa = getPlacaFromParams(activeParams);
    const path = typeof window !== 'undefined' ? window.location.pathname : '';

    return (
      mode === 'vistoria_retorno' ||
      mode === 'vistoria' ||
      mode === 'pagamento' ||
      mode === 'payment_receipt' ||
      mode === 'portal_motorista' ||
      activeParams.has('vistoria') ||
      path.includes('/upload-receipt') ||
      path.includes('/vistoria') ||
      Boolean(placa)
    );
  }, [activeParams]);
  
  const vistoriaPlateParam = useMemo(() => {
    return getPlacaFromParams(activeParams);
  }, [activeParams]);

  const isCloudLoadedRef = useRef(false);
  const [isQuotaExhausted, setIsQuotaExhausted] = useState(false);
  const lastUpdateTimestampRef = useRef<Record<string, number>>({});
  const vehiclesRef = useRef<Vehicle[]>([]);
  const lastSyncedJsonRef = useRef<Record<string, string>>({});
  const pendingCloudSyncRef = useRef<Record<string, any>>({});
  const cloudSyncTimerRef = useRef<NodeJS.Timeout | null>(null);

  const knownVistoriaIdsRef = useRef<Set<string>>(new Set());
  const knownReceiptIdsRef = useRef<Set<string>>(new Set());
  const deletedVistoriaIdsRef = useRef<Set<string>>(new Set());

  const saveToCloud = (field: string, data: any) => {
    if (isPreview || isCloudConnectionProhibited || !isCloudConnectionAllowed || !isCloudLoadedRef.current || isQuotaExhausted) return;
    
    try {
      // Clean data if field is vehicles or vistorias to prevent Firestore 1MB document limit rejection
      let cleanData = data;
      if (field === 'vehicles' && Array.isArray(data)) {
        cleanData = cleanVehiclesForCloud(data);
      } else if (field === 'vistorias' && Array.isArray(data)) {
        cleanData = cleanVistoriasForCloud(data);
      } else if (field === 'finalizedContracts' && Array.isArray(data)) {
        cleanData = cleanFinalizedContractsForCloud(data);
      }

      const serialized = JSON.stringify(cleanData);
      // Skip write if exact content was already synced to prevent write loops & quota exhaustion
      if (lastSyncedJsonRef.current[field] === serialized) {
        return;
      }

      lastSyncedJsonRef.current[field] = serialized;
      pendingCloudSyncRef.current[field] = sanitizeForCloud(cleanData);

      if (cloudSyncTimerRef.current) clearTimeout(cloudSyncTimerRef.current);
      cloudSyncTimerRef.current = setTimeout(async () => {
        try {
          if (Object.keys(pendingCloudSyncRef.current).length === 0) return;
          const payload = sanitizeForCloud({
            ...pendingCloudSyncRef.current,
            updatedAt: new Date().toISOString()
          });
          pendingCloudSyncRef.current = {};
          if (!assertCloudConnectionAllowed('saveToCloud')) return;
          await setDoc(doc(db, 'fleetData', 'main'), payload, { merge: true });
        } catch (err: any) {
          if (err?.message?.includes('quota') || err?.code === 'resource-exhausted' || err?.message?.includes('Quota')) {
            console.warn('Firestore quota reached. Disabling cloud sync until page refresh.');
            setIsQuotaExhausted(true);
          } else {
            console.warn('Error syncing fleetData to cloud:', err);
          }
        }
      }, 1200);
    } catch (err) {
      console.warn('Error preparing saveToCloud:', err);
    }
  };

  const syncContractTemplatesToCloud = () => {
    lastUpdateTimestampRef.current['contractTemplates'] = Date.now();
    if (!assertCloudConnectionAllowed('syncContractTemplatesToCloud') || isQuotaExhausted) {
      return;
    }
    try {
      const clauses = getSavedContractClauses();
      const fullText = getFullContractTextTemplate();
      const payload = sanitizeForCloud({
        contractClauses: clauses,
        contractFullText: fullText ?? null,
        updatedAt: new Date().toISOString()
      });
      lastSyncedJsonRef.current['contractTemplates'] = JSON.stringify({
        contractClauses: clauses,
        contractFullText: fullText ?? null
      });
      setDoc(doc(db, 'fleetData', 'main'), payload, { merge: true }).catch((err: any) => {
        if (err?.message?.includes('quota') || err?.code === 'resource-exhausted' || err?.message?.includes('Quota')) {
          setIsQuotaExhausted(true);
        } else {
          console.warn('Error syncing contract templates to cloud:', err);
        }
      });
    } catch (err) {
      console.warn('Error preparing contract templates cloud sync:', err);
    }
  };

  // Load initial data from Firestore and setup real-time listener
  useEffect(() => {
    if (isPreview || isCloudConnectionProhibited || !isCloudConnectionAllowed) {
      isCloudLoadedRef.current = true;
      return;
    }
    let unsubscribe: () => void = () => {};
    try {
      const docRef = doc(db, 'fleetData', 'main');
      
      getDoc(docRef).then((snap) => {
        if (snap.exists()) {
          const d = snap.data();
          if (d.vehicles && Array.isArray(d.vehicles)) {
            const loadedVehicles = ensureFuturePaymentsForVehicles(d.vehicles);
            loadedVehicles.forEach((veh: Vehicle) => {
              (veh.pendingReceipts || []).forEach((r) => knownReceiptIdsRef.current.add(r.id));
            });
            setVehicles(loadedVehicles);
            lastSyncedJsonRef.current['vehicles'] = JSON.stringify(cleanVehiclesForCloud(loadedVehicles));
          }
          if (d.contacts && Array.isArray(d.contacts)) {
            setContacts(d.contacts);
            lastSyncedJsonRef.current['contacts'] = JSON.stringify(d.contacts);
          }
          if (d.fuelLogs && Array.isArray(d.fuelLogs)) {
            setFuelLogs(d.fuelLogs);
            lastSyncedJsonRef.current['fuelLogs'] = JSON.stringify(d.fuelLogs);
          }
          if (d.maintenanceLogs && Array.isArray(d.maintenanceLogs)) {
            setMaintenanceLogs(d.maintenanceLogs);
            lastSyncedJsonRef.current['maintenanceLogs'] = JSON.stringify(d.maintenanceLogs);
          }
          if (d.expenseLogs && Array.isArray(d.expenseLogs)) {
            setExpenseLogs(d.expenseLogs);
            lastSyncedJsonRef.current['expenseLogs'] = JSON.stringify(d.expenseLogs);
          }
          if (d.vistorias && Array.isArray(d.vistorias)) {
            const validVistorias = d.vistorias.filter((vist: Vistoria) => vist && vist.id && !deletedVistoriaIdsRef.current.has(vist.id));
            validVistorias.forEach((vist: Vistoria) => knownVistoriaIdsRef.current.add(vist.id));
            setVistorias(validVistorias);
            lastSyncedJsonRef.current['vistorias'] = JSON.stringify(cleanVistoriasForCloud(validVistorias));
          }
          if (d.finalizedContracts && Array.isArray(d.finalizedContracts)) {
            setFinalizedContracts(d.finalizedContracts);
            lastSyncedJsonRef.current['finalizedContracts'] = JSON.stringify(d.finalizedContracts);
          }
          if (d.sinistroLogs && Array.isArray(d.sinistroLogs)) {
            setSinistroLogs(d.sinistroLogs);
            lastSyncedJsonRef.current['sinistroLogs'] = JSON.stringify(d.sinistroLogs);
          }
          if (d.customReminders && Array.isArray(d.customReminders)) {
            setCustomReminders(d.customReminders);
            lastSyncedJsonRef.current['customReminders'] = JSON.stringify(d.customReminders);
          }
          if (d.contractClauses && Array.isArray(d.contractClauses) && d.contractClauses.length > 0) {
            saveContractClauses(d.contractClauses);
          }
          if (d.contractFullText !== undefined) {
            saveFullContractTextTemplate(typeof d.contractFullText === 'string' ? d.contractFullText : null);
          }
        } else {
          // Initialize cloud if missing
          vistorias.forEach((vist) => knownVistoriaIdsRef.current.add(vist.id));
          vehicles.forEach((veh) => (veh.pendingReceipts || []).forEach((r) => knownReceiptIdsRef.current.add(r.id)));
          const initialPayload = sanitizeForCloud({
            vehicles: cleanVehiclesForCloud(vehicles),
            contacts,
            fuelLogs,
            maintenanceLogs,
            expenseLogs,
            vistorias,
            finalizedContracts,
            customReminders,
            updatedAt: new Date().toISOString()
          });
          setDoc(docRef, initialPayload, { merge: true }).catch(err => console.warn('Error initializing fleetData in cloud:', err));
        }
        isCloudLoadedRef.current = true;
      }).catch(err => {
        console.warn('Error fetching fleetData from cloud:', err);
        isCloudLoadedRef.current = true;
      });

      // 1. Real-time listener for main fleetData document across all platforms
      unsubscribe = onSnapshot(docRef, (snap) => {
        if (snap.exists() && isCloudLoadedRef.current) {
          const d = snap.data();

          const incomingVehicles: Vehicle[] = (d.vehicles && Array.isArray(d.vehicles))
            ? ensureFuturePaymentsForVehicles(d.vehicles)
            : [];

          if (d.vistorias && Array.isArray(d.vistorias)) {
            const incomingVistorias: Vistoria[] = d.vistorias.filter((v: Vistoria) => {
              if (!v || !v.id) return false;
              if (deletedVistoriaIdsRef.current.has(v.id)) return false;
              if (v.reqId && deletedVistoriaIdsRef.current.has(v.reqId)) return false;
              return true;
            });
            lastSyncedJsonRef.current['vistorias'] = JSON.stringify(cleanVistoriasForCloud(incomingVistorias));
            setVistorias(incomingVistorias);
          } else if (d.vistorias && Array.isArray(d.vistorias) && d.vistorias.length === 0) {
            lastSyncedJsonRef.current['vistorias'] = JSON.stringify([]);
            setVistorias([]);
          }

          if (d.vehicles && Array.isArray(d.vehicles)) {
            // Only update vehicles if no local cloud sync is currently queued for vehicles
            // AND we haven't updated this specific vehicle locally in the last 4 seconds (to prevent race conditions)
            if (!pendingCloudSyncRef.current['vehicles']) {
              const now = Date.now();
              const filteredIncoming = incomingVehicles.map(incomingV => {
                const lastLocalUpdate = lastUpdateTimestampRef.current[incomingV.id] || 0;
                if (now - lastLocalUpdate < 4000) {
                  // Keep local version for this specific vehicle for a few seconds
                  return vehiclesRef.current.find(v => v.id === incomingV.id) || incomingV;
                }
                return incomingV;
              });

              filteredIncoming.forEach((veh) => {
                (veh.pendingReceipts || []).forEach((rec) => {
                  if (!knownReceiptIdsRef.current.has(rec.id)) {
                    knownReceiptIdsRef.current.add(rec.id);
                    sendAppNotification(`🧾 Novo Comprovante Recebido: ${veh.brand} (${veh.plate})`, {
                      body: `O motorista ${rec.driverName || veh.driver || ''} enviou um comprovante de R$ ${(rec.amount || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })} para aprovação.`,
                      eventKey: 'receipt_received',
                    });
                  }
                });
              });
              lastSyncedJsonRef.current['vehicles'] = JSON.stringify(cleanVehiclesForCloud(filteredIncoming));
              setVehicles(filteredIncoming);
            }
          }

          if (d.contacts && Array.isArray(d.contacts)) {
            lastSyncedJsonRef.current['contacts'] = JSON.stringify(d.contacts);
            setContacts(d.contacts);
          }
          if (d.fuelLogs && Array.isArray(d.fuelLogs)) {
            lastSyncedJsonRef.current['fuelLogs'] = JSON.stringify(d.fuelLogs);
            setFuelLogs(d.fuelLogs);
          }
          if (d.maintenanceLogs && Array.isArray(d.maintenanceLogs)) {
            lastSyncedJsonRef.current['maintenanceLogs'] = JSON.stringify(d.maintenanceLogs);
            setMaintenanceLogs(d.maintenanceLogs);
          }
          if (d.expenseLogs && Array.isArray(d.expenseLogs)) {
            lastSyncedJsonRef.current['expenseLogs'] = JSON.stringify(d.expenseLogs);
            setExpenseLogs(d.expenseLogs);
          }
          const lastFinalizedEdit = lastUpdateTimestampRef.current['finalizedContracts'] || 0;
          if (
            d.finalizedContracts &&
            Array.isArray(d.finalizedContracts) &&
            !pendingCloudSyncRef.current['finalizedContracts'] &&
            Date.now() - lastFinalizedEdit >= 5000
          ) {
            lastSyncedJsonRef.current['finalizedContracts'] = JSON.stringify(cleanFinalizedContractsForCloud(d.finalizedContracts));
            setFinalizedContracts(d.finalizedContracts);
          }
          if (d.sinistroLogs && Array.isArray(d.sinistroLogs)) {
            lastSyncedJsonRef.current['sinistroLogs'] = JSON.stringify(d.sinistroLogs);
            setSinistroLogs(d.sinistroLogs);
          }
          if (d.customReminders && Array.isArray(d.customReminders)) {
            lastSyncedJsonRef.current['customReminders'] = JSON.stringify(d.customReminders);
            setCustomReminders(d.customReminders);
          }
          const lastContractEdit = lastUpdateTimestampRef.current['contractTemplates'] || 0;
          if (Date.now() - lastContractEdit >= 4000) {
            if (d.contractClauses && Array.isArray(d.contractClauses) && d.contractClauses.length > 0) {
              saveContractClauses(d.contractClauses);
            }
            if (d.contractFullText !== undefined) {
              saveFullContractTextTemplate(typeof d.contractFullText === 'string' ? d.contractFullText : null);
            }
          }
        }
      }, (err: any) => {
        if (err?.message?.includes('quota') || err?.code === 'resource-exhausted') {
          console.warn('Firestore quota limit reached. Operating in offline cached mode.');
        } else {
          console.warn('Firestore snapshot error:', err);
        }
      });

      // 2. Real-time listener for completedVistorias collection (contains full driver photo submissions)
      const unsubCompletedVistorias = onSnapshot(collection(db, 'completedVistorias'), (snapshot) => {
        if (!snapshot || snapshot.empty) return;
        const completedList: Vistoria[] = [];
        snapshot.forEach((docSnap) => {
          const vistData = docSnap.data() as Vistoria;
          if (vistData && vistData.id) {
            if (deletedVistoriaIdsRef.current.has(docSnap.id) || deletedVistoriaIdsRef.current.has(vistData.id)) return;
            if (vistData.reqId && deletedVistoriaIdsRef.current.has(vistData.reqId)) return;
            completedList.push(vistData);
          }
        });

        if (completedList.length === 0) return;

        setVistorias((prev) => {
          let hasChanges = false;
          let nextList = prev.filter(v => !deletedVistoriaIdsRef.current.has(v.id) && (!v.reqId || !deletedVistoriaIdsRef.current.has(v.reqId)));

          completedList.forEach((completed) => {
            const cleanCompletedPlate = (completed.vehiclePlate || '').replace(/[^A-Z0-9]/gi, '').toUpperCase();
            
            // Look for existing item by ID, reqId, or placeholder with status 'requested'
            const existingIdx = nextList.findIndex((v) =>
              v.id === completed.id ||
              (completed.reqId && v.reqId === completed.reqId) ||
              (v.id.startsWith('requested-') && (
                v.vehicleId === completed.vehicleId ||
                (cleanCompletedPlate && v.vehiclePlate && v.vehiclePlate.replace(/[^A-Z0-9]/gi, '').toUpperCase() === cleanCompletedPlate)
              ))
            );

            if (existingIdx >= 0) {
              const existing = nextList[existingIdx];
              const existingPhotos = existing.photos || [];
              const completedPhotos = completed.photos || [];

              if (existing.status === 'requested' || completedPhotos.length >= existingPhotos.length || existingPhotos.length === 0) {
                nextList[existingIdx] = {
                  ...existing,
                  ...completed,
                  photos: completedPhotos.length > 0 ? completedPhotos : existingPhotos
                };
                hasChanges = true;
              }
            } else {
              nextList.unshift(completed);
              hasChanges = true;
            }

            if (!knownVistoriaIdsRef.current.has(completed.id)) {
              knownVistoriaIdsRef.current.add(completed.id);
              sendAppNotification(`📋 Nova Vistoria Recebida`, {
                body: `Vistoria (${completed.type || 'periódica'}) recebida com ${completed.photos?.length || 0} foto(s).`,
                eventKey: 'vistoria_completed',
              });
            }
          });

          return hasChanges ? nextList : prev;
        });
      }, (err) => {
        console.warn('completedVistorias snapshot error:', err);
      });

      // 3. Real-time listener for vehicleDocuments collection
      const unsubVehicleDocs = onSnapshot(collection(db, 'vehicleDocuments'), (snapshot) => {
        if (!snapshot || snapshot.empty) return;
        snapshot.forEach((docSnap) => {
          const docData = docSnap.data() as any;
          if (docData && docData.vehicleId && docData.id) {
            setVehicles((prev) => {
              return prev.map((v) => {
                if (
                  v.id === docData.vehicleId ||
                  (v.plate && docData.plate && v.plate.replace(/[^A-Z0-9]/gi, '').toUpperCase() === docData.plate.replace(/[^A-Z0-9]/gi, '').toUpperCase())
                ) {
                  const existingDocs = v.documents || [];
                  if (!existingDocs.some((d) => d.id === docData.id || d.name === docData.name)) {
                    return {
                      ...v,
                      documents: [docData, ...existingDocs]
                    };
                  }
                }
                return v;
              });
            });
          }
        });
      }, (err) => {
        console.warn('vehicleDocuments snapshot error:', err);
      });

      return () => {
        try { unsubscribe(); } catch (e) {}
        try { unsubCompletedVistorias(); } catch (e) {}
        try { unsubVehicleDocs(); } catch (e) {}
      };
    } catch (err) {
      console.warn('Error setting up Firestore listener:', err);
      isCloudLoadedRef.current = true;
    }
  }, []);

  useEffect(() => {
    // Sincronização de parâmetros vindo de links curtos

    // Se tivermos parâmetros novos vindo de um link curto (data=),
    // atualizar a URL visualmente para o usuário, mas a lógica já usou activeParams.
    if (typeof window !== 'undefined' && (window.location.search.includes('data=') || window.location.hash.includes('data='))) {
      const newSearch = activeParams.toString();
      if (newSearch && newSearch !== window.location.search.replace(/^\?/, '')) {
        window.history.replaceState({}, '', `?${newSearch}`);
      }
    }
  }, [activeParams]);

  // Save states to localStorage and Cloud (Firestore) with debounce for zero lag
  useEffect(() => {
    vehiclesRef.current = vehicles;
    try {
      localStorage.setItem('fleet_vehicles', JSON.stringify(vehicles));
      if (vehicles.length > 0) {
        localStorage.setItem('fleet_vehicles_last_known', JSON.stringify(vehicles.map(v => ({
          ...v,
          documents: (v.documents || []).map(d => ({ ...d, contentUrl: '' }))
        }))));
      }
    } catch (e) {
      console.warn('Storage quota exceeded, storing lean vehicles in localStorage', e);
      try {
        const leanVehicles = vehicles.map(v => ({
          ...v,
          documents: (v.documents || []).map(d => ({
            ...d,
            contentUrl: (d.contentUrl && d.contentUrl.length > 100000) ? '' : d.contentUrl
          }))
        }));
        localStorage.setItem('fleet_vehicles', JSON.stringify(leanVehicles));
      } catch (err2) {
        console.error('Critical storage quota failure', err2);
      }
    }

    saveToCloud('vehicles', vehicles);
  }, [vehicles]);

  useEffect(() => {
    try {
      localStorage.setItem('fleet_contacts', JSON.stringify(contacts));
    } catch (e) { console.warn('Storage quota exceeded', e); }

    saveToCloud('contacts', contacts);
  }, [contacts]);

  useEffect(() => {
    try {
      localStorage.setItem('fleet_fuel_logs', JSON.stringify(fuelLogs));
    } catch (e) { console.warn('Storage quota exceeded', e); }

    saveToCloud('fuelLogs', fuelLogs);
  }, [fuelLogs]);

  useEffect(() => {
    try {
      localStorage.setItem('fleet_maint_logs', JSON.stringify(maintenanceLogs));
    } catch (e) { console.warn('Storage quota exceeded', e); }

    saveToCloud('maintenanceLogs', maintenanceLogs);
  }, [maintenanceLogs]);

  useEffect(() => {
    try {
      localStorage.setItem('fleet_expense_logs', JSON.stringify(expenseLogs));
    } catch (e) { console.warn('Storage quota exceeded', e); }

    saveToCloud('expenseLogs', expenseLogs);
  }, [expenseLogs]);

  useEffect(() => {
    try {
      localStorage.setItem('fleet_vistorias', JSON.stringify(vistorias));
    } catch (e) { console.warn('Storage quota exceeded', e); }

    saveToCloud('vistorias', vistorias);
  }, [vistorias]);

  useEffect(() => {
    try {
      localStorage.setItem('fleet_sinistro_logs', JSON.stringify(sinistroLogs));
    } catch (e) { console.warn('Storage quota exceeded', e); }

    saveToCloud('sinistroLogs', sinistroLogs);
  }, [sinistroLogs]);

  useEffect(() => {
    try {
      localStorage.setItem('fleet_finalized_contracts', JSON.stringify(finalizedContracts));
    } catch (e) {
      console.warn('Storage quota exceeded, storing lean finalizedContracts in localStorage', e);
      try {
        localStorage.setItem(
          'fleet_finalized_contracts',
          JSON.stringify(cleanFinalizedContractsForCloud(finalizedContracts))
        );
      } catch (err2) {
        console.warn('Failed to store lean finalizedContracts in localStorage', err2);
      }
    }

    saveToCloud('finalizedContracts', finalizedContracts);
  }, [finalizedContracts]);

  useEffect(() => {
    try {
      localStorage.setItem('fleet_custom_reminders', JSON.stringify(customReminders));
    } catch (e) { console.warn('Storage quota exceeded', e); }

    saveToCloud('customReminders', customReminders);
  }, [customReminders]);

  const handleDeleteFinalizedContract = (id: string) => {
    lastUpdateTimestampRef.current['finalizedContracts'] = Date.now();
    setFinalizedContracts((prev) => prev.filter((c) => c.id !== id));
  };

  const handleMarkContractAsViewed = (id: string) => {
    setFinalizedContracts((prev) =>
      prev.map((c) => (c.id === id ? { ...c, viewed: true } : c))
    );
  };

  const handleMarkAllContractsAsViewed = () => {
    setFinalizedContracts((prev) =>
      prev.map((c) => ({ ...c, viewed: true }))
    );
  };

  // Modal / Form Management
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [activeFormType, setActiveFormType] = useState< 'vehicle' | 'fuel' | 'maintenance' | 'expense' | null>(null);
  const [selectedVehicleId, setSelectedVehicleId] = useState<string>('');
  const [vehicleToEdit, setVehicleToEdit] = useState<Vehicle | null>(null);

  // Prevent background page scrolling when any modal is open
  useEffect(() => {
    const isAnyModalOpen =
      isFormOpen ||
      isAgendaOpen ||
      isFinalizedContractsOpen ||
      isUploadDocOpen ||
      isHelpOpen ||
      isSettingsOpen ||
      isChecklistConfigOpen ||
      isRentalContractOpen ||
      isReportsModalOpen ||
      Boolean(vehiclePendingDelete) ||
      isResetConfirmOpen ||
      Boolean(vehiclePendingFinalize);

    if (isAnyModalOpen) {
      document.documentElement.classList.add('modal-open');
      document.body.classList.add('modal-open');
    } else {
      document.documentElement.classList.remove('modal-open');
      document.body.classList.remove('modal-open');
    }
    return () => {
      document.documentElement.classList.remove('modal-open');
      document.body.classList.remove('modal-open');
    };
  }, [
    isFormOpen,
    isAgendaOpen,
    isFinalizedContractsOpen,
    isUploadDocOpen,
    isHelpOpen,
    isSettingsOpen,
    isChecklistConfigOpen,
    isRentalContractOpen,
    isReportsModalOpen,
    vehiclePendingDelete,
    isResetConfirmOpen,
    vehiclePendingFinalize,
  ]);

  // Previne que o botão físico/sistema de voltar do celular feche o aplicativo.
  // Se estiver em qualquer tela ou modal secundário, retorna para a tela inicial.
  // Se já estiver na tela inicial, não faz nada (não fecha o app).
  const isNonInitialScreen = Boolean(
    isVistoriaMode ||
    isFormOpen ||
    isAgendaOpen ||
    isFinalizedContractsOpen ||
    isUploadDocOpen ||
    isHelpOpen ||
    isSettingsOpen ||
    isNotificationCenterOpen ||
    isChecklistConfigOpen ||
    isRentalContractOpen ||
    isReportsModalOpen ||
    vehiclePendingDelete ||
    isResetConfirmOpen ||
    vehiclePendingFinalize ||
    isBatchOdometerOpen ||
    isInterestCalcOpen ||
    isAboutModalOpen ||
    isLogoViewerOpen
  );

  const isNonInitialScreenRef = useRef(isNonInitialScreen);
  useEffect(() => {
    isNonInitialScreenRef.current = isNonInitialScreen;
  }, [isNonInitialScreen]);

  const handleReturnToHome = () => {
    // 1. Se estiver em tela pública de vistoria/portal por URL, voltar para a página inicial
    if (isVistoriaMode) {
      if (typeof window !== 'undefined') {
        window.location.href = window.location.pathname;
      }
      return;
    }

    // 2. Fechar todos os modais, formulários e telas secundárias abertas no aplicativo
    setIsFormOpen(false);
    setActiveFormType(null);
    setSelectedVehicleId('');
    setVehicleToEdit(null);
    setGlobalPrefilledData(null);
    setIsAgendaOpen(false);
    setAgendaPreFill(null);
    setIsUploadDocOpen(false);
    setIsHelpOpen(false);
    setIsFinalizedContractsOpen(false);
    setIsSettingsOpen(false);
    setIsNotificationCenterOpen(false);
    setIsChecklistConfigOpen(false);
    setIsRentalContractOpen(false);
    setSelectedContractVehicle(null);
    setIsReportsModalOpen(false);
    setVehiclePendingFinalize(null);
    setIsBatchOdometerOpen(false);
    setIsInterestCalcOpen(false);
    setInterestCalcVehicle(null);
    setVehiclePendingDelete(null);
    setIsResetConfirmOpen(false);
    setIsAboutModalOpen(false);
    setIsLogoViewerOpen(false);

    // Fechar eventuais visualizadores de fotos ou caixas de diálogo internas
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true }));
    }
  };

  const handleReturnToHomeRef = useRef(handleReturnToHome);
  useEffect(() => {
    handleReturnToHomeRef.current = handleReturnToHome;
  });

  useEffect(() => {
    let isMounted = true;
    let listenerHandle: { remove: () => void } | null = null;

    CapApp.addListener('backButton', () => {
      if (isNonInitialScreenRef.current) {
        handleReturnToHomeRef.current();
      }
      // Se já estiver na tela inicial, não faz nada (o aplicativo nunca é fechado)
    }).then((handle) => {
      if (!isMounted) {
        handle.remove();
      } else {
        listenerHandle = handle;
      }
    }).catch((err) => {
      console.warn('Erro ao configurar listener de backButton do Capacitor:', err);
    });

    return () => {
      isMounted = false;
      if (listenerHandle) {
        listenerHandle.remove();
      }
    };
  }, []);

  // Trigger Form Handlers
  const handleOpenForm = (type: 'vehicle' | 'fuel' | 'maintenance' | 'expense' | 'sinistro', vId: string = '') => {
    setActiveFormType(type as any);
    setSelectedVehicleId(vId || (vehicles[0]?.id || ''));
    setVehicleToEdit(null);
    setGlobalPrefilledData(null);
    setIsFormOpen(true);
  };

  const handleOpenEditVehicle = (vehicle: Vehicle) => {
    setActiveFormType('vehicle');
    setVehicleToEdit(vehicle);
    setSelectedVehicleId(vehicle.id);
    setGlobalPrefilledData(null);
    setIsFormOpen(true);
  };

  // Campo pneu nunca deve zerar: preserva posições já registradas e só atualiza quando um pneu for trocado/editado
  const preserveVehicleTires = (
    prevVehicle: Vehicle | undefined,
    nextVehicle: Vehicle,
    allowClearTireSize = false
  ): Vehicle => {
    if (!prevVehicle) return nextVehicle;
    const prevTires = prevVehicle.tires || [];
    const incomingTires = nextVehicle.tires || [];

    let mergedTires: TireState[];
    if (prevTires.length === 0) {
      mergedTires = incomingTires;
    } else if (incomingTires.length === 0) {
      mergedTires = prevTires;
    } else {
      const mergedByPos: Partial<Record<TireState['position'], TireState>> = {};
      for (const pt of prevTires) {
        mergedByPos[pt.position] = pt;
      }
      for (const nt of incomingTires) {
        mergedByPos[nt.position] = nt;
      }
      mergedTires = Object.values(mergedByPos).filter((t): t is TireState => Boolean(t));
    }

    const resolvedTireSize = allowClearTireSize
      ? nextVehicle.tireSize
      : (nextVehicle.tireSize?.trim() ? nextVehicle.tireSize : prevVehicle.tireSize);

    return {
      ...nextVehicle,
      tires: mergedTires,
      tireSize: resolvedTireSize,
      tireRotationIntervalKm: nextVehicle.tireRotationIntervalKm ?? prevVehicle.tireRotationIntervalKm,
      tireRotationLastKm: nextVehicle.tireRotationLastKm ?? prevVehicle.tireRotationLastKm,
      tireRotationLastDate: nextVehicle.tireRotationLastDate ?? prevVehicle.tireRotationLastDate,
      tireRotationNextKm: nextVehicle.tireRotationNextKm ?? prevVehicle.tireRotationNextKm,
      tireRotationNextDate: nextVehicle.tireRotationNextDate ?? prevVehicle.tireRotationNextDate,
      tireReplacementReminderDate: nextVehicle.tireReplacementReminderDate ?? prevVehicle.tireReplacementReminderDate,
      tireRemindersPushEnabled: nextVehicle.tireRemindersPushEnabled ?? prevVehicle.tireRemindersPushEnabled,
    };
  };

  // Actions: Save / Edit Vehicle
  const handleSaveVehicle = (vehicle: Vehicle) => {
    lastUpdateTimestampRef.current[vehicle.id] = Date.now();
    setVehicles((prev) => {
      const existingPrev = prev.find((v) => v.id === vehicle.id);
      let nextVehicles;
      if (existingPrev) {
        const preservedVehicle = preserveVehicleTires(existingPrev, vehicle, true);
        const archivedVehicle = archivePreviousDriverIfChanged(existingPrev, preservedVehicle);
        const syncedVehicle = isVehicleRented(archivedVehicle)
          ? syncVehiclePaymentsOnCadastroChange(archivedVehicle, selectedMonth, selectedYear, {
              previousPaymentDayOfWeek: resolveVehiclePaymentDayOfWeek(existingPrev),
            })
          : archivedVehicle;
        nextVehicles = prev.map((v) => (v.id === vehicle.id ? syncedVehicle : v));
      } else {
        const syncedVehicle = isVehicleRented(vehicle)
          ? syncVehiclePaymentsOnCadastroChange(vehicle, selectedMonth, selectedYear)
          : vehicle;
        nextVehicles = [...prev, syncedVehicle];
      }
      return nextVehicles;
    });
    setSelectedVehicleId(vehicle.id);
  };

  // Helper to switch month view automatically to log date
  const autoSwitchMonthToDate = (dateStr: string) => {
    if (!dateStr) return;
    const parts = dateStr.split('-');
    if (parts.length === 3) {
      const y = parseInt(parts[0], 10);
      const m = parseInt(parts[1], 10) - 1;
      const today = new Date();
      if (!isNaN(y) && !isNaN(m) && m >= 0 && m <= 11) {
        // Only auto-switch if the log date is for current month or if current month is active
        if (y === today.getFullYear() && m === today.getMonth()) {
          setSelectedYear(y);
          setSelectedMonth(m);
        }
      }
    }
  };

  const handleUpdateVehicle = (vehicle: Vehicle) => {
    // Block onSnapshot overwrites for this vehicle for the next 4 seconds
    lastUpdateTimestampRef.current[vehicle.id] = Date.now();

    const prevVehicle = vehicles.find((v) => v.id === vehicle.id);
    if (prevVehicle) {
      // #10 Receipt Received
      if ((vehicle.pendingReceipts?.length || 0) > (prevVehicle.pendingReceipts?.length || 0)) {
        sendAppNotification(`🧾 Novo Comprovante Pendente: ${vehicle.brand} (${vehicle.plate})`, {
          body: `Um comprovante de pagamento de ${vehicle.driver || 'motorista'} foi anexado e aguarda aprovação.`,
          eventKey: 'receipt_received',
        });
      }
      // #12 Caucao Updated
      const prevPaidPromises = (prevVehicle.promisePayments || []).filter(p => p.isPaid).reduce((s, p) => s + (p.amount || 0), 0);
      const currPaidPromises = (vehicle.promisePayments || []).filter(p => p.isPaid).reduce((s, p) => s + (p.amount || 0), 0);
      const prevTotalCaucao = (prevVehicle.caucaoValor || 0) + prevPaidPromises;
      const currTotalCaucao = (vehicle.caucaoValor || 0) + currPaidPromises;

      if (currTotalCaucao !== prevTotalCaucao || vehicle.caucaoObservacoes !== prevVehicle.caucaoObservacoes) {
        sendAppNotification(`🛡️ Caução Atualizada: ${vehicle.brand} (${vehicle.plate})`, {
          body: `Valor de caução total atualizado para R$ ${currTotalCaucao.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}.`,
          eventKey: 'caucao_updated',
        });
      }
      // #5 & #27 Tire Rotation & Replacement Push Alerts
      checkAndNotifyVehicleTireUpdate(prevVehicle, vehicle);
      // #18 Low Fuel Alert
      if (vehicle.fuelLevel <= 1 && prevVehicle.fuelLevel > 1) {
        sendAppNotification(`⛽ Combustível na Reserva: ${vehicle.brand} (${vehicle.plate})`, {
          body: `O veículo foi registrado com nível baixo de combustível (${vehicle.fuelLevel}/8 do tanque).`,
          eventKey: 'fuel_low_alert',
        });
      }
    }
    const preservedVehicle = preserveVehicleTires(prevVehicle, vehicle, false);
    const archivedVehicle = prevVehicle ? archivePreviousDriverIfChanged(prevVehicle, preservedVehicle) : preservedVehicle;
    const cadastroScheduleChanged = Boolean(
      prevVehicle && (
        prevVehicle.valorSemanal !== archivedVehicle.valorSemanal ||
        prevVehicle.paymentDayOfWeek !== archivedVehicle.paymentDayOfWeek ||
        prevVehicle.dueDay !== archivedVehicle.dueDay ||
        prevVehicle.startDate !== archivedVehicle.startDate ||
        prevVehicle.endDate !== archivedVehicle.endDate
      )
    );
    const finalVehicle = (cadastroScheduleChanged && isVehicleRented(archivedVehicle))
      ? syncVehiclePaymentsOnCadastroChange(archivedVehicle, selectedMonth, selectedYear, {
          previousPaymentDayOfWeek: prevVehicle ? resolveVehiclePaymentDayOfWeek(prevVehicle) : null,
        })
      : archivedVehicle;
    setVehicles((prev) => prev.map((v) => (v.id === vehicle.id ? finalVehicle : v)));

    // Sync fines added/updated/deleted on the vehicle to any matching pre_finalized contract (30d awaiting period)
    const prevFinesList = prevVehicle?.fines || [];
    const nextFinesList = finalVehicle.fines || [];
    const finesChanged =
      prevFinesList.length !== nextFinesList.length ||
      nextFinesList.some((f, idx) => {
        const pf = prevFinesList[idx];
        return (
          !pf ||
          pf.id !== f.id ||
          pf.status !== f.status ||
          getFineTotal(pf) !== getFineTotal(f) ||
          pf.descricao !== f.descricao ||
          pf.dataHora !== f.dataHora ||
          pf.driverName !== f.driverName
        );
      });

    if (finesChanged) {
      const cleanPlate = (finalVehicle.plate || '').replace(/[^A-Z0-9]/gi, '').toUpperCase();
      const normName = (s?: string) => (s || '').trim().toLowerCase();
      const activeDriverNorm = normName(finalVehicle.driver);
      const isGenericName = (s?: string) => {
        const n = normName(s);
        return !n || n === 'não atribuído' || n === 'nao atribuido' || n === 'não informado' || n === 'nao informado' || n === 'motorista';
      };

      setFinalizedContracts((prevContracts) => {
        const matchingPreIdx = prevContracts.findIndex(
          (c) =>
            c.status === 'pre_finalized' &&
            (c.vehicleId === finalVehicle.id ||
              (cleanPlate && (c.plate || '').replace(/[^A-Z0-9]/gi, '').toUpperCase() === cleanPlate))
        );
        if (matchingPreIdx < 0) return prevContracts;

        let anyContractChanged = false;
        const nextContracts = prevContracts.map((c) => {
          if (
            c.status !== 'pre_finalized' ||
            (c.vehicleId !== finalVehicle.id &&
              (!cleanPlate || (c.plate || '').replace(/[^A-Z0-9]/gi, '').toUpperCase() !== cleanPlate))
          ) {
            return c;
          }

          const initialSnapshotFineIds = new Set((c.vehicleSnapshot?.fines || []).map((sf) => sf.id));
          let nextDebits = [...(c.lateDebits || [])];
          let debitsChanged = false;

          // Remove linked late-fine entries if deleted from vehicle.fines
          const nextFineIdSet = new Set(nextFinesList.map((f) => f.id));
          const prevFineIdSet = new Set(prevFinesList.map((f) => f.id));
          nextDebits = nextDebits.filter((d) => {
            if (!d.id.startsWith('late-fine-')) return true;
            const fid = d.id.slice('late-fine-'.length);
            if (prevFineIdSet.has(fid) && !nextFineIdSet.has(fid)) {
              debitsChanged = true;
              return false;
            }
            return true;
          });

          // Upsert or remove fine debits belonging to this pre-finalized contract
          nextFinesList.forEach((fine) => {
            if (initialSnapshotFineIds.has(fine.id)) return;
            const linkedId = `late-fine-${fine.id}`;
            const fineIsGeneric = isGenericName(fine.driverName);
            const belongsToActive =
              Boolean(activeDriverNorm) && !fineIsGeneric && doesFineBelongToDriver(fine, finalVehicle.driver);
            const belongsToContractDriver =
              Boolean(normName(c.driver)) && !fineIsGeneric && doesFineBelongToDriver(fine, c.driver);
            const inContractPeriod =
              Boolean(c.startDate && fine.dataHora && fine.dataHora >= c.startDate && (!c.returnDate || fine.dataHora <= c.returnDate));
            const isMostRecentForVehicle = prevContracts[matchingPreIdx]?.id === c.id;
            const belongsToThisContract =
              !belongsToActive &&
              (belongsToContractDriver ||
                (isMostRecentForVehicle && inContractPeriod) ||
                (isMostRecentForVehicle && !activeDriverNorm && fineIsGeneric));

            if (!belongsToThisContract) return;

            const isPaid = fine.status === 'Paga pelo Locatário' || fine.status === 'Paga pela Locadora';
            const existingIdx = nextDebits.findIndex((d) => d.id === linkedId);

            if (isPaid) {
              if (existingIdx >= 0) {
                nextDebits.splice(existingIdx, 1);
                debitsChanged = true;
              }
              return;
            }

            const totalAmt = Number(getFineTotal(fine).toFixed(2));
            if (totalAmt <= 0) return;
            const admFeeAmt = Number(getFineAdminFee(fine).toFixed(2));
            const debitEntry: LateContractDebit = {
              id: linkedId,
              date: fine.dataHora || getTodayIsoLocal(),
              category: 'Multa',
              description: fine.descricao || 'Multa de Trânsito',
              amount: totalAmt,
              adminFeePct: fine.applyAdminFee ? (fine.adminFeePct ?? 20) : undefined,
              adminFeeAmount: admFeeAmt > 0 ? admFeeAmt : undefined,
              notes: fine.extraAdminFineReason || undefined,
              attachmentUrl: fine.notificationUrl || undefined,
              attachmentName: fine.notificationUrl ? 'Notificacao_Multa' : undefined,
              attachmentType: fine.notificationUrl
                ? fine.notificationUrl.startsWith('data:application/pdf')
                  ? 'pdf'
                  : 'image'
                : undefined,
            };

            if (existingIdx >= 0) {
              const cur = nextDebits[existingIdx];
              if (
                cur.amount !== debitEntry.amount ||
                cur.description !== debitEntry.description ||
                cur.date !== debitEntry.date ||
                cur.adminFeeAmount !== debitEntry.adminFeeAmount
              ) {
                nextDebits[existingIdx] = debitEntry;
                debitsChanged = true;
              }
            } else {
              nextDebits = [debitEntry, ...nextDebits];
              debitsChanged = true;
            }
          });

          if (!debitsChanged) return c;
          anyContractChanged = true;
          return {
            ...c,
            initialSettlement: c.initialSettlement || c.settlement,
            lateDebits: nextDebits,
            settlement: recalculateSettlementWithLateDebits(c, nextDebits),
          };
        });

        if (anyContractChanged) {
          lastUpdateTimestampRef.current['finalizedContracts'] = Date.now();
          return nextContracts;
        }
        return prevContracts;
      });
    }

    const activeContact = buildContactFromVehicle(finalVehicle);
    if (activeContact) {
      handleSaveContact(activeContact);
    }
    
    // Explicitly trigger a cloud sync check without waiting for the next effect cycle
    // (Though useEffect will catch it, this ensures we don't lose the update if the user closes the app immediately)
    // Actually the useEffect is fine, but we need to make sure pendingCloudSyncRef is updated.
  };

  const handleUploadDocument = (
    vehicleId: string,
    docData: { name: string; category: string; contentUrl: string; fileSize: string; fileType: string }
  ) => {
    const targetV = vehicles.find((v) => String(v.id) === String(vehicleId) || v.plate === vehicleId);
    if (targetV) {
      sendAppNotification(`📎 Novo Documento Anexado: ${targetV.brand} (${targetV.plate})`, {
        body: `Documento "${docData.name}" (${docData.category}) salvo na pasta do veículo.`,
        eventKey: 'document_uploaded',
      });
      setDeleteToastMsg(`Documento "${docData.name}" vinculado ao veículo ${targetV.brand} ${targetV.model} (${targetV.plate}) com sucesso!`);
      setTimeout(() => setDeleteToastMsg(null), 4000);
    }
    setVehicles((prev) => {
      const nextVehicles = prev.map((v) => {
        if (String(v.id) === String(vehicleId) || v.plate === vehicleId) {
          const currentDocs = v.documents || [];
          const newDoc = {
            id: `doc-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
            name: docData.name,
            category: docData.category,
            uploadDate: new Date().toISOString().split('T')[0],
            fileSize: docData.fileSize,
            fileType: docData.fileType,
            contentUrl: docData.contentUrl,
          };
          return {
            ...v,
            documents: [newDoc, ...currentDocs],
          };
        }
        return v;
      });
      return nextVehicles;
    });
  };

  // Actions: Save Fuel Log + UPDATE VEHICLE ODOMETER & FUEL LEVEL (Set to 8/8 on fuel)
  const handleSaveFuel = (log: Omit<FuelLog, 'id'>) => {
    const newId = `fuel-${Date.now()}`;
    const newLog: FuelLog = { ...log, id: newId };
    
    setFuelLogs((prev) => [newLog, ...prev]);
    if (log.date) autoSwitchMonthToDate(log.date);

    // Automate: Update odometer of the vehicle & fuel level
    lastUpdateTimestampRef.current[log.vehicleId] = Date.now();
    setVehicles((prevVehicles) =>
      prevVehicles.map((v) => {
        if (v.id === log.vehicleId) {
          const nextV: Vehicle = {
            ...v,
            currentKm: Math.max(v.currentKm, log.km),
            fuelLevel: 8, // Tank filled! (8/8 oitavos)
          };
          checkAndNotifyVehicleTireUpdate(v, nextV);
          return nextV;
        }
        return v;
      })
    );
  };

  // Actions: Save Maintenance Log
  const handleSaveMaintenance = (log: Omit<MaintenanceLog, 'id'>) => {
    const newId = `maint-${Date.now()}`;
    const newLog: MaintenanceLog = { ...log, id: newId };
    setMaintenanceLogs((prev) => [newLog, ...prev]);
    if (log.date) autoSwitchMonthToDate(log.date);

    if ((log.currentKm && log.currentKm > 0) || log.tireSize) {
      lastUpdateTimestampRef.current[log.vehicleId] = Date.now();
      setVehicles((prev) =>
        prev.map((v) => {
          if (v.id === log.vehicleId) {
            const newKm = log.currentKm && log.currentKm > 0 ? Math.max(v.currentKm || 0, log.currentKm || 0) : v.currentKm;
            const interval = v.preventiveMaintIntervalKm || 10000;
            const nextV: Vehicle = {
              ...v,
              currentKm: newKm,
              preventiveMaintCurrentKm: newKm,
              preventiveMaintNextKm: log.currentKm && log.currentKm > 0 ? (log.nextKm ? log.nextKm : (newKm + interval)) : v.preventiveMaintNextKm,
              ...(log.tireSize?.trim() ? { tireSize: log.tireSize.trim() } : {})
            };
            checkAndNotifyVehicleTireUpdate(v, nextV);
            return nextV;
          }
          return v;
        })
      );
    }

    const targetV = vehicles.find((v) => v.id === log.vehicleId);
    sendAppNotification(`🛠️ Manutenção Registrada: ${targetV ? `${targetV.brand} (${targetV.plate})` : log.type}`, {
      body: `${log.type}: ${log.description} — R$ ${(log.cost || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}.`,
      eventKey: 'maint_logged',
    });
  };

  // Actions: Save Expense Log
  const handleSaveExpense = (log: Omit<ExpenseLog, 'id'>) => {
    const newId = `exp-${Date.now()}`;
    const newLog: ExpenseLog = { ...log, id: newId };
    setExpenseLogs((prev) => [newLog, ...prev]);
    if (log.date) autoSwitchMonthToDate(log.date);
  };

  const extractInstallmentInfo = (
    desc?: string,
    pagas?: number,
    totais?: number
  ): { current: number; total: number } | null => {
    if (desc) {
      // 1. (X/Y) or (X / Y) or (X de Y)
      const mParen = desc.match(/\(\s*(\d+)\s*(?:[\/]|de)\s*(\d+)\s*\)/i);
      if (mParen) {
        const cur = parseInt(mParen[1], 10);
        const tot = parseInt(mParen[2], 10);
        if (!isNaN(cur) && !isNaN(tot) && tot > 0) return { current: cur, total: tot };
      }
      // 2. parc 1/3 or parcela 1 de 3
      const mParc = desc.match(/\bparc(?:ela)?\.?\s*(\d+)\s*(?:[\/]|de)\s*(\d+)\b/i);
      if (mParc) {
        const cur = parseInt(mParc[1], 10);
        const tot = parseInt(mParc[2], 10);
        if (!isNaN(cur) && !isNaN(tot) && tot > 0) return { current: cur, total: tot };
      }
      // 3. X/Y (isolated number slash number)
      const mSlash = desc.match(/\b(\d+)\s*[\/]\s*(\d+)\b/);
      if (mSlash) {
        const cur = parseInt(mSlash[1], 10);
        const tot = parseInt(mSlash[2], 10);
        if (!isNaN(cur) && !isNaN(tot) && tot > 0) return { current: cur, total: tot };
      }
      // 4. X de Y
      const mDe = desc.match(/\b(\d+)\s+de\s+(\d+)\b/i);
      if (mDe) {
        const cur = parseInt(mDe[1], 10);
        const tot = parseInt(mDe[2], 10);
        if (!isNaN(cur) && !isNaN(tot) && tot > 0) return { current: cur, total: tot };
      }
    }

    if (totais && totais > 1) {
      return { current: pagas || 1, total: totais };
    }

    return null;
  };

  const normalizeSeriesText = (str?: string): string => {
    if (!str) return '';
    return str
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim();
  };

  const cleanBaseDescription = (desc?: string): string => {
    if (!desc) return '';
    const cleaned = desc
      .replace(/\(\s*\d+\s*(?:[\/]|de)\s*\d+\s*\)/gi, '')
      .replace(/\bparc(?:ela)?\.?\s*\d+\s*(?:[\/]|de)\s*\d+\b/gi, '')
      .replace(/\b\d+\s*[\/]\s*\d+\b/g, '')
      .replace(/\b\d+\s+de\s+\d+\b/gi, '')
      .replace(/\b\d+ª?\s*parcela\b/gi, '')
      .replace(/[-–—:]+$/, '')
      .replace(/^[-–—:]+/, '')
      .trim();
    return normalizeSeriesText(cleaned);
  };

  const STOPWORDS_SET = new Set([
    'para', 'com', 'sem', 'troca', 'trocar', 'substituicao', 'servico', 'servicos',
    'jogo', 'kit', 'peça', 'pecas', 'novo', 'nova', 'novos', 'novas', 'valor', 'pago',
    'pagamento', 'auto', 'carro', 'veiculo', 'geral', 'revisao', 'manutencao', 'despesa', 'outros'
  ]);

  const getSignificantKeywords = (text: string): string[] => {
    const norm = normalizeSeriesText(text);
    const words = norm.split(/[^a-z0-9]+/);
    return words.filter((w) => w.length >= 4 && !STOPWORDS_SET.has(w));
  };

  const hasSharedSignificantKeyword = (textA: string, textB: string): boolean => {
    const kwA = getSignificantKeywords(textA);
    const kwB = getSignificantKeywords(textB);
    if (kwA.length === 0 || kwB.length === 0) return false;
    return kwA.some((w) => kwB.includes(w) || kwB.some((wb) => wb.includes(w) || w.includes(wb)));
  };

  const isSameInstallmentSeries = (
    candidate: { vehicleId: string; description?: string; parcelasTotais?: number; parcelasPagas?: number; category?: string },
    target: { vehicleId: string; description?: string; parcelasTotais?: number; parcelasPagas?: number; category?: string },
    original?: { vehicleId: string; description?: string; parcelasTotais?: number; parcelasPagas?: number; category?: string }
  ): boolean => {
    if (candidate.vehicleId !== target.vehicleId) return false;

    const candInst = extractInstallmentInfo(candidate.description, candidate.parcelasPagas, candidate.parcelasTotais);
    const targInst = extractInstallmentInfo(target.description, target.parcelasPagas, target.parcelasTotais);
    const origInst = original ? extractInstallmentInfo(original.description, original.parcelasPagas, original.parcelasTotais) : null;

    const hasSeriesIndicator = Boolean(
      candInst ||
      targInst ||
      origInst ||
      (candidate.parcelasTotais && candidate.parcelasTotais > 1) ||
      (target.parcelasTotais && target.parcelasTotais > 1)
    );

    if (!hasSeriesIndicator) return false;

    const candBase = cleanBaseDescription(candidate.description);
    const targBase = cleanBaseDescription(target.description);
    const origBase = original ? cleanBaseDescription(original.description) : '';

    const baseMatches =
      (candBase && origBase && candBase === origBase) ||
      (candBase && targBase && candBase === targBase) ||
      (candBase && origBase && (candBase.includes(origBase) || origBase.includes(candBase))) ||
      (candBase && targBase && (candBase.includes(targBase) || targBase.includes(candBase))) ||
      (origBase && hasSharedSignificantKeyword(candBase, origBase)) ||
      (targBase && hasSharedSignificantKeyword(candBase, targBase));

    const totalCountMatches = Boolean(
      (candInst && targInst && candInst.total === targInst.total) ||
      (candInst && origInst && candInst.total === origInst.total) ||
      (candidate.parcelasTotais && target.parcelasTotais && candidate.parcelasTotais === target.parcelasTotais) ||
      (candidate.parcelasTotais && original?.parcelasTotais && candidate.parcelasTotais === original.parcelasTotais)
    );

    if (baseMatches && totalCountMatches) return true;
    if (baseMatches && (candInst || (candidate.parcelasTotais && candidate.parcelasTotais > 1))) return true;
    if (totalCountMatches && hasSharedSignificantKeyword(candBase, origBase || targBase)) return true;

    if (
      candidate.category &&
      target.category &&
      candidate.category === target.category &&
      totalCountMatches &&
      (candBase === targBase || candBase === origBase || hasSharedSignificantKeyword(candBase, origBase || targBase))
    ) {
      return true;
    }

    return false;
  };

  const inferMaintenanceCategoryAndScope = (desc: string): { type: MaintenanceLog['type']; category: string; scope: string } => {
    const lower = (desc || '').toLowerCase();
    if (lower.includes('embreagem') || lower.includes('cambio') || lower.includes('transmissao')) {
      return {
        type: 'Preventiva',
        category: 'Transmissão, Embreagem & Câmbio',
        scope: 'Embreagem, Câmbio e Troca de Fluido da Transmissão'
      };
    }
    if (lower.includes('freio') || lower.includes('pastilha') || lower.includes('disco')) {
      return {
        type: 'Preventiva',
        category: 'Freios, Suspensão & Direção',
        scope: 'Sistema de Freios (Pastilhas, Discos e Fluido)'
      };
    }
    if (lower.includes('amortecedor') || lower.includes('suspensao') || lower.includes('pivo') || lower.includes('bucha')) {
      return {
        type: 'Preventiva',
        category: 'Freios, Suspensão & Direção',
        scope: 'Suspensão e Direção (Amortecedores, Buchas e Pivôs)'
      };
    }
    if (lower.includes('oleo') || lower.includes('filtro') || lower.includes('lubrificante')) {
      return {
        type: 'Preventiva',
        category: 'Manutenção Preventiva',
        scope: 'Troca de Óleo, Filtros e Lubrificantes'
      };
    }
    if (lower.includes('pneu') || lower.includes('alinhamento') || lower.includes('balanceamento')) {
      return {
        type: 'Preventiva',
        category: 'Pneus, Rodas & Geometria',
        scope: 'Pneus (Troca, Rodízio, Alinhamento e Balanceamento)'
      };
    }
    if (lower.includes('bateria') || lower.includes('alternador') || lower.includes('eletric')) {
      return {
        type: 'Preventiva',
        category: 'Elétrica, Bateria & Iluminação',
        scope: 'Sistema Elétrico (Bateria, Alternador e Iluminação)'
      };
    }
    return {
      type: 'Preventiva',
      category: 'Manutenção Preventiva',
      scope: 'Troca de Óleo, Filtros e Lubrificantes'
    };
  };

  const handleUpdateExpense = (updatedLog: ExpenseLog, originalLog?: ExpenseLog) => {
    const rawUpdatedDesc = updatedLog.description || '';
    const newDescBase = rawUpdatedDesc
      .replace(/\(\s*\d+\s*(?:[\/]|de)\s*\d+\s*\)/gi, '')
      .replace(/\bparc(?:ela)?\.?\s*\d+\s*(?:[\/]|de)\s*\d+\b/gi, '')
      .replace(/\b\d+\s*[\/]\s*\d+\b/g, '')
      .replace(/\b\d+\s+de\s+\d+\b/gi, '')
      .trim();

    const targetTotal = extractInstallmentInfo(updatedLog.description)?.total;

    // 1. Atualizar registros em expenseLogs em massa
    setExpenseLogs((prev) =>
      prev.map((log) => {
        if (log.id === updatedLog.id) {
          return updatedLog;
        }

        const isCompanion = isSameInstallmentSeries(log, updatedLog, originalLog);
        if (isCompanion) {
          const candInst = extractInstallmentInfo(log.description);
          const companionCur = candInst?.current ?? 1;
          const companionTotal = targetTotal || candInst?.total || 1;
          const companionTag = companionTotal > 1 ? `(${companionCur}/${companionTotal})` : '';
          const finalDesc = newDescBase ? (companionTag ? `${newDescBase} ${companionTag}` : newDescBase) : log.description;

          return {
            ...log,
            type: updatedLog.type,
            category: updatedLog.category,
            scope: updatedLog.scope,
            shopName: updatedLog.shopName,
            shopPhone: updatedLog.shopPhone,
            boNumber: updatedLog.boNumber,
            partsReplaced: updatedLog.partsReplaced,
            parcelasTotais: companionTotal,
            parcelasPagas: companionCur,
            description: finalDesc,
          };
        }

        return log;
      })
    );

    // 2. Se houver parcelas dessa mesma série que estavam em maintenanceLogs, migra para expenseLogs
    setMaintenanceLogs((prevMaint) => {
      const companionsInMaint = prevMaint.filter((m) =>
        isSameInstallmentSeries(m, updatedLog, originalLog)
      );

      if (companionsInMaint.length > 0) {
        const migratedToExpense: ExpenseLog[] = companionsInMaint.map((m, idx) => {
          const mInst = extractInstallmentInfo(m.description, m.parcelasPagas, m.parcelasTotais);
          const companionCur = mInst?.current ?? m.parcelasPagas ?? (idx + 2);
          const companionTotal = targetTotal || mInst?.total || m.parcelasTotais || 1;
          const companionTag = companionTotal > 1 ? `(${companionCur}/${companionTotal})` : '';
          const finalDesc = newDescBase ? (companionTag ? `${newDescBase} ${companionTag}` : newDescBase) : m.description;

          return {
            id: `exp-migrated-${Date.now()}-${idx}`,
            vehicleId: m.vehicleId,
            date: m.date,
            type: updatedLog.type || m.type,
            category: updatedLog.category,
            scope: updatedLog.scope || m.scope,
            shopName: updatedLog.shopName || m.shopName,
            shopPhone: updatedLog.shopPhone || m.shopPhone,
            boNumber: updatedLog.boNumber || m.boNumber,
            partsReplaced: updatedLog.partsReplaced || m.partsReplaced,
            parcelasTotais: companionTotal,
            parcelasPagas: companionCur,
            currentKm: m.currentKm,
            nextKm: m.nextKm,
            description: finalDesc,
            cost: m.cost,
          };
        });

        setExpenseLogs((prevExp) => [...prevExp, ...migratedToExpense]);
        return prevMaint.filter((m) => !companionsInMaint.some((c) => c.id === m.id));
      }

      return prevMaint;
    });
  };

  const handleUpdateFuel = (updatedLog: FuelLog) => {
    setFuelLogs((prev) => prev.map((log) => (log.id === updatedLog.id ? updatedLog : log)));
  };

  const handleSwitchMaintToExpense = (maintLog: MaintenanceLog, originalLog?: MaintenanceLog) => {
    // Localizar TODAS as parcelas semelhantes da mesma série/veículo
    const matchingMaint = maintenanceLogs.filter((m) =>
      m.id === maintLog.id || isSameInstallmentSeries(m, maintLog, originalLog)
    );

    const rawDesc = maintLog.description || '';
    const newDescBase = rawDesc
      .replace(/\(\s*\d+\s*(?:[\/]|de)\s*\d+\s*\)/gi, '')
      .replace(/\bparc(?:ela)?\.?\s*\d+\s*(?:[\/]|de)\s*\d+\b/gi, '')
      .replace(/\b\d+\s*[\/]\s*\d+\b/g, '')
      .replace(/\b\d+\s+de\s+\d+\b/gi, '')
      .trim();

    const targetTotal = maintLog.parcelasTotais || extractInstallmentInfo(maintLog.description)?.total;

    const convertedExpenses: ExpenseLog[] = matchingMaint.map((m, idx) => {
      const isTarget = m.id === maintLog.id;
      const mInst = extractInstallmentInfo(m.description, m.parcelasPagas, m.parcelasTotais);
      const cur = mInst?.current ?? m.parcelasPagas ?? (idx + 1);
      const tot = targetTotal || mInst?.total || m.parcelasTotais || matchingMaint.length;
      const tag = tot > 1 ? `(${cur}/${tot})` : '';
      const finalDesc = newDescBase ? (tag ? `${newDescBase} ${tag}` : newDescBase) : m.description;

      return {
        id: `exp-${Date.now()}-${idx}`,
        vehicleId: isTarget ? (maintLog.vehicleId || m.vehicleId) : m.vehicleId,
        date: isTarget ? (maintLog.date || m.date) : m.date,
        type: isTarget ? (maintLog.type || m.type) : m.type,
        category: isTarget ? (maintLog.category || m.category || 'Outros') : (m.category || 'Outros'),
        scope: isTarget ? (maintLog.scope || m.scope) : m.scope,
        description: isTarget ? (maintLog.description || finalDesc) : finalDesc,
        cost: isTarget ? (maintLog.cost ?? m.cost) : m.cost,
        currentKm: isTarget ? (maintLog.currentKm ?? m.currentKm) : m.currentKm,
        nextKm: isTarget ? (maintLog.nextKm ?? m.nextKm) : m.nextKm,
        shopName: isTarget ? (maintLog.shopName || m.shopName) : m.shopName,
        shopPhone: isTarget ? (maintLog.shopPhone || m.shopPhone) : m.shopPhone,
        boNumber: isTarget ? (maintLog.boNumber || m.boNumber) : m.boNumber,
        partsReplaced: isTarget ? (maintLog.partsReplaced || m.partsReplaced) : m.partsReplaced,
        parcelasPagas: cur,
        parcelasTotais: tot,
      };
    });

    setExpenseLogs((prev) => [...convertedExpenses, ...prev]);
    const matchingIds = new Set(matchingMaint.map((m) => m.id));
    setMaintenanceLogs((prev) => prev.filter((m) => !matchingIds.has(m.id)));

    if (maintLog.date) autoSwitchMonthToDate(maintLog.date);
  };

  const handleSwitchExpenseToMaint = (expenseLog: ExpenseLog, originalLog?: ExpenseLog) => {
    // Localizar TODAS as despesas semelhantes parceladas da mesma série/veículo
    const matchingExpenses = expenseLogs.filter((e) =>
      e.id === expenseLog.id || isSameInstallmentSeries(e, expenseLog, originalLog)
    );

    const rawDesc = expenseLog.description || '';
    const newDescBase = rawDesc
      .replace(/\(\s*\d+\s*(?:[\/]|de)\s*\d+\s*\)/gi, '')
      .replace(/\bparc(?:ela)?\.?\s*\d+\s*(?:[\/]|de)\s*\d+\b/gi, '')
      .replace(/\b\d+\s*[\/]\s*\d+\b/g, '')
      .replace(/\b\d+\s+de\s+\d+\b/gi, '')
      .trim();

    const targetTotal = extractInstallmentInfo(expenseLog.description)?.total || matchingExpenses.length;
    const inferred = inferMaintenanceCategoryAndScope(newDescBase || expenseLog.description);

    const convertedMaintLogs: MaintenanceLog[] = matchingExpenses.map((exp, idx) => {
      const isTarget = exp.id === expenseLog.id;
      const expInst = extractInstallmentInfo(exp.description);
      const cur = expInst?.current ?? (idx + 1);
      const tot = targetTotal || expInst?.total || matchingExpenses.length;
      const tag = tot > 1 ? `(${cur}/${tot})` : '';
      const finalDesc = newDescBase ? (tag ? `${newDescBase} ${tag}` : newDescBase) : exp.description;

      return {
        id: `maint-${Date.now()}-${idx}`,
        vehicleId: isTarget ? (expenseLog.vehicleId || exp.vehicleId) : exp.vehicleId,
        date: isTarget ? (expenseLog.date || exp.date) : exp.date,
        type: ((isTarget ? expenseLog.type : undefined) || exp.type || inferred.type) as any,
        category: (isTarget ? expenseLog.category : undefined) || exp.category || inferred.category,
        scope: (isTarget ? expenseLog.scope : undefined) || exp.scope || inferred.scope,
        description: isTarget ? (expenseLog.description || finalDesc) : finalDesc,
        cost: isTarget ? (expenseLog.cost ?? exp.cost) : exp.cost,
        currentKm: isTarget ? (expenseLog.currentKm ?? exp.currentKm) : exp.currentKm,
        nextKm: isTarget ? (expenseLog.nextKm ?? exp.nextKm) : exp.nextKm,
        shopName: isTarget ? (expenseLog.shopName || exp.shopName) : exp.shopName,
        shopPhone: isTarget ? (expenseLog.shopPhone || exp.shopPhone) : exp.shopPhone,
        boNumber: isTarget ? (expenseLog.boNumber || exp.boNumber) : exp.boNumber,
        partsReplaced: isTarget ? (expenseLog.partsReplaced || exp.partsReplaced) : exp.partsReplaced,
        parcelasPagas: cur,
        parcelasTotais: tot,
      };
    });

    setMaintenanceLogs((prev) => [...convertedMaintLogs, ...prev]);
    const matchingIds = new Set(matchingExpenses.map((e) => e.id));
    setExpenseLogs((prev) => prev.filter((e) => !matchingIds.has(e.id)));

    if (expenseLog.date) autoSwitchMonthToDate(expenseLog.date);
  };

  const handleShowDeleteConfirm = (title: string, description: string, onConfirm: () => void) => {
    setDeleteConfirm({ isOpen: true, title, description, onConfirm });
  };

  const handleUpdateMaintenance = (updatedLog: MaintenanceLog, originalLog?: MaintenanceLog) => {
    const rawUpdatedDesc = updatedLog.description || '';
    const newDescBase = rawUpdatedDesc
      .replace(/\(\s*\d+\s*(?:[\/]|de)\s*\d+\s*\)/gi, '')
      .replace(/\bparc(?:ela)?\.?\s*\d+\s*(?:[\/]|de)\s*\d+\b/gi, '')
      .replace(/\b\d+\s*[\/]\s*\d+\b/g, '')
      .replace(/\b\d+\s+de\s+\d+\b/gi, '')
      .trim();

    const targetTotal = updatedLog.parcelasTotais || extractInstallmentInfo(updatedLog.description)?.total;

    // 1. Atualizar registros em maintenanceLogs em massa
    setMaintenanceLogs((prev) =>
      prev.map((log) => {
        if (log.id === updatedLog.id) {
          return updatedLog;
        }

        const isCompanion = isSameInstallmentSeries(log, updatedLog, originalLog);
        if (isCompanion) {
          const candInst = extractInstallmentInfo(log.description, log.parcelasPagas, log.parcelasTotais);
          const companionCur = candInst?.current ?? log.parcelasPagas ?? 1;
          const companionTotal = targetTotal || candInst?.total || log.parcelasTotais || 1;
          const companionTag = companionTotal > 1 ? `(${companionCur}/${companionTotal})` : '';
          const finalDesc = newDescBase ? (companionTag ? `${newDescBase} ${companionTag}` : newDescBase) : log.description;

          return {
            ...log,
            type: updatedLog.type,
            category: updatedLog.category,
            scope: updatedLog.scope,
            shopName: updatedLog.shopName,
            shopPhone: updatedLog.shopPhone,
            boNumber: updatedLog.boNumber,
            partsReplaced: updatedLog.partsReplaced,
            parcelasTotais: companionTotal,
            parcelasPagas: companionCur,
            description: finalDesc,
          };
        }

        return log;
      })
    );

    // 2. Se houver parcelas dessa mesma série que estavam em expenseLogs, migra para maintenanceLogs
    setExpenseLogs((prevExpenses) => {
      const companionsInExpenses = prevExpenses.filter((e) =>
        isSameInstallmentSeries(e, updatedLog, originalLog)
      );

      if (companionsInExpenses.length > 0) {
        const migratedToMaint: MaintenanceLog[] = companionsInExpenses.map((exp, idx) => {
          const expInst = extractInstallmentInfo(exp.description);
          const companionCur = expInst?.current ?? (idx + 2);
          const companionTotal = targetTotal || expInst?.total || 1;
          const companionTag = companionTotal > 1 ? `(${companionCur}/${companionTotal})` : '';
          const finalDesc = newDescBase ? (companionTag ? `${newDescBase} ${companionTag}` : newDescBase) : exp.description;

          return {
            id: `maint-migrated-${Date.now()}-${idx}`,
            vehicleId: exp.vehicleId,
            date: exp.date,
            type: updatedLog.type,
            category: updatedLog.category,
            scope: updatedLog.scope,
            shopName: updatedLog.shopName,
            shopPhone: updatedLog.shopPhone,
            boNumber: updatedLog.boNumber,
            partsReplaced: updatedLog.partsReplaced,
            parcelasPagas: companionCur,
            parcelasTotais: companionTotal,
            description: finalDesc,
            cost: exp.cost,
          };
        });

        setMaintenanceLogs((prevMaint) => [...prevMaint, ...migratedToMaint]);
        return prevExpenses.filter((e) => !companionsInExpenses.some((c) => c.id === e.id));
      }

      return prevExpenses;
    });
  };

  const handleUpdateVistoria = (updatedLog: Vistoria) => {
    setVistorias((prev) => prev.map((log) => (log.id === updatedLog.id ? updatedLog : log)));
  };

  // Deletion Actions
  const handleDeleteFuel = (id: string) => {
    setFuelLogs((prev) => prev.filter((log) => log.id !== id));
  };

  const handleDeleteMaintenance = (id: string) => {
    setMaintenanceLogs((prev) => prev.filter((log) => log.id !== id));
  };

  const handleDeleteExpense = (id: string) => {
    setExpenseLogs((prev) => prev.filter((log) => log.id !== id));
  };

  const handleDeleteVehicle = (id: string) => {
    const v = vehicles.find((item) => item.id === id);
    if (v) {
      setVehiclePendingDelete(v);
    }
  };

  const handleConfirmDeleteVehicle = async () => {
    if (!vehiclePendingDelete) return;
    const vehicleToDelete = vehiclePendingDelete;
    const id = vehicleToDelete.id;

    try {
      // 1. Generate PDF with vistorias and photos
      const { doc, fileName, pdfDataUrl } = await generateVehiclePDF(
        vehicleToDelete,
        maintenanceLogs,
        expenseLogs,
        vistorias,
        fuelLogs
      );

      // 2. Download PDF file
      try {
        doc.save(fileName);
      } catch (saveErr) {
        console.warn('Could not auto-trigger browser download, PDF saved to contracts folder:', saveErr);
      }

      // 3. Save to Contratos Finalizados folder
      const payments = (vehicleToDelete.weeklyPayments || []).filter(isWeeklyPaymentPaid);
      const totalPaid = payments.reduce((acc, p) => acc + (p.amount || 0), 0);

      const newContract: FinalizedContract = {
        id: `contract-final-${Date.now()}`,
        vehicleId: vehicleToDelete.id,
        brand: vehicleToDelete.brand,
        model: vehicleToDelete.model,
        plate: vehicleToDelete.plate,
        driver: vehicleToDelete.driver,
        driverPhone: vehicleToDelete.driverPhone,
        terminationDate: new Date().toLocaleDateString('pt-BR'),
        pdfFileName: fileName,
        pdfDataUrl,
        totalPaid,
        documentsCount: vehicleToDelete.documents?.length || 0,
        maintenanceCount: maintenanceLogs.filter((m) => m.vehicleId === id).length,
        viewed: false
      };

      setFinalizedContracts((prev) => [newContract, ...prev]);

      // 4. Remove vehicle and its logs
      setVehicles((prev) => prev.filter((v) => v.id !== id));
      setFuelLogs((prev) => prev.filter((log) => log.vehicleId !== id));
      setMaintenanceLogs((prev) => prev.filter((log) => log.vehicleId !== id));
      setExpenseLogs((prev) => prev.filter((log) => log.vehicleId !== id));
      setVistorias((prev) => prev.filter((log) => log.vehicleId !== id));

      setDeleteToastMsg(`Veículo ${vehicleToDelete.brand} ${vehicleToDelete.model} (${vehicleToDelete.plate}) foi excluído com sucesso! Relatório arquivado na pasta 'Contratos Finalizados'.`);
      setTimeout(() => setDeleteToastMsg(null), 6000);
    } catch (err) {
      console.error('Erro ao gerar PDF e excluir veículo:', err);
      setVehicles((prev) => prev.filter((v) => v.id !== id));
      setDeleteToastMsg(`Veículo ${vehicleToDelete.brand} (${vehicleToDelete.plate}) excluído com sucesso.`);
      setTimeout(() => setDeleteToastMsg(null), 5000);
    } finally {
      setVehiclePendingDelete(null);
    }
  };

  const handleConfirmFinalizeContract = async (settlement?: CaucaoSettlementData, isPreFinalize = false) => {
    if (!vehiclePendingFinalize) return;
    const targetVehicle = vehiclePendingFinalize;
    const id = targetVehicle.id;

    try {
      const payments = (targetVehicle.weeklyPayments || []).filter(isWeeklyPaymentPaid);
      const totalPaid = payments.reduce((acc, p) => acc + (p.amount || 0), 0);
      const todayIso = getTodayIsoLocal();
      const returnIso = settlement?.returnDate || todayIso;
      const due30DateObj = new Date(`${returnIso}T12:00:00`);
      due30DateObj.setDate(due30DateObj.getDate() + 30);
      const dueDate30Days = due30DateObj.toISOString().split('T')[0];

      const effectiveSettlement: CaucaoSettlementData = settlement || {
        caucaoOriginal: targetVehicle.caucaoValor || 0,
        descontoAluguelPendente: 0,
        descontoAvarias: 0,
        descontoLavagem: 0,
        descontoCombustivel: 0,
        descontoMultas: 0,
        descontoPedagios: 0,
        observacoesAcerto: '',
        saldoFinal: targetVehicle.caucaoValor || 0,
        returnDate: returnIso,
      };

      const vehicleSnapshot: Partial<Vehicle> = {
        brand: targetVehicle.brand,
        model: targetVehicle.model,
        plate: targetVehicle.plate,
        year: targetVehicle.year,
        color: targetVehicle.color,
        rentalCompany: targetVehicle.rentalCompany,
        driver: targetVehicle.driver,
        driverPhone: targetVehicle.driverPhone,
        tenantCpfCnpj: targetVehicle.tenantCpfCnpj,
        tenantRg: targetVehicle.tenantRg,
        tenantCnh: targetVehicle.tenantCnh,
        tenantEmail: targetVehicle.tenantEmail,
        tenantAddress: targetVehicle.tenantAddress,
        driverCnhExpiration: targetVehicle.driverCnhExpiration,
        driverBirthDate: targetVehicle.driverBirthDate,
        driverCnhPhotoUrl: targetVehicle.driverCnhPhotoUrl,
        driverAddressProofUrl: targetVehicle.driverAddressProofUrl,
        startDate: targetVehicle.startDate,
        endDate: returnIso,
        contractNumber: targetVehicle.contractNumber,
        weeklyPayments: targetVehicle.weeklyPayments,
        valorSemanal: targetVehicle.valorSemanal,
        valorRecebido: targetVehicle.valorRecebido,
        caucaoValor: targetVehicle.caucaoValor,
        caucaoData: targetVehicle.caucaoData,
        caucaoObservacoes: targetVehicle.caucaoObservacoes,
        promisePayments: targetVehicle.promisePayments,
        paymentPromises: targetVehicle.paymentPromises,
        fines: (targetVehicle.fines || []).filter((f) => doesFineBelongToDriver(f, targetVehicle.driver)),
        documents: targetVehicle.documents,
        currentKm: targetVehicle.currentKm,
        initialKm: targetVehicle.initialKm,
        fuelLevel: targetVehicle.fuelLevel,
        seguro: targetVehicle.seguro,
        ipva: targetVehicle.ipva,
      };

      const vehicleSinistrosSnapshot = sinistroLogs.filter((s) => s.vehicleId === id);
      const newContractId = `contract-final-${Date.now()}`;

      if (isPreFinalize) {
        // 1º MOMENTO: Gera o Termo de Encerramento de Contrato (prévia detalhada a pagar/receber) + ativa push de 30 dias
        requestNotificationPermission().catch(() => false);
        const resPdf = await generateTermoEncerramentoPDF(targetVehicle, effectiveSettlement, {
          returnDate: returnIso,
          dueDate30Days,
        });

        try {
          resPdf.doc.save(resPdf.fileName);
        } catch (saveErr) {
          console.warn('Could not auto-trigger browser download:', saveErr);
        }

        const preFinalizedContract: FinalizedContract = {
          id: newContractId,
          vehicleId: id,
          brand: targetVehicle.brand,
          model: targetVehicle.model,
          plate: targetVehicle.plate,
          driver: targetVehicle.driver || 'Não informado',
          driverPhone: targetVehicle.driverPhone,
          startDate: targetVehicle.startDate,
          endDate: returnIso,
          terminationDate: new Date(`${returnIso}T12:00:00`).toLocaleDateString('pt-BR'),
          pdfFileName: resPdf.fileName,
          pdfDataUrl: resPdf.pdfDataUrl,
          preFinalizePdfFileName: resPdf.fileName,
          preFinalizePdfDataUrl: resPdf.pdfDataUrl,
          totalPaid,
          documentsCount: targetVehicle.documents?.length || 0,
          maintenanceCount: maintenanceLogs.filter((m) => m.vehicleId === id).length,
          viewed: false,
          status: 'pre_finalized',
          returnDate: returnIso,
          dueDate30Days,
          settlement: effectiveSettlement,
          initialSettlement: effectiveSettlement,
          lateDebits: [],
          vehicleSnapshot,
          sinistroLogsSnapshot: vehicleSinistrosSnapshot,
        };

        lastUpdateTimestampRef.current['finalizedContracts'] = Date.now();
        setFinalizedContracts((prev) => [preFinalizedContract, ...prev]);

        await schedule30DayQuitationReminder({
          contractId: newContractId,
          vehicleLabel: `${targetVehicle.brand} ${targetVehicle.model} (${targetVehicle.plate})`,
          driverName: targetVehicle.driver || 'Motorista',
          dueDate30DaysIso: dueDate30Days,
          saldoFinal: effectiveSettlement.saldoFinal,
        });
      } else {
        // FINALIZAÇÃO DEFINITIVA IMEDIATA: Gera direto o Termo de Encerramento e Quitação de Débitos
        const resPdf = await generateTermoQuitacaoPDF(
          targetVehicle,
          maintenanceLogs,
          expenseLogs,
          vistorias,
          fuelLogs,
          {
            settlement: effectiveSettlement,
            initialSettlement: effectiveSettlement,
            lateDebits: [],
            sinistroLogs,
            returnDate: returnIso,
            dueDate30Days,
            quitationDate: todayIso,
          }
        );

        try {
          resPdf.doc.save(resPdf.fileName);
        } catch (saveErr) {
          console.warn('Could not auto-trigger browser download:', saveErr);
        }

        const newContract: FinalizedContract = {
          id: newContractId,
          vehicleId: id,
          brand: targetVehicle.brand,
          model: targetVehicle.model,
          plate: targetVehicle.plate,
          driver: targetVehicle.driver || 'Não informado',
          driverPhone: targetVehicle.driverPhone,
          startDate: targetVehicle.startDate,
          endDate: returnIso,
          terminationDate: new Date().toLocaleDateString('pt-BR'),
          pdfFileName: resPdf.fileName,
          pdfDataUrl: resPdf.pdfDataUrl,
          totalPaid,
          documentsCount: targetVehicle.documents?.length || 0,
          maintenanceCount: maintenanceLogs.filter((m) => m.vehicleId === id).length,
          viewed: false,
          status: 'finalized',
          returnDate: returnIso,
          dueDate30Days,
          settlement: effectiveSettlement,
          initialSettlement: effectiveSettlement,
          lateDebits: [],
          vehicleSnapshot,
          sinistroLogsSnapshot: vehicleSinistrosSnapshot,
        };

        lastUpdateTimestampRef.current['finalizedContracts'] = Date.now();
        setFinalizedContracts((prev) => [newContract, ...prev]);
      }

      // Sempre preserva apenas o CRLV no card do veículo para liberar espaço limpo ao novo motorista
      const remainingDocs = (targetVehicle.documents || []).filter((d) => d.category === 'CRLV');

      // Preserve Locatário in contacts list
      if (targetVehicle.driver && targetVehicle.driver.trim()) {
        setContacts((prev) => {
          const cleanP = (targetVehicle.driverPhone || '').replace(/\D/g, '');
          const existing = prev.find(
            (c) =>
              c.name.toLowerCase().trim() === targetVehicle.driver.toLowerCase().trim() ||
              (cleanP && c.phone.includes(cleanP))
          );
          if (existing) {
            return prev.map((c) =>
              c.id === existing.id
                ? { ...c, activeVehiclePlate: undefined, birthDate: targetVehicle.driverBirthDate || c.birthDate }
                : c
            );
          }
          return [
            {
              id: `cnt-${Date.now()}`,
              name: targetVehicle.driver,
              phone: targetVehicle.driverPhone || '',
              region: 'Locatário',
              cnhExpiration: targetVehicle.driverCnhExpiration,
              birthDate: targetVehicle.driverBirthDate,
              cnhPhotoUrl: targetVehicle.driverCnhPhotoUrl,
              addressProofUrl: targetVehicle.driverAddressProofUrl
            },
            ...prev
          ];
        });
      }

      // Preserve driver rental snapshot in vehicle.driverHistory
      const settlementNote = settlement
        ? [
            settlement.observacoesAcerto?.trim(),
            `Acerto Caução: Depósito R$ ${settlement.caucaoOriginal.toFixed(2)} | Aluguel pendente R$ ${settlement.descontoAluguelPendente.toFixed(2)} | Avarias R$ ${settlement.descontoAvarias.toFixed(2)} | Lavagem R$ ${(settlement.descontoLavagem || 0).toFixed(2)} | Combustível R$ ${settlement.descontoCombustivel.toFixed(2)} | Multas R$ ${settlement.descontoMultas.toFixed(2)} | Pedágios R$ ${(settlement.descontoPedagios || 0).toFixed(2)} | Saldo Final R$ ${settlement.saldoFinal.toFixed(2)}`
          ].filter(Boolean).join(' • ')
        : targetVehicle.caucaoObservacoes;

      const paidContractPayments = (targetVehicle.weeklyPayments || [])
        .filter(isWeeklyPaymentPaid)
        .map((p) => ({ ...p }));

      const targetForSnapshot: Vehicle = {
        ...targetVehicle,
        fines: (targetVehicle.fines || []).filter((f) => doesFineBelongToDriver(f, targetVehicle.driver)),
        weeklyPayments: paidContractPayments,
        valorRecebido: targetVehicle.valorRecebido || 0,
        caucaoObservacoes: settlementNote || targetVehicle.caucaoObservacoes,
      };

      const shouldArchiveHistory = Boolean(
        (targetVehicle.driver && targetVehicle.driver.trim()) ||
        (targetVehicle.weeklyPayments && targetVehicle.weeklyPayments.length > 0) ||
        (targetVehicle.valorRecebido && targetVehicle.valorRecebido > 0) ||
        targetVehicle.startDate ||
        (targetVehicle.caucaoValor && targetVehicle.caucaoValor > 0)
      );
      const historySnapshot = shouldArchiveHistory
        ? createDriverHistorySnapshot(targetForSnapshot, 'finalized', returnIso)
        : null;
      const updatedDriverHistory = historySnapshot
        ? [historySnapshot, ...(targetVehicle.driverHistory || [])]
        : targetVehicle.driverHistory;

      // Libera o veículo para novo motorista: zera multas e valores de avarias, preservando histórico, CRLV, manutenção e pneus
      const updatedVehicle: Vehicle = {
        ...targetVehicle,
        tires: targetVehicle.tires ? [...targetVehicle.tires] : [],
        tireSize: targetVehicle.tireSize,
        fines: [],
        driver: '',
        driverPhone: '',
        contractNumber: '',
        startDate: '',
        endDate: '',
        weeklyPayments: [],
        valorRecebido: 0,
        autoGeneratedPaymentMonths: [],
        paymentDayOfWeek: undefined,
        dueDay: '',
        caucaoValor: 0,
        caucaoData: '',
        caucaoObservacoes: '',
        promisePayments: [],
        paymentPromises: [],
        tenantCpfCnpj: '',
        tenantRg: '',
        tenantCnh: '',
        tenantEmail: '',
        tenantAddress: '',
        driverCnhExpiration: '',
        driverBirthDate: '',
        driverCnhPhotoUrl: '',
        driverAddressProofUrl: '',
        documents: remainingDocs,
        driverHistory: updatedDriverHistory,
      };

      lastUpdateTimestampRef.current[id] = Date.now();
      setVehicles((prev) => prev.map((v) => (v.id === id ? updatedVehicle : v)));

      // Zera registros/valores de avarias (sinistros) e lançamentos de multas/avarias do veículo ao finalizar contrato;
      // manutenção preventiva/corretiva e pneus permanecem intactos a caráter informativo para os próximos motoristas.
      setSinistroLogs((prev) => prev.filter((s) => s.vehicleId !== id));
      setExpenseLogs((prev) =>
        prev.filter(
          (e) =>
            !(
              e.vehicleId === id &&
              (e.category === 'Multa' ||
                e.category === 'Avaria' ||
                /\b(multa|avaria)\b/i.test(e.description || ''))
            )
        )
      );
      setMaintenanceLogs((prev) =>
        prev.map((m) =>
          m.vehicleId === id && (m.type === 'Batida/Acidente' || m.category?.includes('Batida'))
            ? { ...m, cost: 0 }
            : m
        )
      );

      if (isPreFinalize) {
        const dueBR = new Date(`${dueDate30Days}T12:00:00`).toLocaleDateString('pt-BR');
        sendAppNotification(`📋 Termo de Encerramento Gerado: ${targetVehicle.brand} (${targetVehicle.plate})`, {
          body: `Prévia salva e carro liberado! Lembrete de 30 dias ativado para ${dueBR} (Quitação e devolução de caução).`,
          eventKey: 'contract_pre_finalized',
        });
        setDeleteToastMsg(`Termo de Encerramento gerado e baixado! O carro ${targetVehicle.plate} foi liberado para novo motorista e o lembrete push de 30 dias foi ativado para ${dueBR}.`);
      } else {
        sendAppNotification(`📁 Termo de Quitação Emitido: ${targetVehicle.brand} (${targetVehicle.plate})`, {
          body: `Termo de Encerramento e Quitação de Débitos de ${targetVehicle.driver || 'motorista'} arquivado em Contratos Finalizados.`,
          eventKey: 'contract_finalized',
        });
        setDeleteToastMsg(`Termo de Encerramento e Quitação de Débitos do veículo ${targetVehicle.brand} ${targetVehicle.model} (${targetVehicle.plate}) gerado e arquivado com sucesso!`);
      }
      setTimeout(() => setDeleteToastMsg(null), 6500);
    } catch (err) {
      console.error('Erro ao processar acerto/finalização:', err);
      setDeleteToastMsg('Erro ao processar finalização. Tente novamente.');
      setTimeout(() => setDeleteToastMsg(null), 4000);
    } finally {
      setVehiclePendingFinalize(null);
    }
  };

  const recalculateSettlementWithLateDebits = (
    contract: FinalizedContract,
    updatedDebits: LateContractDebit[]
  ): CaucaoSettlementData => {
    const base: CaucaoSettlementData = contract.initialSettlement || contract.settlement || {
      caucaoOriginal: 0,
      descontoAluguelPendente: 0,
      descontoAvarias: 0,
      descontoLavagem: 0,
      descontoCombustivel: 0,
      descontoMultas: 0,
      descontoPedagios: 0,
      observacoesAcerto: '',
      saldoFinal: 0,
    };
    const sumCat = (cat: LateContractDebit['category']) =>
      updatedDebits.filter((d) => d.category === cat).reduce((s, d) => s + (d.amount || 0), 0);

    const baseDiscounts =
      (base.descontoAluguelPendente || 0) +
      (base.descontoAvarias || 0) +
      (base.descontoLavagem || 0) +
      (base.descontoCombustivel || 0) +
      (base.descontoMultas || 0) +
      (base.descontoPedagios || 0);
    const creditAdjustment =
      typeof base.surplusRentCredit === 'number'
        ? base.surplusRentCredit
        : Number(((base.saldoFinal ?? (base.caucaoOriginal - baseDiscounts)) - (base.caucaoOriginal - baseDiscounts)).toFixed(2));

    const next: CaucaoSettlementData = {
      ...base,
      descontoAvarias: Number((base.descontoAvarias + sumCat('Avaria')).toFixed(2)),
      descontoLavagem: Number(((base.descontoLavagem || 0) + sumCat('Lavagem')).toFixed(2)),
      descontoCombustivel: Number((base.descontoCombustivel + sumCat('Combustível')).toFixed(2)),
      descontoMultas: Number((base.descontoMultas + sumCat('Multa')).toFixed(2)),
      descontoPedagios: Number(((base.descontoPedagios || 0) + sumCat('Pedágio') + sumCat('Outros')).toFixed(2)),
      surplusRentCredit: creditAdjustment > 0 ? creditAdjustment : base.surplusRentCredit,
      saldoFinal: 0,
    };

    const totalDiscounts =
      next.descontoAluguelPendente +
      next.descontoAvarias +
      (next.descontoLavagem || 0) +
      next.descontoCombustivel +
      next.descontoMultas +
      (next.descontoPedagios || 0);
    next.saldoFinal = Number((next.caucaoOriginal + creditAdjustment - totalDiscounts).toFixed(2));
    return next;
  };

  const handleAddLateDebitToContract = (contractId: string, debit: LateContractDebit) => {
    lastUpdateTimestampRef.current['finalizedContracts'] = Date.now();
    setFinalizedContracts((prev) =>
      prev.map((c) => {
        if (c.id !== contractId) return c;
        const nextDebits = [debit, ...(c.lateDebits || [])];
        const nextSettlement = recalculateSettlementWithLateDebits(c, nextDebits);
        return {
          ...c,
          initialSettlement: c.initialSettlement || c.settlement,
          lateDebits: nextDebits,
          settlement: nextSettlement,
        };
      })
    );
    setDeleteToastMsg(`Lançamento [${debit.category}] adicionado ao contrato e saldo da caução recalculado!`);
    setTimeout(() => setDeleteToastMsg(null), 4000);
  };

  const handleRemoveLateDebitFromContract = (contractId: string, debitId: string) => {
    lastUpdateTimestampRef.current['finalizedContracts'] = Date.now();
    setFinalizedContracts((prev) =>
      prev.map((c) => {
        if (c.id !== contractId) return c;
        const nextDebits = (c.lateDebits || []).filter((d) => d.id !== debitId);
        const nextSettlement = recalculateSettlementWithLateDebits(c, nextDebits);
        return {
          ...c,
          lateDebits: nextDebits,
          settlement: nextSettlement,
        };
      })
    );
  };

  const handleCompleteQuitationContract = async (contractId: string) => {
    const targetContract = finalizedContracts.find((c) => c.id === contractId);
    if (!targetContract) return;

    try {
      const liveVehicle = vehicles.find((v) => v.id === targetContract.vehicleId);
      const snap = targetContract.vehicleSnapshot || {};
      const reconstructedVehicle: Vehicle = {
        id: targetContract.vehicleId,
        brand: snap.brand || targetContract.brand,
        model: snap.model || targetContract.model,
        plate: snap.plate || targetContract.plate,
        year: snap.year || liveVehicle?.year || new Date().getFullYear(),
        color: snap.color || liveVehicle?.color || '',
        rentalCompany: snap.rentalCompany || liveVehicle?.rentalCompany || '',
        startDate: snap.startDate || targetContract.startDate || '',
        endDate: snap.endDate || targetContract.returnDate || targetContract.endDate || '',
        valorRecebido: snap.valorRecebido ?? liveVehicle?.valorRecebido ?? 0,
        valorSemanal: snap.valorSemanal ?? liveVehicle?.valorSemanal ?? 0,
        financiamento: liveVehicle?.financiamento || 0,
        seguro: snap.seguro ?? liveVehicle?.seguro ?? 0,
        ipva: snap.ipva ?? liveVehicle?.ipva ?? 0,
        manutencaoPreventiva: liveVehicle?.manutencaoPreventiva || 0,
        currentKm: snap.currentKm ?? liveVehicle?.currentKm ?? 0,
        initialKm: snap.initialKm,
        fuelLevel: snap.fuelLevel ?? 8,
        driver: snap.driver || targetContract.driver,
        driverPhone: snap.driverPhone || targetContract.driverPhone || '',
        contractNumber: snap.contractNumber || '',
        weeklyPayments: snap.weeklyPayments || [],
        fines: snap.fines || [],
        documents: snap.documents || [],
        caucaoValor: snap.caucaoValor ?? 0,
        caucaoData: snap.caucaoData || '',
        caucaoObservacoes: snap.caucaoObservacoes || '',
        promisePayments: snap.promisePayments || [],
        tenantCpfCnpj: snap.tenantCpfCnpj,
        tenantRg: snap.tenantRg,
        tenantCnh: snap.tenantCnh,
        tenantEmail: snap.tenantEmail,
        tenantAddress: snap.tenantAddress,
        driverCnhExpiration: snap.driverCnhExpiration,
        driverBirthDate: snap.driverBirthDate,
        driverCnhPhotoUrl: snap.driverCnhPhotoUrl,
        driverAddressProofUrl: snap.driverAddressProofUrl,
      };

      const quitationIso = getTodayIsoLocal();
      const resPdf = await generateTermoQuitacaoPDF(
        reconstructedVehicle,
        maintenanceLogs,
        expenseLogs,
        vistorias,
        fuelLogs,
        {
          settlement: targetContract.settlement,
          initialSettlement: targetContract.initialSettlement || targetContract.settlement,
          lateDebits: targetContract.lateDebits || [],
          sinistroLogs: targetContract.sinistroLogsSnapshot ?? sinistroLogs,
          returnDate: targetContract.returnDate,
          dueDate30Days: targetContract.dueDate30Days,
          quitationDate: quitationIso,
        }
      );

      try {
        resPdf.doc.save(resPdf.fileName);
      } catch (saveErr) {
        console.warn('Could not auto-trigger browser download:', saveErr);
      }

      lastUpdateTimestampRef.current['finalizedContracts'] = Date.now();
      setFinalizedContracts((prev) =>
        prev.map((c) =>
          c.id === contractId
            ? {
                ...c,
                status: 'finalized',
                terminationDate: new Date(`${quitationIso}T12:00:00`).toLocaleDateString('pt-BR'),
                pdfFileName: resPdf.fileName,
                pdfDataUrl: resPdf.pdfDataUrl,
                viewed: true,
              }
            : c
        )
      );

      await cancel30DayQuitationReminder(contractId);

      sendAppNotification(`✅ Termo de Quitação Emitido: ${targetContract.brand} (${targetContract.plate})`, {
        body: `Contrato de ${targetContract.driver} consolidado com sucesso e arquivado em Contratos Quitados.`,
        eventKey: 'contract_finalized',
      });
      setDeleteToastMsg(`Termo de Encerramento e Quitação de Débitos de ${targetContract.driver} (${targetContract.plate}) gerado e salvo com sucesso!`);
      setTimeout(() => setDeleteToastMsg(null), 6000);
    } catch (err) {
      console.error('Erro ao gerar Termo de Quitação:', err);
      setDeleteToastMsg('Erro ao gerar Termo de Quitação. Tente novamente.');
      setTimeout(() => setDeleteToastMsg(null), 4000);
    }
  };

  const handleSaveVistoria = async (vistoria: Vistoria, pdfDataUrl?: string, pdfFileName?: string) => {
    knownVistoriaIdsRef.current.add(vistoria.id);
    const plateNormalized = (vistoria.vehiclePlate || '').replace(/[^A-Z0-9]/gi, '').toUpperCase();
    const targetVehicle = vehicles.find(v => 
      v.id === vistoria.vehicleId || 
      (plateNormalized && v.plate.replace(/[^A-Z0-9]/gi, '').toUpperCase() === plateNormalized)
    ) || vehicles[0];

    const enrichedVistoria: Vistoria = {
      ...vistoria,
      vehicleId: targetVehicle ? targetVehicle.id : vistoria.vehicleId,
      vehiclePlate: targetVehicle ? targetVehicle.plate : vistoria.vehiclePlate,
      status: vistoria.status || 'pending'
    };

    setVistorias((prev) => {
      // Remove any requested placeholder matching reqId or vehicle (unless saving a requested placeholder itself)
      const filtered = prev.filter(v => {
        if (v.id === enrichedVistoria.id) return false;
        if (enrichedVistoria.reqId && v.reqId === enrichedVistoria.reqId) return false;
        if (enrichedVistoria.status !== 'requested' && v.id.startsWith('requested-') && v.vehicleId === enrichedVistoria.vehicleId && v.type === enrichedVistoria.type) return false;
        return true;
      });
      return [enrichedVistoria, ...filtered];
    });

    if (!targetVehicle) return;

    const typeLabel = vistoria.type ? ` (${vistoria.type})` : '';
    const formattedDate = new Date((vistoria.date || new Date().toISOString().split('T')[0]) + 'T12:00:00').toLocaleDateString('pt-BR');
    let finalDocName = pdfFileName || `Vistoria${typeLabel} - ${formattedDate}.pdf`;
    let finalDataUrl = pdfDataUrl;

    if (!finalDataUrl && vistoria.status !== 'requested') {
      try {
        const generated = await generateVistoriaPDF(targetVehicle, vistoria);
        finalDataUrl = generated.pdfDataUrl;
        finalDocName = generated.fileName;
      } catch (err) {
        console.error("Erro ao gerar PDF da Vistoria", err);
      }
    }

    if (vistoria.status !== 'requested') {
      sendAppNotification(`📋 Vistoria Registrada: ${targetVehicle.brand} (${targetVehicle.plate})`, {
        body: `Vistoria de ${vistoria.type || 'Rotina'} concluída com sucesso e anexada aos documentos do veículo.`,
        eventKey: 'vistoria_completed',
      });
    }

    lastUpdateTimestampRef.current[enrichedVistoria.vehicleId] = Date.now();
    setVehicles((prev) =>
      prev.map((v) => {
        if (v.id === enrichedVistoria.vehicleId) {
          const existingDocs = v.documents || [];
          let updatedDocs = existingDocs;
          if (vistoria.status !== 'requested') {
            const vistoriaDoc: VehicleDocument = {
              id: `doc-vist-${vistoria.id}-${Date.now()}`,
              name: finalDocName,
              category: 'Vistoria',
              uploadDate: vistoria.date || new Date().toISOString().split('T')[0],
              fileSize: finalDataUrl ? 'Documento PDF' : (vistoria.photos && vistoria.photos.length > 0 ? `${vistoria.photos.length} foto(s)` : 'Checklist Ok'),
              fileType: finalDataUrl ? 'pdf' : (vistoria.photos && vistoria.photos.length > 0 ? 'image' : 'pdf'),
              contentUrl: finalDataUrl || (vistoria.photos && vistoria.photos.length > 0 ? vistoria.photos[0] : undefined)
            };
            const withoutOldForSameVistoria = existingDocs.filter((d) => !d.id.startsWith(`doc-vist-${vistoria.id}-`));
            updatedDocs = [vistoriaDoc, ...withoutOldForSameVistoria];
          }

          const kmUpdate = (vistoria.km && vistoria.km > 0) ? {
            currentKm: vistoria.km,
            preventiveMaintCurrentKm: vistoria.km
          } : {};

          return {
            ...v,
            ...kmUpdate,
            nextVistoriaDate: vistoria.status === 'requested' ? v.nextVistoriaDate : undefined,
            documents: updatedDocs
          };
        }
        return v;
      })
    );
  };

  const handleApproveVistoria = async (vistoria: Vistoria) => {
    const approvalDate = new Date().toLocaleDateString('pt-BR') + ' às ' + new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    const targetVehicle = vehicles.find(v => v.id === vistoria.vehicleId || (vistoria.vehiclePlate && v.plate.replace(/[^A-Z0-9]/gi, '').toUpperCase() === vistoria.vehiclePlate.replace(/[^A-Z0-9]/gi, '').toUpperCase()));
    
    const approvedVistoria: Vistoria = {
      ...vistoria,
      status: 'approved',
      approvedAt: approvalDate,
      vehiclePlate: vistoria.vehiclePlate || targetVehicle?.plate
    };

    let approvedPdfUrl = vistoria.pdfDataUrl;
    let approvedPdfName = `Vistoria Aprovada (${approvedVistoria.type || 'Geral'}) - ${new Date(approvedVistoria.date + 'T12:00:00').toLocaleDateString('pt-BR').replace(/\//g, '-')}.pdf`;

    if (targetVehicle) {
      try {
        const { fileName, pdfDataUrl } = await generateVistoriaPDF(targetVehicle, approvedVistoria);
        approvedPdfUrl = pdfDataUrl;
        approvedPdfName = fileName;
        approvedVistoria.pdfDataUrl = pdfDataUrl;
      } catch (err) {
        console.error('Erro ao gerar PDF de aprovação da vistoria:', err);
      }
    }

    // Update in vistorias state
    setVistorias(prev => {
      const nextVistorias = prev.map(v => v.id === vistoria.id ? approvedVistoria : v);
      if (isCloudConnectionAllowed && !isPreview && !isQuotaExhausted && assertCloudConnectionAllowed('approveVistoria')) {
        try {
          setDoc(doc(db, 'fleetData', 'main'), sanitizeForCloud({
            vistorias: cleanVistoriasForCloud(nextVistorias),
            updatedAt: new Date().toISOString()
          }), { merge: true }).catch((err: any) => {
            if (err?.message?.includes('quota') || err?.code === 'resource-exhausted') return;
            console.warn('Direct approved vistoria cloud sync error:', err);
          });
        } catch (err) {
          console.warn('Direct approved vistoria cloud sync skipped:', err);
        }
      }
      return nextVistorias;
    });

    if (targetVehicle) {
      const vistoriaDoc: VehicleDocument = {
        id: `doc-vist-approved-${vistoria.id}`,
        name: approvedPdfName,
        category: 'Vistoria',
        uploadDate: vistoria.date || new Date().toISOString().split('T')[0],
        fileSize: 'Laudo Aprovado PDF',
        fileType: 'pdf',
        contentUrl: approvedPdfUrl
      };

      setVehicles(prev => {
        const nextVehicles = prev.map(v => {
          if (v.id === targetVehicle.id) {
            const cleanDocs = (v.documents || []).filter(d => !d.id.includes(vistoria.id));
            return {
              ...v,
              documents: [vistoriaDoc, ...cleanDocs]
            };
          }
          return v;
        });

        if (isCloudConnectionAllowed && !isPreview && !isQuotaExhausted && assertCloudConnectionAllowed('approveVistoriaVehicle')) {
          try {
            setDoc(doc(db, 'fleetData', 'main'), sanitizeForCloud({
              vehicles: cleanVehiclesForCloud(nextVehicles),
              updatedAt: new Date().toISOString()
            }), { merge: true }).catch((err: any) => {
              if (err?.message?.includes('quota') || err?.code === 'resource-exhausted') return;
              console.warn('Direct vehicle vistoria approval cloud sync error:', err);
            });
          } catch (err) {
            console.warn('Direct vehicle vistoria approval cloud sync skipped:', err);
          }
        }

        return nextVehicles;
      });

      sendAppNotification(`✅ Vistoria Aprovada & Arquivada: ${targetVehicle.brand} (${targetVehicle.plate})`, {
        body: `Laudo de vistoria (${approvedVistoria.type || 'Geral'}) aprovado e arquivado com sucesso junto a todos os documentos e contratos.`,
        eventKey: 'vistoria_approved',
      });
    }

    setDeleteToastMsg(`Vistoria aprovada com sucesso! Arquivada na pasta de Documentos, Contratos e Vistorias.`);
    setTimeout(() => setDeleteToastMsg(null), 5000);
  };

  const handleDeleteVistoria = async (id: string) => {
    const targetVist = vistorias.find((v) => v.id === id);
    const reqToken = targetVist?.reqId || (id.startsWith('requested-') ? id.replace('requested-', '') : '');

    deletedVistoriaIdsRef.current.add(id);
    if (reqToken) {
      deletedVistoriaIdsRef.current.add(reqToken);
      deletedVistoriaIdsRef.current.add(`requested-${reqToken}`);
    }

    // 1. Instantly update React state so UI responds immediately
    const nextVistorias = vistorias.filter((v) => v.id !== id && (!reqToken || v.reqId !== reqToken) && v.id !== `requested-${reqToken}`);
    setVistorias(nextVistorias);
    saveToCloud('vistorias', nextVistorias);

    const nextVehicles = vehicles.map((v) => ({
      ...v,
      documents: (v.documents || []).filter((d) => {
        if (d.category === 'Vistoria' && (d.id.includes(id) || d.id === id)) return false;
        if (d.id === `doc-vist-${id}` || d.id === id) return false;
        return true;
      })
    }));
    setVehicles(nextVehicles);
    saveToCloud('vehicles', nextVehicles);

    setDeleteToastMsg('Vistoria excluída com sucesso.');
    setTimeout(() => setDeleteToastMsg(null), 3000);

    // 2. Delete from Firestore collections in background (parallel)
    if (isCloudConnectionAllowed && !isPreview && !isQuotaExhausted && assertCloudConnectionAllowed('deleteVistoria')) {
      try {
        Promise.allSettled([
          deleteDoc(doc(db, 'completedVistorias', id)),
          reqToken ? deleteDoc(doc(db, 'completedVistorias', reqToken)) : Promise.resolve(),
          reqToken ? deleteDoc(doc(db, 'vistoriaRequests', reqToken)) : Promise.resolve(),
          reqToken ? deleteDoc(doc(db, 'completedVistorias', `requested-${reqToken}`)) : Promise.resolve(),
          deleteDoc(doc(db, 'vehicleDocuments', `doc-vist-${id}`))
        ]).catch((err) => {
          if (err?.message?.includes('quota') || err?.code === 'resource-exhausted') {
            setIsQuotaExhausted(true);
            console.warn('Quota exhausted, further writes disabled.');
          }
        });
      } catch (err) {
        console.warn('Skipping vistoria delete in cloud:', err);
      }
    }
  };

  const handleDeleteAllVistoriasForVehicle = (vehicleId: string) => {
    const veh = vehicles.find(v => v.id === vehicleId);
    const targetPlate = veh?.plate ? veh.plate.replace(/[^A-Z0-9]/gi, '').toUpperCase() : '';

    const targetVistorias = vistorias.filter((v) => {
      if (v.vehicleId === vehicleId) return true;
      if (targetPlate && v.vehiclePlate && v.vehiclePlate.replace(/[^A-Z0-9]/gi, '').toUpperCase() === targetPlate) return true;
      return false;
    });

    if (targetVistorias.length === 0) {
      setDeleteToastMsg('Nenhuma vistoria para excluir neste veículo.');
      setTimeout(() => setDeleteToastMsg(null), 2500);
      return;
    }

    targetVistorias.forEach((v) => {
      deletedVistoriaIdsRef.current.add(v.id);
      const reqToken = v.reqId || (v.id.startsWith('requested-') ? v.id.replace('requested-', '') : '');
      if (reqToken) {
        deletedVistoriaIdsRef.current.add(reqToken);
        deletedVistoriaIdsRef.current.add(`requested-${reqToken}`);
      }
    });

    // 1. Instantly update UI state all at once (0ms delay)
    const nextVistorias = vistorias.filter((v) => {
      if (v.vehicleId === vehicleId) return false;
      if (targetPlate && v.vehiclePlate && v.vehiclePlate.replace(/[^A-Z0-9]/gi, '').toUpperCase() === targetPlate) return false;
      return true;
    });
    setVistorias(nextVistorias);
    saveToCloud('vistorias', nextVistorias);

    const nextVehicles = vehicles.map((v) =>
      (v.id === vehicleId || (targetPlate && v.plate.replace(/[^A-Z0-9]/gi, '').toUpperCase() === targetPlate))
        ? {
            ...v,
            nextVistoriaDate: undefined,
            documents: (v.documents || []).filter((d) => d.category !== 'Vistoria' && !d.id.startsWith('doc-vist-'))
          }
        : v
    );
    setVehicles(nextVehicles);
    saveToCloud('vehicles', nextVehicles);

    setDeleteToastMsg('Todas as vistorias deste veículo foram excluídas com sucesso.');
    setTimeout(() => setDeleteToastMsg(null), 3000);

    // 2. Delete all matching docs from Firestore in background IN PARALLEL
    if (isCloudConnectionAllowed && !isPreview && !isQuotaExhausted && assertCloudConnectionAllowed('deleteAllVistorias')) {
      try {
        const deletePromises: Promise<any>[] = [];
        targetVistorias.forEach((v) => {
          const docKey = v.id;
          const reqToken = v.reqId || (v.id.startsWith('requested-') ? v.id.replace('requested-', '') : '');
          deletePromises.push(deleteDoc(doc(db, 'completedVistorias', docKey)).catch(() => {}));
          if (reqToken) {
            deletePromises.push(deleteDoc(doc(db, 'completedVistorias', reqToken)).catch(() => {}));
            deletePromises.push(deleteDoc(doc(db, 'vistoriaRequests', reqToken)).catch(() => {}));
            deletePromises.push(deleteDoc(doc(db, 'completedVistorias', `requested-${reqToken}`)).catch(() => {}));
          }
          deletePromises.push(deleteDoc(doc(db, 'vehicleDocuments', `doc-vist-${docKey}`)).catch(() => {}));
        });

        Promise.allSettled(deletePromises).catch((err) => {
          if (err?.message?.includes('quota') || err?.code === 'resource-exhausted') {
            setIsQuotaExhausted(true);
            console.warn('Quota exhausted, further writes disabled.');
          }
        });
      } catch (err) {
        console.warn('Skipping bulk vistoria delete in cloud:', err);
      }
    }
  };

  const handleClearAllVistorias = () => {
    const listToDelete = [...vistorias];

    if (listToDelete.length === 0) {
      setDeleteToastMsg('Nenhuma vistoria para excluir.');
      setTimeout(() => setDeleteToastMsg(null), 2500);
      return;
    }

    listToDelete.forEach((v) => {
      deletedVistoriaIdsRef.current.add(v.id);
      const reqToken = v.reqId || (v.id.startsWith('requested-') ? v.id.replace('requested-', '') : '');
      if (reqToken) {
        deletedVistoriaIdsRef.current.add(reqToken);
        deletedVistoriaIdsRef.current.add(`requested-${reqToken}`);
      }
    });

    // 1. Instantly update UI state all at once (0ms delay)
    setVistorias([]);
    saveToCloud('vistorias', []);

    const nextVehicles = vehicles.map((v) => ({
      ...v,
      nextVistoriaDate: undefined,
      documents: (v.documents || []).filter((d) => d.category !== 'Vistoria' && !d.id.startsWith('doc-vist-'))
    }));
    setVehicles(nextVehicles);
    saveToCloud('vehicles', nextVehicles);

    setDeleteToastMsg('Todas as vistorias da frota foram excluídas com sucesso.');
    setTimeout(() => setDeleteToastMsg(null), 3000);

    // 2. Delete all matching docs from Firestore in background IN PARALLEL
    if (isCloudConnectionAllowed && !isPreview && !isQuotaExhausted && assertCloudConnectionAllowed('clearAllVistorias')) {
      try {
        const deletePromises: Promise<any>[] = [];
        listToDelete.forEach((v) => {
          const docKey = v.id;
          const reqToken = v.reqId || (v.id.startsWith('requested-') ? v.id.replace('requested-', '') : '');
          deletePromises.push(deleteDoc(doc(db, 'completedVistorias', docKey)).catch(() => {}));
          if (reqToken) {
            deletePromises.push(deleteDoc(doc(db, 'completedVistorias', reqToken)).catch(() => {}));
            deletePromises.push(deleteDoc(doc(db, 'vistoriaRequests', reqToken)).catch(() => {}));
            deletePromises.push(deleteDoc(doc(db, 'completedVistorias', `requested-${reqToken}`)).catch(() => {}));
          }
          deletePromises.push(deleteDoc(doc(db, 'vehicleDocuments', `doc-vist-${docKey}`)).catch(() => {}));
        });

        Promise.allSettled(deletePromises).catch((err) => {
          if (err?.message?.includes('quota') || err?.code === 'resource-exhausted') {
            setIsQuotaExhausted(true);
            console.warn('Quota exhausted, further writes disabled.');
          }
        });
      } catch (err) {
        console.warn('Skipping clear all vistorias in cloud:', err);
      }
    }
  };

  // Agenda Handlers
  const handleSaveContact = (contact: AgendaContact) => {
    setContacts((prev) => upsertContactInList(prev, contact).next);
    if (contact.birthDate) {
      const cleanName = (contact.name || '').trim().toLowerCase();
      const phoneDigits = (contact.phone || '').replace(/\D/g, '');
      const phoneSuffix = phoneDigits.length >= 8 ? phoneDigits.slice(-8) : phoneDigits;
      const plateUpper = (contact.activeVehiclePlate || '').trim().toUpperCase();
      setVehicles((prevVehicles) => {
        let changed = false;
        const nextVehicles = prevVehicles.map((v) => {
          if (!isActiveContractVehicle(v)) return v;
          const vPhoneDigits = (v.driverPhone || '').replace(/\D/g, '');
          const vSuffix = vPhoneDigits.length >= 8 ? vPhoneDigits.slice(-8) : vPhoneDigits;
          const matchesPlate = Boolean(plateUpper && v.plate.toUpperCase() === plateUpper);
          const matchesName = Boolean(cleanName && v.driver.trim().toLowerCase() === cleanName);
          const matchesPhone = Boolean(phoneSuffix.length >= 8 && vSuffix === phoneSuffix);
          if ((matchesPlate || matchesName || matchesPhone) && v.driverBirthDate !== contact.birthDate) {
            changed = true;
            lastUpdateTimestampRef.current[v.id] = Date.now();
            return { ...v, driverBirthDate: contact.birthDate };
          }
          return v;
        });
        return changed ? nextVehicles : prevVehicles;
      });
    }
    if (contact.phone) {
      syncDriverToDevicePhonebook({
        name: contact.name,
        phone: contact.phone,
        email: contact.email,
        cpfCnpj: contact.cpfCnpj,
        cnh: contact.cnh,
        address: contact.address,
        plate: contact.activeVehiclePlate,
      });
    }
  };

  const handleSaveMultipleContacts = (newContacts: AgendaContact[]) => {
    setContacts((prev) => {
      const existingPhones = new Set(prev.map((c) => c.phone.replace(/\D/g, '')));
      const uniqueNew: AgendaContact[] = [];
      newContacts.forEach((c) => {
        const cleanP = c.phone.replace(/\D/g, '');
        if (!existingPhones.has(cleanP)) {
          existingPhones.add(cleanP);
          uniqueNew.push(c);
        }
      });
      return [...prev, ...uniqueNew];
    });
  };

  const handleDeleteContact = (id: string) => {
    setContacts((prev) => prev.filter((c) => c.id !== id));
  };

  // Reset to default dataset
  const handleResetData = () => {
    setIsResetConfirmOpen(true);
  };

  const handleResetSelectedData = (options: {
    veiculos?: boolean;
    vistorias?: boolean;
    manutencoes?: boolean;
    abastecimentos?: boolean;
    contratosFinalizados?: boolean;
    agenda?: boolean;
    configuracoes?: boolean;
  }) => {
    const isAll = options.veiculos && options.vistorias && options.manutencoes && options.abastecimentos && options.contratosFinalizados && options.agenda && options.configuracoes;

    if (options.veiculos) {
      localStorage.removeItem('fleet_vehicles');
      localStorage.removeItem('fleet_vehicles_last_known');
      localStorage.removeItem('fleet_vehicle_draft');
      setVehicles([]);
      saveToCloud('vehicles', []);
    }

    if (options.vistorias) {
      localStorage.removeItem('fleet_vistorias');
      setVistorias([]);
      saveToCloud('vistorias', []);
    }

    if (options.manutencoes) {
      localStorage.removeItem('fleet_maint_logs');
      localStorage.removeItem('fleet_expense_logs');
      setMaintenanceLogs([]);
      setExpenseLogs([]);
      saveToCloud('maintenanceLogs', []);
      saveToCloud('expenseLogs', []);
    }

    if (options.abastecimentos) {
      localStorage.removeItem('fleet_fuel_logs');
      setFuelLogs([]);
      saveToCloud('fuelLogs', []);
    }

    if (options.contratosFinalizados) {
      localStorage.removeItem('fleet_finalized_contracts');
      setFinalizedContracts([]);
      saveToCloud('finalizedContracts', []);
    }

    if (options.agenda) {
      localStorage.removeItem('fleet_contacts');
      setContacts([]);
      saveToCloud('contacts', []);
    }

    if (options.configuracoes) {
      localStorage.removeItem('fleet_checklist_config');
      localStorage.removeItem('fleet_disable_friday_reminder');
      localStorage.removeItem('fleet_friday_reminder_done_date');
      localStorage.removeItem('fleet_maint_notif_enabled');
      localStorage.removeItem('fleet_vistoria_return_link');
      localStorage.removeItem('fleet_vistoria_share_template');
      localStorage.removeItem('fleet_vistoria_request_template');
      setChecklistConfig([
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
        'Câmera do carro (Tirar foto)',
        'Cartão de memória (Tirar foto)',
        'Rastreador está funcionando?',
        'Tag'
      ]);
    }

    const deletedMsg = isAll 
      ? 'Reinicialização de fábrica concluída! Todos os dados do sistema foram excluídos.'
      : 'As categorias de dados selecionadas foram excluídas com sucesso.';

    setDeleteToastMsg(deletedMsg);
    setTimeout(() => setDeleteToastMsg(null), 4000);
  };

  const handleConfirmResetData = () => {
    localStorage.removeItem('fleet_vehicles');
    localStorage.removeItem('fleet_vehicles_last_known');
    localStorage.removeItem('fleet_vehicle_draft');
    localStorage.removeItem('fleet_fuel_logs');
    localStorage.removeItem('fleet_maint_logs');
    localStorage.removeItem('fleet_trip_logs');
    localStorage.removeItem('fleet_expense_logs');
    localStorage.removeItem('fleet_vistorias');
    localStorage.removeItem('fleet_finalized_contracts');
    localStorage.removeItem('fleet_contacts');
    
    setVehicles([]);
    setFuelLogs([]);
    setMaintenanceLogs([]);
    setExpenseLogs([]);
    setVistorias([]);
    setFinalizedContracts([]);
    setContacts([]);
    
    if (isCloudConnectionAllowed && !isPreview && assertCloudConnectionAllowed('resetAllData')) {
      try {
        const docRef = doc(db, 'fleetData', 'main');
        setDoc(docRef, {
          vehicles: [],
          contacts: [],
          fuelLogs: [],
          maintenanceLogs: [],
          expenseLogs: [],
          vistorias: [],
          finalizedContracts: [],
          updatedAt: new Date().toISOString()
        }).catch(err => console.warn('Error resetting cloud data:', err));
      } catch (err) {
        console.warn('Skipping cloud data reset:', err);
      }
    }

    setIsResetConfirmOpen(false);

    setDeleteToastMsg('Dados zerados com sucesso! O aplicativo e o banco de dados estão limpos.');
    setTimeout(() => setDeleteToastMsg(null), 4000);
  };

  // Backup data functions - Backup COMPLETO de todo o sistema, arquivos, fotos, contratos, configurações e dados editáveis
  const handleDownloadBackup = async () => {
    // 1. Coleta todas as configurações, templates e dados salvos no localStorage
    const localSettings: Record<string, string> = {};
    if (typeof window !== 'undefined' && window.localStorage) {
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && (key.startsWith('fleet_') || key.startsWith('custom_') || key.startsWith('app_'))) {
          const val = localStorage.getItem(key);
          if (val !== null) {
            localSettings[key] = val;
          }
        }
      }
    }

    // 2. Monta o pacote de backup com 100% do estado da aplicação e anexos
    const backupData = {
      version: '2.0-full',
      appName: 'Gestão de Frota',
      exportDate: new Date().toISOString(),
      summary: {
        totalVehicles: vehicles.length,
        totalVistorias: vistorias.length,
        totalMaintenanceLogs: maintenanceLogs.length,
        totalExpenseLogs: expenseLogs.length,
        totalFuelLogs: fuelLogs.length,
        totalContacts: contacts.length,
        totalFinalizedContracts: finalizedContracts.length,
        totalDocumentsAttached: vehicles.reduce((sum, v) => sum + (v.documents?.length || 0), 0)
      },
      vehicles,
      fuelLogs,
      maintenanceLogs,
      expenseLogs,
      vistorias,
      contacts,
      finalizedContracts,
      checklistConfig,
      settings: {
        disableFridayReminder,
        fridayReminderDoneDate,
        maintNotificationsEnabled,
      },
      customTemplates: {
        paymentReminder: localStorage.getItem('fleet_payment_msg_lembrete') || null,
        paymentToday: localStorage.getItem('fleet_payment_msg_hoje') || null,
        paymentOverdue: localStorage.getItem('fleet_payment_msg_atrasado') || null,
        vistoriaShare: localStorage.getItem('fleet_vistoria_share_template') || null,
        vistoriaRequest: localStorage.getItem('fleet_vistoria_request_template') || null,
        vistoriaReturnLink: localStorage.getItem('fleet_vistoria_return_link') || null,
      },
      localSettings
    };
    
    const jsonString = JSON.stringify(backupData, null, 2);
    const now = new Date();
    const day = String(now.getDate()).padStart(2, '0');
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const year = now.getFullYear();
    const fileName = `backup_completo_gestao_frota_${day}_${month}_${year}.json`;

    if (Capacitor.isNativePlatform()) {
      try {
        const result = await Filesystem.writeFile({
          path: fileName,
          data: jsonString,
          directory: Directory.Documents,
          encoding: Encoding.UTF8
        });
        
        await Share.share({
          title: 'Backup Completo Gestão de Frota',
          text: 'Arquivo completo de backup com todos os veículos, fotos, documentos e configurações.',
          url: result.uri,
          dialogTitle: 'Salvar ou Compartilhar Backup'
        });

        setDeleteToastMsg(`Backup completo gerado (${backupData.summary.totalVehicles} carros, ${backupData.summary.totalDocumentsAttached} docs/arquivos) e salvo na memória interna!`);
        setTimeout(() => setDeleteToastMsg(null), 5000);
        return;
      } catch (err) {
        console.error('Erro ao salvar backup nativo:', err);
      }
    }

    // Fallback para Web / Navegador
    const blob = new Blob([jsonString], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const downloadAnchor = document.createElement('a');
    downloadAnchor.href = url;
    downloadAnchor.download = fileName;
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
    URL.revokeObjectURL(url);

    sendAppNotification('💾 Backup Completo da Frota Concluído', {
      body: `Backup com ${backupData.summary.totalVehicles} carros e ${backupData.summary.totalDocumentsAttached} documentos salvo com sucesso.`,
      eventKey: 'backup_completed',
    });

    setDeleteToastMsg(`Backup completo baixado com sucesso! (${backupData.summary.totalVehicles} carros, ${backupData.summary.totalVistorias} vistorias, ${backupData.summary.totalDocumentsAttached} documentos anexos e configurações).`);
    setTimeout(() => setDeleteToastMsg(null), 5000);
  };

  const handleUploadBackup = (event: React.ChangeEvent<HTMLInputElement>) => {
    const fileReader = new FileReader();
    const file = event.target.files?.[0];
    if (!file) return;

    fileReader.onload = (e) => {
      try {
        const parsed = JSON.parse(e.target?.result as string);
        if (parsed.vehicles || parsed.fuelLogs || parsed.vistorias || parsed.maintenanceLogs || parsed.contacts || parsed.finalizedContracts) {
          // 1. Restauração das entidades principais
          const restoredVehicles = parsed.vehicles && Array.isArray(parsed.vehicles) ? parsed.vehicles : [];
          const restoredFuelLogs = parsed.fuelLogs && Array.isArray(parsed.fuelLogs) ? parsed.fuelLogs : [];
          const restoredMaintLogs = parsed.maintenanceLogs && Array.isArray(parsed.maintenanceLogs) ? parsed.maintenanceLogs : [];
          const restoredExpenseLogs = parsed.expenseLogs && Array.isArray(parsed.expenseLogs) ? parsed.expenseLogs : [];
          const restoredVistorias = parsed.vistorias && Array.isArray(parsed.vistorias) ? parsed.vistorias : [];
          const restoredContacts = parsed.contacts && Array.isArray(parsed.contacts) ? parsed.contacts : [];
          const restoredFinalizedContracts = parsed.finalizedContracts && Array.isArray(parsed.finalizedContracts) ? parsed.finalizedContracts : [];
          const restoredChecklistConfig = parsed.checklistConfig && Array.isArray(parsed.checklistConfig) ? parsed.checklistConfig : null;

          if (restoredVehicles.length > 0 || parsed.vehicles) {
            setVehicles(restoredVehicles);
            try { localStorage.setItem('fleet_vehicles', JSON.stringify(restoredVehicles)); } catch (err) {}
          }
          if (restoredFuelLogs.length > 0 || parsed.fuelLogs) {
            setFuelLogs(restoredFuelLogs);
            try { localStorage.setItem('fleet_fuel_logs', JSON.stringify(restoredFuelLogs)); } catch (err) {}
          }
          if (restoredMaintLogs.length > 0 || parsed.maintenanceLogs) {
            setMaintenanceLogs(restoredMaintLogs);
            try { localStorage.setItem('fleet_maint_logs', JSON.stringify(restoredMaintLogs)); } catch (err) {}
          }
          if (restoredExpenseLogs.length > 0 || parsed.expenseLogs) {
            setExpenseLogs(restoredExpenseLogs);
            try { localStorage.setItem('fleet_expense_logs', JSON.stringify(restoredExpenseLogs)); } catch (err) {}
          }
          if (restoredVistorias.length > 0 || parsed.vistorias) {
            setVistorias(restoredVistorias);
            try { localStorage.setItem('fleet_vistorias', JSON.stringify(restoredVistorias)); } catch (err) {}
          }
          if (restoredContacts.length > 0 || parsed.contacts) {
            setContacts(restoredContacts);
            try { localStorage.setItem('fleet_contacts', JSON.stringify(restoredContacts)); } catch (err) {}
          }
          if (restoredFinalizedContracts.length > 0 || parsed.finalizedContracts) {
            setFinalizedContracts(restoredFinalizedContracts);
            try { localStorage.setItem('fleet_finalized_contracts', JSON.stringify(restoredFinalizedContracts)); } catch (err) {}
          }
          if (restoredChecklistConfig) {
            setChecklistConfig(restoredChecklistConfig);
            try { localStorage.setItem('fleet_checklist_config', JSON.stringify(restoredChecklistConfig)); } catch (err) {}
          }

          // 2. Restauração de configurações gerais do sistema
          if (parsed.settings) {
            if (typeof parsed.settings.disableFridayReminder === 'boolean') {
              setDisableFridayReminder(parsed.settings.disableFridayReminder);
              try { localStorage.setItem('fleet_disable_friday_reminder', JSON.stringify(parsed.settings.disableFridayReminder)); } catch (err) {}
            }
            if (parsed.settings.fridayReminderDoneDate) {
              setFridayReminderDoneDate(parsed.settings.fridayReminderDoneDate);
              try { localStorage.setItem('fleet_friday_reminder_done_date', parsed.settings.fridayReminderDoneDate); } catch (err) {}
            }
            if (typeof parsed.settings.maintNotificationsEnabled === 'boolean') {
              setMaintNotificationsEnabled(parsed.settings.maintNotificationsEnabled);
              try { localStorage.setItem('fleet_maint_notif_enabled', JSON.stringify(parsed.settings.maintNotificationsEnabled)); } catch (err) {}
            }
          }

          // 3. Restauração de templates customizados do WhatsApp
          if (parsed.customTemplates) {
            if (parsed.customTemplates.paymentReminder) localStorage.setItem('fleet_payment_msg_lembrete', parsed.customTemplates.paymentReminder);
            if (parsed.customTemplates.paymentToday) localStorage.setItem('fleet_payment_msg_hoje', parsed.customTemplates.paymentToday);
            if (parsed.customTemplates.paymentOverdue) localStorage.setItem('fleet_payment_msg_atrasado', parsed.customTemplates.paymentOverdue);
            if (parsed.customTemplates.vistoriaShare) localStorage.setItem('fleet_vistoria_share_template', parsed.customTemplates.vistoriaShare);
            if (parsed.customTemplates.vistoriaRequest) localStorage.setItem('fleet_vistoria_request_template', parsed.customTemplates.vistoriaRequest);
            if (parsed.customTemplates.vistoriaReturnLink) localStorage.setItem('fleet_vistoria_return_link', parsed.customTemplates.vistoriaReturnLink);
          }

          // 4. Restauração de todas as chaves customizadas de localStorage salvas no backup
          if (parsed.localSettings && typeof parsed.localSettings === 'object') {
            Object.entries(parsed.localSettings).forEach(([k, v]) => {
              if (typeof v === 'string') {
                try { localStorage.setItem(k, v); } catch (err) {}
              }
            });
          }

          // 5. Sincronização imediata com Firestore Cloud
          if (isCloudConnectionAllowed && !isPreview && assertCloudConnectionAllowed('restoreBackup')) {
            try {
              const docRef = doc(db, 'fleetData', 'main');
              setDoc(docRef, {
                vehicles: restoredVehicles,
                contacts: restoredContacts,
                fuelLogs: restoredFuelLogs,
                maintenanceLogs: restoredMaintLogs,
                expenseLogs: restoredExpenseLogs,
                vistorias: restoredVistorias,
                finalizedContracts: restoredFinalizedContracts,
                updatedAt: new Date().toISOString()
              }, { merge: true }).catch(err => console.warn('Error syncing restored backup to cloud:', err));
            } catch (cloudErr) {
              console.warn('Skipping backup cloud sync in preview/offline mode:', cloudErr);
            }
          }

          const totalDocs = restoredVehicles.reduce((acc: number, v: any) => acc + (v.documents?.length || 0), 0);
          setDeleteToastMsg(`Backup COMPLETO restaurado com sucesso! ${restoredVehicles.length} veículos, ${totalDocs} documentos anexados, ${restoredVistorias.length} vistorias, ${restoredMaintLogs.length} manutenções, agenda e configurações recuperadas.`);
          setTimeout(() => setDeleteToastMsg(null), 6000);
        } else {
          alert('Arquivo de backup inválido ou não reconhecido.');
        }
      } catch (err) {
        console.error('Erro ao ler arquivo de backup:', err);
        alert('Erro ao processar o arquivo de backup. Verifique se o arquivo JSON está correto.');
      }
    };
    fileReader.readAsText(file);
    event.target.value = '';
  };

  // AWAIT FOR VISTORIA REQUEST DATA IF REQID IS PRESENT
  const [vistoriaRequest, setVistoriaRequest] = useState<any>(null);
  const [loadingVistoriaRequest, setLoadingVistoriaRequest] = useState(() => {
    if (typeof window !== 'undefined') {
       const params = new URLSearchParams(window.location.search);
       return !!params.get('reqId') && !params.get('placa') && !params.get('vehicleId');
    }
    return false;
  });

  useEffect(() => {
    const reqId = activeParams.get('reqId');
    if (reqId && isVistoriaMode) {
      if (isPreview || isCloudConnectionProhibited || !isCloudConnectionAllowed) {
        setLoadingVistoriaRequest(false);
        return;
      }
      if (!activeParams.get('placa') && !activeParams.get('vehicleId')) {
        setLoadingVistoriaRequest(true);
      }
      try {
        getDoc(doc(db, 'vistoriaRequests', reqId))
          .then(snap => {
            if (snap.exists()) {
              setVistoriaRequest(snap.data());
            }
            setLoadingVistoriaRequest(false);
          })
          .catch(err => {
            console.error('Error fetching vistoria request:', err);
            setLoadingVistoriaRequest(false);
          });
      } catch (err) {
        console.warn('Skipping vistoria request fetch:', err);
        setLoadingVistoriaRequest(false);
      }
    }
  }, [isVistoriaMode, activeParams]);

  if (isVistoriaMode && loadingVistoriaRequest && !activeParams.get('placa') && !activeParams.get('vehicleId')) {
    return <div className="min-h-screen flex items-center justify-center text-white">Carregando...</div>;
  }

  if (isVistoriaMode) {
    const params = activeParams;
    let targetVehicle = vehicles.find(v => v.id === (vistoriaRequest?.vehicleId || params.get('vehicleId'))) || vehicles.find(
      v => {
        const vPlate = (v.plate || '').replace(/[^A-Z0-9]/gi, '').toUpperCase();
        const pPlate = (vistoriaPlateParam || vistoriaRequest?.plate || '').replace(/[^A-Z0-9]/gi, '').toUpperCase();
        return vPlate === pPlate && pPlate !== '';
      }
    );
    const deadlineFromParam = vistoriaRequest?.deadline || params.get('deadline') || '';

    if (targetVehicle && deadlineFromParam && !targetVehicle.nextVistoriaDate) {
      targetVehicle = { ...targetVehicle, nextVistoriaDate: deadlineFromParam };
    }

    // If not found in local array, build targetVehicle from Firestore request or URL parameters
    if (!targetVehicle) {
      targetVehicle = {
        id: vistoriaRequest?.vehicleId || params.get('vehicleId') || `temp-${Date.now()}`,
        brand: vistoriaRequest?.brand || params.get('brand') || 'Veículo',
        model: vistoriaRequest?.model || params.get('model') || '',
        plate: vistoriaRequest?.plate || vistoriaPlateParam?.toUpperCase() || '',
        year: new Date().getFullYear(),
        color: '',
        rentalCompany: '',
        startDate: '',
        endDate: '',
        valorRecebido: 0,
        financiamento: 0,
        seguro: 0,
        ipva: 0,
        manutencaoPreventiva: 0,
        currentKm: 0,
        fuelLevel: 100,
        driver: vistoriaRequest?.driver || params.get('driver') || 'Motorista',
        weeklyPayments: [],
        nextVistoriaDate: deadlineFromParam || undefined
      };
    }

    if (params.get('mode') === 'portal_motorista') {
      return (
        <DriverPortalView
          vehicle={targetVehicle}
          vistorias={vistorias}
          onExit={() => {
            window.location.href = window.location.pathname;
          }}
          onOpenVistoriaForm={() => {
            // Se já temos um reqId e dados de vistoria, preservar ao abrir o formulário
            const reqId = params.get('reqId') || vistoriaRequest?.id || `${Date.now().toString(36)}-new`;
            const type = vistoriaRequest?.type || params.get('type') || 'periódica';
            const items = vistoriaRequest?.items ? `&items=${encodeURIComponent(vistoriaRequest.items.join(','))}` : '';
            window.location.search = `?mode=vistoria_retorno&placa=${encodeURIComponent(targetVehicle.plate)}&type=${encodeURIComponent(type)}&reqId=${encodeURIComponent(reqId)}${items}`;
          }}
          onOpenReceiptUpload={() => {
            const reqId = params.get('reqId') || `${Date.now().toString(36)}-receipt`;
            window.location.search = `?mode=pagamento&placa=${encodeURIComponent(targetVehicle.plate)}&reqId=${encodeURIComponent(reqId)}`;
          }}
        />
      );
    }

    const isPaymentMode = params.get('mode') === 'pagamento';

    return (
      <DriverVistoriaForm
        vehicle={targetVehicle}
        plateRequested={vistoriaPlateParam}
        checklistConfig={checklistConfig}
        existingVistorias={vistorias}
        isPaymentMode={isPaymentMode}
        initialType={(vistoriaRequest?.type || getParamCI(params, 'type') || getParamCI(params, 'vistoriaType') || '').toLowerCase() as any}
        initialParams={activeParams}
        vistoriaRequest={vistoriaRequest}
        onSavePaymentReceipt={(receipt) => {
          knownReceiptIdsRef.current.add(receipt.id);
          sendAppNotification(`🧾 Novo Comprovante Recebido: ${targetVehicle.brand} (${targetVehicle.plate})`, {
            body: `Comprovante de pagamento de R$ ${(receipt.amount || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })} enviado com sucesso.`,
            eventKey: 'receipt_received',
          });
          setVehicles(prev => {
            const targetPlateSanitized = targetVehicle.plate.replace(/[^A-Z0-9]/gi, '').toUpperCase();
            const found = prev.some(v => v.id === targetVehicle.id || v.plate.replace(/[^A-Z0-9]/gi, '').toUpperCase() === targetPlateSanitized);
            const nextVehicles = !found
              ? [{ ...targetVehicle, pendingReceipts: [receipt, ...(targetVehicle.pendingReceipts || [])] }, ...prev]
              : prev.map(v => {
                  if (v.id === targetVehicle.id || v.plate.replace(/[^A-Z0-9]/gi, '').toUpperCase() === targetPlateSanitized) {
                    return {
                      ...v,
                      pendingReceipts: [receipt, ...(v.pendingReceipts || [])]
                    };
                  }
                  return v;
                });

            // Immediately push receipt to Firestore so the manager app receives it right away
            if (isCloudConnectionAllowed && !isPreview && !isQuotaExhausted && assertCloudConnectionAllowed('savePaymentReceipt')) {
              try {
                setDoc(doc(db, 'fleetData', 'main'), sanitizeForCloud({
                  vehicles: cleanVehiclesForCloud(nextVehicles),
                  updatedAt: new Date().toISOString()
                }), { merge: true }).catch((err: any) => {
                  if (err?.message?.includes('quota') || err?.code === 'resource-exhausted') return;
                  console.warn('Direct receipt cloud sync error:', err);
                });
              } catch (err) {
                console.warn('Skipping receipt cloud sync:', err);
              }
            }

            return nextVehicles;
          });
        }}
        onSaveVistoria={async (newVistoria, pdfDataUrl, pdfFileName) => {
          knownVistoriaIdsRef.current.add(newVistoria.id);
          const plateSanitized = (newVistoria.vehiclePlate || targetVehicle?.plate || '').replace(/[^A-Z0-9]/gi, '').toUpperCase();
          const matchedRealVehicle = vehicles.find(
            v => v.id === newVistoria.vehicleId || v.id === targetVehicle?.id || (plateSanitized && v.plate.replace(/[^A-Z0-9]/gi, '').toUpperCase() === plateSanitized)
          ) || targetVehicle;

          const finalVistoria: Vistoria = {
            ...newVistoria,
            vehicleId: matchedRealVehicle ? matchedRealVehicle.id : newVistoria.vehicleId,
            vehiclePlate: matchedRealVehicle ? matchedRealVehicle.plate : (targetVehicle?.plate || newVistoria.vehiclePlate)
          };
          const activeVehicle = matchedRealVehicle || targetVehicle;

          sendAppNotification(`📋 Vistoria Concluída: ${activeVehicle.brand} (${activeVehicle.plate})`, {
            body: `Vistoria (${finalVistoria.type || 'periódica'}) registrada com ${finalVistoria.photos?.length || 0} foto(s).`,
            eventKey: 'vistoria_completed',
          });

          // 1. Salvar vistoria imediatamente no Firestore em documento individual (sem limite de 1MB)
          if (isCloudConnectionAllowed && !isPreview && !isQuotaExhausted && assertCloudConnectionAllowed('saveCompletedVistoria')) {
            try {
              await setDoc(doc(db, 'completedVistorias', finalVistoria.id), sanitizeForCloud(finalVistoria));
            } catch (cErr: any) {
              if (!cErr?.message?.includes('quota') && cErr?.code !== 'resource-exhausted') {
                console.warn('Erro ao salvar em completedVistorias:', cErr);
              }
            }
          }

          // 2. Atualizar estado local de vistorias (removendo placeholders "requested-")
          setVistorias(prev => [finalVistoria, ...prev.filter(v => 
            v.id !== finalVistoria.id && 
            (!finalVistoria.reqId || v.reqId !== finalVistoria.reqId) &&
            !v.id.startsWith('requested-')
          )]);

          const docName = pdfFileName || `Vistoria (${finalVistoria.type}) - ${new Date(finalVistoria.date + 'T12:00:00').toLocaleDateString('pt-BR')}.pdf`;

          const kmUpdate = (finalVistoria.km && finalVistoria.km > 0) ? {
            currentKm: finalVistoria.km,
            preventiveMaintCurrentKm: finalVistoria.km
          } : {};

          const vistoriaDoc = {
            id: `doc-vist-${Date.now()}`,
            name: docName,
            category: 'Vistoria',
            uploadDate: finalVistoria.date,
            fileSize: 'Documento PDF',
            fileType: 'pdf',
            contentUrl: pdfDataUrl || ''
          };

          // 3. Salvar documento em vehicleDocuments no Firestore (para acesso permanente com fotos)
          if (pdfDataUrl && isCloudConnectionAllowed && !isPreview && !isQuotaExhausted && assertCloudConnectionAllowed('saveVistoriaDocument')) {
            try {
              await setDoc(doc(db, 'vehicleDocuments', vistoriaDoc.id), sanitizeForCloud({
                ...vistoriaDoc,
                vehicleId: activeVehicle.id,
                plate: activeVehicle.plate
              }));
            } catch (dErr: any) {
              if (!dErr?.message?.includes('quota') && dErr?.code !== 'resource-exhausted') {
                console.warn('Erro ao salvar documento da vistoria em vehicleDocuments:', dErr);
              }
            }
          }

          // 4. Atualizar veículos no estado local
          setVehicles(prev => {
            const targetPlateSanitized = activeVehicle.plate.replace(/[^A-Z0-9]/gi, '').toUpperCase();
            const found = prev.some(v => v.id === activeVehicle.id || v.plate.replace(/[^A-Z0-9]/gi, '').toUpperCase() === targetPlateSanitized);
            const nextVehicles = !found
              ? [{ ...activeVehicle, ...kmUpdate, documents: [vistoriaDoc, ...(activeVehicle.documents || [])] }, ...prev]
              : prev.map(v => {
                  if (v.id === activeVehicle.id || v.plate.replace(/[^A-Z0-9]/gi, '').toUpperCase() === targetPlateSanitized) {
                    return {
                      ...v,
                      ...kmUpdate,
                      nextVistoriaDate: undefined,
                      documents: [vistoriaDoc, ...(v.documents || []).filter(d => d.id !== vistoriaDoc.id)]
                    };
                  }
                  return v;
                });
            return nextVehicles;
          });

          // 5. Sincronizar com o documento central fleetData/main no Firestore buscando a frota real do gestor
          if (isCloudConnectionAllowed && !isPreview && !isQuotaExhausted && assertCloudConnectionAllowed('syncVistoriaToMain')) {
            try {
              const mainDocRef = doc(db, 'fleetData', 'main');
              const mainSnap = await getDoc(mainDocRef);
              let cloudVehicles: Vehicle[] = [];
              let cloudVistorias: Vistoria[] = [];

              if (mainSnap.exists()) {
                const d = mainSnap.data();
                if (Array.isArray(d.vehicles)) cloudVehicles = d.vehicles;
                if (Array.isArray(d.vistorias)) cloudVistorias = d.vistorias;
              }

              const targetPlateSanitized = activeVehicle.plate.replace(/[^A-Z0-9]/gi, '').toUpperCase();
              const vehicleIdx = cloudVehicles.findIndex(
                v => v.id === activeVehicle.id || (v.plate && v.plate.replace(/[^A-Z0-9]/gi, '').toUpperCase() === targetPlateSanitized)
              );

              if (vehicleIdx >= 0) {
                const currentV = cloudVehicles[vehicleIdx];
                cloudVehicles[vehicleIdx] = {
                  ...currentV,
                  ...kmUpdate,
                  nextVistoriaDate: undefined,
                  documents: [vistoriaDoc, ...(currentV.documents || []).filter(d => d.name !== vistoriaDoc.name)]
                };
              } else {
                cloudVehicles.unshift({
                  ...activeVehicle,
                  ...kmUpdate,
                  nextVistoriaDate: undefined,
                  documents: [vistoriaDoc, ...(activeVehicle.documents || [])]
                });
              }

              cloudVistorias = [finalVistoria, ...cloudVistorias.filter(v => 
                v.id !== finalVistoria.id && 
                (!finalVistoria.reqId || v.reqId !== finalVistoria.reqId) &&
                !v.id.startsWith('requested-')
              )];

              await setDoc(mainDocRef, sanitizeForCloud({
                vehicles: cleanVehiclesForCloud(cloudVehicles),
                vistorias: cleanVistoriasForCloud(cloudVistorias.slice(0, 40)),
                updatedAt: new Date().toISOString()
              }), { merge: true });
            } catch (syncErr: any) {
              if (!syncErr?.message?.includes('quota') && syncErr?.code !== 'resource-exhausted') {
                console.error('Erro na sincronização da vistoria com fleetData:', syncErr);
              }
            }
          }
        }}
        onExit={() => {
          // Public mode does not give access to the management app
        }}
      />
    );
  }

  return (
    <div className="min-h-screen bg-[#0a0a0a] text-white flex flex-col font-sans w-full max-w-full overflow-x-hidden" id="app-root-container">
      
      {/* Header Panel */}
      <header className="bg-[#0d0d0d] text-white border-b border-white/10 shrink-0" id="app-header">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2.5 min-h-16 flex flex-wrap lg:flex-nowrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setIsLogoViewerOpen(true)}
              className="relative group cursor-pointer focus:outline-none focus:ring-2 focus:ring-blue-500/50 rounded-xl p-0.5 transition-all shrink-0"
              title="Clique para ver o logotipo em tamanho grande"
            >
              <img 
                src={logoImg} 
                alt="Gestão de Frota" 
                className="w-12 h-12 object-contain rounded-xl bg-white p-0.5 border border-white/20 shadow-lg shadow-blue-500/10 group-hover:border-blue-400 group-hover:scale-105 transition-all" 
                referrerPolicy="no-referrer" 
              />
              <div className="absolute inset-0 rounded-xl bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                <ZoomIn className="w-4 h-4 text-white drop-shadow-md" />
              </div>
            </button>

            <button
              type="button"
              onClick={() => setIsAboutModalOpen(true)}
              className="text-left group cursor-pointer focus:outline-none focus:ring-2 focus:ring-blue-500/50 rounded-lg py-1 px-1.5 -ml-1 transition-all"
              title="Clique para ver sobre o aplicativo Gestão de Frota"
            >
              <h1 className="text-base font-bold tracking-tight text-white flex items-center gap-1.5">
                <span className="group-hover:text-blue-300 transition-colors">Gestão de Frota</span>
              </h1>
              <p className="text-[10px] text-gray-400">Controle para seus {vehicles.length} carros alugados</p>
            </button>
          </div>

          {/* Action Header Buttons */}
          <div className="flex items-center gap-2 flex-wrap shrink-0">
            <button
              type="button"
              onClick={() => setIsReportsModalOpen(true)}
              className="px-3 py-2 bg-zinc-800/80 hover:bg-zinc-700 text-zinc-200 border border-zinc-700/60 rounded-xl flex items-center gap-1.5 text-xs font-semibold transition-all cursor-pointer"
              title="Abrir painel consolidado de gráficos e histórico"
            >
              <BarChart3 className="w-4 h-4 text-zinc-400" />
              <span className="hidden sm:inline">Gráficos & Histórico</span>
              <span className="sm:hidden">Painel</span>
            </button>

            <button
              type="button"
              onClick={() => setIsAgendaOpen(true)}
              className="px-3 py-2 bg-zinc-800/80 hover:bg-zinc-700 text-zinc-200 border border-zinc-700/60 rounded-xl flex items-center gap-1.5 text-xs font-semibold transition-all cursor-pointer"
              title="Abrir Agenda Telefônica e de Contatos/Locatários"
            >
              <BookOpen className="w-4 h-4 text-zinc-400" />
              <span className="hidden sm:inline">Agenda de Contatos</span>
              <span className="sm:hidden">Agenda</span>
            </button>

            <button
              type="button"
              onClick={() => setIsNotificationCenterOpen(true)}
              className="px-3 py-2 bg-emerald-950/40 hover:bg-emerald-900/60 text-emerald-300 border border-emerald-500/30 rounded-xl flex items-center gap-1.5 text-xs font-semibold transition-all cursor-pointer shadow-sm shadow-emerald-500/10"
              title="Abrir Centro de Notificações (Ativar/Desativar os 20 tipos de alertas)"
            >
              <BellRing className="w-4 h-4 text-emerald-400" />
              <span className="hidden sm:inline">Notificações</span>
            </button>

            <HeaderActionsMenu
              onAddVehicle={() => handleOpenForm('vehicle')}
              onOpenRegisterDriver={() => {
                setDriverToEdit(null);
                setPreSelectedVehicleIdForDriver(sortedVehicles[0]?.id || '');
                setIsRegisterDriverOpen(true);
              }}
              onOpenContractEditor={() => {
                setIsContractEditorOpen(true);
              }}
              onOpenRentalContract={() => {
                setSelectedContractVehicle(null);
                setIsRentalContractOpen(true);
              }}
              onOpenFinalizedContracts={() => setIsFinalizedContractsOpen(true)}
              finalizedContractsCount={finalizedContracts.length}
              unviewedContractsCount={
                finalizedContracts.filter((c) => !c.viewed).length + matured30DayContracts.length
              }
              onOpenHelp={() => setIsHelpOpen(true)}
              onOpenAgenda={() => setIsAgendaOpen(true)}
              onOpenLogForm={(type) => handleOpenForm(type)}
              onOpenMaintenanceHistory={() => {
                setReportsModalTab('history');
                setIsReportsModalOpen(true);
                window.dispatchEvent(new CustomEvent('open-maintenance-history'));
                setTimeout(() => {
                  const el = document.getElementById('history-section');
                  if (el) {
                    el.scrollIntoView({ behavior: 'smooth', block: 'start' });
                  }
                }, 150);
              }}
              onOpenDocumentUpload={() => setIsUploadDocOpen(true)}
              onOpenSettings={() => {
                setSettingsInitialTab('settings');
                setSettingsSubModal(null);
                setIsSettingsOpen(true);
              }}
              onOpenSettingsSubModal={(sub) => {
                setSettingsInitialTab('settings');
                setSettingsSubModal(sub);
                setIsSettingsOpen(true);
              }}
              pendingRemindersCount={customReminders.filter((r) => !r.completed).length}
              onOpenNotificationCenter={() => setIsNotificationCenterOpen(true)}
              onOpenChecklistConfig={() => setIsChecklistConfigOpen(true)}
              onOpenInterestCalculator={() => {
                setInterestCalcVehicle(null);
                setIsInterestCalcOpen(true);
              }}
              onOpenBatchOdometer={() => setIsBatchOdometerOpen(true)}
              onDownloadExecutivePdf={async () => {
                try {
                  const { doc, fileName } = await generateExecutiveMonthlyPDF(
                    sortedVehicles,
                    maintenanceLogs,
                    expenseLogs,
                    selectedMonth,
                    selectedYear,
                    finalizedContracts
                  );
                  doc.save(fileName);
                } catch (err) {
                  console.error('Erro ao gerar relatório executivo:', err);
                }
              }}
              onDownloadBackup={handleDownloadBackup}
              onUploadBackup={handleUploadBackup}
              onResetData={handleResetData}
            />
          </div>
        </div>
      </header>

      {/* Main Container */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6 lg:p-8 space-y-8" id="app-main-content">


        
        {/* Vistoria Reminder Banner - Only shows on scheduled days and hours when enabled and not completed */}
        {isVistoriaReminderActive && !disableFridayReminder && fridayReminderDoneDate !== todayDateStr && (
          <div className="p-4 rounded-2xl border flex flex-col md:flex-row items-start md:items-center justify-between gap-4 transition-all shadow-xl bg-gradient-to-r from-purple-950/60 via-indigo-950/60 to-purple-900/60 border-purple-500/40 shadow-purple-900/20" id="friday-vistoria-banner">
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-xl shrink-0 bg-purple-500/20 text-purple-300 border border-purple-500/30 animate-pulse">
                <ClipboardCheck className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-2">
                    <span>📅 Lembrete de Vistoria Programada (Quarta, Quinta e Sexta)</span>
                  </h3>
                  <span className="bg-purple-500/20 text-purple-300 border border-purple-500/30 px-2.5 py-0.5 rounded-full text-[10px] font-black animate-pulse">
                    🚨 VISTORIA AGENDADA HOJE
                  </span>
                </div>
                <p className="text-xs text-gray-300 mt-1">
                  Dias e horários estipulados de vistoria ativos (Quarta, Quinta e Sexta). Solicite e receba as fotos e vistorias dos carros da frota!
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0 self-end md:self-center flex-wrap">
              <button
                type="button"
                onClick={() => {
                  const el = document.getElementById('vehicles-grid');
                  if (el) el.scrollIntoView({ behavior: 'smooth' });
                }}
                className="px-3.5 py-2 bg-purple-600 hover:bg-purple-500 text-white font-bold text-xs rounded-xl transition-all flex items-center gap-1.5 shadow-md shadow-purple-600/20 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Solicitar Vistorias dos Carros</span>
              </button>
              <button
                type="button"
                onClick={handleCompleteFridayReminder}
                className="px-3 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs rounded-xl transition-all flex items-center gap-1 shadow-md shadow-emerald-600/20 cursor-pointer"
                title="Concluir e ocultar este aviso de sexta-feira"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Marcar como Enviado / Concluir</span>
              </button>
            </div>
          </div>
        )}

        {/* Notificação de Último Dia do Mês: Cobrar Pedágio / Tag */}
        {isTodayLastDayOfMonth && tollReminderDoneMonth !== currentYearMonthLocal && isNotificationEventEnabled('toll_monthly_reminder') && (
          <div className="p-4 rounded-2xl border flex flex-col md:flex-row items-start md:items-center justify-between gap-4 transition-all shadow-xl bg-gradient-to-r from-amber-950/60 via-orange-950/50 to-amber-900/50 border-amber-500/45 shadow-amber-900/20" id="month-end-toll-banner">
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-xl shrink-0 bg-amber-500/20 text-amber-300 border border-amber-500/30 animate-pulse">
                <BellRing className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="text-xs font-bold text-white uppercase tracking-wider">
                    🛣️ Último Dia do Mês — Lembrete de Cobrança de Pedágio / Tag
                  </h3>
                  <span className="bg-amber-500/20 text-amber-300 border border-amber-500/30 px-2.5 py-0.5 rounded-full text-[10px] font-black">
                    COBRAR HOJE / DIA 1º
                  </span>
                </div>
                <p className="text-xs text-gray-200 mt-1">
                  Hoje é o último dia do mês! Lembre-se de conferir os valores de pedágio/tag utilizados e cobrar dos motoristas da frota.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0 self-end md:self-center">
              <button
                type="button"
                onClick={handleCompleteTollReminder}
                className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs rounded-xl transition-all flex items-center gap-1.5 shadow-md shadow-emerald-600/20 cursor-pointer"
                title="Marcar cobrança de pedágio/tag como verificada e ocultar este aviso neste mês"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Marcar como Verificado</span>
              </button>
            </div>
          </div>
        )}

        {/* Notificação Todo Dia 01 do Mês: Cobrar Pedágio / Tag junto à Semanal */}
        {isTodayFirstDayOfMonth && tollDay1ReminderDoneMonth !== currentYearMonthLocal && isNotificationEventEnabled('toll_day1_reminder') && (
          <div className="p-4 rounded-2xl border flex flex-col md:flex-row items-start md:items-center justify-between gap-4 transition-all shadow-xl bg-gradient-to-r from-amber-950/60 via-orange-950/50 to-amber-900/50 border-amber-500/45 shadow-amber-900/20" id="first-of-month-toll-banner">
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-xl shrink-0 bg-amber-500/20 text-amber-300 border border-amber-500/30 animate-pulse">
                <BellRing className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="text-xs font-bold text-white uppercase tracking-wider">
                    🛣️ Dia 01 do Mês — Lembrete de Pedágio / Tag na Semanal
                  </h3>
                  <span className="bg-amber-500/20 text-amber-300 border border-amber-500/30 px-2.5 py-0.5 rounded-full text-[10px] font-black">
                    DIA 01 — COBRAR JUNTO À SEMANAL
                  </span>
                </div>
                <p className="text-xs text-gray-200 mt-1">
                  Hoje é dia 01! Lembre-se de preencher o valor do pedágio/tag nos pagamentos e enviar a cobrança junto à semanal.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0 self-end md:self-center">
              <button
                type="button"
                onClick={handleCompleteTollDay1Reminder}
                className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs rounded-xl transition-all flex items-center gap-1.5 shadow-md shadow-emerald-600/20 cursor-pointer"
                title="Marcar lembrete do dia 01 como verificado neste mês"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Marcar como Verificado</span>
              </button>
            </div>
          </div>
        )}

        {/* Banner de Alerta: Contratos Vencendo ou Vencidos */}
        {expiringContracts.length > 0 && (
          <div className="p-4 rounded-2xl border flex flex-col md:flex-row items-start md:items-center justify-between gap-4 transition-all shadow-xl bg-gradient-to-r from-purple-950/70 via-indigo-950/60 to-purple-900/60 border-purple-500/40 shadow-purple-900/20">
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-xl shrink-0 bg-purple-500/20 text-purple-300 border border-purple-500/30 animate-pulse">
                <BellRing className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="text-xs font-bold text-white uppercase tracking-wider">
                    📜 Alerta de Contratos Vencendo ({expiringContracts.length})
                  </h3>
                </div>
                <div className="text-xs text-gray-200 mt-1 space-y-0.5">
                  {expiringContracts.map(({ vehicle, daysRemaining, endDateStr }) => {
                    const dateBR = new Date(`${endDateStr}T12:00:00`).toLocaleDateString('pt-BR');
                    const badgeText =
                      daysRemaining < 0
                        ? `Vencido há ${Math.abs(daysRemaining)}d`
                        : daysRemaining === 0
                        ? `Vence Hoje`
                        : `Vence em ${daysRemaining}d`;
                    return (
                      <div key={vehicle.id} className="flex items-center gap-2 flex-wrap">
                        <span className="font-semibold text-white">
                          {vehicle.brand} {vehicle.model} ({vehicle.plate})
                        </span>
                        <span className="text-gray-300">• Motorista: {vehicle.driver || 'Não definido'}</span>
                        <span className="text-purple-300 font-mono">• Término: {dateBR}</span>
                        <span
                          className={`text-[9px] font-black px-1.5 py-0.5 rounded ${
                            daysRemaining <= 0
                              ? 'bg-rose-500 text-white'
                              : daysRemaining <= 3
                              ? 'bg-amber-500 text-slate-950'
                              : 'bg-purple-500 text-white'
                          }`}
                        >
                          {badgeText}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0 self-end md:self-center">
              <button
                type="button"
                onClick={() => {
                  const firstVeh = expiringContracts[0]?.vehicle;
                  if (firstVeh) {
                    window.dispatchEvent(
                      new CustomEvent('focus-vehicle', { detail: { vehicleId: firstVeh.id } })
                    );
                  }
                }}
                className="px-4 py-2 bg-purple-600 hover:bg-purple-500 text-white font-bold text-xs rounded-xl transition-all flex items-center gap-1.5 shadow-md shadow-purple-600/20 cursor-pointer"
              >
                <Car className="w-4 h-4" />
                <span>Ver Veículo / Renovar Contrato</span>
              </button>
            </div>
          </div>
        )}

        {/* Banner de Alerta: Prazo de 30 Dias Concluído (Devolução de Caução & Termo de Quitação) */}
        {matured30DayContracts.length > 0 && (
          <div className="p-4 rounded-2xl border flex flex-col md:flex-row items-start md:items-center justify-between gap-4 transition-all shadow-xl bg-gradient-to-r from-emerald-950/60 via-teal-950/50 to-emerald-900/50 border-emerald-500/40 shadow-emerald-900/20">
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-xl shrink-0 bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 animate-pulse">
                <BellRing className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="text-xs font-bold text-white uppercase tracking-wider">
                    ⏳ Prazo de 30 Dias Concluído — Devolução de Caução & Termo de Quitação ({matured30DayContracts.length})
                  </h3>
                </div>
                <p className="text-xs text-gray-200 mt-1">
                  {matured30DayContracts.map(({ contract }) => {
                    const saldo = contract.settlement?.saldoFinal ?? 0;
                    const valStr = `R$ ${Math.abs(saldo).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`;
                    return `${contract.brand} (${contract.plate}) • ${contract.driver} (${saldo >= 0 ? `Devolver: ${valStr}` : `Devedor: ${valStr}`})`;
                  }).join(' | ')}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0 self-end md:self-center">
              <button
                type="button"
                onClick={() => setIsFinalizedContractsOpen(true)}
                className="px-4 py-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs rounded-xl transition-all flex items-center gap-1.5 shadow-md shadow-emerald-500/20 cursor-pointer"
              >
                <FolderArchive className="w-4 h-4" />
                <span>Abrir & Gerar Termo de Quitação</span>
              </button>
            </div>
          </div>
        )}

        {/* Notificação de Aniversário do Motorista (1 Dia Antes / Hoje) com Botão de Mensagem Cadastrada */}
        {upcomingBirthdayAlerts.length > 0 && (
          <div className="p-4 rounded-2xl border bg-gradient-to-r from-pink-950/60 via-rose-950/40 to-fuchsia-950/50 border-pink-500/45 shadow-xl shadow-pink-900/20 space-y-3" id="home-driver-birthday-banner">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-pink-500/20 text-pink-300 border border-pink-400/35 shrink-0 animate-pulse">
                  <BellRing className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-2">
                    <span>🎂 Aniversário de Motorista</span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-pink-500 text-white">
                      {upcomingBirthdayAlerts.length}
                    </span>
                  </h3>
                  <p className="text-[11px] text-pink-200/85">
                    Lembrete com 1 dia de antecedência para enviar a mensagem de felicidades cadastrada.
                  </p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {upcomingBirthdayAlerts.map((bday) => (
                <div
                  key={`${bday.driverKey}:${bday.nextBirthdayIso}`}
                  className="p-3 rounded-xl border bg-black/45 border-pink-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span
                        className={`text-[9px] font-black uppercase px-2 py-0.5 rounded-full ${
                          bday.isToday
                            ? 'bg-emerald-500 text-slate-950'
                            : bday.isDayAfter
                            ? 'bg-amber-500 text-slate-950'
                            : bday.isOneDayBefore
                            ? 'bg-pink-500 text-white'
                            : 'bg-purple-500 text-white'
                        }`}
                      >
                        {bday.isToday
                          ? 'Hoje'
                          : bday.isDayAfter
                          ? 'Dia Seguinte (Ontem)'
                          : bday.isOneDayBefore
                          ? 'Amanhã (1 dia antes)'
                          : `Faltam ${bday.daysUntilBirthday} dias`}
                      </span>
                      <span className="text-[10px] font-mono text-pink-200">
                        {bday.nextBirthdayBr}
                      </span>
                    </div>
                    <p className="text-xs font-bold text-white truncate">{bday.driverName}</p>
                    {(bday.vehicleBrand || bday.vehiclePlate) && (
                      <p className="text-[10px] text-gray-300 font-mono">
                        🚗 {[bday.vehicleBrand, bday.vehicleModel].filter(Boolean).join(' ')}{bday.vehiclePlate ? ` (${bday.vehiclePlate})` : ''}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        const msg = formatBirthdayWhatsAppMessage({
                          driverName: bday.driverName,
                          brand: bday.vehicleBrand,
                          model: bday.vehicleModel,
                          plate: bday.vehiclePlate,
                          birthdayDateIso: bday.nextBirthdayIso,
                        });
                        openWhatsAppUrl(bday.phone, msg);
                      }}
                      className="px-3 py-1.5 rounded-xl bg-pink-600 hover:bg-pink-500 text-white border border-pink-400/40 text-[11px] font-bold flex items-center gap-1.5 shadow-md shadow-pink-600/25 transition-all cursor-pointer"
                      title="Abrir WhatsApp com a mensagem cadastrada de felicidades"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Enviar Msg de Felicidades</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDismissBirthdayAlert(bday.driverKey, bday.nextBirthdayIso)}
                      className="p-1.5 rounded-xl bg-white/5 hover:bg-white/15 text-gray-300 hover:text-white border border-white/10 transition-all cursor-pointer"
                      title="Ocultar notificação"
                    >
                      <Check className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Banner de Lembretes / Tarefas Pendentes na Tela Inicial */}
        {customReminders.some((r) => !r.completed) && (
          <div className="p-4 rounded-2xl border bg-gradient-to-r from-amber-950/50 via-[#1a1610] to-amber-900/30 border-amber-500/40 shadow-xl shadow-amber-900/15 space-y-3" id="home-custom-reminders-banner">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-amber-500/20 text-amber-300 border border-amber-500/30 shrink-0">
                  <Bell className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-2">
                    <span>📌 Lembretes Pendentes (Não Esquecer)</span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-500 text-slate-950">
                      {customReminders.filter((r) => !r.completed).length}
                    </span>
                  </h3>
                  <p className="text-[11px] text-amber-200/80">
                    Tarefas adicionadas nas Configurações para acompanhar na tela inicial.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setSettingsInitialTab('settings');
                  setSettingsSubModal('reminders');
                  setIsSettingsOpen(true);
                }}
                className="px-3 py-1.5 bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 border border-amber-500/40 rounded-xl text-[11px] font-bold flex items-center gap-1.5 transition-all cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Gerenciar / Novo Lembrete</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {[...customReminders]
                .filter((r) => !r.completed)
                .sort((a, b) => `${a.dueDate}T${a.dueTime || '09:00'}`.localeCompare(`${b.dueDate}T${b.dueTime || '09:00'}`))
                .map((rem) => {
                  const todayIso = getTodayIsoLocal();
                  const isOverdue = rem.dueDate < todayIso;
                  const isToday = rem.dueDate === todayIso;
                  const dateBR = rem.dueDate ? new Date(`${rem.dueDate}T12:00:00`).toLocaleDateString('pt-BR') : '';
                  return (
                    <div
                      key={rem.id}
                      className={`p-3 rounded-xl border flex items-start justify-between gap-2.5 transition-all ${
                        isOverdue
                          ? 'bg-rose-950/40 border-rose-500/40'
                          : isToday
                          ? 'bg-amber-500/15 border-amber-400/50'
                          : 'bg-black/40 border-white/10'
                      }`}
                    >
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span
                            className={`text-[9px] font-black uppercase px-1.5 py-0.5 rounded ${
                              isOverdue
                                ? 'bg-rose-500 text-white'
                                : isToday
                                ? 'bg-amber-500 text-slate-950'
                                : 'bg-blue-500/20 text-blue-300 border border-blue-500/30'
                            }`}
                          >
                            {isOverdue ? 'Atrasado' : isToday ? 'Hoje' : 'Agendado'}
                          </span>
                          <span className="text-[10px] font-mono text-amber-200/90 flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            {dateBR} {rem.dueTime ? `às ${rem.dueTime}` : ''}
                          </span>
                        </div>
                        <p className="text-xs font-bold text-white leading-snug">{rem.title}</p>
                        {rem.notes && <p className="text-[11px] text-gray-300 leading-snug">{rem.notes}</p>}
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleToggleCustomReminder(rem.id)}
                          className="px-2 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/35 text-emerald-300 border border-emerald-500/30 text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                          title="Concluir lembrete"
                        >
                          <Check className="w-3 h-3 stroke-[3]" />
                          <span>Concluir</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteCustomReminder(rem.id)}
                          className="p-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/30 text-rose-300 border border-rose-500/25 cursor-pointer"
                          title="Excluir lembrete"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  );
                })}
            </div>
          </div>
        )}

        {/* Month / Year Navigator Bar (Passar para trás e ir para frente) */}
        <div className="flex flex-wrap items-center justify-between gap-3 bg-[#111111] border border-white/10 rounded-2xl p-3 sm:px-4 shadow-md max-w-3xl mx-auto w-full">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-blue-500/10 text-blue-400 rounded-xl border border-blue-500/20 flex items-center justify-center shrink-0">
              <Calendar className="w-4 h-4" />
            </div>
            <div>
              <span className="text-[10px] uppercase font-bold text-gray-400 tracking-wider block">Competência Financeira</span>
              <span className="text-xs sm:text-sm font-bold text-white capitalize">
                {['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'][selectedMonth]} de {selectedYear}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 bg-[#18181c] p-1.5 rounded-xl border border-white/10 shadow-inner">
            <button
              type="button"
              onClick={() => {
                if (selectedMonth === 0) {
                  setSelectedMonth(11);
                  setSelectedYear(y => y - 1);
                } else {
                  setSelectedMonth(m => m - 1);
                }
              }}
              className="p-1.5 hover:bg-white/10 active:bg-white/20 rounded-lg text-gray-300 hover:text-white transition-all cursor-pointer flex items-center justify-center"
              title="Mês Anterior (Passar para trás)"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <select
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(Number(e.target.value))}
              className="bg-[#242429] border border-white/10 text-white text-xs rounded-lg px-2.5 py-1 font-bold focus:outline-hidden focus:border-blue-500 cursor-pointer"
            >
              {['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'].map((m, idx) => (
                <option key={idx} value={idx} className="bg-neutral-900 text-white">{m}</option>
              ))}
            </select>

            <select
              value={selectedYear}
              onChange={(e) => setSelectedYear(Number(e.target.value))}
              className="bg-[#242429] border border-white/10 text-white text-xs rounded-lg px-2.5 py-1 font-bold focus:outline-hidden focus:border-blue-500 cursor-pointer font-mono"
            >
              {[2023, 2024, 2025, 2026, 2027, 2028].map((y) => (
                <option key={y} value={y} className="bg-neutral-900 text-white">{y}</option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => {
                if (selectedMonth === 11) {
                  setSelectedMonth(0);
                  setSelectedYear(y => y + 1);
                } else {
                  setSelectedMonth(m => m + 1);
                }
              }}
              className="p-1.5 hover:bg-white/10 active:bg-white/20 rounded-lg text-gray-300 hover:text-white transition-all cursor-pointer flex items-center justify-center"
              title="Próximo Mês (Ir para frente)"
            >
              <ChevronRight className="w-4 h-4" />
            </button>

            {(selectedMonth !== new Date().getMonth() || selectedYear !== new Date().getFullYear()) && (
              <button
                type="button"
                onClick={() => {
                  setSelectedMonth(new Date().getMonth());
                  setSelectedYear(new Date().getFullYear());
                }}
                className="ml-1 px-2 py-1 bg-blue-500/20 hover:bg-blue-500/30 text-blue-300 border border-blue-500/30 rounded-lg text-[10px] font-bold transition-all cursor-pointer whitespace-nowrap"
                title="Voltar para o Mês Atual"
              >
                Mês Atual
              </button>
            )}
          </div>
        </div>

        {/* 1. Global KPIs Row */}
        <DashboardStats 
          vehicles={sortedVehicles}
          fuelLogs={fuelLogs}
          maintenanceLogs={maintenanceLogs}
          expenseLogs={expenseLogs}
          finalizedContracts={finalizedContracts}
          selectedMonth={selectedMonth}
          selectedYear={selectedYear}
        />

        {/* 2. Vehicles Grid Heading and Cards */}
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
            <div>
              <h2 className="text-sm font-bold text-white flex items-center gap-2">
                <Layers className="w-4 h-4 text-blue-500" />
                Seus Carros Alugados
              </h2>
              <p className="text-xs text-gray-400">Detalhamento de despesas, pagamentos semanais e nível de tanque entregue.</p>
            </div>
          </div>

          {vehicles.length === 0 ? (
            <div className="bg-[#111111] border border-white/10 rounded-2xl p-8 text-center text-gray-400 flex flex-col items-center justify-center space-y-3">
              <Car className="w-10 h-10 text-gray-600" />
              <p className="text-sm font-semibold text-white">Nenhum veículo cadastrado na sua frota.</p>
              <button
                onClick={() => handleOpenForm('vehicle')}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold rounded-xl transition-colors"
              >
                Cadastrar Primeiro Carro
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-6" id="vehicles-grid">
              {sortedVehicles.map((car) => (
                <VehicleCard
                  key={`veh-${car.id}-${car.plate}`}
                  vehicle={car}
                  vehicleExpenses={expenseLogs.filter((log) => log.vehicleId === car.id)}
                  maintenanceLogs={maintenanceLogs.filter((log) => log.vehicleId === car.id)}
                  vistorias={vistorias.filter((v) => {
                    if (v.vehicleId === car.id) return true;
                    if (v.vehiclePlate) {
                      return v.vehiclePlate.replace(/[^A-Z0-9]/gi, '').toUpperCase() === car.plate.replace(/[^A-Z0-9]/gi, '').toUpperCase();
                    }
                    return false;
                  })}
                  checklistConfig={checklistConfig}
                  onUpdateChecklistConfig={setChecklistConfig}
                  onEdit={handleOpenEditVehicle}
                  onUpdateVehicle={handleUpdateVehicle}
                  onAddExpense={(desc, date, cost) => {
                    const newLog: ExpenseLog = {
                      id: `exp-${Date.now()}`,
                      vehicleId: car.id,
                      date,
                      category: 'Outros',
                      description: desc,
                      cost,
                    };
                    setExpenseLogs((prev) => [newLog, ...prev]);
                  }}
                  onDeleteExpense={(id) => {
                    setExpenseLogs((prev) => prev.filter((log) => log.id !== id));
                  }}
                  onDeleteVehicle={handleDeleteVehicle}
                  selectedMonth={selectedMonth}
                  selectedYear={selectedYear}
                  finalizedContracts={finalizedContracts}
                  onSaveVistoria={handleSaveVistoria}
                  onApproveVistoria={handleApproveVistoria}
                  onDeleteVistoria={handleDeleteVistoria}
                  isQuotaExhausted={isQuotaExhausted}
                  onDeleteAllVistorias={handleDeleteAllVistoriasForVehicle}
                  onOpenRentalContract={(v) => {
                    setSelectedContractVehicle(v);
                    setIsRentalContractOpen(true);
                  }}
                  onFinalizeContract={(v) => setVehiclePendingFinalize(v)}
                  onOpenAgenda={(name, phone) => {
                    if (name) {
                      setAgendaPreFill({ name, phone: phone || '' });
                    } else {
                      setAgendaPreFill(null);
                    }
                    setIsAgendaOpen(true);
                  }}
                  sinistroLogs={sinistroLogs.filter((s) => s.vehicleId === car.id)}
                  onAddSinistro={(sinistro) => {
                    setSinistroLogs((prev) => [sinistro, ...prev]);
                    sendAppNotification(`🚨 Sinistro Registrado: ${car.brand} (${car.plate})`, {
                      body: `${sinistro.description} — Custo estimado: R$ ${(sinistro.repairCost || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}.`,
                      eventKey: 'sinistro_logged',
                    });
                  }}
                  onDeleteSinistro={(id) => setSinistroLogs((prev) => prev.filter((s) => s.id !== id))}
                  onOpenLogForm={handleOpenForm}
                  onOpenInterestCalculator={(v) => {
                    setInterestCalcVehicle(v);
                    setIsInterestCalcOpen(true);
                  }}
                  onShowDeleteConfirm={handleShowDeleteConfirm}
                />
              ))}
            </div>
          )}
        </div>

        {/* 3. Main History Logs Section (Histórico Geral & Manutenções por Carro) */}
        <div id="history-section" className="space-y-4 pt-4 border-t border-white/5">
          <HistoryLogs
            vehicles={sortedVehicles}
            fuelLogs={fuelLogs}
            maintenanceLogs={maintenanceLogs}
            expenseLogs={expenseLogs}
            vistorias={vistorias}
            onDeleteFuel={handleDeleteFuel}
            onDeleteMaintenance={handleDeleteMaintenance}
            onDeleteExpense={handleDeleteExpense}
            onDeleteVistoria={handleDeleteVistoria}
            onUpdateFuel={handleUpdateFuel}
            onUpdateMaintenance={handleUpdateMaintenance}
            onUpdateExpense={handleUpdateExpense}
            onUpdateVistoria={handleUpdateVistoria}
            onClearAllVistorias={handleClearAllVistorias}
            onSwitchMaintToExpense={handleSwitchMaintToExpense}
            onSwitchExpenseToMaint={handleSwitchExpenseToMaint}
            onShowDeleteConfirm={handleShowDeleteConfirm}
            defaultExpanded={false}
          />
        </div>

        {/* Quick Launch Actions (Abaixo dos Carros - Lado a Lado) */}
        <div className="grid grid-cols-2 gap-3 max-w-xl mx-auto w-full">
          <button
            type="button"
            onClick={() => handleOpenForm('maintenance')}
            className="flex items-center justify-center gap-2 p-3 bg-amber-500/10 hover:bg-amber-500/20 text-amber-400 border border-amber-500/20 rounded-2xl transition-all cursor-pointer shadow-lg shadow-amber-500/5 group"
          >
            <Wrench className="w-4 h-4 group-hover:rotate-12 transition-transform shrink-0" />
            <span className="text-xs font-bold uppercase tracking-tight truncate">Manutenção</span>
          </button>
          
          <button
            type="button"
            onClick={() => handleOpenForm('expense')}
            className="flex items-center justify-center gap-2 p-3 bg-blue-500/10 hover:bg-blue-500/20 text-blue-400 border border-blue-500/20 rounded-2xl transition-all cursor-pointer shadow-lg shadow-blue-500/5 group"
          >
            <Coins className="w-4 h-4 group-hover:translate-y-[-2px] transition-transform shrink-0" />
            <span className="text-xs font-bold uppercase tracking-tight truncate">Despesa</span>
          </button>
        </div>
        
      </main>

      {/* Footer Branding */}
      <footer className="bg-[#0d0d0d] border-t border-white/5 py-6 text-center text-xs text-gray-500 shrink-0" id="app-footer">
        <p>© 2026 Gestão de Frota. Desenvolvido para administração de carros alugados.</p>
      </footer>

      {/* Interactive Log Entry Dialog Modal Form */}
      <LogForms 
        isOpen={isFormOpen}
        onClose={() => { setIsFormOpen(false); setActiveFormType(null); setVehicleToEdit(null); setGlobalPrefilledData(null); }}
        formType={activeFormType}
        vehicles={vehicles}
        selectedVehicleId={selectedVehicleId}
        vehicleToEdit={vehicleToEdit}
        contacts={contacts}
        prefilledData={globalPrefilledData}
        onSaveVehicle={handleSaveVehicle}
        onSaveFuel={handleSaveFuel}
        onSaveMaintenance={handleSaveMaintenance}
        onSaveExpense={handleSaveExpense}
        onSaveSinistro={(s) => setSinistroLogs(prev => [s, ...prev])}
        onSaveContact={handleSaveContact}
        onTypeChange={(type) => setActiveFormType(type as any)}
      />

      {/* Agenda Modal */}
      <AgendaModal
        isOpen={isAgendaOpen}
        onClose={() => {
          setIsAgendaOpen(false);
          setAgendaPreFill(null);
        }}
        contacts={contacts}
        vehicles={sortedVehicles}
        onSaveContact={handleSaveContact}
        onSaveMultipleContacts={handleSaveMultipleContacts}
        onDeleteContact={handleDeleteContact}
        onUpdateVehicle={handleUpdateVehicle}
        preFill={agendaPreFill}
      />

      {/* Cadastrar / Editar Motorista Modal */}
      <RegisterDriverModal
        isOpen={isRegisterDriverOpen}
        onClose={() => {
          setIsRegisterDriverOpen(false);
          setDriverToEdit(null);
        }}
        vehicles={sortedVehicles}
        onSaveContact={handleSaveContact}
        onUpdateVehicle={handleUpdateVehicle}
        preSelectedVehicleId={preSelectedVehicleIdForDriver}
        driverToEdit={driverToEdit}
      />

      {/* Editor de Contrato Completo e Cláusulas */}
      <ContractEditorModal
        isOpen={isContractEditorOpen}
        onClose={() => setIsContractEditorOpen(false)}
        vehicles={sortedVehicles}
        onContractUpdated={syncContractTemplatesToCloud}
      />

      {/* Global Document Upload Modal */}
      <DocumentUploadModal
        isOpen={isUploadDocOpen}
        onClose={() => setIsUploadDocOpen(false)}
        vehicles={sortedVehicles}
        onUploadDocument={handleUploadDocument}
      />

      {/* Central de Ajuda Modal */}
      <HelpModal
        isOpen={isHelpOpen}
        onClose={() => setIsHelpOpen(false)}
        onExportBackup={handleDownloadBackup}
        onImportBackup={handleUploadBackup}
        onResetSelectedData={handleResetSelectedData}
      />

      {/* Contratos Finalizados Modal */}
      <FinalizedContractsModal
        isOpen={isFinalizedContractsOpen}
        onClose={() => setIsFinalizedContractsOpen(false)}
        contracts={finalizedContracts}
        vehicles={sortedVehicles}
        vistorias={vistorias}
        onDeleteContract={handleDeleteFinalizedContract}
        onDeleteVehicleDocument={(vehicleId, docId) => {
          const targetVeh = vehicles.find(v => v.id === vehicleId);
          if (targetVeh) {
            handleUpdateVehicle({
              ...targetVeh,
              documents: (targetVeh.documents || []).filter(d => d.id !== docId)
            });
          }
        }}
        onMarkContractAsViewed={handleMarkContractAsViewed}
        onMarkAllAsViewed={handleMarkAllContractsAsViewed}
        onDownloadBackup={handleDownloadBackup}
        onAddLateDebit={handleAddLateDebitToContract}
        onRemoveLateDebit={handleRemoveLateDebitFromContract}
        onCompleteQuitation={handleCompleteQuitationContract}
      />

      {/* Settings Modal */}
      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => {
          setIsSettingsOpen(false);
          setSettingsSubModal(null);
        }}
        disableFridayReminder={disableFridayReminder}
        onToggleFridayReminder={handleToggleFridayReminder}
        maintNotificationsEnabled={maintNotificationsEnabled}
        onToggleMaintNotifications={handleToggleMaintNotifications}
        vehicles={sortedVehicles}
        onTriggerMaintNotificationCheck={triggerMaintNotificationCheck}
        fuelLogs={fuelLogs}
        maintenanceLogs={maintenanceLogs}
        expenseLogs={expenseLogs}
        vistorias={vistorias}
        selectedMonth={selectedMonth}
        selectedYear={selectedYear}
        onMonthChange={(yr, mo) => {
          setSelectedYear(yr);
          setSelectedMonth(mo);
        }}
        onDeleteFuel={handleDeleteFuel}
        onDeleteMaintenance={handleDeleteMaintenance}
        onDeleteExpense={handleDeleteExpense}
        onDeleteVistoria={handleDeleteVistoria}
        onUpdateFuel={handleUpdateFuel}
        onUpdateMaintenance={handleUpdateMaintenance}
        onUpdateExpense={handleUpdateExpense}
        onUpdateVistoria={handleUpdateVistoria}
        onClearAllVistorias={handleClearAllVistorias}
        onSwitchMaintToExpense={handleSwitchMaintToExpense}
        onSwitchExpenseToMaint={handleSwitchExpenseToMaint}
        onShowDeleteConfirm={handleShowDeleteConfirm}
        onOpenBatchOdometer={() => setIsBatchOdometerOpen(true)}
        initialTab={settingsInitialTab}
        initialSubModal={settingsSubModal}
        onContractUpdated={syncContractTemplatesToCloud}
        onOpenContractEditor={() => setIsContractEditorOpen(true)}
        customReminders={customReminders}
        onAddReminder={handleAddCustomReminder}
        onToggleReminder={handleToggleCustomReminder}
        onDeleteReminder={handleDeleteCustomReminder}
        onUpdateReminder={handleUpdateCustomReminder}
      />

      {/* Centro de Notificações Modal */}
      <NotificationCenterModal
        isOpen={isNotificationCenterOpen}
        onClose={() => setIsNotificationCenterOpen(false)}
        onPreferencesChange={() => {
          if (disableFridayReminder) {
            cancelVistoriaReminders();
          } else {
            scheduleVistoriaReminders();
          }
          scheduleMonthEndTollNotification();
          scheduleFirstOfMonthTollNotification();
          syncFleetScheduledNotifications(vehicles);
        }}
      />

      <ChecklistConfigModal
        isOpen={isChecklistConfigOpen}
        onClose={() => setIsChecklistConfigOpen(false)}
        config={checklistConfig}
        onSave={(newConfig) => {
          setChecklistConfig(newConfig);
          setIsChecklistConfigOpen(false);
        }}
      />

      <RentalContractModal
        isOpen={isRentalContractOpen}
        onClose={() => {
          setIsRentalContractOpen(false);
          setSelectedContractVehicle(null);
        }}
        vehicle={selectedContractVehicle}
        vehicles={sortedVehicles}
        onUpdateVehicle={handleUpdateVehicle}
        checklistConfig={checklistConfig}
        onSaveVistoria={handleSaveVistoria}
        contacts={contacts}
        onSaveContact={handleSaveContact}
        onOpenContractSettings={() => {
          setIsRentalContractOpen(false);
          setIsContractEditorOpen(true);
        }}
        onOpenContractEditor={() => {
          setIsRentalContractOpen(false);
          setIsContractEditorOpen(true);
        }}
      />

      <ReportsAndHistoryModal
        isOpen={isReportsModalOpen}
        onClose={() => setIsReportsModalOpen(false)}
        initialTab={reportsModalTab}
        vehicles={sortedVehicles}
        fuelLogs={fuelLogs}
        maintenanceLogs={maintenanceLogs}
        expenseLogs={expenseLogs}
        vistorias={vistorias}
        selectedMonth={selectedMonth}
        selectedYear={selectedYear}
        onDeleteFuel={handleDeleteFuel}
        onDeleteMaintenance={handleDeleteMaintenance}
        onDeleteExpense={handleDeleteExpense}
        onDeleteVistoria={handleDeleteVistoria}
        onUpdateFuel={handleUpdateFuel}
        onUpdateMaintenance={handleUpdateMaintenance}
        onUpdateExpense={handleUpdateExpense}
        onUpdateVistoria={handleUpdateVistoria}
        onClearAllVistorias={handleClearAllVistorias}
        onSwitchMaintToExpense={handleSwitchMaintToExpense}
        onSwitchExpenseToMaint={handleSwitchExpenseToMaint}
        onShowDeleteConfirm={handleShowDeleteConfirm}
      />

      {/* Confirmation Modal: Finalize Contract (Vehicle Preserved) */}
      <ConfirmFinalizeContractModal
        isOpen={!!vehiclePendingFinalize}
        vehicle={vehiclePendingFinalize}
        sinistroLogs={vehiclePendingFinalize ? sinistroLogs.filter((s) => s.vehicleId === vehiclePendingFinalize.id) : []}
        expenseLogs={vehiclePendingFinalize ? expenseLogs.filter((e) => e.vehicleId === vehiclePendingFinalize.id) : []}
        maintenanceLogs={vehiclePendingFinalize ? maintenanceLogs.filter((m) => m.vehicleId === vehiclePendingFinalize.id) : []}
        onConfirm={handleConfirmFinalizeContract}
        onCancel={() => setVehiclePendingFinalize(null)}
      />

      {/* Batch Odometer Modal (#9) */}
      <BatchOdometerModal
        isOpen={isBatchOdometerOpen}
        onClose={() => setIsBatchOdometerOpen(false)}
        vehicles={sortedVehicles}
        onBatchUpdateVehicles={(updatedList) => {
          setVehicles(updatedList);
        }}
      />

      {/* Interest & Fine Calculator Modal */}
      <InterestCalculatorModal
        isOpen={isInterestCalcOpen}
        onClose={() => setIsInterestCalcOpen(false)}
        vehicles={sortedVehicles}
        selectedVehicle={interestCalcVehicle}
      />

      {/* Confirmation Modal: Vehicle Deletion */}
      <ConfirmDeleteModal
        isOpen={!!vehiclePendingDelete}
        title="Excluir Veículo da Frota?"
        description={`Tem certeza que deseja excluir o veículo ${vehiclePendingDelete?.brand} ${vehiclePendingDelete?.model} (${vehiclePendingDelete?.plate})?`}
        warningNote="Todos os dados, manutenções e despesas serão consolidados e salvos automaticamente em PDF na pasta 'Contratos Finalizados'."
        confirmButtonText="Sim, Excluir e Baixar PDF"
        onConfirm={handleConfirmDeleteVehicle}
        onCancel={() => setVehiclePendingDelete(null)}
      />

      {/* Confirmation Modal: Dataset Reset */}
      <ConfirmDeleteModal
        isOpen={isResetConfirmOpen}
        title="Zerar Dados do Aplicativo?"
        description="Esta ação limpará todos os veículos, manutenções, despesas, contatos e vistorias para que o aplicativo/APK fique 100% limpo e sem dados."
        warningNote="Recomendamos fazer o download do backup antes de zerar se desejar guardar uma cópia."
        confirmButtonText="Sim, Zerar Todos os Dados"
        onConfirm={handleConfirmResetData}
        onCancel={() => setIsResetConfirmOpen(false)}
      />

      {/* Confirmation Modal: Generic Delete (vistorias, maintenance, expenses) */}
      <ConfirmDeleteModal
        isOpen={Boolean(deleteConfirm?.isOpen)}
        title={deleteConfirm?.title || 'Excluir Item?'}
        description={deleteConfirm?.description || 'Deseja realmente excluir este item?'}
        onConfirm={() => {
          if (deleteConfirm?.onConfirm) {
            deleteConfirm.onConfirm();
          }
          setDeleteConfirm(null);
        }}
        onCancel={() => setDeleteConfirm(null)}
      />

      {/* Action Toast Banner */}
      {deleteToastMsg && (
        <div className="fixed bottom-6 right-6 z-[3000] max-w-md bg-zinc-900 border border-emerald-500/40 text-white p-4 rounded-2xl shadow-2xl flex items-center justify-between gap-3 animate-in slide-in-from-bottom-5 duration-200">
          <p className="text-xs font-semibold leading-relaxed text-emerald-300">
            {deleteToastMsg}
          </p>
          <button
            onClick={() => setDeleteToastMsg(null)}
            className="p-1 text-gray-400 hover:text-white rounded-lg hover:bg-white/10"
          >
            ✕
          </button>
        </div>
      )}

      {/* About GKD Mobility App Modal */}
      <AboutAppModal
        isOpen={isAboutModalOpen}
        onClose={() => setIsAboutModalOpen(false)}
        onOpenLogoViewer={() => setIsLogoViewerOpen(true)}
        totalVehicles={vehicles.length}
      />

      {/* Large Fullscreen Logo Viewer Modal */}
      <LogoViewerModal
        isOpen={isLogoViewerOpen}
        onClose={() => setIsLogoViewerOpen(false)}
      />

      {/* Pop-up Lembrete de 30 Dias: Devolução de Caução & Termo de Quitação */}
      {is30DayQuitationPopupOpen && matured30DayContracts.length > 0 && (
        <div className="fixed inset-0 z-[2100] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-150">
          <div className="bg-[#141416] border border-emerald-500/40 rounded-2xl w-full max-w-lg p-5 space-y-4 shadow-2xl">
            <div className="flex items-start justify-between gap-3 border-b border-white/10 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="p-2.5 rounded-xl bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                  <BellRing className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white">
                    Lembrete 30 Dias: Devolução de Caução & Quitação
                  </h3>
                  <p className="text-[11px] text-emerald-300">
                    {matured30DayContracts.length} contrato(s) completaram o prazo de 30 dias após a devolução
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  localStorage.setItem('fleet_30d_popup_dismissed_date', getTodayIsoLocal());
                  setIs30DayQuitationPopupOpen(false);
                }}
                className="p-1.5 text-gray-400 hover:text-white bg-white/5 hover:bg-white/10 rounded-lg cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
              {matured30DayContracts.map(({ contract, dueIso }) => {
                const saldo = contract.settlement?.saldoFinal ?? 0;
                const isRefund = saldo >= 0;
                const lateCount = (contract.lateDebits || []).length;
                return (
                  <div
                    key={contract.id}
                    className="p-3 rounded-xl bg-white/[0.03] border border-white/10 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-white">
                        {contract.brand} {contract.model} ({contract.plate})
                      </span>
                      <span className="text-[10px] font-mono text-amber-300 bg-amber-500/10 px-2 py-0.5 rounded border border-amber-500/20">
                        Prazo: {new Date(`${dueIso}T12:00:00`).toLocaleDateString('pt-BR')}
                      </span>
                    </div>
                    <p className="text-xs text-gray-300">
                      Motorista: <strong className="text-white">{contract.driver}</strong> • {lateCount} lançamento(s) nos 30 dias
                    </p>
                    <div
                      className={`px-3 py-2 rounded-lg border text-xs font-mono font-bold flex items-center justify-between ${
                        isRefund
                          ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                          : 'bg-rose-500/15 border-rose-500/30 text-rose-300'
                      }`}
                    >
                      <span>{isRefund ? 'VALOR DEVIDO DA CAUÇÃO A DEVOLVER:' : 'SALDO DEVEDOR DO MOTORISTA:'}</span>
                      <span>R$ {Math.abs(saldo).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</span>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-white/10">
              <button
                type="button"
                onClick={() => {
                  localStorage.setItem('fleet_30d_popup_dismissed_date', getTodayIsoLocal());
                  setIs30DayQuitationPopupOpen(false);
                }}
                className="px-3.5 py-2 text-xs font-bold text-gray-300 hover:text-white bg-white/5 hover:bg-white/10 rounded-xl border border-white/10 cursor-pointer"
              >
                Lembrar Mais Tarde
              </button>
              <button
                type="button"
                onClick={() => {
                  localStorage.setItem('fleet_30d_popup_dismissed_date', getTodayIsoLocal());
                  setIs30DayQuitationPopupOpen(false);
                  setIsFinalizedContractsOpen(true);
                }}
                className="px-4 py-2 text-xs font-bold text-slate-950 bg-emerald-400 hover:bg-emerald-300 rounded-xl shadow-md shadow-emerald-500/20 cursor-pointer"
              >
                Abrir e Emitir Termo de Quitação
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Global Voice Assistant Floating Button */}
      <GlobalVoiceAssistant onDataExtracted={handleGlobalDataExtracted} />
    </div>
  );
}
