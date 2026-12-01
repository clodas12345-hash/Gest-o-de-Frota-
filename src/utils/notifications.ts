import { Capacitor, registerPlugin } from '@capacitor/core';
import { LocalNotifications, Weekday, Schedule } from '@capacitor/local-notifications';
import { AgendaContact, Vehicle, isWeeklyPaymentPaid, isWeeklyPaymentPreviousContract } from '../types';
import {
  getTireCategorySpec,
  getTireHealthInfo,
  getVehicleTireReplacementSummary,
  getVehicleTireRotationStatus,
} from './tires';
import { collectDriverBirthdays } from './birthdays';

const CHANNEL_ID = 'fleet_notifications_v2';
const PREFS_STORAGE_KEY = 'fleet_notification_preferences';
const BatteryOptimization = registerPlugin<any>('BatteryOptimization');
const FleetAlarm = registerPlugin<any>('FleetAlarm');

export type NotificationEventKey =
  | 'maint_overdue'
  | 'maint_near'
  | 'maint_scheduled_date'
  | 'maint_logged'
  | 'vistoria_friday'
  | 'vistoria_scheduled_date'
  | 'vistoria_completed'
  | 'vistoria_approved'
  | 'payment_reminder'
  | 'payment_registered'
  | 'receipt_received'
  | 'receipt_approved'
  | 'contract_generated'
  | 'contract_expiring'
  | 'contract_pre_finalized'
  | 'contract_30d_quitation'
  | 'contract_finalized'
  | 'cnh_expiring'
  | 'insurance_expiring'
  | 'tire_wear_alert'
  | 'tire_rotation_alert'
  | 'sinistro_logged'
  | 'fuel_low_alert'
  | 'document_uploaded'
  | 'caucao_updated'
  | 'backup_completed'
  | 'fipe_updated'
  | 'fipe_monthly_sync'
  | 'custom_reminder'
  | 'toll_monthly_reminder'
  | 'toll_day1_reminder'
  | 'driver_birthday_reminder';

export interface NotificationOptionDefinition {
  key: NotificationEventKey;
  number: number;
  title: string;
  description: string;
  category: 'Manutenção e Pneus' | 'Vistorias' | 'Financeiro e Pagamentos' | 'Contratos e CNH' | 'Operação e Sistema';
  sampleTitle: string;
  sampleBody: string;
}

