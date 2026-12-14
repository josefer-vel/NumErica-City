import type { CheckpointDefinition } from '../types';

export const CHECKPOINTS: CheckpointDefinition[] = [
  {
    id: 1,
    code: 'P1',
    title: 'Optimización Numérica',
    locationName: 'Planta Industrial',
    methodName: 'Criterio del Hessiano en R²',
    accentColor: '#f59e0b',
    tileX: 3,
    tileY: 3,
    problemSummary:
      'Minimizar la función de costo de producción f(x, y) = x² + y² - 8x - 6y + 15 para optimizar los recursos de la Planta Industrial.',
    formulaLatexText: 'f(x, y) = x² + y² - 8x - 6y + 15',
    activities: [
      'Determinar analíticamente el punto crítico (x, y) igualando las derivadas parciales fx = 0 y fy = 0.',
      'Clasificar el punto encontrado (mínimo o máximo) mediante el criterio de segundas derivadas y el determinante Hessiano.',
      'Calcular el valor mínimo de la función f(x, y) en el punto crítico.',
    ],
    evidenceGuide: {
      geogebra: 'Captura de GeoGebra 3D mostrando la superficie paraboloide y el punto mínimo resaltado.',
      excel: 'Archivo .xlsx con tabla de valores (x, y), evaluación de f(x, y) y gráfico de superficie.',
    },
  },
  {
    id: 2,
    code: 'P2',
    title: 'Método de Euler',
    locationName: 'Centro de Simulación',
    methodName: 'Ecuaciones Diferenciales (EDO)',
    accentColor: '#06b6d4',
    tileX: 11,
    tileY: 3,
    problemSummary:
      'Resolver el problema de valor inicial dy/dx = x - y, con condición inicial y(0) = 1, tamaño de paso h = 0.1, hasta x = 0.5.',
    formulaLatexText: 'dy/dx = x - y,  y(0) = 1,  h = 0.1,  x ∈ [0, 0.5]',
    activities: [
      'Construir la tabla iterativa completa (xi, yi) aplicando yi+1 = yi + h·(xi - yi).',
      'Calcular los valores aproximados paso a paso hasta x = 0.5.',
      'Analizar y graficar el comportamiento de la solución aproximada.',
    ],
    evidenceGuide: {
      geogebra: 'Captura de GeoGebra con los puntos discretos de Euler y la curva aproximada/exacta.',
      excel: 'Archivo .xlsx con tabla automática del método de Euler usando fórmulas editables.',
    },
  },
  {
    id: 3,
    code: 'P3',
    title: 'Runge-Kutta 4.º Orden (RK4)',
    locationName: 'Laboratorio de Precisión',
    methodName: 'Integración Numérica de Alto Orden',
    accentColor: '#10b981',
    tileX: 12,
    tileY: 11,
    problemSummary:
      'Resolver el problema de valor inicial dy/dx = x + y, con condición inicial y(0) = 2, paso h = 0.2, hasta x = 1.0.',
    formulaLatexText: 'dy/dx = x + y,  y(0) = 2,  h = 0.2,  x ∈ [0, 1.0]',
    activities: [
      'Calcular los coeficientes intermedios k1, k2, k3 y k4 en cada iteración.',
      'Construir la tabla iterativa completa desde x = 0.0 hasta x = 1.0.',
      'Comparar la precisión obtenida por RK4 frente al método de Euler con el mismo paso.',
    ],
    evidenceGuide: {
      geogebra: 'Captura gráfica en GeoGebra comparando la curva de RK4 frente a Euler.',
      excel: 'Hoja de cálculo en Excel con k1, k2, k3, k4 e iteraciones automatizadas por fórmulas.',
    },
  },
  {
    id: 4,
    code: 'P4',
    title: 'Mínimos Cuadrados',
    locationName: 'Observatorio de Datos',
    methodName: 'Regresión Lineal Simple',
    accentColor: '#f43f5e',
    tileX: 4,
    tileY: 12,
    problemSummary:
      'Ajustar una recta y = mx + b por mínimos cuadrados a los pares ordenados: (1, 2), (2, 3), (3, 5), (4, 7), (5, 6).',
    formulaLatexText: 'Datos: (1,2), (2,3), (3,5), (4,7), (5,6)  →  y = mx + b',
    activities: [
      'Determinar la ecuación de la recta de ajuste lineal y = mx + b.',
      'Calcular la pendiente (m) y la ordenada al origen (b) usando las sumatorias.',
      'Interpretar los resultados, la tendencia y la bondad del ajuste (R²).',
    ],
    evidenceGuide: {
      geogebra: 'Captura de GeoGebra mostrando los 5 puntos dispersos y la recta de ajuste lineal.',
      excel: 'Gráfico de dispersión en Excel con línea de tendencia, ecuación y R² visibles.',
    },
  },
];

