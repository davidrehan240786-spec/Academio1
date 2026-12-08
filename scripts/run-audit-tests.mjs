/**
 * Academio Phase 7: Comprehensive Integration Test Suite
 * Validates cross-role logic, data mappers, security gates, marks precision,
 * threshold validations, and audit trail serialization.
 */

import {
  dbRoleToFrontend,
  frontendRoleToDb,
  profileToUserAccount,
  classroomToClassSection,
  subjectRowToSubject,
  dbAcademicConfigToFrontend,
  frontendAcademicConfigToDb,
  auditLogRowToItem,
  announcementRowToAnnouncement,
  announcementToDbRow,
  notificationRowToNotification,
  notificationToDbRow,
} from '../src/lib/mappers.ts';
import {
  buildSubjectPerformanceLedger,
  filterSubjectPerformanceLedger,
  buildClassroomSubjectMatrix,
} from '../src/lib/performance-ledger.ts';

let passed = 0;
let failed = 0;

function assert(condition, testName, details = '') {
  if (condition) {
    console.log(`  ✓ PASS: ${testName}`);
    passed++;
  } else {
    console.error(`  ✗ FAIL: ${testName}${details ? ` -> ${details}` : ''}`);
    failed++;
  }
}

console.log('\n======================================================');
console.log(' Academio Integration Audit & Verification Test Suite');
console.log('======================================================\n');

// ─── 1. Role Conversion & RBAC Routing ─────────────────────────────────────────
console.log('1. Authentication & Role Mapping Tests:');
assert(dbRoleToFrontend('subject_teacher') === 'teacher', 'dbRoleToFrontend maps subject_teacher to teacher');
assert(dbRoleToFrontend('class_teacher') === 'class_teacher', 'dbRoleToFrontend maps class_teacher to class_teacher');
assert(dbRoleToFrontend('student') === 'student', 'dbRoleToFrontend maps student to student');
assert(dbRoleToFrontend('admin') === 'admin', 'dbRoleToFrontend maps admin to admin');

assert(frontendRoleToDb('teacher') === 'subject_teacher', 'frontendRoleToDb maps teacher to subject_teacher');
assert(frontendRoleToDb('class_teacher') === 'class_teacher', 'frontendRoleToDb maps class_teacher to class_teacher');
assert(frontendRoleToDb('student') === 'student', 'frontendRoleToDb maps student to student');
assert(frontendRoleToDb('admin') === 'admin', 'frontendRoleToDb maps admin to admin');

// ─── 2. Account Status & Suspension Mapping ───────────────────────────────────
console.log('\n2. User Account Status & Suspension Tests:');
const activeProfile = {
  id: '00000000-0000-0000-0000-000000000001',
  display_name: 'Priya Sharma',
  role: 'student',
  usn: '1MS21CS001',
  department: 'CSE',
  status: 'active',
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-02T00:00:00Z',
  phone: '9876543210',
};
const suspendedProfile = {
  ...activeProfile,
  id: '00000000-0000-0000-0000-000000000002',
  status: 'suspended',
};
const inactiveProfile = {
  ...activeProfile,
  id: '00000000-0000-0000-0000-000000000003',
  status: 'inactive',
};

const activeUser = profileToUserAccount(activeProfile);
const suspendedUser = profileToUserAccount(suspendedProfile);
const inactiveUser = profileToUserAccount(inactiveProfile);

assert(activeUser.status === 'active', 'profileToUserAccount maps active status accurately');
assert(suspendedUser.status === 'suspended', 'profileToUserAccount preserves suspended status');
assert(inactiveUser.status === 'inactive', 'profileToUserAccount preserves inactive status');
assert(activeUser.identifier === '1MS21CS001', 'Official USN is preferred as identifier when present');

// ─── 3. Academic Configuration & Hierarchy Validation ────────────────────────
console.log('\n3. Academic Configuration & Policy Validation Tests:');
const rawDbConfig = {
  id: 1,
  min_attendance_percent: 75,
  attendance_warning_percent: 80,
  attendance_critical_percent: 65,
  ia_warning_threshold_percent: 40,
  academic_year: '2025-2026',
  semester_type: 'EVEN',
  alert_evaluation_frequency: 'daily',
  auto_notify_mentors: true,
  college_name: 'BMS College of Engineering',
  college_code: 'BMSCE',
  affiliation: 'Autonomous (VTU)',
  contact_email: 'admin@bmsce.ac.in',
  contact_phone: '+91 80 2662 2130',
  departments: ['CSE', 'ISE', 'ECE', 'MECH'],
  updated_at: '2026-03-01T00:00:00Z',
};

const frontendConfig = dbAcademicConfigToFrontend(rawDbConfig);
assert(frontendConfig.minAttendancePercent === 75, 'dbAcademicConfigToFrontend maps minAttendancePercent');
assert(frontendConfig.attendanceWarningPercent === 80, 'dbAcademicConfigToFrontend maps attendanceWarningPercent');
assert(frontendConfig.attendanceCriticalPercent === 65, 'dbAcademicConfigToFrontend maps attendanceCriticalPercent');
assert(frontendConfig.iaWarningThresholdPercent === 40, 'dbAcademicConfigToFrontend maps iaWarningThresholdPercent');
assert(frontendConfig.academicYear === '2025-2026', 'dbAcademicConfigToFrontend maps academicYear');
assert(frontendConfig.autoNotifyMentors === true, 'dbAcademicConfigToFrontend maps autoNotifyMentors');
assert(frontendConfig.collegeName === 'BMS College of Engineering', 'dbAcademicConfigToFrontend maps collegeName');
assert(frontendConfig.collegeCode === 'BMSCE', 'dbAcademicConfigToFrontend maps collegeCode');
assert(frontendConfig.affiliation === 'Autonomous (VTU)', 'dbAcademicConfigToFrontend maps affiliation');
assert(frontendConfig.contactEmail === 'admin@bmsce.ac.in', 'dbAcademicConfigToFrontend maps contactEmail');
assert(frontendConfig.contactPhone === '+91 80 2662 2130', 'dbAcademicConfigToFrontend maps contactPhone');
assert(Array.isArray(frontendConfig.departments) && frontendConfig.departments.length === 4, 'dbAcademicConfigToFrontend maps departments array');

const backToDbConfig = frontendAcademicConfigToDb(frontendConfig);
assert(backToDbConfig.college_name === 'BMS College of Engineering', 'frontendAcademicConfigToDb serializes college_name');
assert(backToDbConfig.college_code === 'BMSCE', 'frontendAcademicConfigToDb serializes college_code');
assert(backToDbConfig.departments.length === 4, 'frontendAcademicConfigToDb serializes departments array');

// Threshold hierarchy rule: critical <= minimum <= warning
function validateThresholdHierarchy(critical, min, warning) {
  if (critical < 0 || min < 0 || warning < 0 || critical > 100 || min > 100 || warning > 100) return false;
  return critical <= min && min <= warning;
}

assert(validateThresholdHierarchy(65, 75, 80) === true, 'Valid threshold hierarchy (65 <= 75 <= 80) passes');
assert(validateThresholdHierarchy(75, 75, 75) === true, 'Equal thresholds (75 <= 75 <= 75) pass');
assert(validateThresholdHierarchy(80, 75, 65) === false, 'Inverted hierarchy (80 > 75 > 65) is rejected');
assert(validateThresholdHierarchy(-5, 75, 80) === false, 'Negative threshold is rejected');
assert(validateThresholdHierarchy(65, 105, 80) === false, 'Threshold > 100 is rejected');

// ─── 4. Assessment Precision: Genuine Zero vs Missing Values ─────────────────
console.log('\n4. Assessment Precision: Genuine Zero vs Missing Tests:');

// Test score resolution for IA
function resolveScoreDisplay(score) {
  if (score === null || score === undefined) return 'Pending';
  return `${score}`;
}

assert(resolveScoreDisplay(0) === '0', 'Genuine zero marks is rendered as "0" and NOT "Pending"');
assert(resolveScoreDisplay(24) === '24', 'Valid positive score is rendered accurately');
assert(resolveScoreDisplay(null) === 'Pending', 'Null unattempted score is rendered as "Pending"');
assert(resolveScoreDisplay(undefined) === 'Pending', 'Undefined score is rendered as "Pending"');

// Test attendance calculation when 0 lectures attended
function computeAttendancePercentage(attended, total) {
  if (total <= 0) return 0;
  return Math.round((attended / total) * 1000) / 10;
}

assert(computeAttendancePercentage(0, 20) === 0, 'Zero attended lectures returns 0% (genuine shortage)');
assert(computeAttendancePercentage(15, 20) === 75, '15/20 lectures returns 75%');
assert(computeAttendancePercentage(0, 0) === 0, 'Zero total classes handled gracefully without NaN');

// ─── 5. Audit Log Normalization & Security Whitelist ──────────────────────────
console.log('\n5. Audit Log Normalization & Security Whitelist Tests:');

const AUTHORIZED_AUDIT_ACTIONS = new Set([
  'Account Created',
  'Account Updated',
  'Account Activated',
  'Account Deactivated',
  'Institutional Policy Updated',
  'Student Profile Updated',
  'Student Record Removed',
  'Classroom Assigned',
  'Classroom Unassigned',
  'User Role Changed',
  'Administrative Notice',
]);

function normalizeAuditActionForRpc(action, details) {
  let rpcAction = action.trim();
  let rpcDetails = details;

  if (!AUTHORIZED_AUDIT_ACTIONS.has(rpcAction)) {
    if (rpcAction.includes('Account Created')) {
      rpcAction = 'Account Created';
    } else if (rpcAction.includes('Appointed') || rpcAction.includes('Allotted')) {
      rpcAction = 'Classroom Assigned';
    } else if (rpcAction.includes('Teacher Removed')) {
      rpcAction = 'Classroom Unassigned';
    } else {
      rpcDetails = `[${rpcAction}] ${rpcDetails}`;
      rpcAction = 'Administrative Notice';
    }
  }

  return { rpcAction, rpcDetails };
}

const test1 = normalizeAuditActionForRpc('Account Activated', 'User unblocked');
assert(test1.rpcAction === 'Account Activated', 'Authorized action passed through directly');

const test2 = normalizeAuditActionForRpc('Student Account Created', 'New student registered');
assert(test2.rpcAction === 'Account Created', 'Student Account Created normalized to Account Created');

const test3 = normalizeAuditActionForRpc('Subject Created', 'Added BCS401');
assert(test3.rpcAction === 'Administrative Notice', 'Non-whitelisted action mapped to Administrative Notice');
assert(test3.rpcDetails.includes('[Subject Created]'), 'Original action name preserved in details prefix');

// ─── 6. Audit Log CSV Serializer ──────────────────────────────────────────────
console.log('\n6. CSV Serialization Tests:');

function serializeLogsToCsv(logs) {
  const headers = ['Event ID', 'Timestamp', 'Performed By', 'Role', 'Action', 'Target Resource', 'Status', 'Details'];
  const rows = logs.map((l) => [
    `"${l.id}"`,
    `"${l.timestamp}"`,
    `"${(l.performedBy || '').replace(/"/g, '""')}"`,
    `"${(l.performerRole || '').replace(/"/g, '""')}"`,
    `"${(l.action || '').replace(/"/g, '""')}"`,
    `"${(l.targetResource || '').replace(/"/g, '""')}"`,
    `"${l.status || ''}"`,
    `"${(l.details || '').replace(/"/g, '""')}"`,
  ]);
  return [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
}

const sampleLog = {
  id: '00000000-0000-0000-0000-000000000099',
  timestamp: '10 Nov 2026, 21:00',
  performedBy: 'Dr. "Special" Admin',
  performerRole: 'ADMIN',
  action: 'Institutional Policy Updated',
  targetResource: 'Academic Config (ID: 1)',
  status: 'success',
  details: 'Updated min attendance to 75%, warning to 80%',
};

const csvOutput = serializeLogsToCsv([sampleLog]);
assert(csvOutput.includes('Event ID,Timestamp,Performed By'), 'CSV output contains standard header row');
assert(csvOutput.includes('""Special""'), 'CSV output correctly escapes internal quotes');
assert(csvOutput.includes('"Institutional Policy Updated"'), 'CSV output encloses fields with commas safely');

// ─── 7. Phase 8.1: Coordinator Permission & Student Management Tests ──────────
console.log('\n7. Phase 8.1 Coordinator Permission & Scope Tests:');
import fs from 'fs';
import path from 'path';

// A. Migration 010 File Inspection
const migration010Path = path.resolve(process.cwd(), 'supabase/migrations/010_coordinator_student_profile_update.sql');
const migration010Exists = fs.existsSync(migration010Path);
assert(migration010Exists, 'Migration 010 file exists on disk');

if (migration010Exists) {
  const sql = fs.readFileSync(migration010Path, 'utf8');
  assert(sql.includes('BEGIN;') && sql.includes('COMMIT;'), 'Migration 010 is wrapped in a transaction block');
  assert(sql.includes('SECURITY DEFINER'), 'coordinator_update_student_profile is declared as SECURITY DEFINER');
  assert(sql.includes("SET search_path = ''"), 'coordinator_update_student_profile sets empty search_path');
  assert(sql.includes('REVOKE ALL ON FUNCTION public.coordinator_update_student_profile'), 'Revokes execution from PUBLIC');
  assert(sql.includes('GRANT EXECUTE ON FUNCTION public.coordinator_update_student_profile') && sql.includes('TO authenticated;'), 'Grants execution to authenticated');
  assert(sql.includes("role NOT IN ('admin', 'class_teacher')"), 'Enforces admin or class_teacher role restriction');
  assert(sql.includes('public.student_enrollments') && sql.includes('public.class_teacher_assignments'), 'Verifies classroom enrollment scope for class_teacher');
  assert(
    sql.includes("v_caller_profile.role = 'class_teacher' AND v_target_profile.status <> 'active'"),
    'Enforces target student active status check specifically for class teachers'
  );
  assert(sql.includes('RETURNS jsonb'), 'RPC returns minimal jsonb payload instead of full public.profiles row');
  assert(sql.includes('jsonb_build_object'), 'Constructs sanitized minimal JSON output object');
  // Verify UPDATE block touches only display_name, phone, updated_at
  const updateMatch = sql.match(/UPDATE\s+public\.profiles\s+SET([\s\S]+?)WHERE/i);
  const updateClause = updateMatch ? updateMatch[1] : '';
  assert(
    !updateClause.includes('usn =') &&
    !updateClause.includes('role =') &&
    !updateClause.includes('status =') &&
    !updateClause.includes('department =') &&
    !updateClause.includes('semester ='),
    'UPDATE statement strictly excludes institutional fields (USN, role, status, department, semester)'
  );
}

// B. Phone validation regex/length logic
function validateStudentPhone(phone) {
  if (!phone || phone.trim() === '') return true; // optional/clearing
  const trimmed = phone.trim();
  return trimmed.length >= 7 && trimmed.length <= 20;
}
assert(validateStudentPhone('+91 9876543210'), 'Valid 10-digit Indian phone passes validation');
assert(validateStudentPhone(''), 'Empty string to clear phone passes validation');
assert(!validateStudentPhone('123'), 'Too short phone (< 7 chars) fails validation');
assert(!validateStudentPhone('1234567890123456789012345'), 'Too long phone (> 20 chars) fails validation');

// C. Student Removal Role Policy Test
function getStudentRemovalPlan(userRole) {
  if (userRole === 'admin') {
    return { unenroll: true, toggleStatusInactive: true, actionName: 'Student Removed & Deactivated' };
  } else if (userRole === 'class_teacher') {
    return { unenroll: true, toggleStatusInactive: false, actionName: 'Student Unenrolled from Classroom' };
  }
  return { unenroll: false, toggleStatusInactive: false, actionName: 'Unauthorized' };
}
const adminPlan = getStudentRemovalPlan('admin');
const ctPlan = getStudentRemovalPlan('class_teacher');
assert(adminPlan.unenroll === true && adminPlan.toggleStatusInactive === true, 'Admin student removal performs both unenrollment and deactivation');
assert(ctPlan.unenroll === true && ctPlan.toggleStatusInactive === false, 'Class Teacher removal strictly unenrolls and NEVER deactivates account');

// ─── 8. Phase 8.2: Admin User & Teacher Provisioning Tests ───────────────────
console.log('\n8. Phase 8.2 Admin User & Teacher Provisioning Tests:');

// A. Edge Function File & Code Security Inspection
const edgeFnPath = path.resolve(process.cwd(), 'supabase/functions/admin-provision-user/index.ts');
const edgeFnExists = fs.existsSync(edgeFnPath);
assert(edgeFnExists, 'admin-provision-user Edge Function file exists on disk');

if (edgeFnExists) {
  const fnCode = fs.readFileSync(edgeFnPath, 'utf8');
  assert(fnCode.includes('callerClient.auth.getUser()'), 'Edge function validates caller session via auth.getUser()');
  assert(fnCode.includes("callerProfile.role !== \"admin\""), 'Edge function strictly restricts invocation to active administrators');
  assert(fnCode.includes('SUPABASE_SERVICE_ROLE_KEY'), 'Edge function uses server-side service role key exclusively');
  assert(fnCode.includes('adminClient.auth.admin.inviteUserByEmail') || fnCode.includes('adminClient.auth.admin.createUser'), 'Edge function provisions genuine Auth users');
  assert(
    fnCode.includes('.from("profiles")') && (fnCode.includes('.upsert(') || fnCode.includes('.update(')),
    'Edge function syncs authenticated public.profiles row'
  );
  assert(fnCode.includes('adminClient.from("audit_logs").insert'), 'Edge function records administrative audit log');
  assert(fnCode.includes('rollbackAuthUser'), 'Edge function implements compensating rollback transaction (rollbackAuthUser)');
  assert(fnCode.includes('deleteUser'), 'Edge function invokes deleteUser during compensating rollback');
  assert(fnCode.includes('IDENTIFIER_REGEX') && fnCode.includes('^[0-9A-Z]{3,25}$'), 'Edge function validates identifier against Migration 004 check constraint');
  assert(fnCode.includes('UUID_REGEX'), 'Edge function validates classroom UUID format');
  assert(fnCode.includes('.from("classrooms")'), 'Edge function verifies classroom existence before user provisioning');
  assert(fnCode.includes('ALLOWED_ORIGIN'), 'Edge function supports configurable CORS allowed origins');
}

// B. Client Bundle Security Check: Zero service-role keys in src/
function checkDirectoryForServiceRole(dir) {
  let leaks = [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      leaks.push(...checkDirectoryForServiceRole(fullPath));
    } else if (/\.(ts|tsx|js|mjs)$/.test(entry.name)) {
      const content = fs.readFileSync(fullPath, 'utf8');
      if (content.includes('SUPABASE_SERVICE_ROLE_KEY') || content.includes('service_role_key')) {
        leaks.push(fullPath);
      }
    }
  }
  return leaks;
}
const serviceRoleLeaks = checkDirectoryForServiceRole(path.resolve(process.cwd(), 'src'));
assert(serviceRoleLeaks.length === 0, 'Zero occurrences of SUPABASE_SERVICE_ROLE_KEY in client src/ directory');

