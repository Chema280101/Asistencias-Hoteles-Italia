import { auth } from "@/auth";
import { NextResponse } from "next/server";
import { sendTestWebhookToEndpoint } from "@/lib/integrations";

export async function POST(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }
  const role = (session.user as any).role;
  if (!["ADMIN", "SUPER_ADMIN"].includes(role)) {
    return NextResponse.json({ error: "Solo administradores" }, { status: 403 });
  }

  const { id } = await context.params;
  const result = await sendTestWebhookToEndpoint(id, session.user.organizationId);
  return NextResponse.json(result);
}