export const NOTIFICATION_OPTIONS: NotificationOptionDefinition[] = [
  {
    key: 'maint_overdue',
    number: 1,
    title: 'Manutenção Preventiva Vencida (KM Atingido)',
    description: 'Alerta crítico quando a quilometragem atual do veículo atinge ou ultrapassa o limite da revisão.',
    category: 'Manutenção e Pneus',
    sampleTitle: '🚨 MANUTENÇÃO VENCIDA: Fiat Mobi (ABC-1234)',
    sampleBody: 'O veículo atingiu 50.200 KM (limite era 50.000 KM). Providencie a revisão imediatamente!'
  },
  {
    key: 'maint_near',
    number: 2,
    title: 'Revisão Preventiva Próxima (Faltando ≤ 500 KM)',
    description: 'Aviso preventivo antecipado quando faltam 500 KM ou menos para a próxima troca de óleo/revisão.',
    category: 'Manutenção e Pneus',
    sampleTitle: '⚠️ Revisão Próxima: Chevrolet Onix (DEF-5678)',
    sampleBody: 'Faltam apenas 350 KM para a próxima manutenção preventiva programada.'
  },
  {
    key: 'maint_scheduled_date',
    number: 3,
    title: 'Data Programada de Revisão Preventiva',
    description: 'Notificação agendada para a data de revisão definida no cadastro de manutenção do veículo.',
    category: 'Manutenção e Pneus',
    sampleTitle: '🔧 Hoje é Dia de Revisão: Renault Kwid (GHI-9012)',
    sampleBody: 'A manutenção preventiva deste veículo está agendada para hoje.'
  },
  {
    key: 'maint_logged',
    number: 4,
    title: 'Nova Manutenção / Oficina Registrada',
    description: 'Confirmação disparada sempre que um novo serviço ou reparo de oficina é salvo no histórico.',
    category: 'Manutenção e Pneus',
    sampleTitle: '🛠️ Manutenção Registrada: Troca de Pastilhas',
    sampleBody: 'Serviço registrado com sucesso no histórico de manutenção da frota.'
  },
  {
    key: 'tire_wear_alert',
    number: 5,
    title: 'Lembrete e Alerta de Troca de Pneus',
    description: 'Push ativo quando o pneu atinge o limite da sua classificação (Econômico/Intermediário/Premium), TWI crítico ou data de lembrete de troca.',
    category: 'Manutenção e Pneus',
    sampleTitle: '🛞 Alerta de Troca de Pneus: Volkswagen Gol (JKL-3456)',
    sampleBody: 'Há pneu(s) próximos ou no limite de troca precisando de substituição.'
  },
  {
    key: 'tire_rotation_alert',
    number: 27,
    title: 'Lembrete e Push de Rodízio de Pneus',
    description: 'Push ativo quando o veículo atinge o KM programado para rodízio ou na data agendada para realizar o rodízio dos pneus.',
    category: 'Manutenção e Pneus',
    sampleTitle: '🔄 Rodízio de Pneus Pendente: Fiat Mobi (ABC-1234)',
    sampleBody: 'O veículo atingiu a quilometragem programada para realizar o rodízio dos pneus.'
  },
  {
    key: 'vistoria_friday',
    number: 6,
    title: 'Lembretes de Vistoria (Quarta, Quinta e Sexta)',
    description: 'Notificações push programadas exclusivamente na Quarta (10h e 16h), Quinta (11h e 20h) e Sexta (10h, 13h e 17h) para solicitar vistorias aos motoristas.',
    category: 'Vistorias',
    sampleTitle: '📋 Lembrete de Vistoria',
    sampleBody: 'Lembrete de Vistoria: Solicite as fotos e vistorias aos motoristas da frota.'
  },
  {
    key: 'vistoria_scheduled_date',
    number: 7,
    title: 'Vistoria Agendada para o Dia (Data Programada)',
    description: 'Alerta enviado na data específica em que uma vistoria periódica ou de entrega/devolução foi agendada.',
    category: 'Vistorias',
    sampleTitle: '📅 Vistoria Agendada para Hoje',
    sampleBody: 'Existe uma vistoria programada para hoje em um veículo da sua frota.'
  },
  {
    key: 'vistoria_completed',
    number: 8,
    title: 'Vistoria Concluída e PDF Gerado',
    description: 'Confirmação quando uma vistoria com fotos é salva e anexada aos documentos do veículo.',
    category: 'Vistorias',
    sampleTitle: '📋 Vistoria Registrada: Hyundai HB20 (MNO-7890)',
    sampleBody: 'Vistoria concluída com sucesso e PDF anexado aos documentos do veículo.'
  },
  {
    key: 'vistoria_approved',
    number: 9,
    title: 'Vistoria Aprovada e Arquivada',
    description: 'Notificação ao aprovar um laudo de vistoria para arquivamento com documentos e contratos.',
    category: 'Vistorias',
    sampleTitle: '✅ Vistoria Aprovada & Arquivada: Hyundai HB20 (MNO-7890)',
    sampleBody: 'Laudo de vistoria aprovado e arquivado com sucesso junto a todos os documentos e contratos.'
  },
  {
    key: 'payment_reminder',
    number: 10,
    title: 'Lembrete de Pagamento de Aluguel (1 Dia Antes)',
    description: 'Notificação automática enviada 1 dia antes do vencimento do pagamento semanal do motorista.',
    category: 'Financeiro e Pagamentos',
    sampleTitle: '💰 Lembrete: Pagamento de Aluguel Amanhã',
    sampleBody: 'Amanhã vence o pagamento semanal de R$ 650,00 do motorista do veículo Fiat Mobi (ABC-1234).'
  },
  {
    key: 'payment_registered',
    number: 11,
    title: 'Pagamento Semanal Registrado',
    description: 'Notificação ao lançar um novo pagamento semanal de aluguel recebido do motorista.',
    category: 'Financeiro e Pagamentos',
    sampleTitle: '💰 Pagamento Registrado: R$ 650,00',
    sampleBody: 'Novo pagamento semanal registrado com sucesso no controle financeiro do veículo.'
  },
  {
    key: 'receipt_received',
    number: 11,
    title: 'Novo Comprovante Pendente Recebido',
    description: 'Alerta quando um novo comprovante de pagamento é enviado pelo motorista para análise.',
    category: 'Financeiro e Pagamentos',
    sampleTitle: '🧾 Novo Comprovante Pendente de Análise',
    sampleBody: 'Um comprovante de pagamento foi anexado e aguarda sua aprovação.'
  },
  {
    key: 'receipt_approved',
    number: 12,
    title: 'Comprovante do Motorista Aprovado',
    description: 'Confirmação quando você aprova um comprovante pendente e o valor entra no caixa do veículo.',
    category: 'Financeiro e Pagamentos',
    sampleTitle: '✅ Comprovante Aprovado!',
    sampleBody: 'O comprovante do motorista foi aprovado e contabilizado nos pagamentos semanais.'
  },
  {
    key: 'caucao_updated',
    number: 13,
    title: 'Registro ou Atualização de Caução',
    description: 'Notifica quando o valor ou observação de caução de um motorista é atualizado no veículo.',
    category: 'Financeiro e Pagamentos',
    sampleTitle: '🛡️ Caução Atualizada no Veículo',
    sampleBody: 'Os dados de garantia/caução do motorista foram atualizados com sucesso.'
  },
  {
    key: 'contract_generated',
    number: 14,
    title: 'Novo Contrato de Locação Gerado',
    description: 'Confirmação ao emitir e salvar um novo contrato PDF de locação para um motorista.',
    category: 'Contratos e CNH',
    sampleTitle: '📄 Contrato de Locação Gerado',
    sampleBody: 'O contrato PDF foi gerado e anexado à pasta de documentos do veículo.'
  },
  {
    key: 'contract_expiring',
    number: 15,
    title: 'Contrato de Locação Próximo do Vencimento / Vencido',
    description: 'Alerta quando a data final de um contrato ativo está vencendo nos próximos 7 dias ou já venceu.',
    category: 'Contratos e CNH',
    sampleTitle: '⏳ Alerta de Vencimento de Contrato',
    sampleBody: 'O contrato de locação de um veículo está próximo da data final de encerramento.'
  },
  {
    key: 'contract_finalized',
    number: 16,
    title: 'Contrato Encerrado e Arquivado',
    description: 'Notificação ao finalizar um contrato ativo e arquivar o histórico completo na pasta Contratos Finalizados.',
    category: 'Contratos e CNH',
    sampleTitle: '📁 Contrato Finalizado e Arquivado',
    sampleBody: 'O contrato foi encerrado e o dossiê completo em PDF foi salvo em Contratos Finalizados.'
  },
  {
    key: 'cnh_expiring',
    number: 17,
    title: 'CNH do Motorista Vencida ou Próxima de Vencer',
    description: 'Alerta de segurança quando a CNH cadastrada para o motorista está vencida ou vence em até 30 dias.',
    category: 'Contratos e CNH',
    sampleTitle: '🪪 Alerta de CNH do Motorista!',
    sampleBody: 'A CNH do motorista responsável pelo veículo está vencida ou próxima do vencimento.'
  },
  {
    key: 'insurance_expiring',
    number: 18,
    title: 'Vencimento do Seguro do Veículo (15 dias de antecedência)',
    description: 'Alerta automático emitido com 15 dias de antecedência (ou quando vencido) para lembrar da renovação do seguro da frota.',
    category: 'Contratos e CNH',
    sampleTitle: '🛡️ Vencimento do Seguro: Chevrolet Onix (ABC-1234)',
    sampleBody: 'O seguro deste veículo vence em 15 dias! Lembre-se de cotar e renovar a apólice com a seguradora.'
  },
  {
    key: 'sinistro_logged',
    number: 19,
    title: 'Registro de Sinistro / Acidente ou Avaria',
    description: 'Alerta imediato ao registrar uma ocorrência de batida, avaria ou sinistro em um veículo da frota.',
    category: 'Operação e Sistema',
    sampleTitle: '🚨 Sinistro Registrado na Frota',
    sampleBody: 'Uma nova ocorrência de sinistro/avaria foi registrada com fotos e custos.'
  },
  {
    key: 'fuel_low_alert',
    number: 20,
    title: 'Alerta de Reserva / Combustível Baixo',
    description: 'Notifica quando o nível de combustível do veículo é registrado na reserva (≤ 1/8 do tanque).',
    category: 'Operação e Sistema',
    sampleTitle: '⛽ Alerta de Combustível na Reserva',
    sampleBody: 'O veículo foi registrado com nível crítico de combustível no tanque.'
  },
  {
    key: 'backup_completed',
    number: 21,
    title: 'Backup Completo Exportado ou Restaurado',
    description: 'Confirmação de segurança ao exportar ou restaurar um arquivo JSON de backup completo da frota.',
    category: 'Operação e Sistema',
    sampleTitle: '💾 Backup Completo da Frota Concluído',
    sampleBody: 'Todos os dados, fotos e documentos da frota foram salvos com sucesso.'
  },
  {
    key: 'contract_pre_finalized',
    number: 22,
    title: 'Termo de Encerramento Gerado (Pré-Finalização 30 Dias)',
    description: 'Notificação push ao pré-finalizar o contrato na devolução do carro, gerando a prévia financeira e iniciando o prazo de 30 dias para quitação.',
    category: 'Contratos e CNH',
    sampleTitle: '📋 Termo de Encerramento Gerado (Prazo 30d)',
    sampleBody: 'O carro foi liberado para novo motorista e o contrato aguarda 30 dias para quitação definitiva da caução.'
  },
  {
    key: 'contract_30d_quitation',
    number: 23,
    title: 'Lembrete Push de 30 Dias — Quitação e Devolução de Caução',
    description: 'Notificação push agendada e lembrete automático próximo ao vencimento e ao completar 30 dias da devolução para gerar o Termo de Quitação de Débitos.',
    category: 'Contratos e CNH',
    sampleTitle: '⏳ Prazo de 30 Dias Concluído: Gerar Quitação',
    sampleBody: 'Já se passaram 30 dias da devolução! Verifique multas/avarias e gere o Termo de Encerramento e Quitação de Débitos.'
  },
  {
    key: 'custom_reminder',
    number: 24,
    title: 'Lembretes Personalizados (Algo a Fazer)',
    description: 'Notificações push agendadas para os lembretes e tarefas criadas manualmente em Configurações.',
    category: 'Operação e Sistema',
    sampleTitle: '📌 Lembrete: Tarefa Agendada',
    sampleBody: 'Você tem um lembrete pendente na sua lista da frota.'
  },
  {
    key: 'toll_monthly_reminder',
    number: 25,
    title: 'Cobrança de Pedágio / Tag (Último Dia do Mês)',
    description: 'Notificação automática todo último dia do mês lembrando de cobrar o valor de pedágio/tag dos motoristas.',
    category: 'Financeiro e Pagamentos',
    sampleTitle: '🛣️ Último Dia do Mês: Cobrar Pedágio / Tag',
    sampleBody: 'Hoje é o último dia do mês! Lembre-se de conferir e cobrar o pedágio/tag utilizado pelos motoristas da frota.'
  },
  {
    key: 'toll_day1_reminder',
    number: 26,
    title: 'Cobrança de Pedágio / Tag (Todo Dia 01 do Mês)',
    description: 'Notificação push automática todo dia 01 do mês lembrando de adicionar o pedágio/tag nos pagamentos e incluir junto à semanal.',
    category: 'Financeiro e Pagamentos',
    sampleTitle: '🛣️ Dia 01 do Mês: Cobrar Pedágio / Tag',
    sampleBody: 'Hoje é dia 01! Lembre-se de adicionar o valor do pedágio/tag nos pagamentos e enviar a cobrança junto à semanal.'
  },
  {
    key: 'driver_birthday_reminder',
    number: 28,
    title: 'Aniversário do Motorista (1 Dia Antes)',
    description: 'Notificação push automática enviada 1 dia antes do aniversário do motorista para enviar felicitações.',
    category: 'Contratos e CNH',
    sampleTitle: '🎂 Amanhã é Aniversário de João Silva!',
    sampleBody: 'Falta 1 dia para o aniversário do motorista (Fiat Mobi • ABC-1234). Toque para enviar a mensagem de felicidades!'
  }
];

export const DEFAULT_NOTIFICATION_PREFERENCES: Record<NotificationEventKey, boolean> = {
  maint_overdue: true,
  maint_near: true,
  maint_scheduled_date: true,
  maint_logged: true,
  vistoria_friday: true,
  vistoria_scheduled_date: true,
  vistoria_completed: true,
  vistoria_approved: true,
  payment_reminder: true,
  payment_registered: true,
  receipt_received: true,
  receipt_approved: true,
  contract_generated: true,
  contract_expiring: true,
  contract_pre_finalized: true,
  contract_30d_quitation: true,
  contract_finalized: true,
  cnh_expiring: true,
  insurance_expiring: true,
  tire_wear_alert: true,
  tire_rotation_alert: true,
  sinistro_logged: true,
  fuel_low_alert: true,
  document_uploaded: true,
  caucao_updated: true,
  backup_completed: true,
  fipe_updated: true,
  fipe_monthly_sync: true,
  custom_reminder: true,
  toll_monthly_reminder: true,
  toll_day1_reminder: true,
  driver_birthday_reminder: true
};

