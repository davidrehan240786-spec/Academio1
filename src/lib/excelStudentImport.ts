import * as XLSX from 'xlsx';
import {
  isValidUsn,
  normalizeDepartment,
  normalizeSemester,
  resolveClassroomForImport,
} from '../constants/departments';
import { validateStrongPassword } from './supabase/auth';
import type { ClassSection, Student, UserAccount } from '../types/academic';

export const EXCEL_TEMPLATE_COLUMNS = [
  'full_name',
  'usn',
  'email',
  'department',
  'semester',
  'section',
  'temporary_password',
] as const;

export interface ParsedStudentImportRow {
  rowNumber: number;
  fullName: string;
  usn: string;
  email: string;
  rawDepartment: string;
  canonicalDepartment: string | null;
  rawSemester: string;
  semester: number | null;
  rawSection: string;
  classroomId: string | null;
  classroomName: string | null;
  temporaryPassword: string;
  willAutoGeneratePassword: boolean;
  errors: string[];
  hasUnknownDepartment: boolean;
  hasMissingClassroom: boolean;
  isDuplicate: boolean;
  isValid: boolean;
}

export interface StudentImportValidationContext {
  classes: ClassSection[];
  existingStudents: Student[];
  existingUsers: UserAccount[];
  configuredDepartments?: string[] | null;
  lockedClassroom?: ClassSection | null;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isSupportedExcelFilename(filename: string): boolean {
  const lower = (filename || '').trim().toLowerCase();
  return lower.endsWith('.xlsx') || lower.endsWith('.xls');
}

function normalizeHeaderKey(header: unknown): string {
  return String(header ?? '')
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_')
    .replace(/[^a-z0-9_]/g, '')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '');
}

function mapHeaderToCanonicalField(
  normalizedHeader: string
): (typeof EXCEL_TEMPLATE_COLUMNS)[number] | null {
  switch (normalizedHeader) {
    case 'full_name':
    case 'fullname':
    case 'name':
    case 'student_name':
      return 'full_name';
    case 'usn':
    case 'university_seat_number':
    case 'roll_no':
    case 'roll_number':
      return 'usn';
    case 'email':
    case 'email_id':
    case 'email_address':
      return 'email';
    case 'department':
    case 'dept':
    case 'branch':
      return 'department';
    case 'semester':
    case 'sem':
      return 'semester';
    case 'section':
    case 'sec':
    case 'classroom':
    case 'class':
      return 'section';
    case 'temporary_password':
    case 'temp_password':
    case 'password':
      return 'temporary_password';
    default:
      return null;
  }
}

export async function parseExcelStudentFile(
  file: File,
  context: StudentImportValidationContext
): Promise<{ rows: ParsedStudentImportRow[]; headerError?: string }> {
  if (!isSupportedExcelFilename(file.name)) {
    return {
      rows: [],
      headerError:
        'Unsupported file format. Only Excel files (.xlsx or .xls) are accepted; CSV files are not supported.',
    };
  }

  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array' });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) {
    return { rows: [], headerError: 'The uploaded Excel workbook contains no sheets.' };
  }

  const sheet = workbook.Sheets[firstSheetName];
  const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    defval: '',
    blankrows: false,
  });

  if (matrix.length === 0) {
    return { rows: [], headerError: 'The uploaded Excel sheet is empty.' };
  }

  const rawHeaders = (matrix[0] || []) as unknown[];
  const columnMap = new Map<number, (typeof EXCEL_TEMPLATE_COLUMNS)[number]>();
  rawHeaders.forEach((h, idx) => {
    const mapped = mapHeaderToCanonicalField(normalizeHeaderKey(h));
    if (mapped && !Array.from(columnMap.values()).includes(mapped)) {
      columnMap.set(idx, mapped);
    }
  });

  const requiredCols: (typeof EXCEL_TEMPLATE_COLUMNS)[number][] = [
    'full_name',
    'usn',
    'email',
    'department',
    'semester',
    'section',
  ];
  const presentCols = new Set(columnMap.values());
  const missingCols = requiredCols.filter((col) => !presentCols.has(col));
  if (missingCols.length > 0) {
    return {
      rows: [],
      headerError: `Missing required Excel column(s): ${missingCols.join(', ')}. Expected: ${EXCEL_TEMPLATE_COLUMNS.join(', ')}.`,
    };
  }

  const initialRows: ParsedStudentImportRow[] = [];
  for (let r = 1; r < matrix.length; r++) {
    const rawRow = (matrix[r] || []) as unknown[];
    const hasAnyValue = rawRow.some((cell) => String(cell ?? '').trim() !== '');
    if (!hasAnyValue) continue;

    const record: Record<(typeof EXCEL_TEMPLATE_COLUMNS)[number], string> = {
      full_name: '',
      usn: '',
      email: '',
      department: '',
      semester: '',
      section: '',
      temporary_password: '',
    };

    columnMap.forEach((field, colIdx) => {
      record[field] = String(rawRow[colIdx] ?? '').trim();
    });

    const deptRes = normalizeDepartment(record.department, context.configuredDepartments);
    const sem = normalizeSemester(record.semester);

    initialRows.push({
      rowNumber: r + 1,
      fullName: record.full_name,
      usn: record.usn.toUpperCase(),
      email: record.email.trim(),
      rawDepartment: record.department,
      canonicalDepartment: deptRes.canonical,
      rawSemester: record.semester,
      semester: sem,
      rawSection: record.section,
      classroomId: null,
      classroomName: null,
      temporaryPassword: record.temporary_password,
      willAutoGeneratePassword: record.temporary_password.trim() === '',
      errors: [],
      hasUnknownDepartment: false,
      hasMissingClassroom: false,
      isDuplicate: false,
      isValid: false,
    });
  }

  return { rows: revalidateStudentImportRows(initialRows, context) };
}

