/**
 * Database type definitions generated from the Academio schema.
 *
 * These types mirror the tables and functions defined in
 * supabase/migrations/001_initial_schema.sql exactly.
 *
 * HOW TO KEEP IN SYNC:
 *   Run `npx supabase gen types typescript --project-id <ref> > src/lib/supabase/types.ts`
 *   after every migration to regenerate automatically.
 */

export type UserRole = 'admin' | 'class_teacher' | 'subject_teacher' | 'student';

// ─── Row types (what you get back from SELECT) ───────────────────────────────

export type ProfileRow = {
  id: string;             // uuid – matches auth.users.id
  display_name: string;
  avatar_url: string | null;
  role: UserRole;
  department: string | null;
  usn: string | null;
  phone: string | null;
  college: string | null;
  semester: number | null;
  section: string | null;
  status: 'active' | 'suspended' | 'inactive';
  created_at: string;     // ISO-8601 timestamptz
  updated_at: string;
};

export type ClassroomRow = {
  id: string;
  name: string;
  semester: string;
  section: string;
  academic_year: string;
  // join_code is intentionally NOT listed here because the
  // authenticated role is not granted SELECT on that column.
  status: 'active' | 'inactive';
  created_at: string;
  updated_at: string;
};

export type SubjectRow = {
  id: string;
  name: string;
  code: string;
  created_at: string;
  updated_at: string;
};

export type ClassTeacherAssignmentRow = {
  classroom_id: string;
  teacher_id: string;
  assigned_at: string;
};

export type SubjectTeacherAssignmentRow = {
  classroom_id: string;
  subject_id: string;
  teacher_id: string;
  assigned_at: string;
};

export type StudentEnrollmentRow = {
  classroom_id: string;
  student_id: string;
  enrolled_at: string;
};

export type JoinRequestRow = {
  id: string;
  classroom_id: string;
  student_id: string;
  status: 'pending' | 'approved' | 'rejected';
  requested_at: string;
  responded_at: string | null;
};

export type AttendanceRecordRow = {
  id: string;
  classroom_id: string;
  subject_id: string;
  date_attended: string;   // date – ISO-8601 "YYYY-MM-DD"
  student_id: string;
  present: boolean;
  recorded_by: string | null;
  recorded_at: string;
};

export type IAMarkRow = {
  id: string;
  classroom_id: string;
  subject_id: string;
  ia_number: number;
  max_marks: number;
  student_id: string;
  marks_obtained: number;
  entered_by: string | null;
  entered_at: string;
};

export type AssignmentMarkRow = {
  id: string;
  classroom_id: string;
  subject_id: string;
  assignment_no: number;
  max_marks: number;
  student_id: string;
  marks_obtained: number;
  entered_by: string | null;
  entered_at: string;
};

export type AuditLogRow = {
  id: string;
  action: string;
  target_resource: string;
  details: string;
  performed_by: string | null;
  performer_name: string;
  performer_role: string;
  status: 'success' | 'warning' | 'info' | 'error';
  created_at: string;
};

export type CorrectionRequestRow = {
  id: string;
  classroom_id: string;
  subject_id: string;
  student_id: string;
  request_type: 'attendance' | 'ia_marks' | 'assignment_marks';
  item_reference: string | null;
  original_value: string;
  requested_value: string;
  reason: string;
  status: 'pending' | 'approved' | 'rejected';
  created_at: string;
  reviewed_by: string | null;
  reviewed_at: string | null;
  resolution_note: string | null;
};

export type CorrectionRequestInsert = {
  classroom_id: string;
  subject_id: string;
  student_id: string;
  request_type: 'attendance' | 'ia_marks' | 'assignment_marks';
  item_reference?: string | null;
  original_value: string;
  requested_value: string;
  reason: string;
};

export {
  PROFILE_SELECT_FIELDS_CORE,
  PROFILE_SELECT_FIELDS_FULL,
  PROFILE_SELECT_FIELDS,
} from './profile-helpers';

/**
 * Permitted profile self-update payload for authenticated students.
 * Institutional fields (college, department, semester, section) and roles
 * are strictly admin-controlled in the database and rejected by PostgreSQL.
 */
export type StudentProfileUpdates = {
  display_name?: string;
  avatar_url?: string;
  phone?: string | null;
  usn?: string | null;
};

/**
 * Administrative profile updates for institutional affiliations.
 * Dispatched via the secure admin_update_profile RPC.
 */
export type AdminProfileUpdates = {
  display_name?: string | null;
  phone?: string | null;
  college?: string | null;
  department?: string | null;
  semester?: number | null;
  section?: string | null;
  usn?: string | null;
  role?: UserRole | null;
};

/**
 * Permitted student contact updates for coordinators (Class Teachers).
 * Dispatched via the secure coordinator_update_student_profile RPC.
 */
export type CoordinatorStudentProfileUpdates = {
  display_name?: string | null;
  phone?: string | null;
};