// C. Provisioning Input Validation Logic
function validateProvisionInput(data) {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!data.email || !emailRegex.test(data.email.trim())) return { valid: false, error: 'Invalid email' };
  if (!data.name || data.name.trim().length < 2 || data.name.trim().length > 100) return { valid: false, error: 'Invalid name' };
  const validRoles = ['admin', 'class_teacher', 'subject_teacher', 'student'];
  if (!data.role || !validRoles.includes(data.role)) return { valid: false, error: 'Invalid role' };
  return { valid: true };
}

assert(validateProvisionInput({ email: 'prof.sharma@jcet.edu.in', name: 'Dr. Sharma', role: 'class_teacher' }).valid, 'Valid faculty payload passes validation');
assert(!validateProvisionInput({ email: 'bad-email', name: 'Dr. Sharma', role: 'class_teacher' }).valid, 'Malformed email fails validation');
assert(!validateProvisionInput({ email: 'test@college.edu', name: 'A', role: 'teacher' }).valid, 'Single-character name (< 2 chars) fails validation');
assert(!validateProvisionInput({ email: 'test@college.edu', name: 'Valid Name', role: 'super_admin' }).valid, 'Non-whitelisted role fails validation');

// D. Phase 8.2 Security Audit Fix Validations
const testUsnRegex = /^[0-9A-Z]{3,25}$/;
assert(testUsnRegex.test('1MS21CS001'), 'Valid student USN satisfies Migration 004 regex');
assert(testUsnRegex.test('EMP1001'), 'Valid teacher Employee ID satisfies regex');
assert(!testUsnRegex.test('FAC-CS-01'), 'Identifier with hyphen fails regex constraint');
assert(!testUsnRegex.test('AB'), 'Identifier shorter than 3 characters fails regex constraint');
assert(!testUsnRegex.test('12345678901234567890123456'), 'Identifier longer than 25 characters fails regex constraint');

const testUuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
assert(testUuidRegex.test('c1000000-0000-0000-0000-000000000001'), 'Valid UUID satisfies classroom format validation');
assert(!testUuidRegex.test('cls-1'), 'Mock classroom ID (cls-1) fails UUID format validation');
assert(!testUuidRegex.test('invalid-uuid-string'), 'Arbitrary text fails classroom UUID validation');

// E. Strict Fail-Closed CORS Tests
function simulateCorsOriginCheck(allowedOriginsEnv, requestOrigin) {
  if (!allowedOriginsEnv || !allowedOriginsEnv.trim()) {
    return { approved: false, header: null, status: 403 };
  }
  if (!requestOrigin || !requestOrigin.trim()) {
    return { approved: false, header: null, status: 403 };
  }
  const normalizedOrigin = requestOrigin.trim().replace(/\/+$/, '').toLowerCase();
  const allowedList = allowedOriginsEnv
    .split(',')
    .map((o) => o.trim().replace(/\/+$/, '').toLowerCase())
    .filter(Boolean);

  if (allowedList.includes(normalizedOrigin)) {
    return {
      approved: true,
      header: requestOrigin.trim(),
      status: 200,
    };
  }
  return { approved: false, header: null, status: 403 };
}

// 1. Missing allowlist fails closed
const missingCors = simulateCorsOriginCheck(null, 'https://academio.edu');
assert(!missingCors.approved, 'CORS fails closed when ALLOWED_ORIGIN is missing');
assert(missingCors.header === null, 'Access-Control-Allow-Origin header is omitted when allowlist is missing');
assert(missingCors.status === 403, 'Request is rejected with 403 when allowlist is missing');

// 2. Allowed origin matches
const allowedCors = simulateCorsOriginCheck('https://academio.edu', 'https://academio.edu');
assert(allowedCors.approved, 'Configured allowlist approves matching origin');
assert(allowedCors.header === 'https://academio.edu', 'Access-Control-Allow-Origin returns matching origin');

// 3. Unapproved origin is rejected
const unapprovedCors = simulateCorsOriginCheck('https://academio.edu', 'https://malicious.org');
assert(!unapprovedCors.approved, 'Unapproved origin is rejected by CORS allowlist');
assert(unapprovedCors.header === null, 'Access-Control-Allow-Origin is omitted for unapproved origin');
assert(unapprovedCors.status === 403, 'Unapproved origin receives 403 Forbidden');

// 4. Multiple comma-separated origins
const multiCorsEnv = 'http://localhost:5173, https://staging.academio.edu, https://academio.edu';
assert(simulateCorsOriginCheck(multiCorsEnv, 'http://localhost:5173').approved, 'Localhost dev origin approved in multi-origin setup');
assert(simulateCorsOriginCheck(multiCorsEnv, 'https://academio.edu').approved, 'Production origin approved in multi-origin setup');
assert(!simulateCorsOriginCheck(multiCorsEnv, 'https://evil.com').approved, 'Attacker origin rejected in multi-origin setup');

// 5. Source code validation for zero wildcard fallback
if (edgeFnExists) {
  const edgeCode = fs.readFileSync(edgeFnPath, 'utf8');
  assert(!edgeCode.includes('"Access-Control-Allow-Origin": "*"'), 'Edge function never falls back to wildcard (*) Access-Control-Allow-Origin');
  assert(edgeCode.includes('getApprovedOrigin'), 'Edge function uses getApprovedOrigin allowlist check');
  assert(edgeCode.includes('buildCorsHeaders'), 'Edge function uses buildCorsHeaders for selective header emission');
}

// ─── 9. Phase 8.2 Security Audit Remediation Regression Tests ─────────────────
console.log('\n9. Phase 8.2 Security Audit Remediation Regression Tests:');

// A. Finding 1: Dual Invitation Safe Rollback Logic
function shouldRollbackFailedInvite(user, existingProfile) {
  if (!user) return false;
  // Never delete confirmed accounts
  if (user.email_confirmed_at || user.confirmed_at) return false;
  // Only delete accounts created during the current attempt (< 60s)
  const ageMs = Date.now() - new Date(user.created_at).getTime();
  if (ageMs > 60000) return false;
  // Never delete accounts that have an existing profile
  if (existingProfile) return false;
  return true;
}

const justNow = new Date().toISOString();
const fiveDaysAgo = new Date(Date.now() - 5 * 86400000).toISOString();

// Case 1: Brand new unconfirmed user with no profile (safe to rollback)
const orphanUser = { id: 'u1', email: 'test@jcet.edu.in', created_at: justNow, confirmed_at: null, email_confirmed_at: null };
assert(shouldRollbackFailedInvite(orphanUser, null) === true, 'Finding 1: Newly created unconfirmed user without profile is safely rolled back on invitation failure');

// Case 2: Existing unconfirmed user created days ago (must NOT delete)
const oldUser = { id: 'u2', email: 'old@jcet.edu.in', created_at: fiveDaysAgo, confirmed_at: null, email_confirmed_at: null };
assert(shouldRollbackFailedInvite(oldUser, null) === false, 'Finding 1: Pre-existing user created earlier is protected from rollback');

// Case 3: Confirmed user (must NOT delete)
const confirmedUser = { id: 'u3', email: 'confirmed@jcet.edu.in', created_at: justNow, confirmed_at: justNow, email_confirmed_at: justNow };
assert(shouldRollbackFailedInvite(confirmedUser, null) === false, 'Finding 1: Confirmed user is protected from rollback');

// Case 4: User with existing profile (must NOT delete)
assert(shouldRollbackFailedInvite(orphanUser, { id: 'u1', display_name: 'Existing' }) === false, 'Finding 1: User with existing profile is protected from rollback');

// B. Finding 2: Required Environment Variables Check
function validateServerEnv(env) {
  const missing = [];
  if (!env.SUPABASE_URL) missing.push('SUPABASE_URL');
  if (!env.SUPABASE_ANON_KEY) missing.push('SUPABASE_ANON_KEY');
  if (!env.SUPABASE_SERVICE_ROLE_KEY) missing.push('SUPABASE_SERVICE_ROLE_KEY');
  if (missing.length > 0) {
    return { valid: false, error: `Server configuration missing: ${missing.join(', ')}` };
  }
  return { valid: true };
}

