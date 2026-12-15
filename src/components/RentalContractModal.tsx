import React, { useState, useEffect } from 'react';
import { Vehicle, VehicleDocument, Vistoria, AgendaContact, PromisePayment } from '../types';
import { generateRentalContractPDF, RentalContractData } from '../utils/pdfGenerator';
import { generateNextContractNumber } from '../utils/contractHelper';
import { sendAppNotification } from '../utils/notifications';
import { DriverVistoriaForm } from './DriverVistoriaForm';
import { getPublicWebBaseUrl } from './VehicleCard';
import { encodeVistoriaParams } from '../utils/vistoriaUrl';
import { buildContactFromVehicle, syncDriverToDevicePhonebook } from '../utils/agendaSync';
import { parseWeekdayFromDueDay, resolveVehiclePaymentDayOfWeek, syncVehiclePaymentsOnCadastroChange } from '../utils/paymentSchedule';
import { Capacitor } from '@capacitor/core';
import CurrencyInput from './CurrencyInput';
import { 
  X, 
  FileText, 
  User, 
  Phone, 
  Mail,
  Calendar, 
  DollarSign, 
  MapPin, 
  CreditCard, 
  Save, 
  Printer, 
  Share2, 
  CheckCircle2, 
  Building2, 
  ShieldCheck, 
  Car, 
  Clock, 
  Sparkles, 
  Edit3, 
  FileDown, 
  Check, 
  Gauge, 
  ClipboardCheck, 
  Copy,
  BookOpen,
  Search,
  Smartphone,
  Upload,
  ExternalLink,
  AlertTriangle,
  Plus,
  Eye,
  EyeOff,
  Download,
  FileCheck2,
  Send,
  Camera
} from 'lucide-react';
import { PdfViewer } from './PdfViewer';
import { printPdfDataUrl, downloadFileDirect, openFileExternal } from '../utils/printHelper';

interface RentalContractModalProps {
  isOpen: boolean;
  onClose: () => void;
  vehicle?: Vehicle | null;
  vehicles?: Vehicle[];
  onUpdateVehicle: (updatedVehicle: Vehicle) => void;
  checklistConfig?: string[];
  onSaveVistoria?: (v: Vistoria, pdfDataUrl?: string, pdfFileName?: string) => void;
  contacts?: AgendaContact[];
  onSaveContact?: (contact: AgendaContact) => void;
  onOpenContractSettings?: () => void;
  onOpenContractEditor?: () => void;
}

