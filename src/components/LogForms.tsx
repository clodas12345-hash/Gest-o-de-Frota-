import React, { useState, useEffect, useRef } from 'react';
import { Vehicle, VehicleDocument, FuelLog, MaintenanceLog, ExpenseLog, AgendaContact, SinistroLog, TireState, PromisePayment, IpvaPaymentOptionsInfo, MAINTENANCE_CATEGORIES, MAINTENANCE_SCOPES, getScopesForCategory } from '../types';
import { X, Save, AlertCircle, Users, BookOpen, Sparkles, Mic, MicOff, Calculator, Plus, Trash2, User, Phone, Search, Smartphone, Check, Upload, ExternalLink, AlertTriangle, Car, Calendar, Camera, Shield, Bell, Paperclip, Eye, FileText, Building2, FilePlus, Layers, FileCheck, Loader2, Wrench, Coins, CheckCircle2, History } from 'lucide-react';
import { Contacts } from '@capacitor-community/contacts';
import { Capacitor } from '@capacitor/core';
import { generateNextContractNumber } from '../utils/contractHelper';
import {
  fetchFipeByCode,
  fetchFipeByDetails,
  fetchFipeBrands,
  fetchFipeModels,
  fetchFipeYears,
  fetchFipeDetailBySelection,
  getSeasonalNextYearIpvaInfo,
  BR_STATES,
  fetchIpvaPaymentOptions,
  calculateIpvaPaymentBreakdown,
  estimateIpvaValueFromFipe,
} from '../utils/fipeService';
import CurrencyInput from './CurrencyInput';
import { PaymentDateConfirmModal } from './PaymentDateConfirmModal';
import {
  WEEKDAY_OPTIONS,
  getDueDayTextFromWeekday,
  resolveVehiclePaymentDayOfWeek,
  syncVehiclePaymentsOnCadastroChange,
} from '../utils/paymentSchedule';
import { isVehicleRented } from '../utils/driverHistory';