export function getNotificationPreferences(): Record<NotificationEventKey, boolean> {
  if (typeof window === 'undefined' || !window.localStorage) {
    return { ...DEFAULT_NOTIFICATION_PREFERENCES };
  }
  try {
    const raw = localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_NOTIFICATION_PREFERENCES };
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_NOTIFICATION_PREFERENCES,
      ...parsed
    };
  } catch {
    return { ...DEFAULT_NOTIFICATION_PREFERENCES };
  }
}

export function setNotificationPreferences(prefs: Record<NotificationEventKey, boolean>): void {
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(prefs));
    } catch (e) {
      console.warn('Erro ao salvar preferências de notificações:', e);
    }
  }
}

export function isNotificationEventEnabled(eventKey?: NotificationEventKey): boolean {
  if (!eventKey) return true;
  const prefs = getNotificationPreferences();
  return prefs[eventKey] !== false;
}

let channelConfigured = false;

export async function setupNotificationChannel() {
  if (Capacitor.isNativePlatform()) {
    if (channelConfigured) return;
    try {
      await LocalNotifications.createChannel({
        id: CHANNEL_ID,
        name: 'Alertas e Lembretes da Frota',
        description: 'Notificações críticas de revisões, cobranças, pagamentos e vistorias',
        importance: 4, // NotificationManager.IMPORTANCE_HIGH
        visibility: 1, // Notification.VISIBILITY_PUBLIC (Visible on lock screen)
        sound: 'default',
        vibration: true,
        lights: true,
        lightColor: '#34d399'
      });
      channelConfigured = true;
    } catch (err) {
      console.warn('Erro ao configurar canal de notificação:', err);
    }
  }
}

export async function checkBatteryOptimizationExemption(): Promise<boolean> {
  if (Capacitor.isNativePlatform()) {
    try {
      const res = await BatteryOptimization.isIgnoringBatteryOptimizations();
      return !!res?.isIgnoring;
    } catch (err) {
      console.warn('Erro ao verificar otimização de bateria:', err);
    }
  }
  return true;
}

export async function canScheduleExactAlarmsNative(): Promise<boolean> {
  if (Capacitor.isNativePlatform()) {
    try {
      const res = await BatteryOptimization.canScheduleExactAlarms();
      return res?.canSchedule !== false;
    } catch {
      try {
        const status = await LocalNotifications.checkExactNotificationSetting();
        return status.exact_alarm === 'granted';
      } catch {
        return true;
      }
    }
  }
  return true;
}

export async function requestIgnoreBatteryOptimization(forcePrompt: boolean = true): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    const isIgnoring = await checkBatteryOptimizationExemption();
    const canExact = await canScheduleExactAlarmsNative();

    if (!forcePrompt) {
      if (isIgnoring && canExact) return;
      const alreadyPrompted =
        typeof window !== 'undefined' &&
        window.localStorage?.getItem('fleet_bg_perms_prompted_v1') === 'true';
      if (alreadyPrompted) return;
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem('fleet_bg_perms_prompted_v1', 'true');
      }
      // Never stack two system settings activities simultaneously
      if (!isIgnoring) {
        await BatteryOptimization.requestIgnoreBatteryOptimizations();
      } else if (!canExact) {
        await BatteryOptimization.requestScheduleExactAlarm();
      }
      return;
    }

    if (!isIgnoring) {
      await BatteryOptimization.requestIgnoreBatteryOptimizations();
    } else if (!canExact) {
      await BatteryOptimization.requestScheduleExactAlarm();
    } else {
      await BatteryOptimization.requestIgnoreBatteryOptimizations();
    }
  } catch (err) {
    console.warn('Erro ao solicitar exceção de otimização de bateria:', err);
  }
}

export async function checkNotificationPermission(): Promise<boolean> {
  if (Capacitor.isNativePlatform()) {
    try {
      const status = await LocalNotifications.checkPermissions();
      return status.display === 'granted';
    } catch (err) {
      console.warn('LocalNotifications.checkPermissions falhou:', err);
      return false;
    }
  }
  if (typeof window !== 'undefined' && 'Notification' in window) {
    return Notification.permission === 'granted';
  }
  return false;
}

let inFlightPermissionRequest: Promise<boolean> | null = null;

export async function requestNotificationPermission(): Promise<boolean> {
  if (inFlightPermissionRequest) {
    return inFlightPermissionRequest;
  }

  inFlightPermissionRequest = (async () => {
    if (Capacitor.isNativePlatform()) {
      try {
        await setupNotificationChannel();
        const existing = await LocalNotifications.checkPermissions();
        let granted = existing.display === 'granted';
        if (!granted) {
          const status = await LocalNotifications.requestPermissions();
          granted = status.display === 'granted';
        }
        if (granted) {
          await requestIgnoreBatteryOptimization(false);
        }
        return granted;
      } catch (err) {
        console.warn('LocalNotifications.requestPermissions falhou:', err);
        return false;
      }
    }
    if (typeof window !== 'undefined' && 'Notification' in window) {
      try {
        if (Notification.permission === 'granted') return true;
        const perm = await Notification.requestPermission();
        return perm === 'granted';
      } catch (err) {
        console.warn('Notification.requestPermission falhou:', err);
        return false;
      }
    }
    return false;
  })();

  try {
    return await inFlightPermissionRequest;
  } finally {
    inFlightPermissionRequest = null;
  }
}

async function showWebNotification(title: string, body?: string): Promise<void> {
  if (typeof window === 'undefined' || !('Notification' in window) || Notification.permission !== 'granted') {
    return;
  }
  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg) {
        await reg.showNotification(title, {
          body: body || '',
          icon: '/logo.png',
          badge: '/pwa-192x192.png'
        });
        return;
      }
    }
  } catch {
    // Fallback to Notification constructor below
  }
  try {
    new Notification(title, {
      body,
      icon: '/logo.png'
    });
  } catch {
    // Ignore environments where window.Notification constructor is disallowed
  }
}

const activeWebScheduledTimers = new Map<number, number>();

export async function scheduleAppNotification(
  title: string,
  options?: {
    body?: string;
    id?: number;
    at?: Date;
    every?: 'week' | 'day';
    on?: {
      day?: number;
      weekday?: Weekday;
      hour?: number;
      minute?: number;
      second?: number;
    };
    extra?: Record<string, any>;
    eventKey?: NotificationEventKey;
    force?: boolean;
  }
): Promise<number> {
  if (!options?.force && options?.eventKey && !isNotificationEventEnabled(options.eventKey)) {
    return -1;
  }

  const notificationId = options?.id || Math.floor(Math.random() * 400000) + 10000;
  const targetDate = options?.at || new Date(Date.now() + 500);
  const bodyText = options?.body || '';

  if (Capacitor.isNativePlatform()) {
    await setupNotificationChannel();
    const delayMs = targetDate.getTime() - Date.now();
    const isImmediate = !options?.on && !options?.every && (!options?.at || delayMs <= 2000);

    try {
      if (isImmediate) {
        await FleetAlarm.showNow({
          id: notificationId,
          title,
          body: bodyText
        });
        return notificationId;
      }

      if (options?.at && !options?.on && !options?.every) {
        try {
          await LocalNotifications.cancel({ notifications: [{ id: notificationId }] });
        } catch {}
        await FleetAlarm.scheduleBatch({
          alarms: [
            {
              id: notificationId,
              title,
              body: bodyText,
              triggerAtMillis: targetDate.getTime(),
              repeatType: 'none'
            }
          ]
        });
        return notificationId;
      }
    } catch (nativeErr) {
      console.warn('FleetAlarm falhou, usando fallback LocalNotifications:', nativeErr);
    }

    try {
      const canExact = await canScheduleExactAlarmsNative();
      let schedule: Schedule;
      if (options?.on) {
        schedule = {
          on: options.on,
          allowWhileIdle: true
        };
      } else if (options?.every && !options?.at) {
        schedule = {
          every: options.every,
          allowWhileIdle: true
        };
      } else {
        schedule = {
          at: targetDate,
          allowWhileIdle: true
        };
      }

      await LocalNotifications.schedule({
        notifications: [
          {
            title,
            body: bodyText,
            id: notificationId,
            smallIcon: 'ic_stat_icon',
            iconColor: '#34d399',
            sound: 'default',
            channelId: CHANNEL_ID,
            extra: options?.extra,
            foreground: true,
            isExactNotification: canExact,
            schedule
          }
        ]
      });
      return notificationId;
    } catch (capErr) {
      console.warn('LocalNotifications.schedule falhou:', capErr);
    }
  } else if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
    try {
      const existingTimer = activeWebScheduledTimers.get(notificationId);
      if (existingTimer) {
        window.clearTimeout(existingTimer);
        activeWebScheduledTimers.delete(notificationId);
      }

      const delay = Math.max(0, targetDate.getTime() - Date.now());
      if (delay <= 1000) {
        await showWebNotification(title, bodyText);
      } else if (delay <= 2147483647) {
        const tId = window.setTimeout(() => {
          activeWebScheduledTimers.delete(notificationId);
          showWebNotification(title, bodyText);
        }, delay);
        activeWebScheduledTimers.set(notificationId, tId);
      }
    } catch (err) {
      console.warn('Web Notification falhou:', err);
    }
  }
  return notificationId;
}

