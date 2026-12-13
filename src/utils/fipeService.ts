import { Vehicle } from '../types';

export interface FipeResult {
  fipeCode: string;
  fipeValue: number;
  refMonth: string;
  vehicleName: string;
  brand: string;
  modelYear: number;
}

export interface FipeOption {
  codigo: string;
  nome: string;
}

export type FipeVehicleTypeV1 = 'carros' | 'motos' | 'caminhoes';

const V1_TO_V2_TYPE: Record<FipeVehicleTypeV1, 'cars' | 'motorcycles' | 'trucks'> = {
  carros: 'cars',
  motos: 'motorcycles',
  caminhoes: 'trucks',
};

async function fetchWithTimeout(url: string, timeoutMs = 8000): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Helper to convert FIPE currency string "R$ 45.200,00" to number 45200
 */
export function parseFipeValueStr(valStr: string): number {
  if (!valStr) return 0;
  const clean = valStr.replace('R$', '').replace(/\./g, '').replace(',', '.').trim();
  const num = parseFloat(clean);
  return isNaN(num) ? 0 : num;
}

/**
 * Fetch FIPE brands list with automatic multi-provider fallback:
 * Parallelum v1 -> Parallelum v2 -> BrasilAPI
 */
export async function fetchFipeBrands(vehicleType: FipeVehicleTypeV1): Promise<FipeOption[]> {
  // 1. Parallelum v1
  try {
    const res = await fetchWithTimeout(`https://parallelum.com.br/fipe/api/v1/${vehicleType}/marcas`);
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data) && data.length > 0) return data;
    }
  } catch (err) {
    console.warn('FIPE v1 marcas falhou, tentando fallback v2:', err);
  }

  // 2. Parallelum v2 fallback
  const v2Type = V1_TO_V2_TYPE[vehicleType];
  try {
    const res = await fetchWithTimeout(`https://fipe.parallelum.com.br/api/v2/${v2Type}/brands`);
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data) && data.length > 0) {
        return data.map((b: any) => ({ codigo: String(b.code), nome: b.name }));
      }
    }
  } catch (err) {
    console.warn('FIPE v2 brands falhou, tentando fallback BrasilAPI:', err);
  }

  // 3. BrasilAPI fallback
  const res = await fetchWithTimeout(`https://brasilapi.com.br/api/fipe/marcas/v1/${vehicleType}`);
  if (res.ok) {
    const data = await res.json();
    if (Array.isArray(data) && data.length > 0) {
      return data.map((b: any) => ({ codigo: String(b.valor), nome: b.nome }));
    }
  }

  throw new Error('unavailable');
}

/**
 * Fetch FIPE models list with automatic fallback (Parallelum v1 -> v2)
 */
export async function fetchFipeModels(vehicleType: FipeVehicleTypeV1, brandId: string): Promise<FipeOption[]> {
  try {
    const res = await fetchWithTimeout(`https://parallelum.com.br/fipe/api/v1/${vehicleType}/marcas/${brandId}/modelos`);
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data?.modelos)) return data.modelos;
    }
  } catch (err) {
    console.warn('FIPE v1 modelos falhou, tentando fallback v2:', err);
  }

  const v2Type = V1_TO_V2_TYPE[vehicleType];
  const res = await fetchWithTimeout(`https://fipe.parallelum.com.br/api/v2/${v2Type}/brands/${brandId}/models`);
  if (res.ok) {
    const data = await res.json();
    if (Array.isArray(data)) {
      return data.map((m: any) => ({ codigo: String(m.code), nome: m.name }));
    }
  }

  throw new Error('unavailable');
}

/**
 * Fetch FIPE years list with automatic fallback (Parallelum v1 -> v2)
 */
export async function fetchFipeYears(vehicleType: FipeVehicleTypeV1, brandId: string, modelId: string): Promise<FipeOption[]> {
  try {
    const res = await fetchWithTimeout(`https://parallelum.com.br/fipe/api/v1/${vehicleType}/marcas/${brandId}/modelos/${modelId}/anos`);
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data)) return data;
    }
  } catch (err) {
    console.warn('FIPE v1 anos falhou, tentando fallback v2:', err);
  }

  const v2Type = V1_TO_V2_TYPE[vehicleType];
  const res = await fetchWithTimeout(`https://fipe.parallelum.com.br/api/v2/${v2Type}/brands/${brandId}/models/${modelId}/years`);
  if (res.ok) {
    const data = await res.json();
    if (Array.isArray(data)) {
      return data.map((y: any) => ({ codigo: String(y.code), nome: y.name }));
    }
  }

  throw new Error('unavailable');
}