const getTodayStr = (): string => {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

const toTitleCase = (str: string): string => {
  if (!str) return '';
  return str
    .split(/\s+/)
    .map((word) => {
      if (!word) return '';
      return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
    })
    .join(' ');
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

const processUploadedFileAsync = (file: File, defaultCategory: string = 'Documentos'): Promise<VehicleDocument> => {
  return new Promise((resolve) => {
    const sizeInMb = (file.size / (1024 * 1024)).toFixed(2);
    const sizeStr = Number(sizeInMb) < 0.1 
      ? `${(file.size / 1024).toFixed(0)} KB` 
      : `${sizeInMb} MB`;
    const todayStr = getTodayStr();
    const isImage = file.type.startsWith('image/');
    const isPdf = file.type.includes('pdf') || file.name.toLowerCase().endsWith('.pdf');

    if (isImage) {
      const reader = new FileReader();
      reader.onload = (ev) => {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement('canvas');
          let w = img.width;
          let h = img.height;
          const maxD = 900;
          if (w > maxD || h > maxD) {
            if (w > h) { h = Math.round((h * maxD) / w); w = maxD; }
            else { w = Math.round((w * maxD) / h); h = maxD; }
          }
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.drawImage(img, 0, 0, w, h);
            resolve({
              id: `doc-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
              name: file.name,
              category: defaultCategory,
              uploadDate: todayStr,
              fileSize: sizeStr,
              fileType: 'image',
              contentUrl: canvas.toDataURL('image/jpeg', 0.7)
            });
          } else {
            resolve({
              id: `doc-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
              name: file.name,
              category: defaultCategory,
              uploadDate: todayStr,
              fileSize: sizeStr,
              fileType: 'image',
              contentUrl: ev.target?.result as string
            });
          }
        };
        img.onerror = () => {
          resolve({
            id: `doc-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
            name: file.name,
            category: defaultCategory,
            uploadDate: todayStr,
            fileSize: sizeStr,
            fileType: 'image',
            contentUrl: ev.target?.result as string
          });
        };
        img.src = ev.target?.result as string;
      };
      reader.readAsDataURL(file);
    } else {
      const reader = new FileReader();
      reader.onload = (ev) => {
        resolve({
          id: `doc-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
          name: file.name,
          category: defaultCategory,
          uploadDate: todayStr,
          fileSize: sizeStr,
          fileType: isPdf ? 'pdf' : 'other',
          contentUrl: ev.target?.result as string
        });
      };
      reader.readAsDataURL(file);
    }
  });
};

interface LogFormsProps {
  isOpen: boolean;
  onClose: () => void;
  formType: 'vehicle' | 'fuel' | 'maintenance' | 'expense' | 'sinistro' | null;
  vehicles: Vehicle[];
  selectedVehicleId?: string;
  vehicleToEdit?: Vehicle | null;
  contacts?: AgendaContact[];
  prefilledData?: any;
  
  onSaveVehicle: (vehicle: Vehicle) => void;
  onSaveFuel: (log: Omit<FuelLog, 'id'>) => void;
  onSaveMaintenance: (log: Omit<MaintenanceLog, 'id'>) => void;
  onSaveExpense: (log: Omit<ExpenseLog, 'id'>) => void;
  onSaveSinistro?: (sinistro: SinistroLog) => void;
  onSaveContact?: (contact: AgendaContact) => void;
  onTypeChange?: (type: 'vehicle' | 'fuel' | 'maintenance' | 'expense' | 'sinistro') => void;
}

const VEHICLE_DRAFT_KEY = 'fleet_add_vehicle_draft';

export function LogForms({
  isOpen,
  onClose,
  formType,
  vehicles,
  selectedVehicleId = '',
  vehicleToEdit = null,
  contacts = [],
  prefilledData = null,
  onSaveVehicle,
  onSaveFuel,
  onSaveMaintenance,
  onSaveExpense,
  onSaveSinistro,
  onSaveContact,
  onTypeChange,
}: LogFormsProps) {
  // Selected vehicle id state
  const [vehicleId, setVehicleId] = useState(selectedVehicleId || (vehicles[0]?.id || ''));
  const [error, setError] = useState('');

  // 1. Vehicle Form State
  const [brand, setBrand] = useState('');
  const [model, setModel] = useState('');
  const [plate, setPlate] = useState('');
  const [color, setColor] = useState('');
  const [yearFab, setYearFab] = useState<number | ''>('');
  const [yearModel, setYearModel] = useState<number | ''>('');
  const [rentalCompany, setRentalCompany] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [initialKm, setInitialKm] = useState<number | undefined>(undefined);
  const [contractNumber, setContractNumber] = useState('');
  const [valorRecebido, setValorRecebido] = useState(0);
  const [valorSemanal, setValorSemanal] = useState(0);
  const [paymentDayOfWeek, setPaymentDayOfWeek] = useState<number | undefined>(undefined);
  const [autoMonthlyPayments, setAutoMonthlyPayments] = useState<boolean>(true);
  const [financiamento, setFinanciamento] = useState(0);
  const [seguro, setSeguro] = useState(0);
  const [ipva, setIpva] = useState(0);
  const [showIpvaParcelado, setShowIpvaParcelado] = useState(false);
  const [ipvaTotal, setIpvaTotal] = useState<number>(0);
  const [ipvaParcelas, setIpvaParcelas] = useState<number>(10);
  const [manutencaoPreventiva, setManutencaoPreventiva] = useState(0);
  const [currentKm, setCurrentKm] = useState(0);
  const [preventiveMaintNextKm, setPreventiveMaintNextKm] = useState<number | undefined>(undefined);
  const [preventiveMaintIntervalKm, setPreventiveMaintIntervalKm] = useState<number | ''>('');
  const [preventiveMaintDate, setPreventiveMaintDate] = useState('');
  const [fuelLevel, setFuelLevel] = useState<number | ''>('');
  const [driver, setDriver] = useState('');
  const [driverPhone, setDriverPhone] = useState('');
  const [tenantEmail, setTenantEmail] = useState('');
  const [tenantCpfCnpj, setTenantCpfCnpj] = useState('');
  const [tenantRg, setTenantRg] = useState('');
  const [tenantCnh, setTenantCnh] = useState('');
  const [tenantAddress, setTenantAddress] = useState('');
  const [fineRate, setFineRate] = useState<number | ''>('');
  const [dailyInterestRate, setDailyInterestRate] = useState<number | ''>('');
  const [tireSize, setTireSize] = useState('');
  const [driverCnhExpiration, setDriverCnhExpiration] = useState('');
  const [driverBirthDate, setDriverBirthDate] = useState('');
  const [driverCnhPhotoUrl, setDriverCnhPhotoUrl] = useState('');
  const [driverCnhFileName, setDriverCnhFileName] = useState('');
  const [driverAddressProofUrl, setDriverAddressProofUrl] = useState('');
  const [driverAddressFileName, setDriverAddressFileName] = useState('');
  const cnhFileInputRef = useRef<HTMLInputElement>(null);
  const addressFileInputRef = useRef<HTMLInputElement>(null);
  const extraDocsFileInputRef = useRef<HTMLInputElement>(null);
  const [attachedDocs, setAttachedDocs] = useState<VehicleDocument[]>([]);
  const [isProcessingDocs, setIsProcessingDocs] = useState(false);
  const [previewModalDoc, setPreviewModalDoc] = useState<VehicleDocument | null>(null);
  const [tires, setTires] = useState<TireState[]>([]);
  const [caucaoValor, setCaucaoValor] = useState(0);
  const [caucaoData, setCaucaoData] = useState('');
  const [caucaoObservacoes, setCaucaoObservacoes] = useState('');
  const [promisePayments, setPromisePayments] = useState<PromisePayment[]>([]);
  const [showAddCaucaoPromise, setShowAddCaucaoPromise] = useState(false);
  const [newCaucaoPromiseDate, setNewCaucaoPromiseDate] = useState(() => getTodayStr());
  const [newCaucaoPromiseAmount, setNewCaucaoPromiseAmount] = useState<number>(0);
  const [showBatchCaucaoPromise, setShowBatchCaucaoPromise] = useState(false);
  const [batchCaucaoCount, setBatchCaucaoCount] = useState<number | ''>(10);
  const [batchCaucaoAmount, setBatchCaucaoAmount] = useState<number>(100);
  const [batchCaucaoFrequency, setBatchCaucaoFrequency] = useState<'semanal' | 'quinzenal' | 'mensal'>('semanal');
  const [batchCaucaoStartDate, setBatchCaucaoStartDate] = useState(() => getTodayStr());
  const [batchCaucaoItems, setBatchCaucaoItems] = useState<Array<{ id: string; date: string; amount: number }>>([]);
  const [showLogPromiseHistory, setShowLogPromiseHistory] = useState(false);
  const [promiseConfirmTarget, setPromiseConfirmTarget] = useState<{ id: string; amount: number; label: string } | null>(null);

  const handleGenerateBatchCaucaoItems = () => {
    const count = Math.max(1, Math.min(52, Number(batchCaucaoCount) || 1));
    const amount = Number(batchCaucaoAmount) || 0;
    const start = batchCaucaoStartDate ? new Date(batchCaucaoStartDate + 'T12:00:00') : new Date();
    const intervalDays = batchCaucaoFrequency === 'quinzenal' ? 15 : batchCaucaoFrequency === 'mensal' ? 30 : 7;
    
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
    setBatchCaucaoItems(items);
  };

  const handleSaveBatchCaucaoPromises = () => {
    if (batchCaucaoItems.length === 0) return;
    const newPromises: PromisePayment[] = batchCaucaoItems.map(item => ({
      id: item.id || `prom-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      date: item.date || getTodayStr(),
      amount: Number(item.amount) || 0,
      isPaid: false
    }));

    setPromisePayments(prev => [...prev, ...newPromises]);
    setBatchCaucaoItems([]);
    setShowBatchCaucaoPromise(false);
  };
  const [nextVistoriaDate, setNextVistoriaDate] = useState('');
  const [insuranceExpirationDate, setInsuranceExpirationDate] = useState('');
  const [showAddExpense, setShowAddExpense] = useState(false);
  const [custoExtra, setCustoExtra] = useState(0);
  const [custoExtraLabel, setCustoExtraLabel] = useState('Outras Despesas');
  const [expenseParcelado, setExpenseParcelado] = useState(false);
  const [expenseTotalVal, setExpenseTotalVal] = useState<number>(0);
  const [expenseNumParcelas, setExpenseNumParcelas] = useState<number>(10);
  const [extraExpenses, setExtraExpenses] = useState<{ id: string; label: string; value: number; parcelasPagas?: number; parcelasTotais?: number; startDate?: string; }[]>([]);
  const ipvaSeason = getSeasonalNextYearIpvaInfo();
  const [fipeCode, setFipeCode] = useState('');
  const [fipeValue, setFipeValue] = useState<number | undefined>(undefined);
  const [fipeDebtValue, setFipeDebtValue] = useState<number | undefined>(undefined);
  const [nextYearIpvaValue, setNextYearIpvaValue] = useState<number | undefined>(undefined);
  const [isIpvaManual, setIsIpvaManual] = useState(false);
  const [nextYearIpvaState, setNextYearIpvaState] = useState<string>('SP');
  const [nextYearIpvaPaymentInfo, setNextYearIpvaPaymentInfo] = useState<IpvaPaymentOptionsInfo | undefined>(undefined);
  const [isLoadingIpvaPayment, setIsLoadingIpvaPayment] = useState(false);
  const [ipvaPaymentError, setIpvaPaymentError] = useState('');
  const [fipeRefMonth, setFipeRefMonth] = useState('');
  const [isFipeLoading, setIsFipeLoading] = useState(false);
  const [fipeError, setFipeError] = useState('');
  const [fipeSearchMode, setFipeSearchMode] = useState<'selection' | 'code'>('selection');
  const [fipeVehicleType, setFipeVehicleType] = useState<'carros' | 'motos' | 'caminhoes'>('carros');
  const [fipeBrands, setFipeBrands] = useState<{ codigo: string; nome: string }[]>([]);
  const [fipeModels, setFipeModels] = useState<{ codigo: string; nome: string }[]>([]);
  const [fipeYears, setFipeYears] = useState<{ codigo: string; nome: string }[]>([]);
  const [selectedFipeBrandId, setSelectedFipeBrandId] = useState('');
  const [selectedFipeModelId, setSelectedFipeModelId] = useState('');
  const [selectedFipeYearId, setSelectedFipeYearId] = useState('');
  const [isFipeBrandsLoading, setIsFipeBrandsLoading] = useState(false);
  const [isFipeModelsLoading, setIsFipeModelsLoading] = useState(false);
  const [isFipeYearsLoading, setIsFipeYearsLoading] = useState(false);

  // 2. Fuel Form State
  const [fuelDate, setFuelDate] = useState(getTodayStr);
  const [fuelKm, setFuelKm] = useState(0);
  const [fuelLiters, setFuelLiters] = useState(0);
  const [fuelPricePerLiter, setFuelPricePerLiter] = useState(0);
  const [fuelTotalCost, setFuelTotalCost] = useState(0);
  const [fuelType, setFuelType] = useState<FuelLog['fuelType']>('Gasolina');
  const [fuelStation, setFuelStation] = useState('');

  // 3. Maintenance Form State
  const [maintDate, setMaintDate] = useState(getTodayStr);
  const [maintType, setMaintType] = useState<MaintenanceLog['type']>('Revisão');
  const [maintCategory, setMaintCategory] = useState<string>('Revisão Periódica / Concessionária');
  const [maintScope, setMaintScope] = useState<string>('Troca de Óleo, Filtros e Lubrificantes');

  useEffect(() => {
    const scopes = getScopesForCategory(maintCategory);
    if (!scopes.includes(maintScope)) {
      setMaintScope(scopes[0] || '');
    }
  }, [maintCategory]);
  const [maintDescription, setMaintDescription] = useState('');
  const [maintCost, setMaintCost] = useState(0);
  const [maintCurrentKm, setMaintCurrentKm] = useState<number | undefined>(undefined);
  const [maintShop, setMaintShop] = useState('');
  const [maintShopPhone, setMaintShopPhone] = useState('');
  const [maintNextKm, setMaintNextKm] = useState<number | undefined>(undefined);
  const [maintBoNumber, setMaintBoNumber] = useState('');
  const [maintPartsReplaced, setMaintPartsReplaced] = useState('');
  const [maintParcelasPagas, setMaintParcelasPagas] = useState<number | undefined>(undefined);
  const [maintParcelasTotais, setMaintParcelasTotais] = useState<number | undefined>(undefined);
  const [maintReceiptUrl, setMaintReceiptUrl] = useState('');
  const [maintInvoiceFileName, setMaintInvoiceFileName] = useState('');
  const [maintTireSize, setMaintTireSize] = useState('');
  const maintInvoiceInputRef = useRef<HTMLInputElement>(null);
  const fipeTimeoutRef = useRef<any>(null);
  
  // 5. Sinistro Form State
  const [sinistroDate, setSinistroDate] = useState(getTodayStr);
  const [sinistroDescription, setSinistroDescription] = useState('');
  const [sinistroRepairCost, setSinistroRepairCost] = useState(0);
  const [sinistroPhotos, setSinistroPhotos] = useState<string[]>([]);
  const [sinistroBoUrl, setSinistroBoUrl] = useState('');
  const [sinistroLocation, setSinistroLocation] = useState('');

  // 4. Expense Form State
  const [expDate, setExpDate] = useState(getTodayStr);
  const [expCategory, setExpCategory] = useState<ExpenseLog['category']>('' as any);
  const [expDescription, setExpDescription] = useState('');
  const [expCost, setExpCost] = useState(0);
  const [expReceiptUrl, setExpReceiptUrl] = useState('');
  const [expInvoiceFileName, setExpInvoiceFileName] = useState('');
  const expInvoiceInputRef = useRef<HTMLInputElement>(null);

  // Agenda Contact Selection Modal State
  const [showContactPickerModal, setShowContactPickerModal] = useState(false);
  const [contactSearchQuery, setContactSearchQuery] = useState('');

  // 6. AI Fill State
  const [aiPrompt, setAiPrompt] = useState('');
  const [isAiLoading, setIsAiLoading] = useState(false);
  
  // 7. Speech Recognition State
  const [isRecording, setIsRecording] = useState(false);
  const recognitionRef = useRef<any>(null);

  useEffect(() => {
    // @ts-ignore
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (SpeechRecognition) {
      recognitionRef.current = new SpeechRecognition();
      recognitionRef.current.continuous = false;
      recognitionRef.current.lang = 'pt-BR';
      recognitionRef.current.interimResults = false;

      recognitionRef.current.onresult = (event: any) => {
        const transcript = event.results[0][0].transcript;
        setAiPrompt((prev) => (prev ? prev + ' ' + transcript : transcript));
      };

      recognitionRef.current.onerror = (event: any) => {
        console.error('Speech recognition error', event.error);
        setIsRecording(false);
      };

      recognitionRef.current.onend = () => {
        setIsRecording(false);
      };
    }
    
    return () => {
       if (recognitionRef.current) {
          recognitionRef.current.abort();
       }
    };
  }, []);

  // Clear FIPE error and global error when vehicle details change
  useEffect(() => {
    setFipeError('');
    setError('');
  }, [brand, model, yearFab, yearModel]);

  const toggleRecording = () => {
    if (isRecording) {
      recognitionRef.current?.stop();
      setIsRecording(false);
    } else {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.start();
          setIsRecording(true);
        } catch (e) {
          console.error(e);
        }
      } else {
        alert('Reconhecimento de voz não suportado neste navegador.');
      }
    }
  };

  // Contact Picker State & Handlers
  const [showContactPicker, setShowContactPicker] = useState(false);
  const [contactSearch, setContactSearch] = useState('');
  const [contactPickerNotice, setContactPickerNotice] = useState<{
    type: 'warn' | 'error' | 'info';
    title?: string;
    message: string;
    showNewTabLink?: boolean;
  } | null>(null);
  const [showQuickManualAdd, setShowQuickManualAdd] = useState(false);
  const [quickManualName, setQuickManualName] = useState('');
  const [quickManualPhone, setQuickManualPhone] = useState('');

  const handleSelectContactForTenant = (contact: AgendaContact) => {
    setDriver(contact.name || '');
    let cleanPhone = (contact.phone || '').replace(/\D/g, '');
    if (cleanPhone.length > 0 && !cleanPhone.startsWith('55')) {
      cleanPhone = '55' + cleanPhone;
    }
    setDriverPhone(cleanPhone || contact.phone || '');
    if (contact.email) setTenantEmail(contact.email);
    if (contact.cpfCnpj) setTenantCpfCnpj(contact.cpfCnpj);
    if (contact.rg) setTenantRg(contact.rg);
    if (contact.cnh) setTenantCnh(contact.cnh);
    if (contact.address) setTenantAddress(contact.address);
    if (contact.cnhExpiration) setDriverCnhExpiration(contact.cnhExpiration);
    if (contact.birthDate) setDriverBirthDate(contact.birthDate);
    if (contact.cnhPhotoUrl) {
      setDriverCnhPhotoUrl(contact.cnhPhotoUrl);
      setDriverCnhFileName('CNH Cadastrada');
    }
    if (contact.addressProofUrl) {
      setDriverAddressProofUrl(contact.addressProofUrl);
      setDriverAddressFileName('Comprovante Cadastrado');
    }
    setShowContactPicker(false);
  };

  const handlePickDeviceContactForTenant = async () => {
    setContactPickerNotice(null);
    const isInIframe = typeof window !== 'undefined' && window.self !== window.top;

    if (isInIframe) {
      setContactPickerNotice({
        type: 'warn',
        title: 'Restrição de Segurança do Navegador (Chrome)',
        message: 'Por segurança do Android e do Chrome, a agenda nativa do celular só pode ser acessada quando o app estiver aberto fora da visualização incorporada (iframe). Toque no botão azul abaixo para abrir em uma nova aba e selecionar seus contatos com 1 toque, ou importe um arquivo .vcf/cadastre abaixo.',
        showNewTabLink: true
      });
      return;
    }

    if ('contacts' in navigator && 'select' in (navigator as any).contacts) {
      try {
        const props = ['name', 'tel', 'email'];
        const opts = { multiple: false };
        const selected = await (navigator as any).contacts.select(props, opts);
        if (selected && selected.length > 0) {
          const item = selected[0];
          const name = item.name?.[0] || '';
          const rawPhone = item.tel?.[0] || '';
          const email = item.email?.[0] || '';
          let cleanPhone = rawPhone.replace(/\D/g, '');
          if (cleanPhone.length > 0 && !cleanPhone.startsWith('55')) {
            cleanPhone = '55' + cleanPhone;
          }
          if (name) setDriver(toTitleCase(name));
          if (cleanPhone) setDriverPhone(cleanPhone);
          if (email) setTenantEmail(email);
          if (onSaveContact && name && cleanPhone) {
            onSaveContact({
              id: `contact-${Date.now()}`,
              name: toTitleCase(name),
              phone: cleanPhone,
              email: email || '',
              region: 'Geral'
            });
          }
          setShowContactPicker(false);
        }
      } catch (err: any) {
        console.warn('Contacts picker cancelled or error:', err);
        const errStr = String(err?.message || err || '');
        if (err?.name === 'SecurityError' || errStr.toLowerCase().includes('top-level') || isInIframe) {
          setContactPickerNotice({
            type: 'warn',
            title: 'Bloqueio de Segurança do Navegador',
            message: 'O navegador bloqueou a abertura da agenda nesta janela. Abra o app em uma nova aba do navegador para usar a agenda nativa.',
            showNewTabLink: true
          });
        } else if (err?.name !== 'AbortError') {
          setContactPickerNotice({
            type: 'error',
            title: 'Agenda Indisponível',
            message: 'Não foi possível ler a agenda no momento. Você pode importar um arquivo de contato compartilhado (.vcf) ou cadastrá-lo abaixo.'
          });
        }
      }
    } else {
      setContactPickerNotice({
        type: 'error',
        title: 'Navegador Não Suporta API de Contatos',
        message: 'A seleção nativa de contatos requer suporte do navegador (ex: Chrome no Android). Abra em uma aba do navegador ou importe um arquivo .vcf.',
        showNewTabLink: isInIframe
      });
    }
  };

  const handleImportVcfForTenant = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const text = event.target?.result as string;
        if (!text) return;
        const fnMatch = text.match(/FN(?:;[^:]*)?:(.*)/i);
        const telMatch = text.match(/TEL(?:;[^:]*)?:(.*)/i);
        const name = fnMatch ? fnMatch[1].trim() : file.name.replace(/\.[^/.]+$/, '');
        let phone = telMatch ? telMatch[1].replace(/\D/g, '') : '';
        if (phone.length > 0 && !phone.startsWith('55')) {
          phone = '55' + phone;
        }
        if (name) setDriver(toTitleCase(name));
        if (phone) setDriverPhone(phone);
        if (onSaveContact && name && phone) {
          onSaveContact({
            id: `contact-${Date.now()}`,
            name: toTitleCase(name),
            phone,
            region: 'Geral'
          });
        }
        setShowContactPicker(false);
      } catch (err) {
        console.warn('Error reading vcf:', err);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleQuickAddTenant = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickManualName.trim()) return;
    let cleanPhone = quickManualPhone.replace(/\D/g, '');
    if (cleanPhone.length > 0 && !cleanPhone.startsWith('55')) {
      cleanPhone = '55' + cleanPhone;
    }
    const formattedName = toTitleCase(quickManualName.trim());
    setDriver(formattedName);
    setDriverPhone(cleanPhone || quickManualPhone);
    if (onSaveContact) {
      onSaveContact({
        id: `contact-${Date.now()}`,
        name: formattedName,
        phone: cleanPhone || quickManualPhone,
        region: 'Geral'
      });
    }
    setQuickManualName('');
    setQuickManualPhone('');
    setShowQuickManualAdd(false);
    setShowContactPicker(false);
  };

  // Helper to clear vehicle draft
  const handleClearDraft = () => {
    localStorage.removeItem(VEHICLE_DRAFT_KEY);
    setBrand('');
    setModel('');
    setPlate('');
    setColor('');
    setYearFab('');
    setYearModel('');
    setRentalCompany('');
    setStartDate('');
    setEndDate('');
    setInitialKm(undefined);
    setContractNumber('');
    setValorRecebido(0);
    setValorSemanal(0);
    setPaymentDayOfWeek(undefined);
    setFinanciamento(0);
    setSeguro(0);
    setIpva(0);
    setManutencaoPreventiva(0);
    setCurrentKm(0);
    setPreventiveMaintNextKm(undefined);
    setPreventiveMaintIntervalKm('');
    setPreventiveMaintDate('');
    setFuelLevel('');
    setDriver('');
    setDriverPhone('');
    setTenantEmail('');
    setTenantCpfCnpj('');
    setTenantRg('');
    setTenantCnh('');
    setTenantAddress('');
    setFineRate('');
    setDailyInterestRate('');
    setTireSize('');
    setFipeCode('');
    setFipeValue(undefined);
    setFipeDebtValue(undefined);
    setNextYearIpvaValue(undefined);
    setIsIpvaManual(false);
    setNextYearIpvaState('SP');
    setNextYearIpvaPaymentInfo(undefined);
    setIpvaPaymentError('');
    setFipeRefMonth('');
    setFipeError('');
    setAttachedDocs([]);
    setTires([]);
    setExtraExpenses([]);
    setPromisePayments([]);
    setCaucaoValor(0);
    setCaucaoData('');
    setCaucaoObservacoes('');
    setNextVistoriaDate('');
    setInsuranceExpirationDate('');
    setDriverCnhExpiration('');
    setDriverCnhPhotoUrl('');
    setDriverCnhFileName('');
    setDriverAddressProofUrl('');
    setDriverAddressFileName('');
  };

  const handleAiFill = async () => {
    if (!aiPrompt.trim()) return;
    setIsAiLoading(true);
    setError('');
    
    try {
      const response = await fetch('/api/fill-form', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: aiPrompt, formType })
      });
      
      const resData = await response.json();
      
      if (!response.ok) {
        throw new Error(resData.error || 'Erro ao processar dados com IA');
      }
      
      const extracted = resData.data;
      
      if (formType === 'vehicle') {
        if (extracted.brand) setBrand(extracted.brand);
        if (extracted.model) setModel(extracted.model);
        if (extracted.plate) setPlate(extracted.plate);
        if (extracted.color) setColor(extracted.color);
        if (extracted.rentalCompany) setRentalCompany(extracted.rentalCompany);
        if (extracted.startDate) setStartDate(extracted.startDate);
        if (extracted.endDate) setEndDate(extracted.endDate);
        if (extracted.initialKm !== undefined) setInitialKm(extracted.initialKm);
        if (extracted.contractNumber) setContractNumber(extracted.contractNumber);
        if (extracted.valorRecebido !== undefined) setValorRecebido(extracted.valorRecebido);
        if (extracted.valorSemanal !== undefined) setValorSemanal(extracted.valorSemanal);
        if (extracted.financiamento !== undefined) setFinanciamento(extracted.financiamento);
        if (extracted.seguro !== undefined) setSeguro(extracted.seguro);
        if (extracted.ipva !== undefined) setIpva(extracted.ipva);
        if (extracted.manutencaoPreventiva !== undefined) setManutencaoPreventiva(extracted.manutencaoPreventiva);
        if (extracted.currentKm !== undefined) setCurrentKm(extracted.currentKm);
        if (extracted.preventiveMaintNextKm !== undefined) setPreventiveMaintNextKm(extracted.preventiveMaintNextKm);
        if (extracted.fuelLevel !== undefined) setFuelLevel(extracted.fuelLevel);
        if (extracted.driver) setDriver(extracted.driver);
        if (extracted.driverPhone) setDriverPhone(extracted.driverPhone);
        if (extracted.tenantEmail) setTenantEmail(extracted.tenantEmail);
        if (extracted.caucaoValor !== undefined) setCaucaoValor(extracted.caucaoValor);
        if (extracted.caucaoData) setCaucaoData(extracted.caucaoData);
        if (extracted.caucaoObservacoes) setCaucaoObservacoes(extracted.caucaoObservacoes);
        if (extracted.nextVistoriaDate) setNextVistoriaDate(extracted.nextVistoriaDate);
      } else if (formType === 'fuel') {
        if (extracted.fuelDate) setFuelDate(extracted.fuelDate);
        if (extracted.fuelKm !== undefined) setFuelKm(extracted.fuelKm);
        if (extracted.fuelLiters !== undefined) setFuelLiters(extracted.fuelLiters);
        if (extracted.fuelPricePerLiter !== undefined) setFuelPricePerLiter(extracted.fuelPricePerLiter);
        if (extracted.fuelTotalCost !== undefined) setFuelTotalCost(extracted.fuelTotalCost);
        else if (extracted.fuelLiters && extracted.fuelPricePerLiter) {
          setFuelTotalCost(Number((extracted.fuelLiters * extracted.fuelPricePerLiter).toFixed(2)));
        }
        if (extracted.fuelType) setFuelType(extracted.fuelType.charAt(0).toUpperCase() + extracted.fuelType.slice(1).toLowerCase());
        if (extracted.fuelStation) setFuelStation(extracted.fuelStation);
      } else if (formType === 'maintenance') {
        if (extracted.maintDate) setMaintDate(extracted.maintDate);
        if (extracted.maintType) setMaintType(extracted.maintType.charAt(0).toUpperCase() + extracted.maintType.slice(1).toLowerCase());
        if (extracted.maintCategory) setMaintCategory(extracted.maintCategory);
        if (extracted.maintScope) setMaintScope(extracted.maintScope);
        if (extracted.maintDescription) setMaintDescription(extracted.maintDescription);
        if (extracted.maintCost !== undefined) setMaintCost(extracted.maintCost);
        if (extracted.maintCurrentKm !== undefined) setMaintCurrentKm(extracted.maintCurrentKm);
        if (extracted.maintShop) setMaintShop(extracted.maintShop);
        if (extracted.maintNextKm !== undefined) setMaintNextKm(extracted.maintNextKm);
      } else if (formType === 'expense') {
        if (extracted.expDate) setExpDate(extracted.expDate);
        if (extracted.expCategory) setExpCategory(extracted.expCategory.charAt(0).toUpperCase() + extracted.expCategory.slice(1).toLowerCase());
        if (extracted.expDescription) setExpDescription(extracted.expDescription);
        if (extracted.expCost !== undefined) setExpCost(extracted.expCost);
      }
      setAiPrompt('');
    } catch (err: any) {
      setError(err.message || 'Erro de conexão com IA');
    } finally {
      setIsAiLoading(false);
    }
  };

  // Prepopulate state when form opens or active vehicle changes
  useEffect(() => {
    if (!isOpen) return;
    setError('');
    setFipeError('');
    
    if (prefilledData && isOpen) {
      const extracted = prefilledData;
      if (formType === 'vehicle') {
        if (extracted.brand) setBrand(extracted.brand);
        if (extracted.model) setModel(extracted.model);
        if (extracted.plate) setPlate(extracted.plate);
        if (extracted.color) setColor(extracted.color);
        if (extracted.yearFab !== undefined) setYearFab(extracted.yearFab);
        else if (extracted.year !== undefined) setYearFab(extracted.year);
        if (extracted.yearModel !== undefined) setYearModel(extracted.yearModel);
        else if (extracted.year !== undefined) setYearModel(extracted.year);
        if (extracted.rentalCompany) setRentalCompany(extracted.rentalCompany);
        if (extracted.startDate) setStartDate(extracted.startDate);
        if (extracted.endDate) setEndDate(extracted.endDate);
        if (extracted.initialKm !== undefined) setInitialKm(extracted.initialKm);
        if (extracted.contractNumber) setContractNumber(extracted.contractNumber);
        if (extracted.valorRecebido !== undefined) setValorRecebido(extracted.valorRecebido);
        if (extracted.valorSemanal !== undefined) setValorSemanal(extracted.valorSemanal);
        if (extracted.financiamento !== undefined) setFinanciamento(extracted.financiamento);
        if (extracted.seguro !== undefined) setSeguro(extracted.seguro);
        if (extracted.ipva !== undefined) setIpva(extracted.ipva);
        if (extracted.manutencaoPreventiva !== undefined) setManutencaoPreventiva(extracted.manutencaoPreventiva);
        if (extracted.currentKm !== undefined) setCurrentKm(extracted.currentKm);
        if (extracted.preventiveMaintNextKm !== undefined) setPreventiveMaintNextKm(extracted.preventiveMaintNextKm);
        if (extracted.fuelLevel !== undefined) setFuelLevel(extracted.fuelLevel);
        if (extracted.driver) setDriver(extracted.driver);
        if (extracted.driverPhone) setDriverPhone(extracted.driverPhone);
        if (extracted.tenantEmail) setTenantEmail(extracted.tenantEmail);
        if (extracted.tenantCpfCnpj) setTenantCpfCnpj(extracted.tenantCpfCnpj);
        if (extracted.tenantRg) setTenantRg(extracted.tenantRg);
        if (extracted.tenantCnh) setTenantCnh(extracted.tenantCnh);
        if (extracted.tenantAddress) setTenantAddress(extracted.tenantAddress);
        if (extracted.caucaoValor !== undefined) setCaucaoValor(extracted.caucaoValor);
        if (extracted.caucaoData) setCaucaoData(extracted.caucaoData);
        if (extracted.caucaoObservacoes) setCaucaoObservacoes(extracted.caucaoObservacoes);
        if (extracted.nextVistoriaDate) setNextVistoriaDate(extracted.nextVistoriaDate);
      } else if (formType === 'fuel') {
        if (extracted.fuelDate) setFuelDate(extracted.fuelDate);
        if (extracted.fuelKm !== undefined) setFuelKm(extracted.fuelKm);
        if (extracted.fuelLiters !== undefined) setFuelLiters(extracted.fuelLiters);
        if (extracted.fuelPricePerLiter !== undefined) setFuelPricePerLiter(extracted.fuelPricePerLiter);
        if (extracted.fuelTotalCost !== undefined) setFuelTotalCost(extracted.fuelTotalCost);
        else if (extracted.fuelLiters && extracted.fuelPricePerLiter) {
          setFuelTotalCost(Number((extracted.fuelLiters * extracted.fuelPricePerLiter).toFixed(2)));
        }
        if (extracted.fuelType) setFuelType(extracted.fuelType.charAt(0).toUpperCase() + extracted.fuelType.slice(1).toLowerCase());
        if (extracted.fuelStation) setFuelStation(extracted.fuelStation);
      } else if (formType === 'maintenance') {
        if (extracted.maintDate) setMaintDate(extracted.maintDate);
        if (extracted.maintType) setMaintType(extracted.maintType.charAt(0).toUpperCase() + extracted.maintType.slice(1).toLowerCase());
        if (extracted.maintDescription) setMaintDescription(extracted.maintDescription);
        if (extracted.maintCost !== undefined) setMaintCost(extracted.maintCost);
        if (extracted.maintShop) setMaintShop(extracted.maintShop);
        if (extracted.maintNextKm !== undefined) setMaintNextKm(extracted.maintNextKm);
      } else if (formType === 'expense') {
        if (extracted.expDate) setExpDate(extracted.expDate);
        if (extracted.expCategory) setExpCategory(extracted.expCategory.charAt(0).toUpperCase() + extracted.expCategory.slice(1).toLowerCase());
        if (extracted.expDescription) setExpDescription(extracted.expDescription);
        if (extracted.expCost !== undefined) setExpCost(extracted.expCost);
      }
    }

    // Set active vehicle
    if (selectedVehicleId) {
      setVehicleId(selectedVehicleId);
    } else if (vehicles.length > 0 && !vehicleId) {
      setVehicleId(vehicles[0].id);
    }

    const currentSelectedCar = vehicles.find(v => v.id === (selectedVehicleId || vehicleId));

    if (formType === 'vehicle') {
      if (vehicleToEdit) {
        setBrand(vehicleToEdit.brand || '');
        setModel(vehicleToEdit.model || '');
        setPlate(vehicleToEdit.plate || '');
        setColor(vehicleToEdit.color || '');
        setYearFab(
          vehicleToEdit.yearFab !== undefined && vehicleToEdit.yearFab > 0
            ? vehicleToEdit.yearFab
            : (vehicleToEdit.year > 0 ? vehicleToEdit.year : '')
        );
        setYearModel(
          vehicleToEdit.yearModel !== undefined && vehicleToEdit.yearModel > 0
            ? vehicleToEdit.yearModel
            : (vehicleToEdit.year > 0 ? vehicleToEdit.year : '')
        );
        setRentalCompany(vehicleToEdit.rentalCompany || '');
        setStartDate(vehicleToEdit.startDate || '');
        setEndDate(vehicleToEdit.endDate || '');
        setInitialKm(vehicleToEdit.initialKm);
        setContractNumber(vehicleToEdit.contractNumber || '');
        setValorRecebido(vehicleToEdit.valorRecebido || 0);
        setValorSemanal(vehicleToEdit.valorSemanal || 0);
        setPaymentDayOfWeek(resolveVehiclePaymentDayOfWeek(vehicleToEdit) ?? undefined);
        setAutoMonthlyPayments(vehicleToEdit.autoMonthlyPayments ?? true);
        setFinanciamento(vehicleToEdit.financiamento || 0);
        setSeguro(vehicleToEdit.seguro || 0);
        setIpva(vehicleToEdit.ipva || 0);
        setManutencaoPreventiva(vehicleToEdit.manutencaoPreventiva || 0);
        setCurrentKm(vehicleToEdit.currentKm || 0);
        setPreventiveMaintNextKm(vehicleToEdit.preventiveMaintNextKm);
        setPreventiveMaintIntervalKm(vehicleToEdit.preventiveMaintIntervalKm !== undefined ? vehicleToEdit.preventiveMaintIntervalKm : '');
        setPreventiveMaintDate(vehicleToEdit.preventiveMaintDate || '');
        setFuelLevel(vehicleToEdit.fuelLevel !== undefined ? vehicleToEdit.fuelLevel : '');
        setDriver(vehicleToEdit.driver || '');
        setDriverPhone(vehicleToEdit.driverPhone || '');
        setTenantEmail(vehicleToEdit.tenantEmail || '');
        setTenantCpfCnpj(vehicleToEdit.tenantCpfCnpj || '');
        setTenantRg(vehicleToEdit.tenantRg || '');
        setTenantCnh(vehicleToEdit.tenantCnh || '');
        setTenantAddress(vehicleToEdit.tenantAddress || '');
        setFineRate(vehicleToEdit.fineRate !== undefined ? vehicleToEdit.fineRate : '');
        setDailyInterestRate(vehicleToEdit.dailyInterestRate !== undefined ? vehicleToEdit.dailyInterestRate : '');
        setTireSize(vehicleToEdit.tireSize || '');
        setCaucaoValor(vehicleToEdit.caucaoValor || 0);
        setCaucaoData(vehicleToEdit.caucaoData || '');
        setCaucaoObservacoes(vehicleToEdit.caucaoObservacoes || '');
        setPromisePayments(vehicleToEdit.promisePayments || []);
        setNextVistoriaDate(vehicleToEdit.nextVistoriaDate || '');
        setInsuranceExpirationDate(vehicleToEdit.insuranceExpirationDate || vehicleToEdit.seguroVencimento || '');
        setDriverCnhExpiration(vehicleToEdit.driverCnhExpiration || '');
        setDriverBirthDate(vehicleToEdit.driverBirthDate || '');
        setDriverCnhPhotoUrl(vehicleToEdit.driverCnhPhotoUrl || '');
        setDriverCnhFileName(vehicleToEdit.driverCnhPhotoUrl ? 'CNH Anexada' : '');
        setDriverAddressProofUrl(vehicleToEdit.driverAddressProofUrl || '');
        setDriverAddressFileName(vehicleToEdit.driverAddressProofUrl ? 'Comprovante de Endereço Anexado' : '');
        setAttachedDocs(vehicleToEdit.documents || []);
        setTires(vehicleToEdit.tires || []);
        setCustoExtra(vehicleToEdit.custoExtra || 0);
        setCustoExtraLabel(vehicleToEdit.custoExtraLabel || '');
        setExtraExpenses(vehicleToEdit.extraExpenses || (vehicleToEdit.custoExtra ? [{ id: 'default', label: vehicleToEdit.custoExtraLabel || '', value: vehicleToEdit.custoExtra, parcelasPagas: vehicleToEdit.custoExtraParcelasPagas, parcelasTotais: vehicleToEdit.custoExtraParcelasTotais }] : []));
        setFipeCode(vehicleToEdit.fipeCode || '');
        setFipeValue(vehicleToEdit.fipeValue);
        setFipeDebtValue(vehicleToEdit.fipeDebtValue);
        const loadedIpva =
          vehicleToEdit.nextYearIpvaYear === ipvaSeason.targetYear
            ? vehicleToEdit.nextYearIpvaValue
            : undefined;
        setNextYearIpvaValue(loadedIpva);
        setIsIpvaManual(Boolean(loadedIpva && loadedIpva > 0));
        setNextYearIpvaState(vehicleToEdit.nextYearIpvaState || 'SP');
        setNextYearIpvaPaymentInfo(
          vehicleToEdit.nextYearIpvaPaymentInfo?.year === ipvaSeason.targetYear
            ? vehicleToEdit.nextYearIpvaPaymentInfo
            : undefined
        );
        setIpvaPaymentError('');
        setFipeRefMonth(vehicleToEdit.fipeRefMonth || '');
        setShowAddExpense(Boolean(vehicleToEdit.custoExtra && vehicleToEdit.custoExtra > 0));
      } else {
        // Adding new vehicle: check if draft exists in localStorage
        const savedDraft = localStorage.getItem(VEHICLE_DRAFT_KEY);
        if (savedDraft) {
          try {
            const draft = JSON.parse(savedDraft);
            setBrand(draft.brand ?? '');
            setModel(draft.model ?? '');
            setPlate(draft.plate ?? '');
            setColor(draft.color ?? '');
            setYearFab(draft.yearFab ?? '');
            setYearModel(draft.yearModel ?? '');
            setRentalCompany(draft.rentalCompany ?? '');
            setStartDate(draft.startDate ?? '');
            setEndDate(draft.endDate ?? '');
            setInitialKm(draft.initialKm);
            setContractNumber(draft.contractNumber ?? '');
            setValorRecebido(draft.valorRecebido ?? 0);
            setValorSemanal(draft.valorSemanal ?? 0);
            setPaymentDayOfWeek(draft.paymentDayOfWeek);
            setAutoMonthlyPayments(draft.autoMonthlyPayments ?? true);
            setFinanciamento(draft.financiamento ?? 0);
            setSeguro(draft.seguro ?? 0);
            setIpva(draft.ipva ?? 0);
            setManutencaoPreventiva(draft.manutencaoPreventiva ?? 0);
            setCurrentKm(draft.currentKm ?? 0);
            setPreventiveMaintNextKm(draft.preventiveMaintNextKm);
            setPreventiveMaintIntervalKm(draft.preventiveMaintIntervalKm ?? '');
            setPreventiveMaintDate(draft.preventiveMaintDate ?? '');
            setFuelLevel(draft.fuelLevel ?? '');
            setDriver(draft.driver ?? '');
            setDriverPhone(draft.driverPhone ?? '');
            setTenantEmail(draft.tenantEmail ?? '');
            setTenantCpfCnpj(draft.tenantCpfCnpj ?? '');
            setTenantRg(draft.tenantRg ?? '');
            setTenantCnh(draft.tenantCnh ?? '');
            setTenantAddress(draft.tenantAddress ?? '');
            setFineRate(draft.fineRate ?? '');
            setDailyInterestRate(draft.dailyInterestRate ?? '');
            setTireSize(draft.tireSize ?? '');
            setFipeCode(draft.fipeCode ?? '');
            setFipeValue(draft.fipeValue);
            setFipeDebtValue(draft.fipeDebtValue);
            const draftIpva =
              draft.nextYearIpvaYear === ipvaSeason.targetYear
                ? draft.nextYearIpvaValue
                : undefined;
            setNextYearIpvaValue(draftIpva);
            setIsIpvaManual(Boolean(draftIpva && draftIpva > 0));
            setNextYearIpvaState(draft.nextYearIpvaState || 'SP');
            setNextYearIpvaPaymentInfo(
              draft.nextYearIpvaPaymentInfo?.year === ipvaSeason.targetYear
                ? draft.nextYearIpvaPaymentInfo
                : undefined
            );
            setFipeRefMonth(draft.fipeRefMonth ?? '');
            setDriverCnhExpiration(draft.driverCnhExpiration ?? '');
            setDriverBirthDate(draft.driverBirthDate ?? '');
            setDriverCnhPhotoUrl(draft.driverCnhPhotoUrl ?? '');
            setDriverCnhFileName(draft.driverCnhPhotoUrl ? 'CNH Anexada' : '');
            setDriverAddressProofUrl(draft.driverAddressProofUrl ?? '');
            setDriverAddressFileName(draft.driverAddressProofUrl ? 'Comprovante de Endereço Anexado' : '');
            setAttachedDocs([]);
            setTires(draft.tires ?? []);
            setCaucaoValor(draft.caucaoValor ?? 0);
            setCaucaoData(draft.caucaoData ?? '');
            setCaucaoObservacoes(draft.caucaoObservacoes ?? '');
            setPromisePayments(draft.promisePayments ?? []);
            setNextVistoriaDate(draft.nextVistoriaDate ?? '');
            setInsuranceExpirationDate(draft.insuranceExpirationDate ?? draft.seguroVencimento ?? '');
            setExtraExpenses(draft.extraExpenses ?? []);
          } catch (e) {
            console.error('Error loading vehicle draft:', e);
          }
        } else {
          setBrand('');
          setModel('');
          setPlate('');
          setColor('');
          setYearFab('');
          setYearModel('');
          setRentalCompany('');
          setStartDate('');
          setEndDate('');
          setInitialKm(undefined);
          setContractNumber('');
          setValorRecebido(0);
          setValorSemanal(0);
          setPaymentDayOfWeek(undefined);
          setAutoMonthlyPayments(true);
          setFinanciamento(0);
          setSeguro(0);
          setIpva(0);
          setManutencaoPreventiva(0);
          setCurrentKm(0);
          setPreventiveMaintNextKm(undefined);
          setPreventiveMaintIntervalKm('');
          setPreventiveMaintDate('');
          setFuelLevel('');
          setDriver('');
          setDriverPhone('');
          setTenantEmail('');
          setTenantCpfCnpj('');
          setTenantRg('');
          setTenantCnh('');
          setTenantAddress('');
          setFineRate('');
          setDailyInterestRate('');
          setTireSize('');
          setCaucaoValor(0);
          setCaucaoData('');
          setCaucaoObservacoes('');
          setPromisePayments([]);
          setAttachedDocs([]);
          setTires([]);
          setExtraExpenses([]);
          setNextVistoriaDate('');
          setInsuranceExpirationDate('');
          setDriverCnhExpiration('');
          setDriverBirthDate('');
          setDriverCnhPhotoUrl('');
          setDriverCnhFileName('');
          setDriverAddressProofUrl('');
          setDriverAddressFileName('');
          setFipeCode('');
          setFipeValue(undefined);
          setFipeDebtValue(undefined);
          setNextYearIpvaValue(undefined);
          setIsIpvaManual(false);
          setNextYearIpvaState('SP');
          setNextYearIpvaPaymentInfo(undefined);
          setIpvaPaymentError('');
          setFipeRefMonth('');
        }
      }
    } else if (formType === 'fuel') {
      if (!prefilledData) {
        setFuelKm(currentSelectedCar ? currentSelectedCar.currentKm : 0);
        setFuelLiters(0);
        setFuelPricePerLiter(0);
        setFuelTotalCost(0);
        setFuelType('Gasolina');
        setFuelStation('');
        setFuelDate(getTodayStr());
        setAiPrompt('');
      }
    } else if (formType === 'maintenance') {
      if (!prefilledData) {
        setMaintDate(getTodayStr());
        setMaintType('Revisão');
        setMaintCategory('Revisão Periódica / Concessionária');
        setMaintScope('Troca de Óleo, Filtros e Lubrificantes');
        setMaintDescription('');
        setMaintCost(0);
        setMaintCurrentKm(currentSelectedCar ? (currentSelectedCar.currentKm || currentSelectedCar.preventiveMaintCurrentKm || 0) : undefined);
        setMaintShop('');
        setMaintShopPhone('');
        setMaintNextKm(currentSelectedCar ? ((currentSelectedCar.currentKm || currentSelectedCar.preventiveMaintCurrentKm || 0) + 10000) : undefined);
        setMaintBoNumber('');
        setMaintPartsReplaced('');
        setMaintParcelasPagas(undefined);
        setMaintParcelasTotais(undefined);
        setMaintReceiptUrl('');
        setMaintInvoiceFileName('');
        setMaintTireSize(currentSelectedCar?.tireSize || '');
        setAiPrompt('');
      }
    } else if (formType === 'expense') {
      if (!prefilledData) {
        setExpDate(getTodayStr());
        setExpCategory('' as any);
        setExpDescription('');
        setExpCost(0);
        setExpReceiptUrl('');
        setExpInvoiceFileName('');
        setAiPrompt('');
      }
    } else if (formType === 'sinistro') {
      if (!prefilledData) {
        setSinistroDate(getTodayStr());
        setSinistroDescription('');
        setSinistroRepairCost(0);
        setSinistroPhotos([]);
        setSinistroBoUrl('');
        setSinistroLocation('');
        setAiPrompt('');
      }
    }
  }, [isOpen, formType, vehicleToEdit, selectedVehicleId, prefilledData]);

  // Auto-save vehicle draft to localStorage whenever user types
  useEffect(() => {
    if (formType === 'vehicle' && !vehicleToEdit && isOpen) {
      const draftData = {
        brand,
        model,
        plate,
        color,
        yearFab,
        yearModel,
        rentalCompany,
        startDate,
        endDate,
        initialKm,
        contractNumber,
        valorRecebido,
        valorSemanal,
        paymentDayOfWeek,
        autoMonthlyPayments,
        financiamento,
        seguro,
        ipva,
        manutencaoPreventiva,
        currentKm,
        preventiveMaintIntervalKm,
        preventiveMaintDate,
        fuelLevel,
        driver,
        driverPhone,
        tenantEmail,
        tenantCpfCnpj,
        tenantRg,
        tenantCnh,
        tenantAddress,
        fineRate,
        dailyInterestRate,
        tireSize,
        fipeCode,
        fipeValue,
        fipeDebtValue,
        nextYearIpvaValue,
        nextYearIpvaYear: nextYearIpvaValue !== undefined ? ipvaSeason.targetYear : undefined,
        nextYearIpvaState,
        nextYearIpvaPaymentInfo,
        fipeRefMonth,
        caucaoValor,
        caucaoData,
        caucaoObservacoes,
        nextVistoriaDate,
        insuranceExpirationDate,
        driverCnhExpiration,
        driverBirthDate,
        preventiveMaintNextKm,
        extraExpenses
      };
      localStorage.setItem(VEHICLE_DRAFT_KEY, JSON.stringify(draftData));
    }
  }, [
    isOpen, formType, vehicleToEdit, brand, model, plate, color, yearFab, yearModel, rentalCompany,
    startDate, endDate, initialKm, contractNumber, valorRecebido, valorSemanal, paymentDayOfWeek, autoMonthlyPayments,
    financiamento, seguro, ipva, manutencaoPreventiva, currentKm, preventiveMaintNextKm, preventiveMaintIntervalKm,
    preventiveMaintDate, fuelLevel, driver, driverPhone, tenantEmail, tenantCpfCnpj, tenantRg, tenantCnh,
    tenantAddress, fineRate, dailyInterestRate, tireSize, fipeCode, fipeValue, fipeDebtValue, nextYearIpvaValue, nextYearIpvaState, nextYearIpvaPaymentInfo, fipeRefMonth,
    caucaoValor, caucaoData, caucaoObservacoes, nextVistoriaDate, insuranceExpirationDate, driverCnhExpiration, driverBirthDate, extraExpenses
  ]);

  // Handle FIPE Code change with debounce auto-fetching
  const handleFipeCodeChange = (val: string) => {
    setFipeCode(val);
    setFipeError('');
    setError('');

    const digitsOnly = val.replace(/\D/g, '');
    if (digitsOnly.length === 7) {
      if (fipeTimeoutRef.current) clearTimeout(fipeTimeoutRef.current);
      
      fipeTimeoutRef.current = setTimeout(async () => {
        setIsFipeLoading(true);
        setFipeError('');
        try {
          let formattedCode = val.trim();
          if (!formattedCode.includes('-')) {
            formattedCode = `${digitsOnly.substring(0, 6)}-${digitsOnly.substring(6)}`;
          }

          const res = await fetchFipeByCode(
            formattedCode,
            Number(yearModel || yearFab || new Date().getFullYear())
          );
          if (res) {
            setFipeValue(res.fipeValue);
            setFipeCode(res.fipeCode);
            setFipeRefMonth(res.refMonth);
          } else {
            setFipeError('Código FIPE não encontrado na base de dados oficial. Por favor, verifique o código ou digite o valor de mercado manualmente.');
          }
        } catch (e: any) {
          console.error('Erro consulta FIPE automática:', e);
          if (e?.message === 'unavailable' || e?.message === 'offline') {
            setFipeError('O servidor oficial da Tabela FIPE está temporariamente fora do ar ou instável. Por favor, tente novamente mais tarde ou digite o valor manualmente.');
          } else {
            setFipeError('Erro ao conectar à API da Tabela FIPE.');
          }
        } finally {
          setIsFipeLoading(false);
        }
      }, 600);
    }
  };


  // Fetch FIPE brands list based on vehicle type (with multi-API fallback)
  useEffect(() => {
    if (!isOpen || formType !== 'vehicle') return;
    let active = true;

    const loadBrands = async () => {
      setFipeBrands([]);
      setFipeModels([]);
      setFipeYears([]);
      setSelectedFipeBrandId('');
      setSelectedFipeModelId('');
      setSelectedFipeYearId('');

      setIsFipeBrandsLoading(true);
      try {
        const data = await fetchFipeBrands(fipeVehicleType);
        if (active) setFipeBrands(data || []);
      } catch (err) {
        console.error('Error loading FIPE brands:', err);
        if (active) {
          setFipeError('Não foi possível carregar as marcas da FIPE automaticamente. Você pode digitar o Código FIPE ou inserir o Valor de Mercado FIPE manualmente abaixo.');
        }
      } finally {
        if (active) setIsFipeBrandsLoading(false);
      }
    };

    loadBrands();
    return () => { active = false; };
  }, [isOpen, fipeVehicleType, formType]);

  // Fetch FIPE models list when brand changes (with multi-API fallback)
  useEffect(() => {
    if (!selectedFipeBrandId || !isOpen || formType !== 'vehicle') return;
    let active = true;

    const loadModels = async () => {
      setFipeModels([]);
      setFipeYears([]);
      setSelectedFipeModelId('');
      setSelectedFipeYearId('');

      setIsFipeModelsLoading(true);
      try {
        const data = await fetchFipeModels(fipeVehicleType, selectedFipeBrandId);
        if (active) setFipeModels(data || []);
      } catch (err) {
        console.error('Error loading FIPE models:', err);
        if (active) {
          setFipeError('Falha ao carregar modelos na Tabela FIPE. Tente buscar pelo Código FIPE ou digite o valor manualmente abaixo.');
        }
      } finally {
        if (active) setIsFipeModelsLoading(false);
      }
    };

    loadModels();
    return () => { active = false; };
  }, [selectedFipeBrandId, fipeVehicleType, isOpen, formType]);

  // Fetch FIPE years list when model changes (with multi-API fallback)
  useEffect(() => {
    if (!selectedFipeModelId || !selectedFipeBrandId || !isOpen || formType !== 'vehicle') return;
    let active = true;

    const loadYears = async () => {
      setFipeYears([]);
      setSelectedFipeYearId('');

      setIsFipeYearsLoading(true);
      try {
        const data = await fetchFipeYears(fipeVehicleType, selectedFipeBrandId, selectedFipeModelId);
        if (active) setFipeYears(data || []);
      } catch (err) {
        console.error('Error loading FIPE years:', err);
        if (active) {
          setFipeError('Falha ao carregar os anos na Tabela FIPE. Você pode digitar o valor manualmente abaixo.');
        }
      } finally {
        if (active) setIsFipeYearsLoading(false);
      }
    };

    loadYears();
    return () => { active = false; };
  }, [selectedFipeModelId, selectedFipeBrandId, fipeVehicleType, isOpen, formType]);

  // Fetch final FIPE details when year is selected (with multi-API fallback)
  const handleFipeYearSelect = async (yearId: string) => {
    setSelectedFipeYearId(yearId);
    if (!yearId || !selectedFipeBrandId || !selectedFipeModelId) return;

    setIsFipeLoading(true);
    setFipeError('');
    try {
      const detail = await fetchFipeDetailBySelection(
        fipeVehicleType,
        selectedFipeBrandId,
        selectedFipeModelId,
        yearId
      );

      setFipeValue(detail.fipeValue);
      setFipeCode(detail.fipeCode || '');
      setFipeRefMonth(detail.refMonth || '');

      // Auto-fill form fields!
      if (detail.brand) setBrand(detail.brand);
      if (detail.vehicleName) setModel(detail.vehicleName);
      if (detail.modelYear) {
        const yearNum = Number(detail.modelYear);
        if (!isNaN(yearNum) && yearNum > 1900 && yearNum < 2100) {
          setYearModel(yearNum);
          setYearFab(yearNum - 1);
        }
      }
    } catch (err) {
      console.error('Error fetching FIPE final price:', err);
      setFipeError('O servidor da Tabela FIPE está temporariamente instável. Digite o Valor de Mercado FIPE manualmente no campo abaixo.');
    } finally {
      setIsFipeLoading(false);
    }
  };


  // Handle vehicle select change & auto-populate corresponding km
  const handleVehicleChange = (vId: string) => {
    setVehicleId(vId);
    const selectedCar = vehicles.find(v => v.id === vId);
    if (selectedCar) {
      if (formType === 'fuel') {
        setFuelKm(selectedCar.currentKm);
      } else if (formType === 'maintenance') {
        const km = selectedCar.currentKm || selectedCar.preventiveMaintCurrentKm || 0;
        setMaintCurrentKm(km);
        setMaintNextKm(km + 10000);
        setMaintTireSize(selectedCar.tireSize || '');
      }
    }
  };

  // Live total fuel cost calculations
  const updateFuelTotal = (litersVal: number, priceVal: number) => {
    setFuelLiters(litersVal);
    setFuelPricePerLiter(priceVal);
    setFuelTotalCost(Number((litersVal * priceVal).toFixed(2)));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const activeVehicle = vehicles.find(v => v.id === vehicleId);

    if (formType === 'vehicle') {
      if (!brand.trim() || !model.trim() || !plate.trim()) {
        setError('Preencha os campos obrigatórios (Marca, Modelo e Placa)');
        return;
      }
      const parsedYearFab =
        yearFab !== '' && !isNaN(Number(yearFab)) && Number(yearFab) > 0
          ? Number(yearFab)
          : undefined;
      const parsedYearModel =
        yearModel !== '' && !isNaN(Number(yearModel)) && Number(yearModel) > 0
          ? Number(yearModel)
          : undefined;
      const computedYear = parsedYearModel ?? parsedYearFab ?? 0;

      const resolvedPaymentWeekday =
        paymentDayOfWeek !== undefined
          ? paymentDayOfWeek
          : (startDate ? new Date(startDate + 'T12:00:00').getDay() : undefined);

      const parsedInitialKm =
        initialKm !== undefined && initialKm !== null && String(initialKm) !== '' && !isNaN(Number(initialKm))
          ? Number(initialKm)
          : undefined;

      const parsedPrevMaintInterval =
        preventiveMaintIntervalKm !== '' && !isNaN(Number(preventiveMaintIntervalKm))
          ? Number(preventiveMaintIntervalKm)
          : undefined;

      const parsedPrevMaintNext =
        preventiveMaintNextKm !== undefined && preventiveMaintNextKm !== null && String(preventiveMaintNextKm) !== '' && !isNaN(Number(preventiveMaintNextKm))
          ? Number(preventiveMaintNextKm)
          : undefined;

      const parsedFuelLevel =
        fuelLevel !== '' && !isNaN(Number(fuelLevel))
          ? Number(fuelLevel)
          : 0;

      const parsedFineRate =
        fineRate !== '' && !isNaN(Number(fineRate))
          ? Number(fineRate)
          : undefined;

      const parsedDailyInterestRate =
        dailyInterestRate !== '' && !isNaN(Number(dailyInterestRate))
          ? Number(dailyInterestRate)
          : undefined;

      const vehicleData: Vehicle = {
        ...(vehicleToEdit || {}),
        id: vehicleToEdit ? vehicleToEdit.id : `car-${Date.now()}`,
        brand: brand.trim(),
        model: model.trim(),
        plate: plate.trim().toUpperCase(),
        year: computedYear,
        yearFab: parsedYearFab,
        yearModel: parsedYearModel,
        color: color.trim(),
        rentalCompany: rentalCompany.trim(),
        startDate: startDate || '',
        endDate: endDate || '',
        initialKm: parsedInitialKm,
        contractNumber: contractNumber.trim(),
        valorRecebido: Number(valorRecebido) || 0,
        valorSemanal: Number(valorSemanal) || 0,
        paymentDayOfWeek: resolvedPaymentWeekday,
        dueDay: resolvedPaymentWeekday !== undefined ? getDueDayTextFromWeekday(resolvedPaymentWeekday) : undefined,
        autoMonthlyPayments: Boolean(autoMonthlyPayments),
        autoGeneratedPaymentMonths: vehicleToEdit?.autoGeneratedPaymentMonths || [],
        financiamento: Number(financiamento) || 0,
        seguro: Number(seguro) || 0,
        ipva: Number(ipva) || 0,
        manutencaoPreventiva: Number(manutencaoPreventiva) || 0,
        currentKm: Number(currentKm) || 0,
        fuelLevel: parsedFuelLevel,
        driver: driver.trim(),
        driverPhone: driverPhone.trim(),
        tenantEmail: tenantEmail.trim(),
        tenantCpfCnpj: tenantCpfCnpj.trim(),
        tenantRg: tenantRg.trim(),
        tenantCnh: tenantCnh.trim(),
        tenantAddress: tenantAddress.trim(),
        fineRate: parsedFineRate,
        dailyInterestRate: parsedDailyInterestRate,
        tireSize: tireSize.trim() || undefined,
        caucaoValor: Number(caucaoValor) || 0,
        caucaoData: caucaoData || '',
        caucaoObservacoes: caucaoObservacoes || '',
        promisePayments,
        weeklyPayments: vehicleToEdit ? (vehicleToEdit.weeklyPayments || []) : [],
        custoExtra: extraExpenses.reduce((sum, exp) => sum + (exp.value || 0), 0),
        custoExtraLabel: extraExpenses.length > 0 ? extraExpenses[0].label : '',
        preventiveMaintCurrentKm: Number(currentKm) || 0,
        preventiveMaintIntervalKm: parsedPrevMaintInterval,
        preventiveMaintNextKm: parsedPrevMaintNext,
        preventiveMaintDate: preventiveMaintDate || '',
        nextVistoriaDate: nextVistoriaDate || '',
        insuranceExpirationDate: insuranceExpirationDate || '',
        seguroVencimento: insuranceExpirationDate || '',
        driverCnhExpiration: driverCnhExpiration || '',
        driverBirthDate: driverBirthDate || '',
        driverCnhPhotoUrl: driverCnhPhotoUrl || '',
        driverAddressProofUrl: driverAddressProofUrl || '',
        tires: (tires && tires.length > 0) ? tires : (vehicleToEdit?.tires || []),
        tireRotationIntervalKm: vehicleToEdit?.tireRotationIntervalKm,
        tireRotationLastKm: vehicleToEdit?.tireRotationLastKm,
        tireRotationLastDate: vehicleToEdit?.tireRotationLastDate,
        tireRotationNextKm: vehicleToEdit?.tireRotationNextKm,
        tireRotationNextDate: vehicleToEdit?.tireRotationNextDate,
        tireReplacementReminderDate: vehicleToEdit?.tireReplacementReminderDate,
        tireRemindersPushEnabled: vehicleToEdit?.tireRemindersPushEnabled,
        extraExpenses,
        documents: (() => {
          const baseDocs = [...attachedDocs];
          const todayStr = getTodayStr();
          if (driverCnhPhotoUrl && !baseDocs.some(d => d.contentUrl === driverCnhPhotoUrl)) {
            baseDocs.unshift({
              id: `doc-cnh-${Date.now()}`,
              name: driverCnhFileName || `CNH - ${driver || plate.toUpperCase()}`,
              category: 'CNH / Motorista',
              uploadDate: todayStr,
              fileSize: 'Documento Anexado',
              fileType: driverCnhPhotoUrl.startsWith('data:application/pdf') ? 'pdf' : 'image',
              contentUrl: driverCnhPhotoUrl
            });
          }
          if (driverAddressProofUrl && !baseDocs.some(d => d.contentUrl === driverAddressProofUrl)) {
            baseDocs.unshift({
              id: `doc-end-${Date.now() + 1}`,
              name: driverAddressFileName || `Comprovante de Endereço - ${driver || plate.toUpperCase()}`,
              category: 'Comprovante de Endereço',
              uploadDate: todayStr,
              fileSize: 'Documento Anexado',
              fileType: driverAddressProofUrl.startsWith('data:application/pdf') ? 'pdf' : 'image',
              contentUrl: driverAddressProofUrl
            });
          }
          return baseDocs;
        })(),
        fipeCode: fipeCode.trim() || undefined,
        fipeValue: fipeValue ? Number(fipeValue) : undefined,
        fipeDebtValue: fipeDebtValue ? Number(fipeDebtValue) : undefined,
        nextYearIpvaValue: ipvaSeason.isVisible
          ? (nextYearIpvaValue ? Number(nextYearIpvaValue) : undefined)
          : vehicleToEdit?.nextYearIpvaValue,
        nextYearIpvaYear: ipvaSeason.isVisible
          ? (nextYearIpvaValue ? ipvaSeason.targetYear : undefined)
          : vehicleToEdit?.nextYearIpvaYear,
        nextYearIpvaState: ipvaSeason.isVisible
          ? nextYearIpvaState
          : vehicleToEdit?.nextYearIpvaState,
        nextYearIpvaPaymentInfo: ipvaSeason.isVisible
          ? nextYearIpvaPaymentInfo
          : vehicleToEdit?.nextYearIpvaPaymentInfo,
        fipeRefMonth: fipeRefMonth.trim() || undefined,
        fipeLastUpdate: fipeValue ? `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}` : vehicleToEdit?.fipeLastUpdate,
        fipeHistory: fipeValue ? (
          vehicleToEdit?.fipeHistory ? [
            ...vehicleToEdit.fipeHistory.filter(h => h.month !== `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}`),
            { month: `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}`, value: Number(fipeValue) }
          ] : [{ month: `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}`, value: Number(fipeValue) }]
        ) : vehicleToEdit?.fipeHistory,
        themeColor: vehicleToEdit?.themeColor || `hsl(${Math.floor(Math.random() * 360)}, 70%, 50%)`
      };

      const finalVehicleData = isVehicleRented(vehicleData)
        ? syncVehiclePaymentsOnCadastroChange(
            vehicleData,
            new Date().getMonth(),
            new Date().getFullYear(),
            {
              previousPaymentDayOfWeek: vehicleToEdit
                ? resolveVehiclePaymentDayOfWeek(vehicleToEdit)
                : null,
            }
          )
        : vehicleData;

      onSaveVehicle(finalVehicleData);

      if (driver && driver.trim() && onSaveContact) {
        const cleanP = driverPhone.replace(/\D/g, '');
        const existingContact = contacts.find(c => c.name.toLowerCase().trim() === driver.toLowerCase().trim() || (cleanP && c.phone.includes(cleanP)));
        if (existingContact) {
          onSaveContact({
            ...existingContact,
            name: driver.trim(),
            phone: driverPhone.trim() || existingContact.phone,
            email: tenantEmail.trim() || existingContact.email,
            cpfCnpj: tenantCpfCnpj.trim() || existingContact.cpfCnpj,
            rg: tenantRg.trim() || existingContact.rg,
            cnh: tenantCnh.trim() || existingContact.cnh,
            address: tenantAddress.trim() || existingContact.address,
            cnhExpiration: driverCnhExpiration || existingContact.cnhExpiration,
            birthDate: driverBirthDate || existingContact.birthDate,
            cnhPhotoUrl: driverCnhPhotoUrl || existingContact.cnhPhotoUrl,
            addressProofUrl: driverAddressProofUrl || existingContact.addressProofUrl,
            activeVehiclePlate: plate.trim().toUpperCase()
          });
        } else {
          onSaveContact({
            id: `cnt-${Date.now()}`,
            name: driver.trim(),
            phone: driverPhone.trim() || '',
            email: tenantEmail.trim() || '',
            cpfCnpj: tenantCpfCnpj.trim() || undefined,
            rg: tenantRg.trim() || undefined,
            cnh: tenantCnh.trim() || undefined,
            address: tenantAddress.trim() || undefined,
            region: 'Locatário',
            cnhExpiration: driverCnhExpiration || '',
            birthDate: driverBirthDate || '',
            cnhPhotoUrl: driverCnhPhotoUrl || '',
            addressProofUrl: driverAddressProofUrl || '',
            activeVehiclePlate: plate.trim().toUpperCase()
          });
        }
      }

      if (!vehicleToEdit) {
        localStorage.removeItem(VEHICLE_DRAFT_KEY);
      }
      onClose();
    }

    else if (formType === 'fuel') {
      if (fuelKm <= 0 || fuelLiters <= 0 || fuelPricePerLiter <= 0) {
        setError('Por favor, informe valores válidos para Quilometragem, Litros e Preço.');
        return;
      }
      if (activeVehicle && fuelKm < activeVehicle.currentKm) {
        setError(`A quilometragem informada (${fuelKm} km) não pode ser menor que o odômetro atual do carro (${activeVehicle.currentKm} km).`);
        return;
      }
      onSaveFuel({
        vehicleId,
        date: fuelDate,
        km: Number(fuelKm),
        liters: Number(fuelLiters),
        pricePerLiter: Number(fuelPricePerLiter),
        totalCost: Number(fuelTotalCost),
        fuelType,
        stationName: fuelStation
      });
      onClose();
    }

    else if (formType === 'maintenance') {
      onSaveMaintenance({
        vehicleId,
        date: maintDate,
        type: maintType,
        category: maintCategory,
        scope: maintScope,
        description: maintDescription,
        cost: Number(maintCost),
        currentKm: maintCurrentKm !== undefined ? Number(maintCurrentKm) : undefined,
        shopName: maintShop,
        shopPhone: maintShopPhone || undefined,
        nextKm: maintNextKm ? Number(maintNextKm) : undefined,
        boNumber: maintBoNumber.trim() || undefined,
        partsReplaced: maintPartsReplaced.trim() || undefined,
        parcelasPagas: maintParcelasPagas,
        parcelasTotais: maintParcelasTotais,
        receiptUrl: maintReceiptUrl || undefined,
        invoiceFileName: maintInvoiceFileName || undefined,
        tireSize: maintTireSize.trim() || undefined
      });
      onClose();
    }

    else if (formType === 'expense') {
      if (expCost <= 0) {
        setError('Informe o valor cobrado.');
        return;
      }
      onSaveExpense({
        vehicleId,
        date: expDate,
        category: expCategory,
        description: expDescription,
        cost: Number(expCost),
        receiptUrl: expReceiptUrl || undefined,
        invoiceFileName: expInvoiceFileName || undefined
      });
      onClose();
    }

    else if (formType === 'sinistro') {
      if (!sinistroDescription.trim()) {
        setError('Por favor, descreva o ocorrido.');
        return;
      }
      if (onSaveSinistro) {
        onSaveSinistro({
          id: `sin-${Date.now()}`,
          vehicleId,
          date: sinistroDate,
          description: sinistroDescription,
          repairCost: Number(sinistroRepairCost),
          photos: [...sinistroPhotos],
          boUrl: sinistroBoUrl.trim() || undefined,
          location: sinistroLocation.trim() || undefined,
        });
      }
      onClose();
    }
  };

  if (!isOpen || !formType) return null;

  return (
    <div id="modal-container" className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm touch-none overscroll-contain">
      <div 
        id="modal-content"
        className="bg-[#111111] border border-white/10 rounded-2xl shadow-2xl w-full max-w-3xl overflow-hidden flex flex-col max-h-[90vh] overscroll-contain animate-in fade-in zoom-in-95 duration-150"
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-white/5 flex justify-between items-center bg-[#161616]">
          <h2 className="text-sm md:text-base font-bold text-white font-sans" id="modal-title">
            {formType === 'vehicle' && (vehicleToEdit ? 'Editar Detalhes do Carro' : 'Adicionar Novo Carro')}
            {formType === 'fuel' && 'Registrar Abastecimento'}
            {formType === 'maintenance' && 'Registrar Manutenção ou Conserto'}
            {formType === 'expense' && 'Registrar Outra Despesa'}
            {formType === 'sinistro' && 'Registrar Sinistro / Colisão'}
          </h2>
          <button 
            onClick={onClose}
            className="p-1.5 hover:bg-white/10 text-gray-400 hover:text-white rounded-lg transition-colors"
            id="modal-btn-close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Form Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto overscroll-contain touch-pan-y p-6 space-y-4" id="log-form-element">
          {/* AI Auto-fill Section */}
          <div className="bg-purple-900/20 border border-purple-500/30 rounded-xl p-3 flex flex-col gap-2">
            <label className="text-[10px] font-bold text-purple-300 uppercase tracking-wider flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" /> Preenchimento Mágico com IA
            </label>
            <div className="flex items-center gap-1.5 sm:gap-2 w-full min-w-0">
              <input
                type="text"
                value={aiPrompt}
                onChange={(e) => setAiPrompt(e.target.value)}
                placeholder={formType === 'vehicle' ? "Ex: Adiciona o Ônix placa BRA2E19..." : "Ex: Abasteci 40 litros..."}
                className="flex-1 min-w-0 text-xs bg-black/40 border border-white/10 rounded-lg px-2.5 sm:px-3 py-2 text-white placeholder-gray-500 focus:outline-none focus:border-purple-500/50"
                disabled={isAiLoading}
              />
              <button
                type="button"
                onClick={toggleRecording}
                disabled={isAiLoading}
                className={`p-2 rounded-lg transition-colors flex items-center justify-center shrink-0 border ${
                  isRecording 
                    ? 'bg-rose-500/20 text-rose-400 border-rose-500/50 hover:bg-rose-500/30' 
                    : 'bg-white/5 text-gray-300 border-white/10 hover:bg-white/10 hover:text-white'
                }`}
                title="Ditar texto"
              >
                {isRecording ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={handleAiFill}
                disabled={isAiLoading || !aiPrompt.trim()}
                className="px-2.5 sm:px-3 py-2 bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold rounded-lg transition-colors flex items-center gap-1 disabled:opacity-50 shrink-0 cursor-pointer"
              >
                {isAiLoading ? (
                  <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                ) : (
                  'Preencher'
                )}
              </button>
            </div>
          </div>



          {/* Toggle between Maintenance and Expense */}
          {(formType === 'maintenance' || formType === 'expense') && (
            <div className="flex p-1 bg-white/5 border border-white/10 rounded-xl">
              <button
                type="button"
                onClick={() => {
                  setExpDescription(maintDescription);
                  setExpCost(maintCost);
                  setExpDate(maintDate);
                  onTypeChange?.('maintenance');
                }}
                className={`flex-1 flex items-center justify-center gap-2 py-2 text-xs font-bold rounded-lg transition-all ${
                  formType === 'maintenance'
                    ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30 shadow-lg shadow-amber-500/10'
                    : 'text-gray-500 hover:text-gray-300'
                }`}
              >
                <Wrench className="w-3.5 h-3.5" />
                Manutenção
              </button>
              <button
                type="button"
                onClick={() => {
                  setMaintDescription(expDescription);
                  setMaintCost(expCost);
                  setMaintDate(expDate);
                  onTypeChange?.('expense');
                }}
                className={`flex-1 flex items-center justify-center gap-2 py-2 text-xs font-bold rounded-lg transition-all ${
                  formType === 'expense'
                    ? 'bg-blue-500/20 text-blue-400 border border-blue-500/30 shadow-lg shadow-blue-500/10'
                    : 'text-gray-500 hover:text-gray-300'
                }`}
              >
                <Coins className="w-3.5 h-3.5" />
                Despesa
              </button>
            </div>
          )}

          {/* Vehicle Select for log entries */}
          {formType !== 'vehicle' && vehicles.length > 0 && (
            <div className="bg-blue-500/5 border border-blue-500/20 p-4 rounded-2xl space-y-2">
              <label className="text-[11px] font-black text-blue-400 uppercase tracking-widest flex items-center gap-2">
                <Car className="w-4 h-4" />
                Vincular ao Veículo
              </label>
              <select
                value={vehicleId}
                onChange={(e) => handleVehicleChange(e.target.value)}
                className="w-full text-sm bg-black/40 border border-white/10 rounded-xl px-3 py-2.5 text-white focus:outline-hidden focus:border-blue-500 focus:bg-[#1a1a1a] font-bold shadow-lg"
                id="form-select-vehicle"
              >
                {vehicles.map(v => (
                  <option key={v.id} value={v.id} className="bg-[#111111] text-white">
                    {v.brand} {v.model} — {v.plate}
                  </option>
                ))}
              </select>
              <p className="text-[10px] text-gray-500 italic px-1">Esta despesa será vinculada e descontada no saldo deste carro.</p>
            </div>
          )}

          {/* ----------------- VEHICLE FORM ----------------- */}
          {formType === 'vehicle' && (
            <div className="space-y-4 text-white text-xs">
              {!vehicleToEdit && (
                <div className="bg-blue-500/10 border border-blue-500/20 rounded-xl p-3 text-xs text-blue-300 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Save className="w-4 h-4 text-blue-400 shrink-0" />
                    <span>
                      <strong>Rascunho Automático:</strong> Os dados preenchidos são salvos em tempo real. Se você sair da tela ou mudar de aba, nada será perdido.
                    </span>
                  </div>
                  {(brand || model || plate || color || driver || contractNumber) && (
                    <button
                      type="button"
                      onClick={handleClearDraft}
                      className="px-2 py-1 text-[10px] font-bold bg-blue-500/20 hover:bg-blue-500/30 text-blue-200 rounded-lg border border-blue-500/30 transition-colors shrink-0 cursor-pointer uppercase tracking-wider"
                      title="Limpar formulário e começar do zero"
                    >
                      Limpar
                    </button>
                  )}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="font-semibold text-gray-400">Marca *</label>
                  <input 
                    type="text" 
                    value={brand} 
                    onChange={e => setBrand(e.target.value)}
                    placeholder="Ex: Chevrolet"
                    className="w-full h-10 text-xs bg-white/[0.03] border border-white/10 rounded-xl px-3 py-2 text-white placeholder-gray-500 focus:outline-hidden focus:border-blue-500/50 focus:bg-[#1a1a1a]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-semibold text-gray-400">Modelo *</label>
                  <input 
                    type="text" 
                    value={model} 
                    onChange={e => setModel(e.target.value)}
                    placeholder="Ex: Onix Hatch LT"
                    className="w-full h-10 text-xs bg-white/[0.03] border border-white/10 rounded-xl px-3 py-2 text-white placeholder-gray-500 focus:outline-hidden focus:border-blue-500/50 focus:bg-[#1a1a1a]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                <div className="space-y-1">
                  <label className="font-semibold text-gray-400">Placa *</label>
                  <input 
                    type="text" 
                    value={plate} 
                    onChange={e => setPlate(e.target.value)}
                    placeholder="BRA2E19"
                    className="w-full h-10 text-xs bg-white/[0.03] border border-white/10 rounded-xl px-3 py-2 text-white uppercase placeholder-gray-500 focus:outline-hidden focus:border-blue-500/50 focus:bg-[#1a1a1a] font-mono"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-semibold text-gray-400">Ano Fabricação</label>
                  <input 
                    type="number" 
                    inputMode="numeric"
                    value={yearFab} 
                    onChange={e => setYearFab(e.target.value === '' ? '' : Number(e.target.value))}
                    placeholder="Ex: 2023"
                    className="w-full h-10 text-xs bg-white/[0.03] border border-white/10 rounded-xl px-3 py-2 text-white placeholder-gray-500 focus:outline-hidden focus:border-blue-500/50 focus:bg-[#1a1a1a] font-mono"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-semibold text-gray-400">Ano Modelo</label>
                  <input 
                    type="number" 
                    inputMode="numeric"
                    value={yearModel} 
                    onChange={e => setYearModel(e.target.value === '' ? '' : Number(e.target.value))}
                    placeholder="Ex: 2024"
                    className="w-full h-10 text-xs bg-white/[0.03] border border-white/10 rounded-xl px-3 py-2 text-white placeholder-gray-500 focus:outline-hidden focus:border-blue-500/50 focus:bg-[#1a1a1a] font-mono"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-semibold text-gray-400">Cor e Acabamento</label>
                  <input 
                    type="text" 
                    value={color} 
                    onChange={e => setColor(e.target.value)}
                    placeholder="Ex: Prata Metálico"
                    className="w-full h-10 text-xs bg-white/[0.03] border border-white/10 rounded-xl px-3 py-2 text-white placeholder-gray-500 focus:outline-hidden focus:border-blue-500/50 focus:bg-[#1a1a1a]"
                  />
                </div>
                <div className="space-y-1 col-span-2 sm:col-span-1">
                  <label className="font-semibold text-gray-400">Empresa / Locadora</label>
                  <input 
                    type="text" 
                    value={rentalCompany} 
                    onChange={e => setRentalCompany(e.target.value)}
                    placeholder="Ex: Frota Própria"
                    className="w-full h-10 text-xs bg-white/[0.03] border border-white/10 rounded-xl px-3 py-2 text-white placeholder-gray-500 focus:outline-hidden focus:border-blue-500/50 focus:bg-[#1a1a1a]"
                  />
                </div>
              </div>

              {/* Consulta Tabela FIPE no Cadastro */}
              <div className="bg-blue-950/35 border border-blue-500/25 rounded-2xl p-4 space-y-4 shadow-xl">
                <div className="flex items-center justify-between border-b border-white/5 pb-2">
                  <div className="flex items-center gap-1.5">
                    <Building2 className="w-4 h-4 text-blue-400" />
                    <span className="text-xs font-bold text-white uppercase tracking-wider">
                      Tabela FIPE Oficial do Governo
                    </span>
                    <a
                      href="https://veiculos.fipe.org.br/"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[10px] text-blue-300 hover:text-blue-200 underline font-bold flex items-center gap-0.5 ml-1.5"
                      title="Abrir Site Oficial da FIPE em nova aba"
                    >
                      (Site Oficial)
                    </a>
                  </div>
                </div>

                {/* Tab Switcher */}
                <div className="grid grid-cols-2 gap-1.5 p-1 bg-black/40 border border-white/10 rounded-xl">
                  <button
                    type="button"
                    onClick={() => {
                      setFipeSearchMode('selection');
                      setFipeError('');
                    }}
                    className={`py-1.5 text-[10px] font-bold uppercase tracking-wider rounded-lg transition-all cursor-pointer ${
                      fipeSearchMode === 'selection'
                        ? 'bg-blue-600 text-white shadow-xs'
                        : 'text-gray-400 hover:text-white'
                    }`}
                  >
                    📂 Busca por Seleção
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setFipeSearchMode('code');
                      setFipeError('');
                    }}
                    className={`py-1.5 text-[10px] font-bold uppercase tracking-wider rounded-lg transition-all cursor-pointer ${
                      fipeSearchMode === 'code'
                        ? 'bg-blue-600 text-white shadow-xs'
                        : 'text-gray-400 hover:text-white'
                    }`}
                  >
                    🔑 Busca por Código
                  </button>
                </div>

                {/* Tab 1: Busca por Seleção (Official Structure) */}
                {fipeSearchMode === 'selection' && (
                  <div className="space-y-3">
                    <div className="grid grid-cols-3 gap-2">
                      <button
                        type="button"
                        onClick={() => setFipeVehicleType('carros')}
                        className={`py-1.5 text-[10px] font-bold uppercase rounded-lg border transition-all cursor-pointer ${
                          fipeVehicleType === 'carros'
                            ? 'bg-blue-600/20 text-blue-300 border-blue-500/50'
                            : 'bg-black/20 text-gray-400 border-white/10 hover:text-white'
                        }`}
                      >
                        🚗 Carro
                      </button>
                      <button
                        type="button"
                        onClick={() => setFipeVehicleType('motos')}
                        className={`py-1.5 text-[10px] font-bold uppercase rounded-lg border transition-all cursor-pointer ${
                          fipeVehicleType === 'motos'
                            ? 'bg-blue-600/20 text-blue-300 border-blue-500/50'
                            : 'bg-black/20 text-gray-400 border-white/10 hover:text-white'
                        }`}
                      >
                        🏍️ Moto
                      </button>
                      <button
                        type="button"
                        onClick={() => setFipeVehicleType('caminhoes')}
                        className={`py-1.5 text-[10px] font-bold uppercase rounded-lg border transition-all cursor-pointer ${
                          fipeVehicleType === 'caminhoes'
                            ? 'bg-blue-600/20 text-blue-300 border-blue-500/50'
                            : 'bg-black/20 text-gray-400 border-white/10 hover:text-white'
                        }`}
                      >
                        🚚 Caminhão
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      {/* Brand Select */}
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-gray-400 uppercase">1. Marca</label>
                        <select
                          value={selectedFipeBrandId}
                          onChange={(e) => setSelectedFipeBrandId(e.target.value)}
                          className="w-full text-xs bg-black/40 border border-white/10 rounded-lg px-2 py-1.5 text-white font-semibold focus:outline-hidden focus:border-blue-500"
                        >
                          <option value="">{isFipeBrandsLoading ? 'Carregando...' : 'Selecione...'}</option>
                          {fipeBrands.map((b) => (
                            <option key={b.codigo} value={b.codigo}>{b.nome}</option>
                          ))}
                        </select>
                      </div>

                      {/* Model Select */}
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-gray-400 uppercase">2. Modelo</label>
                        <select
                          value={selectedFipeModelId}
                          onChange={(e) => setSelectedFipeModelId(e.target.value)}
                          disabled={!selectedFipeBrandId || isFipeModelsLoading}
                          className="w-full text-xs bg-black/40 border border-white/10 rounded-lg px-2 py-1.5 text-white font-semibold focus:outline-hidden focus:border-blue-500 disabled:opacity-40"
                        >
                          <option value="">
                            {isFipeModelsLoading ? 'Carregando...' : (!selectedFipeBrandId ? 'Aguardando...' : 'Selecione...')}
                          </option>
                          {fipeModels.map((m) => (
                            <option key={m.codigo} value={m.codigo}>{m.nome}</option>
                          ))}
                        </select>
                      </div>

                      {/* Year Select */}
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-gray-400 uppercase">3. Ano Modelo</label>
                        <select
                          value={selectedFipeYearId}
                          onChange={(e) => handleFipeYearSelect(e.target.value)}
                          disabled={!selectedFipeModelId || isFipeYearsLoading}
                          className="w-full text-xs bg-black/40 border border-white/10 rounded-lg px-2 py-1.5 text-white font-semibold focus:outline-hidden focus:border-blue-500 disabled:opacity-40"
                        >
                          <option value="">
                            {isFipeYearsLoading ? 'Carregando...' : (!selectedFipeModelId ? 'Aguardando...' : 'Selecione...')}
                          </option>
                          {fipeYears.map((y) => (
                            <option key={y.codigo} value={y.codigo}>{y.nome}</option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </div>
                )}

                {/* Tab 2: Busca por Código (Traditional Search) */}
                {fipeSearchMode === 'code' && (
                  <div className="space-y-3">
                    <div className="flex items-end gap-2">
                      <div className="flex-1 space-y-1">
                        <label className="text-[10px] font-bold text-gray-400 uppercase">Código FIPE (7 dígitos)</label>
                        <input
                          type="text"
                          value={fipeCode}
                          onChange={e => handleFipeCodeChange(e.target.value)}
                          placeholder="Ex: 001460-5"
                          className="w-full text-xs bg-black/40 border border-white/10 rounded-lg px-2.5 py-1.5 text-white placeholder-gray-500 focus:outline-hidden font-mono font-bold"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          if (!fipeCode?.trim() && (!brand || !model)) {
                            setFipeError('Informe o Código FIPE ou ao menos a Marca e o Modelo para consultar.');
                            return;
                          }
                          setIsFipeLoading(true);
                          setFipeError('');
                          try {
                            let res: any = null;
                            if (fipeCode && fipeCode.trim()) {
                              res = await fetchFipeByCode(fipeCode.trim(), Number(yearModel || yearFab || new Date().getFullYear()));
                              if (!res) {
                                setFipeError('Código FIPE não encontrado na base de dados oficial. Por favor, verifique o código ou digite o valor de mercado manualmente.');
                                setIsFipeLoading(false);
                                return;
                              }
                            } else {
                              res = await fetchFipeByDetails(brand, model, Number(yearModel || yearFab || new Date().getFullYear()));
                            }
                            if (res) {
                              setFipeValue(res.fipeValue);
                              setFipeCode(res.fipeCode);
                              setFipeRefMonth(res.refMonth);
                              if (!brand && res.brand) setBrand(res.brand);
                              if (!model && res.vehicleName) setModel(res.vehicleName);
                            } else {
                              setFipeError('Não foi possível localizar o modelo na Tabela FIPE. Verifique Marca/Modelo ou digite o Código FIPE.');
                            }
                          } catch (e: any) {
                            console.error('Erro consulta FIPE:', e);
                            if (e?.message === 'unavailable' || e?.message === 'offline') {
                              setFipeError('O servidor oficial da Tabela FIPE está temporariamente fora do ar ou instável. Por favor, tente novamente mais tarde ou digite o valor manualmente.');
                            } else {
                              setFipeError('Erro ao conectar à API da Tabela FIPE.');
                            }
                          } finally {
                            setIsFipeLoading(false);
                          }
                        }}
                        disabled={isFipeLoading}
                        className="px-3 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-xs font-bold transition-all flex items-center gap-1 cursor-pointer disabled:opacity-50 shrink-0"
                        title="Consultar Tabela FIPE oficial do Governo"
                      >
                        <Sparkles className={`w-3.5 h-3.5 ${isFipeLoading ? 'animate-spin' : ''}`} />
                        <span>{isFipeLoading ? 'Buscando...' : 'Consultar'}</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* Localized FIPE Error Banner */}
                {fipeError && (
                  <div className="p-3 bg-rose-500/10 text-rose-400 rounded-xl flex items-start gap-2.5 text-xs font-semibold border border-rose-500/20 relative">
                    <button 
                      onClick={() => setFipeError('')} 
                      className="absolute top-2 right-2 text-rose-400/50 hover:text-rose-400"
                    >
                      <X className="w-3 h-3" />
                    </button>
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{fipeError}</span>
                  </div>
                )}

                {/* Common FIPE Result fields */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 border-t border-white/5 pt-3">
                  {/* FIPE Code result */}
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold text-gray-400 uppercase">Código FIPE Gravado</label>
                    <input
                      type="text"
                      value={fipeCode}
                      onChange={e => setFipeCode(e.target.value)}
                      placeholder="Ex: 001460-5"
                      className="w-full text-xs bg-black/40 border border-white/10 rounded-lg px-2.5 py-1.5 text-white font-mono font-bold placeholder-gray-500 focus:outline-hidden focus:border-blue-500/50"
                    />
                  </div>

                  {/* FIPE Value editable result */}
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold text-gray-400 uppercase">Valor de Mercado FIPE (R$)</label>
                    <CurrencyInput
                      value={fipeValue || 0}
                      onChange={(val) => {
                        setFipeValue(val);
                        setFipeError('');
                      }}
                      placeholder="0,00"
                      className="w-full text-xs bg-black/40 border border-white/10 rounded-lg px-2.5 py-1.5 text-emerald-400 font-mono font-bold focus:outline-hidden"
                    />
                  </div>

                  {/* Debt value still owed on the vehicle */}
                  <div className="space-y-1 sm:col-span-2">
                    <label className="text-[10px] font-bold text-gray-400 uppercase">Valor do Carro que Devo Ainda (R$)</label>
                    <CurrencyInput
                      value={fipeDebtValue || 0}
                      onChange={(val) => setFipeDebtValue(val)}
                      placeholder="0,00"
                      className="w-full text-xs bg-black/40 border border-amber-500/20 rounded-lg px-2.5 py-1.5 text-amber-300 font-mono font-bold focus:outline-hidden"
                    />
                  </div>

                  {/* Seasonal Next-Year IPVA (visible only in December and January) */}
                  {ipvaSeason.isVisible && (() => {
                    const effectiveIpva =
                      nextYearIpvaValue && nextYearIpvaValue > 0
                        ? nextYearIpvaValue
                        : estimateIpvaValueFromFipe(
                            fipeValue || 0,
                            nextYearIpvaPaymentInfo?.stateUf || nextYearIpvaState
                          );

                    return (
                    <div className="space-y-2 sm:col-span-2 pt-2 border-t border-white/10">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div className="space-y-1">
                          <label className="text-[10px] font-bold text-sky-300 uppercase">
                            Valor do IPVA {ipvaSeason.targetYear} (R$)
                          </label>
                          <CurrencyInput
                            value={effectiveIpva}
                            onChange={(val) => {
                              setIsIpvaManual(val > 0);
                              setNextYearIpvaValue(val);
                            }}
                            placeholder="0,00"
                            className="w-full text-xs bg-black/40 border border-sky-500/20 rounded-lg px-2.5 py-1.5 text-sky-300 font-mono font-bold focus:outline-hidden"
                          />
                        </div>

                        <div className="space-y-1">
                          <label className="text-[10px] font-bold text-gray-400 uppercase">
                            Estado (UF) p/ Pagamento IPVA
                          </label>
                          <div className="flex items-center gap-1.5">
                            <select
                              value={nextYearIpvaState}
                              onChange={(e) => {
                                const nextUf = e.target.value;
                                setNextYearIpvaState(nextUf);
                                setIpvaPaymentError('');
                                if (!isIpvaManual && (fipeValue || 0) > 0) {
                                  setNextYearIpvaValue(estimateIpvaValueFromFipe(fipeValue!, nextUf));
                                }
                              }}
                              className="flex-1 text-xs bg-black/40 border border-sky-500/20 rounded-lg px-2 py-1.5 text-sky-200 font-bold focus:outline-hidden"
                            >
                              {BR_STATES.map((st) => (
                                <option key={st.uf} value={st.uf} className="bg-gray-900 text-white">
                                  {st.uf} - {st.name}
                                </option>
                              ))}
                            </select>
                            <button
                              type="button"
                              disabled={isLoadingIpvaPayment}
                              onClick={async () => {
                                setIsLoadingIpvaPayment(true);
                                setIpvaPaymentError('');
                                try {
                                  const info = await fetchIpvaPaymentOptions(
                                    nextYearIpvaState,
                                    ipvaSeason.targetYear
                                  );
                                  setNextYearIpvaPaymentInfo(info);
                                  if ((!nextYearIpvaValue || nextYearIpvaValue <= 0 || !isIpvaManual) && (fipeValue || 0) > 0) {
                                    setNextYearIpvaValue(estimateIpvaValueFromFipe(fipeValue!, nextYearIpvaState));
                                  }
                                } catch (err: any) {
                                  setIpvaPaymentError(
                                    err?.message || 'Não foi possível buscar as formas de pagamento.'
                                  );
                                } finally {
                                  setIsLoadingIpvaPayment(false);
                                }
                              }}
                              className="px-2.5 py-1.5 bg-sky-600/30 hover:bg-sky-600/50 text-sky-200 border border-sky-500/30 rounded-lg text-[10px] font-bold flex items-center gap-1 cursor-pointer disabled:opacity-50 shrink-0"
                            >
                              {isLoadingIpvaPayment ? (
                                <Loader2 className="w-3 h-3 animate-spin" />
                              ) : (
                                <Search className="w-3 h-3" />
                              )}
                              <span>{isLoadingIpvaPayment ? 'Buscando...' : 'Buscar Formas'}</span>
                            </button>
                          </div>
                        </div>
                      </div>

                      {ipvaPaymentError && (
                        <div className="p-2 bg-amber-500/10 border border-amber-500/30 rounded-lg text-[10px] text-amber-300 flex items-center justify-between gap-2">
                          <span>{ipvaPaymentError}</span>
                          <button
                            type="button"
                            onClick={() => setIpvaPaymentError('')}
                            className="text-amber-300/70 hover:text-amber-200 cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      )}

                      {nextYearIpvaPaymentInfo && nextYearIpvaPaymentInfo.year === ipvaSeason.targetYear && (() => {
                        const brk = calculateIpvaPaymentBreakdown(effectiveIpva, nextYearIpvaPaymentInfo);
                        const hasVal = effectiveIpva > 0;
                        return (
                          <div className="bg-black/30 border border-sky-500/20 rounded-lg p-2.5 space-y-1.5 text-[10px]">
                            {hasVal && (
                              <div className="flex items-center justify-between gap-2 pb-1 border-b border-white/10">
                                <span className="text-gray-400">
                                  IPVA {ipvaSeason.targetYear}
                                  {(!nextYearIpvaValue || nextYearIpvaValue <= 0) && nextYearIpvaPaymentInfo.aliquotaPercent
                                    ? ` (estimado ${nextYearIpvaPaymentInfo.aliquotaPercent}% FIPE)`
                                    : ''}:
                                </span>
                                <span className="font-mono font-bold text-white">
                                  R$ {effectiveIpva.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                                </span>
                              </div>
                            )}
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-emerald-300 font-bold">
                                À vista ({brk.cashDiscountPercent > 0 ? `${brk.cashDiscountPercent}% desc. ${nextYearIpvaPaymentInfo.stateUf}` : `sem desconto ${nextYearIpvaPaymentInfo.stateUf}`}):
                              </span>
                              <span className="font-mono font-bold text-emerald-400">
                                {hasVal
                                  ? `R$ ${brk.cashFinalValue.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`
                                  : brk.cashDiscountPercent > 0
                                    ? `${brk.cashDiscountPercent}% desc.`
                                    : 'Integral'}
                              </span>
                            </div>
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-sky-300 font-bold">
                                Parcelado sem juros (até {brk.maxInstallmentsNoInterest}x):
                              </span>
                              <span className="font-mono font-bold text-sky-200">
                                {hasVal
                                  ? `${brk.maxInstallmentsNoInterest}x de R$ ${brk.installmentValue.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`
                                  : `Até ${brk.maxInstallmentsNoInterest}x`}
                              </span>
                            </div>
                            {nextYearIpvaPaymentInfo.summary && (
                              <p className="text-[9px] text-gray-400 pt-1 border-t border-white/5">
                                {nextYearIpvaPaymentInfo.summary}
                              </p>
                            )}
                          </div>
                        );
                      })()}
                    </div>
                    );
                  })()}
                </div>

                {fipeRefMonth && (
                  <div className="flex items-center gap-1.5 text-[10px] text-blue-300 font-mono font-semibold">
                    <Calendar className="w-3 h-3 text-blue-400" />
                    <span>Mês de Referência: {fipeRefMonth}</span>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="space-y-1">
                  <label className="font-semibold text-emerald-400">Odômetro Atual (KM)</label>
                  <input 
                    type="number" 
                    inputMode="numeric"
                    value={currentKm} 
                    onChange={e => setCurrentKm(e.target.value === '' ? 0 : Number(e.target.value))}
                    placeholder="Ex: 45000"
                    className="w-full h-10 text-xs bg-emerald-500/5 border border-emerald-500/20 rounded-xl px-3 py-2 text-white placeholder-gray-500 focus:outline-hidden focus:border-emerald-500 font-mono"
                  />
                  <span className="text-[9px] text-gray-500 block">Km atual marcado no painel.</span>
                </div>
                <div className="space-y-1">
                  <label className="font-semibold text-amber-400">Próxima Revisão (KM)</label>
                  <input 
                    type="number" 
                    inputMode="numeric"
                    value={preventiveMaintNextKm !== undefined ? preventiveMaintNextKm : ''} 
                    onChange={e => setPreventiveMaintNextKm(e.target.value !== '' ? Number(e.target.value) : undefined)}
                    placeholder="Ex: 55000"
                    className="w-full h-10 text-xs bg-amber-500/5 border border-amber-500/20 rounded-xl px-3 py-2 text-white placeholder-gray-500 focus:outline-hidden focus:border-amber-500 font-mono"
                  />
                  <span className="text-[9px] text-gray-500 block">KM alvo para o próximo alerta de revisão.</span>
                </div>
                <div className="space-y-1">
                  <label className="font-semibold text-gray-300">Intervalo Revisão (KM)</label>
                  <input 
                    type="number" 
                    inputMode="numeric"
                    value={preventiveMaintIntervalKm} 
                    onChange={e => setPreventiveMaintIntervalKm(e.target.value === '' ? '' : Number(e.target.value))}
                    placeholder="Ex: 10000"
                    className="w-full h-10 text-xs bg-white/[0.03] border border-white/10 rounded-xl px-3 py-2 text-white placeholder-gray-500 focus:outline-hidden focus:border-blue-500/50 font-mono"
                  />
                  <span className="text-[9px] text-gray-500 block">Intervalo entre revisões.</span>
                </div>
                <div className="space-y-1">
                  <label className="font-semibold text-gray-300">Nível Combustível (0 a 8/8)</label>
                  <select
                    value={fuelLevel === '' ? '' : String(fuelLevel)}
                    onChange={e => setFuelLevel(e.target.value === '' ? '' : Number(e.target.value))}
                    className="w-full h-10 text-xs bg-white/[0.03] border border-white/10 rounded-xl px-3 py-2 text-white focus:outline-hidden focus:border-blue-500/50 cursor-pointer"
                  >
                    <option value="" className="bg-neutral-900">Não informado</option>
                    {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((lvl) => (
                      <option key={lvl} value={lvl} className="bg-neutral-900">
                        {lvl}/8 {lvl === 0 ? '(Reserva/Vazio)' : lvl === 4 ? '(Meio Tanque)' : lvl === 8 ? '(Tanque Cheio)' : ''}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                <div className="space-y-1">
                  <label className="font-semibold text-gray-300">Dimensões dos Pneus (Opcional)</label>
                  <input 
                    type="text" 
                    value={tireSize} 
                    onChange={e => setTireSize(e.target.value)}
                    placeholder="Ex: 185/65 R15"
                    className="w-full h-10 text-xs bg-white/[0.03] border border-white/10 rounded-xl px-3 py-2 text-white placeholder-gray-500 focus:outline-hidden focus:border-blue-500/50"
                  />
                  <span className="text-[9px] text-gray-500 block">Medida oficial dos pneus do veículo.</span>
                </div>
                <div className="space-y-1">
                  <label className="font-semibold text-gray-300">Data da Última / Próxima Revisão</label>
                  <input 
                    type="date" 
                    value={preventiveMaintDate} 
                    onChange={e => setPreventiveMaintDate(e.target.value)}
                    className="w-full h-10 text-xs bg-white/[0.03] border border-white/10 rounded-xl px-3 py-2 text-white focus:outline-hidden focus:border-blue-500/50 font-mono scheme-dark"
                  />
                  <span className="text-[9px] text-gray-500 block">Data vinculada à agenda de revisão.</span>
                </div>
              </div>

              {/* Dados do Contrato */}
              <div className="bg-white/[0.02] border border-white/5 rounded-xl p-3 space-y-2">
                <span className="text-[10px] font-bold text-blue-400 uppercase tracking-wider block">Dados do Contrato</span>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold text-gray-400">N° Contrato</label>
                    <input 
                      type="text" 
                      value={contractNumber} 
                      onChange={e => setContractNumber(e.target.value)}
                      placeholder="Ex: CT-001"
                      className="w-full h-10 text-xs bg-white/[0.03] border border-white/10 rounded-lg px-2.5 py-1.5 text-white placeholder-gray-500 focus:outline-hidden font-mono"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold text-gray-400">KM Início (Entrada)</label>
                    <input 
                      type="number" 
                      inputMode="numeric"
                      value={initialKm !== undefined ? initialKm : ''} 
                      onChange={e => setInitialKm(e.target.value !== '' ? Number(e.target.value) : undefined)}
                      onFocus={e => e.target.select()}
                      onClick={e => (e.target as HTMLInputElement).select()}
                      placeholder="Ex: 12000"
                      className="w-full h-10 text-xs bg-white/[0.03] border border-white/10 rounded-lg px-2.5 py-1.5 text-white placeholder-gray-500 focus:outline-hidden font-mono"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold text-gray-400">Data Início</label>
                    <input 
                      type="date" 
                      value={startDate} 
                      onChange={e => setStartDate(e.target.value)}
                      className="w-full h-10 text-xs bg-white/[0.03] border border-white/10 rounded-lg px-2.5 py-1.5 text-white focus:outline-hidden font-mono scheme-dark"
                    />
                    {startDate && (
                      <span className="text-[9px] text-emerald-400 font-mono block">
                        1º Venc.: <strong>{formatDateBR(getNextWeekDate(startDate))}</strong>
                      </span>
                    )}
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold text-gray-400">Data Término (Opcional)</label>
                    <input 
                      type="date" 
                      value={endDate} 
                      onChange={e => setEndDate(e.target.value)}
                      className="w-full h-10 text-xs bg-white/[0.03] border border-white/10 rounded-lg px-2.5 py-1.5 text-white focus:outline-hidden font-mono scheme-dark"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold text-gray-400">Multa por Atraso (%)</label>
                    <input 
                      type="number" 
                      step="0.01"
                      inputMode="decimal"
                      value={fineRate} 
                      onChange={e => setFineRate(e.target.value === '' ? '' : Number(e.target.value))}
                      placeholder="Ex: 10"
                      className="w-full h-9 text-xs bg-white/[0.03] border border-white/10 rounded-lg px-2.5 py-1.5 text-white placeholder-gray-500 focus:outline-hidden font-mono"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold text-gray-400">Juros Diários por Atraso (%)</label>
                    <input 
                      type="number" 
                      step="0.01"
                      inputMode="decimal"
                      value={dailyInterestRate} 
                      onChange={e => setDailyInterestRate(e.target.value === '' ? '' : Number(e.target.value))}
                      placeholder="Ex: 1"
                      className="w-full h-9 text-xs bg-white/[0.03] border border-white/10 rounded-lg px-2.5 py-1.5 text-white placeholder-gray-500 focus:outline-hidden font-mono"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="space-y-1">
                  <label className="font-semibold text-emerald-400 flex items-center justify-between">
                    <span>Valor Semanal (R$)</span>
                  </label>
                  <CurrencyInput 
                    value={valorSemanal} 
                    onChange={setValorSemanal}
                    placeholder="0,00"
                    className="w-full h-10 text-xs bg-emerald-500/5 border border-emerald-500/20 rounded-xl px-3 py-2 text-white focus:outline-hidden focus:border-emerald-500 focus:bg-[#1a1a1a] font-mono"
                  />
                  <span className="text-[9px] text-gray-500 block">Cobrança semanal (não conta na receita inicial de contrato).</span>
                </div>
                <div className="space-y-1">
                  <label className="font-semibold text-blue-400 flex items-center justify-between">
                    <span>Dia do Pagamento (Semana)</span>
                  </label>
                  <select
                    value={paymentDayOfWeek === undefined ? '' : String(paymentDayOfWeek)}
                    onChange={(e) => {
                      const val = e.target.value;
                      setPaymentDayOfWeek(val === '' ? undefined : Number(val));
                    }}
                    className="w-full h-10 text-xs bg-blue-500/5 border border-blue-500/20 rounded-xl px-3 py-2 text-white focus:outline-hidden focus:border-blue-500 focus:bg-[#1a1a1a] cursor-pointer"
                  >
                    <option value="" className="bg-neutral-900">Automático (pela Data Início)</option>
                    {WEEKDAY_OPTIONS.map((w) => (
                      <option key={w.value} value={w.value} className="bg-neutral-900">
                        {w.label}
                      </option>
                    ))}
                  </select>
                  <span className="text-[9px] text-gray-500 block">Dia fixo da semana para vencimento e geração mensal.</span>
                </div>
                <div className="space-y-1">
                  <label className="font-semibold text-gray-400">Valor Recebido Inicial (R$)</label>
                  <CurrencyInput 
                    value={valorRecebido} 
                    onChange={setValorRecebido}
                    placeholder="0,00"
                    className="w-full h-10 text-xs bg-white/[0.03] border border-white/10 rounded-xl px-3 py-2 text-white focus:outline-hidden focus:border-blue-500/50 focus:bg-[#1a1a1a] font-mono"
                  />
                  <span className="text-[9px] text-gray-500 block">No início de contrato inicia em R$ 0,00 até o lançamento de pagamentos.</span>
                </div>
              </div>

              {/* Informação de Pagamentos Automáticos Mensais */}
              <div className="p-3 rounded-xl bg-emerald-500/5 border border-emerald-500/20 flex items-center justify-between gap-3 flex-wrap">
                <div>
                  <span className="text-xs font-bold text-emerald-300 block">
                    Pagamentos mensais gerados e sincronizados automaticamente
                  </span>
                  <span className="text-[10px] text-gray-400">
                    Todos os meses as semanas são lançadas e atualizadas automaticamente conforme o Valor Semanal e o Dia da Semana cadastrados acima.
                  </span>
                </div>
              </div>

              {/* Despesas do Veículo - Multi-Expense Section */}
              <div className="bg-[#1a1a1a] border border-white/10 p-4 rounded-2xl space-y-4">
                <div className="flex items-center justify-between border-b border-white/5 pb-2">
                  <div className="flex items-center gap-2">
                    <Calculator className="w-4 h-4 text-amber-500" />
                    <span className="text-[11px] font-black uppercase tracking-wider text-amber-400">Despesas Fixas do Veículo</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const newId = `exp-${Date.now()}`;
                      const currentMonth = new Date().toISOString().substring(0, 7); // YYYY-MM
                      setExtraExpenses([...extraExpenses, { id: newId, label: '', value: 0, startDate: currentMonth }]);
                    }}
                    className="text-[10px] font-bold bg-amber-500/10 hover:bg-amber-500/20 text-amber-400 border border-amber-500/30 px-3 py-1.5 rounded-xl flex items-center gap-1.5 transition-all cursor-pointer shadow-lg shadow-amber-500/5"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Adicionar Despesa</span>
                  </button>
                </div>

                {/* Despesas Fixas Principais do Veículo (todas editáveis/zeráveis) */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pb-2 border-b border-white/5">
                  <div className="space-y-1">
                    <label className="text-[10px] font-semibold text-gray-400">Financiamento (R$)</label>
                    <CurrencyInput
                      value={financiamento}
                      onChange={setFinanciamento}
                      placeholder="0,00"
                      className="w-full h-9 text-xs bg-black/40 border border-white/10 rounded-xl px-2.5 py-1.5 text-white font-mono focus:outline-hidden focus:border-amber-500/50"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-semibold text-gray-400">Seguro Mensal (R$)</label>
                    <CurrencyInput
                      value={seguro}
                      onChange={setSeguro}
                      placeholder="0,00"
                      className="w-full h-9 text-xs bg-black/40 border border-white/10 rounded-xl px-2.5 py-1.5 text-white font-mono focus:outline-hidden focus:border-amber-500/50"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-semibold text-gray-400">IPVA Mensal (R$)</label>
                    <CurrencyInput
                      value={ipva}
                      onChange={setIpva}
                      placeholder="0,00"
                      className="w-full h-9 text-xs bg-black/40 border border-white/10 rounded-xl px-2.5 py-1.5 text-white font-mono focus:outline-hidden focus:border-amber-500/50"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-semibold text-gray-400">Manutenção Prev. (R$)</label>
                    <CurrencyInput
                      value={manutencaoPreventiva}
                      onChange={setManutencaoPreventiva}
                      placeholder="0,00"
                      className="w-full h-9 text-xs bg-black/40 border border-white/10 rounded-xl px-2.5 py-1.5 text-white font-mono focus:outline-hidden focus:border-amber-500/50"
                    />
                  </div>
                </div>

                {extraExpenses.length === 0 ? (
                  <div className="py-4 text-center">
                    <p className="text-[10px] text-gray-500 italic">Nenhuma despesa extra cadastrada.</p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {extraExpenses.map((exp, index) => (
                      <div key={exp.id} className="p-3 bg-black/20 rounded-xl border border-white/5 space-y-3 animate-in fade-in slide-in-from-left-2 duration-200">
                        <div className="grid grid-cols-12 gap-2 items-end">
                          <div className="col-span-7 space-y-1">
                            <label className="text-[9px] text-gray-500 font-bold uppercase ml-1">Descrição</label>
                            <input
                              type="text"
                              value={exp.label}
                              onChange={(e) => {
                                const newList = [...extraExpenses];
                                newList[index].label = e.target.value;
                                setExtraExpenses(newList);
                              }}
                              placeholder="Ex: Seguro, IPVA..."
                              className="w-full text-xs bg-black/40 border border-white/10 rounded-xl px-3 py-2 text-white focus:border-amber-500/50"
                            />
                          </div>
                          <div className="col-span-5 space-y-1">
                            <div className="flex items-center justify-between">
                              <label className="text-[9px] text-gray-500 font-bold uppercase ml-1">Valor Mensal</label>
                              <button
                                type="button"
                                onClick={() => {
                                  if (window.confirm('Deseja remover este custo extra?')) {
                                    setExtraExpenses(extraExpenses.filter((_, i) => i !== index));
                                  }
                                }}
                                className="text-gray-500 hover:text-rose-400 transition-colors p-1"
                                title="Remover despesa"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                            <CurrencyInput
                              value={exp.value}
                              onChange={(val) => {
                                const newList = [...extraExpenses];
                                newList[index].value = val;
                                setExtraExpenses(newList);
                              }}
                              placeholder="0,00"
                              className="w-full text-xs bg-black/40 border border-white/10 rounded-xl px-3 py-2 text-white font-mono focus:border-amber-500/50"
                            />
                          </div>
                        </div>
                        
                        <div className="grid grid-cols-12 gap-2 pt-2 border-t border-white/5 items-end">
                          <div className="col-span-6 sm:col-span-5 space-y-1">
                            <span className="text-[9px] text-gray-500 font-bold uppercase block ml-0.5">Início:</span>
                            <input
                              type="month"
                              value={exp.startDate || ''}
                              onChange={(e) => {
                                const newList = [...extraExpenses];
                                newList[index].startDate = e.target.value;
                                setExtraExpenses(newList);
                              }}
                              className="w-full text-[11px] bg-black/40 border border-white/10 rounded-lg px-2 py-1.5 text-white focus:border-amber-500/50 scheme-dark"
                            />
                          </div>
                          <div className="col-span-3 sm:col-span-3 space-y-1">
                            <span className="text-[9px] text-gray-500 font-bold uppercase block text-center">Parc. Pagas</span>
                            <input
                              type="number"
                              inputMode="numeric"
                              value={exp.parcelasPagas ?? ''}
                              onChange={(e) => {
                                const newList = [...extraExpenses];
                                newList[index].parcelasPagas = e.target.value === '' ? undefined : Number(e.target.value);
                                setExtraExpenses(newList);
                              }}
                              placeholder="Ex: 1"
                              className="w-full text-center text-xs bg-black/40 border border-white/10 rounded-lg py-1.5 px-1 text-white font-mono focus:border-amber-500/50"
                            />
                          </div>
                          <div className="col-span-3 sm:col-span-4 space-y-1">
                            <span className="text-[9px] text-gray-500 font-bold uppercase block text-center">Total Parc.</span>
                            <input
                              type="number"
                              inputMode="numeric"
                              value={exp.parcelasTotais ?? ''}
                              onChange={(e) => {
                                const newList = [...extraExpenses];
                                newList[index].parcelasTotais = e.target.value === '' ? undefined : Number(e.target.value);
                                setExtraExpenses(newList);
                              }}
                              placeholder="Ex: 12"
                              className="w-full text-center text-xs bg-black/40 border border-white/10 rounded-lg py-1.5 px-1 text-white font-mono focus:border-amber-500/50"
                            />
                          </div>
                          {exp.parcelasTotais && exp.parcelasTotais > 0 ? (
                            <div className="col-span-12 text-right">
                              <span className="text-[10px] text-amber-400/80 font-medium italic">
                                Faltam {Math.max(0, (exp.parcelasTotais || 0) - (exp.parcelasPagas || 0))} parcela(s)
                              </span>
                            </div>
                          ) : null}
                        </div>
                      </div>
                    ))}
                    
                    {/* Total Summary */}
                    <div className="pt-2 border-t border-white/5 flex justify-between items-center px-1">
                      <span className="text-[10px] text-gray-500 font-bold uppercase">Total Mensal:</span>
                      <span className="text-sm font-black font-mono text-amber-400">
                        R$ {extraExpenses.reduce((sum, exp) => sum + (exp.value || 0), 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                      </span>
                    </div>
                  </div>
                )}
              </div>

              {/* Locatário Responsável Card */}
              <div className="bg-white/[0.02] border border-white/10 rounded-xl p-3.5 space-y-3">
                <div className="flex items-center justify-between gap-2 border-b border-white/5 pb-2">
                  <div className="flex items-center gap-1.5">
                    <User className="w-4 h-4 text-blue-400" />
                    <span className="font-semibold text-gray-200 text-xs uppercase tracking-wider">Locatário Responsável</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setContactSearch('');
                      setShowContactPicker(true);
                    }}
                    className="px-2.5 py-1 bg-blue-600/20 hover:bg-blue-600/30 text-blue-300 border border-blue-500/30 rounded-lg text-[11px] font-bold flex items-center gap-1.5 transition-all cursor-pointer shadow-xs shrink-0"
                    title="Buscar contato na agenda interna ou agenda do celular"
                    id="btn-search-tenant-agenda"
                  >
                    <BookOpen className="w-3.5 h-3.5 text-blue-400" />
                    <span>Buscar na Agenda</span>
                  </button>
                </div>

                {contacts && contacts.length > 0 && (
                  <div className="space-y-1">
                    <label className="text-[10px] uppercase font-bold tracking-wider text-gray-400 flex items-center gap-1">
                      <Users className="w-3 h-3 text-blue-400" /> Seleção rápida da agenda salva
                    </label>
                    <select
                      onChange={(e) => {
                        const selected = contacts.find(c => c.id === e.target.value);
                        if (selected) {
                          handleSelectContactForTenant(selected);
                        }
                      }}
                      className="w-full bg-black/60 border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-hidden focus:border-blue-500/50 cursor-pointer"
                      defaultValue=""
                    >
                      <option value="" disabled>-- Selecionar contato da agenda salva --</option>
                      {contacts.map(c => (
                        <option key={c.id} value={c.id}>{c.name} ({c.region})</option>
                      ))}
                    </select>
                  </div>
                )}

                {contacts && contacts.length > 0 && (
                  <div className="p-3 bg-blue-950/20 border border-blue-500/20 rounded-xl space-y-2 mb-3">
                    <label className="text-[11px] font-bold text-blue-400 block uppercase tracking-wider flex items-center justify-between">
                      <span>🔗 Selecionar / Vincular Locatário Cadastrado</span>
                      <span className="text-[10px] text-gray-400 font-normal">({contacts.length} cadastrados)</span>
                    </label>
                    <select
                      onChange={(e) => {
                        const selectedId = e.target.value;
                        if (!selectedId) return;
                        const c = contacts.find(item => item.id === selectedId);
                        if (c) {
                          setDriver(c.name || '');
                          let p = c.phone || '';
                          if (p.startsWith('55')) p = p.substring(2);
                          setDriverPhone(p);
                          if (c.email) setTenantEmail(c.email);
                          if (c.cpfCnpj) setTenantCpfCnpj(c.cpfCnpj);
                          if (c.rg) setTenantRg(c.rg);
                          if (c.cnh) setTenantCnh(c.cnh);
                          if (c.address) setTenantAddress(c.address);
                          if (c.cnhExpiration) setDriverCnhExpiration(c.cnhExpiration);
                          if (c.birthDate) setDriverBirthDate(c.birthDate);
                          if (c.cnhPhotoUrl) {
                            setDriverCnhPhotoUrl(c.cnhPhotoUrl);
                            setDriverCnhFileName('CNH Cadastrada');
                          }
                          if (c.addressProofUrl) {
                            setDriverAddressProofUrl(c.addressProofUrl);
                            setDriverAddressFileName('Comprovante Cadastrado');
                          }
                        }
                      }}
                      className="w-full text-xs bg-black border border-blue-500/30 rounded-lg px-2.5 py-1.5 text-white font-medium focus:border-blue-400 cursor-pointer"
                    >
                      <option value="">-- Selecionar da Agenda de Locatários --</option>
                      {contacts.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} ({c.phone})
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center justify-between min-h-[20px]">
                      <label className="font-semibold text-gray-400 text-xs">Nome do Locatário</label>
                      <button
                        type="button"
                        onClick={async () => {
                          if (Capacitor.isNativePlatform()) {
                            try {
                              const perm = await Contacts.requestPermissions();
                              if (perm.contacts === 'granted') {
                                const res = await Contacts.getContacts({ projection: { name: true, phones: true, emails: true } });
                                if (res?.contacts?.[0]) {
                                  const c: any = res.contacts[0];
                                  const cName = c.name?.display || c.name?.given || '';
                                  const rawPhone = c.phones?.[0]?.number || c.phones?.[0] || '';
                                  const rawMail = c.emails?.[0]?.address || c.emails?.[0] || '';
                                  if (cName) setDriver(toTitleCase(cName));
                                  let clean = String(rawPhone).replace(/\D/g, '');
                                  if (clean.startsWith('55') && clean.length > 2) clean = clean.substring(2);
                                  if (clean) setDriverPhone(clean);
                                  if (rawMail) setTenantEmail(String(rawMail));
                                  return;
                                }
                              }
                            } catch (e) {}
                          }
                          if ('contacts' in navigator && 'select' in (navigator as any).contacts) {
                            try {
                              const sel = await (navigator as any).contacts.select(['name', 'tel', 'email'], { multiple: false });
                              if (sel?.[0]) {
                                const c = sel[0];
                                const cName = c.name?.[0] || '';
                                const cTel = c.tel?.[0] || '';
                                const cMail = c.email?.[0] || '';
                                if (cName) setDriver(toTitleCase(cName));
                                let clean = cTel.replace(/\D/g, '');
                                if (clean.startsWith('55') && clean.length > 2) clean = clean.substring(2);
                                if (clean) setDriverPhone(clean);
                                if (cMail) setTenantEmail(cMail);
                                return;
                              }
                            } catch (e) {}
                          }
                          setShowContactPickerModal(true);
                        }}
                        className="text-[10px] font-bold text-blue-400 hover:text-blue-300 flex items-center gap-1 bg-blue-500/10 px-2 py-0.5 rounded-lg border border-blue-500/20 cursor-pointer"
                        title="Buscar contato na agenda nativa do celular"
                      >
                        <Smartphone className="w-3 h-3" />
                        <span>Agenda Celular</span>
                      </button>
                    </div>
                    <input 
                      type="text" 
                      value={driver} 
                      onChange={e => setDriver(e.target.value)}
                      placeholder="Ex: Carlos Souza"
                      className="w-full h-10 text-xs bg-black/40 border border-white/10 rounded-xl px-3 py-2 text-white placeholder-gray-500 focus:outline-hidden focus:border-blue-500/50 focus:bg-[#1a1a1a]"
                      id="input-driver-name"
                    />
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between min-h-[20px]">
                      <label className="font-semibold text-gray-400 text-xs">Telefone do Locatário (WhatsApp)</label>
                      <span className="text-[10px] text-gray-500">Editável</span>
                    </div>
                    <input 
                      type="text" 
                      value={driverPhone} 
                      onChange={e => setDriverPhone(e.target.value)}
                      placeholder="Ex: 5511999991234"
                      className="w-full h-10 text-xs bg-black/40 border border-white/10 rounded-xl px-3 py-2 text-white placeholder-gray-500 focus:outline-hidden focus:border-blue-500/50 focus:bg-[#1a1a1a] font-mono"
                      id="input-driver-phone"
                    />
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-center justify-between min-h-[20px]">
                      <label className="font-semibold text-gray-400 text-xs">E-mail do Locatário</label>
                      <span className="text-[10px] text-gray-500">Editável</span>
                    </div>
                    <input 
                      type="email" 
                      value={tenantEmail} 
                      onChange={e => setTenantEmail(e.target.value)}
                      placeholder="Ex: carlos@email.com"
                      className="w-full h-10 text-xs bg-black/40 border border-white/10 rounded-xl px-3 py-2 text-white placeholder-gray-500 focus:outline-hidden focus:border-blue-500/50 focus:bg-[#1a1a1a]"
                      id="input-driver-email"
                    />
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-center justify-between min-h-[20px]">
                      <label className="font-semibold text-gray-400 text-xs">CPF / CNPJ do Locatário</label>
                    </div>
                    <input 
                      type="text" 
                      value={tenantCpfCnpj} 
                      onChange={e => setTenantCpfCnpj(e.target.value)}
                      placeholder="Ex: 000.000.000-00"
                      className="w-full h-10 text-xs bg-black/40 border border-white/10 rounded-xl px-3 py-2 text-white placeholder-gray-500 focus:outline-hidden focus:border-blue-500/50 focus:bg-[#1a1a1a] font-mono"
                    />
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-center justify-between min-h-[20px]">
                      <label className="font-semibold text-gray-400 text-xs">RG do Locatário</label>
                    </div>
                    <input 
                      type="text" 
                      value={tenantRg} 
                      onChange={e => setTenantRg(e.target.value)}
                      placeholder="Ex: 00.000.000-0"
                      className="w-full h-10 text-xs bg-black/40 border border-white/10 rounded-xl px-3 py-2 text-white placeholder-gray-500 focus:outline-hidden focus:border-blue-500/50 focus:bg-[#1a1a1a] font-mono"
                    />
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-center justify-between min-h-[20px]">
                      <label className="font-semibold text-gray-400 text-xs">Nº da CNH</label>
                    </div>
                    <input 
                      type="text" 
                      value={tenantCnh} 
                      onChange={e => setTenantCnh(e.target.value)}
                      placeholder="Ex: 00000000000"
                      className="w-full h-10 text-xs bg-black/40 border border-white/10 rounded-xl px-3 py-2 text-white placeholder-gray-500 focus:outline-hidden focus:border-blue-500/50 focus:bg-[#1a1a1a] font-mono"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="font-semibold text-gray-400 text-xs">Endereço Completo do Locatário</label>
                  <input 
                    type="text" 
                    value={tenantAddress} 
                    onChange={e => setTenantAddress(e.target.value)}
                    placeholder="Ex: Rua Exemplo, 123 - Bairro, Cidade/UF"
                    className="w-full h-10 text-xs bg-black/40 border border-white/10 rounded-xl px-3 py-2 text-white placeholder-gray-500 focus:outline-hidden focus:border-blue-500/50 focus:bg-[#1a1a1a]"
                  />
                </div>

                <div className="space-y-3 pt-1">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="font-semibold text-gray-400 text-xs flex items-center gap-1.5 min-h-[20px]">
                        <Calendar className="w-3.5 h-3.5 text-pink-400" /> Data de Nascimento
                      </label>
                      <input
                        type="date"
                        value={driverBirthDate}
                        onChange={e => setDriverBirthDate(e.target.value)}
                        className="w-full h-10 text-xs bg-black/40 border border-white/10 rounded-xl px-3 py-2 text-white focus:outline-hidden focus:border-pink-500/50 focus:bg-[#1a1a1a] scheme-dark"
                        id="input-driver-birthdate"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="font-semibold text-gray-400 text-xs flex items-center gap-1.5 min-h-[20px]">
                        <Calendar className="w-3.5 h-3.5 text-blue-400" /> Vencimento da CNH
                      </label>
                      <input 
                        type="date" 
                        value={driverCnhExpiration} 
                        onChange={e => setDriverCnhExpiration(e.target.value)}
                        className="w-full h-10 text-xs bg-black/40 border border-white/10 rounded-xl px-3 py-2 text-white focus:outline-hidden focus:border-blue-500/50 focus:bg-[#1a1a1a] scheme-dark"
                      />
                    </div>
                  </div>

                  {/* Upload de Foto / PDF da CNH, Comprovante de Endereço e Múltiplos Documentos */}
                  <div className="space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {/* Upload CNH */}
                      <div className="space-y-1.5">
                        <label className="font-semibold text-gray-400 text-xs flex items-center gap-1.5">
                          <Camera className="w-3.5 h-3.5 text-blue-400" /> Foto / Arquivo da CNH
                        </label>
                        <input
                          ref={cnhFileInputRef}
                          type="file"
                          multiple
                          accept="image/*,application/pdf"
                          className="hidden"
                          onChange={async (e) => {
                            const files = Array.from(e.target.files || []);
                            if (files.length === 0) return;
                            const firstFile = files[0];
                            setDriverCnhFileName(firstFile.name);
                            if (firstFile.type.startsWith('image/')) {
                              const reader = new FileReader();
                              reader.onload = (ev) => {
                                const img = new Image();
                                img.onload = () => {
                                  const canvas = document.createElement('canvas');
                                  let w = img.width;
                                  let h = img.height;
                                  const maxD = 900;
                                  if (w > maxD || h > maxD) {
                                    if (w > h) { h = Math.round((h * maxD) / w); w = maxD; }
                                    else { w = Math.round((w * maxD) / h); h = maxD; }
                                  }
                                  canvas.width = w;
                                  canvas.height = h;
                                  const ctx = canvas.getContext('2d');
                                  if (ctx) {
                                    ctx.drawImage(img, 0, 0, w, h);
                                    setDriverCnhPhotoUrl(canvas.toDataURL('image/jpeg', 0.7));
                                  }
                                };
                                img.src = ev.target?.result as string;
                              };
                              reader.readAsDataURL(firstFile);
                            } else {
                              const reader = new FileReader();
                              reader.onload = (ev) => {
                                if (ev.target?.result) setDriverCnhPhotoUrl(ev.target.result as string);
                              };
                              reader.readAsDataURL(firstFile);
                            }

                            // If user selected multiple files, process remaining files as extra attached documents
                            if (files.length > 1) {
                              setIsProcessingDocs(true);
                              const extraFiles = files.slice(1);
                              const processedList = await Promise.all(
                                extraFiles.map((f) => processUploadedFileAsync(f, 'CNH / Motorista'))
                              );
                              setAttachedDocs((prev) => [...processedList, ...prev]);
                              setIsProcessingDocs(false);
                            }
                            e.target.value = '';
                          }}
                        />
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => cnhFileInputRef.current?.click()}
                            className={`flex-1 py-2.5 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                              driverCnhPhotoUrl
                                ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/25'
                                : 'bg-blue-500/10 border-blue-500/30 text-blue-300 hover:bg-blue-500/20'
                            }`}
                          >
                            <Upload className="w-4 h-4 shrink-0" />
                            <span className="truncate">
                              {driverCnhPhotoUrl ? (driverCnhFileName || 'Alterar CNH') : 'Enviar Foto / PDF da CNH'}
                            </span>
                          </button>
                          {driverCnhPhotoUrl && (
                            <button
                              type="button"
                              onClick={() => {
                                if (window.confirm('Deseja remover o arquivo da CNH?')) {
                                  setDriverCnhPhotoUrl('');
                                  setDriverCnhFileName('');
                                }
                              }}
                              className="p-2.5 bg-rose-500/15 hover:bg-rose-500/25 text-rose-400 border border-rose-500/30 rounded-xl transition-colors cursor-pointer shrink-0"
                              title="Remover arquivo da CNH"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                        {driverCnhPhotoUrl && driverCnhPhotoUrl.startsWith('data:image') && (
                          <div className="mt-1 rounded-xl overflow-hidden border border-emerald-500/30 h-20 bg-black/40 flex items-center justify-center">
                            <img src={driverCnhPhotoUrl} alt="CNH Preview" className="h-full w-full object-cover" />
                          </div>
                        )}
                      </div>

                      {/* Upload Comprovante de Endereço */}
                      <div className="space-y-1.5">
                        <label className="font-semibold text-gray-400 text-xs flex items-center gap-1.5">
                          <Upload className="w-3.5 h-3.5 text-emerald-400" /> Comprovante de Endereço
                        </label>
                        <input
                          ref={addressFileInputRef}
                          type="file"
                          multiple
                          accept="image/*,application/pdf"
                          className="hidden"
                          onChange={async (e) => {
                            const files = Array.from(e.target.files || []);
                            if (files.length === 0) return;
                            const firstFile = files[0];
                            setDriverAddressFileName(firstFile.name);
                            if (firstFile.type.startsWith('image/')) {
                              const reader = new FileReader();
                              reader.onload = (ev) => {
                                const img = new Image();
                                img.onload = () => {
                                  const canvas = document.createElement('canvas');
                                  let w = img.width;
                                  let h = img.height;
                                  const maxD = 900;
                                  if (w > maxD || h > maxD) {
                                    if (w > h) { h = Math.round((h * maxD) / w); w = maxD; }
                                    else { w = Math.round((w * maxD) / h); h = maxD; }
                                  }
                                  canvas.width = w;
                                  canvas.height = h;
                                  const ctx = canvas.getContext('2d');
                                  if (ctx) {
                                    ctx.drawImage(img, 0, 0, w, h);
                                    setDriverAddressProofUrl(canvas.toDataURL('image/jpeg', 0.7));
                                  }
                                };
                                img.src = ev.target?.result as string;
                              };
                              reader.readAsDataURL(firstFile);
                            } else {
                              const reader = new FileReader();
                              reader.onload = (ev) => {
                                if (ev.target?.result) setDriverAddressProofUrl(ev.target.result as string);
                              };
                              reader.readAsDataURL(firstFile);
                            }

                            // If user selected multiple files, process remaining files as extra attached documents
                            if (files.length > 1) {
                              setIsProcessingDocs(true);
                              const extraFiles = files.slice(1);
                              const processedList = await Promise.all(
                                extraFiles.map((f) => processUploadedFileAsync(f, 'Comprovante de Endereço'))
                              );
                              setAttachedDocs((prev) => [...processedList, ...prev]);
                              setIsProcessingDocs(false);
                            }
                            e.target.value = '';
                          }}
                        />
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => addressFileInputRef.current?.click()}
                            className={`flex-1 py-2.5 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                              driverAddressProofUrl
                                ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/25'
                                : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300 hover:bg-emerald-500/20'
                            }`}
                          >
                            <Upload className="w-4 h-4 shrink-0" />
                            <span className="truncate">
                              {driverAddressProofUrl ? (driverAddressFileName || 'Alterar Endereço') : 'Enviar Comprov. Endereço'}
                            </span>
                          </button>
                          {driverAddressProofUrl && (
                            <button
                              type="button"
                              onClick={() => {
                                if (window.confirm('Deseja remover o comprovante de endereço?')) {
                                  setDriverAddressProofUrl('');
                                  setDriverAddressFileName('');
                                }
                              }}
                              className="p-2.5 bg-rose-500/15 hover:bg-rose-500/25 text-rose-400 border border-rose-500/30 rounded-xl transition-colors cursor-pointer shrink-0"
                              title="Remover comprovante de endereço"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                        {driverAddressProofUrl && driverAddressProofUrl.startsWith('data:image') && (
                          <div className="mt-1 rounded-xl overflow-hidden border border-emerald-500/30 h-20 bg-black/40 flex items-center justify-center">
                            <img src={driverAddressProofUrl} alt="Comprovante de Endereço Preview" className="h-full w-full object-cover" />
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Múltiplos Documentos Extras (CRLV, Contratos, Antecedentes, Comprovantes, etc.) */}
                    <div className="pt-2 border-t border-white/10 space-y-2">
                      <div className="flex items-center justify-between">
                        <label className="font-semibold text-gray-300 text-xs flex items-center gap-1.5">
                          <Layers className="w-3.5 h-3.5 text-blue-400" /> Outros Documentos & Arquivos ({attachedDocs.length})
                        </label>
                        <span className="text-[10px] text-gray-400">CRLV, Contratos, RG, Antecedentes, etc.</span>
                      </div>

                      <input
                        ref={extraDocsFileInputRef}
                        type="file"
                        multiple
                        accept="image/*,application/pdf,.doc,.docx"
                        className="hidden"
                        onChange={async (e) => {
                          const files = Array.from(e.target.files || []);
                          if (files.length === 0) return;
                          setIsProcessingDocs(true);
                          try {
                            const newDocs = await Promise.all(
                              files.map((file) => processUploadedFileAsync(file, 'Documento Extra'))
                            );
                            setAttachedDocs((prev) => [...newDocs, ...prev]);
                          } catch (err) {
                            console.error('Erro ao processar documentos:', err);
                          } finally {
                            setIsProcessingDocs(false);
                            e.target.value = '';
                          }
                        }}
                      />

                      <button
                        type="button"
                        onClick={() => extraDocsFileInputRef.current?.click()}
                        disabled={isProcessingDocs}
                        className="w-full py-2.5 px-3 rounded-xl border border-dashed border-blue-500/40 bg-blue-500/10 hover:bg-blue-500/20 text-blue-300 font-bold text-xs flex items-center justify-center gap-2 transition-all cursor-pointer"
                      >
                        {isProcessingDocs ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin text-blue-400" />
                            <span>Processando arquivos anexados...</span>
                          </>
                        ) : (
                          <>
                            <FilePlus className="w-4 h-4 text-blue-400" />
                            <span>+ Anexar Mais Documentos (Permite Vários de uma vez)</span>
                          </>
                        )}
                      </button>

                      {/* Lista de Documentos Anexados */}
                      {attachedDocs.length > 0 && (
                        <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                          {attachedDocs.map((docItem, idx) => (
                            <div
                              key={docItem.id || `doc-idx-${idx}`}
                              className="p-2 bg-black/40 border border-white/10 hover:border-white/20 rounded-xl flex items-center justify-between gap-2 text-xs transition-all"
                            >
                              <div className="flex items-center gap-2 min-w-0 flex-1">
                                {docItem.contentUrl && docItem.contentUrl.startsWith('data:image') ? (
                                  <img
                                    src={docItem.contentUrl}
                                    alt={docItem.name}
                                    className="w-8 h-8 rounded-lg object-cover border border-white/10 shrink-0 cursor-pointer"
                                    onClick={() => setPreviewModalDoc(docItem)}
                                  />
                                ) : (
                                  <div
                                    className="w-8 h-8 rounded-lg bg-red-500/20 text-red-400 border border-red-500/30 flex items-center justify-center shrink-0 cursor-pointer"
                                    onClick={() => setPreviewModalDoc(docItem)}
                                  >
                                    <FileText className="w-4 h-4" />
                                  </div>
                                )}
                                <div className="min-w-0 flex-1">
                                  <p className="text-white font-medium truncate text-[11px]">{docItem.name}</p>
                                  <div className="flex items-center gap-1.5 text-[9px] text-gray-400">
                                    <span className="px-1.5 py-0.2 bg-white/10 rounded-md font-mono text-gray-300">
                                      {docItem.category || 'Geral'}
                                    </span>
                                    <span>•</span>
                                    <span>{docItem.fileSize || 'Arquivo'}</span>
                                  </div>
                                </div>
                              </div>

                              <div className="flex items-center gap-1 shrink-0">
                                {docItem.contentUrl && (
                                  <button
                                    type="button"
                                    onClick={() => setPreviewModalDoc(docItem)}
                                    className="p-1.5 text-gray-400 hover:text-white bg-white/5 hover:bg-white/10 rounded-lg transition-colors cursor-pointer"
                                    title="Visualizar documento"
                                  >
                                    <Eye className="w-3.5 h-3.5" />
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (window.confirm('Deseja remover este documento?')) {
                                      setAttachedDocs((prev) => prev.filter((_, i) => i !== idx));
                                    }
                                  }}
                                  className="p-1.5 text-rose-400 hover:text-rose-300 bg-rose-500/10 hover:bg-rose-500/20 rounded-lg transition-colors cursor-pointer"
                                  title="Remover este documento"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {(driver || driverPhone) ? (
                  <p className="text-[11px] text-emerald-400/90 flex items-center gap-1.5 pt-0.5">
                    <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    <span>Dados do locatário preenchidos. Você pode editar qualquer caractere livremente.</span>
                  </p>
                ) : (
                  <p className="text-[10px] text-gray-500">
                    Você pode buscar o contato na agenda ou digitar diretamente nos campos acima.
                  </p>
                )}
              </div>

              {/* Caução fields */}
              <div className="bg-emerald-950/10 border border-emerald-500/10 p-3 rounded-xl space-y-3">
                <h4 className="text-[10px] uppercase font-bold tracking-wider text-emerald-400">Caução de Garantia</h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <div className="flex justify-between items-center min-h-[20px]">
                      <label className="font-semibold text-gray-400 text-xs">Caução Pago Inicial (R$)</label>
                      {(() => {
                        const totalPaidPromises = (promisePayments || [])
                          .filter(p => p.isPaid)
                          .reduce((acc, p) => acc + (p.amount || 0), 0);
                        if (totalPaidPromises > 0) {
                          return (
                            <span className="text-[9px] text-emerald-400 font-bold bg-emerald-500/10 px-1.5 py-0.5 rounded border border-emerald-500/20">
                              Total: R$ {((caucaoValor || 0) + totalPaidPromises).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            </span>
                          );
                        }
                        return <span className="text-[9px] text-emerald-400/80 font-normal">(Garantia)</span>;
                      })()}
                    </div>
                    <CurrencyInput 
                      value={caucaoValor} 
                      onChange={setCaucaoValor}
                      placeholder="0,00"
                      className="w-full h-10 text-xs bg-black/40 border border-white/10 rounded-xl px-3 py-2 text-white focus:outline-hidden focus:border-emerald-500/50 font-mono"
                    />
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-center min-h-[20px]">
                      <label className="font-semibold text-gray-400 text-xs">Data do Caução</label>
                    </div>
                    <input 
                      type="date" 
                      value={caucaoData} 
                      onChange={e => setCaucaoData(e.target.value)}
                      className="w-full h-10 text-xs bg-black/40 border border-white/10 rounded-xl px-3 py-2 text-white focus:outline-hidden focus:border-emerald-500/50 font-mono scheme-dark"
                    />
                  </div>
                </div>
                <div className="space-y-1">
                  <label className="font-semibold text-gray-400 text-[11px]">Observações do Caução</label>
                  <textarea 
                    value={caucaoObservacoes} 
                    onChange={e => setCaucaoObservacoes(e.target.value)}
                    placeholder="Ex: Caução recebido via PIX, retido sob contrato..."
                    className="w-full text-xs bg-black/40 border border-white/10 rounded-xl px-3 py-2 text-white focus:outline-hidden focus:border-emerald-500/50 h-20 resize-none font-sans"
                  />
                </div>

                {/* Promessas de Pagamento do Caução */}
                <div className="bg-black/30 border border-white/5 p-3 rounded-xl space-y-2 mt-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-gray-300">Promessas de Pagamento (Caução)</span>
                    <div className="flex items-center gap-1.5">
                      {promisePayments.some(p => p.isPaid) && (
                        <button
                          type="button"
                          onClick={() => setShowLogPromiseHistory(!showLogPromiseHistory)}
                          className="text-[9px] text-emerald-300 hover:text-white bg-emerald-500/10 hover:bg-emerald-500/20 px-2 py-0.5 rounded border border-emerald-500/20 transition-colors cursor-pointer flex items-center gap-1"
                        >
                          <History className="w-3 h-3 text-emerald-400" />
                          <span>{showLogPromiseHistory ? 'Ocultar Histórico' : 'Histórico de Pagos'}</span>
                        </button>
                      )}
                      {promisePayments.length > 0 && (
                        <span className="text-[9px] text-emerald-400 bg-emerald-500/10 px-1.5 py-0.5 rounded border border-emerald-500/20 font-mono">
                          {promisePayments.filter(p => p.isPaid).length}/{promisePayments.length} pagas
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Histórico Consolidado de Pagamentos */}
                  {showLogPromiseHistory && (
                    <div className="p-2.5 bg-emerald-950/20 border border-emerald-500/20 rounded-xl space-y-1.5 mb-2 animate-in slide-in-from-top-1 duration-150">
                      <div className="flex items-center justify-between text-[11px] font-bold text-emerald-300 border-b border-emerald-500/20 pb-1">
                        <span className="flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                          <span>Histórico de Pagamentos Recebidos</span>
                        </span>
                        <span className="font-mono text-xs">
                          R$ {promisePayments.filter(p => p.isPaid).reduce((acc, p) => acc + (p.amount || 0), 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                        </span>
                      </div>
                      <div className="space-y-1 max-h-36 overflow-y-auto scrollbar-thin">
                        {promisePayments.filter(p => p.isPaid).map((p, idx) => (
                          <div key={p.id || idx} className="flex justify-between items-center text-[10px] text-gray-300 bg-black/40 px-2 py-1 rounded border border-white/5">
                            <div>
                              <span className="font-bold text-white">Parcela {idx + 1}:</span> R$ {(p.amount || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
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

                  {promisePayments.length === 0 && !showAddCaucaoPromise && !showBatchCaucaoPromise && (
                    <p className="text-[10px] text-gray-500 italic py-1">Nenhuma promessa cadastrada.</p>
                  )}

                  <div className="space-y-1.5">
                    {promisePayments.map((p) => {
                      const dateParts = (p.date || '').split('-');
                      const formattedDate = dateParts.length === 3 
                        ? `${dateParts[2]}/${dateParts[1]}/${dateParts[0]}`
                        : p.date;

                      return (
                        <div key={p.id} className="flex flex-col gap-1 text-xs bg-white/[0.03] p-2 rounded-lg border border-white/5">
                          <div className="flex justify-between items-center">
                            <div className="flex flex-col min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className={`font-mono text-xs ${p.isPaid ? 'line-through text-gray-500' : 'text-gray-200 font-bold'}`}>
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
                              <button
                                type="button"
                                onClick={() => {
                                  if (!p.isPaid) {
                                    setPromiseConfirmTarget({
                                      id: p.id,
                                      amount: p.amount || 0,
                                      label: `Parcela (${formattedDate})`,
                                    });
                                    return;
                                  }
                                  setPromisePayments(prev => prev.map(item => item.id === p.id ? { 
                                    ...item, 
                                    isPaid: false,
                                    paidAt: undefined,
                                    paidDate: undefined
                                  } : item));
                                }}
                                className={`text-[9px] px-2 py-0.5 rounded font-bold cursor-pointer transition-colors ${
                                  p.isPaid
                                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                                    : 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                                }`}
                              >
                                {p.isPaid ? '✓ Pago' : 'Pendente'}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setPromisePayments(prev => prev.filter(item => item.id !== p.id));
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
                  </div>

                  {/* Formulário Individual */}
                  {showAddCaucaoPromise && (
                    <div className="p-3 bg-neutral-900 rounded-lg border border-blue-500/30 space-y-2 mt-2 animate-in slide-in-from-top-1 duration-150">
                      <span className="text-[10px] font-bold text-blue-400 block">+ Nova Promessa Individual</span>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="text-[9px] text-gray-400 block mb-0.5">Data Prevista</label>
                          <input
                            type="date"
                            value={newCaucaoPromiseDate}
                            onChange={(e) => setNewCaucaoPromiseDate(e.target.value)}
                            className="w-full text-xs bg-black border border-white/10 rounded-md px-2 py-1 text-white focus:outline-hidden font-mono"
                          />
                        </div>
                        <div>
                          <label className="text-[9px] text-gray-400 block mb-0.5">Valor da Promessa (R$)</label>
                          <CurrencyInput
                            value={newCaucaoPromiseAmount}
                            onChange={setNewCaucaoPromiseAmount}
                            placeholder="0,00"
                            className="w-full text-xs bg-black border border-white/10 rounded-md px-2 py-1 text-white focus:outline-hidden font-mono"
                            autoFocus
                          />
                        </div>
                      </div>
                      <div className="flex justify-end gap-1.5 text-[10px] pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            setShowAddCaucaoPromise(false);
                            setNewCaucaoPromiseAmount(0);
                          }}
                          className="px-2.5 py-1 text-gray-400 hover:text-white cursor-pointer"
                        >
                          Cancelar
                        </button>
                        <button
                          type="button"
                          disabled={!newCaucaoPromiseAmount || newCaucaoPromiseAmount <= 0}
                          onClick={() => {
                            if (newCaucaoPromiseAmount > 0) {
                              const dateToUse = newCaucaoPromiseDate || getTodayStr();
                              setPromisePayments(prev => [
                                ...prev,
                                {
                                  id: `prom-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
                                  date: dateToUse,
                                  amount: Number(newCaucaoPromiseAmount),
                                  isPaid: false
                                }
                              ]);
                              setShowAddCaucaoPromise(false);
                              setNewCaucaoPromiseAmount(0);
                            }
                          }}
                          className={`px-3 py-1 rounded font-bold transition-all ${
                            newCaucaoPromiseAmount > 0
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
                  {showBatchCaucaoPromise && (
                    <div className="p-3 bg-neutral-900 rounded-xl border border-indigo-500/40 space-y-3 mt-2 animate-in slide-in-from-top-1 duration-150 shadow-xl">
                      <div className="flex items-center justify-between border-b border-indigo-500/20 pb-2">
                        <div className="flex items-center gap-1.5 text-indigo-300 font-bold text-xs">
                          <Layers className="w-4 h-4 text-indigo-400" />
                          <span>Salvar Múltiplas Promessas de Uma Vez</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setShowBatchCaucaoPromise(false)}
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
                            value={batchCaucaoCount}
                            onChange={(e) => {
                              const val = e.target.value;
                              setBatchCaucaoCount(val === '' ? '' : Math.max(1, Math.min(52, parseInt(val) || 1)));
                            }}
                            className="w-full bg-black border border-white/10 rounded px-2 py-1 text-white font-mono"
                          />
                        </div>

                        <div>
                          <label className="text-gray-400 block mb-0.5">Valor Parcela (R$)</label>
                          <CurrencyInput
                            value={batchCaucaoAmount}
                            onChange={setBatchCaucaoAmount}
                            placeholder="0,00"
                            className="w-full bg-black border border-white/10 rounded px-2 py-1 text-white font-mono"
                          />
                        </div>

                        <div>
                          <label className="text-gray-400 block mb-0.5">Frequência</label>
                          <select
                            value={batchCaucaoFrequency}
                            onChange={(e) => setBatchCaucaoFrequency(e.target.value as any)}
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
                            value={batchCaucaoStartDate}
                            onChange={(e) => setBatchCaucaoStartDate(e.target.value)}
                            className="w-full bg-black border border-white/10 rounded px-2 py-1 text-white font-mono"
                          />
                        </div>

                        <div className="col-span-2 sm:col-span-4 pt-1 flex justify-end">
                          <button
                            type="button"
                            onClick={handleGenerateBatchCaucaoItems}
                            className="px-3 py-1 bg-indigo-600 hover:bg-indigo-500 text-white rounded font-bold text-xs flex items-center gap-1 cursor-pointer transition-all shadow-sm"
                          >
                            <Sparkles className="w-3.5 h-3.5" />
                            <span>Gerar {batchCaucaoCount || 1} Parcelas na Lista</span>
                          </button>
                        </div>
                      </div>

                      {/* Tabela de Parcelas a Salvar */}
                      {batchCaucaoItems.length > 0 && (
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between text-[11px] text-gray-300 font-bold px-1">
                            <span>Prévia das Promessas ({batchCaucaoItems.length} parcelas)</span>
                            <span className="text-emerald-400 font-mono">
                              Total: R$ {batchCaucaoItems.reduce((acc, it) => acc + (it.amount || 0), 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                            </span>
                          </div>

                          <div className="max-h-48 overflow-y-auto space-y-1.5 border border-white/10 rounded-lg p-2 bg-black/50 scrollbar-thin">
                            {batchCaucaoItems.map((item, index) => (
                              <div key={item.id} className="flex items-center gap-2 text-xs bg-white/[0.02] p-1.5 rounded border border-white/5">
                                <span className="text-[10px] text-gray-400 font-mono w-6 text-center">#{index + 1}</span>
                                <input
                                  type="date"
                                  value={item.date}
                                  onChange={(e) => {
                                    const next = [...batchCaucaoItems];
                                    next[index].date = e.target.value;
                                    setBatchCaucaoItems(next);
                                  }}
                                  className="bg-black border border-white/10 rounded px-2 py-0.5 text-white font-mono text-[11px]"
                                />
                                <div className="flex-1">
                                  <CurrencyInput
                                    value={item.amount}
                                    onChange={(val) => {
                                      const next = [...batchCaucaoItems];
                                      next[index].amount = Number(val) || 0;
                                      setBatchCaucaoItems(next);
                                    }}
                                    placeholder="0,00"
                                    className="w-full bg-black border border-white/10 rounded px-2 py-0.5 text-white font-mono text-[11px]"
                                  />
                                </div>
                                <button
                                  type="button"
                                  onClick={() => setBatchCaucaoItems(batchCaucaoItems.filter((_, idx) => idx !== index))}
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
                                const lastDate = batchCaucaoItems.length > 0 ? batchCaucaoItems[batchCaucaoItems.length - 1].date : batchCaucaoStartDate;
                                const d = new Date(lastDate + 'T12:00:00');
                                const nextDate = new Date(d.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
                                setBatchCaucaoItems([...batchCaucaoItems, {
                                  id: `batch-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
                                  date: nextDate,
                                  amount: Number(batchCaucaoAmount) || 0
                                }]);
                              }}
                              className="text-[10px] text-blue-400 hover:text-blue-300 font-semibold cursor-pointer"
                            >
                              + Adicionar Linha Avulsa
                            </button>

                            <div className="flex gap-2">
                              <button
                                type="button"
                                onClick={() => setBatchCaucaoItems([])}
                                className="px-2.5 py-1 text-gray-400 hover:text-white text-[10px] cursor-pointer"
                              >
                                Limpar Lista
                              </button>
                              <button
                                type="button"
                                onClick={handleSaveBatchCaucaoPromises}
                                className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-bold cursor-pointer transition-all shadow-md flex items-center gap-1.5"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>Salvar Todas ({batchCaucaoItems.length} Promessas)</span>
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
                        if (!showAddCaucaoPromise) {
                          setNewCaucaoPromiseDate(getTodayStr());
                          setNewCaucaoPromiseAmount(0);
                          setShowBatchCaucaoPromise(false);
                        }
                        setShowAddCaucaoPromise(!showAddCaucaoPromise);
                      }}
                      className="text-xs text-blue-400 border border-blue-400/30 rounded py-1.5 hover:bg-blue-400/10 cursor-pointer font-medium transition-colors text-center"
                    >
                      {showAddCaucaoPromise ? 'Fechar Formulário' : '+ 1 Promessa'}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        if (!showBatchCaucaoPromise) {
                          setShowAddCaucaoPromise(false);
                          if (batchCaucaoItems.length === 0) {
                            handleGenerateBatchCaucaoItems();
                          }
                        }
                        setShowBatchCaucaoPromise(!showBatchCaucaoPromise);
                      }}
                      className="text-xs text-indigo-400 border border-indigo-400/30 bg-indigo-500/10 rounded py-1.5 hover:bg-indigo-500/20 cursor-pointer font-semibold transition-colors flex items-center justify-center gap-1.5 text-center shadow-xs"
                    >
                      <Layers className="w-3.5 h-3.5" />
                      <span>{showBatchCaucaoPromise ? 'Fechar Lote' : '⚡ Salvar Múltiplas'}</span>
                    </button>
                  </div>
                </div>
              </div>

              <div className="space-y-1">
                <label className="font-semibold text-gray-400">Data Limite para Próxima Vistoria (Prazo Final)</label>
                <input 
                  type="date" 
                  value={nextVistoriaDate} 
                  onChange={e => setNextVistoriaDate(e.target.value)}
                  className="w-full h-10 text-xs bg-white/[0.03] border border-white/10 rounded-xl px-3 py-2 text-white focus:outline-hidden focus:border-blue-500/50 focus:bg-[#1a1a1a] font-mono scheme-dark"
                />
              </div>

              {/* Vencimento do Seguro do Veículo */}
              <div className="bg-blue-950/25 border border-blue-500/20 p-3.5 rounded-xl space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Shield className="w-4 h-4 text-blue-400" />
                    <label className="font-bold text-blue-300 text-xs uppercase tracking-wider">
                      Data de Vencimento do Seguro
                    </label>
                  </div>
                  <span className="text-[10px] font-bold bg-blue-500/20 text-blue-300 border border-blue-500/30 px-2 py-0.5 rounded-full flex items-center gap-1">
                    <Bell className="w-3 h-3 text-blue-400" />
                    Alerta automático 15 dias antes
                  </span>
                </div>
                <input 
                  type="date" 
                  value={insuranceExpirationDate} 
                  onChange={e => setInsuranceExpirationDate(e.target.value)}
                  className="w-full h-10 text-xs bg-black/40 border border-white/10 rounded-xl px-3 py-2 text-white focus:outline-hidden focus:border-blue-500/50 font-mono scheme-dark"
                />
                {insuranceExpirationDate && (
                  <div className="pt-1 text-[11px] font-mono">
                    {(() => {
                      const expMs = new Date(insuranceExpirationDate + 'T12:00:00').getTime();
                      const nowMs = new Date().setHours(12, 0, 0, 0);
                      const diffDays = Math.round((expMs - nowMs) / (1000 * 60 * 60 * 24));
                      if (diffDays < 0) {
                        return <span className="text-rose-400 font-bold flex items-center gap-1">🚨 Seguro vencido há {Math.abs(diffDays)} dia(s)!</span>;
                      } else if (diffDays === 0) {
                        return <span className="text-amber-400 font-bold flex items-center gap-1">⚠️ Seguro vence hoje!</span>;
                      } else if (diffDays <= 15) {
                        return <span className="text-amber-300 font-bold flex items-center gap-1">⚠️ Vence em {diffDays} dias (Alerta de 15 dias ativo).</span>;
                      } else {
                        return <span className="text-emerald-400 flex items-center gap-1">✅ Vence em {diffDays} dias ({formatDateBR(insuranceExpirationDate)}).</span>;
                      }
                    })()}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ----------------- FUEL FORM ----------------- */}
          {formType === 'fuel' && (
            <div className="space-y-4 text-white text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <div className="flex items-center min-h-[20px]">
                    <label className="font-semibold text-gray-400">Data do Abastecimento</label>
                  </div>
                  <input 
                    type="date" 
                    value={fuelDate} 
                    onChange={e => setFuelDate(e.target.value)}
                    className="w-full h-10 text-xs bg-white/[0.03] border border-white/10 rounded-xl px-3 py-2 text-white focus:outline-hidden focus:border-blue-500/50 focus:bg-[#1a1a1a] scheme-dark"
                  />
                </div>
                <div className="space-y-1">
                  <div className="flex items-center min-h-[20px]">
                    <label className="font-semibold text-gray-400">Quilometragem (Odômetro)</label>
                  </div>
                  <input 
                    type="number" 
                    inputMode="numeric"
                    value={fuelKm} 
                    onChange={e => setFuelKm(Number(e.target.value))}
                    className="w-full h-10 text-xs bg-white/[0.03] border border-white/10 rounded-xl px-3 py-2 text-white focus:outline-hidden focus:border-blue-500/50 focus:bg-[#1a1a1a] font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="font-semibold text-gray-400">Litros Abastecidos</label>
                  <input 
                    type="number" 
                    inputMode="decimal"
                    step="0.01"
                    value={fuelLiters || ''} 
                    onChange={e => updateFuelTotal(Number(e.target.value), fuelPricePerLiter)}
                    placeholder="0,00"
                    className="w-full h-10 text-xs bg-white/[0.03] border border-white/10 rounded-xl px-3 py-2 text-white focus:outline-hidden focus:border-blue-500/50 focus:bg-[#1a1a1a] font-mono"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-semibold text-gray-400">Preço p/ Litro (R$)</label>
                  <CurrencyInput 
                    value={fuelPricePerLiter} 
                    onChange={val => updateFuelTotal(fuelLiters, val)}
                    placeholder="0,00"
                    className="w-full h-10 text-xs bg-white/[0.03] border border-white/10 rounded-xl px-3 py-2 text-white focus:outline-hidden focus:border-blue-500/50 focus:bg-[#1a1a1a] font-mono"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-semibold text-gray-400">Custo Total</label>
                  <CurrencyInput 
                    value={fuelTotalCost} 
                    onChange={setFuelTotalCost}
                    placeholder="0,00"
                    className="w-full h-10 text-xs bg-white/[0.01] border border-white/5 rounded-xl px-3 py-2 text-gray-400 font-mono font-bold"
                    disabled
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="font-semibold text-gray-400">Tipo de Combustível</label>
                  <select
                    value={fuelType}
                    onChange={(e) => setFuelType(e.target.value as FuelLog['fuelType'])}
                    className="w-full h-10 text-xs bg-white/[0.03] border border-white/10 rounded-xl px-3 py-2 text-white focus:outline-hidden focus:border-blue-500/50 focus:bg-[#1a1a1a]"
                  >
                    <option value="Gasolina" className="bg-[#111111] text-white">Gasolina</option>
                    <option value="Etanol" className="bg-[#111111] text-white">Etanol</option>
                    <option value="Diesel" className="bg-[#111111] text-white">Diesel</option>
                    <option value="Flex" className="bg-[#111111] text-white">Flex</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="font-semibold text-gray-400">Nome do Posto (Opcional)</label>
                  <input 
                    type="text" 
                    value={fuelStation} 
                    onChange={e => setFuelStation(e.target.value ? e.target.value.charAt(0).toUpperCase() + e.target.value.slice(1) : '')}
                    placeholder="Ex: Posto BR Shell"
                    className="w-full h-10 text-xs bg-white/[0.03] border border-white/10 rounded-xl px-3 py-2 text-white placeholder-gray-500 focus:outline-hidden focus:border-blue-500/50 focus:bg-[#1a1a1a]"
                  />
                </div>
              </div>
            </div>
          )}

          {/* ----------------- MAINTENANCE FORM ----------------- */}
          {formType === 'maintenance' && (
            <div className="space-y-4 text-white text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <div className="flex items-center min-h-[22px]">
                    <label className="font-semibold text-gray-400">Data do Serviço</label>
                  </div>
                  <input 
                    type="date" 
                    value={maintDate} 
                    onChange={e => setMaintDate(e.target.value)}
                    className="w-full h-10 text-xs bg-white/[0.03] border border-white/10 rounded-xl px-3 py-2 text-white focus:outline-hidden focus:border-blue-500/50 focus:bg-[#1a1a1a] scheme-dark"
                  />
                </div>
                <div className="space-y-1">
                  <div className="flex items-center min-h-[22px]">
                    <label className="font-semibold text-gray-400">Quilometragem da Manutenção (KM) *</label>
                  </div>
                  <input 
                    type="number" 
                    inputMode="numeric"
                    value={maintCurrentKm !== undefined ? maintCurrentKm : ''} 
                    onChange={e => {
                      const val = e.target.value === '' ? undefined : Number(e.target.value);
                      setMaintCurrentKm(val);
                      if (val !== undefined && (!maintNextKm || maintNextKm <= val)) {
                        setMaintNextKm(val + 10000);
                      }
                    }}
                    placeholder="Ex: 105000"
                    className="w-full h-10 text-xs bg-white/[0.03] border border-blue-500/40 rounded-xl px-3 py-2 text-white placeholder-gray-500 focus:outline-hidden focus:border-blue-500 focus:bg-[#1a1a1a] font-mono font-bold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <div className="flex items-center min-h-[22px]">
                    <label className="font-semibold text-gray-400">Categoria da Manutenção *</label>
                  </div>
                  <select
                    value={maintCategory}
                    onChange={e => setMaintCategory(e.target.value)}
                    className="w-full h-10 text-xs bg-white/[0.03] border border-blue-500/30 rounded-xl px-3 py-2 text-white focus:outline-hidden focus:border-blue-500 focus:bg-[#1a1a1a] font-medium"
                  >
                    {MAINTENANCE_CATEGORIES.map(cat => (
                      <option key={cat} value={cat} className="bg-[#111111] text-white">
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <div className="flex items-center min-h-[22px]">
                    <label className="font-semibold text-gray-400">Escopo da Manutenção *</label>
                  </div>
                  <select
                    value={maintScope}
                    onChange={e => setMaintScope(e.target.value)}
                    className="w-full h-10 text-xs bg-white/[0.03] border border-purple-500/30 rounded-xl px-3 py-2 text-white focus:outline-hidden focus:border-purple-500 focus:bg-[#1a1a1a] font-medium"
                  >
                    {getScopesForCategory(maintCategory).map(sc => (
                      <option key={sc} value={sc} className="bg-[#111111] text-white">
                        {sc}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <div className="flex items-center min-h-[22px]">
                    <label className="font-semibold text-gray-400">Nº do B.O. / Sinistro (Opcional)</label>
                  </div>
                  <input 
                    type="text" 
                    value={maintBoNumber} 
                    onChange={e => setMaintBoNumber(e.target.value)}
                    placeholder="Ex: BO 123456/2026"
                    className="w-full h-10 text-xs bg-white/[0.03] border border-white/10 rounded-xl px-3 py-2 text-white placeholder-gray-500 focus:outline-hidden focus:border-blue-500/50 focus:bg-[#1a1a1a]"
                  />
                </div>
                <div className="space-y-1">
                  <div className="flex items-center min-h-[22px]">
                    <label className="font-semibold text-gray-400">Peças / Componentes Trocados</label>
                  </div>
                  <input 
                    type="text" 
                    value={maintPartsReplaced} 
                    onChange={e => setMaintPartsReplaced(e.target.value)}
                    placeholder="Ex: Pneus, Palhetas, Pastilhas..."
                    className="w-full h-10 text-xs bg-white/[0.03] border border-white/10 rounded-xl px-3 py-2 text-white placeholder-gray-500 focus:outline-hidden focus:border-blue-500/50 focus:bg-[#1a1a1a]"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <div className="flex items-center min-h-[22px]">
                  <label className="font-semibold text-gray-300">Dimensão do Pneu (Opcional - Manutenção de Pneus)</label>
                </div>
                <input 
                  type="text" 
                  value={maintTireSize} 
                  onChange={e => setMaintTireSize(e.target.value)}
                  placeholder="Ex: 185/65 R15 (medida dos pneus instalados ou calibrados)"
                  className="w-full h-10 text-xs bg-white/[0.03] border border-white/10 rounded-xl px-3 py-2 text-white placeholder-gray-500 focus:outline-hidden focus:border-blue-500/50 focus:bg-[#1a1a1a]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <div className="flex items-center min-h-[22px]">
                    <label className="font-semibold text-gray-400">Custo Total (R$)</label>
                  </div>
                  <CurrencyInput 
                    value={maintCost} 
                    onChange={setMaintCost}
                    placeholder="0,00"
                    className="w-full h-10 text-xs bg-white/[0.03] border border-white/10 rounded-xl px-3 py-2 text-white focus:outline-hidden focus:border-blue-500/50 focus:bg-[#1a1a1a] font-mono font-semibold"
                  />
                </div>
                <div className="space-y-1">
                  <div className="flex items-center justify-between min-h-[22px]">
                    <label className="font-semibold text-gray-400">Oficina / Estabelecimento</label>
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          if (Capacitor.isNativePlatform()) {
                            const permission = await Contacts.requestPermissions();
                            if (permission.contacts === 'granted') {
                              setShowContactPickerModal(true);
                              return;
                            }
                          }
                        } catch (err) {
                          console.log('Capacitor contacts error:', err);
                        }
                        if ('contacts' in navigator && 'select' in (navigator as any).contacts) {
                          try {
                            const selected = await (navigator as any).contacts.select(['name', 'tel'], { multiple: false });
                            if (selected && selected.length > 0) {
                              const c = selected[0];
                              const name = c.name?.[0] || '';
                              const phone = c.tel?.[0] || '';
                              if (name) setMaintShop(toTitleCase(name));
                              if (phone) setMaintShopPhone(phone);
                              return;
                            }
                          } catch (err) {
                            console.log('Web contacts selection:', err);
                          }
                        }
                        setShowContactPickerModal(true);
                      }}
                      className="text-[10px] font-bold text-blue-400 hover:text-blue-300 flex items-center gap-1 bg-blue-500/10 px-2 py-0.5 rounded-lg border border-blue-500/20 transition-all cursor-pointer"
                      title="Buscar contato de oficina na agenda do celular"
                    >
                      <BookOpen className="w-3 h-3" />
                      <span>Buscar na Agenda</span>
                    </button>
                  </div>
                  <input 
                    type="text" 
                    value={maintShop} 
                    onChange={e => setMaintShop(e.target.value ? e.target.value.charAt(0).toUpperCase() + e.target.value.slice(1) : '')}
                    placeholder="Ex: Concessionária Fiat"
                    className="w-full h-10 text-xs bg-white/[0.03] border border-white/10 rounded-xl px-3 py-2 text-white placeholder-gray-500 focus:outline-hidden focus:border-blue-500/50 focus:bg-[#1a1a1a]"
                  />
                  {maintShopPhone && (
                    <p className="text-[10px] text-emerald-400 flex items-center gap-1 mt-0.5">
                      <Phone className="w-3 h-3" /> {maintShopPhone}
                    </p>
                  )}
                </div>
              </div>

              {/* Parcelas de Manutenção */}
              <div className="bg-amber-500/5 border border-amber-500/10 p-3 rounded-xl space-y-3">
                <p className="text-[10px] font-bold text-amber-500 uppercase tracking-wider">O custo foi parcelado?</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="text-[10px] font-semibold text-gray-400 uppercase">Parcelas Pagas</label>
                    <input 
                      type="number" 
                      inputMode="numeric"
                      value={maintParcelasPagas ?? ''} 
                      onChange={e => setMaintParcelasPagas(e.target.value === '' ? undefined : Number(e.target.value))}
                      placeholder="Ex: 1"
                      className="w-full h-10 text-xs bg-black/40 border border-white/10 rounded-xl px-3 py-2 text-white focus:outline-hidden focus:border-amber-500/50"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-semibold text-gray-400 uppercase">Total de Parcelas</label>
                    <input 
                      type="number" 
                      inputMode="numeric"
                      value={maintParcelasTotais ?? ''} 
                      onChange={e => setMaintParcelasTotais(e.target.value === '' ? undefined : Number(e.target.value))}
                      placeholder="Ex: 10"
                      className="w-full h-10 text-xs bg-black/40 border border-white/10 rounded-xl px-3 py-2 text-white focus:outline-hidden focus:border-amber-500/50"
                    />
                  </div>
                </div>
                {maintParcelasTotais && maintParcelasTotais > 1 && (
                   <p className="text-[10px] text-amber-400/70 italic">
                      💡 Valor da parcela: R$ {(maintCost / maintParcelasTotais).toFixed(2).replace('.', ',')} / mês
                   </p>
                )}
              </div>

              <div className="space-y-1">
                <label className="font-semibold text-gray-400">Descrição Detalhada</label>
                <textarea 
                  value={maintDescription} 
                  onChange={e => setMaintDescription(e.target.value ? e.target.value.charAt(0).toUpperCase() + e.target.value.slice(1) : '')}
                  placeholder="Descreva detalhadamente o serviço efetuado..."
                  className="w-full text-xs bg-white/[0.03] border border-white/10 rounded-xl px-3 py-2 text-white placeholder-gray-500 focus:outline-hidden focus:border-blue-500/50 focus:bg-[#1a1a1a] h-20 resize-none"
                />
              </div>

              {/* Upload da Nota Fiscal / Recibo da Manutenção */}
              <div className="space-y-1.5 pt-1">
                <label className="font-semibold text-gray-400 flex items-center justify-between text-xs">
                  <span>Nota Fiscal / Recibo de Manutenção</span>
                </label>
                <input
                  type="file"
                  ref={maintInvoiceInputRef}
                  accept="image/*,application/pdf"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) {
                      if (file.size > 10 * 1024 * 1024) {
                        setError('Arquivo muito grande (máximo 10MB).');
                        return;
                      }
                      const reader = new FileReader();
                      reader.onload = () => {
                        setMaintReceiptUrl(reader.result as string);
                        setMaintInvoiceFileName(file.name);
                      };
                      reader.readAsDataURL(file);
                    }
                  }}
                />
                {maintReceiptUrl ? (
                  <div className="flex items-center justify-between p-2.5 bg-emerald-500/10 border border-emerald-500/30 rounded-xl text-emerald-300 text-xs">
                    <div className="flex items-center gap-2 truncate">
                      <FileText className="w-4 h-4 shrink-0" />
                      <span className="font-medium truncate">{maintInvoiceFileName || 'Nota_Fiscal.pdf'}</span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <a
                        href={maintReceiptUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="p-1 hover:bg-emerald-500/20 rounded-lg text-emerald-300 transition-colors"
                        title="Visualizar Nota Fiscal"
                      >
                        <Eye className="w-3.5 h-3.5" />
                      </a>
                      <button
                        type="button"
                        onClick={() => {
                          if (window.confirm('Deseja realmente remover o anexo da nota fiscal?')) {
                            setMaintReceiptUrl('');
                            setMaintInvoiceFileName('');
                          }
                        }}
                        className="p-1 hover:bg-red-500/20 rounded-lg text-red-400 transition-colors"
                        title="Remover anexo"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => maintInvoiceInputRef.current?.click()}
                    className="w-full py-2.5 px-3 bg-white/[0.03] hover:bg-white/[0.08] border border-dashed border-white/20 hover:border-blue-500/50 rounded-xl text-gray-300 flex items-center justify-center gap-2 transition-all text-xs cursor-pointer"
                  >
                    <Upload className="w-4 h-4 text-blue-400" />
                    <span>Upload da Nota Fiscal / Recibo (Foto ou PDF)</span>
                  </button>
                )}
              </div>

              {maintType === 'Preventiva' && (
                <div className="space-y-1">
                  <label className="font-semibold text-gray-400">Próxima Manutenção KM (Opcional)</label>
                  <input 
                    type="number" 
                    inputMode="numeric"
                    value={maintNextKm || ''} 
                    onChange={e => setMaintNextKm(Number(e.target.value))}
                    placeholder="Ex: 25000"
                    className="w-full h-10 text-xs bg-white/[0.03] border border-white/10 rounded-xl px-3 py-2 text-white placeholder-gray-500 focus:outline-hidden focus:border-blue-500/50 focus:bg-[#1a1a1a] font-mono"
                  />
                </div>
              )}
            </div>
          )}

          {/* ----------------- EXPENSE FORM ----------------- */}
          {formType === 'expense' && (
            <div className="space-y-4 text-white text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <div className="flex items-center min-h-[20px]">
                    <label className="font-semibold text-gray-400">Data do Gasto</label>
                  </div>
                  <input 
                    type="date" 
                    value={expDate} 
                    onChange={e => setExpDate(e.target.value)}
                    className="w-full h-10 text-xs bg-white/[0.03] border border-white/10 rounded-xl px-3 py-2 text-white focus:outline-hidden focus:border-blue-500/50 focus:bg-[#1a1a1a] scheme-dark"
                  />
                </div>
                <div className="space-y-1">
                  <div className="flex items-center min-h-[20px]">
                    <label className="font-semibold text-gray-400">Categoria da Despesa</label>
                  </div>
                  <select
                    value={expCategory}
                    onChange={e => setExpCategory(e.target.value as ExpenseLog['category'])}
                    className="w-full h-10 text-xs bg-white/[0.03] border border-white/10 rounded-xl px-3 py-2 text-white focus:outline-hidden focus:border-blue-500/50 focus:bg-[#1a1a1a]"
                  >
                    <option value="" className="bg-[#111111] text-gray-500">Selecione uma categoria...</option>
                    <option value="Lavagem" className="bg-[#111111] text-white">Lavagem / Limpeza</option>
                    <option value="Multa" className="bg-[#111111] text-white">Multa de Trânsito</option>
                    <option value="Pedágio" className="bg-[#111111] text-white">Pedágio / Tag (Sem Parar, Veloe)</option>
                    <option value="Estacionamento" className="bg-[#111111] text-white">Estacionamento</option>
                    <option value="Seguro" className="bg-[#111111] text-white">Seguro Adicional / Franquia</option>
                    <option value="Outros" className="bg-[#111111] text-white">Outras Taxas</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <div className="flex items-center min-h-[20px]">
                    <label className="font-semibold text-gray-400">Valor Pago (R$)</label>
                  </div>
                  <CurrencyInput 
                    value={expCost} 
                    onChange={setExpCost}
                    placeholder="0,00"
                    className="w-full h-10 text-xs bg-white/[0.03] border border-white/10 rounded-xl px-3 py-2 text-white focus:outline-hidden focus:border-blue-500/50 focus:bg-[#1a1a1a] font-mono font-bold"
                  />
                </div>
                <div className="space-y-1">
                  <div className="flex items-center min-h-[20px]">
                    <label className="font-semibold text-gray-400">Detalhes / Justificativa</label>
                  </div>
                  <input 
                    type="text" 
                    value={expDescription} 
                    onChange={e => setExpDescription(e.target.value ? e.target.value.charAt(0).toUpperCase() + e.target.value.slice(1) : '')}
                    placeholder="Ex: Lavagem completa com higienização de ar"
                    className="w-full h-10 text-xs bg-white/[0.03] border border-white/10 rounded-xl px-3 py-2 text-white placeholder-gray-500 focus:outline-hidden focus:border-blue-500/50 focus:bg-[#1a1a1a]"
                  />
                </div>
              </div>
            </div>
          )}

          {/* ----------------- SINISTRO FORM ----------------- */}
          {formType === 'sinistro' && (
            <div className="space-y-4 text-white text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <div className="flex items-center min-h-[20px]">
                    <label className="font-semibold text-gray-400">Data do Ocorrido</label>
                  </div>
                  <input 
                    type="date" 
                    value={sinistroDate} 
                    onChange={e => setSinistroDate(e.target.value)}
                    className="w-full h-10 text-xs bg-white/[0.03] border border-white/10 rounded-xl px-3 py-2 text-white focus:outline-hidden focus:border-blue-500/50 focus:bg-[#1a1a1a] scheme-dark"
                  />
                </div>
                <div className="space-y-1">
                  <div className="flex items-center min-h-[20px]">
                    <label className="font-semibold text-gray-400">Local (Opcional)</label>
                  </div>
                  <input 
                    type="text" 
                    value={sinistroLocation} 
                    onChange={e => setSinistroLocation(e.target.value)}
                    placeholder="Ex: Av. Paulista, 1000"
                    className="w-full h-10 text-xs bg-white/[0.03] border border-white/10 rounded-xl px-3 py-2 text-white placeholder-gray-500 focus:outline-hidden focus:border-blue-500/50 focus:bg-[#1a1a1a]"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="font-semibold text-gray-400">Descrição do Ocorrido *</label>
                <textarea 
                  value={sinistroDescription} 
                  onChange={e => setSinistroDescription(e.target.value)}
                  placeholder="Descreva como foi a colisão, danos aparentes..."
                  className="w-full text-xs bg-white/[0.03] border border-white/10 rounded-xl px-3 py-2 text-white placeholder-gray-500 focus:outline-hidden focus:border-blue-500/50 focus:bg-[#1a1a1a] h-20 resize-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <div className="flex items-center min-h-[20px]">
                    <label className="font-semibold text-gray-400">Custo do Reparo (R$)</label>
                  </div>
                  <CurrencyInput 
                    value={sinistroRepairCost} 
                    onChange={setSinistroRepairCost}
                    placeholder="0,00"
                    className="w-full h-10 text-xs bg-white/[0.03] border border-white/10 rounded-xl px-3 py-2 text-white focus:outline-hidden focus:border-blue-500/50 focus:bg-[#1a1a1a] font-mono font-bold"
                  />
                </div>
                <div className="space-y-1">
                  <div className="flex items-center min-h-[20px]">
                    <label className="font-semibold text-gray-400">Link BO (Opcional)</label>
                  </div>
                  <input 
                    type="text" 
                    value={sinistroBoUrl} 
                    onChange={e => setSinistroBoUrl(e.target.value)}
                    placeholder="https://..."
                    className="w-full h-10 text-xs bg-white/[0.03] border border-white/10 rounded-xl px-3 py-2 text-white placeholder-gray-500 focus:outline-hidden focus:border-blue-500/50 focus:bg-[#1a1a1a]"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="font-semibold text-gray-400 flex items-center gap-2">
                  <Camera className="w-3.5 h-3.5" /> Fotos do Sinistro (Múltiplas URLs)
                </label>
                <textarea 
                  value={sinistroPhotos.join('\n')} 
                  onChange={e => setSinistroPhotos(e.target.value.split('\n').filter(s => s.trim() !== ''))}
                  placeholder="Cole as URLs das fotos (uma por linha)..."
                  className="w-full text-[10px] bg-white/[0.03] border border-white/10 rounded-xl px-3 py-2 text-white placeholder-gray-500 focus:outline-hidden focus:border-blue-500/50 focus:bg-[#1a1a1a] h-16 resize-none font-mono"
                />
              </div>
            </div>
          )}
        </form>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-white/5 bg-[#161616] flex flex-col sm:flex-row items-center justify-between gap-3">
          {error ? (
            <div className="p-2.5 bg-rose-500/10 text-rose-400 rounded-xl flex items-center gap-2 text-xs font-semibold border border-rose-500/20 w-full sm:w-auto">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          ) : <div />}
          
          <div className="flex items-center gap-3 w-full sm:w-auto justify-end">
            <button 
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-white/5 hover:bg-white/10 text-xs font-semibold text-gray-300 rounded-xl transition-colors border border-white/5 cursor-pointer"
              id="form-btn-cancel"
            >
              Cancelar
            </button>
            <button 
              type="button"
              onClick={handleSubmit}
              className="px-5 py-2 bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold rounded-xl flex items-center justify-center gap-1.5 transition-all shadow-md shadow-blue-500/20 cursor-pointer"
              id="form-btn-save"
            >
              <Save className="w-4 h-4" />
              <span>
                {formType === 'vehicle'
                  ? (vehicleToEdit ? 'Salvar Alterações' : 'Salvar Veículo')
                  : formType === 'sinistro'
                  ? 'Registrar Sinistro'
                  : 'Salvar Registro'}
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Contact Picker Modal for Tenant */}
      {showContactPicker && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-4 bg-black/85 backdrop-blur-xs touch-none overscroll-contain">
          <div className="bg-[#141414] border border-white/15 rounded-2xl w-full max-w-md shadow-2xl flex flex-col max-h-[85vh] overflow-hidden overscroll-contain animate-in fade-in zoom-in-95 duration-150">
            {/* Header */}
            <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between bg-[#1a1a1a]">
              <div className="flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-blue-400" />
                <h3 className="text-xs font-bold text-white uppercase tracking-wider">Buscar Locatário na Agenda</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowContactPicker(false)}
                className="p-1 hover:bg-white/10 text-gray-400 hover:text-white rounded-lg transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Content */}
            <div className="p-4 space-y-3 flex-1 overflow-y-auto overscroll-contain touch-pan-y">
              {/* Native device button */}
              {'contacts' in navigator && (
                <button
                  type="button"
                  onClick={handlePickDeviceContactForTenant}
                  className="w-full py-2.5 px-3 bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 border border-emerald-500/30 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer shadow-xs active:scale-[0.98]"
                >
                  <Smartphone className="w-4 h-4 text-emerald-400" />
                  <span>Acessar Agenda Nativa do Celular</span>
                </button>
              )}

              {/* Notice Banner if blocked by iframe / error */}
              {contactPickerNotice && (
                <div className={`p-3 rounded-xl border text-xs space-y-2 ${
                  contactPickerNotice.type === 'warn'
                    ? 'bg-amber-500/10 border-amber-500/30 text-amber-200'
                    : 'bg-red-500/10 border-red-500/30 text-red-200'
                }`}>
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-400" />
                    <div className="space-y-1 flex-1">
                      {contactPickerNotice.title && (
                        <p className="font-bold text-white text-xs">{contactPickerNotice.title}</p>
                      )}
                      <p className="text-[11px] text-gray-300 leading-relaxed">{contactPickerNotice.message}</p>
                    </div>
                  </div>
                  {contactPickerNotice.showNewTabLink && (
                    <button
                      type="button"
                      onClick={() => {
                        try {
                          window.open(window.location.href, '_blank', 'noopener,noreferrer');
                        } catch (e) {
                          console.warn('Could not open tab', e);
                        }
                      }}
                      className="mt-2 w-full py-2.5 px-3 bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs rounded-xl flex items-center justify-center gap-2 transition-all shadow-md shadow-blue-500/20 active:scale-[0.98] cursor-pointer"
                    >
                      <ExternalLink className="w-4 h-4" />
                      <span>Abrir App em Nova Aba (Permite Agenda Nativa)</span>
                    </button>
                  )}
                </div>
              )}

              {/* Action Alternatives */}
              <div className="grid grid-cols-2 gap-2">
                <label className="py-2 px-2.5 bg-white/5 hover:bg-white/10 text-gray-300 border border-white/10 rounded-xl text-[11px] font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer text-center">
                  <Upload className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                  <span className="truncate">Importar (.vcf)</span>
                  <input
                    type="file"
                    accept=".vcf,text/vcard"
                    className="hidden"
                    onChange={handleImportVcfForTenant}
                  />
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setShowQuickManualAdd(!showQuickManualAdd);
                    if (!showQuickManualAdd && contactSearch) {
                      setQuickManualName(contactSearch);
                    }
                  }}
                  className="py-2 px-2.5 bg-white/5 hover:bg-white/10 text-gray-300 border border-white/10 rounded-xl text-[11px] font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer text-center"
                >
                  <Plus className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span className="truncate">{showQuickManualAdd ? 'Fechar Cadastro' : 'Digitar Manual'}</span>
                </button>
              </div>

              {/* Quick Manual Entry Form */}
              {showQuickManualAdd && (
                <form onSubmit={handleQuickAddTenant} className="p-3 bg-white/[0.03] border border-white/10 rounded-xl space-y-2.5 animate-in fade-in duration-150">
                  <p className="text-[11px] font-bold text-white uppercase tracking-wider">Cadastro Rápido de Locatário</p>
                  <div>
                    <input
                      type="text"
                      placeholder="Nome completo do locatário"
                      value={quickManualName}
                      onChange={(e) => setQuickManualName(e.target.value)}
                      className="w-full bg-black/60 border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-white placeholder-gray-500 focus:outline-hidden focus:border-blue-500/50"
                      required
                    />
                  </div>
                  <div>
                    <input
                      type="tel"
                      placeholder="WhatsApp (ex: 11999998888)"
                      value={quickManualPhone}
                      onChange={(e) => setQuickManualPhone(e.target.value)}
                      className="w-full bg-black/60 border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-white placeholder-gray-500 focus:outline-hidden focus:border-blue-500/50"
                      required
                    />
                  </div>
                  <button
                    type="submit"
                    className="w-full py-1.5 bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs rounded-lg transition-colors flex items-center justify-center gap-1.5 shadow-xs cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Salvar e Usar Locatário</span>
                  </button>
                </form>
              )}

              {/* Search input */}
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-gray-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Pesquisar contato por nome, região ou fone..."
                  value={contactSearch}
                  onChange={(e) => setContactSearch(e.target.value)}
                  className="w-full bg-black/50 border border-white/10 rounded-xl pl-9 pr-3 py-2 text-xs text-white focus:outline-hidden focus:border-blue-500/50 placeholder-gray-500"
                />
              </div>

              {/* Contact list */}
              <div className="space-y-1.5 max-h-[260px] overflow-y-auto overscroll-contain pr-1">
                {contacts
                  ?.filter(c => {
                    const q = contactSearch.toLowerCase();
                    return (
                      c.name.toLowerCase().includes(q) ||
                      c.phone.includes(q) ||
                      c.region.toLowerCase().includes(q)
                    );
                  })
                  .map(c => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => handleSelectContactForTenant(c)}
                      className="w-full text-left p-2.5 rounded-xl bg-white/[0.03] hover:bg-blue-600/20 border border-white/5 hover:border-blue-500/30 transition-all flex items-center justify-between group cursor-pointer"
                    >
                      <div>
                        <p className="text-xs font-bold text-white group-hover:text-blue-300">{c.name}</p>
                        <p className="text-[10px] text-gray-400 font-mono flex items-center gap-1.5">
                          <span>{c.phone}</span>
                          {c.region && <span className="text-gray-500">• {c.region}</span>}
                        </p>
                      </div>
                      <span className="text-[10px] text-blue-400 font-semibold px-2 py-1 bg-blue-500/10 rounded-md group-hover:bg-blue-500/20">
                        Selecionar
                      </span>
                    </button>
                  ))}

                {contacts && contacts.length > 0 && contactSearch && contacts.filter(c => {
                  const q = contactSearch.toLowerCase();
                  return c.name.toLowerCase().includes(q) || c.phone.includes(q) || c.region.toLowerCase().includes(q);
                }).length === 0 && (
                  <div className="py-4 text-center text-gray-400 text-xs space-y-2">
                    <p>Nenhum contato encontrado para "{contactSearch}".</p>
                    <button
                      type="button"
                      onClick={() => {
                        setQuickManualName(contactSearch);
                        setShowQuickManualAdd(true);
                      }}
                      className="px-3 py-1.5 bg-blue-600/20 hover:bg-blue-600/30 text-blue-300 border border-blue-500/30 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Cadastrar "{contactSearch}"</span>
                    </button>
                  </div>
                )}

                {(!contacts || contacts.length === 0) && (
                  <div className="py-4 text-center text-gray-400 text-xs space-y-2">
                    <p className="font-semibold text-gray-300">Nenhum contato salvo na agenda do aplicativo.</p>
                    <p className="text-[11px] text-gray-400 max-w-xs mx-auto leading-relaxed">
                      Toque em <strong className="text-emerald-300">Acessar Agenda</strong> acima, importe um arquivo <strong className="text-blue-300">.vcf</strong> do WhatsApp/contatos ou use o <strong className="text-gray-200">Digitar Manual</strong>.
                    </p>
                  </div>
                )}
              </div>
            </div>

            {/* Footer */}
            <div className="p-3 border-t border-white/10 bg-[#161616] flex justify-end">
              <button
                type="button"
                onClick={() => setShowContactPicker(false)}
                className="px-4 py-1.5 bg-white/10 hover:bg-white/15 text-white rounded-xl text-xs font-semibold cursor-pointer"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Workshop Contact Selection Modal */}
      {showContactPickerModal && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-xs z-[100] flex items-center justify-center p-3 animate-in fade-in duration-150">
          <div className="bg-[#181818] border border-white/10 rounded-2xl max-w-md w-full overflow-hidden shadow-2xl space-y-3 p-4">
            <div className="flex items-center justify-between pb-2 border-b border-white/10">
              <div className="flex items-center gap-2 text-blue-400">
                <BookOpen className="w-5 h-5" />
                <h3 className="text-sm font-bold text-white">Buscar Oficina na Agenda</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowContactPickerModal(false)}
                className="p-1 hover:bg-white/10 rounded-lg text-gray-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Nome da oficina, mecânico ou telefone..."
                value={contactSearchQuery}
                onChange={(e) => setContactSearchQuery(e.target.value)}
                className="w-full text-xs bg-black/40 border border-white/10 rounded-xl pl-9 pr-3 py-2 text-white placeholder-gray-500 focus:outline-hidden focus:border-blue-500/50"
              />
            </div>

            <div className="space-y-1.5 max-h-[250px] overflow-y-auto pr-1">
              {contacts
                ?.filter((c) => {
                  const q = contactSearchQuery.toLowerCase();
                  return (
                    c.name.toLowerCase().includes(q) ||
                    (c.phone && c.phone.includes(q)) ||
                    (c.region && c.region.toLowerCase().includes(q))
                  );
                })
                .map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      setMaintShop(toTitleCase(c.name));
                      if (c.phone) setMaintShopPhone(c.phone);
                      setShowContactPickerModal(false);
                    }}
                    className="w-full text-left p-2.5 rounded-xl bg-white/[0.03] hover:bg-blue-600/20 border border-white/5 hover:border-blue-500/30 transition-all flex items-center justify-between group cursor-pointer"
                  >
                    <div>
                      <p className="text-xs font-bold text-white group-hover:text-blue-300">{c.name}</p>
                      <p className="text-[10px] text-gray-400 font-mono flex items-center gap-1 mt-0.5">
                        <Phone className="w-3 h-3 text-emerald-400" />
                        <span>{c.phone || 'Sem telefone'}</span>
                      </p>
                    </div>
                    <span className="text-[10px] text-blue-400 font-semibold px-2 py-1 bg-blue-500/10 rounded-md group-hover:bg-blue-500/20">
                      Usar
                    </span>
                  </button>
                ))}

              {(!contacts || contacts.length === 0 || (contactSearchQuery && contacts.filter(c => c.name.toLowerCase().includes(contactSearchQuery.toLowerCase()) || c.phone?.includes(contactSearchQuery)).length === 0)) && (
                <div className="p-4 text-center space-y-2">
                  <p className="text-xs text-gray-400">Nenhum contato encontrado com esse termo.</p>
                  {contactSearchQuery && (
                    <button
                      type="button"
                      onClick={() => {
                        setMaintShop(toTitleCase(contactSearchQuery));
                        setShowContactPickerModal(false);
                      }}
                      className="px-3 py-1.5 bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs rounded-xl transition-all cursor-pointer"
                    >
                      Usar "{contactSearchQuery}" como Oficina
                    </button>
                  )}
                </div>
              )}
            </div>

            <div className="pt-2 border-t border-white/10 flex justify-end">
              <button
                type="button"
                onClick={() => setShowContactPickerModal(false)}
                className="px-4 py-1.5 bg-white/10 hover:bg-white/15 text-white rounded-xl text-xs font-semibold cursor-pointer"
              >
                Cancelar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Document Preview Submodal */}
      {previewModalDoc && (
        <div className="fixed inset-0 bg-black/85 backdrop-blur-xs z-[110] flex items-center justify-center p-3 animate-in fade-in duration-150">
          <div className="bg-[#181818] border border-white/10 rounded-2xl max-w-lg w-full max-h-[90vh] flex flex-col overflow-hidden shadow-2xl">
            <div className="p-3 border-b border-white/10 flex items-center justify-between bg-black/40">
              <div className="min-w-0 flex-1 pr-2">
                <h4 className="text-sm font-bold text-white truncate">{previewModalDoc.name}</h4>
                <p className="text-[10px] text-gray-400">
                  {previewModalDoc.category || 'Documento'} • {previewModalDoc.fileSize || 'Arquivo'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewModalDoc(null)}
                className="p-1 hover:bg-white/10 rounded-lg text-gray-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 flex-1 overflow-auto flex items-center justify-center bg-black/60">
              {previewModalDoc.contentUrl && previewModalDoc.contentUrl.startsWith('data:image') ? (
                <img
                  src={previewModalDoc.contentUrl}
                  alt={previewModalDoc.name}
                  className="max-h-[70vh] max-w-full object-contain rounded-xl border border-white/10"
                />
              ) : (
                <div className="text-center p-6 space-y-3">
                  <div className="w-16 h-16 rounded-2xl bg-red-500/20 text-red-400 border border-red-500/30 mx-auto flex items-center justify-center">
                    <FileText className="w-8 h-8" />
                  </div>
                  <p className="text-xs text-white font-bold">{previewModalDoc.name}</p>
                  <p className="text-[11px] text-gray-400">Arquivo PDF ou formato digital salvo e anexado com sucesso.</p>
                  {previewModalDoc.contentUrl && (
                    <a
                      href={previewModalDoc.contentUrl}
                      download={previewModalDoc.name}
                      className="inline-flex items-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-bold transition-all shadow-md cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5 rotate-180" />
                      <span>Baixar Documento</span>
                    </a>
                  )}
                </div>
              )}
            </div>
            <div className="p-3 border-t border-white/10 bg-black/40 flex justify-end">
              <button
                type="button"
                onClick={() => setPreviewModalDoc(null)}
                className="px-4 py-1.5 bg-white/10 hover:bg-white/15 text-white rounded-xl text-xs font-semibold cursor-pointer"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}

      <PaymentDateConfirmModal
        isOpen={Boolean(promiseConfirmTarget)}
        title="Confirmar Promessa de Caução"
        subtitle={promiseConfirmTarget?.label}
        amount={promiseConfirmTarget?.amount}
        initialDate={getTodayStr()}
        onConfirm={(selectedDate, receivedAmount) => {
          if (!promiseConfirmTarget) return;
          const parts = selectedDate.split('-');
          const brDate = parts.length === 3 ? `${parts[2]}/${parts[1]}/${parts[0]}` : selectedDate;
          const paidAtStr = selectedDate === getTodayStr()
            ? `${brDate} às ${new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`
            : brDate;
          setPromisePayments((prev) => {
            const nextList: typeof prev = [];
            prev.forEach((item) => {
              if (item.id === promiseConfirmTarget.id) {
                const origAmt = Math.round(((Number(item.amount) || 0) + Number.EPSILON) * 100) / 100;
                const safeRec = receivedAmount !== undefined
                  ? Math.round(((Number(receivedAmount) || 0) + Number.EPSILON) * 100) / 100
                  : origAmt;
                const isPartial = safeRec > 0 && safeRec < origAmt;
                const paidAmt = isPartial ? safeRec : origAmt;
                const remAmt = isPartial ? Math.round(((origAmt - paidAmt) + Number.EPSILON) * 100) / 100 : 0;

                nextList.push({
                  ...item,
                  amount: paidAmt,
                  isPaid: true,
                  paidAt: paidAtStr,
                  paidDate: selectedDate,
                  ...(isPartial
                    ? {
                        isPartial: true,
                        originalAmount: item.residualOriginalAmount || item.originalAmount || origAmt,
                      }
                    : {}),
                });

                if (isPartial && remAmt > 0) {
                  nextList.push({
                    id: `prom-res-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`,
                    date: item.date || selectedDate,
                    amount: remAmt,
                    isPaid: false,
                    isResidual: true,
                    parentPromiseId: item.id,
                    residualOriginalAmount: item.residualOriginalAmount || origAmt,
                  });
                }
              } else {
                nextList.push(item);
              }
            });
            return nextList;
          });
          setPromiseConfirmTarget(null);
        }}
        onClose={() => setPromiseConfirmTarget(null)}
      />
    </div>
  );
}
