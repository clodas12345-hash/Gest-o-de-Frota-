const PUBLIC_WEB_ORIGIN = 'https://ais-dev-nxg4lixniko7ymx3t5cstw-473118395752.us-west2.run.app';
const WHATSAPP_TEMPLATES_STORAGE_KEY = 'fleet_whatsapp_templates';

export type WhatsAppTemplateKey =
  | 'lembrete'
  | 'hoje'
  | 'atrasado'
  | 'atrasado_com_juros'
  | 'bloqueado'
  | 'renovacao'
  | 'aniversario';

export type CoreWhatsAppTemplateCategory = 'pagamento' | 'atraso' | 'renovacao' | 'aniversario';

export const CORE_TO_TEMPLATE_KEY: Record<CoreWhatsAppTemplateCategory, WhatsAppTemplateKey> = {
  pagamento: 'lembrete',
  atraso: 'atrasado',
  renovacao: 'renovacao',
  aniversario: 'aniversario',
};

const WHATSAPP_TEMPLATES_TOLL_MIGRATED_KEY = 'fleet_whatsapp_templates_toll_v2';
const WHATSAPP_TEMPLATES_ATRASO_NOTICE_KEY = 'fleet_whatsapp_templates_atraso_notice_v1';

export const DEFAULT_WHATSAPP_TEMPLATES: Record<WhatsAppTemplateKey, string> = {
  lembrete: `Olá, *{motorista}*! Tudo bem? 😊\n\nPassando para lembrar do pagamento semanal referente ao veículo *{veiculo}* ({placa}).\n\n💵 *Valor Semanal:* R$ {valor_semanal}\n🛣️ *Pedágio / Tag:* R$ {pedagio}\n💰 *Valor Total:* R$ {valor}\n📅 *Vencimento:* {vencimento}\n🔑 *Chave PIX:* {chave_pix}\n\n📌 *Obs.:* Pagamento semanal com pedágio/tag incluso quando houver utilização no período.\n\n(👉 *Caso a mensagem esteja cortada, clique em "LER MAIS" para que o link esteja todo disponível*)\nEnvie o comprovante de pagamento pelo link:\n🔗 {link_comprovante}\n\nAbraços!`,
  hoje: `Olá, *{motorista}*! Tudo bem?\n\nLembrete: *Hoje* é o dia do pagamento semanal referente ao veículo *{veiculo}* ({placa}).\n\n💵 *Valor Semanal:* R$ {valor_semanal}\n🛣️ *Pedágio / Tag:* R$ {pedagio}\n💰 *Valor Total:* R$ {valor}\n🗓️ *Vencimento:* Hoje ({vencimento})\n🔑 *Chave PIX:* {chave_pix}\n\n📌 *Obs.:* Pagamento semanal com pedágio/tag incluso quando houver utilização no período.\n\n(👉 *Caso a mensagem esteja cortada, clique em "LER MAIS" para que o link esteja todo disponível*)\nEnvie o comprovante pelo link:\n🔗 {link_comprovante}\n\nAgradeço a parceria! 👍`,
  atrasado: `Olá, *{motorista}*.\n\nIdentificamos que o pagamento semanal referente ao veículo *{veiculo}* ({placa}) com vencimento em *{vencimento}* consta em *atraso*.\n\n💵 *Valor Semanal:* R$ {valor_semanal}\n🛣️ *Pedágio / Tag:* R$ {pedagio}\n⚠️ *Valor Total em aberto:* R$ {valor}\n🔑 *Chave PIX:* {chave_pix}\n\n📌 *Obs.:* Valor inclui pedágio/tag quando houver utilização no período.\n\n(👉 *Caso a mensagem esteja cortada, clique em "LER MAIS" para que o link esteja todo disponível*)\nRegularize e envie o comprovante pelo link:\n🔗 {link_comprovante}\n\nFicamos no aguardo. Obrigado!\n\n*Evite multas por Atrasos mantenha-se em dia*`,
  atrasado_com_juros: `Olá, *{motorista}*.\n\nIdentificamos que o pagamento semanal do veículo *{veiculo}* ({placa}) está em *atraso*.\n\n💵 *Valor Semanal:* R$ {valor_semanal}\n🛣️ *Pedágio / Tag:* R$ {pedagio}\n⚠️ *Valor original (c/ Pedágio):* R$ {valor}\n➕ *Juros/Multa:* R$ {juros}\n💰 *Total com Juros:* R$ {total_com_juros}\n🔑 *Chave PIX:* {chave_pix}\n\n📌 *Obs.:* Valor inclui pedágio/tag quando houver utilização no período.\n\n(👉 *Caso a mensagem esteja cortada, clique em "LER MAIS" para que o link esteja todo disponível*)\nRegularize e envie o comprovante pelo link:\n🔗 {link_comprovante}\n\nFicamos no aguardo. Obrigado!`,
  bloqueado: `🚨 *AVISO DE BLOQUEIO DO VEÍCULO* 🚨\n\nOlá, *{motorista}*!\n\nInformamos que devido à inadimplência e falta de pagamento do aluguel semanal referente ao veículo *{veiculo}* ({placa}), o sistema realizou o *bloqueio remoto* do veículo por falta de pagamento.\n\n⚠️ *Valor em aberto:* R$ {valor}\n🗓️ *Vencimento original:* {vencimento}\n\n(👉 *Caso a mensagem esteja cortada, clique em "LER MAIS" para que o link esteja todo disponível*)\nPara efetuar a regularização e solicitar o desbloqueio, envie o comprovante de pagamento pelo link:\n🔗 {link_comprovante}\n\nAssim que o pagamento for confirmado, o acesso será liberado. Evite medidas contratuais adicionais.`,
  renovacao: `Olá, *{motorista}*! Tudo bem? 🔄\n\nO período atual do seu contrato de locação do veículo *{veiculo}* (Placa: *{placa}*) está próximo da data de *renovação* (*{vencimento}*).\n\n💵 *Valor semanal vigente:* R$ {valor}\n\nPor favor, confirme se deseja seguir com a renovação do contrato para mantermos tudo regularizado!\n\nQualquer dúvida estou à disposição. 🤝`,
  aniversario: `🎂🎉 *Feliz Aniversário, {motorista}!* 🎉🎂\n\nDesejamos a você muita saúde, paz, sucesso e muitas conquistas nesta nova etapa!\n\nQue o seu dia seja incrível e repleto de alegria. Agradecemos pela parceria de sempre!\n\nForte abraço! 🚗✨\n*{locador}*`,
};