/**
 * Fetch final FIPE details by selection IDs with automatic fallback (Parallelum v1 -> v2)
 */
export async function fetchFipeDetailBySelection(
  vehicleType: FipeVehicleTypeV1,
  brandId: string,
  modelId: string,
  yearId: string
): Promise<FipeResult> {
  try {
    const res = await fetchWithTimeout(
      `https://parallelum.com.br/fipe/api/v1/${vehicleType}/marcas/${brandId}/modelos/${modelId}/anos/${yearId}`
    );
    if (res.ok) {
      const detail = await res.json();
      return {
        fipeCode: detail.CodigoFipe || '',
        fipeValue: parseFipeValueStr(detail.Valor),
        refMonth: detail.MesReferencia || new Date().toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' }),
        vehicleName: detail.Modelo || '',
        brand: detail.Marca || '',
        modelYear: detail.AnoModelo || new Date().getFullYear(),
      };
    }
  } catch (err) {
    console.warn('FIPE v1 detalhe falhou, tentando fallback v2:', err);
  }

  const v2Type = V1_TO_V2_TYPE[vehicleType];
  const res = await fetchWithTimeout(
    `https://fipe.parallelum.com.br/api/v2/${v2Type}/brands/${brandId}/models/${modelId}/years/${encodeURIComponent(yearId)}`
  );
  if (!res.ok) {
    throw new Error('unavailable');
  }
  const detail = await res.json();
  return {
    fipeCode: detail.codeFipe || '',
    fipeValue: typeof detail.price === 'number' ? detail.price : parseFipeValueStr(detail.price),
    refMonth: detail.referenceMonth || new Date().toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' }),
    vehicleName: detail.model || '',
    brand: detail.brand || '',
    modelYear: detail.modelYear || new Date().getFullYear(),
  };
}

/**
 * Fetch FIPE data directly by FIPE Code (e.g. "001460-5")
 * Uses Parallelum FIPE API v2 as primary source (with BrasilAPI fallback)
 */
export async function fetchFipeByCode(fipeCode: string, modelYear?: number): Promise<FipeResult | null> {
  if (!fipeCode) return null;
  let cleanCode = fipeCode.trim().replace(/[^0-9-]/g, '');
  if (!cleanCode.includes('-') && cleanCode.length === 7) {
    cleanCode = `${cleanCode.substring(0, 6)}-${cleanCode.substring(6)}`;
  }
  if (!cleanCode) return null;

  let sawUnavailable = false;
  let sawNetworkError = false;

  // 1. Primary: Parallelum FIPE API v2
  const vehicleTypes: Array<'cars' | 'motorcycles' | 'trucks'> = ['cars', 'motorcycles', 'trucks'];
  for (const vType of vehicleTypes) {
    try {
      const yearsRes = await fetchWithTimeout(`https://fipe.parallelum.com.br/api/v2/${vType}/${cleanCode}/years`);
      if (yearsRes.status === 404) {
        continue;
      }
      if (!yearsRes.ok) {
        sawUnavailable = true;
        break;
      }
      const yearsData = await yearsRes.json();
      if (!Array.isArray(yearsData) || yearsData.length === 0) {
        continue;
      }

      let targetYear = yearsData.find((y: any) => !String(y.code || '').startsWith('32000')) || yearsData[0];
      if (modelYear) {
        const yearStr = String(modelYear);
        const exactMatch = yearsData.find(
          (y: any) => String(y.code || '').startsWith(`${yearStr}-`) || String(y.name || '').startsWith(yearStr)
        );
        if (exactMatch) targetYear = exactMatch;
      }

      const detailRes = await fetchWithTimeout(
        `https://fipe.parallelum.com.br/api/v2/${vType}/${cleanCode}/years/${encodeURIComponent(targetYear.code)}`
      );
      if (!detailRes.ok) {
        if (detailRes.status !== 404) sawUnavailable = true;
        break;
      }
      const detail = await detailRes.json();
      const valueNum = typeof detail.price === 'number' ? detail.price : parseFipeValueStr(detail.price);

      return {
        fipeCode: detail.codeFipe || cleanCode,
        fipeValue: valueNum,
        refMonth: detail.referenceMonth || new Date().toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' }),
        vehicleName: detail.model || `${detail.brand || ''} ${detail.modelYear || ''}`.trim(),
        brand: detail.brand || '',
        modelYear: detail.modelYear || modelYear || new Date().getFullYear(),
      };
    } catch (err) {
      console.error(`Error fetching FIPE v2 (${vType}) by code:`, err);
      sawNetworkError = true;
      break;
    }
  }

  // 2. Fallback: BrasilAPI
  try {
    const res = await fetchWithTimeout(`https://brasilapi.com.br/api/fipe/preco/v1/${cleanCode}`);
    if (res.status === 404) {
      if (!sawUnavailable && !sawNetworkError) return null;
      throw new Error(sawUnavailable ? 'unavailable' : 'offline');
    }
    if (!res.ok) {
      throw new Error('unavailable');
    }
    const data = await res.json();
    if (!Array.isArray(data) || data.length === 0) return null;

    let match = data[0];
    if (modelYear) {
      const yearMatch = data.find((item: any) => item.anoModelo === modelYear);
      if (yearMatch) match = yearMatch;
    }

    const valueNum = typeof match.valor === 'number' ? match.valor : parseFipeValueStr(match.valor);
    return {
      fipeCode: match.codigoFipe || cleanCode,
      fipeValue: valueNum,
      refMonth: match.mesReferencia || new Date().toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' }),
      vehicleName: match.modelo || `${match.marca} ${match.anoModelo}`,
      brand: match.marca || '',
      modelYear: match.anoModelo || modelYear || new Date().getFullYear(),
    };
  } catch (err: any) {
    console.error('Error fetching FIPE fallback by code:', err);
    if (err?.message === 'unavailable' || sawUnavailable) {
      throw new Error('unavailable');
    }
    if (!sawUnavailable && !sawNetworkError && err?.message !== 'offline') {
      return null;
    }
    throw new Error('offline');
  }
}