export function revalidateStudentImportRows(
  rows: ParsedStudentImportRow[],
  context: StudentImportValidationContext
): ParsedStudentImportRow[] {
  const existingUsns = new Set<string>();
  const existingEmails = new Set<string>();

  context.existingStudents.forEach((s) => {
    if (s.usn) existingUsns.add(s.usn.trim().toUpperCase());
    if (s.email) existingEmails.add(s.email.trim().toLowerCase());
  });
  context.existingUsers.forEach((u) => {
    if (u.role === 'student' && u.identifier) existingUsns.add(u.identifier.trim().toUpperCase());
    if (u.email) existingEmails.add(u.email.trim().toLowerCase());
  });

  const seenUsns = new Set<string>();
  const seenEmails = new Set<string>();

  return rows.map((row) => {
    const errors: string[] = [];
    const cleanName = row.fullName.trim();
    const cleanUsn = row.usn.trim().toUpperCase();
    const cleanEmail = row.email.trim();
    const cleanEmailLower = cleanEmail.toLowerCase();

    if (!cleanName || cleanName.length < 2) {
      errors.push('Full name is required (min 2 characters)');
    }
    if (!cleanUsn || !isValidUsn(cleanUsn)) {
      errors.push('USN must be 3–25 uppercase alphanumeric characters');
    }
    if (!cleanEmail || !EMAIL_REGEX.test(cleanEmail)) {
      errors.push('Valid email address is required');
    }

    let isDuplicate = false;
    if (cleanUsn) {
      if (seenUsns.has(cleanUsn)) {
        errors.push(`Duplicate USN "${cleanUsn}" in Excel file`);
        isDuplicate = true;
      } else if (existingUsns.has(cleanUsn)) {
        errors.push(`Account with USN "${cleanUsn}" already exists`);
        isDuplicate = true;
      }
      seenUsns.add(cleanUsn);
    }

    if (cleanEmailLower) {
      if (seenEmails.has(cleanEmailLower)) {
        errors.push(`Duplicate email "${cleanEmail}" in Excel file`);
        isDuplicate = true;
      } else if (existingEmails.has(cleanEmailLower)) {
        errors.push(`Account with email "${cleanEmail}" already exists`);
        isDuplicate = true;
      }
      seenEmails.add(cleanEmailLower);
    }

    let canonicalDept = row.canonicalDepartment;
    if (!canonicalDept && row.rawDepartment) {
      canonicalDept = normalizeDepartment(row.rawDepartment, context.configuredDepartments).canonical;
    }
    const hasUnknownDepartment = !canonicalDept;
    if (hasUnknownDepartment) {
      errors.push(
        row.rawDepartment
          ? `Unknown department "${row.rawDepartment}" — select canonical department`
          : 'Department is required'
      );
    }

    const semester = row.semester ?? normalizeSemester(row.rawSemester);
    if (!semester) {
      errors.push(
        row.rawSemester
          ? `Invalid semester "${row.rawSemester}" (must be 1–12)`
          : 'Semester is required'
      );
    }

    let classroomId = row.classroomId;
    let classroomName = row.classroomName;
    let hasMissingClassroom = false;

    if (context.lockedClassroom) {
      const target = context.lockedClassroom;
      if (classroomId && classroomId !== target.id) {
        hasMissingClassroom = true;
        errors.push(`Class Teachers can only import into ${target.name}`);
      } else {
        const resolved = resolveClassroomForImport(
          [target],
          canonicalDept,
          semester,
          row.rawSection || target.section
        );
        if (!resolved.classroom) {
          hasMissingClassroom = true;
          errors.push(resolved.error || `Row must match assigned classroom ${target.name}`);
          classroomId = null;
          classroomName = null;
        } else {
          classroomId = resolved.classroom.id;
          classroomName = resolved.classroom.name;
        }
      }
    } else if (classroomId) {
      const matchedExplicit = context.classes.find((c) => c.id === classroomId);
      if (matchedExplicit) {
        classroomName = matchedExplicit.name;
      } else {
        classroomId = null;
        classroomName = null;
      }
    }

    if (!context.lockedClassroom && !classroomId) {
      const resolved = resolveClassroomForImport(
        context.classes,
        canonicalDept,
        semester,
        row.rawSection
      );
      if (resolved.classroom) {
        classroomId = resolved.classroom.id;
        classroomName = resolved.classroom.name;
      } else {
        hasMissingClassroom = true;
        errors.push(resolved.error || 'Could not match classroom');
      }
    }

    const pw = row.temporaryPassword.trim();
    const willAutoGeneratePassword = pw === '';
    if (!willAutoGeneratePassword) {
      const pwErr = validateStrongPassword(pw);
      if (pwErr) {
        errors.push(pwErr);
      }
    }

    return {
      ...row,
      fullName: cleanName,
      usn: cleanUsn,
      email: cleanEmail,
      canonicalDepartment: canonicalDept,
      semester,
      classroomId,
      classroomName,
      willAutoGeneratePassword,
      errors,
      hasUnknownDepartment,
      hasMissingClassroom,
      isDuplicate,
      isValid: errors.length === 0,
    };
  });
}

