import "server-only";

import { cache } from "react";

import {
  certificateDetailSchema,
  certificateListSchema,
  publicCertificateListSchema,
  publicCertificateSchema,
  type CertificateDetail,
  type CertificateList,
  type PublicCertificate,
  type PublicCertificateList,
} from "@/lib/api/schemas";
import { authed, isMissing } from "@/lib/api/session.server";
import { certificateBelongsTo } from "@/lib/certificates/ownership";

export const getCertificates = cache(
  async function getCertificates(): Promise<CertificateList> {
    return authed("/certificates", { schema: certificateListSchema });
  },
);

export const getCertificate = cache(async function getCertificate(
  id: string,
): Promise<CertificateDetail | null> {
  try {
    return await authed(`/certificates/${encodeURIComponent(id)}`, {
      schema: certificateDetailSchema,
    });
  } catch (error) {
    if (isMissing(error)) return null;
    throw error;
  }
});

export const getMemberCertificates = cache(async function getMemberCertificates(
  username: string,
): Promise<PublicCertificateList | null> {
  try {
    return await authed(
      `/public/profiles/${encodeURIComponent(username)}/certificates`,
      { schema: publicCertificateListSchema },
    );
  } catch (error) {
    if (isMissing(error)) return null;
    throw error;
  }
});

export const getMemberCertificate = cache(async function getMemberCertificate(
  username: string,
  code: string,
): Promise<PublicCertificate | null> {
  const certificate = await findPublicCertificate(username, code);
  return certificate && certificateBelongsTo(certificate, username)
    ? certificate
    : null;
});

async function findPublicCertificate(
  username: string,
  code: string,
): Promise<PublicCertificate | null> {
  try {
    return await authed(`/public/certificates/${encodeURIComponent(code)}`, {
      schema: publicCertificateSchema,
    });
  } catch (error) {
    if (isMissing(error)) return null;
    throw error;
  }
}
