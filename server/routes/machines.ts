import { Router, Response } from 'express';
import db, { ensureMachinesTable } from '../db.js';
import { authenticate, requireAdmin, AuthRequest } from '../auth.js';

const router = Router();

// Get machines for a department (default ASSY), optionally filtered by zone
router.get('/', (req, res: Response) => {
  try {
    ensureMachinesTable();

    const deptCode = String(req.query.department || 'ASSY').trim().toUpperCase();
    const zone = req.query.zone ? String(req.query.zone).trim() : '';
    const includeInactive = req.query.includeInactive === 'true';

    let sql = `
      SELECT id, department_code, mc_line, machine_name, area_zone, sort_order, is_active, created_at, updated_at
      FROM department_machines
      WHERE department_code = ?
    `;
    const params: any[] = [deptCode];

    if (!includeInactive) {
      sql += ' AND is_active = 1';
    }
    if (zone) {
      sql += ' AND area_zone = ?';
      params.push(zone);
    }

    sql += ' ORDER BY sort_order ASC, id ASC';

    const machines = db.prepare(sql).all(...params) as any[];

    const zoneRows = db.prepare(`
      SELECT area_zone
      FROM department_machines
      WHERE department_code = ? ${includeInactive ? '' : 'AND is_active = 1'}
      GROUP BY area_zone
      ORDER BY MIN(sort_order) ASC, MIN(id) ASC
    `).all(deptCode) as Array<{ area_zone: string }>;

    return res.json({
      departmentCode: deptCode,
      zones: zoneRows.map((z) => z.area_zone),
      machines,
    });
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to load machines: ' + err.message });
  }
});

// Create new machine (Admin or Superadmin)
router.post('/', authenticate, requireAdmin, (req: AuthRequest, res: Response) => {
  try {
    ensureMachinesTable();

    const {
      departmentCode,
      department_code,
      mcLine,
      mc_line,
      machineName,
      machine_name,
      areaZone,
      area_zone,
      sortOrder,
      sort_order,
    } = req.body;

    const dept = String(departmentCode || department_code || 'ASSY').trim().toUpperCase();
    const code = String(mcLine ?? mc_line ?? '').trim();
    const name = String(machineName ?? machine_name ?? '').trim();
    const zone = String(areaZone ?? area_zone ?? '').trim();

    if (!code || !zone) {
      return res.status(400).json({ error: 'กรุณาระบุรหัสเครื่องจักร (MC/Line) และ Zone (Area)' });
    }

    let order = parseInt(String(sortOrder ?? sort_order ?? ''), 10);
    if (isNaN(order) || order <= 0) {
      const maxRow: any = db.prepare(
        'SELECT MAX(sort_order) as max_order FROM department_machines WHERE department_code = ?'
      ).get(dept);
      order = (maxRow?.max_order || 0) + 1;
    }

    const result = db.prepare(`
      INSERT INTO department_machines (department_code, mc_line, machine_name, area_zone, sort_order, is_active, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
    `).run(dept, code, name, zone, order);

    const created = db.prepare('SELECT * FROM department_machines WHERE id = ?').get(Number(result.lastInsertRowid));

    return res.status(201).json({
      success: true,
      message: 'เพิ่มรายการเครื่องจักรเรียบร้อยแล้ว',
      id: Number(result.lastInsertRowid),
      machine: created,
    });
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to create machine: ' + err.message });
  }
});

// Update machine (Admin or Superadmin)
router.put('/:id', authenticate, requireAdmin, (req: AuthRequest, res: Response) => {
  try {
    ensureMachinesTable();

    const id = parseInt(req.params.id, 10);
    const existing: any = db.prepare('SELECT * FROM department_machines WHERE id = ?').get(id);
    if (!existing) {
      return res.status(404).json({ error: 'ไม่พบรายการเครื่องจักรนี้' });
    }

    const body = req.body || {};
    const dept = body.departmentCode !== undefined || body.department_code !== undefined
      ? String(body.departmentCode ?? body.department_code).trim().toUpperCase()
      : existing.department_code;
    const code = body.mcLine !== undefined || body.mc_line !== undefined
      ? String(body.mcLine ?? body.mc_line).trim()
      : existing.mc_line;
    const name = body.machineName !== undefined || body.machine_name !== undefined
      ? String(body.machineName ?? body.machine_name).trim()
      : existing.machine_name;
    const zone = body.areaZone !== undefined || body.area_zone !== undefined
      ? String(body.areaZone ?? body.area_zone).trim()
      : existing.area_zone;
    const order = body.sortOrder !== undefined || body.sort_order !== undefined
      ? parseInt(String(body.sortOrder ?? body.sort_order), 10) || existing.sort_order
      : existing.sort_order;
    const isActive = body.isActive !== undefined || body.is_active !== undefined
      ? (body.isActive ?? body.is_active ? 1 : 0)
      : existing.is_active;

    if (!code || !zone) {
      return res.status(400).json({ error: 'กรุณาระบุรหัสเครื่องจักร (MC/Line) และ Zone (Area)' });
    }

    db.prepare(`
      UPDATE department_machines
      SET department_code = ?,
          mc_line = ?,
          machine_name = ?,
          area_zone = ?,
          sort_order = ?,
          is_active = ?,
          updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(dept, code, name, zone, order, isActive, id);

    const updated = db.prepare('SELECT * FROM department_machines WHERE id = ?').get(id);

    return res.json({
      success: true,
      message: 'แก้ไขรายการเครื่องจักรเรียบร้อยแล้ว',
      machine: updated,
    });
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to update machine: ' + err.message });
  }
});

// Delete machine (Admin or Superadmin)
router.delete('/:id', authenticate, requireAdmin, (req: AuthRequest, res: Response) => {
  try {
    ensureMachinesTable();

    const id = parseInt(req.params.id, 10);
    const existing = db.prepare('SELECT id FROM department_machines WHERE id = ?').get(id);
    if (!existing) {
      return res.status(404).json({ error: 'ไม่พบรายการเครื่องจักรนี้' });
    }

    db.prepare('DELETE FROM department_machines WHERE id = ?').run(id);

    return res.json({
      success: true,
      message: 'ลบรายการเครื่องจักรเรียบร้อยแล้ว',
    });
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to delete machine: ' + err.message });
  }
});

export default router;
