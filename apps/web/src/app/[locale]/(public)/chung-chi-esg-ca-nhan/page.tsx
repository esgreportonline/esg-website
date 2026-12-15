import type { Metadata } from "next";

import { NO_INDEX } from "@/lib/seo";

import { Container } from "@/components/ui";
import { ComingSoonDialog } from "@/features/carbon";
import { CertificationPreview } from "@/features/certification";

export const metadata: Metadata = {
  title: "Chứng chỉ ESG cho cá nhân",
  robots: NO_INDEX,
};

export default function PersonalCertificatePage() {
  return (
    <main>
      <Container className="py-8">
        <CertificationPreview title="Chứng chỉ ESG cho cá nhân" />
      </Container>
      <ComingSoonDialog />
    </main>
  );
}