/**
 * Search FIPE value by Brand, Model name, and Year using Parallelum FIPE API (v1 with v2 fallback)
 */
export async function fetchFipeByDetails(brand: string, model: string, year: number): Promise<FipeResult | null> {
  if (!brand || !model) return null;

  try {
    // 1. Fetch brands list (uses v1 -> v2 -> BrasilAPI fallback)
    const brandsData = await fetchFipeBrands('carros');
    const targetBrand = brand.toLowerCase().trim();
    const foundBrand = brandsData.find((b) =>
      b.nome.toLowerCase().includes(targetBrand) || targetBrand.includes(b.nome.toLowerCase())
    );
    if (!foundBrand) return null;

    // 2. Fetch models list (uses v1 -> v2 fallback)
    const modelsList = await fetchFipeModels('carros', foundBrand.codigo);
    const targetModel = model.toLowerCase().trim();
    const foundModel = modelsList.find((m) => {
      const mName = m.nome.toLowerCase();
      return mName.includes(targetModel) || targetModel.includes(mName.split(' ')[0]);
    });
    if (!foundModel) return null;

    // 3. Fetch years list (uses v1 -> v2 fallback)
    const yearsData = await fetchFipeYears('carros', foundBrand.codigo, foundModel.codigo);
    const targetYearStr = String(year);
    const foundYear = yearsData.find((y) => y.nome.includes(targetYearStr)) || yearsData[0];
    if (!foundYear) return null;

    // 4. Fetch value details (uses v1 -> v2 fallback)
    const detail = await fetchFipeDetailBySelection('carros', foundBrand.codigo, foundModel.codigo, foundYear.codigo);
    return {
      ...detail,
      vehicleName: detail.vehicleName || `${foundBrand.nome} ${detail.modelYear}`,
      brand: detail.brand || foundBrand.nome,
      modelYear: detail.modelYear || year,
    };
  } catch (err) {
    console.error('Error fetching FIPE by details:', err);
    return null;
  }
}

/**
 * Apply a manual FIPE value override to a vehicle and record it in fipeHistory
 */
export function applyManualFipeOverride(vehicle: Vehicle, manualValue: number, manualCode?: string): Vehicle {
  const now = new Date();
  const currentMonthStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const refMonthLabel = `${now.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })} (Manual)`;

  const history = vehicle.fipeHistory || [];
  const existingHistIdx = history.findIndex(h => h.month === currentMonthStr);
  const updatedHistory = [...history];

  if (existingHistIdx >= 0) {
    updatedHistory[existingHistIdx] = { month: currentMonthStr, value: manualValue };
  } else {
    updatedHistory.push({ month: currentMonthStr, value: manualValue });
  }

  return {
    ...vehicle,
    fipeCode: manualCode !== undefined ? manualCode : vehicle.fipeCode,
    fipeValue: manualValue,
    fipeRefMonth: refMonthLabel,
    fipeLastUpdate: currentMonthStr,
    fipeHistory: updatedHistory,
  };
}

