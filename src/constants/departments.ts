/**
 * Shared academic department options across all Academio roles
 * (Admin, Class Teacher, Subject Teacher, and Student).
 */
export const DEFAULT_DEPARTMENT_CODES = [
  'CSE',
  'ISE',
  'ECE',
  'AIML',
  'EEE',
  'ME',
  'CIVIL',
  'Others',
] as const;

export const DEPARTMENTS = [
  'Computer Science & Engineering (CSE)',
  'Artificial Intelligence & Machine Learning (AIML)',
  'Information Science & Engineering (ISE)',
  'Mechanical Engineering (ME)',
  'Electronics & Communication Engineering (ECE)',
  'Electrical & Electronics Engineering (EEE)',
  'Civil Engineering (CE)',
  'Others',
] as const;

export type DepartmentOption = (typeof DEPARTMENTS)[number];

export const PRESET_DEPARTMENTS: readonly string[] = DEPARTMENTS.filter(
  (dept) => dept !== 'Others'
);

const CODE_TO_CANONICAL: Record<string, string> = {
  CSE: 'Computer Science & Engineering (CSE)',
  CS: 'Computer Science & Engineering (CSE)',
  ISE: 'Information Science & Engineering (ISE)',
  ECE: 'Electronics & Communication Engineering (ECE)',
  AIML: 'Artificial Intelligence & Machine Learning (AIML)',
  EEE: 'Electrical & Electronics Engineering (EEE)',
  ME: 'Mechanical Engineering (ME)',
  MECH: 'Mechanical Engineering (ME)',
  CE: 'Civil Engineering (CE)',
  CIVIL: 'Civil Engineering (CE)',
  OTHERS: 'Others',
};

export function resolveDepartmentOption(value: string): string {
  const trimmed = (value || '').trim();
  if (!trimmed) return '';
  const upper = trimmed.toUpperCase();
  return CODE_TO_CANONICAL[upper] || trimmed;
}

export function buildDepartmentDropdownOptions(configuredDepartments?: string[] | null): string[] {
  const source =
    configuredDepartments && configuredDepartments.length > 0
      ? configuredDepartments
      : [...DEFAULT_DEPARTMENT_CODES];
  const seen = new Set<string>();
  const result: string[] = [];

  for (const raw of source) {
    const resolved = resolveDepartmentOption(raw);
    if (!resolved || resolved === 'Others') continue;
    if (!seen.has(resolved)) {
      seen.add(resolved);
      result.push(resolved);
    }
  }

  result.push('Others');
  return result;
}

export function isPresetDepartment(value?: string | null): boolean {
  if (!value) return false;
  return PRESET_DEPARTMENTS.includes(value.trim());
}

/**
 * Build deduplicated department filter options combining the preset
 * departments with any custom department names present in live records
 * (never showing literal "Others").
 */
export function getDepartmentFilterOptions(existingValues: (string | undefined | null)[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];

  for (const preset of PRESET_DEPARTMENTS) {
    seen.add(preset);
    result.push(preset);
  }

  for (const raw of existingValues) {
    const cleaned = (raw || '').trim();
    if (!cleaned || cleaned === 'Others' || cleaned === 'Department Unassigned') continue;
    if (!seen.has(cleaned)) {
      seen.add(cleaned);
      result.push(cleaned);
    }
  }

  return result;
}

export const USN_REGEX = /^[0-9A-Z]{3,25}$/;

export function isValidUsn(usn: string): boolean {
  return USN_REGEX.test(usn.trim().toUpperCase());
}

function splitDepartmentNameAndCode(raw: string): { base: string; code: string | null } {
  const normalized = raw.trim().toLowerCase();
  const match = normalized.match(/^(.*?)\s*\(([^)]+)\)\s*$/);
  if (match) {
    return { base: match[1].trim(), code: match[2].trim() };
  }
  return { base: normalized, code: null };
}

export function doesDepartmentMatch(
  classDepartment: string | undefined | null,
  selectedDepartment: string | undefined | null,
  className?: string | null
): boolean {
  const selected = (selectedDepartment || '').trim().toLowerCase();
  if (!selected) return false;

  const { base: selectedBase, code: selectedCode } = splitDepartmentNameAndCode(selected);
  const classDept = (classDepartment || '').trim().toLowerCase();

  if (!classDept || classDept === 'department unassigned') {
    const nameLower = (className || '').toLowerCase();
    if (!nameLower) return false;
    if (selectedCode && new RegExp(`\\b${selectedCode}\\b`, 'i').test(nameLower)) return true;
    return selectedBase.length > 2 && nameLower.includes(selectedBase);
  }

  if (classDept === selected) return true;
  const { base: classBase, code: classCode } = splitDepartmentNameAndCode(classDept);

  if (classBase === selectedBase) return true;
  if (classCode && selectedCode && classCode === selectedCode) return true;
  if (selectedCode && classDept === selectedCode) return true;
  if (classCode && selected === classCode) return true;

  return false;
}

export function filterClassroomsByBranchAndSemester<
  T extends { id: string; semester: number; department?: string | null; name?: string | null }
>(classes: T[], branch: string, semester: number): T[] {
  const targetSem = Number(semester);
  if (!targetSem || !branch?.trim()) return [];
  return classes.filter(
    (c) => Number(c.semester) === targetSem && doesDepartmentMatch(c.department, branch, c.name)
  );
}

export function getDepartmentShortCode(department: string): string {
  const match = (department || '').match(/\(([^)]+)\)/);
  if (match && match[1]) {
    const cleaned = match[1].replace(/[^0-9A-Za-z]/g, '').toUpperCase();
    if (cleaned) return cleaned.slice(0, 6);
  }
  const letters = (department || '')
    .replace(/[^0-9A-Za-z]/g, '')
    .toUpperCase()
    .slice(0, 4);
  return letters || 'GEN';
}

export function inferDepartmentFromClassroomName(name?: string | null): string | null {
  const raw = (name || '').trim();
  if (!raw) return null;
  const upper = raw.toUpperCase();
  if (/\bAIML\b/.test(upper)) return 'Artificial Intelligence & Machine Learning (AIML)';
  if (/\bCSE\b/.test(upper) || /\bCS\b/.test(upper)) return 'Computer Science & Engineering (CSE)';
  if (/\bISE\b/.test(upper)) return 'Information Science & Engineering (ISE)';
  if (/\bECE\b/.test(upper)) return 'Electronics & Communication Engineering (ECE)';
  if (/\bEEE\b/.test(upper)) return 'Electrical & Electronics Engineering (EEE)';
  if (/\bMECH\b|\bME\b/.test(upper)) return 'Mechanical Engineering (ME)';
  if (/\bCIVIL\b|\bCE\b/.test(upper)) return 'Civil Engineering (CE)';
  return null;
}
