import { Bar, PlaceholderCard } from "@/features/carbon";

interface CertificationPreviewProps {
  title: string;
}

export function CertificationPreview({ title }: CertificationPreviewProps) {
  return (
    <div aria-hidden className="select-none">
      <Bar className="w-40" />
      <h1 className="mt-4 text-4xl font-bold">{title}</h1>
      <Bar className="mt-3 w-2/3 max-w-xl" />
      <div className="mt-6 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        <PlaceholderCard />
        <PlaceholderCard />
        <PlaceholderCard />
      </div>
    </div>
  );
}
