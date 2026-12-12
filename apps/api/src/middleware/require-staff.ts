import type { Context, Next } from "hono";
import type { SessionManager } from "../auth/session.js";
import type { AdminGateway, StaffMember, StaffPermission } from "../types/admin.js";
import type { AuthVariables } from "./authenticate.js";
import { roleHasPermissions } from "../auth/staff-permissions.js";

export type StaffVariables = AuthVariables & { staff: StaffMember };

export function requireStaff(
  sessions: SessionManager,
  admin: AdminGateway,
  required: readonly StaffPermission[] = ["admin:access"],
) {
  return async (context: Context<{ Variables: StaffVariables }>, next: Next) => {
    const diagnostic = context.req.path === "/api/admin/access";
    const origin = context.req.header("origin") || "none";
    const hasAccessCookie = /(?:^|;\s*)mt_access=/u.test(context.req.header("cookie") || "");
    const hasRefreshCookie = /(?:^|;\s*)mt_refresh=/u.test(context.req.header("cookie") || "");
    let session: Awaited<ReturnType<SessionManager["resolve"]>>;
    try {
      session = await sessions.resolve(context);
    } catch (error) {
      if (diagnostic) console.error(`[admin-access] status=503 origin=${origin} access_cookie=${hasAccessCookie} refresh_cookie=${hasRefreshCookie} failure=${error instanceof Error ? error.name : "unknown"}`);
      return context.json({ error: "admin_authorization_unavailable" }, 503);
    }
    if (!session) {
      if (diagnostic) console.warn(`[admin-access] status=401 origin=${origin} access_cookie=${hasAccessCookie} refresh_cookie=${hasRefreshCookie}`);
      return context.json({ error: "authentication_required" }, 401);
    }

    try {
      const staff = await admin.getStaffMember(session.user.id);
      if (!staff || staff.status !== "active" || !roleHasPermissions(staff.role, required)) {
        return context.json({ error: "admin_access_denied" }, 403);
      }
      context.set("accessToken", session.accessToken);
      context.set("user", session.user);
      context.set("staff", staff);
      if (diagnostic) console.info(`[admin-access] status=200 origin=${origin} access_cookie=${hasAccessCookie} refresh_cookie=${hasRefreshCookie}`);
      await next();
    } catch (error) {
      if (diagnostic) console.error(`[admin-access] status=503 origin=${origin} access_cookie=${hasAccessCookie} refresh_cookie=${hasRefreshCookie} failure=${error instanceof Error ? error.name : "unknown"}`);
      return context.json({ error: "admin_authorization_unavailable" }, 503);
    }
  };
}
