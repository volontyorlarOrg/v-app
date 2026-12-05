import { getSession } from "@/lib/auth/session.server";
import {
  CERTIFICATE_ID,
  certificatePdf,
  closedResponse,
} from "@/lib/certificates/pdf.server";

export async function GET(
  _request: Request,
  { params }: RouteContext<"/api/certificates/[id]/download">,
) {
  const { id } = await params;
  if (!CERTIFICATE_ID.test(id)) return closedResponse(404);
  const session = await getSession();
  if (!session) return closedResponse(401);
  return certificatePdf(`/certificates/${id}/pdf`, session.accessToken);
}