/**
 * Automatic Monthly FIPE Sync function
 * Compares vehicle's fipeLastUpdate with current month (YYYY-MM).
 * If outdated or missing (or force = true), fetches official update and appends to history.
 */
export async function syncVehicleFipe(
  vehicle: Vehicle,
  force = false
): Promise<{ updatedVehicle: Vehicle; updated: boolean; error?: string }> {
  const now = new Date();
  const currentMonthStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

  // Check if already updated this month (skip unless forced by manual button click)
  if (!force && vehicle.fipeLastUpdate === currentMonthStr && vehicle.fipeValue) {
    return { updatedVehicle: vehicle, updated: false };
  }

  const modelYear = vehicle.yearModel || vehicle.year || now.getFullYear();
  let fipeData: FipeResult | null = null;
  let lastErr: string | undefined;

  // Try by code first if code exists, then fallback to Brand/Model/Year details
  if (vehicle.fipeCode) {
    try {
      fipeData = await fetchFipeByCode(vehicle.fipeCode, modelYear);
    } catch (e: any) {
      lastErr = e?.message;
    }
  }

  if (!fipeData && vehicle.brand && vehicle.model) {
    try {
      fipeData = await fetchFipeByDetails(vehicle.brand, vehicle.model, modelYear);
    } catch (e: any) {
      lastErr = e?.message;
    }
  }

  if (!fipeData || !fipeData.fipeValue) {
    return {
      updatedVehicle: vehicle,
      updated: false,
      error: lastErr || 'Não foi possível consultar a Tabela FIPE automaticamente.'
    };
  }

  // Update vehicle FIPE information
  const history = vehicle.fipeHistory || [];
  const existingHistIdx = history.findIndex(h => h.month === currentMonthStr);
  const updatedHistory = [...history];

  if (existingHistIdx >= 0) {
    updatedHistory[existingHistIdx] = { month: currentMonthStr, value: fipeData.fipeValue };
  } else {
    updatedHistory.push({ month: currentMonthStr, value: fipeData.fipeValue });
  }

  const updatedVehicle: Vehicle = {
    ...vehicle,
    fipeCode: fipeData.fipeCode || vehicle.fipeCode,
    fipeValue: fipeData.fipeValue,
    fipeRefMonth: fipeData.refMonth,
    fipeLastUpdate: currentMonthStr,
    fipeHistory: updatedHistory,
  };

  return { updatedVehicle, updated: true };
}

/**
 * Seasonal visibility helper for the next year's IPVA field near Tabela FIPE.
 * Visible only in December (targeting year + 1) and January (targeting current year).
 * Hidden automatically from February through November.
 */
export function getSeasonalNextYearIpvaInfo(
  referenceDate: Date = new Date()
): { isVisible: boolean; targetYear: number } {
  const month = referenceDate.getMonth(); // 0 = Jan, 11 = Dec
  const year = referenceDate.getFullYear();

  if (month === 11) {
    return { isVisible: true, targetYear: year + 1 };
  }
  if (month === 0) {
    return { isVisible: true, targetYear: year };
  }
  return { isVisible: false, targetYear: year + 1 };
}

export const BR_STATES: { uf: string; name: string }[] = [
  { uf: 'AC', name: 'Acre' },
  { uf: 'AL', name: 'Alagoas' },
  { uf: 'AP', name: 'Amapá' },
  { uf: 'AM', name: 'Amazonas' },
  { uf: 'BA', name: 'Bahia' },
  { uf: 'CE', name: 'Ceará' },
  { uf: 'DF', name: 'Distrito Federal' },
  { uf: 'ES', name: 'Espírito Santo' },
  { uf: 'GO', name: 'Goiás' },
  { uf: 'MA', name: 'Maranhão' },
  { uf: 'MT', name: 'Mato Grosso' },
  { uf: 'MS', name: 'Mato Grosso do Sul' },
  { uf: 'MG', name: 'Minas Gerais' },
  { uf: 'PA', name: 'Pará' },
  { uf: 'PB', name: 'Paraíba' },
  { uf: 'PR', name: 'Paraná' },
  { uf: 'PE', name: 'Pernambuco' },
  { uf: 'PI', name: 'Piauí' },
  { uf: 'RJ', name: 'Rio de Janeiro' },
  { uf: 'RN', name: 'Rio Grande do Norte' },
  { uf: 'RS', name: 'Rio Grande do Sul' },
  { uf: 'RO', name: 'Rondônia' },
  { uf: 'RR', name: 'Roraima' },
  { uf: 'SC', name: 'Santa Catarina' },
  { uf: 'SP', name: 'São Paulo' },
  { uf: 'SE', name: 'Sergipe' },
  { uf: 'TO', name: 'Tocantins' },
];