export async function sendAppNotification(
  title: string,
  options?: {
    body?: string;
    id?: number;
    icon?: string;
    extra?: Record<string, any>;
    eventKey?: NotificationEventKey;
    force?: boolean;
  }
) {
  return scheduleAppNotification(title, {
    ...options,
    at: new Date(Date.now() + 200)
  });
}

export interface VistoriaScheduleSlot {
  id: number;
  day: number; // 0 = Dom, 1 = Seg, 2 = Ter, 3 = Qua, 4 = Qui, 5 = Sex, 6 = Sáb
  dayName: string;
  hour: number;
  minute: number;
  title: string;
  body: string;
}

export const VISTORIA_REMINDER_SLOTS: VistoriaScheduleSlot[] = [
  // Quarta-feira às 10h e 16h
  {
    id: 888001,
    day: 3,
    dayName: 'Quarta-feira',
    hour: 10,
    minute: 0,
    title: '📋 Lembrete de Vistoria (Quarta - 10h)',
    body: 'Lembrete das 10h: Inicie a solicitação das vistorias e fotos aos motoristas da frota.'
  },
  {
    id: 888002,
    day: 3,
    dayName: 'Quarta-feira',
    hour: 16,
    minute: 0,
    title: '📋 Lembrete de Vistoria (Quarta - 16h)',
    body: 'Lembrete das 16h: Verifique o envio das vistorias e acompanhe os motoristas pendentes.'
  },
  // Quinta-feira às 11h e 20h
  {
    id: 888003,
    day: 4,
    dayName: 'Quinta-feira',
    hour: 11,
    minute: 0,
    title: '📋 Lembrete de Vistoria (Quinta - 11h)',
    body: 'Lembrete das 11h: Acompanhe as fotos e vistorias da semana da sua frota.'
  },
  {
    id: 888004,
    day: 4,
    dayName: 'Quinta-feira',
    hour: 20,
    minute: 0,
    title: '📋 Lembrete de Vistoria (Quinta - 20h)',
    body: 'Lembrete das 20h: Notifique os motoristas que ainda não enviaram a vistoria desta semana.'
  },
  // Sexta-feira às 10h, 13h e 17h
  {
    id: 888005,
    day: 5,
    dayName: 'Sexta-feira',
    hour: 10,
    minute: 0,
    title: '📋 Lembrete de Vistoria (Sexta - 10h)',
    body: 'Lembrete das 10h: Dia principal de vistoria! Solicite fotos do painel e itens.'
  },
  {
    id: 888006,
    day: 5,
    dayName: 'Sexta-feira',
    hour: 13,
    minute: 0,
    title: '📋 Lembrete de Vistoria (Sexta - 13h)',
    body: 'Lembrete das 13h: Cobrança de vistorias pendentes da sexta-feira.'
  },
  {
    id: 888007,
    day: 5,
    dayName: 'Sexta-feira',
    hour: 17,
    minute: 0,
    title: '📋 Lembrete de Vistoria (Sexta - 17h)',
    body: 'Lembrete das 17h: Prazo final para envio das vistorias semanais dos motoristas!'
  }
];

export function getNextSlotDate(slot: { day: number; hour: number; minute: number }, fromDate: Date = new Date()): Date {
  const result = new Date(fromDate);
  result.setHours(slot.hour, slot.minute, 0, 0);

  const currentDay = fromDate.getDay();
  let daysUntil = (slot.day - currentDay + 7) % 7;

  // Se o slot for hoje, mas o horário já passou (ou é nos próximos 5 minutos), 
  // agenda para a próxima semana (+7 dias) para evitar disparos imediatos indesejados.
  const nowTime = fromDate.getTime();
  const slotTime = result.getTime();
  const fiveMinutesInMs = 5 * 60 * 1000;

  if (daysUntil === 0 && nowTime >= (slotTime - fiveMinutesInMs)) {
    daysUntil = 7;
  }

  result.setDate(fromDate.getDate() + daysUntil);
  
  // Garantia absoluta de que a data final é no futuro
  if (result.getTime() <= nowTime) {
    result.setDate(result.getDate() + 7);
  }

  return result;
}

export function getNextFriday9AM(): Date {
  return getNextSlotDate({ day: 5, hour: 10, minute: 0 });
}

let vistoriaScheduleQueue: Promise<void> = Promise.resolve();
let activeWebVistoriaTimers: number[] = [];

function clearWebVistoriaTimers() {
  if (typeof window !== 'undefined') {
    for (const timerId of activeWebVistoriaTimers) {
      window.clearTimeout(timerId);
    }
  }
  activeWebVistoriaTimers = [];
}

async function clearPendingVistoriaNotificationsNative() {
  const idsToCancel = new Set<number>([888000, ...VISTORIA_REMINDER_SLOTS.map((s) => s.id)]);

  try {
    const pending = await LocalNotifications.getPending();
    for (const item of pending?.notifications || []) {
      const title = typeof item.title === 'string' ? item.title : '';
      const extra = item.extra as Record<string, any> | undefined;
      if (
        title.includes('Lembrete de Vistoria') ||
        extra?.slotId !== undefined ||
        extra?.every === 'week'
      ) {
        idsToCancel.add(item.id);
      }
    }
  } catch (e) {
    console.warn('Erro ao listar notificações pendentes de vistoria:', e);
  }

  if (idsToCancel.size > 0) {
    try {
      await LocalNotifications.cancel({
        notifications: Array.from(idsToCancel).map((id) => ({ id }))
      });
    } catch (e) {
      console.warn('Erro ao cancelar notificações antigas de vistoria:', e);
    }
  }
}

export function cancelVistoriaReminders(): Promise<void> {
  vistoriaScheduleQueue = vistoriaScheduleQueue.then(async () => {
    clearWebVistoriaTimers();
    if (Capacitor.isNativePlatform()) {
      await clearPendingVistoriaNotificationsNative();
      try {
        await FleetAlarm.cancelRange({ startId: 888000, endId: 888099 });
      } catch {}
    }
  });
  return vistoriaScheduleQueue;
}

export function scheduleVistoriaReminders(): Promise<void> {
  vistoriaScheduleQueue = vistoriaScheduleQueue.then(async () => {
    clearWebVistoriaTimers();

    if (Capacitor.isNativePlatform()) {
      await clearPendingVistoriaNotificationsNative();
    }

    if (!isNotificationEventEnabled('vistoria_friday')) {
      if (Capacitor.isNativePlatform()) {
        try {
          await FleetAlarm.cancelRange({ startId: 888000, endId: 888099 });
        } catch {}
      }
      return;
    }

    if (Capacitor.isNativePlatform()) {
      try {
        await setupNotificationChannel();
        const alarms = VISTORIA_REMINDER_SLOTS.map((slot) => ({
          id: slot.id,
          title: slot.title,
          body: slot.body,
          triggerAtMillis: getNextSlotDate(slot).getTime(),
          repeatType: 'weekly',
          dayOfWeek: slot.day + 1,
          hour: slot.hour,
          minute: slot.minute
        }));
        await FleetAlarm.scheduleBatch({
          alarms,
          clearRangeStart: 888000,
          clearRangeEnd: 888099
        });
      } catch (err) {
        console.warn('FleetAlarm vistoria falhou, usando fallback LocalNotifications:', err);
        try {
          const canExact = await canScheduleExactAlarmsNative();
          await LocalNotifications.schedule({
            notifications: VISTORIA_REMINDER_SLOTS.map((slot) => ({
              id: slot.id,
              title: slot.title,
              body: slot.body,
              smallIcon: 'ic_stat_icon',
              iconColor: '#34d399',
              sound: 'default',
              channelId: CHANNEL_ID,
              foreground: true,
              isExactNotification: canExact,
              extra: {
                slotId: slot.id
              },
              schedule: {
                on: {
                  weekday: (slot.day + 1) as Weekday,
                  hour: slot.hour,
                  minute: slot.minute,
                  second: 0
                },
                allowWhileIdle: true
              }
            }))
          });
        } catch (fallbackErr) {
          console.warn('Erro ao agendar lembretes de vistoria:', fallbackErr);
        }
      }
    } else if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
      for (const slot of VISTORIA_REMINDER_SLOTS) {
        const nextDate = getNextSlotDate(slot);
        const delay = Math.max(0, nextDate.getTime() - Date.now());
        if (delay > 1000 && delay <= 2147483647) {
          const timerId = window.setTimeout(() => {
            showWebNotification(slot.title, slot.body);
          }, delay);
          activeWebVistoriaTimers.push(timerId);
        }
      }
    }
  });

  return vistoriaScheduleQueue;
}

