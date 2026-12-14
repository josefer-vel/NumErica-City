import ExcelJS from 'exceljs';
import type { StudentProfile, TeacherStudentRow, TeamMember } from '../types';

function triggerDownload(buffer: ArrayBuffer, filename: string) {
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export async function downloadStudentExcelTemplate(student: StudentProfile, teamMembers: TeamMember[]) {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Numérica City: Misión ACA Final';
  wb.created = new Date();

  // === Sheet 0: Portada ===
  const wsPortada = wb.addWorksheet('Portada');
  wsPortada.columns = [{ width: 30 }, { width: 26 }, { width: 52 }];
  wsPortada.addRow(['NUMÉRICA CITY: MISIÓN ACA FINAL - PLANTILLA EDITABLE DE CÁLCULOS']);
  wsPortada.getRow(1).font = { bold: true, size: 13, color: { argb: 'FF0F172A' } };
  wsPortada.addRow(['Asignatura:', 'Análisis Numérico']);
  wsPortada.addRow(['Estudiante:', student.fullName]);
  wsPortada.addRow(['Código Institucional:', student.institutionalCode]);
  wsPortada.addRow(['Correo:', student.email]);
  wsPortada.addRow(['Código de Grupo:', student.groupCode]);
  wsPortada.addRow(['Fecha de descarga:', new Date().toLocaleDateString('es-CO')]);
  wsPortada.addRow([]);
  wsPortada.addRow(['INTEGRANTES DEL EQUIPO Y APORTES']);
  const teamHeader = wsPortada.addRow(['Nombre Completo', 'Código Institucional', 'Aporte Individual']);
  teamHeader.font = { bold: true };
  teamMembers.forEach((m) => {
    wsPortada.addRow([m.fullName, m.institutionalCode, m.contribution || 'Pendiente de registrar']);
  });
  wsPortada.addRow([]);
  wsPortada.addRow([
    'INSTRUCCIONES: Completa y personaliza las pestañas manteniendo las fórmulas editables, agrega los gráficos en Excel y entrega este .xlsx junto con tu PDF en Cdigital.',
  ]);

  // === Sheet 1: Optimización Numérica ===
  const ws1 = wb.addWorksheet('1_Optimizacion');
  ws1.columns = [{ width: 30 }, { width: 20 }, { width: 40 }];
  ws1.addRow(['PUNTO 1: PLANTA INDUSTRIAL — OPTIMIZACIÓN NUMÉRICA']).font = { bold: true, size: 12 };
  ws1.addRow(['Función objetivo: f(x, y) = x² + y² - 8x - 6y + 15']);
  ws1.addRow([]);
  ws1.addRow(['Parámetro Analítico', 'Valor Calculado', 'Criterio / Descripción']).font = { bold: true };
  ws1.addRow(['Punto crítico x', 4, '∂f/∂x = 2x - 8 = 0']);
  ws1.addRow(['Punto crítico y', 3, '∂f/∂y = 2y - 6 = 0']);
  ws1.addRow(['fxx', 2, 'Segunda derivada respecto a x']);
  ws1.addRow(['fyy', 2, 'Segunda derivada respecto a y']);
  ws1.addRow(['fxy', 0, 'Derivada parcial mixta']);
  ws1.addRow(['Determinante Hessiano (H)', { formula: 'B7*B8-B9^2' }, 'H > 0 y fxx > 0 => Mínimo']);
  ws1.addRow(['Valor mínimo f(x, y)', { formula: 'B5^2+B6^2-8*B5-6*B6+15' }, 'Evaluación en punto crítico']);
  ws1.addRow([]);
  ws1.addRow(['TABLA DE VALORES PARA GRÁFICO DE SUPERFICIE EN EXCEL']).font = { bold: true };
  ws1.addRow(['x', 'y', 'f(x, y)']).font = { bold: true };
  for (let xi = 1; xi <= 7; xi++) {
    for (let yi = 0; yi <= 6; yi++) {
      const r = ws1.rowCount + 1;
      ws1.addRow([xi, yi, { formula: `A${r}^2+B${r}^2-8*A${r}-6*B${r}+15` }]);
    }
  }

  // === Sheet 2: Método de Euler ===
  const ws2 = wb.addWorksheet('2_Euler');
  ws2.columns = [
    { width: 14 },
    { width: 12 },
    { width: 16 },
    { width: 22 },
    { width: 26 },
    { width: 16 },
  ];
  ws2.addRow(['PUNTO 2: CENTRO DE SIMULACIÓN — MÉTODO DE EULER']).font = { bold: true, size: 12 };
  ws2.addRow(['EDO: dy/dx = x - y  |  y(0) = 1  |  h = 0.1  |  Intervalo [0, 0.5]']);
  ws2.addRow(['Paso h:', 0.1]);
  ws2.addRow([]);
  ws2.addRow(['Iteración i', 'xi', 'yi (Euler)', 'f(xi, yi) = xi - yi', 'Exacta: x - 1 + 2e^(-x)', 'Error Absoluto']).font = {
    bold: true,
  };
  ws2.addRow([0, 0, 1, { formula: 'B6-C6' }, { formula: 'B6-1+2*EXP(-B6)' }, { formula: 'ABS(E6-C6)' }]);
  for (let i = 1; i <= 5; i++) {
    const r = 6 + i;
    ws2.addRow([
      i,
      { formula: `B${r - 1}+$B$3` },
      { formula: `C${r - 1}+$B$3*D${r - 1}` },
      { formula: `B${r}-C${r}` },
      { formula: `B${r}-1+2*EXP(-B${r})` },
      { formula: `ABS(E${r}-C${r})` },
    ]);
  }

  // === Sheet 3: Runge-Kutta 4.º Orden (RK4) ===
  const ws3 = wb.addWorksheet('3_RK4');
  ws3.columns = [
    { width: 8 },
    { width: 10 },
    { width: 14 },
    { width: 14 },
    { width: 14 },
    { width: 14 },
    { width: 14 },
    { width: 16 },
    { width: 22 },
  ];
  ws3.addRow(['PUNTO 3: LABORATORIO DE PRECISIÓN — RUNGE-KUTTA 4.º ORDEN (RK4)']).font = { bold: true, size: 12 };
  ws3.addRow(['EDO: dy/dx = x + y  |  y(0) = 2  |  h = 0.2  |  Intervalo [0, 1.0]']);
  ws3.addRow(['Paso h:', 0.2]);
  ws3.addRow([]);
  ws3.addRow(['i', 'xi', 'yi (RK4)', 'k1', 'k2', 'k3', 'k4', 'yi+1 (RK4)', 'Exacta 3e^x - x - 1']).font = {
    bold: true,
  };
  for (let i = 0; i < 5; i++) {
    const r = 6 + i;
    ws3.addRow([
      i,
      i === 0 ? 0 : { formula: `B${r - 1}+$B$3` },
      i === 0 ? 2 : { formula: `H${r - 1}` },
      { formula: `B${r}+C${r}` },
      { formula: `(B${r}+$B$3/2)+(C${r}+($B$3/2)*D${r})` },
      { formula: `(B${r}+$B$3/2)+(C${r}+($B$3/2)*E${r})` },
      { formula: `(B${r}+$B$3)+(C${r}+$B$3*F${r})` },
      { formula: `C${r}+($B$3/6)*(D${r}+2*E${r}+2*F${r}+G${r})` },
      { formula: `3*EXP(B${r}+$B$3)-(B${r}+$B$3)-1` },
    ]);
  }

  // === Sheet 4: Mínimos Cuadrados ===
  const ws4 = wb.addWorksheet('4_Minimos_Cuadrados');
  ws4.columns = [
    { width: 16 },
    { width: 14 },
    { width: 14 },
    { width: 14 },
    { width: 14 },
    { width: 16 },
  ];
  ws4.addRow(['PUNTO 4: OBSERVATORIO DE DATOS — MÍNIMOS CUADRADOS']).font = { bold: true, size: 12 };
  ws4.addRow(['Ajuste lineal y = mx + b para los pares (1,2), (2,3), (3,5), (4,7), (5,6)']);
  ws4.addRow([]);
  ws4.addRow(['i', 'x', 'y', 'x²', 'x·y', 'y ajustada']).font = { bold: true };
  const pairs = [
    [1, 2],
    [2, 3],
    [3, 5],
    [4, 7],
    [5, 6],
  ];
  pairs.forEach(([px, py], idx) => {
    const r = 5 + idx;
    ws4.addRow([idx + 1, px, py, { formula: `B${r}^2` }, { formula: `B${r}*C${r}` }, { formula: `$B$13*B${r}+$B$14` }]);
  });
  ws4.addRow(['Sumatorias', { formula: 'SUM(B5:B9)' }, { formula: 'SUM(C5:C9)' }, { formula: 'SUM(D5:D9)' }, { formula: 'SUM(E5:E9)' }, '']).font = {
    bold: true,
  };
  ws4.addRow([]);
  ws4.addRow(['n =', { formula: 'COUNT(B5:B9)' }]);
  ws4.addRow(['Pendiente m =', { formula: '(B12*E10-B10*C10)/(B12*D10-B10^2)' }]);
  ws4.addRow(['Ordenada b =', { formula: '(C10-B13*B10)/B12' }]);
  ws4.addRow(['R² =', { formula: 'RSQ(C5:C9,B5:B9)' }]);

  const buffer = await wb.xlsx.writeBuffer();
  const safeCode = student.institutionalCode.replace(/[^a-zA-Z0-9_-]/g, '');
  triggerDownload(buffer as ArrayBuffer, `NumericaCity_Plantilla_${safeCode}.xlsx`);
}

export async function inspectUploadedExcel(file: File): Promise<{ summary: string }> {
  const wb = new ExcelJS.Workbook();
  const buf = await file.arrayBuffer();
  await wb.xlsx.load(buf);

  const sheetNames: string[] = [];
  let formulaCount = 0;

  wb.eachSheet((sheet) => {
    sheetNames.push(sheet.name);
    sheet.eachRow((row) => {
      row.eachCell((cell) => {
        const val = cell.value as unknown;
        if (val && typeof val === 'object' && 'formula' in val) {
          formulaCount++;
        }
      });
    });
  });

  return {
    summary: `${sheetNames.length} pestaña(s) (${sheetNames.join(', ')}) · ${formulaCount} fórmula(s) editables detectadas`,
  };
}

export async function downloadTeacherGradesExcel(rows: TeacherStudentRow[]) {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Panel Docente Numérica City';
  wb.created = new Date();

  const ws = wb.addWorksheet('Calificaciones_ACA_Final');
  const origin = typeof window !== 'undefined' ? window.location.origin : '';

  const header = [
    'ID / Código Institucional',
    'Nombre Completo',
    'Correo',
    'Grupo',
    'Integrantes del Grupo',
    'Puntos Completados',
    'Estado P1',
    'Estado P2',
    'Estado P3',
    'Estado P4',
    'Pantallazos GeoGebra (0-4)',
    'Evidencias Excel (0-4)',
    'Referencias GeoGebra y Excel',
    'Trabajo Grupal 10% (0.50)',
    'Entrega 4 Puntos 20% (1.00)',
    'Uso GeoGebra 15% (0.75)',
    'Uso Excel 15% (0.75)',
    'Procedimiento 20% (1.00)',
    'Precisión 20% (1.00)',
    'Nota Final (1.0 - 5.0)',
  ];

  const headerRow = ws.addRow(header);
  headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  headerRow.eachCell((cell) => {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };
  });

  rows.forEach((row, idx) => {
    const rNum = idx + 2;
    const subMap = new Map(row.submissions.map((s) => [s.checkpointId, s]));
    const stateLabel = (cpId: 1 | 2 | 3 | 4) => {
      const s = subMap.get(cpId);
      if (!s) return 'Pendiente';
      return s.isValidated ? 'Completado' : `Parcial (${s.validationScore}%)`;
    };

    const evidenceLinks = row.submissions
      .map((s) => {
        const parts: string[] = [];
        if (s.geogebraImageRef) parts.push(`P${s.checkpointId} GeoGebra: ${origin}${s.geogebraImageRef}`);
        if (s.excelFileRef) parts.push(`P${s.checkpointId} Excel: ${origin}${s.excelFileRef}`);
        return parts.join(' | ');
      })
      .filter(Boolean)
      .join(' ; ');

    ws.addRow([
      row.student.institutionalCode,
      row.student.fullName,
      row.student.email,
      row.student.groupCode,
      `${row.teamMembersCount} (${row.teamMembersNames.join(', ')})`,
      `${row.completedCount}/4`,
      stateLabel(1),
      stateLabel(2),
      stateLabel(3),
      stateLabel(4),
      row.geogebraCount,
      row.excelCount,
      evidenceLinks || 'Sin archivos adjuntos',
      row.rubric.grupal,
      row.rubric.entrega,
      row.rubric.geogebra,
      row.rubric.excel,
      row.rubric.procedimiento,
      row.rubric.precision,
      { formula: `MAX(1, ROUND(SUM(N${rNum}:S${rNum}), 2))` },
    ]);
  });

  const widths = [20, 26, 28, 12, 36, 16, 14, 14, 14, 14, 18, 16, 48, 16, 16, 16, 16, 16, 16, 18];
  ws.columns = widths.map((width) => ({ width }));

  const buffer = await wb.xlsx.writeBuffer();
  triggerDownload(buffer as ArrayBuffer, `Reporte_Calificaciones_NumericaCity_${new Date().toISOString().slice(0, 10)}.xlsx`);
}