/**
 * Minimal returned student profile payload from coordinator_update_student_profile RPC.
 * Strictly limits exposure to contact and identity basics without leaking institutional records.
 */
export type CoordinatorStudentProfileResult = {
  id: string;
  display_name: string;
  phone: string | null;
  updated_at: string;
};

/**
 * Payload sent to the admin-provision-user Edge Function.
 */
export interface AdminProvisionUserPayload {
  email: string;
  name: string;
  role: UserRole;
  department?: string | null;
  phone?: string | null;
  identifier?: string | null;
  assignedClassId?: string | null;
  sendInvite?: boolean;
  password?: string | null;
}

/**
 * Result returned by the admin-provision-user Edge Function.
 */
export interface ProvisionedUserResult {
  id: string;
  email: string;
  name: string;
  identifier: string;
  role: UserRole;
  department?: string | null;
  status: 'active' | 'suspended' | 'inactive';
  assignedClassId?: string | null;
  inviteLink?: string | null;
}

export type ProfileUpdates = StudentProfileUpdates & {
  department?: string | null;
  college?: string | null;
  semester?: number | null;
  section?: string | null;
};

// ─── Insert / Update types ────────────────────────────────────────────────────

export type ProfileInsert = Omit<
  ProfileRow,
  'created_at' | 'updated_at' | 'department' | 'usn' | 'phone' | 'college' | 'semester' | 'section'
> & {
  department?: string | null;
  usn?: string | null;
  phone?: string | null;
  college?: string | null;
  semester?: number | null;
  section?: string | null;
};
export type ProfileUpdate = Partial<Omit<ProfileRow, 'id' | 'created_at' | 'updated_at' | 'role'>>;

export type ClassroomInsert = Omit<ClassroomRow, 'id' | 'created_at' | 'updated_at' | 'status'> & {
  join_code: string;
  status?: 'active' | 'inactive';
};
export type ClassroomUpdate = Partial<Omit<ClassroomRow, 'id' | 'created_at' | 'updated_at'>>;

export type SubjectInsert = Omit<SubjectRow, 'id' | 'created_at' | 'updated_at'>;
export type SubjectUpdate = Partial<Omit<SubjectRow, 'id' | 'created_at' | 'updated_at'>>;

export type AttendanceRecordInsert = Omit<AttendanceRecordRow, 'id' | 'recorded_at'> & {
  id?: string;
  recorded_at?: string;
};
export type AttendanceRecordUpdate = Pick<AttendanceRecordRow, 'present'>;

export type IAMarkInsert = Omit<IAMarkRow, 'id' | 'entered_at'> & {
  id?: string;
  entered_at?: string;
};
export type IAMarkUpdate = Pick<IAMarkRow, 'marks_obtained'>;

export type AssignmentMarkInsert = Omit<AssignmentMarkRow, 'id' | 'entered_at'> & {
  id?: string;
  entered_at?: string;
};
export type AssignmentMarkUpdate = Pick<AssignmentMarkRow, 'marks_obtained'>;

export type AuditLogInsert = Omit<AuditLogRow, 'id' | 'created_at'> & {
  id?: string;
  created_at?: string;
};

export type AcademicConfigRow = {
  id: number;
  min_attendance_percent: number;
  attendance_warning_percent: number;
  attendance_critical_percent: number;
  ia_warning_threshold_percent: number;
  academic_year: string;
  semester_type: 'Odd' | 'Even';
  alert_evaluation_frequency: 'Daily' | 'Weekly' | 'Realtime';
  auto_notify_mentors: boolean;
  created_at: string;
  updated_at: string;
};

export type AcademicConfigUpdate = Partial<Omit<AcademicConfigRow, 'id' | 'created_at' | 'updated_at'>>;

// ─── Supabase Database shape (used by createClient<Database>) ────────────────