export async function scheduleFridayInspectionNotification() {
  await scheduleVistoriaReminders();
}

function getDeterministicContractNotificationIds(contractId: string): { preAlertId: number; dueAlertId: number } {
  let hash = 0;
  for (let i = 0; i < contractId.length; i++) {
    hash = (hash * 31 + contractId.charCodeAt(i)) % 50000;
  }
  const base = 700000 + Math.abs(hash) * 2;
  return { preAlertId: base, dueAlertId: base + 1 };
}

export async function schedule30DayQuitationReminder(params: {
  contractId: string;
  vehicleLabel: string;
  driverName: string;
  dueDate30DaysIso: string;
  saldoFinal?: number;
}): Promise<void> {
  if (!isNotificationEventEnabled('contract_30d_quitation')) return;

  const { contractId, vehicleLabel, driverName, dueDate30DaysIso, saldoFinal } = params;
  const { preAlertId, dueAlertId } = getDeterministicContractNotificationIds(contractId);

  const dueDate = new Date(`${dueDate30DaysIso}T09:00:00`);
  if (Number.isNaN(dueDate.getTime())) return;

  const preAlertDate = new Date(dueDate.getTime() - 5 * 24 * 60 * 60 * 1000);
  const dueDateBR = new Date(`${dueDate30DaysIso}T12:00:00`).toLocaleDateString('pt-BR');
  const balanceText =
    typeof saldoFinal === 'number'
      ? saldoFinal >= 0
        ? ` Saldo previsto a devolver: R$ ${saldoFinal.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}.`
        : ` Saldo devedor previsto: R$ ${Math.abs(saldoFinal).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}.`
      : '';

  const now = Date.now();

  if (preAlertDate.getTime() > now + 60000) {
    await scheduleAppNotification(
      `⏳ Faltam 5 dias p/ Quitação: ${vehicleLabel}`,
      {
        id: preAlertId,
        at: preAlertDate,
        body: `O prazo de 30 dias do motorista ${driverName || 'locatário'} encerra em ${dueDateBR}. Verifique se há multas ou avarias pendentes.${balanceText}`,
        eventKey: 'contract_30d_quitation',
        extra: { contractId, stage: '25d_heads_up' }
      }
    );
  }

  const targetDue = dueDate.getTime() > now + 5000 ? dueDate : new Date(now + 10000);
  await scheduleAppNotification(
    `✅ 30 Dias Concluídos — Gerar Quitação: ${vehicleLabel}`,
    {
      id: dueAlertId,
      at: targetDue,
      body: `Completou 30 dias da devolução de ${driverName || 'locatário'}. Abra Contratos Finalizados para emitir o Termo de Encerramento e Quitação de Débitos.${balanceText}`,
      eventKey: 'contract_30d_quitation',
      extra: { contractId, stage: '30d_due' }
    }
  );
}

export async function cancel30DayQuitationReminder(contractId: string): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  const { preAlertId, dueAlertId } = getDeterministicContractNotificationIds(contractId);
  try {
    await FleetAlarm.cancelIds({ ids: [preAlertId, dueAlertId] });
  } catch {}
  try {
    await LocalNotifications.cancel({
      notifications: [{ id: preAlertId }, { id: dueAlertId }]
    });
  } catch (err) {
    console.warn('Erro ao cancelar lembrete de 30 dias:', err);
  }
}

export function getCustomReminderNotificationId(reminderId: string): number {
  let hash = 0;
  for (let i = 0; i < reminderId.length; i++) {
    hash = (hash * 31 + reminderId.charCodeAt(i)) % 95000;
  }
  return 900000 + Math.abs(hash);
}

export async function cancelCustomReminderNotification(reminderId: string): Promise<void> {
  const notifId = getCustomReminderNotificationId(reminderId);
  const existingTimer = activeWebScheduledTimers.get(notifId);
  if (existingTimer) {
    window.clearTimeout(existingTimer);
    activeWebScheduledTimers.delete(notifId);
  }
  if (Capacitor.isNativePlatform()) {
    try {
      await FleetAlarm.cancelIds({ ids: [notifId] });
    } catch {}
    try {
      await LocalNotifications.cancel({ notifications: [{ id: notifId }] });
    } catch (err) {
      console.warn('Erro ao cancelar notificação do lembrete personalizado:', err);
    }
  }
}

export async function scheduleCustomReminderNotification(reminder: {
  id: string;
  title: string;
  notes?: string;
  dueDate: string;
  dueTime?: string;
  pushEnabled: boolean;
  completed: boolean;
}): Promise<void> {
  await cancelCustomReminderNotification(reminder.id);
  if (reminder.completed || !reminder.pushEnabled || !reminder.dueDate) return;
  if (!isNotificationEventEnabled('custom_reminder')) return;

  const timePart = reminder.dueTime && /^\d{2}:\d{2}$/.test(reminder.dueTime) ? reminder.dueTime : '09:00';
  const targetDate = new Date(`${reminder.dueDate}T${timePart}:00`);
  if (Number.isNaN(targetDate.getTime())) return;

  const now = Date.now();
  // Agenda push para o horário escolhido se ainda estiver no futuro
  if (targetDate.getTime() > now + 2000) {
    const notifId = getCustomReminderNotificationId(reminder.id);
    const dateBR = new Date(`${reminder.dueDate}T12:00:00`).toLocaleDateString('pt-BR');
    await scheduleAppNotification(`📌 Lembrete: ${reminder.title}`, {
      id: notifId,
      at: targetDate,
      body: reminder.notes?.trim()
        ? `${reminder.notes.trim()} (${dateBR} às ${timePart})`
        : `Agendado para ${dateBR} às ${timePart}.`,
      eventKey: 'custom_reminder',
      extra: { reminderId: reminder.id }
    });
  }
}

export const TOLL_REMINDER_NOTIFICATION_ID = 888901;

export function isLastDayOfMonth(date: Date = new Date()): boolean {
  const lastDay = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
  return date.getDate() === lastDay;
}

export function getNextMonthEndNotificationDate(fromDate: Date = new Date()): Date {
  const year = fromDate.getFullYear();
  const month = fromDate.getMonth();
  const lastDayThisMonth = new Date(year, month + 1, 0).getDate();
  const targetThisMonth = new Date(year, month, lastDayThisMonth, 9, 0, 0, 0);
  if (targetThisMonth.getTime() > fromDate.getTime() + 5000) {
    return targetThisMonth;
  }
  const lastDayNextMonth = new Date(year, month + 2, 0).getDate();
  return new Date(year, month + 1, lastDayNextMonth, 9, 0, 0, 0);
}

export async function scheduleMonthEndTollNotification(): Promise<void> {
  const existingTimer = activeWebScheduledTimers.get(TOLL_REMINDER_NOTIFICATION_ID);
  if (existingTimer) {
    window.clearTimeout(existingTimer);
    activeWebScheduledTimers.delete(TOLL_REMINDER_NOTIFICATION_ID);
  }

  if (Capacitor.isNativePlatform()) {
    try {
      await LocalNotifications.cancel({ notifications: [{ id: TOLL_REMINDER_NOTIFICATION_ID }] });
    } catch {}
  }

  if (!isNotificationEventEnabled('toll_monthly_reminder')) {
    if (Capacitor.isNativePlatform()) {
      try {
        await FleetAlarm.cancelIds({ ids: [TOLL_REMINDER_NOTIFICATION_ID] });
      } catch (err) {
        console.warn('Erro ao cancelar notificação mensal de pedágio/tag:', err);
      }
    }
    return;
  }

  const targetDate = getNextMonthEndNotificationDate(new Date());
  const title = '🛣️ Último Dia do Mês: Cobrar Pedágio / Tag';
  const body = 'Hoje é o último dia do mês! Lembre-se de conferir o extrato e cobrar o pedágio/tag utilizado pelos motoristas da frota.';

  if (Capacitor.isNativePlatform()) {
    try {
      await setupNotificationChannel();
      await FleetAlarm.scheduleBatch({
        alarms: [
          {
            id: TOLL_REMINDER_NOTIFICATION_ID,
            title,
            body,
            triggerAtMillis: targetDate.getTime(),
            repeatType: 'monthly_last_day',
            hour: 9,
            minute: 0
          }
        ]
      });
      return;
    } catch {}
  }

  await scheduleAppNotification(title, {
    id: TOLL_REMINDER_NOTIFICATION_ID,
    at: targetDate,
    body,
    eventKey: 'toll_monthly_reminder',
    extra: { type: 'toll_monthly_reminder' }
  });
}

