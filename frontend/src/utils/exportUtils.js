/**
 * Shared lazy-loaded Excel (ExcelJS) and PDF (jsPDF + autoTable) export utilities.
 * Libraries are only imported when the user triggers an export.
 */

const NOTO_FONT_STACK =
  '"Noto Sans", "Noto Sans Tamil", "Noto Sans Devanagari", "Noto Sans Telugu", "Noto Sans Kannada", "Noto Sans Malayalam", sans-serif';

const HAS_NON_ASCII = /[^\x00-\x7F]/;

/**
 * Prevent Excel formula injection for untrusted text fields.
 */
export function safeExcelText(val) {
  if (val === null || val === undefined) return '';
  const str = String(val);
  if (/^[=+\-@\t\r]/.test(str)) {
    return `'${str}`;
  }
  return str;
}

/**
 * Render text (including ₹ and Indian regional scripts) onto a crisp offscreen canvas
 * so jsPDF can embed it cleanly without font-glyph corruption.
 */
function renderTextToCanvasDataUrl(text, { fontSizePt = 9, bold = false, color = '#18202F', maxWidthMm = 60, align = 'left' } = {}) {
  const scale = 3;
  const pxPerMm = 3.7795;
  const fontSizePx = Math.round(fontSizePt * 1.333 * scale);
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  const font = `${bold ? '600 ' : '500 '}${fontSizePx}px ${NOTO_FONT_STACK}`;
  ctx.font = font;

  const str = String(text ?? '');
  const measuredPx = Math.ceil(ctx.measureText(str).width) + 8;
  const maxPx = Math.max(measuredPx, Math.round(maxWidthMm * pxPerMm * scale));
  const widthPx = Math.min(measuredPx, maxPx);
  const heightPx = Math.round(fontSizePx * 1.45);

  canvas.width = Math.max(10, widthPx);
  canvas.height = Math.max(10, heightPx);

  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textBaseline = 'middle';
  ctx.textAlign = align === 'right' ? 'right' : align === 'center' ? 'center' : 'left';
  const x = align === 'right' ? canvas.width - 2 : align === 'center' ? canvas.width / 2 : 2;
  ctx.fillText(str, x, canvas.height / 2, canvas.width - 4);

  return {
    dataUrl: canvas.toDataURL('image/png'),
    widthMm: canvas.width / (pxPerMm * scale),
    heightMm: canvas.height / (pxPerMm * scale)
  };
}

/**
 * Export tabular data to .xlsx using ExcelJS (dynamically loaded).
 */