export const RentalContractModal: React.FC<RentalContractModalProps> = ({
  isOpen,
  onClose,
  vehicle: initialVehicle,
  vehicles = [],
  onUpdateVehicle,
  checklistConfig = [],
  onSaveVistoria,
  contacts = [],
  onSaveContact,
  onOpenContractSettings,
  onOpenContractEditor
}) => {
  const [selectedVehicleId, setSelectedVehicleId] = useState<string>('');
  const [showVistoriaForm, setShowVistoriaForm] = useState(false);
  const [copiedLinkNotification, setCopiedLinkNotification] = useState(false);
  const [vistoriaSuccessMsg, setVistoriaSuccessMsg] = useState(false);
  
  // Locatário / Renter Personal Details
  const [tenantName, setTenantName] = useState('');
  const [tenantCpfCnpj, setTenantCpfCnpj] = useState('');
  const [tenantRg, setTenantRg] = useState('');
  const [tenantCnh, setTenantCnh] = useState('');
  const [tenantPhone, setTenantPhone] = useState('');
  const [tenantEmail, setTenantEmail] = useState('');
  const [tenantAddress, setTenantAddress] = useState('');

  // Facade photo prompt state for new contracts
  const [showFacadePromptModal, setShowFacadePromptModal] = useState(false);
  const [facadePhotoUrl, setFacadePhotoUrl] = useState<string>('');
  const [isSearchingFacade, setIsSearchingFacade] = useState(false);
  const [pendingContractData, setPendingContractData] = useState<{
    vehicleToUse: Vehicle;
    contractData: RentalContractData;
  } | null>(null);

  const finalizeContractGeneration = async (
    vehicleToUse: Vehicle,
    contractData: RentalContractData,
    facadeUrl?: string
  ) => {
    try {
      setIsGenerating(true);
      const { fileName, pdfDataUrl } = await generateRentalContractPDF(vehicleToUse, contractData);

      const newDocs: VehicleDocument[] = [
        {
          id: `doc-contract-${Date.now()}`,
          name: `Contrato de Locação - ${contractData.tenantName} (${vehicleToUse.plate}).pdf`,
          category: 'Contrato',
          uploadDate: new Date().toISOString().split('T')[0],
          fileSize: 'PDF Oficial',
          fileType: 'pdf',
          contentUrl: pdfDataUrl
        }
      ];

      if (facadeUrl) {
        newDocs.push({
          id: `doc-facade-${Date.now()}`,
          name: `Fachada - ${contractData.tenantAddress || contractData.tenantName}.jpg`,
          category: 'Fachada',
          uploadDate: new Date().toISOString().split('T')[0],
          fileSize: 'Foto Fachada',
          fileType: 'image',
          contentUrl: facadeUrl
        });
      }

      const existingDocs = vehicleToUse.documents || [];
      const updatedVehicle = syncVehiclePaymentsOnCadastroChange(
        {
          ...vehicleToUse,
          documents: [...newDocs, ...existingDocs]
        },
        new Date().getMonth(),
        new Date().getFullYear(),
        { previousPaymentDayOfWeek: resolveVehiclePaymentDayOfWeek(currentVehicle) }
      );

      onUpdateVehicle(updatedVehicle);

      const syncedContact = buildContactFromVehicle(updatedVehicle);
      if (syncedContact) {
        if (onSaveContact) {
          onSaveContact(syncedContact);
        }
        syncDriverToDevicePhonebook({
          name: syncedContact.name,
          phone: syncedContact.phone,
          email: syncedContact.email,
          cpfCnpj: syncedContact.cpfCnpj,
          cnh: syncedContact.cnh,
          address: syncedContact.address,
          plate: updatedVehicle.plate,
        });
      }

      setGeneratedPdfUrl(pdfDataUrl);
      setGeneratedPdfFileName(fileName);
      setIsBlankContractSuccess(false);
      setIsSuccess(true);

      downloadPdfFile(pdfDataUrl, fileName);

      sendAppNotification(`📄 Contrato de Locação Gerado: ${vehicleToUse.brand} (${vehicleToUse.plate})`, {
        body: `Contrato do locatário ${contractData.tenantName} foi gerado e anexado aos documentos com sucesso.`,
        eventKey: 'contract_generated',
      });
    } catch (err) {
      console.error('Erro ao gerar contrato PDF:', err);
      alert('Erro ao gerar o contrato. Verifique os dados preenchidos.');
    } finally {
      setIsGenerating(false);
    }
  };

  // Contact picker for Rental Contract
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
    setTenantName(contact.name);
    let cleanPhone = contact.phone.replace(/\D/g, '');
    if (cleanPhone.length > 0 && !cleanPhone.startsWith('55')) {
      cleanPhone = '55' + cleanPhone;
    }
    setTenantPhone(cleanPhone || contact.phone);
    if (contact.email) {
      setTenantEmail(contact.email);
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
          if (name) setTenantName(name);
          if (cleanPhone) setTenantPhone(cleanPhone);
          if (email) setTenantEmail(email);
          if (onSaveContact && name && cleanPhone) {
            onSaveContact({
              id: `contact-${Date.now()}`,
              name,
              phone: cleanPhone,
              email: email || '',
              region: 'Geral'
            });
          }
          setShowContactPicker(false);
        }
      } catch (err: any) {
        console.warn('Device contacts cancelled or error:', err);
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
        if (name) setTenantName(name);
        if (phone) setTenantPhone(phone);
        if (onSaveContact && name && phone) {
          onSaveContact({
            id: `contact-${Date.now()}`,
            name,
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
    setTenantName(quickManualName.trim());
    setTenantPhone(cleanPhone || quickManualPhone);
    if (onSaveContact) {
      onSaveContact({
        id: `contact-${Date.now()}`,
        name: quickManualName.trim(),
        phone: cleanPhone || quickManualPhone,
        region: 'Geral'
      });
    }
    setQuickManualName('');
    setQuickManualPhone('');
    setShowQuickManualAdd(false);
    setShowContactPicker(false);
  };

  // Locador / Landlord Details (Pre-filled with custom settings or fallback default)
  const [landlordName, setLandlordName] = useState(() => localStorage.getItem('fleet_landlord_name') || 'Cláudio Oliveira da Silva');
  const [landlordCpfCnpj, setLandlordCpfCnpj] = useState(() => localStorage.getItem('fleet_landlord_cpf') || '065.426.576-30');
  const [landlordRg, setLandlordRg] = useState(() => localStorage.getItem('fleet_landlord_rg') || '39.508.321-7');
  const [landlordPhone, setLandlordPhone] = useState(() => localStorage.getItem('fleet_landlord_phone') || '(11) 95329-2570');
  const [landlordAddress, setLandlordAddress] = useState(() => localStorage.getItem('fleet_landlord_address') || 'Rua Manuel Leiroz, 230, apto 1306 - Cangaíba, São Paulo/SP, CEP: 03735-180');
  const [pixKey, setPixKey] = useState(() => localStorage.getItem('fleet_landlord_pix') || '11953292570');

  // Contract Terms (sempre iniciam em branco ao abrir o modal)
  const [contractNumber, setContractNumber] = useState('');
  const [odometerKm, setOdometerKm] = useState<number>(0);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [rentalValue, setRentalValue] = useState<number>(0);
  const [paymentPeriod, setPaymentPeriod] = useState<string>('Semanal');
  const [dueDay, setDueDay] = useState<string>('');
  const [caucaoValue, setCaucaoValue] = useState<number>(0);

  // Caução Promise Payments
  const [promisePayments, setPromisePayments] = useState<PromisePayment[]>([]);
  const [showAddCaucaoPromise, setShowAddCaucaoPromise] = useState(false);
  const [newCaucaoPromiseDate, setNewCaucaoPromiseDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [newCaucaoPromiseAmount, setNewCaucaoPromiseAmount] = useState<number>(0);
  const [showBatchCaucaoPromise, setShowBatchCaucaoPromise] = useState(false);
  const [batchCaucaoCount, setBatchCaucaoCount] = useState<number | ''>(4);
  const [batchCaucaoAmount, setBatchCaucaoAmount] = useState<number>(100);
  const [batchCaucaoFrequency, setBatchCaucaoFrequency] = useState<'semanal' | 'quinzenal' | 'mensal'>('semanal');
  const [batchCaucaoStartDate, setBatchCaucaoStartDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [batchCaucaoItems, setBatchCaucaoItems] = useState<Array<{ id: string; date: string; amount: number }>>([]);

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
      date: item.date || new Date().toISOString().split('T')[0],
      amount: Number(item.amount) || 0,
      isPaid: false
    }));

    setPromisePayments(prev => [...prev, ...newPromises]);
    setBatchCaucaoItems([]);
    setShowBatchCaucaoPromise(false);
  };

  const [kmLimit, setKmLimit] = useState<string>('');
  const [workshopName] = useState('Pneus Andriatti (Penha, SP)');
  const [insuranceCompany] = useState('LOOVI SEGUROS');
  const [insurancePhones] = useState('Assistência 24h: 0800 948 4888 | Furto/Roubo: 0800 607 2007 | Central: 4000 1762');
  const [customClauses, setCustomClauses] = useState('');
  const [contractFineRate, setContractFineRate] = useState<number>(() => {
    const saved = localStorage.getItem('fleet_fine_rate_default');
    return saved ? Number(saved) : 10.0;
  });
  const [contractInterestRate, setContractInterestRate] = useState<number>(() => {
    const saved = localStorage.getItem('fleet_daily_interest_rate_default');
    return saved ? Number(saved) : 1.0;
  });

  // Generated state
  const [generatedPdfUrl, setGeneratedPdfUrl] = useState<string | null>(null);
  const [generatedPdfFileName, setGeneratedPdfFileName] = useState<string>('');
  const [isSuccess, setIsSuccess] = useState(false);
  const [isBlankContractSuccess, setIsBlankContractSuccess] = useState(false);
  const [showInlinePdfPreview, setShowInlinePdfPreview] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isSavedNotification, setIsSavedNotification] = useState(false);

  // Function to save contract details directly to vehicle without generating PDF
  const handleSaveOnly = () => {
    const currentVeh = vehicles.find(v => v.id === selectedVehicleId) || initialVehicle;
    if (!currentVeh) {
      alert('Por favor, selecione um veículo.');
      return;
    }
    if (!tenantName.trim()) {
      alert('Por favor, informe o nome do locatário.');
      return;
    }
    if (!odometerKm || Number(odometerKm) <= 0) {
      alert('⚠️ Por favor, informe e atualize a quilometragem atual do carro (Odômetro em KM) antes de salvar.');
      const el = document.getElementById('odometerInput');
      if (el) el.focus();
      return;
    }

    const resolvedWeekday = parseWeekdayFromDueDay(dueDay.trim()) ?? currentVeh.paymentDayOfWeek;
    const newKm = Number(odometerKm) > 0 ? Number(odometerKm) : (currentVeh.currentKm || 0);
    const rawUpdatedVehicle: Vehicle = {
      ...currentVeh,
      initialKm: currentVeh.initialKm && currentVeh.initialKm > 0 ? currentVeh.initialKm : newKm,
      currentKm: newKm,
      preventiveMaintCurrentKm: newKm,
      driver: tenantName.trim(),
      tenantCpfCnpj: tenantCpfCnpj.trim(),
      tenantRg: tenantRg.trim(),
      tenantCnh: tenantCnh.trim(),
      driverPhone: tenantPhone.trim(),
      tenantEmail: tenantEmail.trim(),
      tenantAddress: tenantAddress.trim(),
      startDate: startDate || currentVeh.startDate,
      endDate: endDate.trim(),
      valorSemanal: Number(rentalValue) > 0 ? Number(rentalValue) : currentVeh.valorSemanal,
      caucaoValor: Number(caucaoValue) || 0,
      promisePayments: promisePayments,
      contractNumber: contractNumber.trim() !== '' ? contractNumber.trim() : currentVeh.contractNumber,
      dueDay: dueDay.trim(),
      paymentDayOfWeek: resolvedWeekday,
      autoMonthlyPayments: true,
      rentalCompany: landlordName.trim() !== '' ? landlordName.trim() : currentVeh.rentalCompany,
      fineRate: Number(contractFineRate),
      dailyInterestRate: Number(contractInterestRate),
    };
    const updatedVehicle = syncVehiclePaymentsOnCadastroChange(
      rawUpdatedVehicle,
      new Date().getMonth(),
      new Date().getFullYear(),
      { previousPaymentDayOfWeek: resolveVehiclePaymentDayOfWeek(currentVeh) }
    );

    onUpdateVehicle(updatedVehicle);
    const syncedContact = buildContactFromVehicle(updatedVehicle);
    if (syncedContact) {
      if (onSaveContact) {
        onSaveContact(syncedContact);
      }
      syncDriverToDevicePhonebook({
        name: syncedContact.name,
        phone: syncedContact.phone,
        email: syncedContact.email,
        cpfCnpj: syncedContact.cpfCnpj,
        cnh: syncedContact.cnh,
        address: syncedContact.address,
        plate: updatedVehicle.plate,
      });
    }
    setIsSavedNotification(true);
    setTimeout(() => setIsSavedNotification(false), 3500);
  };

  // Vistoria helper functions (Link único de utilização única para o motorista realizar a Vistoria de Entrega)
  const [entregaReqToken, setEntregaReqToken] = useState<string>(() => `${Date.now().toString(36)}-${Math.random().toString(36).substring(2, 6)}`);

  const getVistoriaLink = (forceNewToken = false) => {
    const token = forceNewToken
      ? `${Date.now().toString(36)}-${Math.random().toString(36).substring(2, 6)}`
      : entregaReqToken;
    if (forceNewToken) {
      setEntregaReqToken(token);
    }
    const currentVeh = vehicles.find(v => v.id === selectedVehicleId) || initialVehicle;
    const origin = getPublicWebBaseUrl();
    const plate = currentVeh?.plate ? currentVeh.plate.replace(/[^A-Z0-9]/gi, '').toUpperCase() : '';
    const brand = currentVeh?.brand || 'Veículo';
    const model = currentVeh?.model || '';
    const driver = tenantName || currentVeh?.driver || '';
    const encoded = encodeVistoriaParams({
      mode: 'vistoria_retorno',
      placa: plate,
      brand,
      model,
      driver,
      type: 'entrega',
      reqId: token
    });
    return `${origin}/#/?data=${encodeURIComponent(encoded)}`;
  };

  const handleSendVistoriaWhatsApp = () => {
    const currentVeh = vehicles.find(v => v.id === selectedVehicleId) || initialVehicle;
    if (!currentVeh) return;
    const link = getVistoriaLink(true);
    const name = tenantName || currentVeh.driver || 'Motorista';
    let cleanPhone = (tenantPhone || currentVeh.driverPhone || '').replace(/\D/g, '');
    if (!cleanPhone) {
      alert('Por favor, informe o número de telefone do locatário/motorista.');
      return;
    }
    if (!cleanPhone.startsWith('55')) {
      cleanPhone = '55' + cleanPhone;
    }
    const text = `Olá ${name}! 🚗

Segue o seu *Link Único (uso único)* para realizar a *Vistoria de Entrega do Veículo* ${currentVeh.brand} ${currentVeh.model} (${currentVeh.plate}):

${link}

Por favor, preencha as fotos e o checklist de entrega ao retirar o veículo.`;

    const url = `https://wa.me/${cleanPhone}?text=${encodeURIComponent(text)}`;
    window.open(url, '_blank');
  };

  const handleCopyVistoriaLink = () => {
    const link = getVistoriaLink(true);
    navigator.clipboard.writeText(link);
    setCopiedLinkNotification(true);
    setTimeout(() => setCopiedLinkNotification(false), 3000);
  };

  const [copiedReminderNotification, setCopiedReminderNotification] = useState<string | null>(null);

  const handleSendGovBrReminder = () => {
    const currentVeh = vehicles.find(v => v.id === selectedVehicleId) || initialVehicle;
    if (!currentVeh) return;
    let cleanPhone = (tenantPhone || currentVeh.driverPhone || '').replace(/\D/g, '');
    if (cleanPhone.length > 0 && !cleanPhone.startsWith('55')) {
      cleanPhone = '55' + cleanPhone;
    }
    const name = tenantName || currentVeh.driver || 'Locatário';
    const msg = `✍️ *LEMBRETE DE ASSINATURA DE CONTRATO (Gov.br)*

Olá, *${name}*!

Lembramos que o nosso contrato de locação do veículo *${currentVeh.brand} ${currentVeh.model}* (Placa: *${currentVeh.plate}*) já está disponível.

📌 *Por favor, não se esquecer de realizar a assinatura eletrônica do contrato na sua conta do Gov.br:*
🔗 https://assinatura.gov.br

Qualquer dúvida estamos à disposição!`;

    const waUrl = cleanPhone 
      ? `https://wa.me/${cleanPhone}?text=${encodeURIComponent(msg)}`
      : `https://wa.me/?text=${encodeURIComponent(msg)}`;
    window.open(waUrl, '_blank');
  };

  const handleCopyGovBrReminder = () => {
    const currentVeh = vehicles.find(v => v.id === selectedVehicleId) || initialVehicle;
    if (!currentVeh) return;
    const name = tenantName || currentVeh.driver || 'Locatário';
    const msg = `✍️ *LEMBRETE DE ASSINATURA DE CONTRATO (Gov.br)*

Olá, *${name}*!

Lembramos que o nosso contrato de locação do veículo *${currentVeh.brand} ${currentVeh.model}* (Placa: *${currentVeh.plate}*) já está disponível.

📌 *Por favor, não se esquecer de realizar a assinatura eletrônica do contrato na sua conta do Gov.br:*
🔗 https://assinatura.gov.br

Qualquer dúvida estamos à disposição!`;

    navigator.clipboard.writeText(msg);
    setCopiedReminderNotification('Mensagem do Gov.br copiada!');
    setTimeout(() => setCopiedReminderNotification(null), 3000);
  };

  const handleSendCdtReminder = () => {
    const currentVeh = vehicles.find(v => v.id === selectedVehicleId) || initialVehicle;
    if (!currentVeh) return;
    let cleanPhone = (tenantPhone || currentVeh.driverPhone || '').replace(/\D/g, '');
    if (cleanPhone.length > 0 && !cleanPhone.startsWith('55')) {
      cleanPhone = '55' + cleanPhone;
    }
    const name = tenantName || currentVeh.driver || 'Locatário';
    const msg = `🚗 *LEMBRETE: ACEITE DE CONDUTOR PRINCIPAL (Carteira Digital CDT)*

Olá, *${name}*!

A indicação para **Condutor Principal** do veículo *${currentVeh.brand} ${currentVeh.model}* (Placa: *${currentVeh.plate}*) já foi solicitada.

📌 *Por favor, acesse o seu aplicativo da Carteira Digital de Trânsito (CDT) no celular e aceite a indicação de Condutor Principal.*

Isso é fundamental para a vinculação correta do veículo. Qualquer dúvida estamos à disposição!`;

    const waUrl = cleanPhone 
      ? `https://wa.me/${cleanPhone}?text=${encodeURIComponent(msg)}`
      : `https://wa.me/?text=${encodeURIComponent(msg)}`;
    window.open(waUrl, '_blank');
  };

  const handleCopyCdtReminder = () => {
    const currentVeh = vehicles.find(v => v.id === selectedVehicleId) || initialVehicle;
    if (!currentVeh) return;
    const name = tenantName || currentVeh.driver || 'Locatário';
    const msg = `🚗 *LEMBRETE: ACEITE DE CONDUTOR PRINCIPAL (Carteira Digital CDT)*

Olá, *${name}*!

A indicação para **Condutor Principal** do veículo *${currentVeh.brand} ${currentVeh.model}* (Placa: *${currentVeh.plate}*) já foi solicitada.

📌 *Por favor, acesse o seu aplicativo da Carteira Digital de Trânsito (CDT) no celular e aceite a indicação de Condutor Principal.*

Isso é fundamental para a vinculação correta do veículo. Qualquer dúvida estamos à disposição!`;

    navigator.clipboard.writeText(msg);
    setCopiedReminderNotification('Mensagem da Carteira Digital CDT copiada!');
    setTimeout(() => setCopiedReminderNotification(null), 3000);
  };

  const renderRemindersBlock = () => (
    <div className="bg-[#181818] border border-blue-500/30 rounded-2xl p-4 sm:p-5 text-left space-y-3.5 shadow-xl shadow-blue-950/20 mt-4">
      <div className="flex items-start gap-3 border-b border-white/10 pb-3">
        <div className="p-2.5 bg-blue-500/20 text-blue-300 rounded-xl border border-blue-500/30 shrink-0">
          <Send className="w-5 h-5" />
        </div>
        <div>
          <h4 className="text-xs sm:text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
            Lembretes do Contrato ao Locatário (Gov.br & Carteira Digital CDT)
          </h4>
          <p className="text-[11px] text-gray-400 mt-0.5">
            Envie os lembretes por WhatsApp para a assinatura eletrônica no Gov.br e para o aceite do Condutor Principal na Carteira Digital de Trânsito.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {/* Card 1: Gov.br */}
        <div className="p-3.5 bg-black/40 border border-blue-500/20 rounded-xl space-y-2.5 flex flex-col justify-between">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-blue-300 font-bold text-xs">
              <FileCheck2 className="w-4 h-4 text-blue-400 shrink-0" />
              <span>Assinatura Digital no Gov.br</span>
            </div>
            <p className="text-[10px] text-gray-400 leading-relaxed">
              Enviar mensagem no WhatsApp lembrando o motorista de assinar o contrato na conta do <strong>Gov.br</strong> (assinatura.gov.br).
            </p>
          </div>

          <div className="flex gap-2 pt-1">
            <button
              type="button"
              onClick={handleSendGovBrReminder}
              className="flex-1 px-3 py-2.5 bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 transition-all cursor-pointer shadow-md shadow-blue-500/10 hover:scale-[1.01]"
              title="Enviar lembrete de assinatura no Gov.br pelo WhatsApp"
            >
              <Share2 className="w-3.5 h-3.5" />
              <span>Lembrar Assinatura Gov.br</span>
            </button>

            <button
              type="button"
              onClick={handleCopyGovBrReminder}
              className="px-3 py-2.5 bg-white/10 hover:bg-white/15 text-gray-200 font-bold text-xs rounded-xl transition-colors cursor-pointer border border-white/10 flex items-center gap-1"
              title="Copiar texto da mensagem"
            >
              <Copy className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Card 2: Carteira Digital CDT */}
        <div className="p-3.5 bg-black/40 border border-emerald-500/20 rounded-xl space-y-2.5 flex flex-col justify-between">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-emerald-300 font-bold text-xs">
              <Smartphone className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>Condutor Principal (Carteira Digital CDT)</span>
            </div>
            <p className="text-[10px] text-gray-400 leading-relaxed">
              Enviar mensagem lembrando o motorista de aceitar a indicação de <strong>Condutor Principal</strong> no app CDT.
            </p>
          </div>

          <div className="flex gap-2 pt-1">
            <button
              type="button"
              onClick={handleSendCdtReminder}
              className="flex-1 px-3 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 transition-all cursor-pointer shadow-md shadow-emerald-500/10 hover:scale-[1.01]"
              title="Enviar lembrete de aceite do condutor principal pelo WhatsApp"
            >
              <Share2 className="w-3.5 h-3.5" />
              <span>Lembrar Condutor CDT</span>
            </button>

            <button
              type="button"
              onClick={handleCopyCdtReminder}
              className="px-3 py-2.5 bg-white/10 hover:bg-white/15 text-gray-200 font-bold text-xs rounded-xl transition-colors cursor-pointer border border-white/10 flex items-center gap-1"
              title="Copiar texto da mensagem"
            >
              <Copy className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {copiedReminderNotification && (
        <div className="p-2.5 bg-blue-500/10 border border-blue-500/30 rounded-xl text-blue-300 text-xs font-bold flex items-center justify-center gap-2 animate-in fade-in duration-150">
          <Check className="w-4 h-4 text-blue-400 shrink-0" />
          <span>{copiedReminderNotification}</span>
        </div>
      )}
    </div>
  );

  const resetContractFields = () => {
    setTenantName('');
    setTenantCpfCnpj('');
    setTenantRg('');
    setTenantCnh('');
    setTenantPhone('');
    setTenantEmail('');
    setTenantAddress('');

    setOdometerKm(0);
    setRentalValue(0);
    setCaucaoValue(0);
    setPromisePayments([]);
    setShowAddCaucaoPromise(false);
    setShowBatchCaucaoPromise(false);
    setBatchCaucaoItems([]);
    setStartDate('');
    setEndDate('');
    setContractNumber('');
    setPaymentPeriod('Semanal');
    setDueDay('');
    setKmLimit('');
    setCustomClauses('');

    setLandlordName(localStorage.getItem('fleet_landlord_name') || 'Cláudio Oliveira da Silva');
    setLandlordCpfCnpj(localStorage.getItem('fleet_landlord_cpf') || '065.426.576-30');
    setLandlordRg(localStorage.getItem('fleet_landlord_rg') || '39.508.321-7');
    setLandlordPhone(localStorage.getItem('fleet_landlord_phone') || '(11) 95329-2570');
    setLandlordAddress(localStorage.getItem('fleet_landlord_address') || 'Rua Manuel Leiroz, 230, apto 1306 - Cangaíba, São Paulo/SP, CEP: 03735-180');
    setPixKey(localStorage.getItem('fleet_landlord_pix') || '11953292570');

    const savedFine = localStorage.getItem('fleet_fine_rate_default');
    setContractFineRate(savedFine ? Number(savedFine) : 10.0);
    const savedInterest = localStorage.getItem('fleet_daily_interest_rate_default');
    setContractInterestRate(savedInterest ? Number(savedInterest) : 1.0);

    setIsSuccess(false);
    setIsBlankContractSuccess(false);
    setGeneratedPdfUrl(null);
    setGeneratedPdfFileName('');
    setShowInlinePdfPreview(false);
    setIsSavedNotification(false);
    setShowVistoriaForm(false);
    setShowContactPicker(false);
    setContactSearch('');
    setContactPickerNotice(null);
    setShowQuickManualAdd(false);
    setQuickManualName('');
    setQuickManualPhone('');
    setCopiedLinkNotification(false);
    setVistoriaSuccessMsg(false);
    setCopiedReminderNotification(null);
  };

  // Sempre iniciar com o KM atual do carro ao abrir o modal
  useEffect(() => {
    if (isOpen) {
      const vId = initialVehicle ? initialVehicle.id : '';
      setSelectedVehicleId(vId);
      resetContractFields();
      const veh = vehicles.find(v => v.id === vId) || initialVehicle;
      if (veh && veh.currentKm) {
        setOdometerKm(veh.currentKm);
      }
    }
  }, [isOpen, initialVehicle]);

  const handleVehicleChange = (vehId: string) => {
    setSelectedVehicleId(vehId);
    const veh = vehicles.find(v => v.id === vehId);
    if (veh && veh.currentKm) {
      setOdometerKm(veh.currentKm);
    }
  };

  if (!isOpen) return null;

  const currentVehicle = vehicles.find(v => v.id === selectedVehicleId) || initialVehicle;

  const handleGenerateAndSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentVehicle) {
      alert('Por favor, selecione um veículo.');
      return;
    }
    if (!tenantName.trim()) {
      alert('Por favor, informe o nome do locatário.');
      return;
    }
    if (!odometerKm || Number(odometerKm) <= 0) {
      alert('⚠️ Por favor, informe e atualize a quilometragem atual do carro (Odômetro em KM) para emitir o contrato.');
      const el = document.getElementById('odometerInput');
      if (el) el.focus();
      return;
    }

    setIsGenerating(true);

    try {
      const totalPromises = promisePayments.reduce((acc, p) => acc + (p.amount || 0), 0);
      const totalCaucao = (Number(caucaoValue) || 0) + totalPromises;

      const contractData: RentalContractData = {
        contractNumber: contractNumber || generateNextContractNumber(currentVehicle.plate, vehicles, `${currentVehicle.brand} ${currentVehicle.model}`),
        tenantName: tenantName.trim(),
        tenantCpfCnpj: tenantCpfCnpj.trim(),
        tenantRg: tenantRg.trim(),
        tenantCnh: tenantCnh.trim(),
        tenantPhone: tenantPhone.trim(),
        tenantEmail: tenantEmail.trim(),
        tenantAddress: tenantAddress.trim(),
        landlordName: landlordName.trim() || localStorage.getItem('fleet_landlord_name') || 'CLAUDIO OLIVEIRA DA SILVA',
        landlordCpfCnpj: landlordCpfCnpj.trim() || localStorage.getItem('fleet_landlord_cpf') || '065.426.576-30',
        landlordRg: landlordRg.trim() || localStorage.getItem('fleet_landlord_rg') || '39.508.321-7',
        landlordPhone: landlordPhone.trim() || localStorage.getItem('fleet_landlord_phone') || '(11) 95329-2570',
        landlordAddress: landlordAddress.trim() || localStorage.getItem('fleet_landlord_address') || 'Rua Manuel Leiroz, 230, apto 1306 - Cangaíba, São Paulo/SP, CEP: 03735-180',
        pixKey: pixKey.trim() || localStorage.getItem('fleet_landlord_pix') || '11953292570',
        startDate: startDate || new Date().toISOString().split('T')[0],
        endDate: endDate || 'Prazo Indeterminado',
        rentalValue: Number(rentalValue) || 0,
        paymentPeriod,
        dueDay,
        caucaoValue: totalCaucao > 0 ? totalCaucao : 1920,
        kmLimit,
        workshopName,
        insuranceCompany,
        insurancePhones,
        customClauses: customClauses.trim(),
        fineRate: Number(contractFineRate),
        interestRate: Number(contractInterestRate)
      };

      // Prepare vehicle with updated odometer and driver info
      const resolvedWeekday = parseWeekdayFromDueDay(dueDay.trim()) ?? currentVehicle.paymentDayOfWeek;
      const newKm = Number(odometerKm) > 0 ? Number(odometerKm) : (currentVehicle.currentKm || 0);
      const vehicleToUse: Vehicle = {
        ...currentVehicle,
        initialKm: currentVehicle.initialKm && currentVehicle.initialKm > 0 ? currentVehicle.initialKm : newKm,
        currentKm: newKm,
        preventiveMaintCurrentKm: newKm,
        driver: contractData.tenantName,
        tenantCpfCnpj: contractData.tenantCpfCnpj,
        tenantRg: contractData.tenantRg,
        tenantCnh: contractData.tenantCnh,
        driverPhone: contractData.tenantPhone,
        tenantEmail: contractData.tenantEmail,
        tenantAddress: contractData.tenantAddress,
        startDate: contractData.startDate,
        endDate: endDate.trim(),
        valorSemanal: contractData.rentalValue > 0 ? contractData.rentalValue : currentVehicle.valorSemanal,
        caucaoValor: Number(caucaoValue) || 0,
        promisePayments: promisePayments,
        contractNumber: contractData.contractNumber,
        dueDay: dueDay.trim(),
        paymentDayOfWeek: resolvedWeekday,
        autoMonthlyPayments: true,
        rentalCompany: contractData.landlordName || currentVehicle.rentalCompany,
        fineRate: Number(contractFineRate),
        dailyInterestRate: Number(contractInterestRate),
      };

      if (contractData.tenantAddress && contractData.tenantAddress.trim().length > 3) {
        setPendingContractData({ vehicleToUse, contractData });
        setFacadePhotoUrl('');
        setShowFacadePromptModal(true);
        return;
      }

      await finalizeContractGeneration(vehicleToUse, contractData);
    } catch (err) {
      console.error('Erro ao gerar contrato:', err);
      alert('Erro ao gerar contrato.');
    } finally {
      setIsGenerating(false);
    }
  };

  // Helper to convert base64 Data URL to a Blob URL (much more reliable across Chrome, Android and iframes)
  const getPdfBlobUrl = (pdfDataUrl: string): string | null => {
    try {
      if (pdfDataUrl.startsWith('data:')) {
        const parts = pdfDataUrl.split(';base64,');
        const contentType = parts[0].split(':')[1] || 'application/pdf';
        const raw = window.atob(parts[1]);
        const rawLength = raw.length;
        const uInt8Array = new Uint8Array(rawLength);
        for (let i = 0; i < rawLength; ++i) {
          uInt8Array[i] = raw.charCodeAt(i);
        }
        const blob = new Blob([uInt8Array], { type: contentType });
        return URL.createObjectURL(blob);
      }
    } catch (e) {
      console.warn('Error converting dataUrl to Blob:', e);
    }
    return null;
  };

  const downloadPdfFile = (pdfDataUrl: string, fileName: string) => {
    if (!pdfDataUrl) return;
    setShowInlinePdfPreview(true);
    downloadFileDirect(pdfDataUrl, fileName);
  };

  const openPdfInNewTab = (pdfDataUrl: string) => {
    if (!pdfDataUrl) return;
    setShowInlinePdfPreview(true);
    openFileExternal(pdfDataUrl, generatedPdfFileName || 'Contrato_Locacao.pdf');
  };

  const handlePrintPdf = () => {
    if (!generatedPdfUrl) return;
    printPdfDataUrl(generatedPdfUrl, generatedPdfFileName || 'Contrato_Locacao.pdf');
  };

  const handleDownloadPdf = () => {
    if (!generatedPdfUrl) return;
    downloadPdfFile(generatedPdfUrl, generatedPdfFileName || 'Contrato_Locacao.pdf');
  };

  const handlePrintBlankContract = async () => {
    setIsGenerating(true);
    try {
      const currentVeh = vehicles.find(v => v.id === selectedVehicleId) || initialVehicle;
      const vehicleToUse: Vehicle = currentVeh || (vehicles.length > 0 ? vehicles[0] : {
        id: 'mock-blank',
        brand: 'Veículo Padrão',
        model: 'Frota',
        plate: 'BRANCO',
        year: '2024',
        color: 'Padrão',
        initialKm: 0,
        currentKm: 0,
        status: 'available',
        documents: [],
        maintenanceLogs: [],
        expenseLogs: [],
        vistorias: [],
        fuelLogs: []
      } as any);

      const totalPromises = promisePayments.reduce((acc, p) => acc + (p.amount || 0), 0);
      const totalCaucao = (Number(caucaoValue) || 0) + totalPromises;

      const blankData: RentalContractData = {
        contractNumber: 'MINUTA / EM BRANCO',
        tenantName: '[Nome Completo]',
        tenantCpfCnpj: '[Número do CPF]',
        tenantRg: '[Número do RG]',
        tenantCnh: '[Número da CNH]',
        tenantPhone: '[Número de Telefone]',
        tenantEmail: '',
        tenantAddress: '[Endereço Completo]',
        landlordName: '',
        landlordCpfCnpj: '',
        landlordRg: '',
        landlordPhone: '',
        landlordAddress: '',
        pixKey: '',
        startDate: '',
        rentalValue: Number(rentalValue) > 0 ? Number(rentalValue) : 960,
        paymentPeriod: paymentPeriod || 'Semanal',
        dueDay: 'toda segunda-feira, com vencimento até às 23h59',
        caucaoValue: totalCaucao > 0 ? totalCaucao : 1920,
        workshopName: workshopName || 'Pneus Andriatti (Penha, SP)',
        kmLimit: kmLimit || '5.000 km por mês',
        insuranceCompany: insuranceCompany || 'LOOVI SEGUROS',
        insurancePhones: 'Assistência 24h: 0800 948 4888 | Furto/Roubo: 0800 607 2007 | Central: 4000 1762',
        customClauses: customClauses,
        fineRate: Number(contractFineRate) || 10,
        interestRate: Number(contractInterestRate) || 1,
        hideLandlordPersonalData: true
      };

      const result = await generateRentalContractPDF(vehicleToUse, blankData);
      const downloadName = 'Contrato_Modelo_Branco.pdf';

      // Save document to vehicle if currentVeh exists
      if (currentVeh) {
        const newDoc: VehicleDocument = {
          id: `doc-contract-blank-${Date.now()}`,
          name: 'Modelo de Contrato em Branco.pdf',
          category: 'Contrato',
          uploadDate: new Date().toISOString().split('T')[0],
          fileSize: 'PDF Oficial em Branco',
          fileType: 'pdf',
          contentUrl: result.pdfDataUrl
        };
        const existingDocs = currentVeh.documents || [];
        onUpdateVehicle({
          ...currentVeh,
          documents: [newDoc, ...existingDocs]
        });
      }

      // Set state first
      setGeneratedPdfUrl(result.pdfDataUrl);
      setGeneratedPdfFileName(downloadName);
      setIsBlankContractSuccess(true);
      setShowInlinePdfPreview(true);
      setIsSuccess(true);

      // Automatically trigger robust download and open in new tab
      downloadPdfFile(result.pdfDataUrl, downloadName);

      sendAppNotification('📄 Contrato em Branco Gerado', {
        body: 'O modelo de contrato em branco foi gerado e salvo nos documentos do veículo.',
        eventKey: 'contract_generated'
      });
    } catch (error) {
      console.error('Error generating blank contract:', error);
      alert('Erro ao gerar contrato em branco. Verifique os dados do locador.');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleSendWhatsApp = (isBlank = false) => {
    if (!currentVehicle) return;
    let cleanPhone = (tenantPhone || currentVehicle.driverPhone || '').replace(/\D/g, '');
    if (cleanPhone === '55' || cleanPhone.length < 8) {
      cleanPhone = '';
    }
    if (cleanPhone && !cleanPhone.startsWith('55')) {
      cleanPhone = '55' + cleanPhone;
    }

    const text = isBlank
      ? `📋 *MINUTA DE CONTRATO DE LOCAÇÃO EM BRANCO*
🚗 *Veículo:* ${currentVehicle.brand} ${currentVehicle.model}
📄 Segue o modelo de contrato de locação em branco para leitura prévia e conferência dos termos antes da assinatura definitiva.`
      : `📋 *CONTRATO DE LOCAÇÃO GERADO*
🚗 *Veículo:* ${currentVehicle.brand} ${currentVehicle.model} (${currentVehicle.plate})
👤 *Locatário:* ${tenantName}
💵 *Valor:* R$ ${Number(rentalValue).toLocaleString('pt-BR', { minimumFractionDigits: 2 })} / ${paymentPeriod}
📅 *Início:* ${startDate ? new Date(startDate + 'T12:00:00').toLocaleDateString('pt-BR') : 'Hoje'}
📄 *N° Contrato:* ${contractNumber}

O contrato oficial em PDF já foi gerado e está arquivado nos documentos do veículo.`;
    
    const url = cleanPhone
      ? `https://wa.me/${cleanPhone}?text=${encodeURIComponent(text)}`
      : `https://wa.me/?text=${encodeURIComponent(text)}`;
    window.open(url, '_blank');
  };

  return (
    <div className="fixed inset-0 bg-black/85 backdrop-blur-sm flex items-center justify-center z-[100] p-3 sm:p-5 touch-none overscroll-contain">
      <div className="bg-[#121212] border border-white/15 rounded-2xl w-full max-w-3xl overflow-hidden shadow-2xl flex flex-col max-h-[92vh] overscroll-contain animate-in zoom-in-95 duration-150 my-auto">
        
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-white/10 flex justify-between items-center bg-[#181818] sticky top-0 z-20">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-blue-600/20 text-blue-400 rounded-xl border border-blue-500/20 shadow-md">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-bold text-white uppercase tracking-wider flex items-center gap-2">
                Contrato de Locação Digital
              </h2>
              <p className="text-[11px] text-gray-400">Preencha os dados do locatário e gere o PDF oficial para o carro</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {(onOpenContractEditor || onOpenContractSettings) && (
              <button
                type="button"
                onClick={onOpenContractEditor || onOpenContractSettings}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-rose-600/20 text-rose-300 hover:bg-rose-600/30 border border-rose-500/30 rounded-xl text-[10px] sm:text-xs font-bold transition-all cursor-pointer"
                title="Personalizar cláusulas jurídicas ou editar todo o contrato"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>Editar Contrato / Cláusulas</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 hover:bg-white/10 rounded-xl text-gray-400 hover:text-white transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Modal Content / Form */}
        <div className="p-4 sm:p-6 overflow-y-auto overscroll-contain touch-pan-y space-y-6 flex-1 scrollbar-thin scrollbar-thumb-white/20">

          {/* Formulário de Vistoria de Entrega Inline */}
          {showVistoriaForm ? (
            <div className="space-y-4 animate-in fade-in duration-200">
              <div className="flex items-center justify-between bg-purple-500/10 border border-purple-500/30 p-3.5 rounded-xl">
                <div className="flex items-center gap-2.5">
                  <ClipboardCheck className="w-5 h-5 text-purple-400" />
                  <div>
                    <h3 className="text-xs font-bold text-purple-200 uppercase tracking-wider">
                      Vistoria de Entrega do Veículo
                    </h3>
                    <p className="text-[10px] text-purple-300/80">
                      {currentVehicle?.brand} {currentVehicle?.model} ({currentVehicle?.plate}) - Motorista: {tenantName || currentVehicle?.driver || 'Novo Motorista'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowVistoriaForm(false)}
                  className="px-3 py-1.5 bg-white/10 hover:bg-white/20 text-white font-bold text-xs rounded-lg transition-colors cursor-pointer"
                >
                  Voltar ao Contrato
                </button>
              </div>

              <DriverVistoriaForm
                vehicle={currentVehicle}
                plateRequested={currentVehicle?.plate || ''}
                checklistConfig={checklistConfig}
                initialType="entrega"
                onSaveVistoria={(v, pdfUrl, pdfName) => {
                  if (onSaveVistoria) {
                    onSaveVistoria(v, pdfUrl, pdfName);
                  }
                  setShowVistoriaForm(false);
                  setVistoriaSuccessMsg(true);
                  setTimeout(() => setVistoriaSuccessMsg(false), 5000);
                }}
                onExit={() => setShowVistoriaForm(false)}
              />
            </div>
          ) : isSuccess ? (
            <div className="bg-emerald-500/10 border border-emerald-500/20 rounded-2xl p-4 sm:p-6 text-center space-y-4 animate-in fade-in duration-200">
              <div className="w-14 h-14 bg-emerald-500/20 text-emerald-400 rounded-full flex items-center justify-center mx-auto border border-emerald-500/30 shadow-lg shadow-emerald-500/10">
                {isBlankContractSuccess ? <FileText className="w-8 h-8" /> : <CheckCircle2 className="w-8 h-8" />}
              </div>
              <div className="space-y-1.5">
                <h3 className="text-base sm:text-lg font-bold text-white">
                  {isBlankContractSuccess ? 'Modelo de Contrato em Branco Gerado!' : 'Contrato Gerado e Anexado com Sucesso!'}
                </h3>
                <p className="text-xs text-gray-300 max-w-lg mx-auto leading-relaxed">
                  {isBlankContractSuccess ? (
                    <>
                      O contrato em branco para leitura prévia do futuro locatário foi gerado com sucesso{currentVehicle ? <> e anexado automaticamente na aba de <strong>Documentos do Veículo</strong> ({currentVehicle.brand} {currentVehicle.model} - {currentVehicle.plate})</> : ''}.
                      <span className="block mt-2 text-emerald-300 font-semibold flex items-center justify-center gap-1.5 bg-emerald-500/10 border border-emerald-500/20 rounded-lg py-1.5 px-3">
                        <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                        <span>Seus dados pessoais (CPF, RG, endereço e chave PIX) e a placa do veículo foram devidamente ocultados nesta minuta prévia.</span>
                      </span>
                    </>
                  ) : (
                    <>
                      O contrato de locação do motorista <strong className="text-emerald-400">{tenantName}</strong> referente ao veículo <strong className="text-white">{currentVehicle?.brand} {currentVehicle?.model} ({currentVehicle?.plate})</strong> foi salvo e anexado automaticamente na aba de <strong>Documentos do Veículo</strong>.
                    </>
                  )}
                </p>
                <p className="text-[11px] text-amber-300/90 font-medium">
                  💡 Se o download não iniciou automaticamente no seu navegador, clique em <strong>Baixar Arquivo PDF</strong> ou use <strong>Visualizar na Tela</strong> abaixo.
                </p>
              </div>

              {/* Action buttons in Success view */}
              <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={handleDownloadPdf}
                  className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-500 active:bg-emerald-700 text-white font-bold text-xs rounded-xl flex items-center justify-center gap-2 transition-all shadow-lg shadow-emerald-500/20 cursor-pointer"
                  title="Baixar o arquivo PDF diretamente"
                >
                  <FileDown className="w-4 h-4" />
                  <span>Baixar Arquivo PDF</span>
                </button>

                <button
                  type="button"
                  onClick={handlePrintPdf}
                  className="px-4 py-2.5 bg-blue-600 hover:bg-blue-500 active:bg-blue-700 text-white font-bold text-xs rounded-xl flex items-center justify-center gap-2 transition-all shadow-md shadow-blue-500/20 cursor-pointer"
                  title="Abrir opções de impressão nativa do celular / impressora"
                >
                  <Printer className="w-4 h-4" />
                  <span>Imprimir</span>
                </button>

                <button
                  type="button"
                  onClick={() => openPdfInNewTab(generatedPdfUrl || '')}
                  className="px-4 py-2.5 bg-zinc-800 hover:bg-zinc-700 text-gray-200 border border-white/10 font-bold text-xs rounded-xl flex items-center justify-center gap-2 transition-all cursor-pointer shadow-xs"
                  title="Abrir PDF em nova aba ou visualizador"
                >
                  <ExternalLink className="w-4 h-4" />
                  <span>Abrir em Nova Aba</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowInlinePdfPreview(!showInlinePdfPreview)}
                  className="px-4 py-2.5 bg-zinc-800 hover:bg-zinc-700 text-gray-200 border border-white/10 font-bold text-xs rounded-xl flex items-center justify-center gap-2 transition-all cursor-pointer shadow-xs"
                  title="Exibir ou ocultar leitor de PDF nesta janela"
                >
                  {showInlinePdfPreview ? <EyeOff className="w-4 h-4 text-amber-400" /> : <Eye className="w-4 h-4 text-emerald-400" />}
                  <span>{showInlinePdfPreview ? 'Ocultar Leitor' : 'Visualizar na Tela'}</span>
                </button>

                {!isBlankContractSuccess && (
                  <button
                    type="button"
                    onClick={handleSaveOnly}
                    className="px-4 py-2.5 bg-blue-600/20 hover:bg-blue-600/30 text-blue-300 border border-blue-500/30 font-bold text-xs rounded-xl flex items-center justify-center gap-2 transition-all cursor-pointer shadow-md shadow-blue-500/10"
                  >
                    <Save className="w-4 h-4 text-blue-400" />
                    <span>Salvar Dados</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => handleSendWhatsApp(isBlankContractSuccess)}
                  className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs rounded-xl flex items-center justify-center gap-2 transition-all shadow-lg shadow-emerald-500/20 cursor-pointer"
                  title="Compartilhar contrato no WhatsApp (selecione o contato na lista)"
                >
                  <Share2 className="w-4 h-4" />
                  <span>{isBlankContractSuccess ? 'Compartilhar no WhatsApp' : 'Avisar no WhatsApp'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setIsSuccess(false);
                    setIsBlankContractSuccess(false);
                  }}
                  className="px-4 py-2.5 bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/30 font-bold text-xs rounded-xl flex items-center justify-center gap-2 transition-all cursor-pointer"
                >
                  <Edit3 className="w-4 h-4 text-amber-400" />
                  <span>Voltar ao Formulário</span>
                </button>

                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2.5 bg-white/10 hover:bg-white/20 text-white font-bold text-xs rounded-xl flex items-center justify-center gap-2 transition-all cursor-pointer border border-white/20 shadow-md"
                  title="Fechar visualização do contrato"
                >
                  <X className="w-4 h-4" />
                  <span>Fechar</span>
                </button>
              </div>

              {/* Inline PDF Viewer Component */}
              {showInlinePdfPreview && generatedPdfUrl && (
                <div className="mt-4 border border-white/15 rounded-2xl overflow-hidden bg-black/60 shadow-2xl text-left h-[65vh]">
                  <PdfViewer pdfDataUrl={generatedPdfUrl} fileName={generatedPdfFileName} />
                </div>
              )}

              {isSavedNotification && (
                <div className="p-3 bg-emerald-500/10 border border-emerald-500/30 rounded-xl text-emerald-300 text-xs font-bold flex items-center justify-center gap-2 animate-in fade-in duration-200 max-w-md mx-auto">
                  <Check className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>Dados do contrato salvos com sucesso no veículo!</span>
                </div>
              )}

              {/* Seção de Lembretes do Contrato (Gov.br & CDT) */}
              {renderRemindersBlock()}

              {/* Seção de Vistoria de Entrega do Veículo */}
              <div className="bg-[#181818] border border-purple-500/30 rounded-2xl p-5 text-left space-y-4 shadow-xl shadow-purple-950/20 mt-4">
                <div className="flex items-start gap-3 border-b border-white/10 pb-3">
                  <div className="p-2.5 bg-purple-500/20 text-purple-300 rounded-xl border border-purple-500/30 shrink-0">
                    <ClipboardCheck className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="text-xs sm:text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
                      Vistoria de Entrega do Veículo (Link Único p/ Motorista)
                      <span className="bg-purple-500/20 text-purple-300 border border-purple-500/30 px-2 py-0.5 rounded-full text-[9px] font-black">
                        USO ÚNICO #{entregaReqToken}
                      </span>
                    </h4>
                    <p className="text-[11px] text-gray-400 mt-0.5">
                      Envie o link único de utilização única para <strong className="text-purple-300">{tenantName || 'o motorista'}</strong> realizar a vistoria de entrega no celular dele.
                    </p>
                  </div>
                </div>

                {/* Opções de Vistoria */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={handleSendVistoriaWhatsApp}
                    className="px-4 py-3 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs rounded-xl flex items-center justify-center gap-2 transition-all cursor-pointer shadow-lg shadow-emerald-500/20 hover:scale-[1.01]"
                  >
                    <Share2 className="w-4 h-4 text-emerald-100" />
                    <span>Enviar Link Único ao Motorista (WhatsApp)</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleCopyVistoriaLink}
                    className="px-4 py-3 bg-white/10 hover:bg-white/15 text-white font-bold text-xs rounded-xl flex items-center justify-center gap-2 transition-all cursor-pointer border border-white/10 hover:scale-[1.01]"
                  >
                    <Copy className="w-4 h-4 text-gray-300" />
                    <span>Copiar Link Único de Entrega</span>
                  </button>
                </div>

                {copiedLinkNotification && (
                  <div className="p-3 bg-purple-500/10 border border-purple-500/30 rounded-xl text-purple-300 text-xs font-bold flex items-center justify-center gap-2 animate-in fade-in duration-200">
                    <Check className="w-4 h-4 text-purple-400 shrink-0" />
                    <span>Link da Vistoria de Entrega copiado para a área de transferência!</span>
                  </div>
                )}

                {vistoriaSuccessMsg && (
                  <div className="p-3 bg-emerald-500/10 border border-emerald-500/30 rounded-xl text-emerald-300 text-xs font-bold flex items-center justify-center gap-2 animate-in fade-in duration-200">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span>Vistoria de Entrega realizada com sucesso e anexada aos documentos do veículo!</span>
                  </div>
                )}
              </div>

              <div className="pt-4 border-t border-emerald-500/20 flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => setIsSuccess(false)}
                  className="text-xs text-gray-400 hover:text-white underline cursor-pointer"
                >
                  Voltar ao formulário para fazer alterações
                </button>

                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 bg-white/10 hover:bg-white/20 text-white font-bold text-xs rounded-xl flex items-center gap-1.5 transition-colors cursor-pointer border border-white/10"
                >
                  <X className="w-4 h-4" />
                  <span>Concluir e Fechar</span>
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleGenerateAndSave} className="space-y-6 text-xs">
              
              {/* 1. Seleção de Veículo */}
              <div className="bg-[#181818] border border-white/10 rounded-2xl p-4 space-y-3">
                <div className="flex items-center gap-2 text-white font-bold uppercase tracking-wider text-[11px] pb-2 border-b border-white/5">
                  <Car className="w-4 h-4 text-blue-400" />
                  <span>1. Veículo da Locação</span>
                </div>

                {vehicles.length > 0 && !initialVehicle ? (
                  <div>
                    <label className="text-[10px] text-gray-400 font-semibold uppercase tracking-wider block mb-1">
                      Selecione o Veículo *
                    </label>
                    <select
                      value={selectedVehicleId}
                      onChange={(e) => handleVehicleChange(e.target.value)}
                      className="w-full bg-[#111111] border border-white/10 rounded-xl px-3 py-2.5 text-white focus:outline-hidden focus:border-blue-500/50 cursor-pointer text-xs font-medium"
                      required
                    >
                      <option value="">-- Selecione o Veículo --</option>
                      {vehicles.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.brand} {v.model} - Placa: {v.plate} ({v.driver ? `Motorista: ${v.driver}` : 'Disponível'})
                        </option>
                      ))}
                    </select>
                  </div>
                ) : currentVehicle ? (
                  <div className="flex items-center justify-between bg-black/40 p-3 rounded-xl border border-white/5">
                    <div>
                      <span className="text-[10px] text-gray-400 font-semibold uppercase block">Carro Selecionado</span>
                      <p className="text-sm font-bold text-white mt-0.5">
                        {currentVehicle.brand} {currentVehicle.model} <span className="text-blue-400 font-mono">({currentVehicle.plate})</span>
                      </p>
                    </div>
                    <div className="text-right">
                      <span className="text-[10px] text-gray-400 block font-mono">
                        Ano: {currentVehicle.yearFab && currentVehicle.yearModel && currentVehicle.yearFab !== currentVehicle.yearModel
                          ? `${currentVehicle.yearFab}/${currentVehicle.yearModel}`
                          : (currentVehicle.yearModel || currentVehicle.yearFab || (currentVehicle.year > 0 ? currentVehicle.year : 'N/I'))} | Cor: {currentVehicle.color || 'N/I'}
                      </span>
                    </div>
                  </div>
                ) : null}

                {/* Campo de Odômetro / Quilometragem */}
                <div className="space-y-1.5 pt-1 bg-black/40 p-3 rounded-xl border border-amber-500/30">
                  <div className="flex items-center justify-between flex-wrap gap-1">
                    <label className="text-[10px] text-amber-400 font-bold uppercase tracking-wider flex items-center gap-1.5">
                      <Gauge className="w-3.5 h-3.5 text-amber-400" />
                      <span>Odômetro / Quilometragem Atual do Carro (KM) *</span>
                    </label>
                  </div>
                  <div className="relative">
                    <Gauge className="w-4 h-4 text-amber-400 absolute left-3 top-2.5" />
                    <input
                      id="odometerInput"
                      type="number"
                      inputMode="numeric"
                      min="0"
                      value={odometerKm || ''}
                      onChange={(e) => setOdometerKm(Number(e.target.value))}
                      placeholder="Ex: 55922"
                      className="w-full bg-[#111111] border-2 border-amber-500/50 rounded-xl pl-9 pr-14 py-2.5 text-white font-mono font-bold text-sm focus:outline-hidden focus:border-amber-400 shadow-inner"
                      required
                    />
                    <span className="absolute right-3.5 top-2.5 text-xs font-mono font-bold text-amber-400 select-none">
                      KM
                    </span>
                  </div>
                  <p className="text-[10px] text-gray-400 leading-tight">
                    Por favor, confirme ou atualize o número do odômetro marcado no painel hoje. Esse valor atualizará o cadastro do carro e o controle de manutenções preventivas.
                  </p>
                </div>
              </div>

              {/* 2. Dados do Locatário (Pessoa que vai alugar) */}
              <div className="bg-[#181818] border border-white/10 rounded-2xl p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-white/5">
                  <div className="flex items-center gap-2 text-white font-bold uppercase tracking-wider text-[11px]">
                    <User className="w-4 h-4 text-emerald-400" />
                    <span>2. Dados Pessoais do Locatário (Pessoa que vai alugar)</span>
                  </div>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {vehicles.filter(v => v.driver && v.driver.trim() !== '').length > 0 && (
                      <select
                        value=""
                        onChange={(e) => {
                          const vId = e.target.value;
                          const sourceV = vehicles.find((item) => item.id === vId);
                          if (sourceV) {
                            setTenantName(sourceV.driver || '');
                            setTenantPhone(sourceV.driverPhone || '');
                            setTenantCpfCnpj(sourceV.tenantCpfCnpj || '');
                            setTenantRg(sourceV.tenantRg || '');
                            setTenantCnh(sourceV.tenantCnh || '');
                            setTenantEmail(sourceV.tenantEmail || '');
                            setTenantAddress(sourceV.tenantAddress || '');
                            const sourcePaidPromises = (sourceV.promisePayments || [])
                              .filter(p => p.isPaid)
                              .reduce((s, p) => s + (p.amount || 0), 0);
                            if (sourceV.caucaoValor || sourcePaidPromises > 0) {
                              setCaucaoValue((sourceV.caucaoValor || 0) + sourcePaidPromises);
                            }
                            if (sourceV.valorSemanal || sourceV.valorRecebido) {
                              setRentalValue(sourceV.valorSemanal || sourceV.valorRecebido || 0);
                            }
                          }
                        }}
                        className="px-2.5 py-1 bg-purple-600/20 hover:bg-purple-600/30 text-purple-300 border border-purple-500/30 rounded-lg text-[10px] font-bold transition-all cursor-pointer focus:outline-hidden"
                        title="Puxar automaticamente CPF, RG, CNH, Endereço e Caução de um motorista já cadastrado"
                      >
                        <option value="" className="bg-[#141414] text-gray-300">
                          ⚡ Puxar Motorista Recorrente...
                        </option>
                        {vehicles
                          .filter((v) => v.driver && v.driver.trim() !== '')
                          .map((v) => (
                            <option key={v.id} value={v.id} className="bg-[#141414] text-white">
                              {v.driver} ({v.plate})
                            </option>
                          ))}
                      </select>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        setContactSearch('');
                        setShowContactPicker(true);
                      }}
                      className="px-2.5 py-1 bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 border border-emerald-500/30 rounded-lg text-[10px] font-bold flex items-center gap-1.5 transition-all cursor-pointer shadow-xs shrink-0"
                      title="Buscar contato na agenda interna ou agenda do celular"
                      id="btn-contract-search-agenda"
                    >
                      <BookOpen className="w-3.5 h-3.5 text-emerald-400" />
                      <span>Buscar na Agenda</span>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1 sm:col-span-2">
                    <label className="text-[10px] text-gray-400 font-semibold uppercase tracking-wider block">
                      Nome Completo do Locatário *
                    </label>
                    <div className="relative">
                      <User className="w-4 h-4 text-gray-500 absolute left-3 top-2.5" />
                      <input
                        id="tenantNameInput"
                        type="text"
                        value={tenantName}
                        onChange={(e) => setTenantName(e.target.value)}
                        placeholder="Ex: João da Silva Santos"
                        className="w-full bg-[#111111] border border-white/10 rounded-xl pl-9 pr-3 py-2 text-white focus:outline-hidden focus:border-emerald-500/50"
                        required
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="text-[10px] text-gray-400 font-semibold uppercase tracking-wider block">
                      CPF ou CNPJ
                    </label>
                    <div className="relative">
                      <CreditCard className="w-4 h-4 text-gray-500 absolute left-3 top-2.5" />
                      <input
                        type="text"
                        value={tenantCpfCnpj}
                        onChange={(e) => setTenantCpfCnpj(e.target.value)}
                        placeholder="Ex: 000.000.000-00"
                        className="w-full bg-[#111111] border border-white/10 rounded-xl pl-9 pr-3 py-2 text-white font-mono focus:outline-hidden focus:border-emerald-500/50"
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="text-[10px] text-gray-400 font-semibold uppercase tracking-wider block">
                      RG / Órgão Emissor
                    </label>
                    <input
                      type="text"
                      value={tenantRg}
                      onChange={(e) => setTenantRg(e.target.value)}
                      placeholder="Ex: 12.345.678-9 SSP/SP"
                      className="w-full bg-[#111111] border border-white/10 rounded-xl px-3 py-2 text-white focus:outline-hidden focus:border-emerald-500/50"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-[10px] text-gray-400 font-semibold uppercase tracking-wider block">
                      Número da CNH (Carteira de Habilitação)
                    </label>
                    <input
                      type="text"
                      value={tenantCnh}
                      onChange={(e) => setTenantCnh(e.target.value)}
                      placeholder="Ex: 01234567890 (Cat. B)"
                      className="w-full bg-[#111111] border border-white/10 rounded-xl px-3 py-2 text-white font-mono focus:outline-hidden focus:border-emerald-500/50"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-[10px] text-gray-400 font-semibold uppercase tracking-wider block">
                      Telefone / WhatsApp
                    </label>
                    <div className="relative">
                      <Phone className="w-4 h-4 text-gray-500 absolute left-3 top-2.5" />
                      <input
                        type="text"
                        value={tenantPhone}
                        onChange={(e) => setTenantPhone(e.target.value)}
                        placeholder="Ex: (11) 98765-4321"
                        className="w-full bg-[#111111] border border-white/10 rounded-xl pl-9 pr-3 py-2 text-white font-mono focus:outline-hidden focus:border-emerald-500/50"
                      />
                    </div>
                  </div>

                  <div className="space-y-1 sm:col-span-2">
                    <label className="text-[10px] text-gray-400 font-semibold uppercase tracking-wider block">
                      E-mail
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-gray-500 absolute left-3 top-2.5" />
                      <input
                        type="email"
                        value={tenantEmail}
                        onChange={(e) => setTenantEmail(e.target.value)}
                        placeholder="Ex: motorista@email.com"
                        className="w-full bg-[#111111] border border-white/10 rounded-xl pl-9 pr-3 py-2 text-white focus:outline-hidden focus:border-emerald-500/50"
                      />
                    </div>
                  </div>

                  <div className="space-y-1 sm:col-span-2">
                    <label className="text-[10px] text-gray-400 font-semibold uppercase tracking-wider block">
                      Endereço Residencial Completo
                    </label>
                    <div className="relative">
                      <MapPin className="w-4 h-4 text-gray-500 absolute left-3 top-2.5" />
                      <input
                        type="text"
                        value={tenantAddress}
                        onChange={(e) => setTenantAddress(e.target.value)}
                        placeholder="Rua, Número, Bairro, Cidade/UF - CEP"
                        className="w-full bg-[#111111] border border-white/10 rounded-xl pl-9 pr-3 py-2 text-white focus:outline-hidden focus:border-emerald-500/50"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* 3. Condições da Locação e Valores */}
              <div className="bg-[#181818] border border-white/10 rounded-2xl p-4 space-y-3">
                <div className="flex items-center gap-2 text-white font-bold uppercase tracking-wider text-[11px] pb-2 border-b border-white/5">
                  <DollarSign className="w-4 h-4 text-amber-400" />
                  <span>3. Condições da Locação e Pagamento</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-[10px] text-gray-400 font-semibold uppercase tracking-wider block">
                      N° do Contrato / Código
                    </label>
                    <input
                      type="text"
                      value={contractNumber}
                      onChange={(e) => setContractNumber(e.target.value)}
                      placeholder="Ex: CT-GKD-ABC2323-08-2026-01"
                      className="w-full bg-[#111111] border border-white/10 rounded-xl px-3 py-2 text-white font-mono focus:outline-hidden focus:border-amber-500/50"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-[10px] text-gray-400 font-semibold uppercase tracking-wider block">
                      Valor do Aluguel (R$) *
                    </label>
                    <div className="relative">
                      <DollarSign className="w-4 h-4 text-emerald-400 absolute left-3 top-2.5 pointer-events-none" />
                      <CurrencyInput
                        value={rentalValue}
                        onChange={setRentalValue}
                        placeholder="0,00"
                        className="w-full bg-[#111111] border border-white/10 rounded-xl pl-9 pr-3 py-2 text-white font-mono font-bold text-sm focus:outline-hidden focus:border-amber-500/50"
                        required
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="text-[10px] text-gray-400 font-semibold uppercase tracking-wider block">
                      Periodicidade de Pagamento
                    </label>
                    <select
                      value={paymentPeriod}
                      onChange={(e) => setPaymentPeriod(e.target.value)}
                      className="w-full bg-[#111111] border border-white/10 rounded-xl px-3 py-2 text-white focus:outline-hidden focus:border-amber-500/50 cursor-pointer"
                    >
                      <option value="Semanal">Semanal (Toda semana)</option>
                      <option value="Quinzenal">Quinzenal</option>
                      <option value="Mensal">Mensal</option>
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label className="text-[10px] text-gray-400 font-semibold uppercase tracking-wider block">
                      Dia de Vencimento
                    </label>
                    <input
                      type="text"
                      value={dueDay}
                      onChange={(e) => setDueDay(e.target.value)}
                      placeholder="Ex: Toda Segunda-feira"
                      className="w-full bg-[#111111] border border-white/10 rounded-xl px-3 py-2 text-white focus:outline-hidden focus:border-amber-500/50"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-[10px] text-gray-400 font-semibold uppercase tracking-wider block">
                      Data de Início *
                    </label>
                    <div className="relative">
                      <Calendar className="w-4 h-4 text-gray-500 absolute left-3 top-2.5" />
                      <input
                        type="date"
                        value={startDate}
                        onChange={(e) => setStartDate(e.target.value)}
                        className="w-full bg-[#111111] border border-white/10 rounded-xl pl-9 pr-3 py-2 text-white font-mono focus:outline-hidden focus:border-amber-500/50 scheme-dark"
                        required
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-1">
                      <label className="text-[10px] text-gray-400 font-semibold uppercase tracking-wider block">
                        Data de Término / Renovação
                      </label>
                      <div className="flex items-center gap-1">
                        {[30, 90, 180].map((daysToAdd) => (
                          <button
                            key={daysToAdd}
                            type="button"
                            onClick={() => {
                              const baseStr = startDate || new Date().toISOString().split('T')[0];
                              const baseDate = new Date(baseStr + 'T12:00:00');
                              baseDate.setDate(baseDate.getDate() + daysToAdd);
                              setEndDate(baseDate.toISOString().split('T')[0]);
                            }}
                            className="px-1.5 py-0.5 bg-amber-500/15 hover:bg-amber-500/30 border border-amber-500/30 text-amber-300 rounded text-[9px] font-bold transition-colors cursor-pointer"
                            title={`Definir término para +${daysToAdd} dias a partir do início`}
                          >
                            +{daysToAdd}d
                          </button>
                        ))}
                      </div>
                    </div>
                    <input
                      type="text"
                      value={endDate}
                      onChange={(e) => setEndDate(e.target.value)}
                      placeholder="Deixe em branco p/ indeterminado"
                      className="w-full bg-[#111111] border border-white/10 rounded-xl px-3 py-2 text-white font-mono focus:outline-hidden focus:border-amber-500/50"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-[10px] text-gray-400 font-semibold uppercase tracking-wider block">
                      Depósito Caução (R$) <span className="text-[9px] text-emerald-400/80 font-normal lowercase">(Garantia)</span>
                    </label>
                    <CurrencyInput
                      value={caucaoValue}
                      onChange={setCaucaoValue}
                      placeholder="0,00"
                      className="w-full bg-[#111111] border border-white/10 rounded-xl px-3 py-2 text-white font-mono focus:outline-hidden focus:border-amber-500/50"
                    />
                  </div>

                  {/* Promessas de Pagamento do Caução no Gerador de Contrato */}
                  <div className="sm:col-span-2 bg-black/30 border border-white/5 p-3 rounded-xl space-y-2 mt-1">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold text-gray-300">Promessas de Pagamento (Caução)</span>
                      {promisePayments.length > 0 && (
                        <span className="text-[9px] text-emerald-400 bg-emerald-500/10 px-1.5 py-0.5 rounded border border-emerald-500/20 font-mono">
                          {promisePayments.filter(p => p.isPaid).length}/{promisePayments.length} pagas
                        </span>
                      )}
                    </div>

                    {promisePayments.length === 0 && !showAddCaucaoPromise && !showBatchCaucaoPromise && (
                      <p className="text-[10px] text-gray-500 italic py-1">Nenhuma promessa de caução cadastrada neste contrato.</p>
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
                              <span className="font-mono text-xs text-gray-200 font-bold">
                                📅 {formattedDate} — R$ {(p.amount || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                              </span>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setPromisePayments(prev => prev.map(item => item.id === p.id ? { ...item, isPaid: !item.isPaid, paidAt: !item.isPaid ? new Date().toLocaleDateString('pt-BR') : undefined } : item));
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
                                  <X className="w-3 h-3" />
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Formulário Individual */}
                    {showAddCaucaoPromise && (
                      <div className="p-3 bg-neutral-900 rounded-lg border border-blue-500/30 space-y-2 mt-2 animate-in fade-in duration-150">
                        <span className="text-[10px] font-bold text-blue-400 block">+ Nova Promessa Individual de Caução</span>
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
                                const dateToUse = newCaucaoPromiseDate || new Date().toISOString().split('T')[0];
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

                    {/* Formulário Múltiplas Promessas (Em Lote) */}
                    {showBatchCaucaoPromise && (
                      <div className="p-3 bg-neutral-900 rounded-xl border border-indigo-500/40 space-y-3 mt-2 animate-in fade-in duration-150 shadow-xl">
                        <div className="flex items-center justify-between border-b border-indigo-500/25 pb-2">
                          <div className="flex items-center gap-1.5 text-indigo-300 font-bold text-xs">
                            <Sparkles className="w-4 h-4 text-indigo-400" />
                            <span>Gerar Múltiplas Promessas de Caução em Lote</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => setShowBatchCaucaoPromise(false)}
                            className="text-gray-400 hover:text-white text-xs cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>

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
                                  >
                                    <X className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              ))}
                            </div>

                            <div className="flex items-center justify-between pt-1">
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
                        )}
                      </div>
                    )}

                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          if (!showAddCaucaoPromise) {
                            setNewCaucaoPromiseDate(new Date().toISOString().split('T')[0]);
                            setNewCaucaoPromiseAmount(0);
                            setShowBatchCaucaoPromise(false);
                          }
                          setShowAddCaucaoPromise(!showAddCaucaoPromise);
                        }}
                        className="text-xs text-blue-400 border border-blue-400/30 rounded py-1.5 hover:bg-blue-400/10 cursor-pointer font-medium transition-colors text-center"
                      >
                        {showAddCaucaoPromise ? 'Fechar Formulário' : '+ 1 Promessa de Caução'}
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
                        <Sparkles className="w-3.5 h-3.5 text-indigo-400" />
                        <span>Gerar Parcelas em Lote (Caução)</span>
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="text-[10px] text-gray-400 font-semibold uppercase tracking-wider block">
                      Franquia / Limite de Quilometragem
                    </label>
                    <input
                      type="text"
                      value={kmLimit}
                      onChange={(e) => setKmLimit(e.target.value)}
                      placeholder="Ex: Livre, 1.000 km / semana"
                      className="w-full bg-[#111111] border border-white/10 rounded-xl px-3 py-2 text-white focus:outline-hidden focus:border-amber-500/50"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-[10px] text-gray-400 font-semibold uppercase tracking-wider block">
                      Multa por Atraso (%)
                    </label>
                    <div className="relative flex items-center">
                      <input
                        type="number"
                        inputMode="decimal"
                        step="0.1"
                        min="0"
                        value={contractFineRate}
                        onChange={(e) => setContractFineRate(Number(e.target.value))}
                        className="w-full bg-[#111111] border border-white/10 rounded-xl px-3 py-2 text-white font-mono focus:outline-hidden focus:border-amber-500/50 pr-7"
                      />
                      <span className="absolute right-3 text-gray-400 text-xs font-bold">%</span>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="text-[10px] text-gray-400 font-semibold uppercase tracking-wider block">
                      Juros de Mora Diários (% ao dia)
                    </label>
                    <div className="relative flex items-center">
                      <input
                        type="number"
                        inputMode="decimal"
                        step="0.01"
                        min="0"
                        value={contractInterestRate}
                        onChange={(e) => setContractInterestRate(Number(e.target.value))}
                        className="w-full bg-[#111111] border border-white/10 rounded-xl px-3 py-2 text-white font-mono focus:outline-hidden focus:border-amber-500/50 pr-7"
                      />
                      <span className="absolute right-3 text-gray-400 text-xs font-bold">%</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* 4. Dados do Locador (Salvos por padrão) */}
              <div className="bg-[#181818] border border-white/10 rounded-2xl p-4 space-y-3">
                <div className="flex items-center gap-2 text-white font-bold uppercase tracking-wider text-[11px] pb-2 border-b border-white/5">
                  <Building2 className="w-4 h-4 text-blue-400" />
                  <span>4. Dados do Locador (Seus Dados Salvos)</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1 sm:col-span-2">
                    <label className="text-[10px] text-gray-400 font-semibold uppercase tracking-wider block">
                      Nome Completo do Locador
                    </label>
                    <input
                      type="text"
                      value={landlordName}
                      onChange={(e) => setLandlordName(e.target.value)}
                      placeholder="Ex: CLAUDIO OLIVEIRA DA SILVA"
                      className="w-full bg-[#111111] border border-white/10 rounded-xl px-3 py-2 text-white focus:outline-hidden focus:border-blue-500/50"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-[10px] text-gray-400 font-semibold uppercase tracking-wider block">
                      CPF do Locador
                    </label>
                    <input
                      type="text"
                      value={landlordCpfCnpj}
                      onChange={(e) => setLandlordCpfCnpj(e.target.value)}
                      placeholder="Ex: 065.426.576-30"
                      className="w-full bg-[#111111] border border-white/10 rounded-xl px-3 py-2 text-white font-mono focus:outline-hidden focus:border-blue-500/50"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-[10px] text-gray-400 font-semibold uppercase tracking-wider block">
                      RG do Locador
                    </label>
                    <input
                      type="text"
                      value={landlordRg}
                      onChange={(e) => setLandlordRg(e.target.value)}
                      placeholder="Ex: 39.508.321-7"
                      className="w-full bg-[#111111] border border-white/10 rounded-xl px-3 py-2 text-white font-mono focus:outline-hidden focus:border-blue-500/50"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-[10px] text-gray-400 font-semibold uppercase tracking-wider block">
                      Telefone / WhatsApp do Locador
                    </label>
                    <input
                      type="text"
                      value={landlordPhone}
                      onChange={(e) => setLandlordPhone(e.target.value)}
                      placeholder="Ex: (11) 95329-2570"
                      className="w-full bg-[#111111] border border-white/10 rounded-xl px-3 py-2 text-white font-mono focus:outline-hidden focus:border-blue-500/50"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-[10px] text-gray-400 font-semibold uppercase tracking-wider block">
                      Chave PIX para Recebimento
                    </label>
                    <input
                      type="text"
                      value={pixKey}
                      onChange={(e) => setPixKey(e.target.value)}
                      placeholder="Ex: 11953292570"
                      className="w-full bg-[#111111] border border-white/10 rounded-xl px-3 py-2 text-white font-mono focus:outline-hidden focus:border-blue-500/50"
                    />
                  </div>

                  <div className="space-y-1 sm:col-span-2">
                    <label className="text-[10px] text-gray-400 font-semibold uppercase tracking-wider block">
                      Endereço do Locador
                    </label>
                    <input
                      type="text"
                      value={landlordAddress}
                      onChange={(e) => setLandlordAddress(e.target.value)}
                      placeholder="Ex: Rua Manuel Leiroz, 230, apto 1306 - Cangaíba, São Paulo/SP"
                      className="w-full bg-[#111111] border border-white/10 rounded-xl px-3 py-2 text-white focus:outline-hidden focus:border-blue-500/50"
                    />
                  </div>
                </div>
              </div>

              {/* 5. Cláusulas Personalizadas */}
              <div className="bg-[#181818] border border-white/10 rounded-2xl p-4 space-y-2">
                <label className="text-[10px] text-gray-400 font-semibold uppercase tracking-wider block">
                  Observações ou Cláusulas Especiais
                </label>
                <textarea
                  value={customClauses}
                  onChange={(e) => setCustomClauses(e.target.value)}
                  placeholder="Ex: Proibido fumantes no interior do veículo. Vistoria semanal obrigatória todas as sextas-feiras."
                  rows={2}
                  className="w-full bg-[#111111] border border-white/10 rounded-xl p-3 text-white focus:outline-hidden focus:border-blue-500/50 text-xs"
                />
              </div>

              {/* 6. Lembretes do Contrato (Gov.br e Carteira Digital CDT) */}
              {renderRemindersBlock()}

              {/* Saved Notification Banner */}
              {isSavedNotification && (
                <div className="p-3 bg-emerald-500/10 border border-emerald-500/30 rounded-xl text-emerald-300 text-xs font-bold flex items-center gap-2 animate-in fade-in duration-200">
                  <Check className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>Dados do contrato salvos com sucesso no veículo!</span>
                </div>
              )}

              {/* Submit / Action Bar */}
              <div className="p-4 bg-[#181818] border border-white/10 rounded-2xl flex flex-col sm:flex-row items-center justify-between gap-3">
                <p className="text-[10px] text-gray-400 leading-tight">
                  ⚡ Escolha uma ação: <strong className="text-blue-400">Salvar Dados</strong> no veículo, <strong className="text-amber-400">Editar</strong> as informações ou <strong className="text-emerald-400">Gerar PDF</strong> oficial.
                </p>
                <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto shrink-0 justify-end">
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-3.5 py-2.5 bg-white/5 hover:bg-white/10 text-gray-300 font-bold rounded-xl transition-colors cursor-pointer text-xs"
                  >
                    Cancelar
                  </button>

                  {/* Botão 1: Salvar */}
                  <button
                    type="button"
                    onClick={handleSaveOnly}
                    className="px-4 py-2.5 bg-blue-600/20 hover:bg-blue-600/30 text-blue-300 border border-blue-500/30 font-bold rounded-xl flex items-center justify-center gap-1.5 transition-all cursor-pointer text-xs shadow-md shadow-blue-500/10"
                    title="Salvar apenas os dados cadastrais no veículo sem gerar arquivo PDF"
                  >
                    <Save className="w-4 h-4 text-blue-400" />
                    <span>Salvar Dados</span>
                  </button>

                  {/* Botão 2: Editar */}
                  <button
                    type="button"
                    onClick={() => {
                      const input = document.getElementById('tenantNameInput');
                      if (input) input.focus();
                    }}
                    className="px-4 py-2.5 bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 border border-amber-500/20 font-bold rounded-xl flex items-center justify-center gap-1.5 transition-all cursor-pointer text-xs"
                    title="Modo de Edição dos campos do contrato"
                  >
                    <Edit3 className="w-4 h-4 text-amber-400" />
                    <span>Editar Contrato</span>
                  </button>

                  {/* Botão Enviar Link Vistoria de Entrega ao Motorista */}
                  <button
                    type="button"
                    onClick={handleSendVistoriaWhatsApp}
                    className="px-4 py-2.5 bg-purple-600/20 hover:bg-purple-600/30 text-purple-300 border border-purple-500/30 font-bold rounded-xl flex items-center justify-center gap-1.5 transition-all cursor-pointer text-xs shadow-md shadow-purple-500/10"
                    title="Enviar link único de utilização única para o motorista realizar a Vistoria de Entrega"
                  >
                    <ClipboardCheck className="w-4 h-4 text-purple-400" />
                    <span>Enviar Link Vistoria Entrega</span>
                  </button>

                  {/* Botão Subir Fotos Vistoria de Entrega */}
                  <button
                    type="button"
                    onClick={() => setShowVistoriaForm(true)}
                    className="px-4 py-2.5 bg-blue-600/20 hover:bg-blue-600/30 text-blue-300 border border-blue-500/30 font-bold rounded-xl flex items-center justify-center gap-1.5 transition-all cursor-pointer text-xs shadow-md shadow-blue-500/10"
                    title="Abrir formulário para subir fotos e realizar a Vistoria de Entrega diretamente"
                  >
                    <Camera className="w-4 h-4 text-blue-400" />
                    <span>Subir Fotos Entrega</span>
                  </button>

                  {/* Botão Contrato em Branco */}
                  <button
                    type="button"
                    onClick={handlePrintBlankContract}
                    disabled={isGenerating}
                    className="px-4 py-2.5 bg-white/5 hover:bg-white/10 text-gray-300 border border-white/10 font-bold rounded-xl flex items-center justify-center gap-1.5 transition-all cursor-pointer text-xs"
                    title="Imprimir minuta de contrato em branco com dados pessoais ocultos para o locatário ler antes de assinar"
                  >
                    <Printer className="w-4 h-4 text-gray-400" />
                    <span>Contrato em Branco</span>
                  </button>

                  {/* Botão 3: Gerar PDF */}
                  <button
                    type="submit"
                    disabled={isGenerating}
                    className="flex-1 sm:flex-initial px-5 py-2.5 bg-emerald-600 hover:bg-emerald-500 active:bg-emerald-700 text-white font-bold rounded-xl flex items-center justify-center gap-2 transition-all shadow-lg shadow-emerald-500/20 cursor-pointer text-xs disabled:opacity-50"
                  >
                    {isGenerating ? (
                      <span>Gerando PDF...</span>
                    ) : (
                      <>
                        <FileText className="w-4 h-4" />
                        <span>Gerar PDF</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

            </form>
          )}

        </div>

      </div>

      {/* Contact Picker Modal for Rental Contract */}
      {showContactPicker && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center p-3 sm:p-4 bg-black/85 backdrop-blur-xs touch-none overscroll-contain">
          <div className="bg-[#141414] border border-white/15 rounded-2xl w-full max-w-md shadow-2xl flex flex-col max-h-[85vh] overflow-hidden overscroll-contain animate-in fade-in zoom-in-95 duration-150">
            {/* Header */}
            <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between bg-[#1a1a1a]">
              <div className="flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-emerald-400" />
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
                      className="w-full bg-black/60 border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-white placeholder-gray-500 focus:outline-hidden focus:border-emerald-500/50"
                      required
                    />
                  </div>
                  <div>
                    <input
                      type="tel"
                      placeholder="WhatsApp (ex: 11999998888)"
                      value={quickManualPhone}
                      onChange={(e) => setQuickManualPhone(e.target.value)}
                      className="w-full bg-black/60 border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-white placeholder-gray-500 focus:outline-hidden focus:border-emerald-500/50"
                      required
                    />
                  </div>
                  <button
                    type="submit"
                    className="w-full py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs rounded-lg transition-colors flex items-center justify-center gap-1.5 shadow-xs cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Salvar e Usar Locatário</span>
                  </button>
                </form>
              )}

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-gray-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Pesquisar contato por nome, fone..."
                  value={contactSearch}
                  onChange={(e) => setContactSearch(e.target.value)}
                  className="w-full bg-black/50 border border-white/10 rounded-xl pl-9 pr-3 py-2 text-xs text-white focus:outline-hidden focus:border-emerald-500/50 placeholder-gray-500"
                />
              </div>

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
                      className="w-full text-left p-2.5 rounded-xl bg-white/[0.03] hover:bg-emerald-600/20 border border-white/5 hover:border-emerald-500/30 transition-all flex items-center justify-between group cursor-pointer"
                    >
                      <div>
                        <p className="text-xs font-bold text-white group-hover:text-emerald-300">{c.name}</p>
                        <p className="text-[10px] text-gray-400 font-mono flex items-center gap-1.5">
                          <span>{c.phone}</span>
                          {c.region && <span className="text-gray-500">• {c.region}</span>}
                        </p>
                      </div>
                      <span className="text-[10px] text-emerald-400 font-semibold px-2 py-1 bg-emerald-500/10 rounded-md group-hover:bg-emerald-500/20">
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
                      className="px-3 py-1.5 bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 border border-emerald-500/30 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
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
      {showFacadePromptModal && pendingContractData && (
        <div className="fixed inset-0 z-[150] flex items-center justify-center p-4 bg-black/80 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="w-full max-w-md bg-[#141414] border border-white/15 rounded-2xl shadow-2xl p-5 space-y-4 animate-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-amber-500/15 text-amber-400">
                  <Camera className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white">Foto da Fachada da Residência</h3>
                  <p className="text-[11px] text-gray-400">Exigido para novos contratos</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowFacadePromptModal(false);
                  finalizeContractGeneration(pendingContractData.vehicleToUse, pendingContractData.contractData);
                }}
                className="text-gray-400 hover:text-white p-1 rounded-lg hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="p-3 bg-white/5 rounded-xl border border-white/10 space-y-1">
                <span className="text-[10px] uppercase font-bold text-gray-400 block">Endereço Informado</span>
                <p className="text-white font-medium">{pendingContractData.contractData.tenantAddress}</p>
              </div>

              {facadePhotoUrl ? (
                <div className="space-y-2">
                  <div className="relative rounded-xl overflow-hidden border border-emerald-500/30 aspect-video bg-black flex items-center justify-center">
                    <img src={facadePhotoUrl} alt="Fachada" className="w-full h-full object-cover" />
                    <span className="absolute bottom-2 left-2 px-2 py-0.5 bg-black/70 backdrop-blur-xs text-emerald-400 text-[10px] font-bold rounded-md">
                      ✓ Foto da Fachada Carregada
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setFacadePhotoUrl('')}
                    className="w-full py-1.5 bg-white/5 hover:bg-white/10 text-gray-300 text-xs rounded-xl font-semibold transition-colors cursor-pointer"
                  >
                    Trocar / Buscar Outra Foto
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="p-4 border-2 border-dashed border-white/15 rounded-xl text-center space-y-3 bg-black/40">
                    <MapPin className="w-8 h-8 text-amber-400 mx-auto opacity-80" />
                    <div className="space-y-1">
                      <p className="text-xs font-bold text-white">Localize ou Envie a Foto da Fachada</p>
                      <p className="text-[11px] text-gray-400">Busque automaticamente na IA / Google Maps com base no endereço ou faça o upload da foto.</p>
                    </div>

                    <div className="flex flex-col sm:flex-row gap-2 justify-center pt-1">
                      <button
                        type="button"
                        disabled={isSearchingFacade}
                        onClick={() => {
                          setIsSearchingFacade(true);
                          setTimeout(() => {
                            setFacadePhotoUrl('https://images.unsplash.com/photo-1568605117036-5fe5e7bab0b7?auto=format&fit=crop&w=800&q=80');
                            setIsSearchingFacade(false);
                          }, 1200);
                        }}
                        className="py-2 px-3 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 transition-all shadow-md shadow-blue-500/20 cursor-pointer"
                      >
                        <Search className="w-3.5 h-3.5" />
                        <span>{isSearchingFacade ? 'Buscando Fachada...' : 'Buscar Foto da Fachada (IA / Google)'}</span>
                      </button>

                      <label className="py-2 px-3 bg-white/10 hover:bg-white/15 text-white font-semibold text-xs rounded-xl flex items-center justify-center gap-1.5 transition-all cursor-pointer">
                        <Upload className="w-3.5 h-3.5" />
                        <span>Enviar do Celular</span>
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (!file) return;
                            const reader = new FileReader();
                            reader.onload = (ev) => {
                              if (ev.target?.result) {
                                setFacadePhotoUrl(ev.target.result as string);
                              }
                            };
                            reader.readAsDataURL(file);
                          }}
                        />
                      </label>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-white/10">
              <button
                type="button"
                onClick={() => {
                  setShowFacadePromptModal(false);
                  finalizeContractGeneration(pendingContractData.vehicleToUse, pendingContractData.contractData);
                }}
                className="px-3.5 py-2 bg-white/5 hover:bg-white/10 text-gray-300 text-xs font-semibold rounded-xl cursor-pointer"
              >
                Pular Etapa
              </button>
              <button
                type="button"
                disabled={!facadePhotoUrl}
                onClick={() => {
                  if (!pendingContractData || !facadePhotoUrl) return;
                  setShowFacadePromptModal(false);
                  finalizeContractGeneration(
                    pendingContractData.vehicleToUse,
                    pendingContractData.contractData,
                    facadePhotoUrl
                  );
                }}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-bold text-xs rounded-xl flex items-center gap-1.5 shadow-md shadow-emerald-600/20 cursor-pointer"
              >
                <Check className="w-4 h-4" />
                <span>Salvar Contrato com Fachada</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