export interface WhatsAppTemplateVariableDef {
  token: string;
  label: string;
  example: string;
}

export const WHATSAPP_TEMPLATE_VARIABLES: WhatsAppTemplateVariableDef[] = [
  { token: '{motorista}', label: 'Motorista', example: 'João Silva' },
  { token: '{veiculo}', label: 'Veículo', example: 'Fiat Mobi Like' },
  { token: '{placa}', label: 'Placa', example: 'ABC-1D23' },
  { token: '{valor_semanal}', label: 'Valor Semanal', example: '650,00' },
  { token: '{pedagio}', label: 'Pedágio / Tag', example: '45,00' },
  { token: '{valor}', label: 'Valor Total', example: '695,00' },
  { token: '{vencimento}', label: 'Vencimento / Data', example: '25/11/2026' },
  { token: '{chave_pix}', label: 'Chave PIX', example: '11953292570' },
  { token: '{juros}', label: 'Juros/Multa', example: '65,00' },
  { token: '{total_com_juros}', label: 'Total c/ Juros', example: '760,00' },
  { token: '{link_comprovante}', label: 'Link Comprovante', example: 'https://...' },
  { token: '{locador}', label: 'Locador', example: 'Gestão de Frota' },
];

export const getPublicWebBaseUrlForTemplates = (): string => {
  if (typeof window !== 'undefined' && window.location?.origin) {
    const orig = window.location.origin;
    if (!orig.includes('localhost') && !orig.includes('127.0.0.1') && !orig.includes('capacitor://')) {
      return orig.replace(/\/+$/, '');
    }
  }
  return PUBLIC_WEB_ORIGIN.replace(/\/+$/, '');
};

