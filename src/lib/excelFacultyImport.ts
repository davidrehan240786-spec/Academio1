import * as XLSX from 'xlsx';
import { isValidUsn, normalizeDepartment } from '../constants/departments';
import { isSupportedExcelFilename } from './excelStudentImport';
import type { UserAccount } from '../types/academic';

export const FACULTY_EXCEL_TEMPLATE_COLUMNS = [
  'name',
  'email',
  'identifier',
  'department',
  'role',
  'phone',
] as const;

export type CanonicalFacultyRole = 'teacher' | 'class_teacher';

export interface ParsedFacultyImportRow {
  rowNumber: number;
  name: string;
  email: string;
  identifier: string;
  rawDepartment: string;
  canonicalDepartment: string | null;
  rawRole: string;
  role: CanonicalFacultyRole | null;
  phone: string;
  errors: string[];
  hasUnknownDepartment: boolean;
  hasInvalidRole: boolean;
  isDuplicate: boolean;
  isValid: boolean;
}

export interface FacultyImportValidationContext {
  existingUsers: UserAccount[];
  configuredDepartments?: string[] | null;
}

export interface FailedFacultyImportRowReport {
  rowNumber: number;
  name: string;
  email: string;
  identifier: string;
  department: string;
  role: string;
  phone: string;
  reason: string;
}

export interface CreatedFacultyCredential {
  name: string;
  identifier: string;
  email: string;
  role: CanonicalFacultyRole;
  department: string;
  temporaryPassword: string;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function normalizeHeaderKey(header: unknown): string {
  return String(header ?? '')
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_')
    .replace(/[^a-z0-9_]/g, '')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '');
}

function mapHeaderToFacultyField(
  normalizedHeader: string
): (typeof FACULTY_EXCEL_TEMPLATE_COLUMNS)[number] | null {
  switch (normalizedHeader) {
    case 'name':
    case 'full_name':
    case 'fullname':
    case 'faculty_name':
    case 'teacher_name':
      return 'name';
    case 'email':
    case 'email_id':
    case 'email_address':
      return 'email';
    case 'identifier':
    case 'faculty_id':
    case 'employee_id':
    case 'emp_id':
    case 'id':
      return 'identifier';
    case 'department':
    case 'dept':
    case 'branch':
      return 'department';
    case 'role':
    case 'designation':
      return 'role';
    case 'phone':
    case 'mobile':
    case 'phone_number':
    case 'contact':
      return 'phone';
    default:
      return null;
  }
}

export function normalizeFacultyRole(raw: string | undefined | null): CanonicalFacultyRole | null {
  const cleaned = (raw || '')
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_')
    .replace(/_+/g, '_');
  if (cleaned === 'teacher' || cleaned === 'subject_teacher') {
    return 'teacher';
  }
  if (cleaned === 'class_teacher') {
    return 'class_teacher';
  }
  return null;
}

export async function parseExcelFacultyFile(
  file: File,
  context: FacultyImportValidationContext
): Promise<{ rows: ParsedFacultyImportRow[]; headerError?: string }> {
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
  const columnMap = new Map<number, (typeof FACULTY_EXCEL_TEMPLATE_COLUMNS)[number]>();
  rawHeaders.forEach((h, idx) => {
    const mapped = mapHeaderToFacultyField(normalizeHeaderKey(h));
    if (mapped && !Array.from(columnMap.values()).includes(mapped)) {
      columnMap.set(idx, mapped);
    }
  });

  const requiredCols: (typeof FACULTY_EXCEL_TEMPLATE_COLUMNS)[number][] = [
    'name',
    'email',
    'identifier',
    'department',
    'role',
  ];
  const presentCols = new Set(columnMap.values());
  const missingCols = requiredCols.filter((col) => !presentCols.has(col));
  if (missingCols.length > 0) {
    return {
      rows: [],
      headerError: `Missing required Excel column(s): ${missingCols.join(', ')}. Expected: ${FACULTY_EXCEL_TEMPLATE_COLUMNS.join(', ')}.`,
    };
  }

  const initialRows: ParsedFacultyImportRow[] = [];
  for (let r = 1; r < matrix.length; r++) {
    const rawRow = (matrix[r] || []) as unknown[];
    const hasAnyValue = rawRow.some((cell) => String(cell ?? '').trim() !== '');
    if (!hasAnyValue) continue;

    const record: Record<(typeof FACULTY_EXCEL_TEMPLATE_COLUMNS)[number], string> = {
      name: '',
      email: '',
      identifier: '',
      department: '',
      role: '',
      phone: '',
    };

    columnMap.forEach((field, colIdx) => {
      record[field] = String(rawRow[colIdx] ?? '').trim();
    });

    const deptRes = normalizeDepartment(record.department, context.configuredDepartments);
    const role = normalizeFacultyRole(record.role);

    initialRows.push({
      rowNumber: r + 1,
      name: record.name,
      email: record.email.trim(),
      identifier: record.identifier.replace(/[-\s]+/g, '').toUpperCase(),
      rawDepartment: record.department,
      canonicalDepartment: deptRes.canonical,
      rawRole: record.role,
      role,
      phone: record.phone.trim(),
      errors: [],
      hasUnknownDepartment: false,
      hasInvalidRole: false,
      isDuplicate: false,
      isValid: false,
    });
  }

  return { rows: revalidateFacultyImportRows(initialRows, context) };
}

