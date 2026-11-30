import { Capacitor, registerPlugin } from '@capacitor/core';
import { LocalNotifications, Weekday, Schedule } from '@capacitor/local-notifications';

const CHANNEL_ID = 'fleet_notifications';
const PREFS_STORAGE_KEY = 'fleet_notification_preferences';
const BatteryOptimization = registerPlugin<any>('BatteryOptimization');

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
  | 'sinistro_logged'
  | 'fuel_low_alert'
  | 'document_uploaded'
  | 'caucao_updated'
  | 'backup_completed'
  | 'fipe_updated'
  | 'fipe_monthly_sync'
  | 'custom_reminder'
  | 'toll_monthly_reminder'
  | 'toll_day1_reminder';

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
    title: 'Alerta de Desgaste ou Troca de Pneus',
    description: 'Notifica quando um pneu é marcado com status de Atenção ou Troca Necessária.',
    category: 'Manutenção e Pneus',
    sampleTitle: '🛞 Alerta de Pneus: Volkswagen Gol (JKL-3456)',
    sampleBody: 'Há pneu(s) com status de desgaste crítico ou atenção precisando de avaliação.'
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
  sinistro_logged: true,
  fuel_low_alert: true,
  document_uploaded: true,
  caucao_updated: true,
  backup_completed: true,
  fipe_updated: true,
  fipe_monthly_sync: true,
  custom_reminder: true,
  toll_monthly_reminder: true,
  toll_day1_reminder: true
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

export async function setupNotificationChannel() {
  if (Capacitor.isNativePlatform()) {
    try {
      await LocalNotifications.createChannel({
        id: CHANNEL_ID,
        name: 'Alertas e Lembretes da Frota',
        description: 'Notificações críticas de revisões, cobranças e vistorias',
        importance: 5, // Importance Level 5 (Max)
        visibility: 1, // Public (Visible on lock screen)
        sound: 'default',
        vibration: true,
        lights: true,
        lightColor: '#34d399'
      });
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

export async function requestIgnoreBatteryOptimization(): Promise<void> {
  if (Capacitor.isNativePlatform()) {
    try {
      await BatteryOptimization.requestIgnoreBatteryOptimizations();
      await BatteryOptimization.requestScheduleExactAlarm();
    } catch (err) {
      console.warn('Erro ao solicitar exceção de otimização de bateria:', err);
    }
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

export async function requestNotificationPermission(): Promise<boolean> {
  if (Capacitor.isNativePlatform()) {
    try {
      await setupNotificationChannel();
      const status = await LocalNotifications.requestPermissions();
      const granted = status.display === 'granted';
      if (granted) {
        await requestIgnoreBatteryOptimization();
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

  const notificationId = options?.id || Math.floor(Math.random() * 1000000) + 1;
  const targetDate = options?.at || new Date(Date.now() + 1000);

  if (Capacitor.isNativePlatform()) {
    try {
      await setupNotificationChannel();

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
            body: options?.body || '',
            id: notificationId,
            smallIcon: 'ic_stat_icon',
            iconColor: '#34d399',
            sound: 'default',
            channelId: CHANNEL_ID,
            extra: options?.extra,
            foreground: true,
            isExactNotification: true,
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
        new Notification(title, {
          body: options?.body,
          icon: '/logo.png'
        });
      } else if (delay <= 2147483647) {
        const tId = window.setTimeout(() => {
          activeWebScheduledTimers.delete(notificationId);
          new Notification(title, {
            body: options?.body,
            icon: '/logo.png'
          });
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
    at: new Date(Date.now() + 500)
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

    if (!isNotificationEventEnabled('vistoria_friday')) return;

    if (Capacitor.isNativePlatform()) {
      try {
        await setupNotificationChannel();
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
            isExactNotification: true,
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
      } catch (err) {
        console.warn('Erro ao agendar lembretes de vistoria:', err);
      }
    } else if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
      for (const slot of VISTORIA_REMINDER_SLOTS) {
        const nextDate = getNextSlotDate(slot);
        const delay = Math.max(0, nextDate.getTime() - Date.now());
        if (delay > 1000 && delay <= 2147483647) {
          const timerId = window.setTimeout(() => {
            try {
              new Notification(slot.title, {
                body: slot.body,
                icon: '/logo.png'
              });
            } catch {}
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
    hash = (hash * 31 + contractId.charCodeAt(i)) % 400000;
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
  try {
    const { preAlertId, dueAlertId } = getDeterministicContractNotificationIds(contractId);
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

  if (!isNotificationEventEnabled('toll_monthly_reminder')) {
    if (Capacitor.isNativePlatform()) {
      try {
        await LocalNotifications.cancel({ notifications: [{ id: TOLL_REMINDER_NOTIFICATION_ID }] });
      } catch (err) {
        console.warn('Erro ao cancelar notificação mensal de pedágio/tag:', err);
      }
    }
    return;
  }

  const targetDate = getNextMonthEndNotificationDate(new Date());
  await scheduleAppNotification('🛣️ Último Dia do Mês: Cobrar Pedágio / Tag', {
    id: TOLL_REMINDER_NOTIFICATION_ID,
    at: targetDate,
    body: 'Hoje é o último dia do mês! Lembre-se de conferir o extrato e cobrar o pedágio/tag utilizado pelos motoristas da frota.',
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

  if (!isNotificationEventEnabled('toll_day1_reminder')) {
    if (Capacitor.isNativePlatform()) {
      try {
        await LocalNotifications.cancel({ notifications: [{ id: TOLL_DAY1_REMINDER_NOTIFICATION_ID }] });
      } catch (err) {
        console.warn('Erro ao cancelar notificação do dia 01 de pedágio/tag:', err);
      }
    }
    return;
  }

  const targetDate = getNextFirstOfMonthNotificationDate(new Date());
  await scheduleAppNotification('🛣️ Dia 01 do Mês: Cobrar Pedágio / Tag', {
    id: TOLL_DAY1_REMINDER_NOTIFICATION_ID,
    at: targetDate,
    on: {
      day: 1,
      hour: 9,
      minute: 0,
      second: 0,
    },
    body: 'Hoje é dia 01! Lembre-se de adicionar o valor do pedágio/tag nos pagamentos e incluir junto à cobrança semanal.',
    eventKey: 'toll_day1_reminder',
    extra: { type: 'toll_day1_reminder' }
  });
}
