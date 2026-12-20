import Database from 'better-sqlite3';
import path from 'path';
import fs from 'fs';
import dotenv from 'dotenv';
import { DEFAULT_ASSEMBLY_MACHINES } from '../src/data/defaultAssemblyMachines.js';

dotenv.config();

const dbPath = path.resolve(process.cwd(), 'sbop_local.db');
const db = new Database(dbPath);

// Enable foreign keys and WAL mode for high performance
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

export function initDatabase() {
  const tableCheck = db.prepare("SELECT count(*) as count FROM sqlite_master WHERE type='table' AND name='users'").get() as { count: number };
  
  if (tableCheck.count === 0) {
    console.log('Database tables not found, initializing schema...');
    const schemaSql = fs.readFileSync(path.resolve(process.cwd(), 'schema.sql'), 'utf-8');
    db.exec(schemaSql);
  }

  // Ensure newer columns exist
  try { db.exec("ALTER TABLE inspection_items ADD COLUMN defect_status TEXT DEFAULT 'pending'"); } catch (e) {}
  try { db.exec("ALTER TABLE inspection_items ADD COLUMN fix_image_url TEXT"); } catch (e) {}
  try { db.exec("ALTER TABLE inspection_items ADD COLUMN fix_image_key TEXT"); } catch (e) {}
  try { db.exec("ALTER TABLE inspection_items ADD COLUMN fix_detail TEXT"); } catch (e) {}

  // Ensure MOLD and MM departments are separated and updated
  try {
    db.exec(`
      UPDATE departments SET name_th = 'แผนกฉีดขึ้นรูป (Molding)', name_en = 'Molding Department', description = 'Injection Molding Operations' WHERE code = 'MOLD';
      INSERT OR REPLACE INTO departments (code, name_th, name_en, description) VALUES ('MM', 'แผนกซ่อมบำรุงแม่พิมพ์ (Mold Maintenance)', 'Mold Maintenance Department', 'Mold Maintenance and Tool Servicing');
      UPDATE departments SET name_th = 'แผนกแม่พิมพ์และเครื่องมือ (Tool Room)', name_en = 'Tool Room' WHERE code = 'TOOL';
    `);

    // Ensure checklist templates for MM & MOLD exist from master_sbop_questions.json
    const mmCheck = db.prepare("SELECT count(*) as count FROM checklist_templates WHERE department_code = 'MM'").get() as { count: number };
    if (mmCheck.count === 0) {
      const masterPath = path.resolve(process.cwd(), 'master_sbop_questions.json');
      if (fs.existsSync(masterPath)) {
        const master = JSON.parse(fs.readFileSync(masterPath, 'utf-8'));
        const insertTmpl = db.prepare(`
          INSERT INTO checklist_templates (department_code, layer, category, subcategory, method, item_order, question_th, question_en, row_in_excel)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);

        if (master.MOLD?.items) {
          db.prepare("DELETE FROM checklist_templates WHERE department_code = 'MOLD'").run();
          for (const it of master.MOLD.items) {
            insertTmpl.run('MOLD', it.layer, it.category || '', it.subcategory || '', it.method || '', it.item_order || 1, it.question || '', it.question_en || '', it.row_in_excel || null);
          }
        }
        if (master.MM?.items) {
          db.prepare("DELETE FROM checklist_templates WHERE department_code = 'MM'").run();
          for (const it of master.MM.items) {
            insertTmpl.run('MM', it.layer, it.category || '', it.subcategory || '', it.method || '', it.item_order || 1, it.question || '', it.question_en || '', it.row_in_excel || null);
          }
        }
      }
    }
  } catch (e) {
    console.error('Department/template update error in db:', e);
  }

  // Ensure department_machines table exists and seed ASSY machines once
  try {
    ensureMachinesTable();
  } catch (e) {
    console.error('Failed to ensure department_machines table:', e);
  }
}

export function ensureMachinesTable() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS system_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      description TEXT,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS department_machines (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      department_code TEXT NOT NULL,
      mc_line TEXT NOT NULL,
      machine_name TEXT DEFAULT '',
      area_zone TEXT NOT NULL,
      sort_order INTEGER DEFAULT 0,
      is_active INTEGER DEFAULT 1,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (department_code) REFERENCES departments(code)
    );
    CREATE INDEX IF NOT EXISTS idx_machines_dept_zone ON department_machines(department_code, area_zone, sort_order);
  `);

  const seededRow = db.prepare("SELECT value FROM system_settings WHERE key = 'assy_machines_seeded'").get() as { value: string } | undefined;
  if (!seededRow) {
    const existingCount = db.prepare("SELECT COUNT(*) as count FROM department_machines WHERE department_code = 'ASSY'").get() as { count: number };
    if (existingCount.count === 0) {
      const insertMachine = db.prepare(`
        INSERT INTO department_machines (department_code, mc_line, machine_name, area_zone, sort_order, is_active)
        VALUES (?, ?, ?, ?, ?, 1)
      `);
      const seedAll = db.transaction(() => {
        for (const m of DEFAULT_ASSEMBLY_MACHINES) {
          insertMachine.run(m.department_code, m.mc_line, m.machine_name, m.area_zone, m.sort_order);
        }
      });
      seedAll();
    }
    db.prepare(`
      INSERT OR REPLACE INTO system_settings (key, value, description, updated_at)
      VALUES ('assy_machines_seeded', '1', 'Initial ASSY machine list seeded', CURRENT_TIMESTAMP)
    `).run();
  }
}

export default db;
