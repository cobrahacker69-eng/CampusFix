import { NextResponse } from "next/server";
import { getSessionContext } from "@/lib/auth/session";

export async function GET() {
  const session = await getSessionContext();
  const headers = {
    "Cache-Control": "private, no-store, max-age=0, must-revalidate",
  };
  if (!session) {
    return NextResponse.json(
      { authenticated: false, userId: null, campusId: null, role: null },
      { headers }
    );
  }
  return NextResponse.json(
    {
      authenticated: true,
      userId: session.user.id,
      campusId: session.campus.id,
      role: session.role,
    },
    { headers }
  );
}
