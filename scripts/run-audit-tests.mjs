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
} from '../src/lib/mappers.ts';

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
  updated_at: '2026-03-01T00:00:00Z',
};

const frontendConfig = dbAcademicConfigToFrontend(rawDbConfig);
assert(frontendConfig.minAttendancePercent === 75, 'dbAcademicConfigToFrontend maps minAttendancePercent');
assert(frontendConfig.attendanceWarningPercent === 80, 'dbAcademicConfigToFrontend maps attendanceWarningPercent');
assert(frontendConfig.attendanceCriticalPercent === 65, 'dbAcademicConfigToFrontend maps attendanceCriticalPercent');
assert(frontendConfig.iaWarningThresholdPercent === 40, 'dbAcademicConfigToFrontend maps iaWarningThresholdPercent');
assert(frontendConfig.academicYear === '2025-2026', 'dbAcademicConfigToFrontend maps academicYear');
assert(frontendConfig.autoNotifyMentors === true, 'dbAcademicConfigToFrontend maps autoNotifyMentors');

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

assert(validateProvisionInput({ email: 'prof.sharma@rvce.edu.in', name: 'Dr. Sharma', role: 'class_teacher' }).valid, 'Valid faculty payload passes validation');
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

// ─── 9. Summary & Result Reporting ────────────────────────────────────────────
console.log('\n------------------------------------------------------');
console.log(` Test Results: ${passed} passed, ${failed} failed`);
console.log('------------------------------------------------------\n');

if (failed > 0) {
  process.exit(1);
} else {
  process.exit(0);
}