export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: ProfileRow;
        Insert: ProfileInsert;
        Update: ProfileUpdate;
        Relationships: [];
      };
      classrooms: {
        Row: ClassroomRow;
        Insert: ClassroomInsert;
        Update: ClassroomUpdate;
        Relationships: [];
      };
      subjects: {
        Row: SubjectRow;
        Insert: SubjectInsert;
        Update: SubjectUpdate;
        Relationships: [];
      };
      class_teacher_assignments: {
        Row: ClassTeacherAssignmentRow;
        Insert: Omit<ClassTeacherAssignmentRow, 'assigned_at'>;
        Update: never;
        Relationships: [];
      };
      subject_teacher_assignments: {
        Row: SubjectTeacherAssignmentRow;
        Insert: Omit<SubjectTeacherAssignmentRow, 'assigned_at'>;
        Update: never;
        Relationships: [];
      };
      student_enrollments: {
        Row: StudentEnrollmentRow;
        Insert: Omit<StudentEnrollmentRow, 'enrolled_at'>;
        Update: never;
        Relationships: [];
      };
      join_requests: {
        Row: JoinRequestRow;
        Insert: Omit<JoinRequestRow, 'id' | 'requested_at' | 'responded_at'>;
        Update: Partial<Pick<JoinRequestRow, 'status' | 'responded_at'>>;
        Relationships: [];
      };
      attendance_records: {
        Row: AttendanceRecordRow;
        Insert: AttendanceRecordInsert;
        Update: AttendanceRecordUpdate;
        Relationships: [];
      };
      ia_marks: {
        Row: IAMarkRow;
        Insert: IAMarkInsert;
        Update: IAMarkUpdate;
        Relationships: [];
      };
      assignment_marks: {
        Row: AssignmentMarkRow;
        Insert: AssignmentMarkInsert;
        Update: AssignmentMarkUpdate;
        Relationships: [];
      };
      audit_logs: {
        Row: AuditLogRow;
        Insert: AuditLogInsert;
        Update: never;
        Relationships: [];
      };
      correction_requests: {
        Row: CorrectionRequestRow;
        Insert: CorrectionRequestInsert;
        Update: Partial<Pick<CorrectionRequestRow, 'status' | 'reviewed_by' | 'reviewed_at' | 'resolution_note'>>;
        Relationships: [];
      };
      academic_config: {
        Row: AcademicConfigRow;
        Insert: Omit<AcademicConfigRow, 'created_at' | 'updated_at'> & { id?: number };
        Update: AcademicConfigUpdate;
        Relationships: [];
      };
    };
    Views: {
      classrooms_public: {
        Row: Omit<ClassroomRow, 'status'> & { status: 'active' };
        Relationships: [];
      };
    };
    Functions: {
      current_app_role: {
        Args: Record<string, never>;
        Returns: UserRole | null;
      };
      is_class_teacher_of: {
        Args: { p_classroom_id: string };
        Returns: boolean;
      };
      is_subject_teacher_of: {
        Args: { p_classroom_id: string; p_subject_id: string };
        Returns: boolean;
      };
      is_subject_teacher_in_classroom: {
        Args: { p_classroom_id: string };
        Returns: boolean;
      };
      is_student_enrolled: {
        Args: { p_classroom_id: string; p_student_id?: string };
        Returns: boolean;
      };
      can_view_profile: {
        Args: { p_profile_id: string };
        Returns: boolean;
      };
      request_classroom_join: {
        Args: { p_join_code: string };
        Returns: string; // uuid of the join_request
      };
      respond_to_join_request: {
        Args: { p_request_id: string; p_decision: 'approved' | 'rejected' };
        Returns: void;
      };
      respond_to_correction_request: {
        Args: {
          p_request_id: string;
          p_decision: 'approved' | 'rejected';
          p_note: string;
        };
        Returns: void;
      };
      admin_update_profile: {
        Args: {
          p_target_user_id: string;
          p_college?: string | null;
          p_department?: string | null;
          p_semester?: number | null;
          p_section?: string | null;
          p_usn?: string | null;
          p_role?: string | null;
          p_display_name?: string | null;
          p_phone?: string | null;
        };
        Returns: ProfileRow;
      };
      coordinator_update_student_profile: {
        Args: {
          p_target_user_id: string;
          p_phone?: string | null;
          p_display_name?: string | null;
        };
        Returns: CoordinatorStudentProfileResult;
      };
      admin_update_user_role: {
        Args: {
          p_target_user_id: string;
          p_new_role: string;
        };
        Returns: ProfileRow;
      };
      admin_toggle_user_status: {
        Args: {
          p_target_user_id: string;
          p_new_status: string;
        };
        Returns: ProfileRow;
      };
      admin_create_classroom: {
        Args: {
          p_name: string;
          p_semester: string;
          p_section: string;
          p_academic_year: string;
          p_join_code?: string | null;
          p_class_teacher_id?: string | null;
        };
        Returns: Record<string, unknown>;
      };
      admin_create_subject: {
        Args: {
          p_name: string;
          p_code: string;
        };
        Returns: SubjectRow;
      };
      admin_assign_subject_teacher: {
        Args: {
          p_classroom_id: string;
          p_subject_id: string;
          p_teacher_id: string;
        };
        Returns: SubjectTeacherAssignmentRow;
      };
      admin_remove_subject_teacher: {
        Args: {
          p_classroom_id: string;
          p_subject_id: string;
          p_teacher_id: string;
        };
        Returns: boolean;
      };
      admin_update_academic_config: {
        Args: {
          p_min_attendance_percent?: number | null;
          p_attendance_warning_percent?: number | null;
          p_attendance_critical_percent?: number | null;
          p_ia_warning_threshold_percent?: number | null;
          p_academic_year?: string | null;
          p_semester_type?: string | null;
          p_alert_evaluation_frequency?: string | null;
          p_auto_notify_mentors?: boolean | null;
        };
        Returns: AcademicConfigRow;
      };
      log_audit_event: {
        Args: {
          p_action: string;
          p_target_resource: string;
          p_details: string;
          p_status?: string;
        };
        Returns: AuditLogRow;
      };
    };
    Enums: Record<string, never>;
  };
}

