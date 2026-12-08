import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const DEFAULT_ALLOWED_ORIGINS = [
  "https://academio-web.vercel.app",
  "http://localhost:3000",
  "http://localhost:5173",
  "http://127.0.0.1:3000",
  "http://127.0.0.1:5173",
];

/**
 * Validate request Origin against the explicit production/localhost allowlist
 * combined with ALLOWED_ORIGIN / ALLOWED_ORIGINS environment variables.
 * Returns the exact matching request origin, or null if unapproved.
 * Strictly avoids wildcard (*) and unverified request-origin reflection.
 */
function getApprovedOrigin(req: Request): string | null {
  const rawOrigin = req.headers.get("Origin");
  if (!rawOrigin || !rawOrigin.trim()) {
    return null;
  }

  const normalizedOrigin = rawOrigin.trim().replace(/\/+$/, "").toLowerCase();
  const envOrigins = [
    Deno.env.get("ALLOWED_ORIGIN") || "",
    Deno.env.get("ALLOWED_ORIGINS") || "",
  ]
    .join(",")
    .split(",")
    .map((o) => o.trim().replace(/\/+$/, "").toLowerCase())
    .filter(Boolean);

  const allowedSet = new Set([
    ...DEFAULT_ALLOWED_ORIGINS.map((o) => o.toLowerCase()),
    ...envOrigins,
  ]);

  if (allowedSet.has(normalizedOrigin)) {
    return rawOrigin.trim().replace(/\/+$/, "");
  }
  return null;
}

/**
 * Build CORS headers.
 * Emits Access-Control-Allow-Origin ONLY when an origin is approved.
 * If origin is unapproved, returns an empty header map.
 */
function buildCorsHeaders(approvedOrigin: string | null): Record<string, string> {
  if (!approvedOrigin) {
    return {};
  }
  return {
    "Access-Control-Allow-Origin": approvedOrigin,
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin",
  };
}