export async function exportToExcel({
  filename,
  sheetName = 'Report',
  shopName = 'Simple Billing',
  title = 'Report',
  metaLines = [],
  columns = [],
  rows = [],
  totalsRow = null
}) {
  const ExcelJSModule = await import('exceljs');
  const ExcelJS = ExcelJSModule.default || ExcelJSModule;

  const workbook = new ExcelJS.Workbook();
  workbook.creator = safeExcelText(shopName);
  workbook.created = new Date();

  const sheet = workbook.addWorksheet(String(sheetName).slice(0, 31));

  // Title & Metadata rows
  const titleRow = sheet.addRow([safeExcelText(shopName)]);
  titleRow.font = { bold: true, size: 13, color: { argb: 'FF18202F' } };

  const subRow = sheet.addRow([safeExcelText(title)]);
  subRow.font = { bold: true, size: 11, color: { argb: 'FF2454D6' } };

  for (const line of metaLines) {
    const mRow = sheet.addRow([safeExcelText(line)]);
    mRow.font = { size: 9.5, color: { argb: 'FF5B6474' } };
  }

  sheet.addRow([]); // spacer

  // Header row (bold & frozen)
  const headerRow = sheet.addRow(columns.map((c) => safeExcelText(c.header)));
  const headerRowNumber = headerRow.number;

  headerRow.eachCell((cell) => {
    cell.font = { bold: true, size: 10, color: { argb: 'FFFFFFFF' } };
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF2454D6' }
    };
    cell.alignment = { vertical: 'middle', horizontal: 'left' };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FFE5E7EB' } },
      bottom: { style: 'thin', color: { argb: 'FFE5E7EB' } }
    };
  });
  headerRow.height = 24;

  // Freeze header row
  sheet.views = [{ state: 'frozen', ySplit: headerRowNumber }];

  // Column widths
  columns.forEach((col, idx) => {
    const sheetCol = sheet.getColumn(idx + 1);
    sheetCol.width = col.width || 16;
  });

  // Data rows
  rows.forEach((rowObj) => {
    const values = columns.map((col) => {
      const raw = typeof col.accessor === 'function' ? col.accessor(rowObj) : rowObj[col.key];
      if (col.type === 'number' || col.type === 'currency') {
        const num = Number(raw);
        return Number.isFinite(num) ? num : 0;
      }
      if (col.type === 'date') {
        if (!raw) return '';
        const d = raw instanceof Date ? raw : new Date(raw);
        return Number.isNaN(d.getTime()) ? safeExcelText(raw) : d;
      }
      return safeExcelText(raw);
    });

    const dataRow = sheet.addRow(values);
    columns.forEach((col, idx) => {
      const cell = dataRow.getCell(idx + 1);
      if (col.type === 'currency') {
        cell.numFmt = '₹#,##0.00';
        cell.alignment = { horizontal: 'right', vertical: 'middle' };
      } else if (col.type === 'number') {
        cell.alignment = { horizontal: 'right', vertical: 'middle' };
      } else if (col.type === 'date') {
        cell.numFmt = 'dd-mmm-yyyy hh:mm';
        cell.alignment = { horizontal: 'left', vertical: 'middle' };
      } else {
        cell.alignment = { horizontal: col.align || 'left', vertical: 'middle' };
      }
    });
  });

  // Totals row
  if (totalsRow) {
    const tValues = columns.map((col) => {
      const raw = totalsRow[col.key];
      if (raw === undefined || raw === null) return '';
      if (col.type === 'number' || col.type === 'currency') {
        const num = Number(raw);
        return Number.isFinite(num) ? num : 0;
      }
      return safeExcelText(raw);
    });
    const tRow = sheet.addRow(tValues);
    tRow.height = 22;
    columns.forEach((col, idx) => {
      const cell = tRow.getCell(idx + 1);
      cell.font = { bold: true, size: 10, color: { argb: 'FF18202F' } };
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FFF3F4F6' }
      };
      if (col.type === 'currency') {
        cell.numFmt = '₹#,##0.00';
        cell.alignment = { horizontal: 'right', vertical: 'middle' };
      } else if (col.type === 'number') {
        cell.alignment = { horizontal: 'right', vertical: 'middle' };
      }
    });
  }

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Export tabular data to PDF using jsPDF + jspdf-autotable (dynamically loaded).
 * Supports repeating headers, page numbers, ₹ symbol, and regional Indian scripts.
 */
