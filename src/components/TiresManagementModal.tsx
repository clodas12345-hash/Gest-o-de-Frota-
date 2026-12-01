import React, { useState, useEffect } from 'react';
import { Vehicle, TireState, TireCategory } from '../types';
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
import { requestNotificationPermission } from '../utils/notifications';
import { 
  X, 
  Car, 
  RotateCw, 
  AlertTriangle, 
  CheckCircle2, 
  Save, 
  CircleDot,
  Bell
} from 'lucide-react';

interface TiresManagementModalProps {
  isOpen: boolean;
  onClose: () => void;
  vehicle: Vehicle;
  onUpdateVehicle: (updatedVehicle: Vehicle) => void;
}

const DEFAULT_TIRES = (currentKm: number): TireState[] => [
  {
    id: 'fl',
    position: 'Frontal Esquerdo',
    brand: 'Pirelli',
    model: 'Cinturato P1',
    category: 'intermediario',
    installedKm: Math.max(0, currentKm - 12000),
    expectedLifeKm: 45000,
    installedDate: '2025-01-10',
    twiMm: 5.5,
    status: 'Good'
  },
  {
    id: 'fr',
    position: 'Frontal Direito',
    brand: 'Pirelli',
    model: 'Cinturato P1',
    category: 'intermediario',
    installedKm: Math.max(0, currentKm - 12000),
    expectedLifeKm: 45000,
    installedDate: '2025-01-10',
    twiMm: 5.5,
    status: 'Good'
  },
  {
    id: 'rl',
    position: 'Traseiro Esquerdo',
    brand: 'Pirelli',
    model: 'Cinturato P1',
    category: 'intermediario',
    installedKm: Math.max(0, currentKm - 15000),
    expectedLifeKm: 45000,
    installedDate: '2024-11-05',
    twiMm: 4.8,
    status: 'Good'
  },
  {
    id: 'rr',
    position: 'Traseiro Direito',
    brand: 'Pirelli',
    model: 'Cinturato P1',
    category: 'intermediario',
    installedKm: Math.max(0, currentKm - 15000),
    expectedLifeKm: 45000,
    installedDate: '2024-11-05',
    twiMm: 4.8,
    status: 'Good'
  },
  {
    id: 'sp',
    position: 'Estepe',
    brand: 'Pirelli',
    model: 'Cinturato P1',
    category: 'premium',
    installedKm: 0,
    expectedLifeKm: 50000,
    installedDate: '2024-06-01',
    twiMm: 7.2,
    status: 'Good'
  }
];