interface ProvisionRequest {
  email: string;
  name: string;
  role: "admin" | "class_teacher" | "subject_teacher" | "student";
  department?: string | null;
  phone?: string | null;
  identifier?: string | null;
  assignedClassId?: string | null;
  sendInvite?: boolean;
  password?: string | null;
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const IDENTIFIER_REGEX = /^[0-9A-Z]{3,25}$/;

/**
 * Safely delete an Auth user as a compensating rollback transaction.
 */
async function rollbackAuthUser(adminClient: any, userId: string): Promise<boolean> {
  try {
    const { error: deleteErr } = await adminClient.auth.admin.deleteUser(userId);
    if (deleteErr) {
      console.error(`[admin-provision-user] Cleanup error deleting auth user ${userId}:`, deleteErr.message);
      return false;
    }
    return true;
  } catch (cleanupEx) {
    console.error(`[admin-provision-user] Unexpected exception deleting auth user ${userId}:`, cleanupEx);
    return false;
  }
}

serve(async (req: Request) => {
  const rawOrigin = req.headers.get("Origin");
  const approvedOrigin = getApprovedOrigin(req);
  const corsHeaders = buildCorsHeaders(approvedOrigin);

  // 1. Strict Origin verification: if Origin is sent, it MUST be on the allowlist
  if (rawOrigin && !approvedOrigin) {
    return new Response(
      JSON.stringify({ error: "Forbidden: Origin not allowed by CORS policy." }),
      { status: 403, headers: { "Content-Type": "application/json" } }
    );
  }

  // 2. Handle CORS preflight (OPTIONS)
  if (req.method === "OPTIONS") {
    if (!approvedOrigin) {
      return new Response("Forbidden: Origin not allowed", { status: 403 });
    }
    return new Response("ok", { status: 200, headers: corsHeaders });
  }

  // 3. Reject non-POST HTTP methods
  if (req.method !== "POST") {
    return new Response(
      JSON.stringify({ error: "Method not allowed. Use POST." }),
      { status: 405, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }

  let adminClient: any = null;
  let newUserId: string | null = null;
  let isProvisionComplete = false;

  try {
    // 4. Validate Authorization header
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(
        JSON.stringify({ error: "Missing Authorization header" }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
    const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
    const supabaseServiceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";

    // Finding 2 fix: Validate all required environment variables including SUPABASE_ANON_KEY
    if (!supabaseUrl || !supabaseAnonKey || !supabaseServiceRoleKey) {
      const missingVars = [];
      if (!supabaseUrl) missingVars.push("SUPABASE_URL");
      if (!supabaseAnonKey) missingVars.push("SUPABASE_ANON_KEY");
      if (!supabaseServiceRoleKey) missingVars.push("SUPABASE_SERVICE_ROLE_KEY");

      return new Response(
        JSON.stringify({ error: `Server configuration missing: ${missingVars.join(", ")}` }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // 5. Authenticate caller and verify Admin role
    const callerClient = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    const { data: { user: callerUser }, error: callerError } = await callerClient.auth.getUser();
    if (callerError || !callerUser) {
      return new Response(
        JSON.stringify({ error: "Unauthorized: Invalid session or token" }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Create Admin client with service-role permissions
    adminClient = createClient(supabaseUrl, supabaseServiceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    // Resolve caller profile defensively (with schema fallback and self-healing for verified auth admins)
    let callerProfile: any = null;
    let profileLookupErr: any = null;

    const { data: fullProfile, error: fullErr } = await adminClient
      .from("profiles")
      .select("id, display_name, role, status, college, must_change_password")
      .eq("id", callerUser.id)
      .maybeSingle();

    if (!fullErr && fullProfile) {
      callerProfile = fullProfile;
    } else if (fullErr) {
      profileLookupErr = fullErr;
      const isMissingCol =
        fullErr.code === "42703" ||
        fullErr.code === "PGRST204" ||
        fullErr.message?.includes("status") ||
        fullErr.message?.includes("must_change_password");
      if (isMissingCol) {
        const { data: coreProfile, error: coreErr } = await adminClient
          .from("profiles")
          .select("id, display_name, role, college")
          .eq("id", callerUser.id)
          .maybeSingle();

        if (!coreErr && coreProfile) {
          callerProfile = { ...coreProfile, status: "active", must_change_password: false };
          profileLookupErr = null;
        }
      }
    }

    // Self-healing bootstrap: If caller profile row does not exist in public.profiles,
    // ONLY trust server-controlled app_metadata (never user-editable user_metadata or email strings)
    // to safely provision their initial admin profile in public.profiles.
    const hasAdminClaim = callerUser.app_metadata?.role === "admin";

    if (!callerProfile && hasAdminClaim) {
      const displayName =
        callerUser.user_metadata?.display_name ||
        callerUser.user_metadata?.full_name ||
        callerUser.email?.split("@")[0] ||
        "Administrator";
      const collegeName = callerUser.app_metadata?.college || "Jain College of Engineering and Technology, Hubli";

      const { data: bootstrapped, error: bootstrapErr } = await adminClient
        .from("profiles")
        .upsert(
          {
            id: callerUser.id,
            display_name: displayName,
            role: "admin",
            status: "active",
            college: collegeName,
            updated_at: new Date().toISOString(),
          },
          { onConflict: "id" }
        )
        .select("id, display_name, role, status, college")
        .maybeSingle();

      if (!bootstrapErr && bootstrapped) {
        callerProfile = bootstrapped;
        profileLookupErr = null;
      }
    }

    // Role synchronization: If caller has server-controlled admin claim in app_metadata
    // but profile role was defaulted to student, promote to admin.
    if (callerProfile && callerProfile.role !== "admin" && callerUser.app_metadata?.role === "admin") {
      const { data: syncedProfile } = await adminClient
        .from("profiles")
        .update({ role: "admin", status: "active", updated_at: new Date().toISOString() })
        .eq("id", callerUser.id)
        .select("id, display_name, role, status, college")
        .maybeSingle();

      if (syncedProfile) {
        callerProfile = syncedProfile;
      }
    }

    if (profileLookupErr && !callerProfile) {
      console.error("[admin-provision-user] Error resolving caller profile:", profileLookupErr);
    }

    if (!callerProfile) {
      return new Response(
        JSON.stringify({
          error: "Caller profile not found. Ensure an administrator profile exists in public.profiles for this account.",
          details: profileLookupErr?.message || "No profile row linked to caller user ID.",
        }),
        { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const callerStatus = callerProfile.status || "active";
    const allowedProvisioners = ["admin", "class_teacher", "subject_teacher"];
    if (
      (callerProfile.role !== "admin" && !allowedProvisioners.includes(callerProfile.role)) ||
      callerStatus !== "active"
    ) {
      return new Response(
        JSON.stringify({ error: "Forbidden: Only active administrators or authorized faculty can provision user accounts." }),
        { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (callerProfile.must_change_password === true) {
      return new Response(
        JSON.stringify({ error: "Forbidden: You must complete your first-login password change before provisioning accounts." }),
        { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // 6. Parse and validate payload
    const body: ProvisionRequest = await req.json();
    const cleanEmail = body.email ? body.email.trim().toLowerCase() : "";
    const cleanName = body.name ? body.name.trim() : "";
    const cleanRole = body.role;
    const cleanDept = body.department ? body.department.trim() : null;
    const cleanPhone = body.phone ? body.phone.trim() : null;
    const cleanIdentifier = body.identifier ? body.identifier.trim().toUpperCase() : null;
    let cleanClassId = body.assignedClassId ? body.assignedClassId.trim() : null;
    if (cleanClassId === "" || cleanClassId?.toLowerCase() === "unassigned") {
      cleanClassId = null;
    }
    const sendInvite = body.sendInvite !== false;
    const cleanPassword = body.password ? body.password.trim() : null;

    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return new Response(
        JSON.stringify({ error: "A valid email address is required." }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (!cleanName || cleanName.length < 2 || cleanName.length > 100) {
      return new Response(
        JSON.stringify({ error: "Full Name must be between 2 and 100 characters." }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const validRoles = ["admin", "class_teacher", "subject_teacher", "student"];
    if (!validRoles.includes(cleanRole)) {
      return new Response(
        JSON.stringify({ error: `Invalid role: ${cleanRole}. Allowed roles: ${validRoles.join(", ")}` }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Strict Hierarchical Role Provisioning Matrix
    const HIERARCHY_ALLOWED_TARGETS: Record<string, string[]> = {
      admin: ["admin", "class_teacher", "subject_teacher", "student"],
      class_teacher: ["subject_teacher", "student"],
      subject_teacher: ["student"],
    };
    const allowedTargets = HIERARCHY_ALLOWED_TARGETS[callerProfile.role] || [];
    if (!allowedTargets.includes(cleanRole)) {
      return new Response(
        JSON.stringify({
          error: `Forbidden: Role "${callerProfile.role}" is not permitted to create or manage "${cleanRole}" accounts.`,
        }),
        { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (cleanPhone && (cleanPhone.length < 7 || cleanPhone.length > 20)) {
      return new Response(
        JSON.stringify({ error: "Phone number must be between 7 and 20 characters." }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // 7. Validate Identifier format (matching Migration 004 check constraint: ^[0-9A-Z]{3,25}$)
    if (cleanIdentifier) {
      if (!IDENTIFIER_REGEX.test(cleanIdentifier)) {
        return new Response(
          JSON.stringify({ error: "Identifier (USN / Employee ID) must be between 3 and 25 uppercase alphanumeric characters without spaces or symbols." }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      // Prevent duplicate USN / identifier in profiles
      const { data: existingProfile } = await adminClient
        .from("profiles")
        .select("id, display_name, usn")
        .eq("usn", cleanIdentifier)
        .maybeSingle();

      if (existingProfile) {
        return new Response(
          JSON.stringify({ error: `An account with identifier "${cleanIdentifier}" already exists (${existingProfile.display_name}).` }),
          { status: 409, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
    }

    // 8. Validate classroom scope & authorization BEFORE provisioning
    if (callerProfile.role === "class_teacher") {
      const { data: ctAssignments } = await adminClient
        .from("class_teacher_assignments")
        .select("classroom_id")
        .eq("teacher_id", callerUser.id);
      const assignedClassIds = (ctAssignments || []).map((r: any) => r.classroom_id);

      if (assignedClassIds.length === 0) {
        return new Response(
          JSON.stringify({ error: "Forbidden: Class Teacher must be assigned to a classroom before creating accounts." }),
          { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      if (cleanClassId) {
        if (!UUID_REGEX.test(cleanClassId) || !assignedClassIds.includes(cleanClassId)) {
          return new Response(
            JSON.stringify({ error: "Forbidden: Class Teachers can only provision users within their assigned classroom." }),
            { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } }
          );
        }
      } else if (cleanRole === "student" || cleanRole === "subject_teacher") {
        cleanClassId = assignedClassIds[0];
      }

      if (cleanClassId) {
        const { data: ctClass } = await adminClient
          .from("classrooms")
          .select("id, college_id, status")
          .eq("id", cleanClassId)
          .maybeSingle();
        if (!ctClass || ctClass.status !== "active") {
          return new Response(
            JSON.stringify({ error: "Assigned classroom is not active or does not exist." }),
            { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
          );
        }
        if (
          callerProfile.college &&
          callerProfile.college !== "all" &&
          ctClass.college_id !== callerProfile.college
        ) {
          return new Response(
            JSON.stringify({ error: "Forbidden: Class Teachers can only provision accounts within their own college." }),
            { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } }
          );
        }
      }
    } else if (callerProfile.role === "subject_teacher") {
      const { data: stAssignments } = await adminClient
        .from("subject_teacher_assignments")
        .select("classroom_id")
        .eq("teacher_id", callerUser.id);
      const authorizedClassIds = Array.from(new Set((stAssignments || []).map((r: any) => r.classroom_id)));

      if (authorizedClassIds.length === 0) {
        return new Response(
          JSON.stringify({ error: "Forbidden: Subject Teacher must be assigned to at least one classroom before creating student accounts." }),
          { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      if (cleanClassId) {
        if (!UUID_REGEX.test(cleanClassId) || !authorizedClassIds.includes(cleanClassId)) {
          return new Response(
            JSON.stringify({ error: "Forbidden: Subject Teachers can only create students within their authorized classrooms." }),
            { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } }
          );
        }
      } else {
        cleanClassId = authorizedClassIds[0];
      }
    }

    // Finding 3 fix: Enforce single Class Teacher per classroom with 409 check before creating user
    if (cleanRole === "class_teacher" && cleanClassId) {
      if (!UUID_REGEX.test(cleanClassId)) {
        return new Response(
          JSON.stringify({ error: "Assigned classroom ID must be a valid UUID." }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const { data: classroomData, error: classroomErr } = await adminClient
        .from("classrooms")
        .select("id, name, section, semester")
        .eq("id", cleanClassId)
        .maybeSingle();

      if (classroomErr || !classroomData) {
        return new Response(
          JSON.stringify({ error: "The assigned classroom could not be found or does not exist." }),
          { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      // Check existing assignment to prevent multi-teacher conflict
      const { data: existingAssignment } = await adminClient
        .from("class_teacher_assignments")
        .select(`
          classroom_id,
          teacher_id,
          profiles:teacher_id (id, display_name)
        `)
        .eq("classroom_id", cleanClassId)
        .maybeSingle();

      if (existingAssignment) {
        const teacherProfile = Array.isArray(existingAssignment.profiles)
          ? existingAssignment.profiles[0]
          : existingAssignment.profiles;
        const currentTeacherName = teacherProfile?.display_name || "another faculty member";

        return new Response(
          JSON.stringify({
            error: `Classroom "${classroomData.name} - Sec ${classroomData.section}" already has an assigned Class Teacher (${currentTeacherName}). Reassign or unenroll the current coordinator before provisioning a new one.`
          }),
          { status: 409, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
    } else if (cleanRole === "student" && cleanClassId) {
      if (!UUID_REGEX.test(cleanClassId)) {
        return new Response(
          JSON.stringify({ error: "Assigned classroom ID must be a valid UUID." }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      const { data: studentClassroom, error: scErr } = await adminClient
        .from("classrooms")
        .select("id, college_id")
        .eq("id", cleanClassId)
        .maybeSingle();
      if (scErr || !studentClassroom) {
        return new Response(
          JSON.stringify({ error: "The target classroom for student enrollment could not be found." }),
          { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      if (
        callerProfile.college &&
        callerProfile.college !== "all" &&
        studentClassroom.college_id &&
        studentClassroom.college_id !== callerProfile.college
      ) {
        return new Response(
          JSON.stringify({ error: "Forbidden: Cannot enroll students into a classroom from another college." }),
          { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
    } else if (cleanRole !== "class_teacher" && cleanRole !== "student") {
      cleanClassId = null;
    }

    // 9. Provision user in Supabase Auth with Admin-supplied temporary password
    // No invitation emails or SMTP delivery required for initial account creation.
    if (!cleanPassword) {
      return new Response(
        JSON.stringify({ error: "A temporary password is required to create this account." }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const isStrongPassword =
      cleanPassword.length >= 8 &&
      /[A-Z]/.test(cleanPassword) &&
      /[a-z]/.test(cleanPassword) &&
      /[0-9]/.test(cleanPassword) &&
      /[^A-Za-z0-9]/.test(cleanPassword);

    if (!isStrongPassword) {
      return new Response(
        JSON.stringify({
          error:
            "Temporary password must be at least 8 characters and include uppercase, lowercase, a number, and a special character.",
        }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const inviteLink: string | null = null;
    const { data: createData, error: createErr } = await adminClient.auth.admin.createUser({
      email: cleanEmail,
      password: cleanPassword,
      email_confirm: true,
      user_metadata: {
        display_name: cleanName,
        full_name: cleanName,
      },
    });

    if (createErr || !createData?.user) {
      const errMsg = createErr?.message || "Failed to create Auth user.";
      const isDuplicate =
        errMsg.toLowerCase().includes("already") ||
        createErr?.status === 422;
      return new Response(
        JSON.stringify({
          error: isDuplicate
            ? `A user with email "${cleanEmail}" is already registered.`
            : errMsg,
        }),
        { status: isDuplicate ? 409 : 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }
    newUserId = createData.user.id;

    // 10. Sync and verify public.profiles (FATAL with ROLLBACK)
    // Note: handle_new_auth_user trigger inserts the initial profile with role='student'.
    // Because protect_profile_fields() enforces that only an authenticated admin (auth.uid())
    // can change account roles on UPDATE, we invoke admin_update_profile via callerClient
    // (preserving the verified Admin's JWT context) instead of updating via service_role (auth.uid() = NULL).
    const callerCollege = callerProfile.college || "Jain College of Engineering and Technology, Hubli";
    const targetDept = cleanDept || (cleanRole !== "student" ? "Computer Science & Engineering" : null);

    const { data: existingNewProfile } = await adminClient
      .from("profiles")
      .select("id")
      .eq("id", newUserId)
      .maybeSingle();

    let profileRow: any = null;
    let profileUpdateErr: any = null;

    const requirePasswordChange = cleanRole === "class_teacher" || cleanRole === "subject_teacher" || cleanRole === "student";

    if (existingNewProfile) {
      if (callerProfile.role === "admin") {
        const { data: rpcProfile, error: rpcErr } = await callerClient.rpc("admin_update_profile", {
          p_target_user_id: newUserId,
          p_college: callerCollege,
          p_department: targetDept,
          p_semester: null,
          p_section: null,
          p_usn: cleanIdentifier,
          p_role: cleanRole,
          p_display_name: cleanName,
          p_phone: cleanPhone,
        });
        profileRow = rpcProfile;
        profileUpdateErr = rpcErr;

        if (!profileUpdateErr && profileRow && requirePasswordChange) {
          const { data: pwFlagRow, error: pwFlagErr } = await callerClient.rpc("admin_set_must_change_password", {
            p_target_user_id: newUserId,
            p_must_change: true,
          });
          if (!pwFlagErr && pwFlagRow) {
            profileRow = pwFlagRow;
          } else if (pwFlagErr) {
            console.warn("[admin-provision-user] admin_set_must_change_password notice:", pwFlagErr.message);
          }
        }
      } else {
        // Class Teacher / Subject Teacher hierarchical provisioning (verified above; permitted via service_role in Migration 020)
        const { data: upsertedProfile, error: upsertErr } = await adminClient
          .from("profiles")
          .upsert({
            id: newUserId,
            display_name: cleanName,
            role: cleanRole,
            department: targetDept,
            phone: cleanPhone,
            usn: cleanIdentifier,
            college: callerCollege,
            status: "active",
            must_change_password: requirePasswordChange,
            updated_at: new Date().toISOString(),
          }, { onConflict: "id" })
          .select()
          .single();
        profileRow = upsertedProfile;
        profileUpdateErr = upsertErr;
      }
    } else {
      const { data: insertedProfile, error: insertErr } = await adminClient
        .from("profiles")
        .insert({
          id: newUserId,
          display_name: cleanName,
          role: cleanRole,
          department: targetDept,
          phone: cleanPhone,
          usn: cleanIdentifier,
          college: callerCollege,
          status: "active",
          must_change_password: requirePasswordChange,
          updated_at: new Date().toISOString(),
        })
        .select()
        .single();
      profileRow = insertedProfile;
      profileUpdateErr = insertErr;
    }

    if (profileUpdateErr || !profileRow) {
      console.error("[admin-provision-user] Fatal profile sync failure:", profileUpdateErr?.message || "Profile row was not returned");
      const rolledBack = await rollbackAuthUser(adminClient, newUserId);
      const rollbackNote = rolledBack
        ? "Auth credentials were successfully rolled back."
        : "Warning: Automatic Auth rollback failed. Manual account removal may be required.";
      return new Response(
        JSON.stringify({ error: `Failed to initialize user profile in database. ${rollbackNote}` }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // 11. If class_teacher and assignedClassId provided, assign classroom (FATAL with ROLLBACK)
    // Finding 3 fix: Prevent concurrent duplicate assignments without silently deleting existing teachers
    if (cleanRole === "class_teacher" && cleanClassId) {
      // Re-verify no concurrent race condition occurred
      const { data: concurrentAssignment } = await adminClient
        .from("class_teacher_assignments")
        .select("teacher_id")
        .eq("classroom_id", cleanClassId)
        .maybeSingle();

      if (concurrentAssignment && concurrentAssignment.teacher_id !== newUserId) {
        console.error(`[admin-provision-user] Concurrent assignment conflict on classroom ${cleanClassId}`);
        try {
          await adminClient.from("profiles").delete().eq("id", newUserId);
        } catch {}
        await rollbackAuthUser(adminClient, newUserId);

        return new Response(
          JSON.stringify({
            error: "Classroom assignment conflict: another teacher was assigned concurrently. User creation was rolled back.",
          }),
          { status: 409, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const { error: assignErr } = await adminClient
        .from("class_teacher_assignments")
        .insert({
          classroom_id: cleanClassId,
          teacher_id: newUserId,
        });

      if (assignErr) {
        console.error("[admin-provision-user] Fatal classroom assignment failure:", assignErr.message);
        try {
          await adminClient.from("profiles").delete().eq("id", newUserId);
        } catch (profileDelErr) {
          console.error("[admin-provision-user] Failed to remove profile during assignment rollback:", profileDelErr);
        }
        const rolledBack = await rollbackAuthUser(adminClient, newUserId);
        const rollbackNote = rolledBack
          ? "User account and Auth credentials were successfully rolled back."
          : "Warning: Automatic Auth rollback failed. Manual account removal may be required.";
        return new Response(
          JSON.stringify({ error: `Failed to assign teacher to classroom. ${rollbackNote}` }),
          { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
    } else if (cleanRole === "student" && cleanClassId) {
      const { error: enrollErr } = await adminClient
        .from("student_enrollments")
        .upsert(
          { classroom_id: cleanClassId, student_id: newUserId },
          { onConflict: "classroom_id,student_id" }
        );

      if (enrollErr) {
        console.error("[admin-provision-user] Fatal student enrollment failure:", enrollErr.message);
        try {
          await adminClient.from("profiles").delete().eq("id", newUserId);
        } catch {}
        await rollbackAuthUser(adminClient, newUserId);
        return new Response(
          JSON.stringify({ error: "Failed to enroll student into authorized classroom. User creation was rolled back." }),
          { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
    }

    // 12. Record audit log
    try {
      await adminClient.from("audit_logs").insert({
        action: "Account Created",
        target_resource: `${cleanName} (${cleanEmail})`,
        details: `Administrator provisioned ${cleanRole.toUpperCase()} account with active status.`,
        performed_by: callerUser.id,
        performer_name: callerProfile.display_name || "Administrator",
        performer_role: callerProfile.role,
        status: "success",
        created_at: new Date().toISOString(),
      });
    } catch (auditErr) {
      console.warn("[admin-provision-user] Audit log notice:", auditErr);
    }

    isProvisionComplete = true;

    // 13. Return success response
    return new Response(
      JSON.stringify({
        success: true,
        user: {
          id: newUserId,
          email: cleanEmail,
          name: cleanName,
          identifier: cleanIdentifier || cleanEmail,
          role: cleanRole,
          department: cleanDept,
          status: "active",
          assignedClassId: cleanClassId,
          inviteLink,
        },
      }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err: unknown) {
    if (newUserId && !isProvisionComplete && adminClient) {
      try {
        await adminClient.from("profiles").delete().eq("id", newUserId);
      } catch {}
      await rollbackAuthUser(adminClient, newUserId);
    }
    const message = err instanceof Error ? err.message : "Internal server error";
    return new Response(
      JSON.stringify({ error: message }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