export async function exportToPdf({
  filename,
  orientation = 'landscape',
  shopName = 'Simple Billing',
  title = 'Report',
  metaLines = [],
  columns = [],
  rows = [],
  totalsRow = null
}) {
  const [{ jsPDF }, autoTableModule] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable')
  ]);
  const autoTable = autoTableModule.default || autoTableModule;

  const doc = new jsPDF({ orientation, unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 12;
  const headerBottomY = 14 + 6 + metaLines.length * 4.5 + 4;

  const tableBody = rows.map((rowObj) =>
    columns.map((col) => {
      const raw = typeof col.pdfValue === 'function'
        ? col.pdfValue(rowObj)
        : typeof col.accessor === 'function'
        ? col.accessor(rowObj)
        : rowObj[col.key];
      return raw === null || raw === undefined ? '' : String(raw);
    })
  );

  if (totalsRow) {
    tableBody.push(
      columns.map((col) => {
        const raw = totalsRow[`${col.key}_pdf`] ?? totalsRow[col.key];
        return raw === null || raw === undefined ? '' : String(raw);
      })
    );
  }

  autoTable(doc, {
    startY: headerBottomY,
    margin: { top: headerBottomY, left: marginX, right: marginX, bottom: 14 },
    head: [columns.map((c) => c.header)],
    body: tableBody,
    theme: 'grid',
    styles: {
      fontSize: 8.5,
      cellPadding: 2.2,
      textColor: [24, 32, 47],
      lineColor: [229, 231, 235],
      lineWidth: 0.2,
      valign: 'middle'
    },
    headStyles: {
      fillColor: [36, 84, 214],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 8.5
    },
    columnStyles: columns.reduce((acc, col, idx) => {
      acc[idx] = {
        halign: col.type === 'currency' || col.type === 'number' ? 'right' : col.align || 'left',
        ...(col.pdfWidth ? { cellWidth: col.pdfWidth } : {})
      };
      return acc;
    }, {}),
    didParseCell: (data) => {
      if (totalsRow && data.section === 'body' && data.row.index === tableBody.length - 1) {
        data.cell.styles.fontStyle = 'bold';
        data.cell.styles.fillColor = [243, 244, 246];
      }
      const textStr = Array.isArray(data.cell.text) ? data.cell.text.join(' ') : String(data.cell.text || '');
      if (HAS_NON_ASCII.test(textStr)) {
        data.cell._canvasText = textStr;
        data.cell.text = [''];
      }
    },
    didDrawCell: (data) => {
      if (data.cell._canvasText) {
        const align = data.cell.styles.halign || 'left';
        const isBold = data.section === 'head' || data.cell.styles.fontStyle === 'bold';
        const color = data.section === 'head' ? '#FFFFFF' : '#18202F';
        const img = renderTextToCanvasDataUrl(data.cell._canvasText, {
          fontSizePt: 8.2,
          bold: isBold,
          color,
          maxWidthMm: Math.max(12, data.cell.width - 3),
          align
        });
        const drawW = Math.min(img.widthMm, data.cell.width - 2);
        const drawH = Math.min(img.heightMm, data.cell.height - 1.2);
        let drawX = data.cell.x + 1.5;
        if (align === 'right') {
          drawX = data.cell.x + data.cell.width - drawW - 1.5;
        } else if (align === 'center') {
          drawX = data.cell.x + (data.cell.width - drawW) / 2;
        }
        const drawY = data.cell.y + (data.cell.height - drawH) / 2;
        doc.addImage(img.dataUrl, 'PNG', drawX, drawY, drawW, drawH);
      }
    },
    didDrawPage: () => {
      // Repeating Header on every page
      let y = 10;
      if (HAS_NON_ASCII.test(shopName)) {
        const img = renderTextToCanvasDataUrl(shopName, { fontSizePt: 11.5, bold: true, color: '#18202F', maxWidthMm: pageWidth - marginX * 2 });
        doc.addImage(img.dataUrl, 'PNG', marginX, y - 3.5, img.widthMm, img.heightMm);
      } else {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(12);
        doc.setTextColor(24, 32, 47);
        doc.text(String(shopName), marginX, y);
      }

      y += 5.5;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.setTextColor(36, 84, 214);
      doc.text(String(title), marginX, y);

      y += 4.5;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(91, 100, 116);
      metaLines.forEach((line) => {
        if (HAS_NON_ASCII.test(line)) {
          const img = renderTextToCanvasDataUrl(line, { fontSizePt: 8, bold: false, color: '#5B6474', maxWidthMm: pageWidth - marginX * 2 });
          doc.addImage(img.dataUrl, 'PNG', marginX, y - 3, img.widthMm, img.heightMm);
        } else {
          doc.text(String(line), marginX, y);
        }
        y += 4.2;
      });
    }
  });

  // Page X of Y footer on all pages
  const totalPages = doc.internal.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(91, 100, 116);
    doc.text(`Page ${i} of ${totalPages}`, pageWidth - marginX, pageHeight - 6, { align: 'right' });
  }

  doc.save(filename.endsWith('.pdf') ? filename : `${filename}.pdf`);
}
