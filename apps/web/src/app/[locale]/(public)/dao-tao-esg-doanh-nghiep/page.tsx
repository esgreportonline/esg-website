import type { Metadata } from "next";

import { NO_INDEX } from "@/lib/seo";

import { Container } from "@/components/ui";
import { ComingSoonDialog } from "@/features/carbon";
import { CertificationPreview } from "@/features/certification";

export const metadata: Metadata = {
  title: "Đào tạo ESG cho doanh nghiệp",
  robots: NO_INDEX,
};

export default function CorporateTrainingPage() {
  return (
    <main>
      <Container className="py-8">
        <CertificationPreview title="Đào tạo ESG cho doanh nghiệp" />
      </Container>
      <ComingSoonDialog />
    </main>
  );
}
