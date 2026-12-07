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

const ALIAS_TO_CANONICAL: Record<string, string> = {
  // Computer Science & Engineering
  cse: 'Computer Science & Engineering (CSE)',
  cs: 'Computer Science & Engineering (CSE)',
  'comp sci': 'Computer Science & Engineering (CSE)',
  'computer science': 'Computer Science & Engineering (CSE)',
  'computer science engineering': 'Computer Science & Engineering (CSE)',
  'computer science and engineering': 'Computer Science & Engineering (CSE)',
  'computer science engineering cse': 'Computer Science & Engineering (CSE)',
  'computer science and engineering cse': 'Computer Science & Engineering (CSE)',
  // Information Science & Engineering
  ise: 'Information Science & Engineering (ISE)',
  is: 'Information Science & Engineering (ISE)',
  'info science': 'Information Science & Engineering (ISE)',
  'information science': 'Information Science & Engineering (ISE)',
  'information science engineering': 'Information Science & Engineering (ISE)',
  'information science and engineering': 'Information Science & Engineering (ISE)',
  'information science engineering ise': 'Information Science & Engineering (ISE)',
  'information science and engineering ise': 'Information Science & Engineering (ISE)',
  // Electronics & Communication Engineering
  ece: 'Electronics & Communication Engineering (ECE)',
  ec: 'Electronics & Communication Engineering (ECE)',
  electronics: 'Electronics & Communication Engineering (ECE)',
  'electronics communication': 'Electronics & Communication Engineering (ECE)',
  'electronics and communication': 'Electronics & Communication Engineering (ECE)',
  'electronics communication engineering': 'Electronics & Communication Engineering (ECE)',
  'electronics and communication engineering': 'Electronics & Communication Engineering (ECE)',
  'electronics and communication engineering ece': 'Electronics & Communication Engineering (ECE)',
  // Artificial Intelligence & Machine Learning
  aiml: 'Artificial Intelligence & Machine Learning (AIML)',
  'ai ml': 'Artificial Intelligence & Machine Learning (AIML)',
  'ai and ml': 'Artificial Intelligence & Machine Learning (AIML)',
  'artificial intelligence': 'Artificial Intelligence & Machine Learning (AIML)',
  'artificial intelligence machine learning': 'Artificial Intelligence & Machine Learning (AIML)',
  'artificial intelligence and machine learning': 'Artificial Intelligence & Machine Learning (AIML)',
  'artificial intelligence and machine learning aiml': 'Artificial Intelligence & Machine Learning (AIML)',
  // Electrical & Electronics Engineering
  eee: 'Electrical & Electronics Engineering (EEE)',
  ee: 'Electrical & Electronics Engineering (EEE)',
  electrical: 'Electrical & Electronics Engineering (EEE)',
  'electrical and electronics': 'Electrical & Electronics Engineering (EEE)',
  'electrical electronics engineering': 'Electrical & Electronics Engineering (EEE)',
  'electrical and electronics engineering': 'Electrical & Electronics Engineering (EEE)',
  'electrical and electronics engineering eee': 'Electrical & Electronics Engineering (EEE)',
  // Mechanical Engineering
  me: 'Mechanical Engineering (ME)',
  mech: 'Mechanical Engineering (ME)',
  mechanical: 'Mechanical Engineering (ME)',
  'mechanical engineering': 'Mechanical Engineering (ME)',
  'mechanical engineering me': 'Mechanical Engineering (ME)',
  // Civil Engineering
  ce: 'Civil Engineering (CE)',
  civil: 'Civil Engineering (CE)',
  'civil engineering': 'Civil Engineering (CE)',
  'civil engineering ce': 'Civil Engineering (CE)',
};