export const TiresManagementModal: React.FC<TiresManagementModalProps> = ({
  isOpen,
  onClose,
  vehicle,
  onUpdateVehicle
}) => {
  const [tires, setTires] = useState<TireState[]>(() => {
    if (vehicle.tires && vehicle.tires.length > 0) return vehicle.tires;
    return DEFAULT_TIRES(vehicle.currentKm || 0);
  });

  const [rotationIntervalKm, setRotationIntervalKm] = useState<number>(
    vehicle.tireRotationIntervalKm || 10000
  );
  const [rotationLastKm, setRotationLastKm] = useState<number | ''>(
    vehicle.tireRotationLastKm !== undefined ? vehicle.tireRotationLastKm : ''
  );
  const [rotationLastDate, setRotationLastDate] = useState<string>(
    vehicle.tireRotationLastDate || ''
  );
  const [rotationNextKm, setRotationNextKm] = useState<number | ''>(
    vehicle.tireRotationNextKm !== undefined ? vehicle.tireRotationNextKm : ''
  );
  const [rotationNextDate, setRotationNextDate] = useState<string>(
    vehicle.tireRotationNextDate || ''
  );
  const [replacementReminderDate, setReplacementReminderDate] = useState<string>(
    vehicle.tireReplacementReminderDate || ''
  );
  const [pushEnabled, setPushEnabled] = useState<boolean>(
    vehicle.tireRemindersPushEnabled !== false
  );

  useEffect(() => {
    if (vehicle.tires && vehicle.tires.length > 0) {
      setTires(vehicle.tires);
    }
    setRotationIntervalKm(vehicle.tireRotationIntervalKm || 10000);
    setRotationLastKm(vehicle.tireRotationLastKm !== undefined ? vehicle.tireRotationLastKm : '');
    setRotationLastDate(vehicle.tireRotationLastDate || '');
    setRotationNextKm(vehicle.tireRotationNextKm !== undefined ? vehicle.tireRotationNextKm : '');
    setRotationNextDate(vehicle.tireRotationNextDate || '');
    setReplacementReminderDate(vehicle.tireReplacementReminderDate || '');
    setPushEnabled(vehicle.tireRemindersPushEnabled !== false);
  }, [
    isOpen,
    vehicle.tires,
    vehicle.tireRotationIntervalKm,
    vehicle.tireRotationLastKm,
    vehicle.tireRotationLastDate,
    vehicle.tireRotationNextKm,
    vehicle.tireRotationNextDate,
    vehicle.tireReplacementReminderDate,
    vehicle.tireRemindersPushEnabled,
  ]);

  const [selectedTire, setSelectedTire] = useState<TireState | null>(null);
  const [, setIsEditing] = useState(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  if (!isOpen) return null;

  const getTireByPos = (pos: TireState['position']): TireState => {
    return tires.find(t => t.position === pos) || {
      id: pos,
      position: pos,
      brand: 'Não informado',
      category: 'intermediario',
      installedKm: vehicle.currentKm || 0,
      expectedLifeKm: 45000,
      status: 'Good' as const,
      twiMm: 6
    };
  };

  const getTireHealth = (tire: TireState) => {
    return getTireHealthInfo(
      tire,
      vehicle.currentKm || 0,
      Number(rotationIntervalKm) || 10000,
      rotationLastKm === '' ? vehicle.tireRotationLastKm : Number(rotationLastKm)
    );
  };

  const handleSaveTires = (newTires: TireState[]) => {
    setTires(newTires);
    onUpdateVehicle({
      ...vehicle,
      tires: newTires
    });
    setSuccessMsg('Configuração de pneus atualizada com sucesso!');
    setTimeout(() => setSuccessMsg(null), 3500);
  };

  const handleRotateTires = async () => {
    if (pushEnabled) {
      await requestNotificationPermission();
    }
    const baseVehicle: Vehicle = {
      ...vehicle,
      tires,
      tireRotationIntervalKm: Math.max(1000, Number(rotationIntervalKm) || 10000),
      tireRemindersPushEnabled: pushEnabled,
    };
    const rotatedVehicle = buildRotatedVehicleTires(
      baseVehicle,
      vehicle.currentKm || 0,
      getLocalTodayIso()
    );
    setTires(rotatedVehicle.tires || []);
    setRotationLastKm(rotatedVehicle.tireRotationLastKm ?? '');
    setRotationLastDate(rotatedVehicle.tireRotationLastDate || '');
    setRotationNextKm(rotatedVehicle.tireRotationNextKm ?? '');
    setRotationNextDate('');
    onUpdateVehicle(rotatedVehicle);
    setSuccessMsg('Rodízio de pneus realizado e salvo! Próximo rodízio programado automaticamente.');
    setTimeout(() => setSuccessMsg(null), 4000);
  };

  const handleSaveRotationAndReminders = async () => {
    if (pushEnabled) {
      await requestNotificationPermission();
    }
    const safeInterval = Math.max(1000, Number(rotationIntervalKm) || 10000);
    const parsedLastKm = rotationLastKm === '' ? undefined : Math.max(0, Number(rotationLastKm) || 0);
    const parsedNextKm =
      rotationNextKm !== ''
        ? Math.max(0, Number(rotationNextKm) || 0)
        : parsedLastKm !== undefined
        ? parsedLastKm + safeInterval
        : undefined;

    onUpdateVehicle({
      ...vehicle,
      tires,
      tireRotationIntervalKm: safeInterval,
      tireRotationLastKm: parsedLastKm,
      tireRotationLastDate: rotationLastDate || undefined,
      tireRotationNextKm: parsedNextKm,
      tireRotationNextDate: rotationNextDate || undefined,
      tireReplacementReminderDate: replacementReminderDate || undefined,
      tireRemindersPushEnabled: pushEnabled,
    });
    setSuccessMsg('Campos de rodízio e lembretes de troca salvos com Push ativo!');
    setTimeout(() => setSuccessMsg(null), 3500);
  };

  const handleSaveTireEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTire) return;

    if (pushEnabled && selectedTire.replacementReminderDate) {
      await requestNotificationPermission();
    }

    const cat = inferTireCategory(selectedTire);
    const expectedLifeKm = Number(selectedTire.expectedLifeKm) || TIRE_CATEGORIES[cat].defaultKm;
    const health = getTireHealthInfo(
      { ...selectedTire, category: cat, expectedLifeKm },
      vehicle.currentKm || 0,
      Number(rotationIntervalKm) || 10000,
      vehicle.tireRotationLastKm
    );

    const normalizedTire: TireState = {
      ...selectedTire,
      category: cat,
      expectedLifeKm,
      status: health.status,
    };

    const exists = tires.some(t => t.position === normalizedTire.position);
    const updated = exists
      ? tires.map(t => t.position === normalizedTire.position ? normalizedTire : t)
      : [...tires, normalizedTire];
    handleSaveTires(updated);
    setIsEditing(false);
    setSelectedTire(null);
  };

  const rotationStatus = getVehicleTireRotationStatus({
    ...vehicle,
    tires,
    tireRotationIntervalKm: Number(rotationIntervalKm) || 10000,
    tireRotationLastKm: rotationLastKm === '' ? vehicle.tireRotationLastKm : Number(rotationLastKm),
    tireRotationNextKm: rotationNextKm === '' ? undefined : Number(rotationNextKm),
    tireRotationNextDate: rotationNextDate || undefined,
  });

  const replacementSummary = getVehicleTireReplacementSummary({
    ...vehicle,
    tires,
    tireReplacementReminderDate: replacementReminderDate || undefined,
  });

  return (
    <div className="fixed inset-0 bg-black/85 backdrop-blur-md flex items-center justify-center z-[110] p-3 sm:p-6 animate-in fade-in duration-200">
      <div className="bg-[#121214] border border-white/10 rounded-2xl w-full max-w-4xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
        
        {/* Modal Header */}
        <div className="flex items-center justify-between p-4 sm:p-5 border-b border-white/10 bg-[#18181b]">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-orange-500/10 border border-orange-500/20 flex items-center justify-center text-orange-400">
              <CircleDot className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-white flex items-center gap-2">
                Gestão de Pneus & Rodízio
                <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-orange-500/20 text-orange-300 border border-orange-500/30">
                  {vehicle.plate}
                </span>
              </h2>
              <p className="text-xs text-gray-400">
                {vehicle.brand} {vehicle.model} • Odômetro Atual: {(vehicle.currentKm || 0).toLocaleString('pt-BR')} KM
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleRotateTires}
              className="px-3 py-1.5 bg-orange-600 hover:bg-orange-500 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer shadow-lg shadow-orange-900/30"
              title="Registrar rodízio de pneus entre dianteiros e traseiros"
            >
              <RotateCw className="w-4 h-4" />
              <span>Registrar Rodízio</span>
            </button>
            <button
              onClick={onClose}
              className="p-2 hover:bg-white/10 rounded-xl text-gray-400 hover:text-white transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Success Alert */}
        {successMsg && (
          <div className="p-3 bg-emerald-500/10 border-b border-emerald-500/20 text-xs text-emerald-300 font-bold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            <span>{successMsg}</span>
          </div>
        )}

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6 custom-scrollbar">
          
          {/* Visual Chassis & Tire Diagram */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            
            {/* 2D Chassis Display */}
            <div className="lg:col-span-7 bg-[#16161a] border border-white/10 rounded-2xl p-6 relative flex flex-col items-center">
              <span className="text-[10px] uppercase font-bold text-gray-500 tracking-wider mb-4">
                Frente do Veículo (Direção de Rodagem) ↑
              </span>

              {/* Car Body Blueprint */}
              <div className="relative w-64 h-80 bg-black/40 border-2 border-dashed border-white/15 rounded-3xl flex flex-col justify-between p-4 my-2">
                
                {/* Front Axle */}
                <div className="flex justify-between items-center -mx-8">
                  {/* Front Left */}
                  {(() => {
                    const tire = getTireByPos('Frontal Esquerdo');
                    const health = getTireHealth(tire);
                    return (
                      <button
                        type="button"
                        onClick={() => { setSelectedTire(tire); setIsEditing(true); }}
                        className={`w-20 p-2.5 rounded-xl border text-center transition-all cursor-pointer group shadow-lg ${
                          health.status === 'Good' 
                            ? 'bg-emerald-950/40 border-emerald-500/40 hover:border-emerald-400 text-emerald-300' 
                            : health.status === 'Warning'
                            ? 'bg-amber-950/40 border-amber-500/40 hover:border-amber-400 text-amber-300'
                            : 'bg-rose-950/40 border-rose-500/40 hover:border-rose-400 text-rose-300'
                        }`}
                      >
                        <span className="text-[9px] font-bold block uppercase">Diant. Esq.</span>
                        <span className="text-xs font-mono font-bold block">{health.lifeRemainingPct}%</span>
                        <span className="text-[8px] opacity-85 block truncate">{health.categorySpec.shortLabel}</span>
                        <span className="text-[9px] text-gray-400 truncate block">{tire.brand}</span>
                      </button>
                    );
                  })()}

                  <div className="h-1 bg-white/20 flex-1 mx-2" />

                  {/* Front Right */}
                  {(() => {
                    const tire = getTireByPos('Frontal Direito');
                    const health = getTireHealth(tire);
                    return (
                      <button
                        type="button"
                        onClick={() => { setSelectedTire(tire); setIsEditing(true); }}
                        className={`w-20 p-2.5 rounded-xl border text-center transition-all cursor-pointer group shadow-lg ${
                          health.status === 'Good' 
                            ? 'bg-emerald-950/40 border-emerald-500/40 hover:border-emerald-400 text-emerald-300' 
                            : health.status === 'Warning'
                            ? 'bg-amber-950/40 border-amber-500/40 hover:border-amber-400 text-amber-300'
                            : 'bg-rose-950/40 border-rose-500/40 hover:border-rose-400 text-rose-300'
                        }`}
                      >
                        <span className="text-[9px] font-bold block uppercase">Diant. Dir.</span>
                        <span className="text-xs font-mono font-bold block">{health.lifeRemainingPct}%</span>
                        <span className="text-[8px] opacity-85 block truncate">{health.categorySpec.shortLabel}</span>
                        <span className="text-[9px] text-gray-400 truncate block">{tire.brand}</span>
                      </button>
                    );
                  })()}
                </div>

                {/* Car Center Logo */}
                <div className="flex flex-col items-center justify-center my-auto">
                  <Car className="w-12 h-12 text-white/20" />
                  <span className="text-[10px] font-mono font-bold text-gray-500 mt-1">{vehicle.plate}</span>
                </div>

                {/* Rear Axle */}
                <div className="flex justify-between items-center -mx-8">
                  {/* Rear Left */}
                  {(() => {
                    const tire = getTireByPos('Traseiro Esquerdo');
                    const health = getTireHealth(tire);
                    return (
                      <button
                        type="button"
                        onClick={() => { setSelectedTire(tire); setIsEditing(true); }}
                        className={`w-20 p-2.5 rounded-xl border text-center transition-all cursor-pointer group shadow-lg ${
                          health.status === 'Good' 
                            ? 'bg-emerald-950/40 border-emerald-500/40 hover:border-emerald-400 text-emerald-300' 
                            : health.status === 'Warning'
                            ? 'bg-amber-950/40 border-amber-500/40 hover:border-amber-400 text-amber-300'
                            : 'bg-rose-950/40 border-rose-500/40 hover:border-rose-400 text-rose-300'
                        }`}
                      >
                        <span className="text-[9px] font-bold block uppercase">Tras. Esq.</span>
                        <span className="text-xs font-mono font-bold block">{health.lifeRemainingPct}%</span>
                        <span className="text-[8px] opacity-85 block truncate">{health.categorySpec.shortLabel}</span>
                        <span className="text-[9px] text-gray-400 truncate block">{tire.brand}</span>
                      </button>
                    );
                  })()}

                  <div className="h-1 bg-white/20 flex-1 mx-2" />

                  {/* Rear Right */}
                  {(() => {
                    const tire = getTireByPos('Traseiro Direito');
                    const health = getTireHealth(tire);
                    return (
                      <button
                        type="button"
                        onClick={() => { setSelectedTire(tire); setIsEditing(true); }}
                        className={`w-20 p-2.5 rounded-xl border text-center transition-all cursor-pointer group shadow-lg ${
                          health.status === 'Good' 
                            ? 'bg-emerald-950/40 border-emerald-500/40 hover:border-emerald-400 text-emerald-300' 
                            : health.status === 'Warning'
                            ? 'bg-amber-950/40 border-amber-500/40 hover:border-amber-400 text-amber-300'
                            : 'bg-rose-950/40 border-rose-500/40 hover:border-rose-400 text-rose-300'
                        }`}
                      >
                        <span className="text-[9px] font-bold block uppercase">Tras. Dir.</span>
                        <span className="text-xs font-mono font-bold block">{health.lifeRemainingPct}%</span>
                        <span className="text-[8px] opacity-85 block truncate">{health.categorySpec.shortLabel}</span>
                        <span className="text-[9px] text-gray-400 truncate block">{tire.brand}</span>
                      </button>
                    );
                  })()}
                </div>

              </div>

              {/* Spare Tire (Estepe) */}
              <div className="mt-3">
                {(() => {
                  const tire = getTireByPos('Estepe');
                  const health = getTireHealth(tire);
                  return (
                    <button
                      type="button"
                      onClick={() => { setSelectedTire(tire); setIsEditing(true); }}
                      className="px-4 py-2 rounded-xl border border-white/10 bg-black/60 hover:border-orange-500/40 text-xs font-bold text-gray-300 flex items-center gap-2 transition-all cursor-pointer"
                    >
                      <CircleDot className="w-4 h-4 text-orange-400" />
                      <span>Estepe: {tire.brand} • {health.categorySpec.shortLabel} ({health.lifeRemainingPct}% vida útil)</span>
                    </button>
                  );
                })()}
              </div>
            </div>

            {/* Tire Details / Edit Card */}
            <div className="lg:col-span-5 bg-[#16161a] border border-white/10 rounded-2xl p-5 space-y-4">
              <h3 className="text-xs font-bold text-white uppercase tracking-wider flex items-center justify-between border-b border-white/5 pb-2">
                <span>{selectedTire ? `Editar: ${selectedTire.position}` : 'Detalhes do Pneu'}</span>
                {selectedTire && (
                  <button
                    onClick={() => { setSelectedTire(null); setIsEditing(false); }}
                    className="text-[10px] text-gray-400 hover:text-white"
                  >
                    Fechar
                  </button>
                )}
              </h3>

              {selectedTire ? (
                <form onSubmit={handleSaveTireEdit} className="space-y-3">
                  <div>
                    <label className="text-[10px] font-bold text-gray-400 uppercase block mb-1.5">
                      Classificação do Pneu (Durabilidade)
                    </label>
                    <div className="grid grid-cols-1 gap-1.5">
                      {TIRE_CATEGORY_LIST.map((cat) => {
                        const selectedCat = inferTireCategory(selectedTire);
                        const isSelected = selectedCat === cat.key;
                        return (
                          <button
                            key={cat.key}
                            type="button"
                            onClick={() =>
                              setSelectedTire({
                                ...selectedTire,
                                category: cat.key as TireCategory,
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

                  <div>
                    <label className="text-[10px] font-bold text-gray-400 uppercase block mb-1">Marca do Pneu</label>
                    <input
                      type="text"
                      value={selectedTire.brand}
                      onChange={(e) => setSelectedTire({ ...selectedTire, brand: e.target.value })}
                      placeholder="Ex: Pirelli, Goodyear, Michelin"
                      className="w-full text-xs bg-black border border-white/10 rounded-xl p-2.5 text-white font-medium focus:outline-hidden focus:border-orange-500"
                      required
                    />
                  </div>

                  <div>
                    <label className="text-[10px] font-bold text-gray-400 uppercase block mb-1">Modelo / Medida</label>
                    <input
                      type="text"
                      value={selectedTire.model || ''}
                      onChange={(e) => setSelectedTire({ ...selectedTire, model: e.target.value })}
                      placeholder="Ex: 185/65 R15 Cinturato P1"
                      className="w-full text-xs bg-black border border-white/10 rounded-xl p-2.5 text-white font-medium focus:outline-hidden focus:border-orange-500"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[10px] font-bold text-gray-400 uppercase block mb-1">KM de Instalação</label>
                      <input
                        type="number"
                        value={selectedTire.installedKm}
                        onChange={(e) => setSelectedTire({ ...selectedTire, installedKm: Number(e.target.value) })}
                        className="w-full text-xs bg-black border border-white/10 rounded-xl p-2.5 text-white font-mono font-bold focus:outline-hidden focus:border-orange-500"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold text-gray-400 uppercase block mb-1">Vida Estimada (KM)</label>
                      <input
                        type="number"
                        value={selectedTire.expectedLifeKm}
                        onChange={(e) => setSelectedTire({ ...selectedTire, expectedLifeKm: Number(e.target.value) })}
                        className="w-full text-xs bg-black border border-white/10 rounded-xl p-2.5 text-white font-mono font-bold focus:outline-hidden focus:border-orange-500"
                      />
                      <span className="text-[9px] text-gray-500 block mt-0.5">
                        Faixa: {TIRE_CATEGORIES[inferTireCategory(selectedTire)].rangeText}
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[10px] font-bold text-gray-400 uppercase block mb-1">Sulco TWI (mm)</label>
                      <input
                        type="number"
                        step="0.1"
                        value={selectedTire.twiMm || ''}
                        onChange={(e) => setSelectedTire({ ...selectedTire, twiMm: Number(e.target.value) })}
                        placeholder="Ex: 5.5"
                        className="w-full text-xs bg-black border border-white/10 rounded-xl p-2.5 text-white font-mono font-bold focus:outline-hidden focus:border-orange-500"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold text-gray-400 uppercase block mb-1">Data da Troca</label>
                      <input
                        type="date"
                        value={selectedTire.installedDate || ''}
                        onChange={(e) => setSelectedTire({ ...selectedTire, installedDate: e.target.value })}
                        className="w-full text-xs bg-black border border-white/10 rounded-xl p-2.5 text-white font-medium focus:outline-hidden focus:border-orange-500 scheme-dark"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="text-[10px] font-bold text-amber-300 uppercase block mb-1">
                      Lembrete p/ Troca deste Pneu (Push)
                    </label>
                    <input
                      type="date"
                      value={selectedTire.replacementReminderDate || ''}
                      onChange={(e) => setSelectedTire({ ...selectedTire, replacementReminderDate: e.target.value })}
                      className="w-full text-xs bg-black border border-amber-500/30 rounded-xl p-2.5 text-white font-medium focus:outline-hidden focus:border-amber-400 scheme-dark"
                    />
                  </div>

                  <button
                    type="submit"
                    className="w-full py-2.5 bg-orange-600 hover:bg-orange-500 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer shadow-lg shadow-orange-900/20"
                  >
                    <Save className="w-4 h-4" /> Salvar Alterações no Pneu
                  </button>
                </form>
              ) : (
                <div className="space-y-3">
                  <p className="text-xs text-gray-400 leading-relaxed">
                    Clique em qualquer um dos 4 pneus ou no estepe no diagrama ao lado para definir a classificação (Econômico, Intermediário ou Premium), vida útil e lembrete de troca.
                  </p>

                  <div className="p-3 bg-black/40 rounded-xl border border-white/5 space-y-2">
                    <span className="text-[10px] uppercase font-bold text-gray-400 block">Classificações de Durabilidade:</span>
                    <div className="space-y-1 text-[11px] text-gray-300">
                      {TIRE_CATEGORY_LIST.map((cat) => (
                        <div key={cat.key} className="flex items-center justify-between gap-2">
                          <span className="font-semibold">{cat.label}:</span>
                          <span className="font-mono text-orange-300">{cat.rangeText}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="p-3 bg-black/40 rounded-xl border border-white/5 space-y-2">
                    <span className="text-[10px] uppercase font-bold text-gray-400 block">Legenda de Saúde do Pneu:</span>
                    <div className="space-y-1 text-xs">
                      <div className="flex items-center gap-2 text-emerald-400">
                        <div className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                        <span>Verde: Pneu com boa borracha (&gt; 50% de vida útil)</span>
                      </div>
                      <div className="flex items-center gap-2 text-amber-400">
                        <div className="w-2.5 h-2.5 rounded-full bg-amber-500" />
                        <span>Amarelo: Pneu meia-vida (Atenção para rodízio)</span>
                      </div>
                      <div className="flex items-center gap-2 text-rose-400">
                        <div className="w-2.5 h-2.5 rounded-full bg-rose-500" />
                        <span>Vermelho: Pneu careca / TWI ou KM no limite (Trocar)</span>
                      </div>
                    </div>
                  </div>
                </div>
              )}

            </div>

          </div>

          {/* Rodízio & Lembretes de Troca (Push Ativo) */}
          <div className="bg-[#16161a] border border-orange-500/25 rounded-2xl p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
              <div>
                <h3 className="text-xs font-bold text-orange-300 uppercase tracking-wider flex items-center gap-1.5">
                  <RotateCw className="w-4 h-4 text-orange-400" />
                  <span>Realizar Rodízio & Lembretes de Troca</span>
                </h3>
                <p className="text-[11px] text-gray-400 mt-0.5">
                  Configure os KM e datas para receber alertas Push automáticos de rodízio e troca.
                </p>
              </div>
              <label className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-black/50 border border-white/10 text-xs font-bold cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={pushEnabled}
                  onChange={(e) => setPushEnabled(e.target.checked)}
                  className="w-4 h-4 rounded accent-orange-500 cursor-pointer"
                />
                <Bell className={`w-3.5 h-3.5 ${pushEnabled ? 'text-emerald-400' : 'text-gray-500'}`} />
                <span className={pushEnabled ? 'text-emerald-300' : 'text-gray-400'}>
                  {pushEnabled ? 'Push Ativo' : 'Push Pausado'}
                </span>
              </label>
            </div>

            {(rotationStatus.needsRotation || rotationStatus.isNearRotation || replacementSummary.needsReplacement || replacementSummary.isNearReplacement) && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {(rotationStatus.needsRotation || rotationStatus.isNearRotation) && (
                  <div className={`p-2.5 rounded-xl border text-xs flex items-center gap-2 ${rotationStatus.needsRotation ? 'bg-rose-500/15 border-rose-500/35 text-rose-300' : 'bg-amber-500/15 border-amber-500/35 text-amber-300'}`}>
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>
                      {rotationStatus.kmRemaining !== null
                        ? rotationStatus.kmRemaining <= 0
                          ? `Rodízio vencido há ${Math.abs(rotationStatus.kmRemaining).toLocaleString('pt-BR')} km!`
                          : `Faltam ${rotationStatus.kmRemaining.toLocaleString('pt-BR')} km para o rodízio.`
                        : 'Rodízio programado pela data!'}
                    </span>
                  </div>
                )}
                {(replacementSummary.needsReplacement || replacementSummary.isNearReplacement) && (
                  <div className={`p-2.5 rounded-xl border text-xs flex items-center gap-2 ${replacementSummary.needsReplacement ? 'bg-rose-500/15 border-rose-500/35 text-rose-300' : 'bg-amber-500/15 border-amber-500/35 text-amber-300'}`}>
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>
                      {replacementSummary.replaceCount > 0
                        ? `${replacementSummary.replaceCount} pneu(s) no limite de troca.`
                        : replacementSummary.warningCount > 0
                        ? `${replacementSummary.warningCount} pneu(s) próximos da troca.`
                        : 'Lembrete de troca de pneus próximo/vencido.'}
                    </span>
                  </div>
                )}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              <div>
                <label className="text-[10px] font-bold text-gray-400 uppercase block mb-1">
                  KM do Último Rodízio
                </label>
                <input
                  type="number"
                  value={rotationLastKm}
                  onChange={(e) => {
                    const val = e.target.value === '' ? '' : Number(e.target.value);
                    setRotationLastKm(val);
                    if (val !== '') {
                      setRotationNextKm(Number(val) + (Number(rotationIntervalKm) || 10000));
                    }
                  }}
                  placeholder={String(vehicle.currentKm || 0)}
                  className="w-full text-xs bg-black border border-white/15 rounded-xl p-2.5 text-white font-mono focus:outline-hidden focus:border-orange-500"
                />
              </div>

              <div>
                <label className="text-[10px] font-bold text-gray-400 uppercase block mb-1">
                  Data do Último Rodízio
                </label>
                <input
                  type="date"
                  value={rotationLastDate}
                  onChange={(e) => setRotationLastDate(e.target.value)}
                  className="w-full text-xs bg-black border border-white/15 rounded-xl p-2.5 text-white font-mono focus:outline-hidden focus:border-orange-500 scheme-dark"
                />
              </div>

              <div>
                <label className="text-[10px] font-bold text-gray-400 uppercase block mb-1">
                  Intervalo do Rodízio (KM)
                </label>
                <input
                  type="number"
                  value={rotationIntervalKm}
                  onChange={(e) => {
                    const nextInterval = Number(e.target.value) || 10000;
                    setRotationIntervalKm(nextInterval);
                    if (rotationLastKm !== '') {
                      setRotationNextKm(Number(rotationLastKm) + nextInterval);
                    }
                  }}
                  placeholder="10000"
                  className="w-full text-xs bg-black border border-white/15 rounded-xl p-2.5 text-white font-mono focus:outline-hidden focus:border-orange-500"
                />
              </div>

              <div>
                <label className="text-[10px] font-bold text-orange-300 uppercase block mb-1">
                  Próximo Rodízio (KM)
                </label>
                <input
                  type="number"
                  value={rotationNextKm}
                  onChange={(e) => setRotationNextKm(e.target.value === '' ? '' : Number(e.target.value))}
                  placeholder="Ex: 60000"
                  className="w-full text-xs bg-black border border-orange-500/30 rounded-xl p-2.5 text-white font-mono focus:outline-hidden focus:border-orange-400"
                />
              </div>

              <div>
                <label className="text-[10px] font-bold text-orange-300 uppercase block mb-1">
                  Lembrete p/ Realizar Rodízio (Data)
                </label>
                <input
                  type="date"
                  value={rotationNextDate}
                  onChange={(e) => setRotationNextDate(e.target.value)}
                  className="w-full text-xs bg-black border border-orange-500/30 rounded-xl p-2.5 text-white font-mono focus:outline-hidden focus:border-orange-400 scheme-dark"
                />
              </div>

              <div>
                <label className="text-[10px] font-bold text-amber-300 uppercase block mb-1">
                  Lembrete de Troca dos Pneus (Data)
                </label>
                <input
                  type="date"
                  value={replacementReminderDate}
                  onChange={(e) => setReplacementReminderDate(e.target.value)}
                  className="w-full text-xs bg-black border border-amber-500/30 rounded-xl p-2.5 text-white font-mono focus:outline-hidden focus:border-amber-400 scheme-dark"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-white/10">
              <button
                type="button"
                onClick={handleRotateTires}
                className="px-3.5 py-2 bg-orange-600/20 hover:bg-orange-600/35 border border-orange-500/40 text-orange-300 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer"
              >
                <RotateCw className="w-3.5 h-3.5" />
                <span>Realizar Rodízio Agora ({(vehicle.currentKm || 0).toLocaleString('pt-BR')} km)</span>
              </button>
              <button
                type="button"
                onClick={handleSaveRotationAndReminders}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer shadow-lg shadow-emerald-900/20"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Salvar Rodízio & Lembretes</span>
              </button>
            </div>
          </div>

        </div>

      </div>
    </div>
  );
};
