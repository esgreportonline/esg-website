import type { ReactNode } from "react";

import { Container } from "@/components/ui";
import { SectionTabs } from "@/features/about";
import { FeaturedClientsGate, FeaturedClientsSection } from "@/features/featured-clients";

export default function AboutLayout({
  children,
}: Readonly<{ children: ReactNode }>) {
  return (
    <main>
      <Container className="py-4">
        <FeaturedClientsGate>
          <FeaturedClientsSection />
        </FeaturedClientsGate>
        <SectionTabs />
        <div className="py-8">{children}</div>
      </Container>
    </main>
  );
}