export const TOLL_DAY1_REMINDER_NOTIFICATION_ID = 888903;

export function isFirstDayOfMonth(date: Date = new Date()): boolean {
  return date.getDate() === 1;
}

export function getNextFirstOfMonthNotificationDate(fromDate: Date = new Date()): Date {
  const year = fromDate.getFullYear();
  const month = fromDate.getMonth();
  const targetThisMonth = new Date(year, month, 1, 9, 0, 0, 0);
  if (targetThisMonth.getTime() > fromDate.getTime() + 5000) {
    return targetThisMonth;
  }
  return new Date(year, month + 1, 1, 9, 0, 0, 0);
}

export async function scheduleFirstOfMonthTollNotification(): Promise<void> {
  const existingTimer = activeWebScheduledTimers.get(TOLL_DAY1_REMINDER_NOTIFICATION_ID);
  if (existingTimer) {
    window.clearTimeout(existingTimer);
    activeWebScheduledTimers.delete(TOLL_DAY1_REMINDER_NOTIFICATION_ID);
  }

  if (Capacitor.isNativePlatform()) {
    try {
      await LocalNotifications.cancel({ notifications: [{ id: TOLL_DAY1_REMINDER_NOTIFICATION_ID }] });
    } catch {}
  }

  if (!isNotificationEventEnabled('toll_day1_reminder')) {
    if (Capacitor.isNativePlatform()) {
      try {
        await FleetAlarm.cancelIds({ ids: [TOLL_DAY1_REMINDER_NOTIFICATION_ID] });
      } catch (err) {
        console.warn('Erro ao cancelar notificação do dia 01 de pedágio/tag:', err);
      }
    }
    return;
  }

  const targetDate = getNextFirstOfMonthNotificationDate(new Date());
  const title = '🛣️ Dia 01 do Mês: Cobrar Pedágio / Tag';
  const body = 'Hoje é dia 01! Lembre-se de adicionar o valor do pedágio/tag nos pagamentos e incluir junto à cobrança semanal.';

  if (Capacitor.isNativePlatform()) {
    try {
      await setupNotificationChannel();
      await FleetAlarm.scheduleBatch({
        alarms: [
          {
            id: TOLL_DAY1_REMINDER_NOTIFICATION_ID,
            title,
            body,
            triggerAtMillis: targetDate.getTime(),
            repeatType: 'monthly_day1',
            hour: 9,
            minute: 0
          }
        ]
      });
      return;
    } catch {}
  }

  await scheduleAppNotification(title, {
    id: TOLL_DAY1_REMINDER_NOTIFICATION_ID,
    at: targetDate,
    on: {
      day: 1,
      hour: 9,
      minute: 0,
      second: 0,
    },
    body,
    eventKey: 'toll_day1_reminder',
    extra: { type: 'toll_day1_reminder' }
  });
}