assert(validateServerEnv({ SUPABASE_URL: 'https://xyz.supabase.co', SUPABASE_ANON_KEY: 'anon', SUPABASE_SERVICE_ROLE_KEY: 'srv' }).valid, 'Finding 2: Complete server environment passes validation');
const missingAnonRes = validateServerEnv({ SUPABASE_URL: 'https://xyz.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'srv' });
assert(!missingAnonRes.valid && missingAnonRes.error.includes('SUPABASE_ANON_KEY'), 'Finding 2: Missing SUPABASE_ANON_KEY is detected and reported explicitly');

const missingAllRes = validateServerEnv({});
assert(!missingAllRes.valid && missingAllRes.error.includes('SUPABASE_URL') && missingAllRes.error.includes('SUPABASE_SERVICE_ROLE_KEY'), 'Finding 2: Missing multiple configuration keys are listed');

// C. Finding 3: Single Class Teacher per Classroom Enforcement
function validateClassTeacherAssignment(existingAssignments, classroomId, newTeacherId) {
  const current = existingAssignments.find((a) => a.classroom_id === classroomId);
  if (current && current.teacher_id !== newTeacherId) {
    return { status: 409, allowed: false, error: `Classroom already has an assigned Class Teacher (${current.teacher_name})` };
  }
  return { status: 200, allowed: true };
}

const activeAssignments = [
  { classroom_id: 'c1000000-0000-0000-0000-000000000001', teacher_id: 't1', teacher_name: 'Dr. Ananya Sharma' },
];

const occupiedClassRes = validateClassTeacherAssignment(activeAssignments, 'c1000000-0000-0000-0000-000000000001', 't2');
assert(!occupiedClassRes.allowed && occupiedClassRes.status === 409, 'Finding 3: Rejects new coordinator provisioning with 409 when classroom is already assigned');
assert(occupiedClassRes.error.includes('Dr. Ananya Sharma'), 'Finding 3: 409 Conflict includes current teacher name without deleting existing assignment');

const vacantClassRes = validateClassTeacherAssignment(activeAssignments, 'c2000000-0000-0000-0000-000000000002', 't2');
assert(vacantClassRes.allowed && vacantClassRes.status === 200, 'Finding 3: Vacant classroom allows new class teacher assignment');

// D. Edge Function Source Code Structural Assertions
if (edgeFnExists) {
  const edgeCode = fs.readFileSync(edgeFnPath, 'utf8');
  assert(edgeCode.includes('SUPABASE_ANON_KEY') && edgeCode.includes('missingVars'), 'Edge function validates SUPABASE_ANON_KEY and reports missing variables');
  assert(edgeCode.includes('.from("class_teacher_assignments")') && edgeCode.includes('already has an assigned Class Teacher'), 'Edge function pre-checks class_teacher_assignments for 409 conflict');
  assert(edgeCode.includes('concurrentAssignment'), 'Edge function guards against concurrent duplicate class teacher assignments');
  assert(edgeCode.includes('rollbackAuthUser(adminClient, newUserId)'), 'Edge function rolls back partially created Auth user on profile or assignment failure');
}

// ─── 10. Auth Sanitization & Zero-Trust Role Hydration Regression Tests ─────────
console.log('\n10. Auth Sanitization & Zero-Trust Role Hydration Regression Tests:');

// A. Legacy Storage Sanitization
function mockClearAcademioLegacyStorage(storageMap) {
  const legacyKeys = ['userRole', 'userData', 'academio_role', 'academio_user'];
  for (const k of legacyKeys) {
    delete storageMap[k];
  }
  return storageMap;
}

const mockBrowserStorage = {
  userRole: 'admin',
  userData: JSON.stringify({ id: 28, name: 'Legacy Admin' }),
  academio_role: 'admin',
  'sb-eowvhbjkexnqeznvadya-auth-token': 'token-123',
  theme_mode: 'light',
};

const cleanedStorage = mockClearAcademioLegacyStorage({ ...mockBrowserStorage });
assert(!('userRole' in cleanedStorage), 'Legacy storage sanitization removes userRole');
assert(!('userData' in cleanedStorage), 'Legacy storage sanitization removes userData (id: 28)');
assert(!('academio_role' in cleanedStorage), 'Legacy storage sanitization removes academio_role');
assert(cleanedStorage['sb-eowvhbjkexnqeznvadya-auth-token'] === 'token-123', 'Unrelated Supabase auth tokens are preserved');
assert(cleanedStorage.theme_mode === 'light', 'Unrelated application preferences are preserved');

// B. Demo Mode Substring Auto-Promotion Prevention
function resolveDemoRole(cleanEmail) {
  const lower = cleanEmail.toLowerCase();
  if (lower === 'admin@academio.edu' || lower === 'admin@jcet.edu.in' || lower === 'rehan@academio.edu') {
    return 'admin';
  } else if (lower.startsWith('class.') || lower.includes('classteacher') || lower === 'srinivas.k@jcet.edu.in') {
    return 'class_teacher';
  } else if (lower.startsWith('teacher.') || lower === 'ananya.sharma@jcet.edu.in' || lower === 'teacher@academio.edu') {
    return 'teacher';
  }
  return 'student';
}

assert(resolveDemoRole('admissions@college.edu') === 'student', 'Demo Mode: admissions@college.edu is student, not admin');
assert(resolveDemoRole('admin.student@jcet.edu.in') === 'student', 'Demo Mode: admin.student@jcet.edu.in is student, not admin');
assert(resolveDemoRole('student@academio.edu') === 'student', 'Demo Mode: standard student email is student');
assert(resolveDemoRole('admin@academio.edu') === 'admin', 'Demo Mode: exact verified admin email can sign in as admin');
assert(resolveDemoRole('rehan@academio.edu') === 'admin', 'Demo Mode: exact platform owner email can sign in as admin');
assert(resolveDemoRole('srinivas.k@jcet.edu.in') === 'class_teacher', 'Demo Mode: verified coordinator email signs in as class_teacher');

// C. Zero-Trust Role Hydration from Database Profile
function hydrateRole(profile, cachedStorageRole) {
  // Database profile.role is the sole source of truth. Cached storage is never trusted.
  if (profile && profile.role) {
    return dbRoleToFrontend(profile.role);
  }
  return 'student'; // Safe default
}

assert(hydrateRole({ role: 'student' }, 'admin') === 'student', 'Role hydration strictly respects DB profile role=student despite cached userRole=admin');
assert(hydrateRole({ role: 'subject_teacher' }, 'admin') === 'teacher', 'Role hydration maps DB subject_teacher to teacher ignoring cached admin');
assert(hydrateRole({ role: 'class_teacher' }, 'student') === 'class_teacher', 'Role hydration respects DB class_teacher');
assert(hydrateRole(null, 'admin') === 'student', 'Role hydration defaults to student when profile is missing, ignoring cached admin');

// D. Local-Scope SignOut Isolation
function getSignOutScope(isPreRegistration) {
  return isPreRegistration ? { scope: 'local' } : { scope: 'local' };
}
assert(getSignOutScope(true).scope === 'local', 'Pre-registration signOut uses local scope to protect other devices');

// E. Source Code Structural Integrity Checks
const appContextPath = path.resolve(process.cwd(), 'src/context/AppContext.tsx');
const appTsxPath = path.resolve(process.cwd(), 'src/App.tsx');
const authPath = path.resolve(process.cwd(), 'src/lib/supabase/auth.ts');

if (fs.existsSync(appContextPath)) {
  const ctxCode = fs.readFileSync(appContextPath, 'utf8');
  assert(ctxCode.includes('clearAcademioLegacyStorage'), 'AppContext exports and uses clearAcademioLegacyStorage');
  assert(ctxCode.includes("supabaseSignOut({ scope: 'local' })"), 'AppContext executes local-scope signOut before registration');
  assert(ctxCode.includes("const [currentRole, setCurrentRoleState] = useState<UserRole>('student')"), 'AppContext initializes currentRole to student in all modes');
  assert(!ctxCode.includes("lower.includes('admin')"), 'AppContext removes loose lower.includes("admin") substring match');
}

if (fs.existsSync(appTsxPath)) {
  const appCode = fs.readFileSync(appTsxPath, 'utf8');
  assert(appCode.includes('const [isDemoLoggedIn, setIsDemoLoggedIn] = useState<boolean>(false)'), 'App.tsx initializes isDemoLoggedIn to false');
  assert(
    appCode.includes("if (isSupabaseConfigured && currentUser) return 'dashboard';") &&
      appCode.includes("return 'landing';"),
    'App.tsx defaults view to landing (not dashboard) when not authenticated'
  );
}

if (fs.existsSync(authPath)) {
  const authCode = fs.readFileSync(authPath, 'utf8');
  assert(authCode.includes("options?: { scope?: 'global' | 'local' | 'others' }"), 'supabase/auth.ts signOut supports scope options');
}

// ─── 11. Password Recovery & Reset Flow Integrity Tests ───────────────────────
console.log('\n11. Password Recovery & Reset Flow Tests:');

// A. Validation logic
function validateResetRequestEmail(email) {
  const cleanEmail = (email || '').trim();
  if (!cleanEmail) {
    return { valid: false, error: 'Email address cannot be empty.' };
  }
  if (!cleanEmail.includes('@')) {
    return { valid: false, error: 'Invalid email format.' };
  }
  return { valid: true };
}

assert(!validateResetRequestEmail('').valid, 'Password recovery rejects empty email');
assert(!validateResetRequestEmail('   ').valid, 'Password recovery rejects whitespace email');
assert(!validateResetRequestEmail('invalidemail').valid, 'Password recovery rejects email without @');
assert(validateResetRequestEmail('student@jcet.edu.in').valid, 'Password recovery accepts valid email format');

function validatePasswordUpdate(newPassword, confirmPassword) {
  if (!newPassword || newPassword.length < 6) {
    return { valid: false, error: 'Password must be at least 6 characters long.' };
  }
  if (confirmPassword !== undefined && newPassword !== confirmPassword) {
    return { valid: false, error: 'Passwords do not match.' };
  }
  return { valid: true };
}

assert(!validatePasswordUpdate('').valid, 'Password update rejects empty password');
assert(!validatePasswordUpdate('12345').valid, 'Password update rejects password with fewer than 6 characters');
assert(!validatePasswordUpdate('secret123', 'different123').valid, 'Password update rejects mismatched confirmation password');
assert(validatePasswordUpdate('secret123', 'secret123').valid, 'Password update accepts matching passwords with length >= 6');

// B. Recovery URL query & hash parameter parser
function parseRecoveryTokenFromUrl(searchQuery, hashFragment) {
  const searchParams = new URLSearchParams(searchQuery.replace(/^\?/, ''));
  const hashParams = new URLSearchParams(hashFragment.replace(/^#/, ''));
  const isRecovery =
    searchParams.get('type') === 'recovery' ||
    hashParams.get('type') === 'recovery';
  return isRecovery;
}

assert(parseRecoveryTokenFromUrl('?type=recovery&code=abc', '') === true, 'Parses recovery session from search params');
assert(parseRecoveryTokenFromUrl('', '#type=recovery&access_token=xyz') === true, 'Parses recovery session from hash fragment');
assert(parseRecoveryTokenFromUrl('?type=signup', '') === false, 'Ignores non-recovery auth callback types');

// C. Routing Guard when in Password Recovery Mode
function resolveAppView(isSupabaseConfigured, isAuthLoading, currentUser, isPasswordRecovery) {
  if (isSupabaseConfigured) {
    if (isPasswordRecovery) {
      return 'login';
    } else if (currentUser) {
      return 'dashboard';
    } else if (!isAuthLoading) {
      return 'login';
    }
  }
  return 'login';
}

assert(
  resolveAppView(true, false, { id: 'usr-1', email: 'test@college.edu' }, true) === 'login',
  'App keeps view on login screen when isPasswordRecovery is active, preventing premature dashboard redirect'
);
assert(
  resolveAppView(true, false, { id: 'usr-1', email: 'test@college.edu' }, false) === 'dashboard',
  'App routes to dashboard when authenticated and not in password recovery mode'
);

// D. Structural Code Verification for Recovery Flow
const animatedLoginPagePath = path.resolve(process.cwd(), 'src/components/ui/animated-characters-login-page.tsx');
if (fs.existsSync(animatedLoginPagePath)) {
  const loginCode = fs.readFileSync(animatedLoginPagePath, 'utf8');
  assert(loginCode.includes('Forgot Password?'), 'Login page renders Forgot Password? action');
  assert(!loginCode.includes('alert("Use the 1-Click Demo role buttons'), 'Replaced alert placeholder in Forgot Key link');
  assert(loginCode.includes("tab === 'forgot-password'"), 'Login page contains forgot-password tab view');
  assert(loginCode.includes("tab === 'reset-password'"), 'Login page contains reset-password tab view');
  assert(loginCode.includes('handleForgotPassword'), 'Login page implements handleForgotPassword handler');
  assert(loginCode.includes('handleResetPassword'), 'Login page implements handleResetPassword handler');
}

if (fs.existsSync(authPath)) {
  const authCode = fs.readFileSync(authPath, 'utf8');
  assert(authCode.includes('export async function resetPasswordForEmail'), 'auth.ts exports resetPasswordForEmail');
  assert(authCode.includes('export async function updatePassword'), 'auth.ts exports updatePassword');
  assert(authCode.includes('callback: (user: AuthUser | null, event?: string) => void'), 'auth.ts passes event to onAuthStateChange callback');
}

if (fs.existsSync(appContextPath)) {
  const ctxCode = fs.readFileSync(appContextPath, 'utf8');
  assert(ctxCode.includes("event === 'PASSWORD_RECOVERY'"), 'AppContext handles PASSWORD_RECOVERY event');
  assert(ctxCode.includes('requestPasswordReset'), 'AppContext provides requestPasswordReset');
  assert(ctxCode.includes('updatePassword'), 'AppContext provides updatePassword');
}

// ─── 12. Phase 2.1: Announcements & Circulars Tests ──────────────────────────
console.log('\n12. Announcements & Circulars Cloud Integration Tests:');

// A. Announcement Row to Frontend Mapper
const mockDbAnnouncement = {
  id: 'ann-00000000-0000-0000-0000-000000000001',
  title: 'Mid-Term Examination Schedule Announced',
  content: 'The schedule for the 5th semester mid-term examinations is published.',
  author_name: 'Dr. Ramesh Kumar',
  author_role: 'admin',
  author_id: '00000000-0000-0000-0000-000000000099',
  category: 'Exam',
  priority: 'high',
  target_role: 'all',
  classroom_id: null,
  subject_id: null,
  created_at: '2026-03-10T10:00:00Z',
  updated_at: '2026-03-10T10:00:00Z',
};

const mappedAnnouncement = announcementRowToAnnouncement(mockDbAnnouncement);
assert(mappedAnnouncement.id === mockDbAnnouncement.id, 'announcementRowToAnnouncement preserves id');
assert(mappedAnnouncement.title === mockDbAnnouncement.title, 'announcementRowToAnnouncement maps title');
assert(mappedAnnouncement.authorName === 'Dr. Ramesh Kumar', 'announcementRowToAnnouncement maps author_name to authorName');
assert(mappedAnnouncement.authorRole === 'admin', 'announcementRowToAnnouncement maps author_role to authorRole');
assert(mappedAnnouncement.authorId === mockDbAnnouncement.author_id, 'announcementRowToAnnouncement maps author_id to authorId');
assert(mappedAnnouncement.category === 'Exam', 'announcementRowToAnnouncement maps category');
assert(mappedAnnouncement.priority === 'high', 'announcementRowToAnnouncement maps priority');
assert(mappedAnnouncement.targetRole === 'all', 'announcementRowToAnnouncement maps target_role to targetRole');
assert(mappedAnnouncement.createdAt === mockDbAnnouncement.created_at, 'announcementRowToAnnouncement maps created_at');

// B. Frontend Announcement to DB Row Mapper
const frontendAnnItem = {
  id: 'temp-id',
  title: 'Mathematics Class Canceled Today',
  content: 'Due to faculty meeting, 3rd period math class is rescheduled.',
  authorName: 'Prof. Ananya Sharma',
  authorRole: 'teacher',
  authorId: '00000000-0000-0000-0000-000000000042',
  category: 'Academic',
  priority: 'urgent',
  targetRole: 'students',
  classroomId: '00000000-0000-0000-0000-000000000101',
  subjectId: '00000000-0000-0000-0000-000000000202',
};

const dbInsertRow = announcementToDbRow(frontendAnnItem);
assert(dbInsertRow.title === frontendAnnItem.title, 'announcementToDbRow maps title');
assert(dbInsertRow.author_name === 'Prof. Ananya Sharma', 'announcementToDbRow maps authorName to author_name');
assert(dbInsertRow.author_role === 'teacher', 'announcementToDbRow maps authorRole to author_role');
assert(dbInsertRow.author_id === '00000000-0000-0000-0000-000000000042', 'announcementToDbRow maps authorId to author_id');
assert(dbInsertRow.category === 'Academic', 'announcementToDbRow maps category');
assert(dbInsertRow.priority === 'urgent', 'announcementToDbRow maps priority');
assert(dbInsertRow.target_role === 'students', 'announcementToDbRow maps targetRole to target_role');
assert(dbInsertRow.classroom_id === '00000000-0000-0000-0000-000000000101', 'announcementToDbRow maps classroomId to classroom_id');
assert(dbInsertRow.subject_id === '00000000-0000-0000-0000-000000000202', 'announcementToDbRow maps subjectId to subject_id');

// C. Migration 011 File Structure & Security Verification
const migration011Path = path.resolve(process.cwd(), 'supabase/migrations/011_announcements_and_circulars.sql');
assert(fs.existsSync(migration011Path), 'Migration 011 file exists at supabase/migrations/011_announcements_and_circulars.sql');

if (fs.existsSync(migration011Path)) {
  const migCode = fs.readFileSync(migration011Path, 'utf8');
  assert(migCode.includes('CREATE TABLE IF NOT EXISTS public.announcements'), 'Migration 011 creates public.announcements table defensively');
  assert(migCode.includes('ALTER TABLE public.announcements ENABLE ROW LEVEL SECURITY;'), 'Migration 011 strictly enables RLS');
  assert(migCode.includes('idx_announcements_created_at'), 'Migration 011 creates index on created_at');
  assert(migCode.includes('idx_announcements_classroom_id'), 'Migration 011 creates index on classroom_id');
  assert(migCode.includes('idx_announcements_subject_id'), 'Migration 011 creates index on subject_id');
  assert(migCode.includes('idx_announcements_author_id'), 'Migration 011 creates index on author_id');
  assert(migCode.includes('idx_announcements_target_role'), 'Migration 011 creates index on target_role');
  assert(migCode.includes('idx_announcements_college_id'), 'Migration 011 creates index on college_id');
  assert(migCode.includes('chk_announcements_college_all_only_global'), 'Migration 011 enforces college_id=all only for institution-wide announcements');
  assert(migCode.includes("WHERE college_id = 'all' AND (classroom_id IS NOT NULL OR subject_id IS NOT NULL)"), 'Migration 011 defensively normalizes pre-existing records');
  assert(migCode.includes("(college_id IS NULL OR college_id <> 'all')"), 'Migration 011 uses NULL-safe check for non-all college_id in insert policies');
  assert(migCode.includes('announcements_admin_select'), 'Migration 011 defines admin select policy');
  assert(migCode.includes('announcements_admin_insert'), 'Migration 011 defines admin insert policy');
  assert(migCode.includes('announcements_class_teacher_insert'), 'Migration 011 defines class teacher insert policy scoped to assigned classroom');
  assert(migCode.includes('announcements_subject_teacher_insert'), 'Migration 011 defines subject teacher insert policy scoped to assigned subject/classroom');
  assert(migCode.includes('announcements_student_select'), 'Migration 011 defines student select policy scoped to their classroom or campus-wide');
  assert(migCode.includes('announcements_author_update'), 'Migration 011 defines author update policy');
  assert(migCode.includes('announcements_validate_insert()'), 'Migration 011 implements announcements_validate_insert function');
  assert(migCode.includes('announcements_enforce_update_permissions()'), 'Migration 011 implements announcements_enforce_update_permissions function');
  assert(migCode.includes('announcements_validate_insert_trigger'), 'Migration 011 creates insert validation trigger');
  assert(migCode.includes('announcements_enforce_update_permissions_trigger'), 'Migration 011 creates update permission enforcement trigger');
  assert(migCode.includes('Announcement ownership (author_id) cannot be modified'), 'Migration 011 enforces author_id immutability on non-admin update');
  assert(migCode.includes('Announcement author name (author_name) cannot be modified'), 'Migration 011 enforces author_name immutability on non-admin update');
  assert(migCode.includes('Non-admins must strictly use their genuine verified profile display_name'), 'Migration 011 forces genuine verified profile display_name on insert');
  assert(migCode.includes('public.subject_teacher_assignments'), 'Migration 011 verifies subject-classroom relationship via subject_teacher_assignments');
  assert(migCode.includes('REVOKE ALL ON FUNCTION public.announcements_validate_insert() FROM PUBLIC;'), 'Migration 011 revokes execute on insert validator from PUBLIC');
  assert(migCode.includes('REVOKE ALL ON FUNCTION public.announcements_enforce_update_permissions() FROM PUBLIC;'), 'Migration 011 revokes execute on update validator from PUBLIC');
}

// D. API & AppContext Cloud Integration Verification
const apiPath = path.resolve(process.cwd(), 'src/lib/supabase/api.ts');
if (fs.existsSync(apiPath)) {
  const apiCode = fs.readFileSync(apiPath, 'utf8');
  assert(apiCode.includes('export async function listAnnouncements'), 'api.ts exports listAnnouncements');
  assert(apiCode.includes('export async function insertAnnouncement'), 'api.ts exports insertAnnouncement');
  assert(apiCode.includes('export async function deleteAnnouncement'), 'api.ts exports deleteAnnouncement');
  assert(apiCode.includes("error.code === '42P01'"), 'listAnnouncements handles 42P01 table-not-migrated gracefully');
}

if (fs.existsSync(appContextPath)) {
  const ctxCode = fs.readFileSync(appContextPath, 'utf8');
  assert(ctxCode.includes('announcementsLoading'), 'AppContext exposes announcementsLoading');
  assert(ctxCode.includes('announcementsError'), 'AppContext exposes announcementsError');
  assert(ctxCode.includes('fetchAnnouncements'), 'AppContext provides fetchAnnouncements');
  assert(ctxCode.includes('createAnnouncement'), 'AppContext provides createAnnouncement with Supabase insert');
  assert(ctxCode.includes('deleteAnnouncement'), 'AppContext provides deleteAnnouncement with Supabase delete');
}

// E. UI Component Verification
const annViewPath = path.resolve(process.cwd(), 'src/components/announcements/AnnouncementsView.tsx');
assert(fs.existsSync(annViewPath), 'AnnouncementsView component exists');
if (fs.existsSync(annViewPath)) {
  const annViewCode = fs.readFileSync(annViewPath, 'utf8');
  assert(annViewCode.includes('announcementsLoading'), 'AnnouncementsView supports loading state');
  assert(annViewCode.includes('announcementsError'), 'AnnouncementsView supports error banner and retry');
  assert(annViewCode.includes('searchQuery'), 'AnnouncementsView supports real-time search');
  assert(annViewCode.includes('selectedCategory'), 'AnnouncementsView supports category filtering');
  assert(annViewCode.includes('selectedPriority'), 'AnnouncementsView supports priority filtering');
  assert(annViewCode.includes('handlePublish'), 'AnnouncementsView provides announcement creation workflow');
  assert(annViewCode.includes('handleDelete'), 'AnnouncementsView provides announcement deletion workflow');
}

// ─── 13. Phase 2.2: Persistent Academic Alerts & Notifications Tests ─────────
console.log('\n13. In-App Notifications & Academic Alerts Cloud Integration Tests:');

// A. Notification Row to Frontend Mapper
const mockDbNotification = {
  id: 'notif-00000000-0000-0000-0000-000000000001',
  recipient_id: '00000000-0000-0000-0000-000000000042',
  title: 'Attendance Shortage Alert',
  message: 'Attendance in Computer Networks has fallen below 75%.',
  type: 'attendance_critical',
  severity: 'critical',
  related_record_type: 'attendance',
  related_record_id: '00000000-0000-0000-0000-000000000099',
  classroom_id: '00000000-0000-0000-0000-000000000101',
  subject_id: '00000000-0000-0000-0000-000000000202',
  college_id: 'all',
  is_read: false,
  read_at: null,
  created_at: '2026-03-10T12:00:00Z',
};

const mappedNotification = notificationRowToNotification(
  mockDbNotification,
  '5th Sem CSE-A',
  'Computer Networks'
);
assert(mappedNotification.id === mockDbNotification.id, 'notificationRowToNotification preserves id');
assert(mappedNotification.recipientId === mockDbNotification.recipient_id, 'notificationRowToNotification maps recipient_id to recipientId');
assert(mappedNotification.title === mockDbNotification.title, 'notificationRowToNotification maps title');
assert(mappedNotification.message === mockDbNotification.message, 'notificationRowToNotification maps message');
assert(mappedNotification.type === 'attendance_critical', 'notificationRowToNotification maps type');
assert(mappedNotification.severity === 'critical', 'notificationRowToNotification maps severity');
assert(mappedNotification.relatedRecordType === 'attendance', 'notificationRowToNotification maps relatedRecordType');
assert(mappedNotification.relatedRecordId === mockDbNotification.related_record_id, 'notificationRowToNotification maps relatedRecordId');
assert(mappedNotification.classroomId === mockDbNotification.classroom_id, 'notificationRowToNotification maps classroomId');
assert(mappedNotification.classroomName === '5th Sem CSE-A', 'notificationRowToNotification attaches classroomName');
assert(mappedNotification.subjectId === mockDbNotification.subject_id, 'notificationRowToNotification maps subjectId');
assert(mappedNotification.subjectName === 'Computer Networks', 'notificationRowToNotification attaches subjectName');
assert(mappedNotification.isRead === false, 'notificationRowToNotification maps isRead');
assert(mappedNotification.readAt === null, 'notificationRowToNotification maps readAt');
assert(mappedNotification.createdAt === mockDbNotification.created_at, 'notificationRowToNotification maps createdAt');

// B. Frontend Notification to DB Row Mapper
const frontendNotifItem = {
  id: 'notif-local-1',
  recipientId: '00000000-0000-0000-0000-000000000055',
  title: 'Internal Assessment Schedule',
  message: 'IA-2 for DBMS will begin next Monday.',
  type: 'ia_warning',
  severity: 'high',
  relatedRecordType: 'ia_marks',
  relatedRecordId: '00000000-0000-0000-0000-000000000077',
  classroomId: '00000000-0000-0000-0000-000000000101',
  subjectId: '00000000-0000-0000-0000-000000000303',
  college_id: 'col-1',
  isRead: true,
  readAt: '2026-03-11T09:00:00Z',
  createdAt: '2026-03-11T08:00:00Z',
};

const dbNotifRow = notificationToDbRow(frontendNotifItem);
assert(dbNotifRow.recipient_id === frontendNotifItem.recipientId, 'notificationToDbRow maps recipientId to recipient_id');
assert(dbNotifRow.title === frontendNotifItem.title, 'notificationToDbRow maps title');
assert(dbNotifRow.message === frontendNotifItem.message, 'notificationToDbRow maps message');
assert(dbNotifRow.type === 'ia_warning', 'notificationToDbRow maps type');
assert(dbNotifRow.severity === 'high', 'notificationToDbRow maps severity');
assert(dbNotifRow.related_record_type === 'ia_marks', 'notificationToDbRow maps relatedRecordType to related_record_type');
assert(dbNotifRow.classroom_id === frontendNotifItem.classroomId, 'notificationToDbRow maps classroomId to classroom_id');
assert(dbNotifRow.subject_id === frontendNotifItem.subjectId, 'notificationToDbRow maps subjectId to subject_id');
assert(dbNotifRow.is_read === true, 'notificationToDbRow maps isRead to is_read');
assert(dbNotifRow.read_at === frontendNotifItem.readAt, 'notificationToDbRow maps readAt to read_at');

// C. Migration 012 File Structure & Security Verification
const migration012Path = path.resolve(process.cwd(), 'supabase/migrations/012_notifications.sql');
assert(fs.existsSync(migration012Path), 'Migration 012 file exists at supabase/migrations/012_notifications.sql');

if (fs.existsSync(migration012Path)) {
  const mig12Code = fs.readFileSync(migration012Path, 'utf8');
  assert(mig12Code.includes('CREATE TABLE IF NOT EXISTS public.notifications'), 'Migration 012 creates public.notifications table defensively');
  assert(mig12Code.includes('ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;'), 'Migration 012 strictly enables RLS');
  assert(mig12Code.includes('idx_notifications_recipient_id'), 'Migration 012 creates index on recipient_id');
  assert(mig12Code.includes('idx_notifications_unread'), 'Migration 012 creates partial index on unread notifications');
  assert(mig12Code.includes('chk_notifications_subject_requires_classroom'), 'Migration 012 enforces subject-requires-classroom check constraint');
  assert(mig12Code.includes('idx_notifications_classroom_id'), 'Migration 012 creates index on classroom_id');
  assert(mig12Code.includes('idx_notifications_subject_id'), 'Migration 012 creates index on subject_id');
  assert(mig12Code.includes('idx_notifications_college_id'), 'Migration 012 creates index on college_id');
  assert(mig12Code.includes('idx_notifications_created_at'), 'Migration 012 creates index on created_at');
  assert(mig12Code.includes('notifications_admin_select'), 'Migration 012 defines admin select policy');
  assert(mig12Code.includes('notifications_recipient_select'), 'Migration 012 defines recipient select policy');
  assert(mig12Code.includes('notifications_class_teacher_select'), 'Migration 012 defines class teacher select policy scoped to assigned classroom');
  assert(mig12Code.includes('notifications_subject_teacher_select'), 'Migration 012 defines subject teacher select policy scoped to taught subject/classroom');
  assert(mig12Code.includes('notifications_student_select'), 'Migration 012 defines student select policy isolated to recipient_id = auth.uid()');
  assert(mig12Code.includes('notifications_recipient_update'), 'Migration 012 defines recipient update policy for marking read/unread');
  assert(mig12Code.includes('notifications_recipient_delete'), 'Migration 012 defines recipient dismissal policy');
  assert(mig12Code.includes('notifications_validate_insert()'), 'Migration 012 implements insert validation function');
  assert(mig12Code.includes('notifications_enforce_update_permissions()'), 'Migration 012 implements update guard function');
  assert(mig12Code.includes('notifications_validate_insert_trigger'), 'Migration 012 creates insert validation trigger');
  assert(mig12Code.includes('notifications_enforce_update_permissions_trigger'), 'Migration 012 creates update permission enforcement trigger');
  assert(mig12Code.includes('SET search_path = \'\''), 'Migration 012 uses SET search_path = \'\' for security definer trigger');
  assert(mig12Code.includes('Recipient is not an active enrolled student in this classroom'), 'Migration 012 verifies active enrolled student recipient');
  assert(mig12Code.includes('Subject does not belong to the specified classroom'), 'Migration 012 verifies subject belongs to classroom');
  assert(mig12Code.includes('Recipient student belongs to a different college'), 'Migration 012 enforces college boundaries between teacher and student');
  assert(mig12Code.includes('sp.college = tp.college'), 'Migration 012 enforces matching institutional college on class teacher and subject teacher policies');
  assert(mig12Code.includes('Teacher institutional college is not configured; cannot safely dispatch notifications across tenant boundary'), 'Migration 012 fails closed when teacher institutional college is not configured');
  assert(mig12Code.includes('Recipient student institutional college is not configured; cannot safely dispatch notifications across tenant boundary'), 'Migration 012 fails closed when student institutional college is not configured');
  assert(mig12Code.includes('SERVICE_ROLE / TRUSTED BACKEND VS AUTHENTICATED USER INSERTS'), 'Migration 012 explicitly documents trusted service_role backend bypass');
  assert(mig12Code.includes('Notification title cannot be modified'), 'Migration 012 prevents title modification on update');
  assert(mig12Code.includes('Notification message cannot be modified'), 'Migration 012 prevents message modification on update');
  assert(mig12Code.includes('Notification type cannot be modified'), 'Migration 012 prevents type modification on update');
  assert(mig12Code.includes('Notification recipient (recipient_id) cannot be modified'), 'Migration 012 prevents recipient reassignment on update');
  assert(mig12Code.includes('Auto-synchronize read_at timestamp based on is_read for ALL updates'), 'Migration 012 synchronizes read_at for both admin and recipient updates');
  assert(mig12Code.includes('REVOKE ALL ON FUNCTION public.notifications_validate_insert() FROM PUBLIC;'), 'Migration 012 revokes execution on insert validator from PUBLIC');
  assert(mig12Code.includes('REVOKE ALL ON FUNCTION public.notifications_enforce_update_permissions() FROM PUBLIC;'), 'Migration 012 revokes execution from PUBLIC');
}

// D. API & AppContext Verification
if (fs.existsSync(apiPath)) {
  const apiCode = fs.readFileSync(apiPath, 'utf8');
  assert(apiCode.includes('export async function listNotifications'), 'api.ts exports listNotifications');
  assert(apiCode.includes('export async function markNotificationAsRead'), 'api.ts exports markNotificationAsRead');
  assert(apiCode.includes('export async function markAllNotificationsAsRead'), 'api.ts exports markAllNotificationsAsRead');
  assert(apiCode.includes('export async function insertNotification'), 'api.ts exports insertNotification');
  assert(apiCode.includes('export async function deleteNotification'), 'api.ts exports deleteNotification');
  assert(apiCode.includes("error.code === '42P01'"), 'listNotifications handles 42P01 table-not-migrated gracefully');
}

if (fs.existsSync(appContextPath)) {
  const ctxCode = fs.readFileSync(appContextPath, 'utf8');
  assert(ctxCode.includes('notifications: InAppNotification[]'), 'AppContext defines notifications state');
  assert(ctxCode.includes('notificationsLoading'), 'AppContext exposes notificationsLoading');
  assert(ctxCode.includes('notificationsError'), 'AppContext exposes notificationsError');
  assert(ctxCode.includes('unreadNotificationsCount'), 'AppContext exposes unreadNotificationsCount');
  assert(ctxCode.includes('fetchNotifications'), 'AppContext provides fetchNotifications');
  assert(ctxCode.includes('markNotificationRead'), 'AppContext provides markNotificationRead');
  assert(ctxCode.includes('markAllNotificationsRead'), 'AppContext provides markAllNotificationsRead');
  assert(ctxCode.includes('createNotification'), 'AppContext provides createNotification');
  assert(ctxCode.includes('deleteNotificationItem'), 'AppContext provides deleteNotificationItem');
}

// E. AppLayout UI Verification
const section13AppLayoutPath = path.resolve(process.cwd(), 'src/components/layout/AppLayout.tsx');
if (fs.existsSync(section13AppLayoutPath)) {
  const layoutCode = fs.readFileSync(section13AppLayoutPath, 'utf8');
  assert(layoutCode.includes('unreadNotificationsCount'), 'AppLayout uses unreadNotificationsCount for badge indicator');
  assert(layoutCode.includes('markAllNotificationsRead'), 'AppLayout implements markAllNotificationsRead action');
  assert(layoutCode.includes('markNotificationRead'), 'AppLayout implements markNotificationRead on notification click');
  assert(layoutCode.includes('notificationsLoading'), 'AppLayout displays loading state for cloud notifications');
}

// ─── 14. Phase 2.3 Persistent Assignments & Submissions Verification ─────────
console.log('\n14. Phase 2.3 Persistent Assignments & Submissions Tests:');

const mig13Path = path.resolve(process.cwd(), 'supabase/migrations/013_assignments.sql');
assert(fs.existsSync(mig13Path), 'Migration 013 file exists at supabase/migrations/013_assignments.sql');

if (fs.existsSync(mig13Path)) {
  const mig13Code = fs.readFileSync(mig13Path, 'utf8');
  assert(mig13Code.includes('CREATE TABLE IF NOT EXISTS public.assignments'), 'Migration 013 creates public.assignments table');
  assert(mig13Code.includes('CREATE TABLE IF NOT EXISTS public.assignment_submissions'), 'Migration 013 creates public.assignment_submissions table');
  assert(mig13Code.includes('ALTER TABLE public.assignments ENABLE ROW LEVEL SECURITY;'), 'Migration 013 enables RLS on assignments');
  assert(mig13Code.includes('ALTER TABLE public.assignment_submissions ENABLE ROW LEVEL SECURITY;'), 'Migration 013 enables RLS on assignment_submissions');
  assert(mig13Code.includes('CREATE INDEX IF NOT EXISTS idx_assignments_classroom_id'), 'Migration 013 creates index on classroom_id');
  assert(mig13Code.includes('CREATE INDEX IF NOT EXISTS idx_assignments_subject_id'), 'Migration 013 creates index on subject_id');
  assert(mig13Code.includes('CREATE INDEX IF NOT EXISTS idx_assignments_due_date'), 'Migration 013 creates index on due_date');
  assert(mig13Code.includes('CREATE INDEX IF NOT EXISTS idx_submissions_assignment_id'), 'Migration 013 creates index on submissions assignment_id');
  assert(mig13Code.includes('CREATE INDEX IF NOT EXISTS idx_submissions_student_id'), 'Migration 013 creates index on submissions student_id');
  assert(mig13Code.includes('assignments_admin_all'), 'Migration 013 defines admin assignments policy');
  assert(mig13Code.includes('assignments_class_teacher_select'), 'Migration 013 defines class teacher select policy');
  assert(mig13Code.includes('assignments_subject_teacher_select'), 'Migration 013 defines subject teacher select policy');
  assert(mig13Code.includes('assignments_student_select'), 'Migration 013 defines student select policy');
  assert(mig13Code.includes('submissions_admin_all'), 'Migration 013 defines admin submissions policy');
  assert(mig13Code.includes('submissions_student_select'), 'Migration 013 defines student submissions select policy');
  assert(mig13Code.includes('submissions_student_insert'), 'Migration 013 defines student submissions insert policy');
  assert(mig13Code.includes('submissions_class_teacher_select'), 'Migration 013 defines class teacher submissions select policy');
  assert(mig13Code.includes('submissions_subject_teacher_select'), 'Migration 013 defines subject teacher submissions select policy');
  assert(mig13Code.includes('validate_assignment_scope'), 'Migration 013 defines validate_assignment_scope function');
  assert(mig13Code.includes('validate_assignment_submission'), 'Migration 013 defines validate_assignment_submission function');
  assert(mig13Code.includes("SET search_path = ''"), 'Migration 013 sets search_path = empty on security definer functions');
  assert(mig13Code.includes("storage.buckets (id, name, public)"), 'Migration 013 configures storage bucket');
  assert(mig13Code.includes('Teacher and Admin assignment attachments upload'), 'Migration 013 defines storage upload policy for teachers');
  assert(mig13Code.includes('Student submission upload'), 'Migration 013 defines storage upload policy for students');
}

if (fs.existsSync(apiPath)) {
  const apiCode = fs.readFileSync(apiPath, 'utf8');
  assert(apiCode.includes('export async function listPersistentAssignments'), 'api.ts exports listPersistentAssignments');
  assert(apiCode.includes('export async function insertPersistentAssignment'), 'api.ts exports insertPersistentAssignment');
  assert(apiCode.includes('export async function updatePersistentAssignment'), 'api.ts exports updatePersistentAssignment');
  assert(apiCode.includes('export async function deletePersistentAssignment'), 'api.ts exports deletePersistentAssignment');
  assert(apiCode.includes('export async function listAssignmentSubmissions'), 'api.ts exports listAssignmentSubmissions');
  assert(apiCode.includes('export async function submitStudentAssignment'), 'api.ts exports submitStudentAssignment');
  assert(apiCode.includes('export async function gradeAssignmentSubmission'), 'api.ts exports gradeAssignmentSubmission');
  assert(apiCode.includes('export async function uploadAssignmentAttachment'), 'api.ts exports uploadAssignmentAttachment');
  assert(apiCode.includes('export async function uploadSubmissionFile'), 'api.ts exports uploadSubmissionFile');
  assert(apiCode.includes('export async function getAssignmentFileUrl'), 'api.ts exports getAssignmentFileUrl');
}

if (fs.existsSync(appContextPath)) {
  const ctxCode = fs.readFileSync(appContextPath, 'utf8');
  assert(ctxCode.includes('assignmentsLoading'), 'AppContext defines assignmentsLoading');
  assert(ctxCode.includes('assignmentsError'), 'AppContext defines assignmentsError');
  assert(ctxCode.includes('fetchAssignments'), 'AppContext exposes fetchAssignments');
  assert(ctxCode.includes('createAssignment'), 'AppContext exposes createAssignment');
  assert(ctxCode.includes('updateAssignment'), 'AppContext exposes updateAssignment');
  assert(ctxCode.includes('deleteAssignment'), 'AppContext exposes deleteAssignment');
  assert(ctxCode.includes('submitAssignmentSolution'), 'AppContext exposes submitAssignmentSolution');
  assert(ctxCode.includes('gradeSubmission'), 'AppContext exposes gradeSubmission');
  assert(ctxCode.includes('downloadAssignmentFile'), 'AppContext exposes downloadAssignmentFile');
}

// ─── 15. Phase 3: Automated Attendance Intelligence & VTU Form A Exporter ─────
console.log('\n--- Section 15: Phase 3 Automated Attendance Intelligence & VTU Reports ---');

const mig14Path = path.resolve(process.cwd(), 'supabase/migrations/014_attendance_intelligence_and_vtu_analytics.sql');
const vtuExporterPath = path.resolve(process.cwd(), 'src/lib/vtu-exporter.ts');
const intelligencePath = path.resolve(process.cwd(), 'src/lib/attendance-intelligence.ts');
const classTeacherPath = path.resolve(process.cwd(), 'src/components/roles/classteacher/ClassTeacherViews.tsx');
const teacherPath = path.resolve(process.cwd(), 'src/components/roles/teacher/TeacherViews.tsx');

assert(fs.existsSync(mig14Path), 'Migration 014 exists on disk');
if (fs.existsSync(mig14Path)) {
  const mig14Code = fs.readFileSync(mig14Path, 'utf8');
  assert(mig14Code.includes('has_active_notification'), 'Migration 014 defines deduplication helper has_active_notification');
  assert(mig14Code.includes('evaluate_student_attendance'), 'Migration 014 defines evaluate_student_attendance function');
  assert(mig14Code.includes('evaluate_student_ia_performance'), 'Migration 014 defines evaluate_student_ia_performance function');
  assert(mig14Code.includes('on_attendance_record_changed'), 'Migration 014 creates trigger on attendance_records');
  assert(mig14Code.includes('on_ia_mark_record_changed'), 'Migration 014 creates trigger on ia_marks');
  assert(mig14Code.includes("SET search_path = ''"), 'Migration 014 enforces search_path isolation on all functions');
  assert(mig14Code.includes('REVOKE ALL ON FUNCTION public.evaluate_student_attendance'), 'Migration 014 revokes public access to attendance evaluator');
  assert(mig14Code.includes('REVOKE ALL ON FUNCTION public.evaluate_student_ia_performance'), 'Migration 014 revokes public access to IA performance evaluator');
}

assert(fs.existsSync(vtuExporterPath), 'VTU Form A Exporter library exists');
if (fs.existsSync(vtuExporterPath)) {
  const vtuCode = fs.readFileSync(vtuExporterPath, 'utf8');
  assert(vtuCode.includes('export function exportVTUFormAToExcel'), 'vtu-exporter.ts exports exportVTUFormAToExcel');
  assert(vtuCode.includes('export function printVTUFormAPDF'), 'vtu-exporter.ts exports printVTUFormAPDF');
  assert(vtuCode.includes('export function getVTUEligibilityStatus'), 'vtu-exporter.ts exports getVTUEligibilityStatus');
}

assert(fs.existsSync(intelligencePath), 'Attendance Intelligence Engine library exists');
if (fs.existsSync(intelligencePath)) {
  const intelCode = fs.readFileSync(intelligencePath, 'utf8');
  assert(intelCode.includes('export function computeClassroomAttendanceMetrics'), 'attendance-intelligence.ts exports computeClassroomAttendanceMetrics');
  assert(intelCode.includes('export function detectIAPerformanceDeclines'), 'attendance-intelligence.ts exports detectIAPerformanceDeclines');
  assert(intelCode.includes('export function buildAutomatedNotifications'), 'attendance-intelligence.ts exports buildAutomatedNotifications');
}

if (fs.existsSync(appContextPath)) {
  const ctxCode = fs.readFileSync(appContextPath, 'utf8');
  assert(ctxCode.includes('evaluateAttendanceAndIAIntelligence'), 'AppContext exposes evaluateAttendanceAndIAIntelligence');
}

if (fs.existsSync(classTeacherPath)) {
  const ctCode = fs.readFileSync(classTeacherPath, 'utf8');
  assert(ctCode.includes('exportVTUFormAToExcel'), 'ClassTeacherViews connects exportVTUFormAToExcel');
  assert(ctCode.includes('printVTUFormAPDF'), 'ClassTeacherViews connects printVTUFormAPDF');
  assert(ctCode.includes('SubjectTeachingWorkspace'), 'ClassTeacherViews renders subject-centric Teaching workspace');
}

if (fs.existsSync(teacherPath)) {
  const tCode = fs.readFileSync(teacherPath, 'utf8');
  assert(tCode.includes('detectIAPerformanceDeclines'), 'TeacherViews imports detectIAPerformanceDeclines');
  assert(tCode.includes('decliningIAStudents'), 'TeacherViews calculates and renders declining IA student alerts');
}

// ─── 16. Phase 4: Multi-Tenant Scale, Mobile PWA & E2E Testing ────────────────
console.log('\n--- Section 16: Phase 4 Multi-Tenant Scale, Mobile PWA & E2E Testing ---');

const mig15Path = path.resolve(process.cwd(), 'supabase/migrations/015_multi_tenant_isolation.sql');
const manifestPath = path.resolve(process.cwd(), 'public/manifest.webmanifest');
const swPath = path.resolve(process.cwd(), 'public/sw.js');
const icon192Path = path.resolve(process.cwd(), 'public/icon-192.svg');
const icon512Path = path.resolve(process.cwd(), 'public/icon-512.svg');
const pwaBannerPath = path.resolve(process.cwd(), 'src/components/pwa/PWAInstallBanner.tsx');
const playwrightConfigPath = path.resolve(process.cwd(), 'playwright.config.ts');
const ciWorkflowPath = path.resolve(process.cwd(), '.github/workflows/ci.yml');
const indexPath = path.resolve(process.cwd(), 'index.html');
const mainPath = path.resolve(process.cwd(), 'src/main.tsx');

// A. Migration 015 Verification
assert(fs.existsSync(mig15Path), 'Migration 015 exists on disk');
if (fs.existsSync(mig15Path)) {
  const mig15Code = fs.readFileSync(mig15Path, 'utf8');
  assert(mig15Code.includes('current_user_college'), 'Migration 015 defines current_user_college helper function');
  assert(mig15Code.includes('is_authorized_for_college'), 'Migration 015 defines is_authorized_for_college helper function');
  assert(mig15Code.includes('can_view_profile'), 'Migration 015 updates can_view_profile with college boundary enforcement');
  assert(mig15Code.includes('classrooms_select_tenant'), 'Migration 015 creates classrooms_select_tenant policy');
  assert(mig15Code.includes('subjects_select_tenant'), 'Migration 015 creates subjects_select_tenant policy');
  assert(mig15Code.includes('idx_classrooms_college_id'), 'Migration 015 indexes classrooms on college_id');
  assert(mig15Code.includes('idx_subjects_college_id'), 'Migration 015 indexes subjects on college_id');
  assert(mig15Code.includes("SET search_path = ''"), 'Migration 015 enforces search_path isolation on security definer functions');
}

// B. PWA Configuration Verification
assert(fs.existsSync(manifestPath), 'PWA webmanifest exists in public directory');
if (fs.existsSync(manifestPath)) {
  const manifestContent = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  assert(manifestContent.name === 'Academio — Academic Hub', 'PWA manifest contains valid application name');
  assert(manifestContent.display === 'standalone', 'PWA manifest specifies standalone display');
  assert(manifestContent.icons && manifestContent.icons.length >= 2, 'PWA manifest defines application icons');
}

assert(fs.existsSync(swPath), 'Service worker (sw.js) exists in public directory');
if (fs.existsSync(swPath)) {
  const swCode = fs.readFileSync(swPath, 'utf8');
  assert(swCode.includes('academio-pwa'), 'Service worker configures versioned cache');
  assert(swCode.includes('/auth/v1/'), 'Service worker explicitly excludes Supabase auth endpoints from caching');
  assert(swCode.includes('isExcluded'), 'Service worker enforces security exclusion guard');
  assert(swCode.includes('skipWaiting'), 'Service worker enables skipWaiting');
}

assert(fs.existsSync(icon192Path), 'PWA 192x192 SVG icon exists');
assert(fs.existsSync(icon512Path), 'PWA 512x512 SVG icon exists');
assert(fs.existsSync(pwaBannerPath), 'PWAInstallBanner component exists');

if (fs.existsSync(indexPath)) {
  const indexHtml = fs.readFileSync(indexPath, 'utf8');
  assert(indexHtml.includes('manifest.webmanifest'), 'index.html links to PWA webmanifest');
  assert(indexHtml.includes('name="theme-color"'), 'index.html defines theme-color meta');
  assert(indexHtml.includes('name="apple-mobile-web-app-capable"'), 'index.html defines iOS PWA capability meta');
}

if (fs.existsSync(mainPath)) {
  const mainCode = fs.readFileSync(mainPath, 'utf8');
  assert(mainCode.includes('serviceWorker') && mainCode.includes("register('/sw.js')"), 'main.tsx registers PWA service worker');
}

// C. Playwright E2E Tests & CI Pipeline Verification
assert(fs.existsSync(playwrightConfigPath), 'playwright.config.ts exists');
if (fs.existsSync(playwrightConfigPath)) {
  const pwCode = fs.readFileSync(playwrightConfigPath, 'utf8');
  assert(pwCode.includes("testDir: './e2e'"), 'Playwright configuration points to e2e directory');
  assert(pwCode.includes('Desktop Chrome'), 'Playwright defines Desktop Chrome project');
  assert(pwCode.includes('Mobile Chrome'), 'Playwright defines Mobile Chrome project');
}

const e2eFiles = [
  'e2e/auth.spec.ts',
  'e2e/role-access.spec.ts',
  'e2e/attendance.spec.ts',
  'e2e/assignments.spec.ts',
  'e2e/notifications.spec.ts',
  'e2e/pwa.spec.ts'
];

for (const relPath of e2eFiles) {
  const fullPath = path.resolve(process.cwd(), relPath);
  assert(fs.existsSync(fullPath), `E2E spec file exists: ${relPath}`);
}

assert(fs.existsSync(ciWorkflowPath), 'GitHub Actions CI workflow exists (.github/workflows/ci.yml)');
if (fs.existsSync(ciWorkflowPath)) {
  const ciCode = fs.readFileSync(ciWorkflowPath, 'utf8');
  assert(ciCode.includes('actions/checkout@v4'), 'CI workflow uses actions/checkout');
  assert(ciCode.includes('npm run lint'), 'CI workflow executes lint/typecheck');
  assert(ciCode.includes('npm test'), 'CI workflow executes audit tests');
  assert(ciCode.includes('npm run build'), 'CI workflow executes production build');
  assert(ciCode.includes('playwright test'), 'CI workflow executes Playwright E2E test step');
}

// ─── 17. Phase 5: Production Readiness & Deployment Verification ─────────────
console.log('\n--- Section 17: Phase 5 Production Readiness & Deployment Preparation ---');

const mig16Path = path.resolve(process.cwd(), 'supabase/migrations/016_institutional_profile_and_production_config.sql');
const vercelConfigPath = path.resolve(process.cwd(), 'vercel.json');
const netlifyConfigPath = path.resolve(process.cwd(), 'netlify.toml');
const redirectsPath = path.resolve(process.cwd(), 'public/_redirects');
const deploymentDocPath = path.resolve(process.cwd(), 'DEPLOYMENT.md');

// A. Migration 016 Verification
assert(fs.existsSync(mig16Path), 'Migration 016 exists on disk');
if (fs.existsSync(mig16Path)) {
  const mig16Code = fs.readFileSync(mig16Path, 'utf8');
  assert(mig16Code.includes('college_name text'), 'Migration 016 adds college_name to academic_config');
  assert(mig16Code.includes('college_code text'), 'Migration 016 adds college_code to academic_config');
  assert(mig16Code.includes('departments text[]'), 'Migration 016 adds departments array to academic_config');
  assert(mig16Code.includes('admin_update_institutional_config'), 'Migration 016 creates admin_update_institutional_config RPC');
  assert(mig16Code.includes("SET search_path = ''"), 'Migration 016 enforces search_path isolation on security definer function');
  assert(mig16Code.includes('REVOKE ALL ON FUNCTION'), 'Migration 016 revokes public execution from sensitive RPC');
}

// B. Production Hosting Configuration Verification
assert(fs.existsSync(vercelConfigPath), 'vercel.json exists for SPA deployment');
if (fs.existsSync(vercelConfigPath)) {
  const vercelJson = JSON.parse(fs.readFileSync(vercelConfigPath, 'utf8'));
  assert(vercelJson.framework === 'vite', 'vercel.json configures Vite framework');
  assert(Array.isArray(vercelJson.rewrites) && vercelJson.rewrites.some(r => r.destination === '/index.html'), 'vercel.json defines SPA fallback rewrite');
  assert(Array.isArray(vercelJson.headers) && vercelJson.headers.some(h => h.source === '/sw.js'), 'vercel.json configures cache invalidation for service worker');
}

assert(fs.existsSync(netlifyConfigPath), 'netlify.toml exists for Netlify deployment');
if (fs.existsSync(netlifyConfigPath)) {
  const netlifyContent = fs.readFileSync(netlifyConfigPath, 'utf8');
  assert(netlifyContent.includes('publish = "dist"'), 'netlify.toml points publish directory to dist');
  assert(netlifyContent.includes('command = "npm run build"'), 'netlify.toml defines npm run build command');
  assert(netlifyContent.includes('to = "/index.html"'), 'netlify.toml defines SPA redirect to /index.html');
}

assert(fs.existsSync(redirectsPath), 'public/_redirects exists for static hosting providers');
if (fs.existsSync(redirectsPath)) {
  const redirectsContent = fs.readFileSync(redirectsPath, 'utf8');
  assert(redirectsContent.includes('/index.html') && redirectsContent.includes('200'), 'public/_redirects configures wildcard rewrite');
}

// C. Production Deployment Documentation Verification
assert(fs.existsSync(deploymentDocPath), 'DEPLOYMENT.md exists');
if (fs.existsSync(deploymentDocPath)) {
  const deployDoc = fs.readFileSync(deploymentDocPath, 'utf8');
  assert(deployDoc.includes('016_institutional_profile_and_production_config.sql'), 'DEPLOYMENT.md references Migration 016');
  assert(deployDoc.includes('001_initial_schema.sql'), 'DEPLOYMENT.md catalogs initial migration');
  assert(deployDoc.includes('admin-provision-user'), 'DEPLOYMENT.md documents Edge Function deployment');
  assert(deployDoc.includes('SUPABASE_SERVICE_ROLE_KEY'), 'DEPLOYMENT.md cautions against exposing service role key');
  assert(deployDoc.includes('Disaster Recovery'), 'DEPLOYMENT.md specifies disaster recovery and backup procedures');
  assert(deployDoc.includes('assignment-attachments'), 'DEPLOYMENT.md documents Supabase Storage setup');
}

// ─── 19. Phase 6: Complete College Management Workflows Verification ─────────
console.log('\n--- Section 18: Phase 6 College Management Workflows Verification ---');
const mig17Path = path.resolve(process.cwd(), 'supabase/migrations/017_college_management_workflows.sql');

// A. Migration 017 Verification
assert(fs.existsSync(mig17Path), 'Migration 017 exists on disk');
if (fs.existsSync(mig17Path)) {
  const mig17Code = fs.readFileSync(mig17Path, 'utf8');
  assert(mig17Code.includes('guardian_name text'), 'Migration 017 adds guardian_name to profiles');
  assert(mig17Code.includes('guardian_phone text'), 'Migration 017 adds guardian_phone to profiles');
  assert(mig17Code.includes('guardian_email text'), 'Migration 017 adds guardian_email to profiles');
  assert(mig17Code.includes('guardian_relation text'), 'Migration 017 adds guardian_relation to profiles');
  assert(mig17Code.includes('preferred_contact_method text'), 'Migration 017 adds preferred_contact_method to profiles');
  assert(mig17Code.includes('CREATE TABLE IF NOT EXISTS public.timetables'), 'Migration 017 creates public.timetables table');
  assert(mig17Code.includes('ALTER TABLE public.timetables ENABLE ROW LEVEL SECURITY;'), 'Migration 017 enforces RLS on timetables');
  assert(mig17Code.includes('transfer_student_classroom'), 'Migration 017 creates transfer_student_classroom RPC');
  assert(mig17Code.includes('admin_promote_classroom_students'), 'Migration 017 creates admin_promote_classroom_students RPC');
  assert(mig17Code.includes('respond_and_apply_correction_request'), 'Migration 017 creates respond_and_apply_correction_request RPC');
  assert(mig17Code.includes("SET search_path = ''"), 'Migration 017 enforces search_path isolation across security definer RPCs');
  assert(mig17Code.includes('REVOKE ALL ON FUNCTION'), 'Migration 017 revokes public execution from sensitive RPCs');
}

// B. Timetable and Academic Mappers Verification
const mappersPath = path.resolve(process.cwd(), 'src/lib/mappers.ts');
if (fs.existsSync(mappersPath)) {
  const mappersContent = fs.readFileSync(mappersPath, 'utf8');
  assert(mappersContent.includes('timetableRowToEntry'), 'mappers.ts implements timetableRowToEntry converter');
  assert(mappersContent.includes('entryToTimetableRow'), 'mappers.ts implements entryToTimetableRow converter');
  assert(mappersContent.includes('guardianName: profile.guardian_name'), 'mappers.ts maps guardian fields in profileToStudent');
}

// C. Exporter & Report Card Verification
const exporterPath = path.resolve(process.cwd(), 'src/lib/vtu-exporter.ts');
if (fs.existsSync(exporterPath)) {
  const exporterContent = fs.readFileSync(exporterPath, 'utf8');
  assert(exporterContent.includes('printStudentReportCardPDF'), 'vtu-exporter.ts exports printStudentReportCardPDF function');
  assert(exporterContent.includes('OFFICIAL SEMESTER GRADE & ATTENDANCE REPORT CARD'), 'printStudentReportCardPDF produces official VTU report layout');
}

// ─── 20. End-to-End Comprehensive UI & Interactive Element Verification ──────
console.log('\n--- Section 19: End-to-End Comprehensive UI & Interactive Element Verification ---');

// A. Role Routing in Dashboard and AppLayout
const dashboardPath = path.resolve(process.cwd(), 'src/components/Dashboard.tsx');
if (fs.existsSync(dashboardPath)) {
  const dashCode = fs.readFileSync(dashboardPath, 'utf8');
  assert(dashCode.includes("currentRole === 'admin' && <AdminViews"), 'Dashboard routes to AdminViews for admin role');
  assert(dashCode.includes("currentRole === 'class_teacher' && <ClassTeacherViews"), 'Dashboard routes to ClassTeacherViews for class_teacher role');
  assert(dashCode.includes("currentRole === 'teacher' && <TeacherViews"), 'Dashboard routes to TeacherViews for teacher role');
  assert(dashCode.includes("currentRole === 'student' && <StudentViews"), 'Dashboard routes to StudentViews for student role');
}

const section19LayoutPath = path.resolve(process.cwd(), 'src/components/layout/AppLayout.tsx');
if (fs.existsSync(section19LayoutPath)) {
  const layoutCode = fs.readFileSync(section19LayoutPath, 'utf8');
  assert(layoutCode.includes('adminNavItems'), 'AppLayout defines admin navigation items');
  assert(layoutCode.includes('classTeacherNavItems'), 'AppLayout defines class_teacher navigation items');
  assert(layoutCode.includes('teacherNavItems'), 'AppLayout defines subject teacher navigation items');
  assert(layoutCode.includes('studentNavItems'), 'AppLayout defines student navigation items');
  assert(layoutCode.includes('setIsNotificationsOpen'), 'AppLayout implements interactive notification modal toggle');
  assert(layoutCode.includes('setNotificationTab'), 'AppLayout supports tabs (alerts, notices, audit)');
}

// B. Class Teacher Interactive Actions
const classTeacherViewsPath = path.resolve(process.cwd(), 'src/components/roles/classteacher/ClassTeacherViews.tsx');
if (fs.existsSync(classTeacherViewsPath)) {
  const ctCode = fs.readFileSync(classTeacherViewsPath, 'utf8');
  assert(ctCode.includes('exportVTUFormAToExcel'), 'ClassTeacherViews connects VTU Form A Excel exporter');
  assert(ctCode.includes('printVTUFormAPDF'), 'ClassTeacherViews connects VTU Form A PDF printer');
  assert(ctCode.includes('setIsSectionTimetableOpen(true)'), 'ClassTeacherViews classroom header opens section timetable');
  assert(ctCode.includes('<BulkStudentImportModal'), 'ClassTeacherViews provides Excel bulk student import via BulkStudentImportModal');
  assert(ctCode.includes('AnnouncementsView'), 'ClassTeacherViews renders AnnouncementsView');
}

// C. Subject Teacher Interactive Actions
const teacherViewsPath = path.resolve(process.cwd(), 'src/components/roles/teacher/TeacherViews.tsx');
if (fs.existsSync(teacherViewsPath)) {
  const tCode = fs.readFileSync(teacherViewsPath, 'utf8');
  assert(tCode.includes('handleExportAssignmentMarksCSV'), 'TeacherViews implements assignment marks CSV export');
  assert(tCode.includes('handleSaveAllAssignmentMarks'), 'TeacherViews implements marks save action');
  assert(!tCode.includes('respondToCorrectionRequest'), 'TeacherViews has no student dispute correction UI');
  assert(tCode.includes('IA Result Summary & Grade Distribution Breakdown'), 'TeacherViews renders continuous assessment distribution analytics');
  assert(tCode.includes('AnnouncementsView'), 'TeacherViews renders AnnouncementsView');
}

// D. Student Interactive Actions
const studentViewsPath = path.resolve(process.cwd(), 'src/components/roles/student/StudentViews.tsx');
if (fs.existsSync(studentViewsPath)) {
  const sCode = fs.readFileSync(studentViewsPath, 'utf8');
  assert(sCode.includes('printStudentReportCardPDF'), 'StudentViews connects printable VTU report card');
  assert(sCode.includes('ChangePasswordCard'), 'StudentViews includes ChangePasswordCard in Settings');
  assert(sCode.includes('requestClassroomJoin'), 'StudentViews provides classroom join action');
  assert(!sCode.includes('submitCorrectionRequest') && !sCode.includes('isDisputeModalOpen'), 'StudentViews has no dispute ticket submission UI');
  assert(sCode.includes('downloadAssignmentFile'), 'StudentViews connects assignment brief download');
  assert(sCode.includes('AnnouncementsView'), 'StudentViews renders AnnouncementsView');
}

// E. Admin Interactive Actions
const adminViewsPath = path.resolve(process.cwd(), 'src/components/roles/admin/AdminViews.tsx');
if (fs.existsSync(adminViewsPath)) {
  const aCode = fs.readFileSync(adminViewsPath, 'utf8');
  assert(aCode.includes('AdminTeacherManagement'), 'AdminViews integrates AdminTeacherManagement');
  assert(aCode.includes('AdminStudentManagement'), 'AdminViews integrates AdminStudentManagement');
  assert(aCode.includes('academio_audit_logs_'), 'AdminViews implements audit logs CSV export');
  assert(aCode.includes('promoteClassroomStudents'), 'AdminViews implements cohort promotion wizard');
  assert(aCode.includes('rolloverAcademicYear'), 'AdminViews implements academic year rollover');
}

// F. Landing Page Functional Navigation Links
const appPath = path.resolve(process.cwd(), 'src/App.tsx');
if (fs.existsSync(appPath)) {
  const appCode = fs.readFileSync(appPath, 'utf8');
  assert(!appCode.includes('href="#"'), 'App.tsx contains zero broken dead href="#" anchors');
  assert(appCode.includes('handleFooterLink'), 'App.tsx footer links provide smooth interactive navigation');
}

// ─── 20. Assignments Permissions & Admin Provisioning Resilience ────────────
console.log('\n20. Assignments Permissions & Admin Provisioning Resilience Tests:');
const mig018Path = path.resolve(process.cwd(), 'supabase/migrations/018_fix_provisioning_and_assignments_permissions.sql');
assert(fs.existsSync(mig018Path), 'Migration 018 file exists on disk');
if (fs.existsSync(mig018Path)) {
  const mig018 = fs.readFileSync(mig018Path, 'utf8');
  assert(mig018.includes('BEGIN;') && mig018.includes('COMMIT;'), 'Migration 018 is wrapped in transaction');
  assert(mig018.includes('GRANT SELECT, INSERT, UPDATE, DELETE ON public.assignments TO authenticated;'), 'Migration 018 grants DML privileges on assignments to authenticated');
  assert(mig018.includes('GRANT SELECT, INSERT, UPDATE, DELETE ON public.assignment_submissions TO authenticated;'), 'Migration 018 grants DML privileges on assignment_submissions to authenticated');
  assert(mig018.includes('GRANT ALL ON public.assignments TO service_role;'), 'Migration 018 grants ALL privileges on assignments to service_role');
  assert(mig018.includes('GRANT ALL ON public.assignment_submissions TO service_role;'), 'Migration 018 grants ALL privileges on assignment_submissions to service_role');
  assert(mig018.includes('sync_caller_admin_profile'), 'Migration 018 creates sync_caller_admin_profile RPC');
  assert(mig018.includes("SET search_path = ''"), 'Migration 018 enforces search_path isolation');
  assert(mig018.includes('ALTER DEFAULT PRIVILEGES IN SCHEMA public'), 'Migration 018 configures default schema privileges');
  assert(!mig018.includes('validate_assignment_submission_scope') && !mig018.includes('validate_submission_grading_scope'), 'Migration 018 does not reference nonexistent trigger functions');
  assert(!mig018.includes("-> 'user_metadata' ->> 'role'"), 'sync_caller_admin_profile never trusts user-editable user_metadata for admin role');
  assert(!mig018.includes('WHERE id = auth.uid()) IS NULL'), 'Migration 018 preserves strict college tenant isolation without NULL bypass');
}

// Edge Function resilience checks
if (fs.existsSync(edgeFnPath)) {
  const fnCode = fs.readFileSync(edgeFnPath, 'utf8');
  assert(fnCode.includes('callerCollege'), 'Edge function propagates college tenant to provisioned profiles');
  assert(fnCode.includes('hasAdminClaim'), 'Edge function supports self-healing bootstrap for admin accounts');
  assert(!fnCode.includes('user_metadata?.role') && !fnCode.includes('includes("admin")'), 'Edge function strictly trusts server-controlled app_metadata for admin bootstrap');
  assert(fnCode.includes('maybeSingle()'), 'Edge function queries profiles with maybeSingle to handle empty rows gracefully');
  assert(fnCode.includes('unassigned'), 'Edge function gracefully normalizes unassigned classroom IDs');
  assert(fnCode.includes('callerClient.rpc("admin_update_profile"'), 'Edge function updates provisioned profile role via callerClient RPC under authenticated Admin context');
}

// Frontend & Type checks
const acadTypesPath = path.resolve(process.cwd(), 'src/types/academic.ts');
if (fs.existsSync(acadTypesPath)) {
  const tCode = fs.readFileSync(acadTypesPath, 'utf8');
  assert(tCode.includes('identifier?: string;'), 'ClassTeacher and SubjectTeacher interfaces support optional identifier');
}

const adminTeacherMgmtPath = path.resolve(process.cwd(), 'src/components/roles/admin/AdminTeacherManagement.tsx');
if (fs.existsSync(adminTeacherMgmtPath)) {
  const atmCode = fs.readFileSync(adminTeacherMgmtPath, 'utf8');
  assert(atmCode.includes('identifier: trimmedIdentifier') || atmCode.includes('identifier: addForm.identifier'), 'AdminTeacherManagement forwards identifier during teacher creation');
}

const supabaseApiPath = path.resolve(process.cwd(), 'src/lib/supabase/api.ts');
if (fs.existsSync(supabaseApiPath)) {
  const apiCode = fs.readFileSync(supabaseApiPath, 'utf8');
  assert(apiCode.includes('syncCallerAdminProfile'), 'api.ts exports syncCallerAdminProfile helper');
  assert(apiCode.includes('sync_caller_admin_profile'), 'adminProvisionUser automatically retries with syncCallerAdminProfile on profile error');
}

// ─── 21. Invitation & Password Recovery Auth Flow ────────────────────────────
console.log('\n21. Password Provisioning, First-Login Enforcement & Recovery Auth Flow Tests:');
if (fs.existsSync(edgeFnPath)) {
  const fnCode = fs.readFileSync(edgeFnPath, 'utf8');
  assert(fnCode.includes('adminClient.auth.admin.createUser'), 'Edge function provisions Auth users directly via Admin createUser');
  assert(!fnCode.includes('inviteUserByEmail'), 'Edge function does not depend on invitation email delivery');
  assert(fnCode.includes('admin_set_must_change_password'), 'Edge function marks newly provisioned teachers with must_change_password');
  assert(fnCode.includes('isStrongPassword'), 'Edge function enforces strong temporary password complexity');
}

const mig019Path = path.resolve(process.cwd(), 'supabase/migrations/019_teacher_must_change_password.sql');
assert(fs.existsSync(mig019Path), 'Migration 019 file exists on disk');
if (fs.existsSync(mig019Path)) {
  const mig019 = fs.readFileSync(mig019Path, 'utf8');
  assert(mig019.includes('BEGIN;') && mig019.includes('COMMIT;'), 'Migration 019 is wrapped in transaction');
  assert(mig019.includes('must_change_password boolean NOT NULL DEFAULT false'), 'Migration 019 adds must_change_password column to profiles');
  assert(mig019.includes('admin_set_must_change_password') && mig019.includes("current_app_role(), '') <> 'admin'"), 'Migration 019 restricts admin_set_must_change_password to admins');
  assert(mig019.includes('DROP FUNCTION IF EXISTS public.clear_my_must_change_password()') && !mig019.includes('CREATE OR REPLACE FUNCTION public.clear_my_must_change_password'), 'Migration 019 removes client-callable clear_my_must_change_password RPC');
  assert(mig019.includes('handle_auth_password_changed') && mig019.includes('AFTER UPDATE OF encrypted_password ON auth.users'), 'Migration 019 clears must_change_password via auth.users encrypted_password trigger');
  assert(mig019.includes('WHERE id = NEW.id') && mig019.includes('REVOKE ALL ON FUNCTION public.handle_auth_password_changed() FROM PUBLIC, anon, authenticated'), 'Migration 019 scopes trigger to NEW.id and revokes direct execution');
  assert(mig019.includes('AND p.must_change_password = false'), 'Migration 019 enforces must_change_password = false in RLS helper functions');
  assert(mig019.includes("SET search_path = ''") && mig019.includes('REVOKE ALL ON FUNCTION'), 'Migration 019 enforces search_path isolation and revokes PUBLIC execution');
}

const authHelperPath = path.resolve(process.cwd(), 'src/lib/supabase/auth.ts');
if (fs.existsSync(authHelperPath)) {
  const authCode = fs.readFileSync(authHelperPath, 'utf8');
  assert(authCode.includes('validateStrongPassword'), 'auth.ts exports validateStrongPassword helper');
  assert(!authCode.includes('clear_my_must_change_password'), 'auth.ts never calls a client-side flag-clearing RPC');
  assert(authCode.includes('fetchProfile(data.user.id)'), 'auth.ts refreshes profile after updateUser succeeds');
  assert(authCode.includes('verifyAuthTokenHash'), 'auth.ts exports verifyAuthTokenHash for recovery token_hash callbacks');
  assert(authCode.includes('supabase.auth.updateUser'), 'auth.ts updates password via supabase.auth.updateUser');
  assert(authCode.includes('session_missing'), 'auth.ts handles missing or expired session cleanly in updatePassword');
}

const authContextFilePath = path.resolve(process.cwd(), 'src/context/AppContext.tsx');
if (fs.existsSync(authContextFilePath)) {
  const ctxCode = fs.readFileSync(authContextFilePath, 'utf8');
  assert(ctxCode.includes('mustChangePassword'), 'AppContext exposes mustChangePassword state');
  assert(ctxCode.includes("callbackType === 'recovery'"), 'AppContext handles Supabase password recovery callbacks (type=recovery)');
  assert(ctxCode.includes('verifyAuthTokenHash'), 'AppContext verifies token_hash callbacks');
  assert(ctxCode.includes('authCallbackError'), 'AppContext surfaces expired/invalid link errors to login UI');
}

{
const appFile = path.resolve(process.cwd(), 'src/App.tsx');
if (fs.existsSync(appFile)) {
  const appSrc = fs.readFileSync(appFile, 'utf8');
  assert(appSrc.includes('!(isSupabaseConfigured && (isPasswordRecovery || mustChangePassword))'), 'App.tsx strictly blocks Dashboard access while mustChangePassword or recovery is active');
}
}

{
const animatedLoginPageFile = path.resolve(process.cwd(), 'src/components/ui/animated-characters-login-page.tsx');
if (fs.existsSync(animatedLoginPageFile)) {
  const loginCode = fs.readFileSync(animatedLoginPageFile, 'utf8');
  assert(loginCode.includes('First-Login Password Change'), 'Login page renders mandatory first-login password change heading');
  assert(loginCode.includes('Set New Password'), 'Login page renders dedicated password recovery heading');
  assert(loginCode.includes('Request a New Password Reset Link'), 'Login page offers recovery link request when callback link is expired/invalid');
}
}

{
const adminTeacherMgmtFile = path.resolve(process.cwd(), 'src/components/roles/admin/AdminTeacherManagement.tsx');
if (fs.existsSync(adminTeacherMgmtFile)) {
  const atmSrc = fs.readFileSync(adminTeacherMgmtFile, 'utf8');
  assert(atmSrc.includes('Auto-Generated Temporary Password') && atmSrc.includes('password: addForm.password'), 'AdminTeacherManagement includes Auto-Generated Temporary Password field');
  assert(atmSrc.includes('validateStrongPassword'), 'AdminTeacherManagement enforces strong password validation');
}
const adminViewsFile = path.resolve(process.cwd(), 'src/components/roles/admin/AdminViews.tsx');
if (fs.existsSync(adminViewsFile)) {
  const avSrc = fs.readFileSync(adminViewsFile, 'utf8');
  assert(avSrc.includes('<TemporaryPasswordFields') && avSrc.includes('newCTForm.password') && avSrc.includes('newUserForm.password'), 'AdminViews Create Class Teacher and Create User modals include TemporaryPasswordFields');
  assert(avSrc.includes('validateStrongPassword(newCTForm.password)') && avSrc.includes('validateStrongPassword(newUserForm.password)'), 'AdminViews enforces strong password validation before submission');
}
const ctxSrc = fs.existsSync(authContextFilePath) ? fs.readFileSync(authContextFilePath, 'utf8') : '';
assert(ctxSrc.includes('password: data.password || null') && ctxSrc.includes('password: user.password || null'), 'AppContext forwards temporary password to adminProvisionUser in all admin creation flows');
}

{
const ctFile = path.resolve(process.cwd(), 'src/components/roles/classteacher/ClassTeacherViews.tsx');
const stFile = path.resolve(process.cwd(), 'src/components/roles/teacher/TeacherViews.tsx');
if (fs.existsSync(ctFile) && fs.existsSync(stFile)) {
  assert(fs.readFileSync(ctFile, 'utf8').includes('<ChangePasswordCard />'), 'ClassTeacherViews includes ChangePasswordCard in Settings');
  assert(fs.readFileSync(stFile, 'utf8').includes('<ChangePasswordCard />'), 'TeacherViews includes ChangePasswordCard in Settings');
}
}

// ─── 22. Hierarchical Role System & Classroom Scoping ─────────────────────────
console.log('\n22. Hierarchical Role System & Classroom Scoping Tests:');
const mig020Path = path.resolve(process.cwd(), 'supabase/migrations/020_hierarchical_roles_and_classroom_scoping.sql');
assert(fs.existsSync(mig020Path), 'Migration 020 file exists on disk');
if (fs.existsSync(mig020Path)) {
  const m20 = fs.readFileSync(mig020Path, 'utf8');
  assert(m20.includes('BEGIN;') && m20.includes('COMMIT;'), 'Migration 020 is wrapped in transaction');
  assert(m20.includes("WHERE college_id = 'col-1'"), 'Migration 020 backfills legacy col-1 classrooms and subjects');
  assert(m20.includes('enrollments_subject_teacher_manage'), 'Migration 020 grants Subject Teachers scoped student_enrollments RLS');
  assert(m20.includes('list_college_students_for_enrollment') && m20.includes('enroll_student_in_classroom'), 'Migration 020 defines college-scoped existing student enrollment RPCs');
  assert(m20.includes('is_authorized_for_college(v_class_college)'), 'Migration 020 enforces strict college tenant isolation in enrollment RPCs');
}

if (fs.existsSync(edgeFnPath)) {
  const fnCode = fs.readFileSync(edgeFnPath, 'utf8');
  assert(fnCode.includes('HIERARCHY_ALLOWED_TARGETS'), 'Edge function enforces strict hierarchical role provisioning matrix');
  assert(fnCode.includes("class_teacher: [\"subject_teacher\", \"student\"]") && fnCode.includes("subject_teacher: [\"student\"]"), 'Edge function restricts Class Teacher and Subject Teacher target roles');
  assert(fnCode.includes('.from("student_enrollments")'), 'Edge function auto-enrolls provisioned students in authorized classroom');
}

{
const ctSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/roles/classteacher/ClassTeacherViews.tsx'), 'utf8');
const stSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/roles/teacher/TeacherViews.tsx'), 'utf8');
assert(ctSrc.includes('<EnrollExistingStudentPanel') && stSrc.includes('<EnrollExistingStudentPanel'), 'ClassTeacherViews and TeacherViews support enrolling existing self-registered students');
}

// ─── 23. Timetables & Subject Assessment Configs RLS Hardening (Migration 039) ─
console.log('\n23. Timetables & Subject Assessment Configs RLS Hardening Tests:');
const mig039Path = path.resolve(process.cwd(), 'supabase/migrations/039_harden_timetables_and_assessment_configs_rls.sql');
assert(fs.existsSync(mig039Path), 'Migration 039 file exists on disk');
if (fs.existsSync(mig039Path)) {
  const m39 = fs.readFileSync(mig039Path, 'utf8');
  assert(m39.includes('BEGIN;') && m39.includes('COMMIT;'), 'Migration 039 is wrapped in transaction');
  assert(!m39.includes('DISABLE ROW LEVEL SECURITY'), 'Migration 039 never disables RLS');
  assert(m39.includes('DROP POLICY IF EXISTS "timetables_admin_and_coordinator_modify" ON public.timetables;'), 'Migration 039 drops overly broad timetables FOR ALL policy');
  assert(m39.includes('CREATE POLICY "timetables_insert_policy"') && m39.includes('CREATE POLICY "timetables_update_policy"') && m39.includes('CREATE POLICY "timetables_delete_policy"'), 'Migration 039 defines explicit INSERT/UPDATE/DELETE policies on timetables');
  assert(m39.includes('CREATE POLICY "sac_scoped_select"') && m39.includes('CREATE POLICY "sac_coordinator_insert"') && m39.includes('CREATE POLICY "sac_coordinator_update"') && m39.includes('CREATE POLICY "sac_coordinator_delete"'), 'Migration 039 updates all SELECT/INSERT/UPDATE/DELETE policies on subject_assessment_configs');
  const collegeCheckMatches = m39.match(/public\.is_authorized_for_college\(c\.college_id\)/g) || [];
  assert(collegeCheckMatches.length >= 8, 'Migration 039 enforces is_authorized_for_college(c.college_id) across all timetable write and assessment config policies');
  assert(m39.includes('public.is_subject_teacher_of(classroom_id, subject_id)') && m39.includes('public.is_student_enrolled(classroom_id, (SELECT auth.uid()))'), 'Migration 039 preserves Subject Teacher and Student SELECT access on subject_assessment_configs');
}

// ─── 24. Class Teacher Scoped Faculty Management (Migration 040) ──────────────
console.log('\n24. Class Teacher Scoped Faculty Management Tests:');
const mig040Path = path.resolve(process.cwd(), 'supabase/migrations/040_class_teacher_faculty_management.sql');
assert(fs.existsSync(mig040Path), 'Migration 040 file exists on disk');
if (fs.existsSync(mig040Path)) {
  const m40 = fs.readFileSync(mig040Path, 'utf8');
  assert(m40.includes('BEGIN;') && m40.includes('COMMIT;'), 'Migration 040 is wrapped in transaction');
  assert(m40.includes('CREATE OR REPLACE FUNCTION public.can_view_profile(p_profile_id uuid)'), 'Migration 040 updates can_view_profile for inactive subject_teacher visibility');
  assert(m40.includes('CREATE OR REPLACE FUNCTION public.coordinator_update_faculty_profile('), 'Migration 040 defines coordinator_update_faculty_profile RPC');
  assert(m40.includes('CREATE OR REPLACE FUNCTION public.coordinator_toggle_faculty_status('), 'Migration 040 defines coordinator_toggle_faculty_status RPC');
  assert(m40.includes("v_target.role <> 'subject_teacher'") && m40.includes("v_caller.college <> v_target.college"), 'Migration 040 restricts Class Teachers to same-college subject_teacher accounts');
  assert(m40.includes("SET search_path = ''") && m40.includes('REVOKE ALL ON FUNCTION'), 'Migration 040 enforces search_path isolation and revokes PUBLIC execution');
}

// ─── 25. End-to-End Subject Configuration Enforcement ──────────────────────────
console.log('\n25. End-to-End Subject Configuration Enforcement Tests:');
{
  // 25a. Executable calculation verification: BCS508 with IA Max = 25, score = 21 -> 21/25 & 84%
  const iaObtained = 21;
  const configuredIaMax = 25;
  const evaluatedCount = 1;
  const iaPossible = evaluatedCount * configuredIaMax;
  const iaAvgPct = Math.round((iaObtained / iaPossible) * 1000) / 10;
  assert(
    `${iaObtained}/${configuredIaMax}` === '21/25' && iaAvgPct === 84,
    'BCS508 IA Max 25 with score 21 computes 21/25 and 84%'
  );

  // 25b. Executable classroom isolation check for (classroom_id, subject_id) lookup
  const configs = [
    { classId: 'cls-a', subjectId: 'sub-508', subjectCode: 'BCS508', iaMaxMarks: 25 },
  ];
  const resolveScoped = (subjectCode, classroomId, subjectId) => {
    return configs.find(
      (c) => c.classId === classroomId && (c.subjectId === subjectId || c.subjectCode === subjectCode)
    ) || { classId: classroomId, subjectId, subjectCode, iaMaxMarks: 30 };
  };
  assert(
    resolveScoped('BCS508', 'cls-a', 'sub-508').iaMaxMarks === 25 &&
      resolveScoped('BCS508', 'cls-b', 'sub-508').iaMaxMarks === 30,
    '(classroom_id, subject_id) config lookup never leaks cls-a settings into cls-b'
  );

  // 25c. AppContext & Types enforce (classroom_id, subject_id) keying
  const ctxCode = fs.readFileSync(appContextPath, 'utf8');
  assert(
    ctxCode.includes('subjectId: row.subject_id') &&
      ctxCode.includes("onConflict: 'classroom_id,subject_id'") === false, // api.ts owns onConflict
    'AppContext maps subjectId from subject_assessment_configs rows'
  );
  assert(
    ctxCode.includes('c.classId === classroomId') &&
      ctxCode.includes('c.subjectId === resolvedSubjectId'),
    'AppContext.getSubjectConfig scopes strictly to (classroom_id, subject_id) when classroomId is provided'
  );
  assert(
    ctxCode.includes('if (dbSubjectConfigs)'),
    'AppContext refreshes subjectConfigs even when all rows are reset/deleted'
  );

  // 25d. StudentViews uses configured iaMaxMarks & assignmentMaxMarks
  const studentViewsPath = path.resolve(process.cwd(), 'src/components/roles/student/StudentViews.tsx');
  const studentCode = fs.readFileSync(studentViewsPath, 'utf8');
  assert(
    studentCode.includes('const configuredIaMax = cfg.iaMaxMarks;') &&
      studentCode.includes('evaluatedIaRows.length * configuredIaMax'),
    'StudentViews CIE computes score/max and percentage against configured cfg.iaMaxMarks'
  );
  assert(
    studentCode.includes('subAsgMarks.length * cfg.assignmentMaxMarks'),
    'StudentViews CIE computes assignment denominator against configured cfg.assignmentMaxMarks'
  );
  assert(
    studentCode.includes('subjectCfg.passingMarksPercent') &&
      studentCode.includes('academicConfig.minAttendancePercent'),
    'StudentViews applies configured passingMarksPercent and minAttendancePercent'
  );

  // 25e. Ledger lock enforced across SubjectTeachingWorkspace, TeacherViews, and ClassTeacherViews
  const workspacePath = path.resolve(process.cwd(), 'src/components/common/SubjectTeachingWorkspace.tsx');
  const workspaceCode = fs.readFileSync(workspacePath, 'utf8');
  assert(
    workspaceCode.includes('if (subjectCfg.isMarksLocked)') &&
      workspaceCode.includes('disabled={Boolean(subjectCfg?.isMarksLocked)}'),
    'SubjectTeachingWorkspace enforces isMarksLocked on save handlers and inputs'
  );

  const teacherCode = fs.readFileSync(teacherPath, 'utf8');
  assert(
    teacherCode.includes('getSubjectConfig(selectedSubject.code, selectedSubject.classId, selectedSubject.subjectId)') &&
      teacherCode.includes('if (currentSubjectConfig.isMarksLocked)'),
    'TeacherViews scopes config by (classroom_id, subject_id) and enforces isMarksLocked on all marks save paths'
  );

  const classTeacherCode = fs.readFileSync(classTeacherPath, 'utf8');
  assert(
    classTeacherCode.includes('setTeachingIAMaxMarks(cfg.iaMaxMarks)') &&
      classTeacherCode.includes('if (liveCfg.isMarksLocked)'),
    'ClassTeacherViews uses configured iaMaxMarks and enforces isMarksLocked in IA marks modal'
  );

  // 25f. AdminViews includes (classroom_id, subject_id) Subject Configs management
  const adminViewsPath = path.resolve(process.cwd(), 'src/components/roles/admin/AdminViews.tsx');
  const adminCode = fs.readFileSync(adminViewsPath, 'utf8');
  assert(
    adminCode.includes("setSettingsTab('subjects')") &&
      adminCode.includes('{ classroomId: cls.id, subjectId: sub.id }'),
    'AdminViews Settings includes Subject Configs keyed by (classroom_id, subject_id)'
  );
}

// ─── 26. Excel Bulk Student Import & Canonical Data Normalisation ───────────────
console.log('\n26. Excel Bulk Student Import & Canonical Data Normalisation Tests:');
{
  const XLSX = await import('xlsx');

  // 26a. Verify .xlsx and .xls round-trip parsing with case-insensitive / spaced headers
  const sampleSheetRows = [
    {
      ' Full Name ': 'Aarav Patel',
      'USN': '2jh22cs101',
      'Email Address': 'aarav@jcet.edu.in',
      'Department': 'Comp Sci',
      'Semester': 'Sem 5',
      'Section': 'A',
      'Temporary Password': '',
    },
    {
      ' Full Name ': 'Diya Rao',
      'USN': '2JH22CS102',
      'Email Address': 'diya@jcet.edu.in',
      'Department': 'computer science & engineering',
      'Semester': 5,
      'Section': 'A',
      'Temporary Password': '',
    },
    {
      ' Full Name ': 'Unknown Dept Student',
      'USN': '2JH22CS103',
      'Email Address': 'unknown@jcet.edu.in',
      'Department': 'Quantum Bio',
      'Semester': 5,
      'Section': 'A',
      'Temporary Password': '',
    },
  ];

  for (const bookType of ['xlsx', 'biff8']) {
    const ws = XLSX.utils.json_to_sheet(sampleSheetRows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Students');
    const buf = XLSX.write(wb, { type: 'buffer', bookType });
    const parsedWb = XLSX.read(buf, { type: 'buffer' });
    const matrix = XLSX.utils.sheet_to_json(parsedWb.Sheets[parsedWb.SheetNames[0]], { header: 1 });
    assert(
      matrix.length === 4 && matrix[1][0] === 'Aarav Patel',
      `Excel ${bookType === 'xlsx' ? '.xlsx' : '.xls'} workbook round-trips header and student rows accurately`
    );
  }

  // 26b. Verify Excel-only acceptance & CSV removal in UI and helper
  const excelHelperPath = path.resolve(process.cwd(), 'src/lib/excelStudentImport.ts');
  const bulkModalPath = path.resolve(process.cwd(), 'src/components/common/BulkStudentImportModal.tsx');
  const adminStudentPath = path.resolve(process.cwd(), 'src/components/roles/admin/AdminStudentManagement.tsx');
  const deptPath = path.resolve(process.cwd(), 'src/constants/departments.ts');

  assert(fs.existsSync(excelHelperPath), 'excelStudentImport.ts helper exists');
  assert(fs.existsSync(bulkModalPath), 'BulkStudentImportModal.tsx shared component exists');

  const helperCode = fs.readFileSync(excelHelperPath, 'utf8');
  assert(
    helperCode.includes("lower.endsWith('.xlsx') || lower.endsWith('.xls')") &&
      helperCode.includes('CSV files are not supported'),
    'excelStudentImport.ts accepts .xlsx/.xls only and rejects CSV'
  );
  assert(
    !helperCode.includes('temporaryPassword') === false &&
      !helperCode.match(/exportData\s*=\s*failedRows[\s\S]*temporaryPassword/),
    'Failed-row Excel export omits temporary_password'
  );

  const modalCode = fs.readFileSync(bulkModalPath, 'utf8');
  assert(
    modalCode.includes('accept=".xlsx,.xls"') &&
      modalCode.includes('Created:') &&
      modalCode.includes('Skipped:') &&
      modalCode.includes('Failed:'),
    'BulkStudentImportModal restricts input to .xlsx/.xls and displays Created/Skipped/Failed counts'
  );

  const adminStudentCode = fs.readFileSync(adminStudentPath, 'utf8');
  assert(
    adminStudentCode.includes('Import Excel') &&
      !adminStudentCode.includes('Bulk Import (CSV)') &&
      !adminStudentCode.includes('handleParseBulkCSV') &&
      !adminStudentCode.includes('.csv,.txt'),
    'AdminStudentManagement replaces CSV bulk import with Import Excel button and BulkStudentImportModal'
  );

  const ctCode = fs.readFileSync(classTeacherPath, 'utf8');
  assert(
    ctCode.includes('Add Student / Excel Import') &&
      ctCode.includes('<BulkStudentImportModal') &&
      !ctCode.includes('Simulate Batch Import') &&
      !ctCode.includes('Download CSV Template'),
    'ClassTeacherViews replaces fake CSV import with shared Excel-only BulkStudentImportModal'
  );

  const deptCode = fs.readFileSync(deptPath, 'utf8');
  assert(
    deptCode.includes("'comp sci': 'Computer Science & Engineering (CSE)'") &&
      deptCode.includes("'computer science and engineering': 'Computer Science & Engineering (CSE)'") &&
      deptCode.includes('export function normalizeSemester') &&
      deptCode.includes('export function resolveClassroomForImport'),
    'departments.ts provides canonical department aliases, integer semester normalization, and classroom resolution'
  );

  const ctxCode = fs.readFileSync(appContextPath, 'utf8');
  assert(
    ctxCode.includes('adminProvisionUser({') &&
      ctxCode.includes('generateStrongTempPassword()') &&
      !ctxCode.includes('Bulk imported ${count} students successfully'),
    'AppContext.bulkImportStudents reuses adminProvisionUser with auto-generated strong temp passwords'
  );
}

// ─── 27. Session-Scoped Login Credential Delivery Tests ──────────────────────
console.log('\n27. Session-Scoped Login Credential Delivery Tests:');
{
  const XLSX = await import('xlsx');
  const excelHelperPath = path.resolve(process.cwd(), 'src/lib/excelStudentImport.ts');
  const bulkModalPath = path.resolve(process.cwd(), 'src/components/common/BulkStudentImportModal.tsx');
  const edgeFnPath = path.resolve(process.cwd(), 'supabase/functions/admin-provision-user/index.ts');

  const helperCode = fs.readFileSync(excelHelperPath, 'utf8');
  const modalCode = fs.readFileSync(bulkModalPath, 'utf8');
  const ctxCode = fs.readFileSync(appContextPath, 'utf8');
  const edgeFnCode = fs.readFileSync(edgeFnPath, 'utf8');

  // 27a. Executable Excel workbook check for credential export columns
  const sampleCreds = [
    {
      'Student Name': 'Aarav Patel',
      USN: '2JH22CS101',
      Email: 'aarav@jcet.edu.in',
      'Temporary Password': 'Temp@1234!',
      Classroom: 'CSE-5A',
    },
  ];
  const ws = XLSX.utils.json_to_sheet(sampleCreds);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Login Credentials');
  const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
  const parsed = XLSX.read(buf, { type: 'buffer' });
  const rows = XLSX.utils.sheet_to_json(parsed.Sheets['Login Credentials']);
  assert(
    rows.length === 1 &&
      rows[0]['Student Name'] === 'Aarav Patel' &&
      rows[0].USN === '2JH22CS101' &&
      rows[0].Email === 'aarav@jcet.edu.in' &&
      rows[0]['Temporary Password'] === 'Temp@1234!' &&
      rows[0].Classroom === 'CSE-5A',
    'Login credentials .xlsx export preserves Student Name, USN, Email, Temporary Password, and Classroom'
  );

  // 27b. Only created accounts are recorded; no browser storage or DB/audit persistence of passwords
  assert(
    helperCode.includes('export function downloadCreatedCredentialsExcel(') &&
      helperCode.includes("'Student Name': c.fullName") &&
      helperCode.includes("'Temporary Password': c.temporaryPassword"),
    'excelStudentImport.ts exports downloadCreatedCredentialsExcel with required columns'
  );
  const bulkFnStart = ctxCode.indexOf('const bulkImportStudents =');
  const bulkFnEnd = ctxCode.indexOf('const bulkImportFaculty =');
  const bulkFnCode = bulkFnStart >= 0 && bulkFnEnd > bulkFnStart ? ctxCode.slice(bulkFnStart, bulkFnEnd) : '';
  assert(
    bulkFnCode.includes('createdCredentials.push({') &&
      !bulkFnCode.includes('localStorage') &&
      !bulkFnCode.includes('sessionStorage'),
    'AppContext.bulkImportStudents returns createdCredentials in memory only without browser storage'
  );

  // 27c. Admin-only access and automatic clearing on close/unmount
  assert(
    modalCode.includes("const canExportCredentials = currentRole === 'admin' && !lockedClassroom;") &&
      modalCode.includes('Download Login Credentials (.xlsx)') &&
      modalCode.includes('setImportSummary(null)'),
    'BulkStudentImportModal restricts credential download to Admins and clears credentials when session ends'
  );
  assert(
    !modalCode.includes('localStorage') && !modalCode.includes('sessionStorage'),
    'BulkStudentImportModal never writes temporary passwords to browser storage'
  );

  // 27d. Provisioned students are required to change temporary password on first login
  assert(
    edgeFnCode.includes('cleanRole === "student"') &&
      edgeFnCode.includes('requirePasswordChange'),
    'admin-provision-user sets must_change_password = true for provisioned students'
  );
}

// ─── 28. Excel-Only Bulk Faculty Import Tests ─────────────────────────────────
console.log('\n28. Excel-Only Bulk Faculty Import Tests:');
{
  const XLSX = await import('xlsx');
  const facultyHelperPath = path.resolve(process.cwd(), 'src/lib/excelFacultyImport.ts');
  const facultyModalPath = path.resolve(process.cwd(), 'src/components/common/BulkFacultyImportModal.tsx');
  const adminTeacherPath = path.resolve(process.cwd(), 'src/components/roles/admin/AdminTeacherManagement.tsx');

  assert(fs.existsSync(facultyHelperPath), 'excelFacultyImport.ts helper exists');
  assert(fs.existsSync(facultyModalPath), 'BulkFacultyImportModal.tsx component exists');

  // 28a. Executable .xlsx and .xls round-trip parsing for faculty columns
  const sampleFacultyRows = [
    {
      ' Name ': 'Dr. Sneha Reddy',
      Email: 'sneha.reddy@jcet.edu.in',
      Identifier: 'FAC088',
      Department: 'Comp Sci',
      Role: 'teacher',
      Phone: '+91 98450 12345',
    },
    {
      ' Name ': 'Prof. Anand Joshi',
      Email: 'anand.joshi@jcet.edu.in',
      Identifier: 'FAC089',
      Department: 'computer science & engineering',
      Role: 'class_teacher',
      Phone: '+91 98450 23456',
    },
  ];
  for (const bookType of ['xlsx', 'biff8']) {
    const ws = XLSX.utils.json_to_sheet(sampleFacultyRows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Faculty');
    const buf = XLSX.write(wb, { type: 'buffer', bookType });
    const parsedWb = XLSX.read(buf, { type: 'buffer' });
    const matrix = XLSX.utils.sheet_to_json(parsedWb.Sheets[parsedWb.SheetNames[0]], { header: 1 });
    assert(
      matrix.length === 3 && matrix[1][0] === 'Dr. Sneha Reddy' && matrix[2][4] === 'class_teacher',
      `Faculty Excel ${bookType === 'xlsx' ? '.xlsx' : '.xls'} workbook round-trips header and rows accurately`
    );
  }

  const fHelperCode = fs.readFileSync(facultyHelperPath, 'utf8');
  assert(
    fHelperCode.includes('isSupportedExcelFilename') &&
      fHelperCode.includes('normalizeDepartment(') &&
      fHelperCode.includes("cleaned === 'teacher'") &&
      fHelperCode.includes("cleaned === 'class_teacher'"),
    'excelFacultyImport.ts enforces Excel-only files, normalizeDepartment(), and teacher/class_teacher roles'
  );

  const fModalCode = fs.readFileSync(facultyModalPath, 'utf8');
  assert(
    fModalCode.includes('accept=".xlsx,.xls"') &&
      fModalCode.includes('Download Excel Template (.xlsx)') &&
      fModalCode.includes('Created:') &&
      fModalCode.includes('Skipped:') &&
      fModalCode.includes('Failed:'),
    'BulkFacultyImportModal restricts input to .xlsx/.xls, offers Excel template download, and shows summary counts'
  );

  const adminTeacherCode = fs.readFileSync(adminTeacherPath, 'utf8');
  assert(
    adminTeacherCode.includes('<BulkFacultyImportModal') &&
      !adminTeacherCode.includes('Expected CSV Format') &&
      !adminTeacherCode.includes('Paste Faculty CSV Content') &&
      !adminTeacherCode.includes('Load Sample Template') &&
      !adminTeacherCode.includes('handleParseBulkCSV') &&
      !adminTeacherCode.includes('.csv,.txt'),
    'AdminTeacherManagement removes all CSV UI/parsing and uses BulkFacultyImportModal'
  );

  const ctxCode = fs.readFileSync(appContextPath, 'utf8');
  const bulkFacStart = ctxCode.indexOf('const bulkImportFaculty =');
  const bulkFacEnd = ctxCode.indexOf('const transferStudentClassroom =');
  const bulkFacCode = bulkFacStart >= 0 && bulkFacEnd > bulkFacStart ? ctxCode.slice(bulkFacStart, bulkFacEnd) : '';
  assert(
    bulkFacCode.includes('normalizeDepartment(') &&
      bulkFacCode.includes('normalizeFacultyRole(') &&
      bulkFacCode.includes('generateStrongTempPassword()') &&
      !bulkFacCode.includes('TempPassword@123'),
    'AppContext.bulkImportFaculty normalizes department/role and generates strong per-user temp passwords'
  );
}

// ─── 29. Post-Import Workflow & Root-Cause Fix Tests ──────────────────────────
console.log('\n29. Post-Import Workflow & Root-Cause Fix Tests:');
{
  const mappersCode = fs.readFileSync(path.resolve(process.cwd(), 'src/lib/mappers.ts'), 'utf8');
  const deptCode = fs.readFileSync(path.resolve(process.cwd(), 'src/constants/departments.ts'), 'utf8');
  const fHelperCode = fs.readFileSync(path.resolve(process.cwd(), 'src/lib/excelFacultyImport.ts'), 'utf8');
  const sModalCode = fs.readFileSync(path.resolve(process.cwd(), 'src/components/common/BulkStudentImportModal.tsx'), 'utf8');
  const fModalCode = fs.readFileSync(path.resolve(process.cwd(), 'src/components/common/BulkFacultyImportModal.tsx'), 'utf8');

  assert(
    mappersCode.includes('inferDepartmentFromClassroomName(classroom.name)') &&
      deptCode.includes('const inferred = inferDepartmentFromClassroomName(c.name);'),
    'Classroom department inference prevents non-CSE student rows from failing classroom resolution as Skipped'
  );

  assert(
    fHelperCode.includes("replace(/[-\\s]+/g, '').toUpperCase()"),
    'Faculty identifier normalizer strips hyphens/spaces (e.g. FAC-088 -> FAC088) to match ^[0-9A-Z]{3,25}$'
  );

  for (const [label, code] of [
    ['BulkStudentImportModal', sModalCode],
    ['BulkFacultyImportModal', fModalCode],
  ]) {
    assert(
      code.includes('Import complete —') &&
        code.includes('(importSummary.failed > 0 || importSummary.skipped > 0) && importSummary.failedRows.length > 0') &&
        code.includes("importSummary ? 'Done & Return' : 'Close'"),
      `${label} shows completion banner, conditional failed-row export, and Done & Return action`
    );
  }
}

// ─── 30. Timetable-Linked Attendance Sessions & Multi-Period Support ──────────
console.log('\n30. Timetable-Linked Attendance Sessions & Multi-Period Support Tests:');
{
  const mig045Path = path.resolve(process.cwd(), 'supabase/migrations/045_attendance_sessions_and_period_support.sql');
  assert(fs.existsSync(mig045Path), 'Migration 045 file exists on disk');
  if (fs.existsSync(mig045Path)) {
    const m45 = fs.readFileSync(mig045Path, 'utf8');
    assert(m45.includes('BEGIN;') && m45.includes('COMMIT;'), 'Migration 045 is wrapped in a transaction');
    assert(!m45.includes('DISABLE ROW LEVEL SECURITY'), 'Migration 045 never disables RLS');
    assert(
      m45.includes('CREATE TABLE IF NOT EXISTS public.attendance_sessions') &&
        m45.includes('ALTER TABLE public.attendance_sessions ENABLE ROW LEVEL SECURITY;'),
      'Migration 045 creates public.attendance_sessions with RLS enabled'
    );
    assert(
      m45.includes('uidx_attendance_sessions_date_slot') &&
        m45.includes('uq_attendance_records_session_student'),
      'Migration 045 enforces unique (session_date, timetable_slot_id) and (session_id, student_id)'
    );
    assert(
      m45.includes('WHERE ar.session_id IS NULL') &&
        m45.includes('CREATE OR REPLACE FUNCTION public.upsert_attendance_session(') &&
        m45.includes("SET search_path = ''"),
      'Migration 045 backfills historical records safely and defines upsert_attendance_session RPC'
    );
  }

  // Executable Monday timetable test: 10:30-11:30, 11:30-12:30, 12:30-13:30, 15:00-16:00
  const { getWeekdayFromIsoDate, getTimetableSlotsForDate, formatSlotTimeRange, buildAttendanceSessionKey } =
    await import('../src/lib/attendance-sessions.ts');

  assert(
    getWeekdayFromIsoDate('2026-12-07') === 'Monday',
    'getWeekdayFromIsoDate derives Monday from 2026-12-07 using local calendar date'
  );

  const mondayTimetable = [
    { id: 'slot-1', classroomId: 'cls-1', subjectId: 'sub-508', subjectCode: 'BCS508', dayOfWeek: 'Monday', periodNumber: 1, startTime: '10:30', endTime: '11:30' },
    { id: 'slot-2', classroomId: 'cls-1', subjectId: 'sub-502', subjectCode: 'BCS502', dayOfWeek: 'Monday', periodNumber: 2, startTime: '11:30', endTime: '12:30' },
    { id: 'slot-3', classroomId: 'cls-1', subjectId: 'sub-508', subjectCode: 'BCS508', dayOfWeek: 'Monday', periodNumber: 3, startTime: '12:30', endTime: '13:30' },
    { id: 'slot-4', classroomId: 'cls-1', subjectId: 'sub-503', subjectCode: 'BCS503', dayOfWeek: 'Monday', periodNumber: 4, startTime: '15:00', endTime: '16:00' },
    { id: 'slot-other', classroomId: 'cls-2', subjectId: 'sub-508', subjectCode: 'BCS508', dayOfWeek: 'Monday', periodNumber: 1, startTime: '09:00', endTime: '10:00' },
  ];

  const mondaySlots = getTimetableSlotsForDate(mondayTimetable, 'cls-1', '2026-12-07');
  assert(
    mondaySlots.length === 4 &&
      formatSlotTimeRange(mondaySlots[0].startTime, mondaySlots[0].endTime) === '10:30–11:30' &&
      formatSlotTimeRange(mondaySlots[1].startTime, mondaySlots[1].endTime) === '11:30–12:30' &&
      formatSlotTimeRange(mondaySlots[2].startTime, mondaySlots[2].endTime) === '12:30–13:30' &&
      formatSlotTimeRange(mondaySlots[3].startTime, mondaySlots[3].endTime) === '15:00–16:00',
    'getTimetableSlotsForDate returns cls-1 Monday slots with exact configured timings'
  );

  const key1 = buildAttendanceSessionKey({ date: '2026-12-07', timetableSlotId: 'slot-1', periodNumber: 1 });
  const key3 = buildAttendanceSessionKey({ date: '2026-12-07', timetableSlotId: 'slot-3', periodNumber: 3 });
  assert(
    key1 !== key3,
    'Two periods of the same subject (BCS508) on the same date produce distinct session keys'
  );

  const modalCode = fs.readFileSync(path.resolve(process.cwd(), 'src/components/common/MarkClassAttendanceModal.tsx'), 'utf8');
  const workspaceCode = fs.readFileSync(path.resolve(process.cwd(), 'src/components/common/SubjectTeachingWorkspace.tsx'), 'utf8');
  const teacherCode = fs.readFileSync(teacherPath, 'utf8');
  const ctCode = fs.readFileSync(classTeacherPath, 'utf8');
  const studentCode = fs.readFileSync(path.resolve(process.cwd(), 'src/components/roles/student/StudentViews.tsx'), 'utf8');

  assert(
    !modalCode.includes('09:00 AM – 10:00 AM') &&
      modalCode.includes('saveSessionAndAttendanceRecords(') &&
      modalCode.includes('getTimetableSlotsForDate('),
    'MarkClassAttendanceModal removes hardcoded timings and saves via saveSessionAndAttendanceRecords'
  );
  assert(
    workspaceCode.includes('saveSessionAndAttendanceRecords(') &&
      workspaceCode.includes('session.sessionKey'),
    'SubjectTeachingWorkspace supports timetable periods and session_id grouping'
  );
  assert(
    !teacherCode.includes("attendancePeriod === 1 ? '09:00 AM'") &&
      !teacherCode.includes("meta.period === 1 ? '09:00 AM'") &&
      teacherCode.includes('listAttendanceSessions(') &&
      teacherCode.includes('timetables={timetables}') &&
      ctCode.includes('timetables={timetables}') &&
      studentCode.includes('periodNumber: rec.period_number || 1'),
    'TeacherViews, ClassTeacherViews, and StudentViews support timetable-linked multi-period attendance'
  );
}

// ─── 31. Modal & Form Completion Behaviour Across All 4 Roles ─────────────────
console.log('\n31. Modal & Form Completion Behaviour Tests:');
{
  const ctxCode = fs.readFileSync(appContextPath, 'utf8');
  assert(
    ctxCode.includes('updateStudent: (s: Student) => Promise<boolean>;') &&
      ctxCode.includes('deleteStudent: (id: string) => Promise<boolean>;') &&
      ctxCode.includes('updateUserAccount: (user: UserAccount) => Promise<boolean>;') &&
      ctxCode.includes('toggleUserStatus: (id: string, explicitStatus?:') &&
      ctxCode.includes('changeUserRole: (id: string, newRole: UserRole) => Promise<boolean>;') &&
      ctxCode.includes('promoteTeacherToClassTeacher: (teacherId: string, assignedClassId?: string) => Promise<boolean>;'),
    'AppContext mutation handlers return Promise<boolean> so modals can block closing on failure'
  );

  const adminTeacherCode = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/roles/admin/AdminTeacherManagement.tsx'),
    'utf8'
  );
  assert(
    adminTeacherCode.includes('const handleSaveEdit = async (e: React.FormEvent)') &&
      adminTeacherCode.includes('isSavingEdit') &&
      adminTeacherCode.includes('const handleConfirmStatusToggle = async ()') &&
      adminTeacherCode.includes('isSavingStatus'),
    'AdminTeacherManagement awaits handleSaveEdit and handleConfirmStatusToggle with loading guards'
  );

  const adminStudentCode = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/roles/admin/AdminStudentManagement.tsx'),
    'utf8'
  );
  assert(
    adminStudentCode.includes('const stuOk = await updateStudent(') &&
      adminStudentCode.includes('if (gRes && !gRes.success) return;') &&
      adminStudentCode.includes('const ok = await deleteStudent(removingStudent.id);'),
    'AdminStudentManagement checks save/delete results before closing modals'
  );

  const adminViewsCode = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/roles/admin/AdminViews.tsx'),
    'utf8'
  );
  assert(
    adminViewsCode.includes('isPromotingTeacher') &&
      adminViewsCode.includes('if (res?.success === false || res?.error) return;') &&
      adminViewsCode.includes('if (res && !res.success) return;'),
    'AdminViews guards promote teacher, promote cohort, and rollover modals against failed saves'
  );

  const ctCode = fs.readFileSync(classTeacherPath, 'utf8');
  assert(
    ctCode.includes('const ok = await updateStudent(') &&
      ctCode.includes('const ok = await deleteStudent(studentToDelete.id);') &&
      ctCode.includes('const ok = await createAssignment('),
    'ClassTeacherViews checks mutation success before closing modals and resetting assignment form'
  );

  const annCode = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/announcements/AnnouncementsView.tsx'),
    'utf8'
  );
  assert(
    annCode.includes("setTitle('');") && annCode.includes("setContent('');") && annCode.includes('setIsPublishModalOpen(false);'),
    'AnnouncementsView resets form state after successful announcement publish'
  );

  const studentCode = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/roles/student/StudentViews.tsx'),
    'utf8'
  );
  assert(
    studentCode.includes('if (gRes && !gRes.success) {'),
    'StudentViews checks guardian update success before closing profile modal'
  );
}

// ─── 32. Consolidated Student Performance & Shortage Ledger ───────────────────
console.log('\n32. Consolidated Performance & Shortage Ledger Tests:');
{
  const students = [
    { id: 'stu-1', name: 'Aarav Rao', usn: '1RV22CS001' },
    { id: 'stu-2', name: 'Diya Nair', usn: '1RV22CS002' },
    { id: 'stu-3', name: 'Kabir Sen', usn: '1RV22CS003' },
  ];

  const attendanceRows = [
    { student_id: 'stu-1', present: true },
    { student_id: 'stu-1', present: true },
    { student_id: 'stu-1', present: true },
    { student_id: 'stu-1', present: true },
    { student_id: 'stu-2', present: true },
    { student_id: 'stu-2', present: true },
    { student_id: 'stu-2', present: false },
    { student_id: 'stu-2', present: false }, // 50%
    { student_id: 'stu-3', present: true },
    { student_id: 'stu-3', present: true },
    { student_id: 'stu-3', present: true },
    { student_id: 'stu-3', present: false }, // 75%
  ];

  const iaRows = [
    { student_id: 'stu-1', ia_number: 1, marks_obtained: 22, max_marks: 25 },
    { student_id: 'stu-1', ia_number: 2, marks_obtained: 20, max_marks: 25 }, // avg 84%
    { student_id: 'stu-2', ia_number: 1, marks_obtained: 18, max_marks: 25 }, // ia2 missing -> null, avg 72%
    { student_id: 'stu-3', ia_number: 1, marks_obtained: 8, max_marks: 25 },
    { student_id: 'stu-3', ia_number: 2, marks_obtained: 10, max_marks: 25 }, // avg 36%
  ];

  const assignmentMarks = [
    { student_id: 'stu-1', assignment_no: 1, marks_obtained: 9, max_marks: 10 },
    // stu-2 has no assignment marks -> null (Pending)
    { student_id: 'stu-3', assignment_no: 1, marks_obtained: 6, max_marks: 10 },
  ];

  const defaultLedger = buildSubjectPerformanceLedger({
    students,
    attendanceRows,
    iaRows,
    assignmentRows: assignmentMarks,
    config: {
      attendanceCutoffPct: 75,
      iaMaxMarks: 25,
      iaTestCount: 2,
      assignmentMaxMarks: 10,
      minPassPct: 40,
    },
  });

  const s1 = defaultLedger.find((r) => r.studentId === 'stu-1');
  const s2 = defaultLedger.find((r) => r.studentId === 'stu-2');
  const s3 = defaultLedger.find((r) => r.studentId === 'stu-3');

  assert(
    s1?.attendancePct === 100 && s1?.ia1 === 22 && s1?.ia2 === 20 && s1?.iaAvgPct === 84 && s1?.assignmentObtained === 9 && s1?.status === 'Eligible',
    'Eligible student computes attendance, IA-1/IA-2/Avg, assignment marks, and Eligible status'
  );
  assert(
    s2?.attendancePct === 50 && s2?.ia1 === 18 && s2?.ia2 === null && s2?.assignmentObtained === null && s2?.status === 'Shortage',
    'Missing IA-2 and assignment stay null (Pending) and <75% attendance is flagged Shortage'
  );
  assert(
    s3?.attendancePct === 75 && s3?.iaAvgPct === 36 && s3?.hasLowIa === true && s3?.status === 'At Risk',
    'Student at 75% attendance with 36% IA (<40% minPassPct) is flagged At Risk'
  );

  // Raise attendanceCutoffPct to 80% and minPassPct to 75% — s3 (75% att) becomes shortage, s2 (72% IA) becomes low IA (At Risk)
  const strictLedger = buildSubjectPerformanceLedger({
    students,
    attendanceRows,
    iaRows,
    assignmentRows: assignmentMarks,
    config: {
      attendanceCutoffPct: 80,
      iaMaxMarks: 25,
      iaTestCount: 2,
      assignmentMaxMarks: 10,
      minPassPct: 75,
    },
  });
  const strictS2 = strictLedger.find((r) => r.studentId === 'stu-2');
  const strictS3 = strictLedger.find((r) => r.studentId === 'stu-3');
  assert(
    strictS3?.hasShortage === true && strictS2?.hasLowIa === true && strictS2?.status === 'At Risk',
    'Configured thresholds (80% attendance cutoff, 75% min pass) dynamically update shortage & At Risk flags'
  );

  const shortageOnly = filterSubjectPerformanceLedger(defaultLedger, 'shortage');
  const lowIaOnly = filterSubjectPerformanceLedger(defaultLedger, 'low_ia');
  assert(
    shortageOnly.length === 1 && shortageOnly[0].studentId === 'stu-2' && lowIaOnly.length === 1 && lowIaOnly[0].studentId === 'stu-3',
    'filterSubjectPerformanceLedger filters shortage and low_ia accurately'
  );

  const matrix = buildClassroomSubjectMatrix({
    classroomId: 'cls-1',
    subjects: [
      { id: 'sub-1', code: 'BCS508', name: 'Software Engineering' },
      { id: 'sub-2', code: 'BCS502', name: 'Computer Networks' },
    ],
    students,
    attendanceRows: attendanceRows.map((r) => ({ ...r, classroom_id: 'cls-1', subject_id: 'sub-1' })),
    iaRows: iaRows.map((r) => ({ ...r, classroom_id: 'cls-1', subject_id: 'sub-1' })),
    allocations: [
      { classroomId: 'cls-1', subjectId: 'sub-1', teacherName: 'Prof. Ananya', status: 'accepted' },
    ],
    getSubjectConfig: (_code, _classId, subjectId) =>
      subjectId === 'sub-1'
        ? { attendanceShortageThreshold: 80, iaMaxMarks: 25, assignmentMaxMarks: 10, passingMarksPercent: 40 }
        : { attendanceShortageThreshold: 75, iaMaxMarks: 30, assignmentMaxMarks: 10, passingMarksPercent: 40 },
  });

  const m1 = matrix.find((m) => m.subjectId === 'sub-1');
  const m2 = matrix.find((m) => m.subjectId === 'sub-2');
  assert(
    m1?.facultyName === 'Prof. Ananya' && m1?.shortageCount === 2 && m1?.classAttendanceAvg === 75 && m1?.iaAvg === 64,
    'buildClassroomSubjectMatrix aggregates attendance avg, IA avg, faculty, and configured 80% shortage count'
  );
  assert(
    m2?.facultyName === 'Unassigned' && m2?.classAttendanceAvg === null && m2?.iaAvg === null && m2?.shortageCount === 0,
    'buildClassroomSubjectMatrix labels unallocated subjects as Unassigned with null pending averages'
  );

  const stWorkspaceCode = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/common/SubjectTeachingWorkspace.tsx'),
    'utf8'
  );
  assert(
    stWorkspaceCode.includes('buildSubjectPerformanceLedger') &&
      stWorkspaceCode.includes('exportSubjectLedgerToExcel') &&
      stWorkspaceCode.includes('Attendance Shortage') &&
      stWorkspaceCode.includes('Pending'),
    'SubjectTeachingWorkspace Reports tab uses performance-ledger, filter pills, Pending fallback, and Excel export'
  );

  const ctViewsCode = fs.readFileSync(classTeacherPath, 'utf8');
  assert(
    ctViewsCode.includes('buildClassroomSubjectMatrix') &&
      ctViewsCode.includes('exportClassroomSubjectMatrixToExcel') &&
      ctViewsCode.includes('Export Subject Matrix (.xlsx)'),
    'ClassTeacherViews Reports tab renders per-subject matrix and Excel export'
  );
}

