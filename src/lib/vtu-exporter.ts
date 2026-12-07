/**
 * VTU Form A Official Attendance Register Generator & Exporter
 *
 * Visvesvaraya Technological University (VTU) Form A format:
 * - Header: Institutional details, Academic Year, Semester, Section, Branch.
 * - Table: Student SI No, USN, Candidate Name, Subject-wise Attended / Total classes, Overall Attendance %, Condonation Status.
 * - Condonation Status:
 *   - >= 85%: Eligible / Standard
 *   - 75% - 84.9%: Warning / Eligible with Condonation
 *   - 65% - 74.9%: Critical Shortage / Principal Condonation Required
 *   - < 65%: Detained / Not Eligible
 *
 * Supports:
 * - HTML-based Print / PDF generation with institutional layout
 * - CSV / Excel-compatible spreadsheet generation
 */

export interface VTUFormAStudentRow {
  slNo: number;
  usn: string;
  name: string;
  subjectAttendance: Record<string, { attended: number; total: number; percentage: number }>;
  totalAttended: number;
  totalConducted: number;
  overallPercentage: number;
  status: 'Eligible' | 'Eligible (Condonation)' | 'Critical Shortage' | 'Detained (Ineligible)';
}

export interface VTUFormAData {
  collegeName: string;
  collegeCode?: string;
  departmentName: string;
  className: string;
  semester: string | number;
  section: string;
  academicYear: string;
  generatedDate: string;
  subjects: { code: string; name: string }[];
  rows: VTUFormAStudentRow[];
}

/**
 * Determine VTU eligibility / condonation status based on overall percentage
 */
export function getVTUEligibilityStatus(
  percentage: number
): VTUFormAStudentRow['status'] {
  if (percentage >= 85) return 'Eligible';
  if (percentage >= 75) return 'Eligible (Condonation)';
  if (percentage >= 65) return 'Critical Shortage';
  return 'Detained (Ineligible)';
}

/**
 * Export VTU Form A to Excel-compatible CSV
 */
