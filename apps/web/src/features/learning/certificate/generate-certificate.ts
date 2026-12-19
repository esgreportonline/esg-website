import { Font, pdf } from "@react-pdf/renderer";

import type { Locale } from "@/features/locale/constants";
import { registerReportFonts } from "@/features/survey/report/fonts";

import type { CredentialView } from "../types";
import { CERT_SANS, CERT_SERIF, CertificateDocument } from "./certificate-document";

const FONT_BASE_URL = "/fonts";
const LOGO_PATH = "/cert-logo.png";
const SEAL_PATH = "/cert-seal.png";

const registeredFonts = new Set<string>();

function registerCertificateFonts(baseUrl: string): void {
  if (registeredFonts.has(baseUrl)) {
    return;
  }
  Font.register({
    family: CERT_SANS,
    fonts: [
      { src: `${baseUrl}/NotoSans-Regular.ttf`, fontWeight: 400 },
      { src: `${baseUrl}/NotoSans-SemiBold.ttf`, fontWeight: 600 },
      { src: `${baseUrl}/NotoSans-Bold.ttf`, fontWeight: 700 },
    ],
  });
  Font.register({
    family: CERT_SERIF,
    fonts: [
      { src: `${baseUrl}/NotoSerif-Regular.ttf`, fontWeight: 400 },
      { src: `${baseUrl}/NotoSerif-Bold.ttf`, fontWeight: 700 },
    ],
  });
  registeredFonts.add(baseUrl);
}

export async function generateCertificateBlob(
  credential: CredentialView,
  origin: string,
  locale: Locale = "en",
  assetBase: string = "",
  fontBaseUrl: string = `${assetBase}${FONT_BASE_URL}`,
): Promise<Blob> {
  registerReportFonts(fontBaseUrl, "zh", "sans");
  registerCertificateFonts(fontBaseUrl);
  const document = CertificateDocument({
    credential,
    origin,
    locale,
    logoSrc: `${assetBase}${LOGO_PATH}`,
    sealSrc: `${assetBase}${SEAL_PATH}`,
  });
  return pdf(document).toBlob();
}