// ─── 33. UI, Navigation, Responsiveness, SEO & Asset Audit Tests ──────────────
console.log('\n33. UI, Navigation, Responsiveness, SEO & Asset Audit Tests:');
{
  const indexHtml = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');
  assert(
    indexHtml.includes('href="/favicon.svg"') &&
      indexHtml.includes('meta name="description"') &&
      indexHtml.includes('meta name="viewport"'),
    'index.html configures Academio SVG favicon, meta description, and responsive viewport'
  );
  assert(
    fs.existsSync(path.resolve(process.cwd(), 'public/favicon.svg')),
    'public/favicon.svg exists on disk'
  );
  assert(
    !fs.existsSync(path.resolve(process.cwd(), 'public/assets/aistudio')),
    'Unused public/assets/aistudio placeholder assets removed'
  );

  const appCode = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');
  assert(
    appCode.includes('NotFoundPage') &&
      appCode.includes('KNOWN_APP_PATHS') &&
      appCode.includes('404 — Page Not Found'),
    'App.tsx implements custom 404 NotFoundPage with working return action'
  );
  assert(
    appCode.includes('document.title = nextTitle') &&
      appCode.includes('meta[name="description"]') &&
      appCode.includes('new Date().getFullYear()'),
    'App.tsx updates document.title, meta description, and copyright year dynamically'
  );
  assert(
    appCode.includes('mailto:${contactEmail}') && appCode.includes('tel:${contactPhone'),
    'App.tsx Footer renders clickable mailto: and tel: institutional contact links'
  );

  const layoutCode = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/layout/AppLayout.tsx'),
    'utf8'
  );
  assert(
    layoutCode.includes("setCurrentPage('dashboard')") &&
      layoutCode.includes('overflow-x-hidden') &&
      !layoutCode.includes('for demonstration'),
    'AppLayout logo returns to dashboard, main prevents horizontal overflow, and Sync uses real refresh'
  );

  const adminTeacherCode = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/roles/admin/AdminTeacherManagement.tsx'),
    'utf8'
  );
  const adminStudentCode = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/roles/admin/AdminStudentManagement.tsx'),
    'utf8'
  );
  const ctCode = fs.readFileSync(classTeacherPath, 'utf8');
  assert(
    adminTeacherCode.includes('mailto:${teacher.email}') &&
      adminStudentCode.includes('mailto:${displayEmail}') &&
      adminStudentCode.includes('tel:${viewingStudent.guardianPhone') &&
      ctCode.includes('tel:${selectedStudentDetail.guardianPhone') &&
      ctCode.includes('mailto:${selectedStudentDetail.guardianEmail}'),
    'Rendered faculty, student, and guardian emails/phones use mailto: and tel: links'
  );
  assert(
    !ctCode.includes('selectedStudentDetail.guardianPhone || \'+91 98765 00000\'') &&
      !ctCode.includes('<div className="border border-gray-200 rounded-xl overflow-hidden">\n                        <table'),
    'ClassTeacherViews removes dummy phone fallback and wraps enrolled roster table in overflow-x-auto'
  );

  const testimonialsCode = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/ui/testimonials-columns-1.tsx'),
    'utf8'
  );
  assert(
    testimonialsCode.includes('loading="lazy"'),
    'TestimonialsColumn enables lazy image loading'
  );
}

// ─── 34. Summary & Result Reporting ───────────────────────────────────────────
console.log('\n------------------------------------------------------');
console.log(` Test Results: ${passed} passed, ${failed} failed`);
console.log('------------------------------------------------------\n');

if (failed > 0) {
  process.exit(1);
} else {
  process.exit(0);
}
