import { Router, Response } from 'express';
import db from '../db.js';
import { authenticate, AuthRequest } from '../auth.js';
import { sendDefectAlertEmail } from '../email.js';

import { getRecentLayerInspections } from '../layerVerification.js';

const router = Router();

// Protect all inspection endpoints
router.use(authenticate);

// Get distinct inspection batch codes for a department and month
router.get('/codes', (req: AuthRequest, res: Response) => {
  try {
    const { department, year, month } = req.query;
    if (!department) return res.status(400).json({ error: 'Department required' });

    const curYear = year ? parseInt(year as string, 10) : new Date().getFullYear();
    const curMonth = month ? parseInt(month as string, 10) : new Date().getMonth() + 1;

    const sql = `
      SELECT 
        inspection_code,
        mc_and_products,
        shift,
        MAX(audit_date) as latest_audit_date,
        MAX(CASE WHEN layer = 'Layer 1' THEN 1 ELSE 0 END) as has_layer1,
        MAX(CASE WHEN layer = 'Layer 1' THEN auditor_name ELSE NULL END) as layer1_auditor,
        MAX(CASE WHEN layer = 'Layer 1' THEN score_percent ELSE NULL END) as layer1_score,
        MAX(CASE WHEN layer = 'Layer 1' THEN total_no ELSE NULL END) as layer1_defects,
        MAX(CASE WHEN layer = 'Layer 2' THEN 1 ELSE 0 END) as has_layer2,
        MAX(CASE WHEN layer = 'Layer 2' THEN auditor_name ELSE NULL END) as layer2_auditor,
        MAX(CASE WHEN layer = 'Layer 2' THEN score_percent ELSE NULL END) as layer2_score,
        MAX(CASE WHEN layer = 'Layer 2' THEN total_no ELSE NULL END) as layer2_defects,
        MAX(CASE WHEN layer = 'Layer 3' THEN 1 ELSE 0 END) as has_layer3,
        MAX(CASE WHEN layer = 'Layer 3' THEN auditor_name ELSE NULL END) as layer3_auditor,
        MAX(CASE WHEN layer = 'Layer 3' THEN score_percent ELSE NULL END) as layer3_score,
        COUNT(*) as total_rounds
      FROM inspections
      WHERE department_code = ? AND year = ? AND month = ? AND inspection_code IS NOT NULL
      GROUP BY inspection_code
      ORDER BY inspection_code ASC
    `;

    const codes = db.prepare(sql).all(department as string, curYear, curMonth);
    return res.json(codes);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// Get prior layers inspection data (Layer 1 for Layer 2 verification; Layer 1 & 2 for Layer 3 verification)
router.get('/prior-layers', (req: AuthRequest, res: Response) => {
  try {
    const { department, year, month, code, inspection_code } = req.query;
    if (!department) return res.status(400).json({ error: 'Department required' });

    const curYear = year ? parseInt(year as string, 10) : new Date().getFullYear();
    const curMonth = month ? parseInt(month as string, 10) : new Date().getMonth() + 1;
    const inspectCode = (code || inspection_code) as string | undefined;

    const data = getRecentLayerInspections(department as string, curYear, curMonth, inspectCode);
    return res.json(data);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// 1. List inspections with filters (department, year, month, layer, code, auditor)
router.get('/', (req: AuthRequest, res: Response) => {
  try {
    const { department, year, month, layer, code, inspection_code, search, auditor } = req.query;

    let sql = `
      SELECT i.*, d.name_th as department_name_th, d.name_en as department_name_en,
             (SELECT COUNT(*) FROM inspection_items WHERE inspection_id = i.id AND result = 'NO') as defects_count
      FROM inspections i
      LEFT JOIN departments d ON i.department_code = d.code
      WHERE 1=1
    `;
    const params: any[] = [];

    if (department) {
      sql += ' AND i.department_code = ?';
      params.push(department);
    }
    if (year) {
      sql += ' AND i.year = ?';
      params.push(parseInt(year as string, 10));
    }
    if (month) {
      sql += ' AND i.month = ?';
      params.push(parseInt(month as string, 10));
    }
    if (layer) {
      sql += ' AND i.layer = ?';
      params.push(layer);
    }
    const filterCode = code || inspection_code;
    if (filterCode) {
      sql += ' AND i.inspection_code = ?';
      params.push(filterCode);
    }
    if (auditor && auditor !== 'all') {
      sql += ' AND i.auditor_name = ?';
      params.push(auditor);
    }
    if (search) {
      const cleanCode = (search as string).replace(/#/g, '').trim();
      sql += ' AND (i.inspection_code LIKE ? OR i.inspection_code = ?)';
      params.push(`%${cleanCode}%`, cleanCode);
    }

    // Non-admin users see inspections within their selected department or default to their department / audits;
    // Admins, Superadmins, Managers, Supervisors, and Guests see all departments
    const isPrivilegedUser = req.user?.role === 'admin' || req.user?.role === 'superadmin' || req.user?.role === 'manager' || req.user?.role === 'supervisor';
    const isGuestOrPublic = !req.user || req.user?.role === 'guest';
    if (!isPrivilegedUser && !isGuestOrPublic && req.user) {
      if (!department || department === 'all') {
        const userDept = req.user.department || 'MOLD';
        if (userDept === 'MOLD' || userDept === 'MM') {
          sql += ' AND (i.department_code IN ("MOLD", "MM") OR i.auditor_id = ?)';
          params.push(req.user.id);
        } else {
          sql += ' AND (i.department_code = ? OR i.auditor_id = ?)';
          params.push(userDept, req.user.id);
        }
      }
    }

    sql += ' ORDER BY i.audit_date DESC, i.id DESC';

    const inspections = db.prepare(sql).all(...params);

    // Summary statistics (filtered by the exact same query parameters)
    let statsWhere = ' WHERE 1=1';
    const statsParams: any[] = [];
    if (department && department !== 'all') {
      statsWhere += ' AND department_code = ?';
      statsParams.push(department);
    }
    if (year && year !== 'all') {
      statsWhere += ' AND year = ?';
      statsParams.push(parseInt(year as string, 10));
    }
    if (month && month !== 'all') {
      statsWhere += ' AND month = ?';
      statsParams.push(parseInt(month as string, 10));
    }
    if (layer && layer !== 'all') {
      statsWhere += ' AND layer = ?';
      statsParams.push(layer);
    }
    if (filterCode) {
      statsWhere += ' AND inspection_code = ?';
      statsParams.push(filterCode);
    }
    if (auditor && auditor !== 'all') {
      statsWhere += ' AND auditor_name = ?';
      statsParams.push(auditor);
    }
    if (search) {
      const cleanCode = (search as string).replace(/#/g, '').trim();
      statsWhere += ' AND (inspection_code LIKE ? OR inspection_code = ?)';
      statsParams.push(`%${cleanCode}%`, cleanCode);
    }
    if (!isPrivilegedUser && !isGuestOrPublic && req.user) {
      if (!department || department === 'all') {
        const userDept = req.user.department || 'MOLD';
        if (userDept === 'MOLD' || userDept === 'MM') {
          statsWhere += ' AND (department_code IN ("MOLD", "MM") OR auditor_id = ?)';
          statsParams.push(req.user.id);
        } else {
          statsWhere += ' AND (department_code = ? OR auditor_id = ?)';
          statsParams.push(userDept, req.user.id);
        }
      }
    }

    const statsSql = `
      SELECT 
        COUNT(*) as total_inspections,
        COALESCE(SUM(total_ok), 0) as grand_total_ok,
        COALESCE(SUM(total_no), 0) as grand_total_no,
        COALESCE(SUM(total_na), 0) as grand_total_na,
        COALESCE(ROUND(AVG(score_percent), 2), 100.0) as average_score
      FROM inspections ${statsWhere}
    `;

    const stats = db.prepare(statsSql).get(...statsParams);

    return res.json({ inspections, stats });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// 1.1 Get summary of auditors with audit counts (filtered by department, year, month)
router.get('/auditors/summary', (req: AuthRequest, res: Response) => {
  try {
    const { department, year, month } = req.query;

    let sql = `
      SELECT 
        i.auditor_name,
        COUNT(*) as audit_count,
        MAX(i.audit_date) as last_audit_date,
        COALESCE(ROUND(AVG(i.score_percent), 2), 100.0) as average_score
      FROM inspections i
      WHERE 1=1
    `;
    const params: any[] = [];

    if (department && department !== 'all') {
      sql += ' AND i.department_code = ?';
      params.push(department);
    }
    if (year && year !== 'all') {
      sql += ' AND i.year = ?';
      params.push(parseInt(year as string, 10));
    }
    if (month && month !== 'all') {
      sql += ' AND i.month = ?';
      params.push(parseInt(month as string, 10));
    }

    const isPrivilegedUser = req.user?.role === 'admin' || req.user?.role === 'superadmin' || req.user?.role === 'manager' || req.user?.role === 'supervisor';
    const isGuestOrPublic = !req.user || req.user?.role === 'guest';
    if (!isPrivilegedUser && !isGuestOrPublic && req.user) {
      if (!department || department === 'all') {
        const userDept = req.user.department || 'MOLD';
        if (userDept === 'MOLD' || userDept === 'MM') {
          sql += ' AND (i.department_code IN ("MOLD", "MM") OR i.auditor_id = ?)';
          params.push(req.user.id);
        } else {
          sql += ' AND (i.department_code = ? OR i.auditor_id = ?)';
          params.push(userDept, req.user.id);
        }
      }
    }

    sql += ' GROUP BY i.auditor_name ORDER BY audit_count DESC, i.auditor_name ASC';

    const auditors = db.prepare(sql).all(...params);
    return res.json(auditors);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// 2. Get inspection details with all checklist items and photos
router.get('/:id', (req: AuthRequest, res: Response) => {
  try {
    const id = parseInt(req.params.id, 10);
    const inspection = db.prepare(`
      SELECT i.*, d.name_th as department_name_th, d.name_en as department_name_en
      FROM inspections i
      LEFT JOIN departments d ON i.department_code = d.code
      WHERE i.id = ?
    `).get(id) as any;

    if (!inspection) {
      return res.status(404).json({ error: 'Inspection record not found' });
    }

    const items = db.prepare(`
      SELECT * FROM inspection_items
      WHERE inspection_id = ?
      ORDER BY id ASC
    `).all(id);

    return res.json({ inspection, items });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// 3. Save new inspection (ครบถ้วนตามเอกสาร SBOP: แผนก, กะ, วันที่, เครื่องจักร, รายการ OK/NO/NA, รูปภาพ R2, สรุปผล)
router.post('/', async (req: AuthRequest, res: Response) => {
  try {
    const {
      departmentCode,
      year,
      month,
      inspectionCode = '001',
      layer = 'Layer 1',
      shift,
      mcAndProducts,
      auditDate,
      comments = '',
      previousFindings = '',
      items = [],
    } = req.body;

    if (!departmentCode || !year || !month || !shift || !mcAndProducts || !auditDate) {
      return res.status(400).json({ error: 'Please provide all required inspection header fields' });
    }

    // Calculate totals
    let totalOk = 0;
    let totalNo = 0;
    let totalNa = 0;

    for (const item of items) {
      if (item.result === 'OK') totalOk++;
      else if (item.result === 'NO') totalNo++;
      else if (item.result === 'N/A') totalNa++;
    }

    const totalEvaluated = totalOk + totalNo;
    const scorePercent = totalEvaluated > 0 ? Number(((totalOk / totalEvaluated) * 100).toFixed(2)) : 100.0;

    // Use current user's name if not provided
    const auditorName = `${req.user!.firstName} ${req.user!.lastName}`;
    const auditorId = req.user!.id;

    const insertInspection = db.prepare(`
      INSERT INTO inspections (
        department_code, year, month, inspection_code, layer, shift, mc_and_products,
        auditor_id, auditor_name, audit_date, total_ok, total_no, total_na,
        score_percent, status, comments, previous_findings, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'completed', ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
    `);

    const insResult = insertInspection.run(
      departmentCode.toUpperCase(),
      parseInt(year, 10),
      parseInt(month, 10),
      (inspectionCode || '001').trim(),
      layer,
      shift,
      mcAndProducts.trim(),
      auditorId,
      auditorName,
      auditDate,
      totalOk,
      totalNo,
      totalNa,
      scorePercent,
      comments.trim(),
      previousFindings.trim()
    );

    const inspectionId = Number(insResult.lastInsertRowid);

    // Insert items
    const insertItem = db.prepare(`
      INSERT INTO inspection_items (
        inspection_id, template_item_id, layer, category, subcategory,
        question, result, finding_topic, severity, action_plan,
        responsible_person, due_date, image_url, image_key, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
    `);

    const defectItems: any[] = [];

    const insertMany = db.transaction((rows: any[]) => {
      for (const row of rows) {
        insertItem.run(
          inspectionId,
          row.templateItemId || null,
          row.layer || layer,
          row.category || 'General',
          row.subcategory || null,
          row.question,
          row.result || 'OK',
          row.findingTopic || null,
          row.severity || null,
          row.actionPlan || null,
          row.responsiblePerson || null,
          row.dueDate || null,
          row.imageUrl || null,
          row.imageKey || null
        );

        if (row.result === 'NO') {
          defectItems.push(row);
        }
      }
    });

    insertMany(items);

    // If defects are found (NO), send email notification to administrators and responsible persons!
    if (defectItems.length > 0) {
      try {
        const admins = db.prepare("SELECT email, first_name, last_name FROM users WHERE role = 'admin'").all() as any[];
        
        for (const defect of defectItems) {
          // Send to admins
          for (const admin of admins) {
            await sendDefectAlertEmail(admin.email, `${admin.first_name} ${admin.last_name}`, {
              department: departmentCode,
              auditorName,
              auditDate,
              shift,
              machineProduct: mcAndProducts,
              findingTopic: defect.findingTopic || defect.question,
              severity: defect.severity || 'Minor',
              actionPlan: defect.actionPlan,
              responsiblePerson: defect.responsiblePerson,
              dueDate: defect.dueDate,
              imageUrl: defect.imageUrl,
            });
          }
        }
      } catch (mailErr) {
        console.error('Failed to dispatch defect alert emails:', mailErr);
      }
    }

    return res.status(201).json({
      message: 'Inspection record saved successfully!',
      inspectionId,
      totalOk,
      totalNo,
      totalNa,
      scorePercent,
      defectsFound: defectItems.length,
    });
  } catch (err: any) {
    console.error('Save inspection error:', err);
    return res.status(500).json({ error: err.message });
  }
});

// 4. Delete inspection record
router.delete('/:id', (req: AuthRequest, res: Response) => {
  try {
    const id = parseInt(req.params.id, 10);
    const inspection = db.prepare('SELECT id, auditor_id FROM inspections WHERE id = ?').get(id) as any;

    if (!inspection) {
      return res.status(404).json({ error: 'Inspection not found' });
    }

    // Only admin or the auditor who created it can delete
    if (req.user!.role !== 'admin' && inspection.auditor_id !== req.user!.id) {
      return res.status(403).json({ error: 'You do not have permission to delete this inspection' });
    }

    db.prepare('DELETE FROM inspection_items WHERE inspection_id = ?').run(id);
    db.prepare('DELETE FROM inspections WHERE id = ?').run(id);

    return res.json({ message: 'Inspection deleted successfully' });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// 5. Update inspection audit_date and shift (Superadmin only)
router.put('/:id/datetime', (req: AuthRequest, res: Response) => {
  try {
    if (!req.user || req.user.role !== 'superadmin') {
      return res.status(403).json({ error: 'Forbidden: Superadmin access required' });
    }

    const id = parseInt(req.params.id, 10);
    const { auditDate, shift } = req.body;

    if (!auditDate) {
      return res.status(400).json({ error: 'Audit date is required' });
    }

    const existing = db.prepare('SELECT id, audit_date, shift, year, month FROM inspections WHERE id = ?').get(id) as any;
    if (!existing) {
      return res.status(404).json({ error: 'Inspection not found' });
    }

    // Parse year and month from auditDate (format: YYYY-MM-DD)
    const dateParts = auditDate.split('-');
    const newYear = parseInt(dateParts[0], 10) || existing.year;
    const newMonth = parseInt(dateParts[1], 10) || existing.month;
    const newShift = (shift !== undefined && shift !== null ? shift : existing.shift).toString().trim();

    db.prepare(`
      UPDATE inspections 
      SET audit_date = ?, shift = ?, year = ?, month = ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(auditDate.trim(), newShift, newYear, newMonth, id);

    return res.json({
      success: true,
      message: 'Inspection date and shift updated successfully',
      inspection: {
        id,
        audit_date: auditDate.trim(),
        shift: newShift,
        year: newYear,
        month: newMonth
      }
    });
  } catch (err: any) {
    console.error('Update inspection datetime error:', err);
    return res.status(500).json({ error: err.message });
  }
});

// 5.1 Update inspection items (e.g. Layer 2 / Layer 3 editing prior layer answers)
router.put('/:id/items', (req: AuthRequest, res: Response) => {
  try {
    const inspectionId = parseInt(req.params.id, 10);
    const itemsToUpdate = Array.isArray(req.body?.items) ? req.body.items : [];

    const updateItemStmt = db.prepare(`
      UPDATE inspection_items
      SET result = ?, finding_topic = ?, severity = ?, action_plan = ?, responsible_person = ?, due_date = ?, image_url = ?
      WHERE id = ? AND inspection_id = ?
    `);

    const updateAll = db.transaction((rows: any[]) => {
      for (const it of rows) {
        if (!it.id) continue;
        updateItemStmt.run(
          it.result,
          it.finding_topic || it.findingTopic || null,
          it.severity || null,
          it.action_plan || it.actionPlan || null,
          it.responsible_person || it.responsiblePerson || null,
          it.due_date || it.dueDate || null,
          it.image_url || it.imageUrl || null,
          it.id,
          inspectionId
        );
      }
    });
    updateAll(itemsToUpdate);

    const counts: any = db.prepare(`
      SELECT 
        SUM(CASE WHEN result = 'OK' THEN 1 ELSE 0 END) as total_ok,
        SUM(CASE WHEN result = 'NO' THEN 1 ELSE 0 END) as total_no,
        SUM(CASE WHEN result = 'N/A' THEN 1 ELSE 0 END) as total_na
      FROM inspection_items WHERE inspection_id = ?
    `).get(inspectionId);

    const pOk = counts?.total_ok || 0;
    const pNo = counts?.total_no || 0;
    const pNa = counts?.total_na || 0;
    const pTotal = pOk + pNo;
    const pScore = pTotal > 0 ? Number(((pOk / pTotal) * 100).toFixed(2)) : 100.0;

    db.prepare(`
      UPDATE inspections
      SET total_ok = ?, total_no = ?, total_na = ?, score_percent = ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(pOk, pNo, pNa, pScore, inspectionId);

    return res.json({
      message: 'Inspection items updated successfully',
      totalOk: pOk,
      totalNo: pNo,
      totalNa: pNa,
      scorePercent: pScore,
    });
  } catch (err: any) {
    console.error('Update inspection items error:', err);
    return res.status(500).json({ error: err.message });
  }
});

// Update defect status ('resolved' / 'pending')
router.patch('/defects/:id/status', (req: AuthRequest, res: Response) => {
  try {
    if (req.user?.role === 'guest') {
      return res.status(403).json({ error: 'Guest mode is view-only' });
    }
    const itemId = parseInt(req.params.id, 10);
    const { status } = req.body;
    const newStatus = status === 'resolved' ? 'resolved' : 'pending';

    try {
      db.prepare("ALTER TABLE inspection_items ADD COLUMN defect_status TEXT DEFAULT 'pending'").run();
    } catch (e) {}

    db.prepare('UPDATE inspection_items SET defect_status = ? WHERE id = ?').run(newStatus, itemId);
    return res.json({ success: true, defect_status: newStatus });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// Delete resolved defect item and recalculate parent inspection
router.delete('/defects/:id', (req: AuthRequest, res: Response) => {
  try {
    if (req.user?.role === 'guest') {
      return res.status(403).json({ error: 'Guest mode is view-only' });
    }
    const itemId = parseInt(req.params.id, 10);

    try {
      db.prepare("ALTER TABLE inspection_items ADD COLUMN defect_status TEXT DEFAULT 'pending'").run();
    } catch (e) {}

    const item = db.prepare('SELECT * FROM inspection_items WHERE id = ?').get(itemId) as any;
    if (!item) return res.status(404).json({ error: 'Defect item not found' });

    // Requirement 1: ถ้าหากยังไม่แก้ จะไม่สามารถลบได้ หากแก้แล้วจึงสามารถลบได้
    if (item.defect_status !== 'resolved') {
      return res.status(400).json({
        error: 'ไม่สามารถลบรายการนี้ได้เนื่องจากสถานะยังเป็น "ยังไม่แก้" — ต้องทำการแก้ไขและเปลี่ยนสถานะเป็น "แก้แล้ว" ก่อน จึงจะสามารถลบออกจากระบบได้'
      });
    }

    db.prepare(`
      UPDATE inspection_items 
      SET result = 'OK', finding_topic = NULL, severity = NULL, action_plan = NULL, responsible_person = NULL, due_date = NULL, image_url = NULL, image_key = NULL
      WHERE id = ?
    `).run(itemId);

    const counts: any = db.prepare(`
      SELECT 
        SUM(CASE WHEN result = 'OK' THEN 1 ELSE 0 END) as total_ok,
        SUM(CASE WHEN result = 'NO' THEN 1 ELSE 0 END) as total_no,
        SUM(CASE WHEN result = 'N/A' THEN 1 ELSE 0 END) as total_na
      FROM inspection_items WHERE inspection_id = ?
    `).get(item.inspection_id);

    const pOk = counts?.total_ok || 0;
    const pNo = counts?.total_no || 0;
    const pNa = counts?.total_na || 0;
    const pTotal = pOk + pNo;
    const pScore = pTotal > 0 ? Number(((pOk / pTotal) * 100).toFixed(2)) : 100.0;

    db.prepare(`
      UPDATE inspections 
      SET total_ok = ?, total_no = ?, total_na = ?, score_percent = ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(pOk, pNo, pNa, pScore, item.inspection_id);

    return res.json({ message: 'Defect resolved and deleted successfully', newScore: pScore, totalNo: pNo });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

export default router;