export function revalidateFacultyImportRows(
  rows: ParsedFacultyImportRow[],
  context: FacultyImportValidationContext
): ParsedFacultyImportRow[] {
  const existingIdentifiers = new Set<string>();
  const existingEmails = new Set<string>();

  context.existingUsers.forEach((u) => {
    if (u.identifier) existingIdentifiers.add(u.identifier.trim().toUpperCase());
    if (u.email) existingEmails.add(u.email.trim().toLowerCase());
  });

  const seenIdentifiers = new Set<string>();
  const seenEmails = new Set<string>();

  return rows.map((row) => {
    const errors: string[] = [];
    const cleanName = row.name.trim();
    const cleanEmail = row.email.trim();
    const cleanEmailLower = cleanEmail.toLowerCase();
    const cleanIdentifier = row.identifier.trim().replace(/[-\s]+/g, '').toUpperCase();
    const cleanPhone = row.phone.trim();

    if (!cleanName || cleanName.length < 2) {
      errors.push('Full name is required (min 2 characters)');
    }
    if (!cleanEmail || !EMAIL_REGEX.test(cleanEmail)) {
      errors.push('Valid email address is required');
    }
    if (!cleanIdentifier || !isValidUsn(cleanIdentifier)) {
      errors.push('Identifier must be 3–25 uppercase alphanumeric characters (no hyphens or spaces)');
    }

    let isDuplicate = false;
    if (cleanIdentifier) {
      if (seenIdentifiers.has(cleanIdentifier)) {
        errors.push(`Duplicate identifier "${cleanIdentifier}" in Excel file`);
        isDuplicate = true;
      } else if (existingIdentifiers.has(cleanIdentifier)) {
        errors.push(`Account with identifier "${cleanIdentifier}" already exists`);
        isDuplicate = true;
      }
      seenIdentifiers.add(cleanIdentifier);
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

    const resolvedRole = row.role ?? normalizeFacultyRole(row.rawRole);
    const hasInvalidRole = !resolvedRole;
    if (hasInvalidRole) {
      errors.push(
        row.rawRole
          ? `Invalid role "${row.rawRole}" (allowed: teacher, class_teacher)`
          : 'Role is required (teacher or class_teacher)'
      );
    }

    if (cleanPhone && (cleanPhone.length < 7 || cleanPhone.length > 20)) {
      errors.push('Phone number must be 7–20 characters when provided');
    }

    return {
      ...row,
      name: cleanName,
      email: cleanEmail,
      identifier: cleanIdentifier,
      canonicalDepartment: canonicalDept,
      role: resolvedRole,
      phone: cleanPhone,
      errors,
      hasUnknownDepartment,
      hasInvalidRole,
      isDuplicate,
      isValid: errors.length === 0,
    };
  });
}

export function downloadFacultyImportTemplate(
  sampleDepartment = 'Computer Science & Engineering (CSE)'
): void {
  const sampleRows = [
    {
      name: 'Dr. Sneha Reddy',
      email: 'sneha.reddy@academio.edu',
      identifier: 'FAC088',
      department: 'CSE',
      role: 'teacher',
      phone: '+91 98450 12345',
    },
    {
      name: 'Prof. Anand Joshi',
      email: 'anand.joshi@academio.edu',
      identifier: 'FAC089',
      department: sampleDepartment,
      role: 'class_teacher',
      phone: '+91 98450 23456',
    },
  ];
  const worksheet = XLSX.utils.json_to_sheet(sampleRows, {
    header: [...FACULTY_EXCEL_TEMPLATE_COLUMNS],
  });
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Faculty');
  XLSX.writeFile(workbook, 'academio_faculty_import_template.xlsx');
}

export function downloadFailedFacultyImportRows(
  failedRows: FailedFacultyImportRowReport[]
): void {
  if (failedRows.length === 0) return;
  const exportData = failedRows.map((r) => ({
    row_number: r.rowNumber,
    name: r.name,
    email: r.email,
    identifier: r.identifier,
    department: r.department,
    role: r.role,
    phone: r.phone,
    error_reason: r.reason,
  }));
  const worksheet = XLSX.utils.json_to_sheet(exportData);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Failed Rows');
  XLSX.writeFile(workbook, `academio_faculty_import_errors_${Date.now()}.xlsx`);
}

export function downloadCreatedFacultyCredentialsExcel(
  credentials: CreatedFacultyCredential[]
): void {
  if (credentials.length === 0) return;
  const exportData = credentials.map((c) => ({
    Name: c.name,
    Identifier: c.identifier,
    Email: c.email,
    Role: c.role,
    Department: c.department,
    'Temporary Password': c.temporaryPassword,
  }));
  const worksheet = XLSX.utils.json_to_sheet(exportData);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Faculty Credentials');
  XLSX.writeFile(workbook, `academio_faculty_login_credentials_${Date.now()}.xlsx`);
}
