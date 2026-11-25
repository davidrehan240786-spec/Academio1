import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

/**
 * Validate request Origin against the configured allowlist.
 * Reads ALLOWED_ORIGIN or ALLOWED_ORIGINS environment variables.
 * Returns the exact matching request origin, or null if allowlist is missing or unapproved.
 * Strictly avoids wildcard (*) and unverified request-origin reflection.
 */
function getApprovedOrigin(req: Request): string | null {
  const allowedOriginsEnv = Deno.env.get("ALLOWED_ORIGIN") || Deno.env.get("ALLOWED_ORIGINS");
  if (!allowedOriginsEnv || !allowedOriginsEnv.trim()) {
    return null;
  }
  const rawOrigin = req.headers.get("Origin");
  if (!rawOrigin || !rawOrigin.trim()) {
    return null;
  }

  const normalizedOrigin = rawOrigin.trim().replace(/\/+$/, "").toLowerCase();
  const allowedList = allowedOriginsEnv
    .split(",")
    .map((o) => o.trim().replace(/\/+$/, "").toLowerCase())
    .filter(Boolean);

  if (allowedList.includes(normalizedOrigin)) {
    return rawOrigin.trim();
  }
  return null;
}

/**
 * Build CORS headers.
 * Emits Access-Control-Allow-Origin ONLY when an origin is approved.
 * If origin is unapproved or allowlist is missing, returns an empty header map.
 */
function buildCorsHeaders(approvedOrigin: string | null): Record<string, string> {
  if (!approvedOrigin) {
    return {};
  }
  return {
    "Access-Control-Allow-Origin": approvedOrigin,
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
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
    return new Response("ok", { headers: corsHeaders });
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

    const { data: callerProfile, error: profileErr } = await adminClient
      .from("profiles")
      .select("id, display_name, role, status")
      .eq("id", callerUser.id)
      .single();

    if (profileErr || !callerProfile) {
      return new Response(
        JSON.stringify({ error: "Caller profile not found" }),
        { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (callerProfile.role !== "admin" || callerProfile.status !== "active") {
      return new Response(
        JSON.stringify({ error: "Forbidden: Only active administrators can provision user accounts." }),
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

    // 8. Validate classroom UUID and confirm classroom existence BEFORE provisioning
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
    } else if (cleanRole !== "class_teacher") {
      cleanClassId = null;
    }

    // 9. Provision user in Supabase Auth
    let inviteLink: string | null = null;

    if (cleanPassword && cleanPassword.length >= 6) {
      // Direct creation with initial password
      const { data: createData, error: createErr } = await adminClient.auth.admin.createUser({
        email: cleanEmail,
        password: cleanPassword,
        email_confirm: true,
        user_metadata: {
          display_name: cleanName,
          full_name: cleanName,
          role: cleanRole,
        },
      });

      if (createErr) {
        return new Response(
          JSON.stringify({ error: createErr.message }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      newUserId = createData.user.id;
    } else {
      // Invitation flow
      const { data: inviteData, error: inviteErr } = await adminClient.auth.admin.inviteUserByEmail(cleanEmail, {
        data: {
          display_name: cleanName,
          full_name: cleanName,
          role: cleanRole,
        },
      });

      if (inviteErr) {
        // If user already exists in auth
        if (inviteErr.message.includes("already been registered") || inviteErr.status === 422) {
          return new Response(
            JSON.stringify({ error: `A user with email "${cleanEmail}" is already registered in Auth.` }),
            { status: 409, headers: { ...corsHeaders, "Content-Type": "application/json" } }
          );
        }

        // Fallback to generateLink if email sending failed
        const { data: linkData, error: linkErr } = await adminClient.auth.admin.generateLink({
          type: "invite",
          email: cleanEmail,
          options: {
            data: {
              display_name: cleanName,
              full_name: cleanName,
              role: cleanRole,
            },
          },
        });

        if (linkErr) {
          // Finding 1 fix: Safely detect and clean up orphaned Auth user from the current failed attempt.
          // Never delete an existing or confirmed account.
          try {
            const { data: searchUsers } = await adminClient.auth.admin.listUsers();
            const matchedUser = searchUsers?.users?.find(
              (u: any) => u.email?.toLowerCase() === cleanEmail
            );

            if (matchedUser && !matchedUser.email_confirmed_at && !matchedUser.confirmed_at) {
              const createdTime = new Date(matchedUser.created_at).getTime();
              // Only delete if created in the last 60 seconds (current provisioning attempt)
              if (Date.now() - createdTime < 60000) {
                // Ensure no completed profile exists
                const { data: existingProf } = await adminClient
                  .from("profiles")
                  .select("id")
                  .eq("id", matchedUser.id)
                  .maybeSingle();

                if (!existingProf) {
                  console.warn(`[admin-provision-user] Rolling back orphaned unconfirmed Auth user from failed invitation: ${matchedUser.id}`);
                  await rollbackAuthUser(adminClient, matchedUser.id);
                }
              }
            }
          } catch (orphanCleanupErr) {
            console.warn("[admin-provision-user] Orphan cleanup check notice:", orphanCleanupErr);
          }

          return new Response(
            JSON.stringify({ error: `Failed to provision user: ${inviteErr.message}` }),
            { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
          );
        }

        newUserId = linkData.user.id;
        inviteLink = linkData.properties?.action_link || null;
      } else {
        newUserId = inviteData.user.id;
      }
    }

    // 10. Sync and verify public.profiles (FATAL with ROLLBACK)
    // Note: handle_new_auth_user trigger sets default role='student'.
    // We explicitly promote to the requested role and set attributes via admin client.
    const { data: profileRow, error: profileUpdateErr } = await adminClient
      .from("profiles")
      .upsert({
        id: newUserId,
        display_name: cleanName,
        role: cleanRole,
        department: cleanDept || (cleanRole !== "student" ? "Computer Science & Engineering" : null),
        phone: cleanPhone,
        usn: cleanIdentifier,
        status: "active",
        updated_at: new Date().toISOString(),
      }, { onConflict: "id" })
      .select()
      .single();

    if (profileUpdateErr) {
      console.error("[admin-provision-user] Fatal profile sync failure:", profileUpdateErr.message);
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
    }

    // 12. Record audit log
    try {
      await adminClient.from("audit_logs").insert({
        action: "Account Created",
        target_resource: `${cleanName} (${cleanEmail})`,
        details: `Administrator provisioned ${cleanRole.toUpperCase()} account with active status.`,
        performed_by: callerUser.id,
        performer_name: callerProfile.display_name || "Administrator",
        performer_role: "admin",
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
