import React, { useState, useEffect, useMemo } from 'react';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';
import {
  Wrench,
  Plus,
  Edit2,
  Trash2,
  X,
  Search,
  CheckCircle,
  AlertCircle,
  MapPin,
  RefreshCw,
  Check,
  ShieldCheck,
  Cpu,
} from 'lucide-react';

export interface MachineItem {
  id: number;
  department_code: string;
  mc_line: string;
  machine_name: string;
  area_zone: string;
  sort_order: number;
  is_active?: number;
}

interface MachineManagerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onUpdated?: () => void;
  departmentCode?: string;
}

export const MachineManagerModal: React.FC<MachineManagerModalProps> = ({
  isOpen,
  onClose,
  onUpdated,
  departmentCode = 'ASSY',
}) => {
  const { language, t } = useAuth();

  const [machines, setMachines] = useState<MachineItem[]>([]);
  const [zones, setZones] = useState<string[]>([]);
  const [selectedZone, setSelectedZone] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Add / Edit dialog state
  const [isAdding, setIsAdding] = useState<boolean>(false);
  const [editingItem, setEditingItem] = useState<MachineItem | null>(null);
  const [isCustomZone, setIsCustomZone] = useState<boolean>(false);
  const [formData, setFormData] = useState<{
    mcLine: string;
    machineName: string;
    areaZone: string;
    sortOrder: number;
  }>({
    mcLine: '',
    machineName: '',
    areaZone: 'Assembly Auto',
    sortOrder: 1,
  });

  const [submitting, setSubmitting] = useState<boolean>(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const loadMachines = async () => {
    setLoading(true);
    setFeedback(null);
    try {
      const data = await api.getMachines(departmentCode);
      const loadedMachines: MachineItem[] = data?.machines || [];
      const loadedZones: string[] =
        data?.zones && data.zones.length > 0
          ? data.zones
          : Array.from(new Set(loadedMachines.map((m) => m.area_zone).filter(Boolean)));
      setMachines(loadedMachines);
      setZones(loadedZones);
    } catch (err: any) {
      setFeedback({
        type: 'error',
        message: err.message || (language === 'th' ? 'ไม่สามารถโหลดรายชื่อเครื่องจักรได้' : 'Failed to load machines'),
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      loadMachines();
    } else {
      setIsAdding(false);
      setEditingItem(null);
      setSearchQuery('');
    }
  }, [isOpen, departmentCode]);

  const zoneCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const m of machines) {
      counts[m.area_zone] = (counts[m.area_zone] || 0) + 1;
    }
    return counts;
  }, [machines]);

  const filteredMachines = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return machines.filter((m) => {
      const matchZone = selectedZone === 'All' || m.area_zone === selectedZone;
      const matchSearch =
        !q ||
        m.mc_line.toLowerCase().includes(q) ||
        (m.machine_name && m.machine_name.toLowerCase().includes(q)) ||
        m.area_zone.toLowerCase().includes(q);
      return matchZone && matchSearch;
    });
  }, [machines, selectedZone, searchQuery]);

  if (!isOpen) return null;

  const handleOpenAdd = () => {
    const defaultZone =
      selectedZone !== 'All' ? selectedZone : zones[0] || 'Assembly Auto';
    const maxOrder = machines.reduce((max, m) => Math.max(max, m.sort_order || 0), 0);
    setFormData({
      mcLine: '',
      machineName: '',
      areaZone: defaultZone,
      sortOrder: maxOrder + 1,
    });
    setIsCustomZone(zones.length === 0);
    setIsAdding(true);
    setEditingItem(null);
  };

  const handleOpenEdit = (item: MachineItem) => {
    setEditingItem(item);
    setIsAdding(false);
    setIsCustomZone(!zones.includes(item.area_zone));
    setFormData({
      mcLine: item.mc_line || '',
      machineName: item.machine_name || '',
      areaZone: item.area_zone || '',
      sortOrder: item.sort_order || 1,
    });
  };

  const handleSaveMachine = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.mcLine.trim()) {
      setFeedback({
        type: 'error',
        message: language === 'th' ? 'กรุณาระบุรหัสเครื่องจักร (MC/Line)' : 'Please enter MC/Line code',
      });
      return;
    }
    if (!formData.areaZone.trim()) {
      setFeedback({
        type: 'error',
        message: language === 'th' ? 'กรุณาระบุ Zone (Area)' : 'Please specify Zone (Area)',
      });
      return;
    }

    setSubmitting(true);
    setFeedback(null);
    try {
      if (isAdding) {
        await api.createMachine({
          departmentCode,
          mcLine: formData.mcLine.trim(),
          machineName: formData.machineName.trim(),
          areaZone: formData.areaZone.trim(),
          sortOrder: formData.sortOrder,
        });
        setFeedback({
          type: 'success',
          message:
            language === 'th'
              ? `เพิ่มเครื่องจักร ${formData.mcLine.trim()} ใน Zone "${formData.areaZone.trim()}" เรียบร้อยแล้ว`
              : `Added machine ${formData.mcLine.trim()} to "${formData.areaZone.trim()}"`,
        });
      } else if (editingItem) {
        await api.updateMachine(editingItem.id, {
          departmentCode,
          mcLine: formData.mcLine.trim(),
          machineName: formData.machineName.trim(),
          areaZone: formData.areaZone.trim(),
          sortOrder: formData.sortOrder,
        });
        setFeedback({
          type: 'success',
          message:
            language === 'th'
              ? `อัปเดตข้อมูลเครื่องจักร ${formData.mcLine.trim()} เรียบร้อยแล้ว`
              : `Updated machine ${formData.mcLine.trim()}`,
        });
      }

      setIsAdding(false);
      setEditingItem(null);
      await loadMachines();
      if (onUpdated) onUpdated();
    } catch (err: any) {
      setFeedback({
        type: 'error',
        message: err.message || (language === 'th' ? 'บันทึกข้อมูลไม่สำเร็จ' : 'Failed to save machine'),
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteMachine = async (item: MachineItem) => {
    const label = item.machine_name ? `${item.mc_line} (${item.machine_name})` : item.mc_line;
    const confirmMsg =
      language === 'th'
        ? `คุณแน่ใจหรือไม่ว่าต้องการลบเครื่องจักร "${label}" ออกจาก Zone "${item.area_zone}"?`
        : `Are you sure you want to delete machine "${label}" from "${item.area_zone}"?`;
    if (!window.confirm(confirmMsg)) return;

    setDeletingId(item.id);
    setFeedback(null);
    try {
      await api.deleteMachine(item.id);
      setFeedback({
        type: 'success',
        message:
          language === 'th'
            ? `ลบเครื่องจักร ${label} เรียบร้อยแล้ว`
            : `Deleted machine ${label}`,
      });
      await loadMachines();
      if (onUpdated) onUpdated();
    } catch (err: any) {
      setFeedback({
        type: 'error',
        message: err.message || (language === 'th' ? 'ลบข้อมูลไม่สำเร็จ' : 'Delete failed'),
      });
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-950/75 backdrop-blur-sm animate-fadeIn overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-5xl my-4 sm:my-8 overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="bg-[#14171C] text-white p-4 sm:p-5 flex items-center justify-between border-b border-slate-800 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-[#F37021] to-amber-500 text-white flex items-center justify-center shadow-lg border border-orange-400/30 shrink-0">
              <Cpu className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base sm:text-lg font-bold text-slate-100">
                  {language === 'th'
                    ? 'จัดการรายชื่อเครื่องจักรแผนก Assembly (ASSY)'
                    : 'Assembly Machine & Zone Manager (ASSY)'}
                </h2>
                <span className="text-[10px] px-2 py-0.5 rounded-full font-bold bg-[#F37021]/20 text-orange-300 border border-[#F37021]/40">
                  Admin / Super Admin
                </span>
              </div>
              <p className="text-xs text-slate-400 hidden sm:block mt-0.5">
                {language === 'th'
                  ? 'เพิ่ม แก้ไข หรือลบ Zone และรหัสเครื่องจักรสำหรับ Dropdown หน้าตรวจเช็คแผนก Assembly'
                  : 'Add, edit, or delete machine zones and MC/Line items for the Assembly checklist dropdown'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Feedback Alert */}
        {feedback && (
          <div
            className={`px-4 py-2.5 text-xs font-semibold flex items-center justify-between shrink-0 ${
              feedback.type === 'success'
                ? 'bg-emerald-50 text-emerald-800 border-b border-emerald-200'
                : 'bg-red-50 text-red-800 border-b border-red-200'
            }`}
          >
            <div className="flex items-center gap-2">
              {feedback.type === 'success' ? (
                <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
              )}
              <span>{feedback.message}</span>
            </div>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="text-slate-400 hover:text-slate-600 p-1"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Filter & Action Toolbar */}
        <div className="bg-slate-50 border-b border-slate-200 p-3 sm:p-4 space-y-3 shrink-0">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
            {/* Zone Filter Pills */}
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-xs font-bold text-slate-600 flex items-center gap-1 mr-1">
                <MapPin className="w-3.5 h-3.5 text-[#F37021]" />
                <span>Zone:</span>
              </span>
              <button
                type="button"
                onClick={() => setSelectedZone('All')}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold transition ${
                  selectedZone === 'All'
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'bg-white text-slate-700 hover:bg-slate-200 border border-slate-200'
                }`}
              >
                {language === 'th' ? `ทั้งหมด (${machines.length})` : `All (${machines.length})`}
              </button>
              {zones.map((z) => (
                <button
                  key={z}
                  type="button"
                  onClick={() => setSelectedZone(z)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold transition ${
                    selectedZone === z
                      ? 'bg-[#F37021] text-white shadow-xs'
                      : 'bg-white text-slate-700 hover:bg-orange-50 border border-slate-200'
                  }`}
                >
                  {z} ({zoneCounts[z] || 0})
                </button>
              ))}
            </div>

            {/* Add Machine Button */}
            <button
              type="button"
              onClick={handleOpenAdd}
              className="px-3.5 py-1.5 rounded-xl bg-[#F37021] hover:bg-[#DE5F14] text-white text-xs font-bold shadow transition flex items-center justify-center gap-1.5 shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>{language === 'th' ? 'เพิ่มเครื่องจักรใหม่' : 'Add Machine'}</span>
            </button>
          </div>

          {/* Search & Refresh */}
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={
                  language === 'th'
                    ? 'ค้นหารหัสเครื่องจักร (MC/Line), ชื่อเครื่องจักร, หรือ Zone...'
                    : 'Search MC/Line, machine name, or zone...'
                }
                className="w-full pl-8 pr-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#F37021]"
              />
            </div>
            <button
              type="button"
              onClick={loadMachines}
              disabled={loading}
              className="px-3 py-1.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-100 text-slate-600 text-xs font-semibold transition flex items-center gap-1"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">{t.refresh}</span>
            </button>
          </div>
        </div>

        {/* Machines Table / List */}
        <div className="flex-1 overflow-y-auto p-3 sm:p-5">
          {loading ? (
            <div className="py-16 text-center text-slate-500 text-xs flex flex-col items-center justify-center gap-2">
              <RefreshCw className="w-6 h-6 animate-spin text-[#F37021]" />
              <span>{t.loading}</span>
            </div>
          ) : filteredMachines.length === 0 ? (
            <div className="py-16 text-center text-slate-500 text-xs bg-slate-50 rounded-2xl border border-dashed border-slate-200 p-8">
              <Wrench className="w-8 h-8 text-slate-400 mx-auto mb-2" />
              <div className="font-semibold text-slate-700 text-sm mb-1">
                {language === 'th' ? 'ไม่พบรายการเครื่องจักร' : 'No machines found'}
              </div>
              <p className="text-slate-400 mb-4">
                {language === 'th'
                  ? 'ลองเปลี่ยนคำค้นหา หรือกดปุ่มเพิ่มเครื่องจักรใหม่ได้เลย'
                  : 'Try adjusting your filter or click Add Machine below.'}
              </p>
              <button
                type="button"
                onClick={handleOpenAdd}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#F37021] hover:bg-[#DE5F14] text-white text-xs font-bold transition shadow"
              >
                <Plus className="w-4 h-4" />
                <span>{language === 'th' ? 'เพิ่มเครื่องจักรใหม่' : 'Add Machine'}</span>
              </button>
            </div>
          ) : (
            <div className="border border-slate-200 rounded-xl overflow-hidden bg-white">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-900 text-white font-semibold">
                    <th className="py-2.5 px-3 w-14 text-center">#</th>
                    <th className="py-2.5 px-3">MC/Line</th>
                    <th className="py-2.5 px-3">Name</th>
                    <th className="py-2.5 px-3">Area (Zone)</th>
                    <th className="py-2.5 px-3 text-right w-36">{t.actionsCol}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredMachines.map((item, idx) => {
                    const isDeleting = deletingId === item.id;
                    return (
                      <tr key={item.id} className="hover:bg-slate-50/80 transition">
                        <td className="py-2.5 px-3 text-center text-slate-400 font-mono">
                          {item.sort_order || idx + 1}
                        </td>
                        <td className="py-2.5 px-3 font-bold text-slate-900 font-mono">
                          {item.mc_line}
                        </td>
                        <td className="py-2.5 px-3 text-slate-700 font-medium">
                          {item.machine_name || <span className="text-slate-300">-</span>}
                        </td>
                        <td className="py-2.5 px-3">
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-orange-50 text-[#F37021] border border-orange-200">
                            <MapPin className="w-3 h-3" />
                            <span>{item.area_zone}</span>
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleOpenEdit(item)}
                              className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold transition inline-flex items-center gap-1"
                            >
                              <Edit2 className="w-3 h-3" />
                              <span>{t.edit}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteMachine(item)}
                              disabled={isDeleting}
                              className="px-2.5 py-1 rounded-lg bg-red-50 hover:bg-red-100 text-red-600 font-semibold transition inline-flex items-center gap-1 disabled:opacity-50"
                            >
                              {isDeleting ? (
                                <RefreshCw className="w-3 h-3 animate-spin" />
                              ) : (
                                <Trash2 className="w-3 h-3" />
                              )}
                              <span>{t.delete}</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="bg-slate-100 border-t border-slate-200 p-3 sm:p-4 flex items-center justify-between text-xs text-slate-500 shrink-0">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#F37021]" />
            <span>
              {language === 'th'
                ? `แสดง ${filteredMachines.length} จากทั้งหมด ${machines.length} เครื่อง • การเปลี่ยนแปลงมีผลกับ Dropdown แผนก Assembly ทันที`
                : `Showing ${filteredMachines.length} of ${machines.length} machines • Updates apply immediately to Assembly checklists.`}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-700 font-semibold transition"
          >
            {t.close}
          </button>
        </div>
      </div>

      {/* Nested Add / Edit Modal */}
      {(isAdding || editingItem) && (
        <div className="fixed inset-0 z-60 flex items-center justify-center p-3 sm:p-4 bg-slate-950/80 backdrop-blur-sm animate-fadeIn">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden flex flex-col">
            <div className="bg-slate-900 text-white p-4 flex items-center justify-between border-b border-slate-800">
              <div className="flex items-center gap-2">
                <Cpu className="w-4 h-4 text-[#F37021]" />
                <h3 className="text-sm font-bold text-slate-100">
                  {isAdding
                    ? language === 'th'
                      ? 'เพิ่มเครื่องจักรใหม่ (Assembly)'
                      : 'Add New Machine (Assembly)'
                    : language === 'th'
                    ? 'แก้ไขข้อมูลเครื่องจักร'
                    : 'Edit Machine'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsAdding(false);
                  setEditingItem(null);
                }}
                className="p-1 rounded-lg text-slate-400 hover:text-white transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveMachine} className="p-4 sm:p-5 space-y-4">
              {/* Zone (Area) */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-semibold text-slate-700">
                    {language === 'th' ? 'Zone / Area เครื่องจักร *' : 'Zone / Area *'}
                  </label>
                  {zones.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        const nextCustom = !isCustomZone;
                        setIsCustomZone(nextCustom);
                        if (nextCustom) {
                          setFormData((prev) => ({ ...prev, areaZone: '' }));
                        } else {
                          setFormData((prev) => ({ ...prev, areaZone: zones[0] || 'Assembly Auto' }));
                        }
                      }}
                      className="text-[11px] text-[#F37021] hover:underline font-semibold"
                    >
                      {isCustomZone
                        ? language === 'th'
                          ? '← เลือกจาก Zone ที่มีอยู่'
                          : '← Select existing zone'
                        : language === 'th'
                        ? '+ เพิ่ม Zone ใหม่'
                        : '+ New Zone'}
                    </button>
                  )}
                </div>

                {isCustomZone || zones.length === 0 ? (
                  <input
                    type="text"
                    required
                    value={formData.areaZone}
                    onChange={(e) => setFormData({ ...formData, areaZone: e.target.value })}
                    placeholder="เช่น Assembly Auto, Assembly Manual..."
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-semibold text-slate-900 focus:ring-2 focus:ring-[#F37021]"
                  />
                ) : (
                  <select
                    value={formData.areaZone}
                    onChange={(e) => setFormData({ ...formData, areaZone: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-semibold text-slate-900 focus:ring-2 focus:ring-[#F37021]"
                  >
                    {zones.map((z) => (
                      <option key={z} value={z}>
                        {z}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              {/* MC/Line */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  MC/Line *
                </label>
                <input
                  type="text"
                  required
                  value={formData.mcLine}
                  onChange={(e) => setFormData({ ...formData, mcLine: e.target.value })}
                  placeholder="เช่น AG10001, MNG-L002, T-11101"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-bold text-slate-900 focus:ring-2 focus:ring-[#F37021]"
                />
              </div>

              {/* Name */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {language === 'th' ? 'ชื่อเครื่องจักร / ไลน์ (Name)' : 'Machine / Line Name (Optional)'}
                </label>
                <input
                  type="text"
                  value={formData.machineName}
                  onChange={(e) => setFormData({ ...formData, machineName: e.target.value })}
                  placeholder="เช่น YAMAHA CAP, 025 #1 (ว่างได้)"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-medium text-slate-900 focus:ring-2 focus:ring-[#F37021]"
                />
              </div>

              {/* Sort Order */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {language === 'th' ? 'ลำดับการแสดงผล (Sort Order)' : 'Sort Order'}
                </label>
                <input
                  type="number"
                  min={1}
                  value={formData.sortOrder}
                  onChange={(e) =>
                    setFormData({ ...formData, sortOrder: parseInt(e.target.value, 10) || 1 })
                  }
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-bold text-slate-900 focus:ring-2 focus:ring-[#F37021]"
                />
              </div>

              {/* Actions */}
              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => {
                    setIsAdding(false);
                    setEditingItem(null);
                  }}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 transition"
                >
                  {t.cancel}
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 rounded-xl text-xs font-bold bg-[#F37021] hover:bg-[#DE5F14] text-white transition shadow flex items-center gap-1.5 disabled:opacity-50"
                >
                  {submitting ? (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Check className="w-3.5 h-3.5" />
                  )}
                  <span>{t.save}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