function deterministicHashId(key: string, base: number, span: number): number {
  let hash = 2166136261;
  for (let i = 0; i < key.length; i++) {
    hash ^= key.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return base + (Math.abs(hash) % span);
}

function formatLocalIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function isRentedDriverName(driver?: string): boolean {
  if (!driver) return false;
  const clean = driver.trim().toLowerCase();
  return clean.length > 0 && clean !== 'não informado' && clean !== 'não definido';
}

let fleetSyncQueue: Promise<void> = Promise.resolve();

/**
 * Agenda nativamente no sistema operacional (AlarmManager RTC_WAKEUP) todos os alertas com data futura
 * (pagamentos 1 dia antes, revisões agendadas, vistorias agendadas, contratos, CNH e seguros)
 * para que sejam disparados pontualmente mesmo com o aplicativo totalmente fechado.
 */
export function syncFleetScheduledNotifications(
  vehicles: Vehicle[],
  contacts: AgendaContact[] = []
): Promise<void> {
  fleetSyncQueue = fleetSyncQueue.then(async () => {
    const now = Date.now();
    const minFutureMs = now + 5000;
    const maxHorizonMs = now + 65 * 24 * 60 * 60 * 1000;

    type NativeAlarmPayload = {
      id: number;
      title: string;
      body: string;
      triggerAtMillis: number;
      repeatType: 'none';
    };

    const paymentAlarms: NativeAlarmPayload[] = [];
    const dateAlarms: NativeAlarmPayload[] = [];
    const usedIds = new Set<number>();

    const pushUnique = (list: NativeAlarmPayload[], item: NativeAlarmPayload) => {
      if (item.triggerAtMillis <= minFutureMs || item.triggerAtMillis > maxHorizonMs) return;
      if (usedIds.has(item.id)) return;
      usedIds.add(item.id);
      list.push(item);
    };

    const paymentReminderEnabled = isNotificationEventEnabled('payment_reminder');
    const maintDateEnabled = isNotificationEventEnabled('maint_scheduled_date');
    const vistoriaDateEnabled = isNotificationEventEnabled('vistoria_scheduled_date');
    const contractExpiringEnabled = isNotificationEventEnabled('contract_expiring');
    const cnhExpiringEnabled = isNotificationEventEnabled('cnh_expiring');
    const insuranceExpiringEnabled = isNotificationEventEnabled('insurance_expiring');
    const tireRotationEnabled = isNotificationEventEnabled('tire_rotation_alert');
    const tireWearEnabled = isNotificationEventEnabled('tire_wear_alert');
    const birthdayReminderEnabled = isNotificationEventEnabled('driver_birthday_reminder');

    for (const v of vehicles) {
      const label = `${v.brand} (${v.plate})`;

      if (paymentReminderEnabled && isRentedDriverName(v.driver)) {
        const scheduledPaymentDates = new Set<string>();

        for (const p of v.weeklyPayments || []) {
          if (!p.date || isWeeklyPaymentPreviousContract(p) || isWeeklyPaymentPaid(p)) continue;
          const dueLocal = new Date(`${p.date}T09:00:00`);
          if (Number.isNaN(dueLocal.getTime())) continue;
          scheduledPaymentDates.add(p.date);

          const reminderDate = new Date(dueLocal);
          reminderDate.setDate(reminderDate.getDate() - 1);
          const dueBR = new Date(`${p.date}T12:00:00`).toLocaleDateString('pt-BR');
          const val = Number(p.amount) || Number(v.valorSemanal) || 0;
          const valStr = val > 0 ? ` de R$ ${val.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}` : '';

          pushUnique(paymentAlarms, {
            id: deterministicHashId(`pay:${v.id}:${p.date}`, 600000, 99999),
            title: `💰 Lembrete de Pagamento Amanhã: ${label}`,
            body: `Amanhã (${dueBR}) vence o pagamento semanal${valStr} do motorista ${v.driver || 'responsável'}.`,
            triggerAtMillis: reminderDate.getTime(),
            repeatType: 'none'
          });
        }

        // Garantia extra caso o veículo tenha startDate e ainda não tenha parcelas materializadas próximas
        if (v.startDate) {
          const anchor = new Date(`${v.startDate}T09:00:00`);
          if (!Number.isNaN(anchor.getTime())) {
            const today0 = new Date();
            today0.setHours(9, 0, 0, 0);
            for (let offsetDays = 1; offsetDays <= 21; offsetDays++) {
              const candidate = new Date(today0);
              candidate.setDate(candidate.getDate() + offsetDays);
              const diffFromStart = Math.round((candidate.getTime() - anchor.getTime()) / (1000 * 60 * 60 * 24));
              if (diffFromStart <= 0 || diffFromStart % 7 !== 0) continue;
              const iso = formatLocalIsoDate(candidate);
              if (scheduledPaymentDates.has(iso)) continue;
              const alreadyPaidOnDate = (v.weeklyPayments || []).some(
                (p) => p.date === iso && isWeeklyPaymentPaid(p)
              );
              if (alreadyPaidOnDate) continue;

              const reminderDate = new Date(candidate);
              reminderDate.setDate(reminderDate.getDate() - 1);
              const dueBR = candidate.toLocaleDateString('pt-BR');
              const val = Number(v.valorSemanal) || 0;
              const valStr = val > 0 ? ` de R$ ${val.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}` : '';

              pushUnique(paymentAlarms, {
                id: deterministicHashId(`pay:${v.id}:${iso}`, 600000, 99999),
                title: `💰 Lembrete de Pagamento Amanhã: ${label}`,
                body: `Amanhã (${dueBR}) vence o pagamento semanal${valStr} do motorista ${v.driver || 'responsável'}.`,
                triggerAtMillis: reminderDate.getTime(),
                repeatType: 'none'
              });
            }
          }
        }
      }

      if (maintDateEnabled && v.preventiveMaintDate) {
        const dt = new Date(`${v.preventiveMaintDate}T09:00:00`);
        if (!Number.isNaN(dt.getTime())) {
          pushUnique(dateAlarms, {
            id: deterministicHashId(`maint:${v.id}:${v.preventiveMaintDate}`, 500000, 99999),
            title: `🔧 Revisão Programada para Hoje: ${label}`,
            body: `A manutenção preventiva do veículo ${v.brand} ${v.model} está agendada para hoje.`,
            triggerAtMillis: dt.getTime(),
            repeatType: 'none'
          });
        }
      }

      if (vistoriaDateEnabled && v.nextVistoriaDate) {
        const dt = new Date(`${v.nextVistoriaDate}T09:00:00`);
        if (!Number.isNaN(dt.getTime())) {
          pushUnique(dateAlarms, {
            id: deterministicHashId(`vist:${v.id}:${v.nextVistoriaDate}`, 500000, 99999),
            title: `📅 Vistoria Agendada para Hoje: ${label}`,
            body: `Há uma vistoria programada hoje para o motorista ${v.driver || 'responsável'}.`,
            triggerAtMillis: dt.getTime(),
            repeatType: 'none'
          });
        }
      }

      if (contractExpiringEnabled && v.endDate && isRentedDriverName(v.driver)) {
        const endDt = new Date(`${v.endDate}T09:00:00`);
        if (!Number.isNaN(endDt.getTime())) {
          for (const daysBefore of [7, 1, 0]) {
            const alertDt = new Date(endDt);
            alertDt.setDate(alertDt.getDate() - daysBefore);
            pushUnique(dateAlarms, {
              id: deterministicHashId(`contract:${v.id}:${v.endDate}:${daysBefore}`, 500000, 99999),
              title: `⏳ Contrato Vencendo: ${label}`,
              body:
                daysBefore === 0
                  ? `O contrato do motorista ${v.driver || ''} vence hoje!`
                  : `O contrato do motorista ${v.driver || ''} vence em ${daysBefore} dia(s).`,
              triggerAtMillis: alertDt.getTime(),
              repeatType: 'none'
            });
          }
        }
      }

      if (cnhExpiringEnabled && v.driverCnhExpiration) {
        const cnhDt = new Date(`${v.driverCnhExpiration}T09:00:00`);
        if (!Number.isNaN(cnhDt.getTime())) {
          for (const daysBefore of [15, 3, 0]) {
            const alertDt = new Date(cnhDt);
            alertDt.setDate(alertDt.getDate() - daysBefore);
            pushUnique(dateAlarms, {
              id: deterministicHashId(`cnh:${v.id}:${v.driverCnhExpiration}:${daysBefore}`, 500000, 99999),
              title: `🪪 Alerta de CNH: ${v.driver || v.plate}`,
              body:
                daysBefore === 0
                  ? `A CNH do motorista do veículo ${label} vence hoje!`
                  : `A CNH do motorista do veículo ${label} vence em ${daysBefore} dia(s).`,
              triggerAtMillis: alertDt.getTime(),
              repeatType: 'none'
            });
          }
        }
      }

      const insDateStr = v.insuranceExpirationDate || v.seguroVencimento;
      if (insuranceExpiringEnabled && insDateStr) {
        const insDt = new Date(`${insDateStr}T09:00:00`);
        if (!Number.isNaN(insDt.getTime())) {
          for (const daysBefore of [15, 3, 0]) {
            const alertDt = new Date(insDt);
            alertDt.setDate(alertDt.getDate() - daysBefore);
            pushUnique(dateAlarms, {
              id: deterministicHashId(`ins:${v.id}:${insDateStr}:${daysBefore}`, 500000, 99999),
              title: `🛡️ Alerta de Seguro: ${label}`,
              body:
                daysBefore === 0
                  ? `O seguro do veículo ${label} vence HOJE! Providencie a renovação da apólice.`
                  : `O seguro do veículo ${label} vence em ${daysBefore} dia(s). Lembre-se de renovar a apólice.`,
              triggerAtMillis: alertDt.getTime(),
              repeatType: 'none'
            });
          }
        }
      }

      if (v.tireRemindersPushEnabled !== false) {
        if (tireRotationEnabled && v.tireRotationNextDate) {
          const rotDt = new Date(`${v.tireRotationNextDate}T09:00:00`);
          if (!Number.isNaN(rotDt.getTime())) {
            const kmTargetNote = v.tireRotationNextKm
              ? ` (meta: ${v.tireRotationNextKm.toLocaleString('pt-BR')} KM)`
              : '';
            for (const daysBefore of [1, 0]) {
              const alertDt = new Date(rotDt);
              alertDt.setDate(alertDt.getDate() - daysBefore);
              pushUnique(dateAlarms, {
                id: deterministicHashId(`tirerot:${v.id}:${v.tireRotationNextDate}:${daysBefore}`, 500000, 99999),
                title: `🔄 Rodízio de Pneus Programado: ${label}`,
                body:
                  daysBefore === 0
                    ? `Hoje é o dia agendado para realizar o rodízio dos pneus do veículo ${label}${kmTargetNote}.`
                    : `Amanhã está agendado o rodízio dos pneus do veículo ${label}${kmTargetNote}.`,
                triggerAtMillis: alertDt.getTime(),
                repeatType: 'none'
              });
            }
          }
        }

        if (tireWearEnabled && v.tireReplacementReminderDate) {
          const repDt = new Date(`${v.tireReplacementReminderDate}T09:00:00`);
          if (!Number.isNaN(repDt.getTime())) {
            for (const daysBefore of [3, 0]) {
              const alertDt = new Date(repDt);
              alertDt.setDate(alertDt.getDate() - daysBefore);
              pushUnique(dateAlarms, {
                id: deterministicHashId(`tirerep:${v.id}:${v.tireReplacementReminderDate}:${daysBefore}`, 500000, 99999),
                title: `🛞 Lembrete de Troca de Pneus: ${label}`,
                body:
                  daysBefore === 0
                    ? `Hoje é a data programada para avaliar/trocar os pneus do veículo ${label}.`
                    : `Faltam ${daysBefore} dia(s) para o lembrete de troca dos pneus do veículo ${label}.`,
                triggerAtMillis: alertDt.getTime(),
                repeatType: 'none'
              });
            }
          }
        }

        if (tireWearEnabled && Array.isArray(v.tires)) {
          for (const tire of v.tires) {
            if (!tire.replacementReminderDate) continue;
            const tDt = new Date(`${tire.replacementReminderDate}T09:00:00`);
            if (Number.isNaN(tDt.getTime())) continue;
            const spec = getTireCategorySpec(tire);
            for (const daysBefore of [3, 0]) {
              const alertDt = new Date(tDt);
              alertDt.setDate(alertDt.getDate() - daysBefore);
              pushUnique(dateAlarms, {
                id: deterministicHashId(`tirerep:${v.id}:${tire.position}:${tire.replacementReminderDate}:${daysBefore}`, 500000, 99999),
                title: `🛞 Troca de Pneu (${tire.position}): ${label}`,
                body:
                  daysBefore === 0
                    ? `Hoje vence o lembrete de troca do pneu ${tire.brand} (${spec.shortLabel}) na posição ${tire.position}.`
                    : `Faltam ${daysBefore} dia(s) para o lembrete de troca do pneu ${tire.brand} (${spec.shortLabel}) em ${tire.position}.`,
                triggerAtMillis: alertDt.getTime(),
                repeatType: 'none'
              });
            }
          }
        }
      }
    }

    if (birthdayReminderEnabled) {
      const driverBirthdays = collectDriverBirthdays(vehicles, contacts);
      for (const bday of driverBirthdays) {
        const vehLabel =
          bday.vehicleBrand || bday.vehiclePlate
            ? ` (${[bday.vehicleBrand, bday.vehiclePlate].filter(Boolean).join(' • ')})`
            : '';

        const candidateReminders = [bday.reminderDateAt9Am, bday.nextYearReminderDateAt9Am];
        for (const remDate of candidateReminders) {
          const triggerMs = remDate.getTime();
          if (triggerMs <= minFutureMs || triggerMs > maxHorizonMs) continue;
          pushUnique(dateAlarms, {
            id: deterministicHashId(
              `bday:${bday.driverKey}:${formatLocalIsoDate(remDate)}`,
              500000,
              99999
            ),
            title: `🎂 Amanhã é Aniversário de ${bday.driverName}!`,
            body: `Falta 1 dia para o aniversário de ${bday.driverName}${vehLabel} (${bday.nextBirthdayBr}). Abra o app para enviar a mensagem de felicidades!`,
            triggerAtMillis: triggerMs,
            repeatType: 'none',
          });
        }
      }
    }

    if (Capacitor.isNativePlatform()) {
      try {
        await setupNotificationChannel();
        await FleetAlarm.scheduleBatch({
          alarms: paymentAlarms,
          clearRangeStart: 600000,
          clearRangeEnd: 699999
        });
        await FleetAlarm.scheduleBatch({
          alarms: dateAlarms,
          clearRangeStart: 500000,
          clearRangeEnd: 599999
        });
      } catch (err) {
        console.warn('Erro ao sincronizar agendamentos nativos da frota:', err);
      }
    } else if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
      for (const [id, timerId] of activeWebScheduledTimers.entries()) {
        if (id >= 500000 && id <= 699999) {
          window.clearTimeout(timerId);
          activeWebScheduledTimers.delete(id);
        }
      }
      for (const item of [...paymentAlarms, ...dateAlarms]) {
        const delay = item.triggerAtMillis - Date.now();
        if (delay > 1000 && delay <= 2147483647) {
          const timerId = window.setTimeout(() => {
            activeWebScheduledTimers.delete(item.id);
            showWebNotification(item.title, item.body);
          }, delay);
          activeWebScheduledTimers.set(item.id, timerId);
        }
      }
    }
  });

  return fleetSyncQueue;
}

