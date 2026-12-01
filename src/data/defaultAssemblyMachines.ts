export interface AssemblyMachineRecord {
  id: number;
  department_code: string;
  mc_line: string;
  machine_name: string;
  area_zone: string;
  sort_order: number;
  is_active?: number;
}

export interface AssemblyMachineSeed {
  department_code: string;
  mc_line: string;
  machine_name: string;
  area_zone: string;
  sort_order: number;
}

export function formatMachineLabel(machine: { mc_line: string; machine_name?: string | null }): string {
  const code = (machine.mc_line || '').trim();
  const name = (machine.machine_name || '').trim();
  return name ? `${code} - ${name}` : code;
}

const RAW_ASSEMBLY_MACHINES: Array<[string, string, string]> = [
  // Assembly Auto (38)
  ['AG10001', 'YAMAHA CAP', 'Assembly Auto'],
  ['AG10201', '025 #1', 'Assembly Auto'],
  ['AG10301', '025 #3', 'Assembly Auto'],
  ['AG10401', 'EJ-II', 'Assembly Auto'],
  ['AG10501', 'CK', 'Assembly Auto'],
  ['AG10601', 'NS', 'Assembly Auto'],
  ['AG10701', 'MQS', 'Assembly Auto'],
  ['AG10801', '025 #2', 'Assembly Auto'],
  ['AG10901', 'MINI USB', 'Assembly Auto'],
  ['AG11001', 'SMT #1', 'Assembly Auto'],
  ['AG11201', 'DENSO', 'Assembly Auto'],
  ['AG11401', '025 #4', 'Assembly Auto'],
  ['AG11601', 'WIRE to WIRE', 'Assembly Auto'],
  ['AG11701', 'OMRON', 'Assembly Auto'],
  ['AG11801', 'SMT #2', 'Assembly Auto'],
  ['AG11901', 'PSP', 'Assembly Auto'],
  ['AG12001', 'DIP PLUG#1', 'Assembly Auto'],
  ['AG12101', 'DIP PLUG#2', 'Assembly Auto'],
  ['AG12501', 'SPLASH / ADAS', 'Assembly Auto'],
  ['AG12801', 'AIRCON', 'Assembly Auto'],
  ['AG12901', 'CENTRAL PLUG', 'Assembly Auto'],
  ['AG13101', '2x4 SEALED', 'Assembly Auto'],
  ['AG13601', 'DIP PLUG#5', 'Assembly Auto'],
  ['AG13701', 'DIP PLUG#4', 'Assembly Auto'],
  ['AG13801', 'JP SERIES', 'Assembly Auto'],
  ['AG14101', '16 POS', 'Assembly Auto'],
  ['AG14201', '025 12P', 'Assembly Auto'],
  ['AG14301', 'SCARA #1', 'Assembly Auto'],
  ['AG14401', 'SCARA #2', 'Assembly Auto'],
  ['AG14601', 'AUTO PACK', 'Assembly Auto'],
  ['AG14801', 'AUTO PACK', 'Assembly Auto'],
  ['AG15001', 'TOYOTA AUTO', 'Assembly Auto'],
  ['MNG-L017', 'MATE TX', 'Assembly Auto'],
  ['MNG-L048', 'FUSE & RELAY', 'Assembly Auto'],
  ['MNG-L049', 'HONDA', 'Assembly Auto'],
  ['MNG-L050', 'MT2', 'Assembly Auto'],
  ['MNG-L055', 'KYOCERA', 'Assembly Auto'],
  ['MNG-L057', 'AC CON', 'Assembly Auto'],

  // Assembly Manual (26)
  ['MNG-L002', 'BCM', 'Assembly Manual'],
  ['MNG-L004', '025 12P', 'Assembly Manual'],
  ['MNG-L010', 'MCP 4P', 'Assembly Manual'],
  ['MNG-L011', '142P, 179P Toyota', 'Assembly Manual'],
  ['MNG-L012', '72P, 99P Toyota', 'Assembly Manual'],
  ['MNG-L018', '60P Cover', 'Assembly Manual'],
  ['MNG-L019', 'Yamaha plug', 'Assembly Manual'],
  ['MNG-L021', 'TX1', 'Assembly Manual'],
  ['MNG-L025', '54P Shield', 'Assembly Manual'],
  ['MNG-L028', 'MK2', 'Assembly Manual'],
  ['MNG-L041', '16P ABS', 'Assembly Manual'],
  ['MNG-L043', '', 'Assembly Manual'],
  ['MNG-L051', '040 16P', 'Assembly Manual'],
  ['MNG-L052', '040 20P', 'Assembly Manual'],
  ['MNG-L053', 'MK2', 'Assembly Manual'],
  ['MNG-L054', 'Scara', 'Assembly Manual'],
  ['MNG-L056', '4P Mcon', 'Assembly Manual'],
  ['MNG-L058', 'Yamaha plug#2', 'Assembly Manual'],
  ['MNG-L24', '28P', 'Assembly Manual'],
  ['MNG-L24A', '', 'Assembly Manual'],
  ['MNG-L24B', '', 'Assembly Manual'],
  ['MNG-LU01', '', 'Assembly Manual'],
  ['MNG-LU02', '', 'Assembly Manual'],
  ['MNG-LU03', '', 'Assembly Manual'],
  ['MNG-LU04', '', 'Assembly Manual'],
  ['MNG-LU05', '', 'Assembly Manual'],

  // Assembly Cable (8)
  ['CBC-SL02', 'LV8P', 'Assembly Cable'],
  ['CBG-L003', 'AutoLIV', 'Assembly Cable'],
  ['CBG-L006', 'Farka, Izusu', 'Assembly Cable'],
  ['CBG-L010', 'HDMI', 'Assembly Cable'],
  ['CBG-L011', 'DVD, Denso ten', 'Assembly Cable'],
  ['CBG-L013', '', 'Assembly Cable'],
  ['CBG-L014', 'Rear', 'Assembly Cable'],
  ['CBG-LU01', '', 'Assembly Cable'],

  // Assembly Sub semi (11)
  ['T-11101', '', 'Assembly Sub semi'],
  ['T-12901', '', 'Assembly Sub semi'],
  ['T-14501', '', 'Assembly Sub semi'],
  ['T-25401', '', 'Assembly Sub semi'],
  ['T-27301', '', 'Assembly Sub semi'],
  ['T-29201', '', 'Assembly Sub semi'],
  ['T-29301', '', 'Assembly Sub semi'],
  ['T-29301 and T-28801', '', 'Assembly Sub semi'],
  ['T-36801', '', 'Assembly Sub semi'],
  ['T-38203', '', 'Assembly Sub semi'],
  ['T-90003', '', 'Assembly Sub semi'],
];

export const DEFAULT_ASSEMBLY_MACHINES: AssemblyMachineSeed[] = RAW_ASSEMBLY_MACHINES.map(
  ([mc_line, machine_name, area_zone], idx) => ({
    department_code: 'ASSY',
    mc_line,
    machine_name,
    area_zone,
    sort_order: idx + 1,
  })
);
