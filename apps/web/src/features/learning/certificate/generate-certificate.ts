import { pdf } from "@react-pdf/renderer";

import { registerReportFonts } from "@/features/survey/report/fonts";

import type { CredentialView } from "../types";
import { CertificateDocument } from "./certificate-document";

const FONT_BASE_URL = "/fonts";
const LOGO_PATH = "/logo-full.png";

export async function generateCertificateBlob(
  credential: CredentialView,
  origin: string,
  assetBase: string = "",
  fontBaseUrl: string = `${assetBase}${FONT_BASE_URL}`,
): Promise<Blob> {
  registerReportFonts(fontBaseUrl, "vi", "sans");
  registerReportFonts(fontBaseUrl, "vi", "serif");
  registerReportFonts(fontBaseUrl, "zh", "sans");
  const document = CertificateDocument({
    credential,
    origin,
    logoSrc: `${assetBase}${LOGO_PATH}`,
  });
  return pdf(document).toBlob();
}