export function exportVTUFormAToExcel(data: VTUFormAData, filename?: string): void {
  const lines: string[] = [];

  // 1. Header Information
  lines.push(`"${data.collegeName.replace(/"/g, '""')}"`);
  lines.push(`"DEPARTMENT OF ${data.departmentName.toUpperCase()}"`);
  lines.push(`"CONSOLIDATED ATTENDANCE REGISTER"`);
  lines.push(`"Academic Year: ${data.academicYear}","Semester: ${data.semester}","Section: ${data.section}","Date: ${data.generatedDate}"`);
  lines.push(''); // Blank separator

  // 2. Table Column Headers
  const subHeaders = data.subjects.map(s => `"${s.code} (${s.name})"`);
  lines.push([
    '"Sl No"',
    '"University Seat No (USN)"',
    '"Student Full Name"',
    ...subHeaders,
    '"Total Attended"',
    '"Total Classes"',
    '"Overall Attendance %"',
    '"Exam Eligibility Status"'
  ].join(','));

  // 3. Table Rows
  data.rows.forEach(row => {
    const subCols = data.subjects.map(s => {
      const stat = row.subjectAttendance[s.code];
      if (!stat || stat.total === 0) return '"—"';
      return `"${stat.attended}/${stat.total} (${stat.percentage}%)"`;
    });

    lines.push([
      `"${row.slNo}"`,
      `"${row.usn}"`,
      `"${row.name.replace(/"/g, '""')}"`,
      ...subCols,
      `"${row.totalAttended}"`,
      `"${row.totalConducted}"`,
      `"${row.overallPercentage}%"`,
      `"${row.status}"`
    ].join(','));
  });

  // 4. Footer Summary
  lines.push('');
  const totalStudents = data.rows.length;
  const eligibleCount = data.rows.filter(r => r.overallPercentage >= 85).length;
  const condonationCount = data.rows.filter(r => r.overallPercentage >= 75 && r.overallPercentage < 85).length;
  const criticalCount = data.rows.filter(r => r.overallPercentage >= 65 && r.overallPercentage < 75).length;
  const detainedCount = data.rows.filter(r => r.overallPercentage < 65).length;

  lines.push(`"SUMMARY: Total Enrolled: ${totalStudents}","Standard Eligible (>=85%): ${eligibleCount}","Condonation (75-84.9%): ${condonationCount}","Critical Shortage (65-74.9%): ${criticalCount}","Detained (<65%): ${detainedCount}"`);
  lines.push('');
  lines.push('"Class Coordinator Signature: __________________","Head of Department: __________________","Principal Seal: __________________"');

  const csvContent = '\uFEFF' + lines.join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', filename || `Attendance_Register_${data.className.replace(/[^a-zA-Z0-9]/g, '_')}_${Date.now()}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * Open printable PDF layout for VTU Form A
 */
export function printVTUFormAPDF(data: VTUFormAData): void {
  const printWindow = window.open('', '_blank');
  if (!printWindow) {
    alert('Please allow popups to view and print the Consolidated Attendance Register.');
    return;
  }

  const subHeaders = data.subjects
    .map(s => `<th style="border: 1px solid #111; padding: 6px 4px; font-size: 9px; text-align: center;">${s.code}<br><span style="font-size: 8px; font-weight: normal; color: #444;">${s.name.slice(0, 16)}</span></th>`)
    .join('');

  const rowsHtml = data.rows
    .map(row => {
      const subTds = data.subjects
        .map(s => {
          const stat = row.subjectAttendance[s.code];
          if (!stat || stat.total === 0) return `<td style="border: 1px solid #ddd; padding: 5px 3px; font-size: 9px; text-align: center; color: #888;">—</td>`;
          const isShortage = stat.percentage < 75;
          return `<td style="border: 1px solid #ddd; padding: 5px 3px; font-size: 9px; text-align: center; ${isShortage ? 'font-weight: bold; color: #b91c1c;' : ''}">${stat.attended}/${stat.total}<br><span style="font-size: 8px;">(${stat.percentage}%)</span></td>`;
        })
        .join('');

      let statusColor = '#15803d'; // green
      if (row.status === 'Eligible (Condonation)') statusColor = '#b45309';
      if (row.status === 'Critical Shortage') statusColor = '#dc2626';
      if (row.status === 'Detained (Ineligible)') statusColor = '#7f1d1d';

      return `
        <tr>
          <td style="border: 1px solid #ddd; padding: 6px 4px; font-size: 10px; text-align: center;">${row.slNo}</td>
          <td style="border: 1px solid #ddd; padding: 6px 4px; font-size: 10px; font-family: monospace; font-weight: bold;">${row.usn}</td>
          <td style="border: 1px solid #ddd; padding: 6px 6px; font-size: 10px; font-weight: 600;">${row.name}</td>
          ${subTds}
          <td style="border: 1px solid #ddd; padding: 6px 4px; font-size: 10px; text-align: center; font-weight: bold;">${row.totalAttended} / ${row.totalConducted}</td>
          <td style="border: 1px solid #ddd; padding: 6px 4px; font-size: 11px; text-align: center; font-weight: 800; color: ${statusColor};">${row.overallPercentage}%</td>
          <td style="border: 1px solid #ddd; padding: 6px 4px; font-size: 9px; text-align: center; font-weight: bold; color: ${statusColor};">${row.status}</td>
        </tr>
      `;
    })
    .join('');

  const totalStudents = data.rows.length;
  const eligibleCount = data.rows.filter(r => r.overallPercentage >= 85).length;
  const condonationCount = data.rows.filter(r => r.overallPercentage >= 75 && r.overallPercentage < 85).length;
  const criticalCount = data.rows.filter(r => r.overallPercentage >= 65 && r.overallPercentage < 75).length;
  const detainedCount = data.rows.filter(r => r.overallPercentage < 65).length;

  printWindow.document.write(`
    <!DOCTYPE html>
    <html>
      <head>
        <title>Attendance Register — ${data.className}</title>
        <style>
          @page { size: A4 landscape; margin: 12mm; }
          body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; color: #111; margin: 0; padding: 10px; }
          .header { text-align: center; border-bottom: 2px solid #111; padding-bottom: 8px; margin-bottom: 12px; }
          .header h1 { font-size: 16px; margin: 0 0 4px 0; text-transform: uppercase; letter-spacing: 0.5px; }
          .header h2 { font-size: 13px; margin: 0 0 4px 0; font-weight: bold; color: #222; }
          .header h3 { font-size: 11px; margin: 0; color: #444; font-weight: 600; text-transform: uppercase; }
          .meta-bar { display: flex; justify-content: space-between; font-size: 10px; font-weight: 600; margin-bottom: 10px; }
          table { width: 100%; border-collapse: collapse; margin-bottom: 15px; }
          .summary-box { display: flex; justify-content: space-between; background: #f8fafc; border: 1px solid #cbd5e1; padding: 8px 12px; border-radius: 4px; font-size: 10px; font-weight: bold; margin-bottom: 25px; }
          .sig-row { display: flex; justify-content: space-between; padding-top: 20px; font-size: 10px; font-weight: bold; }
          @media print {
            .no-print { display: none !important; }
            body { padding: 0; }
          }
        </style>
      </head>
      <body>
        <div class="no-print" style="margin-bottom: 12px; display: flex; justify-content: flex-end; gap: 8px;">
          <button onclick="window.print()" style="background: #000; color: #fff; border: none; padding: 6px 14px; border-radius: 6px; font-weight: bold; cursor: pointer; font-size: 11px;">Print / Save as PDF</button>
          <button onclick="window.close()" style="background: #e2e8f0; color: #334155; border: none; padding: 6px 14px; border-radius: 6px; font-weight: bold; cursor: pointer; font-size: 11px;">Close Window</button>
        </div>

        <div class="header">
          <h1>${data.collegeName}</h1>
          <h2>DEPARTMENT OF ${data.departmentName.toUpperCase()}</h2>
          <h3>CONSOLIDATED SEMESTER ATTENDANCE REGISTER</h3>
        </div>

        <div class="meta-bar">
          <div><strong>Class & Section:</strong> ${data.className}</div>
          <div><strong>Academic Year:</strong> ${data.academicYear}</div>
          <div><strong>Semester:</strong> ${data.semester} | <strong>Section:</strong> ${data.section}</div>
          <div><strong>Report Generated:</strong> ${data.generatedDate}</div>
        </div>

        <table>
          <thead>
            <tr style="background-color: #f1f5f9;">
              <th style="border: 1px solid #111; padding: 6px 4px; font-size: 10px; width: 30px;">#</th>
              <th style="border: 1px solid #111; padding: 6px 4px; font-size: 10px; width: 95px;">USN</th>
              <th style="border: 1px solid #111; padding: 6px 6px; font-size: 10px; text-align: left;">Student Name</th>
              ${subHeaders}
              <th style="border: 1px solid #111; padding: 6px 4px; font-size: 10px; width: 65px;">Total Conducted</th>
              <th style="border: 1px solid #111; padding: 6px 4px; font-size: 10px; width: 55px;">Overall %</th>
              <th style="border: 1px solid #111; padding: 6px 4px; font-size: 9px; width: 85px;">Eligibility</th>
            </tr>
          </thead>
          <tbody>
            ${rowsHtml}
          </tbody>
        </table>

        <div class="summary-box">
          <div>Total Enrolled: <strong>${totalStudents}</strong></div>
          <div>Eligible (≥85%): <strong style="color: #15803d;">${eligibleCount}</strong></div>
          <div>Condonation (75–84.9%): <strong style="color: #b45309;">${condonationCount}</strong></div>
          <div>Critical (65–74.9%): <strong style="color: #dc2626;">${criticalCount}</strong></div>
          <div>Detained (&lt;65%): <strong style="color: #7f1d1d;">${detainedCount}</strong></div>
        </div>

        <div class="sig-row">
          <div>Class Coordinator Signature: _______________________</div>
          <div>Head of Department (HOD): _______________________</div>
          <div>Principal / Dean Seal: _______________________</div>
        </div>
      </body>
    </html>
  `);
  printWindow.document.close();
}

/**
 * Print individual Student Term Academic Report Card (VTU Format)
 */
export function printStudentReportCardPDF(studentData: {
  studentName: string;
  usn: string;
  collegeName: string;
  department: string;
  semester: number | string;
  section: string;
  academicYear: string;
  overallAttendance: number;
  totalAttended: number;
  totalHeld: number;
  avgIA: number;
  subjects: {
    code: string;
    name: string;
    attendancePercent: number;
    classesAttended: number;
    classesHeld: number;
    ia1Marks?: number | string;
    ia2Marks?: number | string;
    assignmentMarks?: number | string;
    totalMarks?: number | string;
    maxMarks?: number | string;
  }[];
}): void {
  const printWindow = window.open('', '_blank');
  if (!printWindow) {
    alert('Please allow popups to print your Student Academic Report Card.');
    return;
  }

  const subjectRows = studentData.subjects
    .map((s, idx) => `
      <tr>
        <td style="border: 1px solid #ddd; padding: 6px; text-align: center;">${idx + 1}</td>
        <td style="border: 1px solid #ddd; padding: 6px; font-family: monospace; font-weight: bold;">${s.code}</td>
        <td style="border: 1px solid #ddd; padding: 6px; font-weight: 600;">${s.name}</td>
        <td style="border: 1px solid #ddd; padding: 6px; text-align: center; ${s.attendancePercent < 75 ? 'color: #dc2626; font-weight: bold;' : ''}">
          ${s.classesAttended}/${s.classesHeld} (${s.attendancePercent}%)
        </td>
        <td style="border: 1px solid #ddd; padding: 6px; text-align: center;">${s.ia1Marks ?? '—'}</td>
        <td style="border: 1px solid #ddd; padding: 6px; text-align: center;">${s.ia2Marks ?? '—'}</td>
        <td style="border: 1px solid #ddd; padding: 6px; text-align: center; font-weight: bold;">
          ${s.totalMarks ?? '—'} ${s.maxMarks ? `<span style="font-size: 8px; color: #666;">/${s.maxMarks}</span>` : ''}
        </td>
        <td style="border: 1px solid #ddd; padding: 6px; text-align: center; font-weight: bold; color: ${s.attendancePercent >= 75 ? '#15803d' : '#dc2626'};">
          ${s.attendancePercent >= 75 ? 'ELIGIBLE' : 'DEBARRED'}
        </td>
      </tr>
    `)
    .join('');

  printWindow.document.write(`
    <!DOCTYPE html>
    <html>
      <head>
        <title>Student Academic Report Card - ${studentData.usn}</title>
        <style>
          @page { size: A4 portrait; margin: 15mm; }
          body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #111; margin: 0; padding: 10px; font-size: 11px; }
          .header { text-align: center; border-bottom: 2px solid #111; padding-bottom: 8px; margin-bottom: 15px; }
          .header h1 { font-size: 16px; margin: 0 0 4px 0; font-weight: 800; text-transform: uppercase; }
          .header h2 { font-size: 12px; margin: 0 0 4px 0; font-weight: 700; color: #333; }
          .header h3 { font-size: 11px; margin: 0; font-weight: 600; color: #555; }
          .student-card { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; background: #f8fafc; border: 1px solid #e2e8f0; padding: 12px; border-radius: 6px; margin-bottom: 15px; }
          table { width: 100%; border-collapse: collapse; margin-bottom: 15px; }
          th { background: #f1f5f9; border: 1px solid #333; padding: 6px; font-size: 10px; text-transform: uppercase; }
          .summary-card { display: flex; justify-content: space-between; border: 1px solid #333; padding: 10px; background: #fafafa; font-size: 11px; font-weight: bold; margin-bottom: 30px; }
          .sig-row { display: flex; justify-content: space-between; margin-top: 40px; font-size: 10px; font-weight: 600; }
        </style>
      </head>
      <body onload="window.print()">
        <div class="header">
          <h1>${studentData.collegeName}</h1>
          <h2>DEPARTMENT OF ${studentData.department.toUpperCase()}</h2>
          <h3>OFFICIAL SEMESTER GRADE & ATTENDANCE REPORT CARD</h3>
        </div>

        <div class="student-card">
          <div><strong>Student Name:</strong> ${studentData.studentName}</div>
          <div><strong>University Seat No (USN):</strong> ${studentData.usn}</div>
          <div><strong>Semester & Section:</strong> Semester ${studentData.semester} - Section ${studentData.section}</div>
          <div><strong>Academic Session:</strong> ${studentData.academicYear}</div>
        </div>

        <table>
          <thead>
            <tr>
              <th style="width: 30px;">#</th>
              <th style="width: 75px;">Subject Code</th>
              <th style="text-align: left;">Course Title</th>
              <th style="width: 100px;">Attendance</th>
              <th style="width: 60px;">IA-1</th>
              <th style="width: 60px;">IA-2</th>
              <th style="width: 70px;">Total Score</th>
              <th style="width: 80px;">Exam Status</th>
            </tr>
          </thead>
          <tbody>
            ${subjectRows}
          </tbody>
        </table>

        <div class="summary-card">
          <div>Aggregate Attendance: <span style="color: ${studentData.overallAttendance >= 75 ? '#15803d' : '#dc2626'};">${studentData.overallAttendance}% (${studentData.totalAttended}/${studentData.totalHeld})</span></div>
          <div>Continuous Assessment Average: <span>${studentData.avgIA}%</span></div>
          <div>Examination Eligibility: <span style="color: ${studentData.overallAttendance >= 75 ? '#15803d' : '#dc2626'};">${studentData.overallAttendance >= 75 ? 'ELIGIBLE' : 'CONDITIONAL / SHORTAGE'}</span></div>
        </div>

        <div class="sig-row">
          <div>Student Signature: _______________</div>
          <div>Faculty Mentor: _______________</div>
          <div>Head of Department: _______________</div>
        </div>
      </body>
    </html>
  `);
  printWindow.document.close();
}