export function getAllWhatsAppTemplates(): Record<WhatsAppTemplateKey, string> {
  const result: Record<WhatsAppTemplateKey, string> = { ...DEFAULT_WHATSAPP_TEMPLATES };
  if (typeof window === 'undefined' || !window.localStorage) return result;

  try {
    const rawMap = localStorage.getItem(WHATSAPP_TEMPLATES_STORAGE_KEY);
    if (rawMap) {
      const parsed = JSON.parse(rawMap);
      (Object.keys(DEFAULT_WHATSAPP_TEMPLATES) as WhatsAppTemplateKey[]).forEach((k) => {
        if (typeof parsed?.[k] === 'string' && parsed[k].trim().length > 0) {
          result[k] = parsed[k];
        }
      });
    }
  } catch {
    // ignore malformed JSON
  }

  // Backward-compatible override / sync from individual fleet_payment_msg_* keys
  (Object.keys(DEFAULT_WHATSAPP_TEMPLATES) as WhatsAppTemplateKey[]).forEach((k) => {
    const legacyVal = localStorage.getItem(`fleet_payment_msg_${k}`);
    if (legacyVal && legacyVal.trim().length > 0) {
      result[k] = legacyVal;
    }
  });

  // One-time upgrade of legacy billing templates that did not include Pedágio/Tag wording
  if (localStorage.getItem(WHATSAPP_TEMPLATES_TOLL_MIGRATED_KEY) !== '1') {
    let migrated = false;
    BILLING_TEMPLATE_KEYS.forEach((k) => {
      const val = result[k] || '';
      const lower = val.toLowerCase();
      if (!lower.includes('pedágio') && !lower.includes('pedagio') && !lower.includes('{pedagio}')) {
        result[k] = DEFAULT_WHATSAPP_TEMPLATES[k];
        migrated = true;
      }
    });
    if (migrated) {
      localStorage.setItem(WHATSAPP_TEMPLATES_STORAGE_KEY, JSON.stringify(result));
      (Object.keys(result) as WhatsAppTemplateKey[]).forEach((k) => {
        localStorage.setItem(`fleet_payment_msg_${k}`, result[k]);
      });
    }
    localStorage.setItem(WHATSAPP_TEMPLATES_TOLL_MIGRATED_KEY, '1');
  }

  // One-time addition of "*Evite multas por Atrasos mantenha-se em dia*" to existing saved simple overdue templates
  if (localStorage.getItem(WHATSAPP_TEMPLATES_ATRASO_NOTICE_KEY) !== '1') {
    const atrasadoVal = result.atrasado || '';
    if (!atrasadoVal.toLowerCase().includes('evite multas por atrasos')) {
      result.atrasado = `${atrasadoVal.trimEnd()}\n\n*Evite multas por Atrasos mantenha-se em dia*`;
      localStorage.setItem(WHATSAPP_TEMPLATES_STORAGE_KEY, JSON.stringify(result));
      localStorage.setItem('fleet_payment_msg_atrasado', result.atrasado);
    }
    localStorage.setItem(WHATSAPP_TEMPLATES_ATRASO_NOTICE_KEY, '1');
  }

  return result;
}

export function getWhatsAppTemplate(key: WhatsAppTemplateKey): string {
  return getAllWhatsAppTemplates()[key] || DEFAULT_WHATSAPP_TEMPLATES[key];
}

export function saveWhatsAppTemplate(key: WhatsAppTemplateKey, text: string): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  const current = getAllWhatsAppTemplates();
  const next = { ...current, [key]: text };
  localStorage.setItem(WHATSAPP_TEMPLATES_STORAGE_KEY, JSON.stringify(next));
  localStorage.setItem(`fleet_payment_msg_${key}`, text);
  localStorage.setItem(WHATSAPP_TEMPLATES_TOLL_MIGRATED_KEY, '1');
  if (key === 'atrasado') {
    localStorage.setItem(WHATSAPP_TEMPLATES_ATRASO_NOTICE_KEY, '1');
  }
}

export function saveAllWhatsAppTemplates(templates: Partial<Record<WhatsAppTemplateKey, string>>): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  const current = getAllWhatsAppTemplates();
  const next: Record<WhatsAppTemplateKey, string> = { ...current, ...templates } as Record<WhatsAppTemplateKey, string>;
  localStorage.setItem(WHATSAPP_TEMPLATES_STORAGE_KEY, JSON.stringify(next));
  (Object.keys(next) as WhatsAppTemplateKey[]).forEach((k) => {
    localStorage.setItem(`fleet_payment_msg_${k}`, next[k]);
  });
  localStorage.setItem(WHATSAPP_TEMPLATES_TOLL_MIGRATED_KEY, '1');
  localStorage.setItem(WHATSAPP_TEMPLATES_ATRASO_NOTICE_KEY, '1');
}

