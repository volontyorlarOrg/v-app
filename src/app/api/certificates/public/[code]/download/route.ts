import {
  CERTIFICATE_CODE,
  certificatePdf,
  closedResponse,
} from "@/lib/certificates/pdf.server";

export async function GET(
  _request: Request,
  { params }: RouteContext<"/api/certificates/public/[code]/download">,
) {
  const { code } = await params;
  if (!CERTIFICATE_CODE.test(code)) return closedResponse(404);
  return certificatePdf(`/public/certificates/${code}/pdf`, null);
}