interface StateIpvaRule {
  name: string;
  aliquotaPercent: number;
  cashDiscountPercent: number;
  maxInstallmentsNoInterest: number;
  cashDeadlineNote: string;
  installmentNote: string;
  summary: string;
  portalUrl: string;
}

export const STATE_IPVA_PAYMENT_RULES: Record<string, StateIpvaRule> = {
  AC: {
    name: 'Acre',
    aliquotaPercent: 2.0,
    cashDiscountPercent: 10,
    maxInstallmentsNoInterest: 5,
    cashDeadlineNote: '10% em cota única no 1º vencimento (conforme final da placa).',
    installmentNote: 'Até 5x mensais sem juros (sem o desconto de cota única).',
    summary: 'SEFAZ-AC (alíquota padrão 2%) concede 10% à vista ou até 5x sem juros.',
    portalUrl: 'https://sefaz.ac.gov.br/',
  },
  AL: {
    name: 'Alagoas',
    aliquotaPercent: 3.0,
    cashDiscountPercent: 5,
    maxInstallmentsNoInterest: 6,
    cashDeadlineNote: '5% em cota única dentro do prazo inicial estipulado pela SEFAZ-AL.',
    installmentNote: 'Até 6x sem juros no calendário regular (podendo chegar a 10x conforme normativa anual).',
    summary: 'SEFAZ-AL (alíquota padrão 3%) oferece 5% à vista ou até 6x sem juros.',
    portalUrl: 'https://www.sefaz.al.gov.br/',
  },
  AP: {
    name: 'Amapá',
    aliquotaPercent: 3.0,
    cashDiscountPercent: 20,
    maxInstallmentsNoInterest: 6,
    cashDeadlineNote: '20% de desconto em cota única até a data limite do calendário.',
    installmentNote: 'Até 6x mensais sem juros (sem o desconto da cota única).',
    summary: 'SEFAZ-AP (alíquota padrão 3%) concede 20% à vista ou até 6x sem juros.',
    portalUrl: 'https://www.sefaz.ap.gov.br/',
  },
  AM: {
    name: 'Amazonas',
    aliquotaPercent: 2.0,
    cashDiscountPercent: 10,
    maxInstallmentsNoInterest: 3,
    cashDeadlineNote: '10% em cota única no 1º vencimento (ou 5% no 2º mês de referência).',
    installmentNote: 'Até 3x mensais sem juros conforme final da placa.',
    summary: 'SEFAZ-AM (alíquota padrão 2%) oferece 10% à vista ou até 3x sem juros.',
    portalUrl: 'https://www.sefaz.am.gov.br/',
  },
  BA: {
    name: 'Bahia',
    aliquotaPercent: 2.5,
    cashDiscountPercent: 15,
    maxInstallmentsNoInterest: 5,
    cashDeadlineNote: '15% na cota única antecipada (ou 8% até o vencimento da 1ª cota).',
    installmentNote: 'Até 5x mensais sem juros (sem desconto).',
    summary: 'SEFAZ-BA (alíquota padrão 2,5%) oferece até 15% à vista ou até 5x sem juros.',
    portalUrl: 'https://www.sefaz.ba.gov.br/',
  },
  CE: {
    name: 'Ceará',
    aliquotaPercent: 3.0,
    cashDiscountPercent: 5,
    maxInstallmentsNoInterest: 5,
    cashDeadlineNote: '5% em cota única (podendo chegar a 10% com Sua Nota Tem Valor).',
    installmentNote: 'Até 5x mensais sem juros.',
    summary: 'SEFAZ-CE (alíquota padrão 3%) concede 5% à vista ou até 5x sem juros.',
    portalUrl: 'https://www.sefaz.ce.gov.br/',
  },
  DF: {
    name: 'Distrito Federal',
    aliquotaPercent: 3.5,
    cashDiscountPercent: 10,
    maxInstallmentsNoInterest: 6,
    cashDeadlineNote: '10% de desconto para quitação em cota única.',
    installmentNote: 'Até 6x mensais sem juros (respeitando valor mínimo por parcela).',
    summary: 'SEFAZ-DF (alíquota padrão 3,5%) oferece 10% à vista ou até 6x sem juros.',
    portalUrl: 'https://www.receita.fazenda.df.gov.br/',
  },
  ES: {
    name: 'Espírito Santo',
    aliquotaPercent: 2.0,
    cashDiscountPercent: 15,
    maxInstallmentsNoInterest: 6,
    cashDeadlineNote: '15% de desconto em cota única no vencimento inicial.',
    installmentNote: 'Até 6x mensais sem juros (sem desconto).',
    summary: 'SEFAZ-ES (alíquota padrão 2%) concede 15% à vista ou até 6x sem juros.',
    portalUrl: 'https://sefaz.es.gov.br/',
  },
  GO: {
    name: 'Goiás',
    aliquotaPercent: 3.75,
    cashDiscountPercent: 8,
    maxInstallmentsNoInterest: 10,
    cashDeadlineNote: '8% em cota única (acumulável com Nota Fiscal Goiana).',
    installmentNote: 'Até 10x mensais sem juros conforme calendário da placa.',
    summary: 'Economia-GO (alíquota padrão 3,75%) concede 8% à vista ou até 10x sem juros.',
    portalUrl: 'https://www.economia.go.gov.br/',
  },
  MA: {
    name: 'Maranhão',
    aliquotaPercent: 2.5,
    cashDiscountPercent: 10,
    maxInstallmentsNoInterest: 3,
    cashDeadlineNote: '10% em cota única até o prazo limite (geralmente final de fevereiro).',
    installmentNote: 'Até 3x mensais sem juros a partir de março.',
    summary: 'SEFAZ-MA (alíquota padrão 2,5%) oferece 10% à vista ou até 3x sem juros.',
    portalUrl: 'https://sistemas1.sefaz.ma.gov.br/',
  },
  MT: {
    name: 'Mato Grosso',
    aliquotaPercent: 3.0,
    cashDiscountPercent: 5,
    maxInstallmentsNoInterest: 8,
    cashDeadlineNote: 'Até 5% em cota única antecipada (ou 3% conforme data da placa).',
    installmentNote: 'Até 8x mensais sem juros.',
    summary: 'SEFAZ-MT (alíquota padrão 3%) concede até 5% à vista ou até 8x sem juros.',
    portalUrl: 'https://www5.sefaz.mt.gov.br/',
  },
  MS: {
    name: 'Mato Grosso do Sul',
    aliquotaPercent: 3.5,
    cashDiscountPercent: 15,
    maxInstallmentsNoInterest: 5,
    cashDeadlineNote: '15% em cota única antecipada em janeiro.',
    installmentNote: 'Até 5x mensais sem juros de janeiro a maio.',
    summary: 'SEFAZ-MS (alíquota padrão 3,5%) oferece 15% à vista ou até 5x sem juros.',
    portalUrl: 'https://www.sefaz.ms.gov.br/',
  },
  MG: {
    name: 'Minas Gerais',
    aliquotaPercent: 4.0,
    cashDiscountPercent: 3,
    maxInstallmentsNoInterest: 3,
    cashDeadlineNote: '3% em cota única (+3% automático para Bom Pagador em dia, até 6%).',
    installmentNote: 'Até 3x mensais sem juros (sem o desconto da cota única).',
    summary: 'SEF-MG (alíquota padrão 4%) concede 3% à vista (até 6% Bom Pagador) ou até 3x sem juros.',
    portalUrl: 'https://www.fazenda.mg.gov.br/',
  },
  PA: {
    name: 'Pará',
    aliquotaPercent: 2.5,
    cashDiscountPercent: 5,
    maxInstallmentsNoInterest: 3,
    cashDeadlineNote: '5% base à vista (até 10% ou 15% sem multas pelo programa Bom Motorista).',
    installmentNote: 'Até 3x mensais sem juros.',
    summary: 'SEFAZ-PA (alíquota padrão 2,5%) oferece 5% a 15% à vista ou até 3x sem juros.',
    portalUrl: 'https://www.sefa.pa.gov.br/',
  },
  PB: {
    name: 'Paraíba',
    aliquotaPercent: 2.5,
    cashDiscountPercent: 10,
    maxInstallmentsNoInterest: 3,
    cashDeadlineNote: '10% em cota única na data da primeira parcela.',
    installmentNote: 'Até 3x mensais sem juros conforme final da placa.',
    summary: 'SEFAZ-PB (alíquota padrão 2,5%) concede 10% à vista ou até 3x sem juros.',
    portalUrl: 'https://www.sefaz.pb.gov.br/',
  },
  PR: {
    name: 'Paraná',
    aliquotaPercent: 1.9,
    cashDiscountPercent: 6,
    maxInstallmentsNoInterest: 5,
    cashDeadlineNote: '6% de desconto em cota única em janeiro.',
    installmentNote: 'Até 5x mensais sem juros de janeiro a maio.',
    summary: 'Receita-PR (alíquota padrão 1,9%) oferece 6% à vista ou até 5x sem juros.',
    portalUrl: 'https://www.fazenda.pr.gov.br/',
  },
  PE: {
    name: 'Pernambuco',
    aliquotaPercent: 2.4,
    cashDiscountPercent: 7,
    maxInstallmentsNoInterest: 10,
    cashDeadlineNote: '7% de desconto em cota única antecipada.',
    installmentNote: 'Até 10x mensais sem juros (observando valor mínimo da cota).',
    summary: 'SEFAZ-PE (alíquota padrão 2,4%) oferece 7% à vista ou até 10x sem juros.',
    portalUrl: 'https://www.sefaz.pe.gov.br/',
  },
  PI: {
    name: 'Piauí',
    aliquotaPercent: 2.5,
    cashDiscountPercent: 15,
    maxInstallmentsNoInterest: 3,
    cashDeadlineNote: '15% em cota única até janeiro (ou 10% até fevereiro).',
    installmentNote: 'Até 3x mensais sem juros no 1º trimestre.',
    summary: 'SEFAZ-PI (alíquota padrão 2,5%) oferece até 15% à vista ou até 3x sem juros.',
    portalUrl: 'https://portal.sefaz.pi.gov.br/',
  },
  RJ: {
    name: 'Rio de Janeiro',
    aliquotaPercent: 4.0,
    cashDiscountPercent: 3,
    maxInstallmentsNoInterest: 3,
    cashDeadlineNote: '3% de desconto em cota única.',
    installmentNote: 'Até 3x mensais sem juros via DARJ.',
    summary: 'SEFAZ-RJ (alíquota padrão 4%) oferece 3% à vista ou até 3x sem juros.',
    portalUrl: 'https://www.fazenda.rj.gov.br/',
  },
  RN: {
    name: 'Rio Grande do Norte',
    aliquotaPercent: 3.0,
    cashDiscountPercent: 5,
    maxInstallmentsNoInterest: 7,
    cashDeadlineNote: '5% em cota única na 1ª data (acumulável com Nota Potiguar).',
    installmentNote: 'Até 7x mensais sem juros (respeitando valor mínimo da cota).',
    summary: 'SET-RN (alíquota padrão 3%) concede 5% à vista ou até 7x sem juros.',
    portalUrl: 'https://www.set.rn.gov.br/',
  },
  RS: {
    name: 'Rio Grande do Sul',
    aliquotaPercent: 3.0,
    cashDiscountPercent: 3,
    maxInstallmentsNoInterest: 6,
    cashDeadlineNote: '3% base antecipado (pode passar de 20% somando Bom Motorista e Bom Cidadão).',
    installmentNote: 'Até 6x mensais sem juros a partir de janeiro.',
    summary: 'SEFAZ-RS (alíquota padrão 3%) concede 3% base à vista ou até 6x sem juros.',
    portalUrl: 'https://www.sefaz.rs.gov.br/',
  },
  RO: {
    name: 'Rondônia',
    aliquotaPercent: 2.0,
    cashDiscountPercent: 10,
    maxInstallmentsNoInterest: 1,
    cashDeadlineNote: '10% à vista até 60 dias antes do vencimento (ou 5% até 30 dias antes).',
    installmentNote: 'Sem parcelamento direto sem juros no exercício atual (apenas cota única).',
    summary: 'SEFIN-RO (alíquota padrão 2%) oferece até 10% à vista antecipada.',
    portalUrl: 'https://www.sefin.ro.gov.br/',
  },
  RR: {
    name: 'Roraima',
    aliquotaPercent: 3.0,
    cashDiscountPercent: 10,
    maxInstallmentsNoInterest: 10,
    cashDeadlineNote: '10% em cota única até o final de fevereiro.',
    installmentNote: 'Até 10x mensais sem juros (de março a dezembro).',
    summary: 'SEFAZ-RR (alíquota padrão 3%) oferece 10% à vista ou até 10x sem juros.',
    portalUrl: 'https://www.sefaz.rr.gov.br/',
  },
  SC: {
    name: 'Santa Catarina',
    aliquotaPercent: 2.0,
    cashDiscountPercent: 0,
    maxInstallmentsNoInterest: 3,
    cashDeadlineNote: 'Não há desconto percentual padrão na cota única (alíquota reduzida de 2%).',
    installmentNote: 'Até 3x mensais sem juros conforme final da placa.',
    summary: 'SEF-SC (alíquota padrão 2%) permite até 3x sem juros.',
    portalUrl: 'https://www.sef.sc.gov.br/',
  },
  SP: {
    name: 'São Paulo',
    aliquotaPercent: 4.0,
    cashDiscountPercent: 3,
    maxInstallmentsNoInterest: 5,
    cashDeadlineNote: '3% de desconto para pagamento em cota única em janeiro.',
    installmentNote: 'De 3x a 5x mensais sem juros (conforme valor total em UFESPs, de jan a mai).',
    summary: 'SEFAZ-SP (alíquota padrão 4%) oferece 3% à vista em janeiro ou até 5x sem juros.',
    portalUrl: 'https://portal.fazenda.sp.gov.br/',
  },
  SE: {
    name: 'Sergipe',
    aliquotaPercent: 2.5,
    cashDiscountPercent: 10,
    maxInstallmentsNoInterest: 1,
    cashDeadlineNote: '10% em cota única até o prazo limite (final de março).',
    installmentNote: 'Sem parcelamento direto sem juros pela SEFAZ (cartão até 10x possui taxas).',
    summary: 'SEFAZ-SE (alíquota padrão 2,5%) concede 10% à vista.',
    portalUrl: 'https://www.sefaz.se.gov.br/',
  },
  TO: {
    name: 'Tocantins',
    aliquotaPercent: 2.0,
    cashDiscountPercent: 10,
    maxInstallmentsNoInterest: 10,
    cashDeadlineNote: '10% em cota única até o prazo limite em janeiro.',
    installmentNote: 'Até 10x mensais sem juros (observando valor mínimo da parcela).',
    summary: 'SEFAZ-TO (alíquota padrão 2%) oferece 10% à vista em janeiro ou até 10x sem juros.',
    portalUrl: 'https://www.sefaz.to.gov.br/',
  },
};