export interface ValidationResult {
  isValid: boolean;
  score: number; // 0..100
  checks: { label: string; passed: boolean; expectedHint: string }[];
  summaryMessage: string;
}

function parseNum(val: string | undefined): number | null {
  if (!val) return null;
  const cleaned = val.trim().replace(',', '.');
  if (!cleaned) return null;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

function near(actual: number | null, target: number, tol: number): boolean {
  if (actual === null) return false;
  return Math.abs(actual - target) <= tol;
}

export function validateCheckpoint(
  checkpointId: 1 | 2 | 3 | 4,
  answers: Record<string, string>,
  procedureText: string
): ValidationResult {
  const checks: { label: string; passed: boolean; expectedHint: string }[] = [];
  const procLen = procedureText.trim().length;

  if (checkpointId === 1) {
    const x = parseNum(answers.x);
    const y = parseNum(answers.y);
    const fxx = parseNum(answers.fxx);
    const hessian = parseNum(answers.hessianDet);
    const fMin = parseNum(answers.fMin);
    const cls = (answers.classification || '').toLowerCase().trim();

    checks.push({
      label: 'Coordenada crítica x',
      passed: near(x, 4, 0.05),
      expectedHint: 'Igualar ∂f/∂x = 2x - 8 = 0',
    });
    checks.push({
      label: 'Coordenada crítica y',
      passed: near(y, 3, 0.05),
      expectedHint: 'Igualar ∂f/∂y = 2y - 6 = 0',
    });
    checks.push({
      label: 'Segunda derivada fxx y Determinante Hessiano (H)',
      passed: near(fxx, 2, 0.05) && near(hessian, 4, 0.05),
      expectedHint: 'Evalúa fxx·fyy - (fxy)²',
    });
    checks.push({
      label: 'Clasificación del punto crítico',
      passed: cls === 'minimo' || cls === 'mínimo',
      expectedHint: 'Si H > 0 y fxx > 0, corresponde a un mínimo',
    });
    checks.push({
      label: 'Valor mínimo f(x, y)',
      passed: near(fMin, -10, 0.05),
      expectedHint: 'Sustituye (x, y) en la función original',
    });
  } else if (checkpointId === 2) {
    // dy/dx = x - y, y(0)=1, h=0.1 -> y1=0.9, y2=0.82, y3=0.758, y4=0.7122, y5=0.68098
    const y1 = parseNum(answers.y1);
    const y2 = parseNum(answers.y2);
    const y3 = parseNum(answers.y3);
    const y4 = parseNum(answers.y4);
    const y5 = parseNum(answers.y5);

    checks.push({
      label: 'Iteración 1: y(0.1)',
      passed: near(y1, 0.9, 0.008),
      expectedHint: 'y1 = y0 + 0.1·(0 - 1)',
    });
    checks.push({
      label: 'Iteración 2: y(0.2)',
      passed: near(y2, 0.82, 0.008),
      expectedHint: 'y2 = y1 + 0.1·(0.1 - y1)',
    });
    checks.push({
      label: 'Iteración 3: y(0.3)',
      passed: near(y3, 0.758, 0.008),
      expectedHint: 'y3 = y2 + 0.1·(0.2 - y2)',
    });
    checks.push({
      label: 'Iteración 4: y(0.4)',
      passed: near(y4, 0.7122, 0.008),
      expectedHint: 'y4 = y3 + 0.1·(0.3 - y3)',
    });
    checks.push({
      label: 'Resultado final y(0.5)',
      passed: near(y5, 0.68098, 0.01),
      expectedHint: 'y5 = y4 + 0.1·(0.4 - y4)',
    });
  } else if (checkpointId === 3) {
    // dy/dx = x + y, y(0)=2, h=0.2
    // Step 1: k1=2, k2=2.3, k3=2.33, k4=2.666 -> y1=2.4642
    // y2=3.07545, y3=3.86632, y4=4.87656, y5=6.15475
    const k1 = parseNum(answers.k1);
    const k2 = parseNum(answers.k2);
    const k3 = parseNum(answers.k3);
    const k4 = parseNum(answers.k4);
    const y1 = parseNum(answers.y1);
    const y2 = parseNum(answers.y2);
    const y3 = parseNum(answers.y3);
    const y4 = parseNum(answers.y4);
    const y5 = parseNum(answers.y5);

    checks.push({
      label: 'Coeficientes iniciales k1, k2 (x=0)',
      passed: near(k1, 2.0, 0.01) && near(k2, 2.3, 0.01),
      expectedHint: 'k1 = f(0, 2); k2 = f(0.1, 2 + 0.1·k1)',
    });
    checks.push({
      label: 'Coeficientes iniciales k3, k4 (x=0)',
      passed: near(k3, 2.33, 0.01) && near(k4, 2.666, 0.015),
      expectedHint: 'k3 = f(0.1, 2 + 0.1·k2); k4 = f(0.2, 2 + 0.2·k3)',
    });
    checks.push({
      label: 'Iteraciones y(0.2) y y(0.4)',
      passed: near(y1, 2.4642, 0.015) && near(y2, 3.07545, 0.02),
      expectedHint: 'Aplica yi+1 = yi + (h/6)·(k1 + 2k2 + 2k3 + k4)',
    });
    checks.push({
      label: 'Iteraciones y(0.6) y y(0.8)',
      passed: near(y3, 3.86632, 0.025) && near(y4, 4.87656, 0.03),
      expectedHint: 'Verifica cada paso con h = 0.2',
    });
    checks.push({
      label: 'Resultado final y(1.0)',
      passed: near(y5, 6.15475, 0.04),
      expectedHint: 'Debe aproximarse muy cerca de 3e - 2 ≈ 6.1548',
    });
  } else if (checkpointId === 4) {
    // (1,2),(2,3),(3,5),(4,7),(5,6) -> m=1.2, b=1.0, R^2=0.8372
    const m = parseNum(answers.m);
    const b = parseNum(answers.b);
    const r2 = parseNum(answers.r2);
    const pred6 = parseNum(answers.pred6);

    checks.push({
      label: 'Pendiente (m)',
      passed: near(m, 1.2, 0.03),
      expectedHint: 'm = [nΣxy - ΣxΣy] / [nΣx² - (Σx)²]',
    });
    checks.push({
      label: 'Ordenada al origen (b)',
      passed: near(b, 1.0, 0.03),
      expectedHint: 'b = ȳ - m·x̄',
    });
    checks.push({
      label: 'Coeficiente de determinación (R²)',
      passed: near(r2, 0.8372, 0.03),
      expectedHint: 'R² = 1 - SSres / SStot (entre 0 y 1)',
    });
    checks.push({
      label: 'Predicción y(6) con la recta ajustada',
      passed: near(pred6, 8.2, 0.05),
      expectedHint: 'Evalúa y(6) = m·6 + b',
    });
  }

  checks.push({
    label: 'Procedimiento matemático detallado',
    passed: procLen >= 40,
    expectedHint: 'Describe el paso a paso analítico y numérico (mín. 40 caracteres)',
  });

  const passedCount = checks.filter((c) => c.passed).length;
  const score = Math.round((passedCount / checks.length) * 100);
  const isValid = passedCount === checks.length;

  const summaryMessage = isValid
    ? 'Todos los valores numéricos y el procedimiento están dentro del margen de tolerancia válido.'
    : `Validación parcial (${passedCount}/${checks.length} criterios correctos). Revisa los ítems marcados antes de finalizar.`;

  return { isValid, score, checks, summaryMessage };
}
