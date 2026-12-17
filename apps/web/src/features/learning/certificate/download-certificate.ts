import type { CredentialView } from "../types";

export async function downloadCertificate(credential: CredentialView): Promise<void> {
  const { generateCertificateBlob } = await import("./generate-certificate");
  const blob = await generateCertificateBlob(credential, process.env["NEXT_PUBLIC_SITE_URL"] ?? window.location.origin);
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${credential.credentialId}.pdf`;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