export function estimateIpvaValueFromFipe(fipeValue: number, stateUf: string): number {
  if (!Number.isFinite(fipeValue) || fipeValue <= 0) return 0;
  const normalizedUf = String(stateUf || '').trim().toUpperCase();
  const rule = STATE_IPVA_PAYMENT_RULES[normalizedUf];
  const rate = rule?.aliquotaPercent ?? 4.0;
  return Math.round(fipeValue * (rate / 100) * 100) / 100;
}

export async function fetchIpvaPaymentOptions(
  stateUf: string,
  year: number
): Promise<import('../types').IpvaPaymentOptionsInfo> {
  const normalizedUf = String(stateUf || '').trim().toUpperCase();
  const rule = STATE_IPVA_PAYMENT_RULES[normalizedUf];
  if (!rule) {
    throw new Error('Estado (UF) não reconhecido.');
  }

  return {
    stateUf: normalizedUf,
    year,
    aliquotaPercent: rule.aliquotaPercent,
    cashDiscountPercent: rule.cashDiscountPercent,
    maxInstallmentsNoInterest: rule.maxInstallmentsNoInterest,
    cashDeadlineNote: rule.cashDeadlineNote,
    installmentNote: rule.installmentNote,
    summary: `${rule.summary} Consulte sempre o portal oficial da SEFAZ-${normalizedUf} para confirmar o valor venal e as datas de ${year}.`,
    sources: [
      {
        title: `Portal Oficial SEFAZ-${normalizedUf}`,
        uri: rule.portalUrl,
      },
    ],
    updatedAt: new Date().toISOString(),
  };
}

export function calculateIpvaPaymentBreakdown(
  ipvaValue: number,
  info: import('../types').IpvaPaymentOptionsInfo
) {
  const safeValue = Number.isFinite(ipvaValue) && ipvaValue > 0 ? ipvaValue : 0;
  const cashDiscountPercent = Math.max(0, Number(info.cashDiscountPercent) || 0);
  const maxInstallmentsNoInterest = Math.max(1, Math.round(Number(info.maxInstallmentsNoInterest) || 1));

  const cashDiscountAmount = Math.round(safeValue * (cashDiscountPercent / 100) * 100) / 100;
  const cashFinalValue = Math.round((safeValue - cashDiscountAmount) * 100) / 100;
  const installmentValue =
    maxInstallmentsNoInterest > 0
      ? Math.round((safeValue / maxInstallmentsNoInterest) * 100) / 100
      : safeValue;

  return {
    cashDiscountPercent,
    cashDiscountAmount,
    cashFinalValue,
    maxInstallmentsNoInterest,
    installmentValue,
  };
}


