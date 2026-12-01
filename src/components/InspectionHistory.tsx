import React, { useState, useEffect, useMemo } from 'react';
import { useAuth } from '../context/AuthContext';
import { api, normalizeImageUrl } from '../services/api';
import { localizeQuestion, localizeCategory } from '../i18n/translations';
import { 
  History, 
  Calendar, 
  Building2, 
  CheckCircle2, 
  XCircle, 
  MinusCircle,
  AlertTriangle, 
  Eye, 
  Trash2, 
  RefreshCw, 
  X, 
  ExternalLink,
  Search,
  FileText,
  Pencil,
  Clock,
  UserCheck
} from 'lucide-react';
import { InspectionCodeHistoryModal } from './InspectionCodeHistoryModal';

export const InspectionHistory: React.FC = () => {
  const { user, t, language } = useAuth();
  const [inspections, setInspections] = useState<any[]>([]);
  const [stats, setStats] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  // Filters
  const [selectedDept, setSelectedDept] = useState<string>('all');
  const [selectedYear, setSelectedYear] = useState<string>('all');
  const [selectedMonth, setSelectedMonth] = useState<string>('all');
  const [selectedAuditor, setSelectedAuditor] = useState<string>('all');
  const [auditorList, setAuditorList] = useState<any[]>([]);
  const [loadingAuditors, setLoadingAuditors] = useState<boolean>(false);
  const [searchTerm, setSearchTerm] = useState<string>('');

  // Users Directory for listing all users in department
  const [usersDirectory, setUsersDirectory] = useState<any[]>([]);
  const [loadingUsers, setLoadingUsers] = useState<boolean>(false);

  // Selected inspection for detail modal
  const [activeInspection, setActiveInspection] = useState<any | null>(null);
  const [inspectionItems, setInspectionItems] = useState<any[]>([]);
  const [loadingDetails, setLoadingDetails] = useState<boolean>(false);

  // Inspection code audit trail modal
  const [codeHistoryTarget, setCodeHistoryTarget] = useState<{
    code: string;
    department: string;
    year?: number;
    month?: number;
  } | null>(null);

  const isPrivileged = user?.role === 'admin' || user?.role === 'superadmin' || user?.role === 'manager' || user?.role === 'supervisor';
  const canEditDateTime = user?.role === 'superadmin';

  // Edit Audit Date & Shift Modal State (Superadmin)
  const [editingDateTimeInspection, setEditingDateTimeInspection] = useState<any | null>(null);
  const [editAuditDate, setEditAuditDate] = useState<string>('');
  const [editShift, setEditShift] = useState<string>('เช้า');
  const [savingDateTime, setSavingDateTime] = useState<boolean>(false);

  const handleOpenEditDateTime = (ins: any) => {
    setEditingDateTimeInspection(ins);
    setEditAuditDate(ins.audit_date || '');
    setEditShift(ins.shift || 'เช้า');
  };

  const handleSaveDateTime = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingDateTimeInspection || !editAuditDate) return;

    setSavingDateTime(true);
    try {
      await api.updateInspectionDateTime(editingDateTimeInspection.id, {
        auditDate: editAuditDate.trim(),
        shift: editShift.trim()
      });

      // Update activeInspection if currently viewing it in detail modal
      if (activeInspection && activeInspection.id === editingDateTimeInspection.id) {
        setActiveInspection({
          ...activeInspection,
          audit_date: editAuditDate.trim(),
          shift: editShift.trim()
        });
      }

      setEditingDateTimeInspection(null);
      await loadHistory();
      await loadCodeList();
    } catch (err: any) {
      alert((language === 'en' ? 'Failed to update date & shift: ' : 'ไม่สามารถแก้ไขวันเวลาตรวจได้: ') + (err.message || ''));
    } finally {
      setSavingDateTime(false);
    }
  };

  // Available inspection codes list for Quick Document Viewer dropdown
  const [codeList, setCodeList] = useState<any[]>([]);
  const [loadingCodeList, setLoadingCodeList] = useState<boolean>(false);
  const [selectedQuickCode, setSelectedQuickCode] = useState<string>('');

  // Fetch approved users directory on mount
  useEffect(() => {
    setLoadingUsers(true);
    api.getUsersDirectory()
      .then((data: any) => {
        setUsersDirectory(data || []);
      })
      .catch((err: any) => {
        console.warn('Failed to load users directory:', err);
        setUsersDirectory([]);
      })
      .finally(() => setLoadingUsers(false));
  }, []);

  const loadCodeList = async () => {
    setLoadingCodeList(true);
    try {
      const params: any = {};
      if (selectedYear !== 'all') params.year = selectedYear;
      if (selectedMonth !== 'all') params.month = selectedMonth;
      if (selectedDept !== 'all') {
        params.department = selectedDept;
      } else if (!isPrivileged) {
        params.department = user?.department || 'MOLD';
      }
      const data = await api.getCodeList(params);
      setCodeList(data || []);
    } catch (err) {
      console.warn('Failed to load code list for history dropdown:', err);
      setCodeList([]);
    } finally {
      setLoadingCodeList(false);
    }
  };

  const loadAuditors = async () => {
    setLoadingAuditors(true);
    try {
      const params: any = {};
      if (selectedYear !== 'all') params.year = selectedYear;
      if (selectedMonth !== 'all') params.month = selectedMonth;
      if (selectedDept !== 'all') {
        params.department = selectedDept;
      } else if (!isPrivileged) {
        params.department = user?.department || 'MOLD';
      }
      const data = await api.getAuditorsSummary(params);
      setAuditorList(data || []);
    } catch (err) {
      console.warn('Failed to load auditors list:', err);
      setAuditorList([]);
    } finally {
      setLoadingAuditors(false);
    }
  };

  const loadHistory = async () => {
    setLoading(true);
    try {
      const params: Record<string, string> = {};
      if (selectedDept !== 'all') {
        params.department = selectedDept;
      } else if (!isPrivileged) {
        params.department = user?.department || 'MOLD';
      }
      if (selectedYear !== 'all') params.year = selectedYear;
      if (selectedMonth !== 'all') params.month = selectedMonth;
      if (selectedAuditor !== 'all') params.auditor = selectedAuditor;
      if (searchTerm.trim()) params.search = searchTerm.trim();

      const data = await api.getInspections(params);
      setInspections(data.inspections || []);
      setStats(data.stats);
    } catch (err) {
      console.error('Failed to load inspections:', err);
    } finally {
      setLoading(false);
    }
  };

  // Compute users in the selected department with their inspection counts
  const departmentUsers = useMemo(() => {
    // 1. Filter directory users by selected department (if not 'all')
    let list = usersDirectory;
    if (selectedDept !== 'all') {
      list = list.filter((u: any) => (u.department || '').toUpperCase() === selectedDept.toUpperCase());
    }

    // 2. Build count map from auditorList
    const countMap = new Map<string, number>();
    auditorList.forEach((a: any) => {
      if (a.auditor_name) {
        countMap.set(a.auditor_name.trim().toLowerCase(), a.audit_count || 0);
      }
    });

    // 3. Map users to object with count
    const mapped = list.map((u: any) => {
      const fullName = `${u.first_name || ''} ${u.last_name || ''}`.trim() || u.username || `User #${u.id}`;
      const count = countMap.get(fullName.toLowerCase())
        || countMap.get((u.first_name || '').trim().toLowerCase())
        || countMap.get((u.username || '').trim().toLowerCase())
        || 0;
      return {
        id: String(u.id),
        name: fullName,
        firstName: u.first_name || '',
        lastName: u.last_name || '',
        department: u.department,
        position: u.position,
        role: u.role,
        count
      };
    });

    // 4. Include any auditors found in auditorList who might not be in usersDirectory (e.g. historical data)
    const existingNames = new Set(mapped.map((m) => m.name.toLowerCase()));
    auditorList.forEach((a: any) => {
      const audName = (a.auditor_name || '').trim();
      if (audName && !existingNames.has(audName.toLowerCase())) {
        mapped.push({
          id: `auditor-${audName}`,
          name: audName,
          firstName: audName,
          lastName: '',
          department: a.department_code || selectedDept,
          position: 'Auditor',
          role: 'auditor',
          count: a.audit_count || 0
        });
        existingNames.add(audName.toLowerCase());
      }
    });

    // 5. Sort: highest audit count first, then alphabetical by name
    mapped.sort((a, b) => {
      if (b.count !== a.count) return b.count - a.count;
      return a.name.localeCompare(b.name, 'th');
    });

    return mapped;
  }, [usersDirectory, selectedDept, auditorList]);

  // Real-time instant client-side filtering on all key fields
  const filteredInspections = useMemo(() => {
    let list = inspections;

    // 1. Filter by selected auditor
    if (selectedAuditor !== 'all') {
      const audLower = selectedAuditor.toLowerCase().trim();
      list = list.filter((ins: any) => {
        const insAud = (ins.auditor_name || '').toLowerCase().trim();
        return insAud === audLower || insAud.includes(audLower) || audLower.includes(insAud);
      });
    }

    // 2. Filter SPECIFICALLY by inspection code only (เลขใบตรวจ เช่น 001, 002 หรือ 1 เท่านั้น)
    const q = searchTerm.trim().toLowerCase().replace(/^#/, '');
    if (q) {
      list = list.filter((ins: any) => {
        const rawCode = String(ins.inspection_code || '').trim().toLowerCase().replace(/^#/, '');
        if (!rawCode) return false;

        // Substring or exact match (e.g. "001" or "01")
        if (rawCode.includes(q)) return true;

        // Numeric match (e.g. typing "1" matches "001")
        const qNum = parseInt(q, 10);
        const codeNum = parseInt(rawCode, 10);
        if (!isNaN(qNum) && !isNaN(codeNum) && qNum === codeNum) {
          return true;
        }

        return false;
      });
    }

    return list;
  }, [inspections, selectedAuditor, searchTerm]);

  // Reload auditors and codes when department, year, or month changes
  useEffect(() => {
    loadAuditors();
    loadCodeList();
  }, [selectedDept, selectedYear, selectedMonth]);

  // Reload history when primary dropdown filters change
  useEffect(() => {
    loadHistory();
  }, [selectedDept, selectedYear, selectedMonth, selectedAuditor]);

  // Debounced search reload so backend aggregate stats sync after typing stops
  useEffect(() => {
    const handler = setTimeout(() => {
      loadHistory();
    }, 350);
    return () => clearTimeout(handler);
  }, [searchTerm]);

  const handleViewDetails = async (id: number) => {
    setLoadingDetails(true);
    try {
      const data = await api.getInspection(id);
      setActiveInspection(data.inspection);
      setInspectionItems(data.items || []);
    } catch (err) {
      alert(language === 'en' ? 'Unable to load details' : 'ไม่สามารถโหลดรายละเอียดได้');
    } finally {
      setLoadingDetails(false);
    }
  };

  const handleDelete = async (id: number) => {
    if (!confirm(t.confirmDeleteRecord)) return;
    try {
      await api.deleteInspection(id);
      loadHistory();
    } catch (err: any) {
      alert(err.message || 'Delete failed');
    }
  };

  return (
    <div className="space-y-6">
      {/* Title & Stats */}
      <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-200">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-orange-50 border border-orange-200 text-[#F37021]">
              <History className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-slate-900">{t.tabHistory}</h1>
              <p className="text-xs text-slate-500">
                {isPrivileged 
                  ? (language === 'th' ? 'ประวัติการตรวจเช็คทั้งหมดทุกแผนกในระบบ' : 'Inspection records across all departments (Admin/Superadmin)')
                  : (language === 'th' ? `ประวัติการตรวจเช็คที่เชื่อมโยงร่วมกันทั้งหมดในแผนก ${user?.department || ''}` : `Linked inspection records for department ${user?.department || ''}`)}
              </p>
            </div>
          </div>

          <button
            onClick={loadHistory}
            className="flex items-center gap-1.5 px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold transition self-start md:self-center"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>{t.refresh}</span>
          </button>
        </div>

        {/* User Scope Indicator: Admin Sees All vs User Sees Department-wide */}
        <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
          {isPrivileged ? (
            <div className="flex items-center gap-2 text-purple-900 bg-purple-50 px-3.5 py-1.5 rounded-xl border border-purple-200">
              <span className="font-bold">👑 Super Admin / Admin Mode</span>
              <span>{language === 'th' ? '(เข้าถึงข้อมูลประวัติการตรวจทุกแผนกได้เหมือนเดิม)' : '(Full access across all departments)'}</span>
            </div>
          ) : (
            <div className="flex items-center gap-2 text-orange-950 bg-orange-50 px-3.5 py-1.5 rounded-xl border border-orange-200">
              <Building2 className="w-4 h-4 text-[#F37021]" />
              <span className="font-bold">{language === 'th' ? `แผนก ${user?.department || ''}` : `Dept: ${user?.department || ''}`}</span>
              <span>{language === 'th' ? '• เชื่อมโยงข้อมูลประวัติการตรวจร่วมกันทุกคนในแผนก' : '• Linked inspection records across your entire department'}</span>
            </div>
          )}
        </div>

        {/* Aggregate Stats */}
        {stats && (
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-4 mt-6">
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
              <div className="text-xs text-slate-500 font-medium">{t.totalInspectionsCount}</div>
              <div className="text-2xl font-bold text-slate-800 mt-1">{stats.total_inspections || 0}</div>
            </div>
            <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200">
              <div className="text-xs text-emerald-700 font-medium">{t.totalOk}</div>
              <div className="text-2xl font-bold text-emerald-800 mt-1">{stats.grand_total_ok || 0}</div>
            </div>
            <div className="p-4 rounded-xl bg-red-50 border border-red-200">
              <div className="text-xs text-red-700 font-medium">{t.totalNo}</div>
              <div className="text-2xl font-bold text-red-800 mt-1">{stats.grand_total_no || 0}</div>
            </div>
            <div className="p-4 rounded-xl bg-slate-100 border border-slate-200">
              <div className="text-xs text-slate-600 font-medium">{t.totalNa}</div>
              <div className="text-2xl font-bold text-slate-700 mt-1">{stats.grand_total_na || 0}</div>
            </div>
            <div className="col-span-2 sm:col-span-1 p-4 rounded-xl bg-orange-50 border border-orange-200">
              <div className="text-xs text-[#F37021] font-bold">{t.avgSafetyScoreKpi}</div>
              <div className="text-2xl font-bold text-[#F37021] mt-1">{stats.average_score || 0}%</div>
            </div>
          </div>
        )}
      </div>

      {/* Filter Bar */}
      <div className="bg-white rounded-2xl p-4 shadow-sm border border-slate-200 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          
          {/* Controls: Department (1st) -> Users in Department (2nd) -> Year (3rd) -> Month (4th) */}
          <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 flex-1">
            
            {/* 1. 🏢 แผนก (Department) - 1st Position */}
            <div className="relative min-w-[180px] flex-1 sm:flex-none">
              <Building2 className="w-4 h-4 text-[#F37021] absolute left-3 top-2.5 pointer-events-none" />
              <select
                value={selectedDept}
                onChange={(e) => {
                  setSelectedDept(e.target.value);
                  setSelectedAuditor('all'); // reset user filter when dept changes
                }}
                className={`w-full pl-9 pr-8 py-2 rounded-xl text-xs font-bold border transition cursor-pointer appearance-none ${
                  selectedDept !== 'all'
                    ? 'bg-orange-50 border-orange-300 text-orange-950 ring-2 ring-orange-200'
                    : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
                title={language === 'en' ? 'Select Department first' : 'เลือกแผนกก่อนเพื่อกรอง User ในแผนก'}
              >
                <option value="all">🏢 {t.allDepartments}</option>
                <option value="MOLD">Molding (แผนกฉีดขึ้นรูป)</option>
                <option value="MM">Mold Maintenance (แผนกซ่อมบำรุงแม่พิมพ์)</option>
                <option value="FACILITY">Facility (สาธารณูปโภค)</option>
                <option value="ASSY">Assembly (แผนกประกอบ)</option>
                <option value="WH">Warehouse (คลังสินค้า)</option>
                <option value="QC">QC (ควบคุมคุณภาพ)</option>
                <option value="STAMPING">Stamping (ปั๊มขึ้นรูป)</option>
                <option value="TOOL">Toll Room (แม่พิมพ์/เครื่องมือ)</option>
                <option value="SAFETY">Safety / EHS (ความปลอดภัย)</option>
              </select>
              <div className="absolute right-3 top-2.5 pointer-events-none text-slate-400 text-xs">▼</div>
            </div>

            {/* 2. 👤 User ในแผนก (Users in Department) - 2nd Position */}
            <div className="relative min-w-[220px] flex-1 sm:flex-none">
              <UserCheck className="w-4 h-4 text-[#F37021] absolute left-3 top-2.5 pointer-events-none" />
              <select
                value={selectedAuditor}
                onChange={(e) => setSelectedAuditor(e.target.value)}
                className={`w-full pl-9 pr-8 py-2 rounded-xl text-xs font-semibold border transition cursor-pointer appearance-none ${
                  selectedAuditor !== 'all'
                    ? 'bg-orange-50 border-orange-300 text-orange-900 ring-2 ring-orange-200 font-bold'
                    : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
                title={language === 'en' ? 'Select user in department to view count and filter' : 'เลือก User ในแผนกเพื่อดูจำนวนครั้งและกรองผลลัพธ์'}
              >
                <option value="all">
                  {selectedDept === 'all'
                    ? (language === 'en' ? `👤 All Users / Auditors (${departmentUsers.length})` : `👤 User ทั้งหมด (${departmentUsers.length} คน)`)
                    : (language === 'en' ? `👤 All Users in ${selectedDept} (${departmentUsers.length})` : `👤 User ทั้งหมดในแผนก (${departmentUsers.length} คน)`)}
                </option>
                {departmentUsers.map((u) => (
                  <option key={u.id} value={u.name}>
                    {u.name} — {u.count} {language === 'en' ? 'times' : 'ครั้ง'}{selectedMonth !== 'all' ? (language === 'en' ? ' this mo.' : ' เดือนนี้') : ''} {selectedDept === 'all' && u.department ? `[${u.department}]` : ''}
                  </option>
                ))}
              </select>
              <div className="absolute right-3 top-2.5 pointer-events-none text-slate-400 text-xs">▼</div>
            </div>

            {/* 3. 📅 ปี (Year) */}
            <select
              value={selectedYear}
              onChange={(e) => setSelectedYear(e.target.value)}
              className="px-2.5 sm:px-3 py-2 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-xl text-xs font-semibold cursor-pointer"
            >
              <option value="all">{t.allYears}</option>
              <option value="2026">2026</option>
              <option value="2025">2025</option>
            </select>

            {/* 4. 🗓️ เดือน (Month) */}
            <select
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="px-2.5 sm:px-3 py-2 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-xl text-xs font-semibold cursor-pointer"
            >
              <option value="all">{t.allMonths}</option>
              {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                <option key={m} value={m}>{language === 'en' ? `M${m}` : `ด.${m}`}</option>
              ))}
            </select>
          </div>

          {/* Quick Document Viewer Dropdown (เรียกดูเอกสารการตรวจสอบตามรหัสใบตรวจ) */}
          <div className="flex items-center gap-2 pt-2 lg:pt-0 border-t lg:border-t-0 lg:border-l border-slate-200 lg:pl-3 shrink-0">
            <div className="w-full sm:w-60">
              <select
                value={selectedQuickCode}
                onChange={(e) => {
                  const codeVal = e.target.value;
                  setSelectedQuickCode(codeVal);
                  if (codeVal) {
                    const found = codeList.find((c: any) => c.inspection_code === codeVal);
                    setCodeHistoryTarget({
                      code: codeVal,
                      department: found?.department_code || (selectedDept !== 'all' ? selectedDept : (user?.department || 'MOLD')),
                      year: found?.year || (selectedYear !== 'all' ? parseInt(selectedYear, 10) : undefined),
                      month: found?.month || (selectedMonth !== 'all' ? parseInt(selectedMonth, 10) : undefined),
                    });
                  }
                }}
                className="w-full px-3 py-2 bg-orange-50/80 hover:bg-orange-50 border border-orange-200 text-slate-800 rounded-xl text-xs font-bold focus:ring-2 focus:ring-[#F37021] transition cursor-pointer"
              >
                <option value="">
                  {loadingCodeList 
                    ? (language === 'th' ? '⏳ กำลังโหลดรหัสใบตรวจ...' : '⏳ Loading codes...')
                    : (language === 'th' ? '📑 เลือกเรียกดูใบตรวจ (001, 002...)' : '📑 View Document (001, 002...)')}
                </option>
                {codeList.map((item: any) => (
                  <option key={`${item.department_code}-${item.inspection_code}-${item.year}-${item.month}`} value={item.inspection_code}>
                    ใบตรวจ #{item.inspection_code} — {item.department_code} ({item.shift ? `${item.shift}` : ''} {item.latest_audit_date || ''}) {item.total_rounds ? `[${item.total_rounds} รอบ]` : ''}
                  </option>
                ))}
              </select>
            </div>

            {selectedQuickCode && (
              <button
                type="button"
                onClick={() => {
                  const found = codeList.find((c: any) => c.inspection_code === selectedQuickCode);
                  setCodeHistoryTarget({
                    code: selectedQuickCode,
                    department: found?.department_code || (selectedDept !== 'all' ? selectedDept : (user?.department || 'MOLD')),
                    year: found?.year || (selectedYear !== 'all' ? parseInt(selectedYear, 10) : undefined),
                    month: found?.month || (selectedMonth !== 'all' ? parseInt(selectedMonth, 10) : undefined),
                  });
                }}
                className="px-3 py-2 bg-[#F37021] hover:bg-[#DE5F14] text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition shrink-0 shadow-sm"
                title={language === 'th' ? 'เปิดดูรายละเอียดทั้งหมดของใบตรวจนี้' : 'Open full document inspection audit trail'}
              >
                <FileText className="w-3.5 h-3.5" />
                <span>{language === 'th' ? 'แสดงทั้งหมด' : 'View All'}</span>
              </button>
            )}
          </div>
        </div>

        {/* 5. 🔍 ช่องค้นหาเฉพาะเลขใบตรวจ เช่น 001 เท่านั้น */}
        <div className="pt-2 border-t border-slate-100 flex items-center gap-2">
          <div className="relative flex-1">
            <div className="absolute left-3 top-2 flex items-center gap-1.5 pointer-events-none">
              <Search className="w-4 h-4 text-[#F37021]" />
              <span className="text-[10px] font-extrabold text-[#F37021] bg-orange-100/90 px-1.5 py-0.5 rounded border border-orange-200">
                #เลขใบตรวจ
              </span>
            </div>
            <input
              type="text"
              placeholder={language === 'en' ? 'Search inspection code only (e.g. 001, 002, 1)...' : 'ค้นหาเฉพาะเลขใบตรวจ เช่น 001, 002 หรือ 1 เท่านั้น...'}
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-28 pr-9 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 focus:ring-2 focus:ring-[#F37021] focus:bg-white transition"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                className="absolute right-2.5 top-2 p-0.5 rounded-full hover:bg-slate-200 text-slate-400 hover:text-slate-600 transition"
                title={language === 'en' ? 'Clear search' : 'ล้างคำค้นหา'}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          {(searchTerm || selectedAuditor !== 'all' || selectedDept !== 'all' || selectedYear !== 'all' || selectedMonth !== 'all') && (
            <button
              type="button"
              onClick={() => {
                setSearchTerm('');
                setSelectedAuditor('all');
                setSelectedDept('all');
                setSelectedYear('all');
                setSelectedMonth('all');
              }}
              className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-xl text-xs font-semibold transition shrink-0 flex items-center gap-1"
              title={language === 'en' ? 'Reset all filters' : 'ล้างตัวกรองทั้งหมด'}
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{language === 'en' ? 'Reset All' : 'ล้างตัวกรอง'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Auditor / Inspection Code Count Banner (Requirements 3 & 4) */}
      {(selectedAuditor !== 'all' || searchTerm.trim() !== '') && (
        <div className="p-3.5 rounded-2xl bg-gradient-to-r from-orange-50 via-amber-50 to-orange-50 border border-orange-200/90 shadow-xs flex flex-wrap items-center justify-between gap-3 animate-fadeIn">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#F37021] text-white flex items-center justify-center shadow-xs shrink-0">
              {searchTerm.trim() ? <FileText className="w-5 h-5" /> : <UserCheck className="w-5 h-5" />}
            </div>
            <div>
              <div className="text-[11px] text-orange-950/70 font-semibold">
                {selectedAuditor !== 'all'
                  ? (language === 'en' ? 'Auditor Inspection Summary' : 'สถิติการตรวจของผู้ตรวจ / User ในแผนก')
                  : (language === 'en' ? 'Filter by Inspection Code Only' : 'ผลการกรองเฉพาะเลขใบตรวจ')}
              </div>
              <div className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <span>{selectedAuditor !== 'all' ? selectedAuditor : `ใบตรวจ #${searchTerm.trim().replace(/^#/, '')}`}</span>
                {selectedAuditor !== 'all' ? (
                  <span className="text-[11px] font-medium text-orange-700 bg-orange-100/80 px-2 py-0.5 rounded-full border border-orange-200">
                    {departmentUsers.find((u) => u.name === selectedAuditor)?.position || (language === 'en' ? 'User' : 'ผู้ตรวจ')}
                  </span>
                ) : (
                  <span className="text-[11px] font-bold text-[#F37021] bg-orange-100/80 px-2 py-0.5 rounded-full border border-orange-200">
                    Doc Code Only
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="text-right">
              <div className="text-[11px] text-slate-500 font-medium">
                {selectedMonth !== 'all'
                  ? (language === 'en' ? `Inspected in Month ${selectedMonth}/${selectedYear !== 'all' ? selectedYear : ''}:` : `ตรวจไปแล้วสำหรับเดือน ${selectedMonth}/${selectedYear !== 'all' ? selectedYear : ''}:`)
                  : (language === 'en' ? 'Total Matching Records:' : 'จำนวนครั้งที่ตรวจพบ:')}
              </div>
              <div className="text-xl font-extrabold text-[#F37021] flex items-baseline justify-end gap-1">
                <span>
                  {selectedAuditor !== 'all'
                    ? (departmentUsers.find((u) => u.name === selectedAuditor)?.count ?? filteredInspections.length)
                    : filteredInspections.length}
                </span>
                <span className="text-xs font-semibold text-slate-600">{language === 'en' ? 'times' : 'ครั้ง'}</span>
              </div>
            </div>
            {selectedAuditor !== 'all' && (
              <button
                type="button"
                onClick={() => setSelectedAuditor('all')}
                className="px-2.5 py-1.5 rounded-xl bg-white border border-orange-300 text-orange-700 hover:bg-orange-100 text-xs font-semibold transition shadow-2xs"
                title={language === 'en' ? 'Show all users' : 'แสดง User ทั้งหมด'}
              >
                {language === 'en' ? 'Show All' : 'ดูทุกคน'}
              </button>
            )}
          </div>
        </div>
      )}

      {/* Inspections Container: Desktop Table + Mobile Card View */}
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
        {/* 1. Mobile Cards View (< md) */}
        <div className="block md:hidden divide-y divide-slate-100">
          {loading ? (
            <div className="text-center py-12 text-slate-400 text-xs">
              {t.loadingHistory}
            </div>
          ) : filteredInspections.length === 0 ? (
            <div className="text-center py-12 text-slate-400 text-xs space-y-2">
              <p>{t.noHistoryFound}</p>
              {(searchTerm || selectedAuditor !== 'all' || selectedDept !== 'all' || selectedYear !== 'all' || selectedMonth !== 'all') && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchTerm('');
                    setSelectedAuditor('all');
                    setSelectedDept('all');
                    setSelectedYear('all');
                    setSelectedMonth('all');
                  }}
                  className="px-3 py-1.5 rounded-lg bg-orange-50 hover:bg-orange-100 text-[#F37021] text-xs font-bold transition inline-flex items-center gap-1"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>{language === 'en' ? 'Reset Filters' : 'ล้างตัวกรอง'}</span>
                </button>
              )}
            </div>
          ) : (
            filteredInspections.map((ins) => (
              <div key={ins.id} className="p-4 space-y-2.5 hover:bg-slate-50/70 transition">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-bold text-slate-900 text-xs">{ins.audit_date}</span>
                      <span className="text-[11px] text-slate-500 font-medium">({ins.shift})</span>
                      <button
                        type="button"
                        onClick={() => setCodeHistoryTarget({
                          code: ins.inspection_code || '001',
                          department: ins.department_code,
                          year: ins.year,
                          month: ins.month,
                        })}
                        className="px-1.5 py-0.5 rounded-md bg-orange-100 text-[#F37021] text-[10px] font-bold border border-orange-200 flex items-center gap-0.5"
                      >
                        <span>#{ins.inspection_code || '001'}</span>
                        <ExternalLink className="w-2.5 h-2.5" />
                      </button>
                      {canEditDateTime && (
                        <button
                          type="button"
                          onClick={() => handleOpenEditDateTime(ins)}
                          className="p-1 rounded bg-amber-50 hover:bg-amber-100 text-amber-700 transition"
                          title={language === 'th' ? 'แก้ไขวันที่/กะตรวจ (Superadmin)' : 'Edit date & shift (Superadmin)'}
                        >
                          <Pencil className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                    <div className="text-xs text-slate-700 font-semibold mt-1 flex items-center gap-1.5">
                      <span className="text-[#F37021] font-bold">{ins.department_code}</span>
                      <span className="text-slate-300">•</span>
                      <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-medium">{ins.layer}</span>
                    </div>
                  </div>

                  <span
                    className={`px-2.5 py-1 rounded-full text-xs font-bold shrink-0 ${
                      ins.score_percent >= 95
                        ? 'bg-emerald-100 text-emerald-800'
                        : ins.score_percent >= 85
                        ? 'bg-amber-100 text-amber-800'
                        : 'bg-red-100 text-red-800'
                    }`}
                  >
                    {ins.score_percent}%
                  </span>
                </div>

                <div className="text-xs text-slate-600 space-y-1">
                  <div className="truncate font-medium text-slate-800">
                    📍 {ins.mc_and_products}
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-500 pt-0.5">
                    <span>👤 {ins.auditor_name}</span>
                    <div className="flex items-center gap-2 font-bold">
                      <span className="text-emerald-600 flex items-center gap-0.5">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {ins.total_ok}
                      </span>
                      <span>/</span>
                      <span className="text-red-600 flex items-center gap-0.5">
                        <XCircle className="w-3.5 h-3.5" />
                        {ins.total_no}
                      </span>
                      <span>/</span>
                      <span className="text-slate-500 flex items-center gap-0.5" title={t.totalNa}>
                        <MinusCircle className="w-3.5 h-3.5" />
                        {ins.total_na || 0}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Mobile Card Actions */}
                <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 flex-wrap">
                  {canEditDateTime && (
                    <button
                      onClick={() => handleOpenEditDateTime(ins)}
                      className="px-2.5 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 text-xs font-bold transition flex items-center gap-1"
                      title={language === 'th' ? 'แก้ไขวันที่และกะตรวจ (Superadmin)' : 'Edit inspection date & shift'}
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      <span>{language === 'th' ? 'แก้วันที่/กะ' : 'Edit Date'}</span>
                    </button>
                  )}
                  <button
                    onClick={() => handleViewDetails(ins.id)}
                    className="px-3 py-1.5 rounded-lg bg-orange-50 hover:bg-orange-100 text-[#F37021] text-xs font-bold transition flex items-center gap-1"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>{t.viewFullRecord}</span>
                  </button>
                  <button
                    onClick={() => setCodeHistoryTarget({
                      code: ins.inspection_code || '001',
                      department: ins.department_code,
                      year: ins.year,
                      month: ins.month,
                    })}
                    className="px-3 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-bold transition flex items-center gap-1"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>{language === 'th' ? 'สายตรวจ' : 'Trail'}</span>
                  </button>
                  {(user?.role === 'admin' || user?.role === 'superadmin' || user?.id === ins.auditor_id) && (
                    <button
                      onClick={() => handleDelete(ins.id)}
                      className="p-1.5 rounded-lg bg-red-50 hover:bg-red-100 text-red-600 transition"
                      title={t.deleteRecord}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>

        {/* 2. Desktop Table View (>= md) */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-900 text-white font-semibold border-b border-slate-800">
                <th className="py-3.5 px-4">{t.dateAndShiftCol}</th>
                <th className="py-3.5 px-4">{t.deptAndLayerCol}</th>
                <th className="py-3.5 px-4">{t.mcAndProductsCol}</th>
                <th className="py-3.5 px-4">{t.auditorCol}</th>
                <th className="py-3.5 px-4 text-center">{t.resultsCol}</th>
                <th className="py-3.5 px-4 text-center">{t.scoreCol}</th>
                <th className="py-3.5 px-4 text-center">{t.actionsCol}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {loading ? (
                <tr>
                  <td colSpan={7} className="text-center py-12 text-slate-400">
                    {t.loadingHistory}
                  </td>
                </tr>
              ) : filteredInspections.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center py-12 text-slate-400">
                    <div className="space-y-2">
                      <p>{t.noHistoryFound}</p>
                      {(searchTerm || selectedAuditor !== 'all' || selectedDept !== 'all' || selectedYear !== 'all' || selectedMonth !== 'all') && (
                        <button
                          type="button"
                          onClick={() => {
                            setSearchTerm('');
                            setSelectedAuditor('all');
                            setSelectedDept('all');
                            setSelectedYear('all');
                            setSelectedMonth('all');
                          }}
                          className="px-3 py-1.5 rounded-lg bg-orange-50 hover:bg-orange-100 text-[#F37021] text-xs font-bold transition inline-flex items-center gap-1"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                          <span>{language === 'en' ? 'Reset Filters' : 'ล้างตัวกรอง'}</span>
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ) : (
                filteredInspections.map((ins) => (
                  <tr key={ins.id} className="hover:bg-slate-50/80 transition">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-bold text-slate-900">{ins.audit_date}</span>
                        <button
                          type="button"
                          onClick={() => setCodeHistoryTarget({
                            code: ins.inspection_code || '001',
                            department: ins.department_code,
                            year: ins.year,
                            month: ins.month,
                          })}
                          className="px-1.5 py-0.5 rounded-md bg-orange-100 hover:bg-orange-200 text-[#F37021] text-[10px] font-bold transition flex items-center gap-0.5 border border-orange-200 cursor-pointer shadow-2xs"
                          title={language === 'th' ? `คลิกเพื่อดูประวัติสายการตรวจรหัส #${ins.inspection_code || '001'}` : `Click to view audit trail for code #${ins.inspection_code || '001'}`}
                        >
                          <span>#{ins.inspection_code || '001'}</span>
                          <ExternalLink className="w-2.5 h-2.5 text-[#F37021]" />
                        </button>
                        {canEditDateTime && (
                          <button
                            type="button"
                            onClick={() => handleOpenEditDateTime(ins)}
                            className="p-1 rounded hover:bg-amber-100 text-amber-700 hover:text-amber-800 transition"
                            title={language === 'th' ? 'แก้ไขวันที่และกะตรวจ (Superadmin)' : 'Edit date & shift (Superadmin)'}
                          >
                            <Pencil className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 text-[11px] text-slate-500 mt-0.5">
                        <span>{ins.shift}</span>
                        {canEditDateTime && (
                          <button
                            type="button"
                            onClick={() => handleOpenEditDateTime(ins)}
                            className="text-[10px] text-amber-700 hover:text-amber-800 hover:underline font-medium"
                            title={language === 'th' ? 'แก้ไขเวลา/กะตรวจ' : 'Edit shift/date'}
                          >
                            {language === 'th' ? '(แก้ไขเวลา)' : '(edit)'}
                          </button>
                        )}
                      </div>
                    </td>

                    <td className="py-3 px-4">
                      <div className="font-bold text-[#F37021]">{ins.department_code}</div>
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 font-medium">
                        {ins.layer}
                      </span>
                    </td>

                    <td className="py-3 px-4 max-w-[220px]">
                      <div className="font-medium text-slate-800 truncate" title={ins.mc_and_products}>
                        {ins.mc_and_products}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        {t.roundPeriod} {ins.month}/{ins.year}
                      </div>
                    </td>

                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-800">{ins.auditor_name}</div>
                    </td>

                    <td className="py-3 px-4 text-center">
                      <div className="flex items-center justify-center gap-2">
                        <span className="text-emerald-600 font-bold flex items-center gap-0.5">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          {ins.total_ok}
                        </span>
                        <span>/</span>
                        <span className="text-red-600 font-bold flex items-center gap-0.5">
                          <XCircle className="w-3.5 h-3.5" />
                          {ins.total_no}
                        </span>
                        <span>/</span>
                        <span className="text-slate-500 font-bold flex items-center gap-0.5" title={t.totalNa}>
                          <MinusCircle className="w-3.5 h-3.5" />
                          {ins.total_na || 0}
                        </span>
                      </div>
                    </td>

                    <td className="py-3 px-4 text-center">
                      <span
                        className={`inline-block px-2.5 py-1 rounded-full text-xs font-bold ${
                          ins.score_percent >= 95
                            ? 'bg-emerald-100 text-emerald-800'
                            : ins.score_percent >= 85
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-red-100 text-red-800'
                        }`}
                      >
                        {ins.score_percent}%
                      </span>
                    </td>

                    <td className="py-3 px-4 text-center">
                      <div className="flex items-center justify-center gap-1.5">
                        {canEditDateTime && (
                          <button
                            onClick={() => handleOpenEditDateTime(ins)}
                            className="p-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-700 transition"
                            title={language === 'th' ? 'แก้ไขวันที่และกะตรวจ (Superadmin)' : 'Edit inspection date & shift (Superadmin)'}
                          >
                            <Calendar className="w-4 h-4" />
                          </button>
                        )}
                        <button
                          onClick={() => handleViewDetails(ins.id)}
                          className="p-1.5 rounded-lg bg-orange-50 hover:bg-orange-100 text-[#F37021] transition"
                          title={t.viewFullRecord}
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => setCodeHistoryTarget({
                            code: ins.inspection_code || '001',
                            department: ins.department_code,
                            year: ins.year,
                            month: ins.month,
                          })}
                          className="p-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 transition"
                          title={language === 'th' ? `ดูประวัติสายการตรวจรหัส #${ins.inspection_code || '001'}` : `View Code #${ins.inspection_code || '001'} Audit Trail`}
                        >
                          <FileText className="w-4 h-4" />
                        </button>
                        {(user?.role === 'admin' || user?.role === 'superadmin' || user?.id === ins.auditor_id) && (
                          <button
                            onClick={() => handleDelete(ins.id)}
                            className="p-1.5 rounded-lg bg-red-50 hover:bg-red-100 text-red-600 transition"
                            title={t.deleteRecord}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Details Modal */}
      {activeInspection && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/70 backdrop-blur-sm animate-fadeIn">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-3xl w-full max-h-[90vh] flex flex-col overflow-hidden">
            {/* Header */}
            <div className="bg-[#1E2229] border-b border-slate-800 p-4 sm:p-6 text-white flex items-center justify-between shrink-0">
              <div>
                <h3 className="text-lg font-bold">
                  {t.inspectionDetailTitle} {activeInspection.department_code} ({activeInspection.layer})
                </h3>
                <div className="text-xs text-slate-400 mt-1 flex items-center gap-2 flex-wrap">
                  <span>{t.auditDate}: <strong className="text-white">{activeInspection.audit_date}</strong></span>
                  <span>|</span>
                  <span><strong className="text-white">{activeInspection.shift}</strong></span>
                  <span>|</span>
                  <span>{t.auditor}: <strong className="text-white">{activeInspection.auditor_name}</strong></span>
                  {canEditDateTime && (
                    <button
                      type="button"
                      onClick={() => handleOpenEditDateTime(activeInspection)}
                      className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40 text-[11px] font-semibold transition cursor-pointer"
                      title={language === 'th' ? 'แก้ไขวันเวลาตรวจ (Superadmin)' : 'Edit inspection date & shift'}
                    >
                      <Pencil className="w-3 h-3" />
                      <span>{language === 'th' ? 'แก้ไขวันเวลาตรวจ' : 'Edit Date & Shift'}</span>
                    </button>
                  )}
                </div>
              </div>
              <button
                onClick={() => setActiveInspection(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Content */}
            <div className="p-6 overflow-y-auto space-y-5 text-xs">
              {/* Summary Header Cards */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 p-3.5 rounded-xl border border-slate-200">
                <div>
                  <span className="text-slate-500 font-medium">{t.mcAndProductsCol}</span>
                  <div className="font-bold text-slate-800 truncate">{activeInspection.mc_and_products}</div>
                </div>
                <div>
                  <span className="text-slate-500 font-medium">{t.roundMonthYear}</span>
                  <div className="font-bold text-slate-800">{activeInspection.month} / {activeInspection.year}</div>
                </div>
                <div>
                  <span className="text-slate-500 font-medium">{t.resultsCol}</span>
                  <div className="font-bold text-slate-800">
                    <span className="text-emerald-600">{activeInspection.total_ok} OK</span> / <span className="text-red-600">{activeInspection.total_no} NO</span> / <span className="text-slate-500">{activeInspection.total_na || 0} N/A</span>
                  </div>
                </div>
                <div>
                  <span className="text-slate-500 font-medium">{t.safetyScore}</span>
                  <div className="font-black text-[#F37021] text-sm">{activeInspection.score_percent}%</div>
                </div>
              </div>

              {/* Items List */}
              <div className="space-y-3">
                <h4 className="font-bold text-slate-900 text-sm border-b border-slate-200 pb-2">
                  {t.inspectingItemsCount} ({inspectionItems.length} {t.itemsCountUnit})
                </h4>

                <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                  {inspectionItems.map((item, idx) => (
                    <div
                      key={item.id || idx}
                      className={`p-3 ${
                        item.result === 'NO' ? 'bg-red-50/70 border-l-4 border-l-red-500' : 'bg-white'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex-1">
                          <span className="text-[10px] text-slate-500 block font-semibold">{localizeCategory(item.category, language)}</span>
                          <span className="font-medium text-slate-800">{localizeQuestion(item.question, language)}</span>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                            item.result === 'OK'
                              ? 'bg-emerald-100 text-emerald-800'
                              : item.result === 'NO'
                              ? 'bg-red-100 text-red-800'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {item.result}
                        </span>
                      </div>

                      {/* Defect details & R2 image */}
                      {item.result === 'NO' && (
                        <div className="mt-2 pt-2 border-t border-red-200 text-slate-700 space-y-1.5">
                          <div className="font-semibold text-red-700">
                            {t.findingTopic}: {item.finding_topic}
                          </div>
                          {item.action_plan && (
                            <div className="text-[11px] text-slate-600">
                              <strong>{t.actionPlan}:</strong> {item.action_plan} ({t.responsiblePerson}: {item.responsible_person || '-'}, {t.dueDate}: {item.due_date || '-'})
                            </div>
                          )}
                          {item.image_url && (
                            <div className="pt-1">
                              <span className="font-semibold text-[11px] block mb-1">📸 {t.attachPhoto}:</span>
                              <a href={normalizeImageUrl(item.image_url)} target="_blank" rel="noreferrer" className="inline-block group">
                                <img
                                  src={normalizeImageUrl(item.image_url)}
                                  alt="Defect photo"
                                  className="h-28 w-auto object-cover rounded-lg border border-red-300 shadow-sm group-hover:opacity-90"
                                />
                                <span className="text-[10px] text-[#F37021] flex items-center gap-1 mt-0.5">
                                  <span>{t.openFullProofPhoto}</span>
                                  <ExternalLink className="w-3 h-3" />
                                </span>
                              </a>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* Comments & Previous findings */}
              {activeInspection.comments && (
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                  <span className="font-bold text-slate-700 block mb-0.5">{t.comments}:</span>
                  <p className="text-slate-600">{activeInspection.comments}</p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Multi-Layer Code Audit Trail Modal */}
      {codeHistoryTarget && (
        <InspectionCodeHistoryModal
          isOpen={Boolean(codeHistoryTarget)}
          onClose={() => setCodeHistoryTarget(null)}
          departmentCode={codeHistoryTarget.department}
          inspectionCode={codeHistoryTarget.code}
          year={codeHistoryTarget.year}
          month={codeHistoryTarget.month}
        />
      )}

      {/* Edit Date & Shift Modal (Super Admin / Admin) */}
      {editingDateTimeInspection && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-fadeIn">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-md w-full overflow-hidden">
            <div className="bg-gradient-to-r from-amber-600 to-amber-700 px-6 py-4 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Calendar className="w-5 h-5 text-white" />
                <h3 className="font-bold text-base">
                  {language === 'th' ? 'แก้ไขวันที่ตรวจและกะ (Super Admin)' : 'Edit Audit Date & Shift'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setEditingDateTimeInspection(null)}
                className="p-1 rounded-lg text-white/80 hover:text-white hover:bg-white/10 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveDateTime} className="p-6 space-y-4">
              <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-xs text-amber-900 space-y-1">
                <div className="font-bold flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-amber-700" />
                  <span>
                    {language === 'th'
                      ? `ใบตรวจรหัส #${editingDateTimeInspection.inspection_code || '001'} - ${editingDateTimeInspection.department_code} (${editingDateTimeInspection.layer})`
                      : `Inspection #${editingDateTimeInspection.inspection_code || '001'} - ${editingDateTimeInspection.department_code} (${editingDateTimeInspection.layer})`}
                  </span>
                </div>
                <p className="text-[11px] text-amber-800">
                  {language === 'th'
                    ? 'ผู้ตรวจ: ' + (editingDateTimeInspection.auditor_name || '-') + ' | จุดตรวจ: ' + (editingDateTimeInspection.mc_and_products || '-')
                    : 'Auditor: ' + (editingDateTimeInspection.auditor_name || '-')}
                </p>
                <p className="text-[11px] text-amber-700">
                  {language === 'th'
                    ? '💡 การเปลี่ยนวันที่ตรวจจะปรับข้อมูลเดือนและปีที่แสดงในสรุป Dashboard ให้อัตโนมัติ'
                    : '💡 Updating the audit date will automatically update the month and year in dashboard statistics.'}
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  {language === 'th' ? 'วันที่ตรวจ (Audit Date) *' : 'Audit Date *'}
                </label>
                <input
                  type="date"
                  required
                  value={editAuditDate}
                  onChange={(e) => setEditAuditDate(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm font-semibold text-slate-900 focus:ring-2 focus:ring-amber-500 focus:bg-white transition"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  {language === 'th' ? 'กะการทำงาน (Shift) *' : 'Shift *'}
                </label>
                <select
                  value={editShift}
                  onChange={(e) => setEditShift(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm font-semibold text-slate-900 focus:ring-2 focus:ring-amber-500 focus:bg-white transition"
                >
                  <option value="เช้า">{language === 'th' ? 'กะเช้า (เช้า)' : 'Morning Shift (เช้า)'}</option>
                  <option value="บ่าย">{language === 'th' ? 'กะบ่าย (บ่าย)' : 'Afternoon Shift (บ่าย)'}</option>
                  <option value="ดึก">{language === 'th' ? 'กะดึก (ดึก)' : 'Night Shift (ดึก)'}</option>
                </select>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  disabled={savingDateTime}
                  onClick={() => setEditingDateTimeInspection(null)}
                  className="px-4 py-2 rounded-xl border border-slate-300 text-slate-700 text-xs font-bold hover:bg-slate-100 transition disabled:opacity-50"
                >
                  {language === 'th' ? 'ยกเลิก' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={savingDateTime || !editAuditDate}
                  className="px-5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold shadow-md shadow-amber-600/20 transition flex items-center gap-1.5 disabled:opacity-50"
                >
                  {savingDateTime && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                  <span>{language === 'th' ? 'บันทึกการแก้ไข' : 'Save Changes'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
