import { getLocale } from "@/features/locale/server";

import { getFeaturedClients } from "../lib/get-featured-clients";
import { FeaturedClientsView } from "./featured-clients-view";

export async function FeaturedClientsSection() {
  const locale = await getLocale();
  const config = await getFeaturedClients(locale);
  const tabs = config.tabs.filter((tab) => tab.logos.length > 0);
  if (tabs.length === 0) {
    return null;
  }
  return <FeaturedClientsView tabs={tabs} displayMode={config.displayMode} />;
}