export function resetWhatsAppTemplate(key: WhatsAppTemplateKey): string {
  const def = DEFAULT_WHATSAPP_TEMPLATES[key];
  saveWhatsAppTemplate(key, def);
  return def;
}

export const FIRST_OF_MONTH_TOLL_NOTICE =
  '🛣️ *Pedágio / Tag:* Por favor, incluir também o valor referente ao pedágio/tag utilizado no mês anterior.';

const BILLING_TEMPLATE_KEYS: WhatsAppTemplateKey[] = [
  'lembrete',
  'hoje',
  'atrasado',
  'atrasado_com_juros',
];

export function shouldIncludeFirstOfMonthTollNotice(
  dueDateStr?: string,
  referenceDate: Date = new Date()
): boolean {
  const isTodayDay1 = referenceDate.getDate() === 1;
  let isDueDateDay1 = false;
  if (dueDateStr) {
    const isoMatch = dueDateStr.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (isoMatch) {
      isDueDateDay1 = Number(isoMatch[3]) === 1;
    } else {
      const brMatch = dueDateStr.trim().match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
      if (brMatch) {
        isDueDateDay1 = Number(brMatch[1]) === 1;
      }
    }
  }
  return isTodayDay1 || isDueDateDay1;
}

export function appendFirstOfMonthTollNotice(message: string): string {
  if (!message) return message;
  const lower = message.toLowerCase();
  if (lower.includes('pedágio') || lower.includes('pedagio')) {
    return message;
  }

  const cutNoticeMarker = '(👉 *Caso a mensagem';
  const proofLinkMarker = 'Envie o comprovante';
  const regularizeMarker = 'Regularize e envie';

  if (message.includes(cutNoticeMarker)) {
    return message.replace(cutNoticeMarker, `${FIRST_OF_MONTH_TOLL_NOTICE}\n\n${cutNoticeMarker}`);
  }
  if (message.includes(proofLinkMarker)) {
    return message.replace(proofLinkMarker, `${FIRST_OF_MONTH_TOLL_NOTICE}\n\n${proofLinkMarker}`);
  }
  if (message.includes(regularizeMarker)) {
    return message.replace(regularizeMarker, `${FIRST_OF_MONTH_TOLL_NOTICE}\n\n${regularizeMarker}`);
  }
  return `${message.trimEnd()}\n\n${FIRST_OF_MONTH_TOLL_NOTICE}`;
}