export function downloadStudentImportTemplate(sampleDepartment = 'Computer Science & Engineering (CSE)'): void {
  const sampleRows = [
    {
      full_name: 'Aarav Patel',
      usn: '2JH22CS101',
      email: 'aarav.patel@academio.edu',
      department: 'CSE',
      semester: 5,
      section: 'A',
      temporary_password: '',
    },
    {
      full_name: 'Diya Rao',
      usn: '2JH22CS102',
      email: 'diya.rao@academio.edu',
      department: sampleDepartment,
      semester: 5,
      section: 'A',
      temporary_password: '',
    },
  ];
  const worksheet = XLSX.utils.json_to_sheet(sampleRows, {
    header: [...EXCEL_TEMPLATE_COLUMNS],
  });
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Students');
  XLSX.writeFile(workbook, 'academio_student_import_template.xlsx');
}

export interface FailedImportRowReport {
  rowNumber: number;
  fullName: string;
  usn: string;
  email: string;
  department: string;
  semester: string | number;
  section: string;
  reason: string;
}

export interface CreatedStudentCredential {
  fullName: string;
  usn: string;
  email: string;
  temporaryPassword: string;
  classroomName: string;
}

export function downloadCreatedCredentialsExcel(
  credentials: CreatedStudentCredential[]
): void {
  if (credentials.length === 0) return;
  const exportData = credentials.map((c) => ({
    'Student Name': c.fullName,
    USN: c.usn,
    Email: c.email,
    'Temporary Password': c.temporaryPassword,
    Classroom: c.classroomName,
  }));
  const worksheet = XLSX.utils.json_to_sheet(exportData);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Login Credentials');
  XLSX.writeFile(workbook, `academio_student_login_credentials_${Date.now()}.xlsx`);
}

export function downloadFailedImportRows(failedRows: FailedImportRowReport[]): void {
  if (failedRows.length === 0) return;
  const exportData = failedRows.map((r) => ({
    row_number: r.rowNumber,
    full_name: r.fullName,
    usn: r.usn,
    email: r.email,
    department: r.department,
    semester: r.semester,
    section: r.section,
    error_reason: r.reason,
  }));
  const worksheet = XLSX.utils.json_to_sheet(exportData);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Failed Rows');
  XLSX.writeFile(workbook, `academio_student_import_errors_${Date.now()}.xlsx`);
}
