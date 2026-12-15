import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { CheckpointSubmission, StudentProfile, TeamMember } from '../types';
import { CHECKPOINTS } from './mathValidation';
import { getEvidenceBlob } from './evidenceAccess';

async function loadImageAsDataUrl(url: string, token: string): Promise<{ dataUrl: string; format: 'PNG' | 'JPEG'; width: number; height: number } | null> {
  try {
    const blob = await getEvidenceBlob(url, token);
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error('Failed to read image'));
      reader.readAsDataURL(blob);
    });

    const dims = await new Promise<{ width: number; height: number }>((resolve) => {
      const img = new Image();
      img.onload = () => resolve({ width: img.naturalWidth || 800, height: img.naturalHeight || 500 });
      img.onerror = () => resolve({ width: 800, height: 500 });
      img.src = dataUrl;
    });

    const format = dataUrl.includes('image/png') ? 'PNG' : 'JPEG';
    return { dataUrl, format, width: dims.width, height: dims.height };
  } catch {
    return null;
  }
}

export async function generateStudentPdfReport(
  student: StudentProfile,
  teamMembers: TeamMember[],
  submissions: CheckpointSubmission[],
  token: string
) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const completedCount = submissions.filter((s) => s.isValidated).length;

  // === PORTADA ===
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageWidth, 58, 'F');

  doc.setTextColor(52, 211, 153);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('ASIGNATURA: ANÁLISIS NUMÉRICO · ENTREGA OFICIAL CDIGITAL', 18, 20);

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(22);
  doc.text('Numérica City: Misión ACA Final', 18, 34);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(203, 213, 225);
  doc.text(`Fecha de generación: ${new Date().toLocaleDateString('es-CO')}   |   Estado de avance: ${completedCount}/4 puntos completados`, 18, 45);

  // Student card
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text('1. Datos del Jugador Responsable', 18, 72);

  autoTable(doc, {
    startY: 76,
    margin: { left: 18, right: 18 },
    theme: 'grid',
    headStyles: { fillColor: [30, 41, 59], textColor: 255, fontSize: 9 },
    bodyStyles: { fontSize: 9, textColor: [30, 41, 59] },
    head: [['Nombre Completo', 'Código Institucional', 'Correo', 'Grupo']],
    body: [[student.fullName, student.institutionalCode, student.email, student.groupCode]],
  });

  // Team members table
  const afterStudentY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 10;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text(`2. Integrantes del Equipo (${teamMembers.length} miembros · Meta: 3 a 5)`, 18, afterStudentY);

  autoTable(doc, {
    startY: afterStudentY + 4,
    margin: { left: 18, right: 18 },
    theme: 'striped',
    headStyles: { fillColor: [16, 185, 129], textColor: 255, fontSize: 9 },
    bodyStyles: { fontSize: 8.5, textColor: [30, 41, 59] },
    head: [['Integrante', 'Código', 'Avance', 'Aporte Registrado']],
    body: teamMembers.map((m) => [
      m.fullName,
      m.institutionalCode,
      `${m.completedCount}/4`,
      m.contribution || 'Participación colaborativa en resolución y validación.',
    ]),
  });

  // Rules & Cdigital reminder
  const afterTeamY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 10;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('3. Guía Resumen y Criterios de Entrega en Cdigital', 18, afterTeamY);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(51, 65, 85);
  const summaryLines = doc.splitTextToSize(
    'Este informe compila los procedimientos matemáticos, resultados numéricos validados, referencias de hojas de cálculo en Excel (.xlsx) con fórmulas editables y las capturas de verificación en GeoGebra correspondientes a los 4 puntos de control de Numérica City. Recuerda adjuntar en la plataforma Cdigital tanto este archivo PDF como el libro Excel (.xlsx) editable.',
    pageWidth - 36
  );
  doc.text(summaryLines, 18, afterTeamY + 6);

  // === DESARROLLO DE LOS 4 PUNTOS ===
  const subMap = new Map(submissions.map((s) => [s.checkpointId, s]));

  for (const cp of CHECKPOINTS) {
    doc.addPage();
    const sub = subMap.get(cp.id);

    // Header bar
    doc.setFillColor(241, 245, 249);
    doc.rect(0, 0, pageWidth, 28, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.setTextColor(15, 23, 42);
    doc.text(`Punto ${cp.id}: ${cp.locationName} — ${cp.title}`, 18, 13);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(71, 85, 105);
    const statusText = sub?.isValidated
      ? `Estado: VALIDADO (${sub.validationScore}%)`
      : sub
        ? `Estado: EN PROGRESO (${sub.validationScore}%)`
        : 'Estado: SIN RESPUESTA REGISTRADA';
    doc.text(`${cp.methodName}   ·   ${statusText}`, 18, 21);

    // Enunciado
    let cursorY = 36;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(15, 23, 42);
    doc.text('Enunciado del Problema:', 18, cursorY);
    cursorY += 5;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    const probLines = doc.splitTextToSize(`${cp.problemSummary}\nFórmula base: ${cp.formulaLatexText}`, pageWidth - 36);
    doc.text(probLines, 18, cursorY);
    cursorY += probLines.length * 4.5 + 4;

    // Numeric answers table
    const answerEntries = sub ? Object.entries(sub.answers).filter(([, v]) => v !== '') : [];
    if (answerEntries.length > 0) {
      autoTable(doc, {
        startY: cursorY,
        margin: { left: 18, right: 18 },
        theme: 'grid',
        headStyles: { fillColor: [30, 41, 59], textColor: 255, fontSize: 8.5 },
        bodyStyles: { fontSize: 8.5 },
        head: [['Parámetro / Iteración', 'Valor Ingresado']],
        body: answerEntries.map(([k, v]) => [k, v]),
      });
      cursorY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 7;
    }

    // Procedure text
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.text('Procedimiento Matemático Paso a Paso e Interpretación:', 18, cursorY);
    cursorY += 5;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    const procText = sub?.procedureText?.trim() || 'No se ingresó procedimiento escrito para este punto.';
    const procLines = doc.splitTextToSize(procText, pageWidth - 36);
    doc.text(procLines, 18, cursorY);
    cursorY += Math.min(procLines.length * 4.3, 65) + 6;

    // Excel reference
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.text(
      `Evidencia Excel (.xlsx): ${sub?.excelFilename ? `${sub.excelFilename} (${sub.excelSummary})` : 'No adjuntado'}`,
      18,
      cursorY
    );
    cursorY += 7;

    // Embedded GeoGebra screenshot
    doc.setFont('helvetica', 'bold');
    doc.text('Captura de Verificación en GeoGebra:', 18, cursorY);
    cursorY += 4;

    if (sub?.geogebraImageRef) {
      const imgData = await loadImageAsDataUrl(sub.geogebraImageRef, token);
      if (imgData) {
        const maxW = pageWidth - 36;
        const maxH = Math.max(45, pageHeight - cursorY - 16);
        const ratio = Math.min(maxW / imgData.width, maxH / imgData.height);
        const drawW = imgData.width * ratio;
        const drawH = imgData.height * ratio;
        doc.addImage(imgData.dataUrl, imgData.format, 18, cursorY, drawW, drawH);
      } else {
        doc.setFont('helvetica', 'italic');
        doc.setFontSize(9);
        doc.text(`Archivo registrado: ${sub.geogebraFilename || sub.geogebraImageRef}`, 18, cursorY + 6);
      }
    } else {
      doc.setFont('helvetica', 'italic');
      doc.setFontSize(9);
      doc.setTextColor(148, 163, 184);
      doc.text('Sin captura de GeoGebra adjunta en este punto.', 18, cursorY + 6);
    }
  }

  const safeCode = student.institutionalCode.replace(/[^a-zA-Z0-9_-]/g, '');
  doc.save(`Informe_ACA_Final_${safeCode}.pdf`);
}
