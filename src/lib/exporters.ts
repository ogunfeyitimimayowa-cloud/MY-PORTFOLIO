import { jsPDF } from 'jspdf';
import {
  Document as DocxDocument,
  HeadingLevel,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';
import type { GeneratedReport } from '@/src/types/documind';

function sanitizeCsvCell(value: unknown): string {
  const str = String(value ?? '');
  // Guard against spreadsheet formula injection
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportCsv(filename: string, headers: string[], rows: Array<Array<unknown>>): void {
  const lines = [
    headers.map(sanitizeCsvCell).join(','),
    ...rows.map((row) => row.map(sanitizeCsvCell).join(',')),
  ];
  const blob = new Blob([lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  triggerDownload(blob, filename.endsWith('.csv') ? filename : `${filename}.csv`);
}

export function exportReportToCsv(report: GeneratedReport): void {
  const headers = ['Section', 'Item / Finding', 'Owner', 'Deadline', 'Source / Page'];
  const rows: Array<Array<string>> = [
    ['Executive Summary', report.executiveSummary, '', '', report.documentNames.join('; ')],
    ...report.keyFindings.map((kf) => [
      'Key Finding',
      kf.finding,
      '',
      '',
      `${kf.fileName} (Page ${kf.pageNumber})`,
    ]),
    ...report.actionItems.map((ai) => [
      'Action Item',
      ai.task,
      ai.owner,
      ai.deadline,
      ai.source,
    ]),
    ...report.risksAndGaps.map((r) => ['Risk / Gap', r, '', '', '']),
  ];
  const safeName = report.title.replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 60);
  exportCsv(`${safeName || 'documind_report'}.csv`, headers, rows);
}

export function exportReportToPdf(report: GeneratedReport): void {
  const pdf = new jsPDF({ unit: 'pt', format: 'letter' });
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const margin = 48;
  const maxWidth = pageWidth - margin * 2;
  let y = 56;

  const ensureSpace = (needed: number) => {
    if (y + needed > pageHeight - 56) {
      pdf.addPage();
      y = 56;
    }
  };

  const writeWrapped = (text: string, fontSize: number, bold = false, color: [number, number, number] = [15, 23, 42]) => {
    pdf.setFont('helvetica', bold ? 'bold' : 'normal');
    pdf.setFontSize(fontSize);
    pdf.setTextColor(color[0], color[1], color[2]);
    const lines = pdf.splitTextToSize(text, maxWidth) as string[];
    const lineHeight = fontSize * 1.4;
    for (const line of lines) {
      ensureSpace(lineHeight);
      pdf.text(line, margin, y);
      y += lineHeight;
    }
  };

  writeWrapped('DocuMind AI — Executive Report', 10, true, [37, 99, 235]);
  y += 4;
  writeWrapped(report.title, 18, true, [15, 23, 42]);
  y += 4;
  writeWrapped(`Sources: ${report.documentNames.join(', ')}`, 9, false, [71, 85, 105]);
  y += 14;

  writeWrapped('Executive Summary', 13, true);
  y += 4;
  writeWrapped(report.executiveSummary, 10.5, false, [30, 41, 59]);
  y += 14;

  if (report.keyFindings.length > 0) {
    writeWrapped('Key Findings', 13, true);
    y += 4;
    for (const kf of report.keyFindings) {
      writeWrapped(`• ${kf.finding} [${kf.fileName}, p. ${kf.pageNumber}]`, 10, false, [30, 41, 59]);
      y += 4;
    }
    y += 10;
  }

  if (report.actionItems.length > 0) {
    writeWrapped('Action Items', 13, true);
    y += 4;
    for (const item of report.actionItems) {
      writeWrapped(
        `• ${item.task} — Owner: ${item.owner} | Deadline: ${item.deadline} (${item.source})`,
        10,
        false,
        [30, 41, 59]
      );
      y += 4;
    }
    y += 10;
  }

  if (report.risksAndGaps.length > 0) {
    writeWrapped('Risks & Information Gaps', 13, true);
    y += 4;
    for (const risk of report.risksAndGaps) {
      writeWrapped(`• ${risk}`, 10, false, [30, 41, 59]);
      y += 4;
    }
    y += 10;
  }

  if (report.citations.length > 0) {
    writeWrapped('Source Citations', 13, true);
    y += 4;
    for (const cit of report.citations) {
      writeWrapped(
        `[${cit.fileName}, Page ${cit.pageNumber}] "${cit.quote}"`,
        9.5,
        false,
        [71, 85, 105]
      );
      y += 4;
    }
  }

  const safeName = report.title.replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 60);
  pdf.save(`${safeName || 'documind_report'}.pdf`);
}

export async function exportReportToDocx(report: GeneratedReport): Promise<void> {
  const children: Array<Paragraph | Table> = [
    new Paragraph({
      text: report.title,
      heading: HeadingLevel.TITLE,
      spacing: { after: 120 },
    }),
    new Paragraph({
      children: [
        new TextRun({
          text: `Sources: ${report.documentNames.join(', ')}`,
          italics: true,
          size: 20,
          color: '475569',
        }),
      ],
      spacing: { after: 240 },
    }),
    new Paragraph({
      text: 'Executive Summary',
      heading: HeadingLevel.HEADING_1,
      spacing: { before: 160, after: 120 },
    }),
    new Paragraph({
      text: report.executiveSummary,
      spacing: { after: 200 },
    }),
  ];

  if (report.keyFindings.length > 0) {
    children.push(
      new Paragraph({
        text: 'Key Findings',
        heading: HeadingLevel.HEADING_1,
        spacing: { before: 160, after: 120 },
      })
    );
    for (const kf of report.keyFindings) {
      children.push(
        new Paragraph({
          text: `${kf.finding} (${kf.fileName}, Page ${kf.pageNumber})`,
          bullet: { level: 0 },
          spacing: { after: 80 },
        })
      );
    }
  }

  if (report.actionItems.length > 0) {
    children.push(
      new Paragraph({
        text: 'Action Items',
        heading: HeadingLevel.HEADING_1,
        spacing: { before: 200, after: 120 },
      })
    );
    children.push(
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: [
          new TableRow({
            children: ['Task', 'Owner', 'Deadline', 'Source'].map(
              (hdr) =>
                new TableCell({
                  children: [
                    new Paragraph({
                      children: [new TextRun({ text: hdr, bold: true })],
                    }),
                  ],
                })
            ),
          }),
          ...report.actionItems.map(
            (ai) =>
              new TableRow({
                children: [ai.task, ai.owner, ai.deadline, ai.source].map(
                  (cell) =>
                    new TableCell({
                      children: [new Paragraph({ text: cell })],
                    })
                ),
              })
          ),
        ],
      })
    );
  }

  if (report.risksAndGaps.length > 0) {
    children.push(
      new Paragraph({
        text: 'Risks & Gaps',
        heading: HeadingLevel.HEADING_1,
        spacing: { before: 200, after: 120 },
      })
    );
    for (const r of report.risksAndGaps) {
      children.push(
        new Paragraph({
          text: r,
          bullet: { level: 0 },
          spacing: { after: 80 },
        })
      );
    }
  }

  if (report.citations.length > 0) {
    children.push(
      new Paragraph({
        text: 'Source Citations',
        heading: HeadingLevel.HEADING_1,
        spacing: { before: 200, after: 120 },
      })
    );
    for (const cit of report.citations) {
      children.push(
        new Paragraph({
          text: `[${cit.fileName}, Page ${cit.pageNumber}] "${cit.quote}"`,
          spacing: { after: 80 },
        })
      );
    }
  }

  const doc = new DocxDocument({
    sections: [{ children }],
  });
  const blob = await Packer.toBlob(doc);
  const safeName = report.title.replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 60);
  triggerDownload(blob, `${safeName || 'documind_report'}.docx`);
}