export function formatWhatsAppTemplateText(
  template: string,
  driverName: string,
  brand: string,
  model: string,
  plate: string,
  amount: number,
  dueDateStr: string,
  returnLink?: string,
  vehicleId?: string,
  juros?: number,
  diasAtraso?: number,
  options?: {
    includeFirstOfMonthToll?: boolean;
    templateKey?: WhatsAppTemplateKey;
    weeklyBaseAmount?: number;
    tollAmount?: number;
  }
): string {
  const tollVal = Math.max(0, Number(options?.tollAmount) || 0);
  const totalAmount = Number(amount) || 0;
  const weeklyBaseVal =
    options?.weeklyBaseAmount !== undefined
      ? Math.max(0, Number(options.weeklyBaseAmount) || 0)
      : Math.max(0, totalAmount - tollVal);

  const formattedAmount = totalAmount
    ? totalAmount.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    : '0,00';
  const formattedWeeklyBase = weeklyBaseVal
    ? weeklyBaseVal.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    : '0,00';
  const formattedToll = tollVal.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const jurosVal = juros || 0;
  const totalComJurosVal = totalAmount + jurosVal;
  const formattedJuros = jurosVal.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const formattedTotal = totalComJurosVal.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  let formattedDate = 'Hoje';
  if (dueDateStr) {
    const parts = dueDateStr.split('-');
    if (parts.length === 3) {
      formattedDate = `${parts[2]}/${parts[1]}/${parts[0]}`;
    } else {
      formattedDate = dueDateStr;
    }
  }

  const baseLink =
    returnLink && !returnLink.includes('localhost')
      ? returnLink
      : getPublicWebBaseUrlForTemplates();
  const sep = baseLink.includes('?') ? '&' : '?';
  const vehParam = vehicleId ? `&vehicleId=${encodeURIComponent(vehicleId)}` : '';
  const paymentLink = `${baseLink}${sep}mode=pagamento${vehParam}&placa=${encodeURIComponent(plate)}&reqId=${Date.now().toString(36)}`;

  const fullVehicle = `${brand || ''} ${model || ''}`.trim() || 'Veículo';
  const pixKey = (typeof window !== 'undefined' && window.localStorage ? localStorage.getItem('fleet_landlord_pix') : '') || '11953292570';
  const landlordName = (typeof window !== 'undefined' && window.localStorage ? localStorage.getItem('fleet_landlord_name') : '') || 'Gestão de Frota';

  const templateHasTollVar = /\{pedagio\}|\{pedagio_tag\}|\{valor_pedagio\}/i.test(template);

  let formatted = template
    .replace(/\{motorista\}/gi, driverName || 'Locatário')
    .replace(/\{driver\}/gi, driverName || 'Locatário')
    .replace(/\{veiculo\}/gi, fullVehicle)
    .replace(/\{brand\}/gi, brand || 'Veículo')
    .replace(/\{model\}/gi, model || '')
    .replace(/\{placa\}/gi, plate || '')
    .replace(/\{plate\}/gi, plate || '')
    .replace(/\{valor_semanal\}/gi, formattedWeeklyBase)
    .replace(/\{sem_pedagio\}/gi, formattedWeeklyBase)
    .replace(/\{pedagio\}/gi, formattedToll)
    .replace(/\{pedagio_tag\}/gi, formattedToll)
    .replace(/\{valor_pedagio\}/gi, formattedToll)
    .replace(/\{valor\}/gi, formattedAmount)
    .replace(/\{juros\}/gi, formattedJuros)
    .replace(/\{total_com_juros\}/gi, formattedTotal)
    .replace(/\{vencimento\}/gi, formattedDate)
    .replace(/\{data_vencimento\}/gi, formattedDate)
    .replace(/\{chave_pix\}/gi, pixKey)
    .replace(/\{pix\}/gi, pixKey)
    .replace(/\{locador\}/gi, landlordName)
    .replace(/\{dias_atraso\}/gi, String(diasAtraso ?? 0))
    .replace(/\{link_comprovante\}/gi, paymentLink);

  if (tollVal > 0 && !templateHasTollVar) {
    const tollBreakdownBlock = `💵 *Valor Semanal:* R$ ${formattedWeeklyBase}\n🛣️ *Pedágio / Tag:* R$ ${formattedToll}`;
    const pixMarker = '🔑 *Chave PIX:*';
    const cutNoticeMarker = '(👉 *Caso a mensagem';
    if (formatted.includes(pixMarker)) {
      formatted = formatted.replace(pixMarker, `${tollBreakdownBlock}\n${pixMarker}`);
    } else if (formatted.includes(cutNoticeMarker)) {
      formatted = formatted.replace(cutNoticeMarker, `${tollBreakdownBlock}\n\n${cutNoticeMarker}`);
    } else {
      formatted = `${formatted.trimEnd()}\n\n${tollBreakdownBlock}`;
    }
  }

  const shouldAutoAppend = options?.includeFirstOfMonthToll !== false;
  const isBillingTemplate = !options?.templateKey || BILLING_TEMPLATE_KEYS.includes(options.templateKey);

  if (shouldAutoAppend && isBillingTemplate && shouldIncludeFirstOfMonthTollNotice(dueDateStr)) {
    return appendFirstOfMonthTollNotice(formatted);
  }

  return formatted;
}

export function formatBirthdayWhatsAppMessage(params: {
  driverName: string;
  brand?: string;
  model?: string;
  plate?: string;
  birthdayDateIso?: string;
  templateOverride?: string;
}): string {
  const tpl = params.templateOverride ?? getWhatsAppTemplate('aniversario');
  return formatWhatsAppTemplateText(
    tpl,
    params.driverName || 'Motorista',
    params.brand || '',
    params.model || '',
    params.plate || '',
    0,
    params.birthdayDateIso || '',
    undefined,
    undefined,
    0,
    0,
    {
      includeFirstOfMonthToll: false,
      templateKey: 'aniversario',
    }
  );
}