export async function checkAndNotifyVehicleTireUpdate(
  prevVehicle: Vehicle | undefined,
  nextVehicle: Vehicle
): Promise<void> {
  if (nextVehicle.tireRemindersPushEnabled === false) return;

  const label = `${nextVehicle.brand} (${nextVehicle.plate})`;
  const prevRot = prevVehicle ? getVehicleTireRotationStatus(prevVehicle) : null;
  const nextRot = getVehicleTireRotationStatus(nextVehicle);

  const rotationTriggeredNow =
    (nextRot.needsRotation && (!prevRot || !prevRot.needsRotation || nextRot.nextDate !== prevRot.nextDate || nextRot.nextKm !== prevRot.nextKm)) ||
    (nextRot.isNearRotation && (!prevRot || (!prevRot.isNearRotation && !prevRot.needsRotation)));

  if (rotationTriggeredNow) {
    const kmInfo =
      nextRot.kmRemaining !== null
        ? nextRot.kmRemaining <= 0
          ? `KM vencido há ${Math.abs(nextRot.kmRemaining).toLocaleString('pt-BR')} km`
          : `Faltam ${nextRot.kmRemaining.toLocaleString('pt-BR')} km`
        : '';
    const dateInfo =
      nextRot.nextDate
        ? `Data: ${new Date(`${nextRot.nextDate}T12:00:00`).toLocaleDateString('pt-BR')}`
        : '';
    const detail = [kmInfo, dateInfo].filter(Boolean).join(' • ');
    await sendAppNotification(
      nextRot.needsRotation
        ? `🔄 Rodízio de Pneus Pendente: ${label}`
        : `🔄 Rodízio de Pneus Próximo: ${label}`,
      {
        body: detail
          ? `Realizar rodízio dos pneus de ${label} (${detail}).`
          : `Veículo ${label} precisa realizar rodízio dos pneus.`,
        eventKey: 'tire_rotation_alert',
      }
    );
  }

  const prevRep = prevVehicle ? getVehicleTireReplacementSummary(prevVehicle) : null;
  const nextRep = getVehicleTireReplacementSummary(nextVehicle);

  const replacementTriggeredNow =
    (nextRep.needsReplacement && (!prevRep || !prevRep.needsReplacement || nextVehicle.tireReplacementReminderDate !== prevVehicle?.tireReplacementReminderDate)) ||
    (nextRep.isNearReplacement && (!prevRep || (!prevRep.isNearReplacement && !prevRep.needsReplacement)));

  if (replacementTriggeredNow) {
    const replaceDetails = (nextVehicle.tires || [])
      .map((t) => ({
        tire: t,
        info: getTireHealthInfo(t, nextVehicle.currentKm || 0, nextRot.intervalKm, nextVehicle.tireRotationLastKm),
      }))
      .filter(({ info }) => info.needsReplacement || info.isWarning);

    const summaryText = replaceDetails.length > 0
      ? replaceDetails
          .slice(0, 2)
          .map(({ tire, info }) => `${tire.position} (${info.categorySpec.shortLabel}: ${info.drivenKm.toLocaleString('pt-BR')}/${info.expectedLifeKm.toLocaleString('pt-BR')} km)`)
          .join('; ')
      : `Lembrete de troca programado para ${label}.`;

    await sendAppNotification(
      nextRep.needsReplacement
        ? `🛞 Troca de Pneus Necessária: ${label}`
        : `⚠️ Atenção: Troca de Pneus Próxima: ${label}`,
      {
        body: summaryText,
        eventKey: 'tire_wear_alert',
      }
    );
  }
}

export async function checkDailyFleetTireNotifications(vehicles: Vehicle[]): Promise<void> {
  for (const v of vehicles) {
    if (v.tireRemindersPushEnabled === false) continue;
    const label = `${v.brand} (${v.plate})`;

    const rot = getVehicleTireRotationStatus(v);
    if (rot.needsRotation || rot.isNearRotation) {
      const kmInfo =
        rot.kmRemaining !== null
          ? rot.kmRemaining <= 0
            ? `ultrapassou em ${Math.abs(rot.kmRemaining).toLocaleString('pt-BR')} km`
            : `faltam ${rot.kmRemaining.toLocaleString('pt-BR')} km`
          : '';
      await sendAppNotification(
        rot.needsRotation
          ? `🔄 Rodízio de Pneus Pendente: ${label}`
          : `🔄 Lembrete de Rodízio de Pneus: ${label}`,
        {
          body: kmInfo
            ? `Rodízio dos pneus de ${label}: ${kmInfo}.`
            : `Está na data programada para realizar o rodízio dos pneus de ${label}.`,
          eventKey: 'tire_rotation_alert',
        }
      );
    }

    const rep = getVehicleTireReplacementSummary(v);
    if (rep.needsReplacement || rep.isNearReplacement) {
      await sendAppNotification(
        rep.needsReplacement
          ? `🛞 Alerta de Troca de Pneus: ${label}`
          : `⚠️ Lembrete de Troca de Pneus: ${label}`,
        {
          body:
            rep.replaceCount > 0
              ? `${rep.replaceCount} pneu(s) atingiram o limite de troca neste veículo.`
              : rep.warningCount > 0
              ? `${rep.warningCount} pneu(s) com desgaste em atenção/meia-vida.`
              : `Data de lembrete de troca de pneus atingida para ${label}.`,
          eventKey: 'tire_wear_alert',
        }
      );
    }
  }
}

const BIRTHDAY_NOTIFIED_STORAGE_KEY = 'fleet_driver_birthday_notified_v1';

export async function checkDailyDriverBirthdayNotifications(
  vehicles: Vehicle[],
  contacts: AgendaContact[] = []
): Promise<void> {
  if (!isNotificationEventEnabled('driver_birthday_reminder')) return;

  let notifiedMap: Record<string, string> = {};
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      const raw = localStorage.getItem(BIRTHDAY_NOTIFIED_STORAGE_KEY);
      if (raw) notifiedMap = JSON.parse(raw) || {};
    } catch {
      notifiedMap = {};
    }
  }

  const upcoming = collectDriverBirthdays(vehicles, contacts);
  let updatedMap = false;

  for (const bday of upcoming) {
    if (bday.daysUntilBirthday !== 1) continue;
    const dedupKey = `${bday.driverKey}:${bday.nextBirthdayIso}:d1`;
    if (notifiedMap[dedupKey]) continue;

    const vehLabel =
      bday.vehicleBrand || bday.vehiclePlate
        ? ` (${[bday.vehicleBrand, bday.vehiclePlate].filter(Boolean).join(' • ')})`
        : '';

    notifiedMap[dedupKey] = new Date().toISOString();
    updatedMap = true;

    await sendAppNotification(`🎂 Amanhã é Aniversário de ${bday.driverName}!`, {
      body: `Falta 1 dia para o aniversário de ${bday.driverName}${vehLabel} (${bday.nextBirthdayBr}). Toque para enviar a mensagem de felicidades!`,
      eventKey: 'driver_birthday_reminder',
      extra: {
        type: 'driver_birthday_reminder',
        driverKey: bday.driverKey,
        nextBirthdayIso: bday.nextBirthdayIso,
      },
    });
  }

  if (updatedMap && typeof window !== 'undefined' && window.localStorage) {
    try {
      localStorage.setItem(BIRTHDAY_NOTIFIED_STORAGE_KEY, JSON.stringify(notifiedMap));
    } catch {
      // ignore storage quota errors
    }
  }
}


