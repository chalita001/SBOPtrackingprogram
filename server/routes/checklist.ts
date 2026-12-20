import { Router, Response } from 'express';
import fs from 'fs';
import path from 'path';
import db from '../db.js';

const router = Router();

// Get checklist questions for a specific department and optional layer
router.get('/templates/:deptCode', (req, res: Response) => {
  try {
    const { deptCode } = req.params;
    const { layer, includeLayer1 } = req.query;
    const layerStr = typeof layer === 'string' ? layer : '';
    const shouldIncludeLayer1Recheck =
      (layerStr === 'Layer 2' || layerStr === 'Layer 3') && includeLayer1 !== 'false';

    const buildTemplatesList = (allRows: any[]) => {
      if (!layerStr) return allRows;
      if (!shouldIncludeLayer1Recheck) {
        return allRows.filter((it) => it.layer === layerStr);
      }

      const ownItems = allRows
        .filter((it) => it.layer === layerStr)
        .map((it) => ({ ...it, source_layer: it.layer, is_recheck: false }));

      const seenIds = new Set(ownItems.map((it) => it.id));
      const seenQuestions = new Set(
        ownItems.map((it) => String(it.question_th || '').trim().toLowerCase()).filter(Boolean)
      );

      const layer1Items = allRows
        .filter((it) => it.layer === 'Layer 1')
        .filter((it) => {
          if (seenIds.has(it.id)) return false;
          const normQ = String(it.question_th || '').trim().toLowerCase();
          if (normQ && seenQuestions.has(normQ)) return false;
          return true;
        })
        .map((it) => ({ ...it, source_layer: 'Layer 1', is_recheck: true }));

      return [...ownItems, ...layer1Items];
    };

    let sql = `
      SELECT id, department_code, layer, category, subcategory, method, item_order, question_th, question_en, row_in_excel
      FROM checklist_templates
      WHERE department_code = ?
    `;
    const params: any[] = [deptCode.toUpperCase()];

    if (layerStr && !shouldIncludeLayer1Recheck) {
      sql += ' AND layer = ?';
      params.push(layerStr);
    } else if (shouldIncludeLayer1Recheck) {
      sql += " AND layer IN (?, 'Layer 1')";
      params.push(layerStr);
    }

    sql += " ORDER BY CASE layer WHEN 'Layer 1' THEN 1 WHEN 'Layer 2' THEN 2 WHEN 'Layer 3' THEN 3 ELSE 4 END, row_in_excel ASC, item_order ASC";

    let rawItems = db.prepare(sql).all(...params);

    if (rawItems.length === 0 && (deptCode.toUpperCase() === 'MM' || deptCode.toUpperCase() === 'MOLD')) {
      try {
        const masterPath = path.resolve(process.cwd(), 'master_sbop_questions.json');
        if (fs.existsSync(masterPath)) {
          const master = JSON.parse(fs.readFileSync(masterPath, 'utf-8'));
          const target = master[deptCode.toUpperCase()];
          if (target?.items) {
            const insertTmpl = db.prepare(`
              INSERT INTO checklist_templates (department_code, layer, category, subcategory, method, item_order, question_th, question_en, row_in_excel)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            `);
            for (const it of target.items) {
              insertTmpl.run(
                deptCode.toUpperCase(),
                it.layer,
                it.category || '',
                it.subcategory || '',
                it.method || '',
                it.item_order || 1,
                it.question || '',
                it.question_en || '',
                it.row_in_excel || null
              );
            }
            rawItems = db.prepare(sql).all(...params);
          }
        }
      } catch (seedErr) {
        console.error('Error auto-seeding templates for ' + deptCode, seedErr);
      }
    }

    const items = buildTemplatesList(rawItems as any[]);

    // Group items by Layer and then Category for structured display
    const grouped: Record<string, Record<string, any[]>> = {};

    for (const item of items as any[]) {
      if (!grouped[item.layer]) {
        grouped[item.layer] = {};
      }
      const cat = item.category || 'General';
      if (!grouped[item.layer][cat]) {
        grouped[item.layer][cat] = [];
      }
      grouped[item.layer][cat].push(item);
    }

    return res.json({
      departmentCode: deptCode.toUpperCase(),
      total: items.length,
      items,
      grouped,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// Create new template item (Superadmin or Admin)
router.post('/templates', (req, res: Response) => {
  try {
    const {
      departmentCode,
      department_code,
      layer = 'Layer 1',
      category = 'General',
      subcategory = '',
      method = 'สังเกตและตรวจสอบ',
      itemOrder,
      item_order,
      questionTh,
      question_th,
      questionEn,
      question_en,
    } = req.body;

    const dept = (departmentCode || department_code || '').trim().toUpperCase();
    const qTh = (questionTh || question_th || '').trim();
    const qEn = (questionEn || question_en || '').trim() || qTh;

    if (!dept || !qTh) {
      return res.status(400).json({ error: 'Department and Question (Thai) are required' });
    }

    let order = parseInt(itemOrder || item_order, 10);
    if (isNaN(order) || order <= 0) {
      const maxRow: any = db.prepare(
        'SELECT MAX(item_order) as max_order FROM checklist_templates WHERE department_code = ? AND layer = ?'
      ).get(dept, layer);
      order = (maxRow?.max_order || 0) + 1;
    }

    const stmt = db.prepare(`
      INSERT INTO checklist_templates (
        department_code, layer, category, subcategory, method, item_order, question_th, question_en, row_in_excel, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
    `);

    const result = stmt.run(dept, layer, category, subcategory, method, order, qTh, qEn, order);

    return res.status(201).json({
      success: true,
      message: 'เพิ่มข้อตรวจเช็คเรียบร้อยแล้ว',
      id: Number(result.lastInsertRowid),
      item: {
        id: Number(result.lastInsertRowid),
        department_code: dept,
        layer,
        category,
        subcategory,
        method,
        item_order: order,
        question_th: qTh,
        question_en: qEn,
      }
    });
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to create checklist item: ' + err.message });
  }
});

// Update template item (Superadmin or Admin)
router.put('/templates/:id', (req, res: Response) => {
  try {
    const { id } = req.params;
    const existing: any = db.prepare('SELECT * FROM checklist_templates WHERE id = ?').get(id);
    if (!existing) {
      return res.status(404).json({ error: 'ไม่พบข้อตรวจเช็คนี้' });
    }

    const {
      departmentCode,
      department_code,
      layer = existing.layer,
      category = existing.category,
      subcategory = existing.subcategory,
      method = existing.method,
      itemOrder,
      item_order,
      questionTh,
      question_th,
      questionEn,
      question_en,
    } = req.body;

    const dept = (departmentCode || department_code || existing.department_code).trim().toUpperCase();
    const qTh = (questionTh !== undefined || question_th !== undefined)
      ? String(questionTh || question_th).trim()
      : existing.question_th;
    const qEn = (questionEn !== undefined || question_en !== undefined)
      ? String(questionEn || question_en).trim()
      : existing.question_en;
    const order = (itemOrder !== undefined || item_order !== undefined)
      ? parseInt(itemOrder || item_order, 10)
      : existing.item_order;

    db.prepare(`
      UPDATE checklist_templates
      SET department_code = ?,
          layer = ?,
          category = ?,
          subcategory = ?,
          method = ?,
          item_order = ?,
          question_th = ?,
          question_en = ?,
          row_in_excel = ?
      WHERE id = ?
    `).run(dept, layer, category, subcategory, method, order, qTh, qEn, order, id);

    return res.json({
      success: true,
      message: 'แก้ไขข้อตรวจเช็คเรียบร้อยแล้ว'
    });
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to update checklist item: ' + err.message });
  }
});

// Delete template item (Superadmin or Admin)
router.delete('/templates/:id', (req, res: Response) => {
  try {
    const { id } = req.params;
    const existing = db.prepare('SELECT id FROM checklist_templates WHERE id = ?').get(id);
    if (!existing) {
      return res.status(404).json({ error: 'ไม่พบข้อตรวจเช็คนี้' });
    }

    db.prepare('DELETE FROM checklist_templates WHERE id = ?').run(id);

    return res.json({
      success: true,
      message: 'ลบข้อตรวจเช็คเรียบร้อยแล้ว'
    });
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to delete checklist item: ' + err.message });
  }
});

export default router;