function cleanDepartmentKey(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[().,/_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeDepartment(
  raw: string | undefined | null,
  configuredDepartments?: string[] | null
): { canonical: string | null; isKnown: boolean } {
  const trimmed = (raw || '').trim();
  if (!trimmed) return { canonical: null, isKnown: false };

  const key = cleanDepartmentKey(trimmed);
  if (ALIAS_TO_CANONICAL[key]) {
    return { canonical: ALIAS_TO_CANONICAL[key], isKnown: true };
  }

  const upper = trimmed.toUpperCase();
  if (CODE_TO_CANONICAL[upper] && CODE_TO_CANONICAL[upper] !== 'Others') {
    return { canonical: CODE_TO_CANONICAL[upper], isKnown: true };
  }

  if (configuredDepartments && configuredDepartments.length > 0) {
    for (const dept of configuredDepartments) {
      const resolved = resolveDepartmentOption(dept);
      if (resolved && resolved !== 'Others' && cleanDepartmentKey(resolved) === key) {
        return { canonical: resolved, isKnown: true };
      }
    }
  }

  return { canonical: null, isKnown: false };
}

export function normalizeSemester(raw: unknown): number | null {
  if (typeof raw === 'number') {
    if (Number.isInteger(raw) && raw >= 1 && raw <= 12) return raw;
    return null;
  }
  const str = String(raw ?? '').trim();
  if (!str) return null;
  const match = str.match(/^(?:sem(?:ester)?\s*|s)?0*(\d{1,2})(?:st|nd|rd|th)?(?:\s*sem(?:ester)?)?$/i);
  if (!match) return null;
  const parsed = Number.parseInt(match[1], 10);
  if (Number.isInteger(parsed) && parsed >= 1 && parsed <= 12) return parsed;
  return null;
}

export function normalizeSectionCode(raw: string | undefined | null): string {
  const cleaned = (raw || '')
    .trim()
    .replace(/^(?:sec(?:tion)?\s*[-:]?\s*)/i, '')
    .trim()
    .toUpperCase();
  return cleaned;
}

export function resolveClassroomForImport<
  T extends { id: string; name: string; semester: number; section: string; department?: string | null }
>(
  classes: T[],
  canonicalDepartment: string | null,
  semester: number | null,
  rawSection: string | undefined | null
): { classroom: T | null; error?: string } {
  const sectionTrimmed = (rawSection || '').trim();
  const normalizedSec = normalizeSectionCode(sectionTrimmed);

  if (!sectionTrimmed) {
    return { classroom: null, error: 'Section or classroom name is required' };
  }
  if (!canonicalDepartment) {
    return { classroom: null, error: 'Valid canonical department required to resolve classroom' };
  }
  if (!semester) {
    return { classroom: null, error: 'Valid semester (1–12) required to resolve classroom' };
  }

  const deptSemMatches = classes.filter((c) => {
    if (Number(c.semester) !== semester) return false;
    const inferred = inferDepartmentFromClassroomName(c.name);
    if (inferred) {
      return doesDepartmentMatch(inferred, canonicalDepartment, c.name);
    }
    return doesDepartmentMatch(c.department, canonicalDepartment, c.name);
  });

  const exactMatch = deptSemMatches.find(
    (c) =>
      normalizeSectionCode(c.section) === normalizedSec ||
      c.name.trim().toLowerCase() === sectionTrimmed.toLowerCase()
  );

  if (exactMatch) {
    return { classroom: exactMatch };
  }

  // Fallback: match by exact classroom name if unique across college
  const nameMatches = classes.filter(
    (c) => c.name.trim().toLowerCase() === sectionTrimmed.toLowerCase()
  );
  if (nameMatches.length === 1 && Number(nameMatches[0].semester) === semester) {
    return { classroom: nameMatches[0] };
  }

  return {
    classroom: null,
    error: `No classroom found for ${canonicalDepartment}, Sem ${semester}, Section "${sectionTrimmed}"`,
  };
}

export function resolveDepartmentOption(value: string): string {
  const trimmed = (value || '').trim();
  if (!trimmed) return '';
  const { canonical, isKnown } = normalizeDepartment(trimmed);
  if (isKnown && canonical) return canonical;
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
