import type { Metadata } from "next";
import { requireCapability } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/page-header";
import { IntakeWizard } from "../intake-wizard";
import { EMPTY_INTAKE } from "@/lib/validation/intake-form";
import { PRIORITIES, type Priority } from "@/lib/validation/intake";
import { isoDateFromToday } from "@/lib/format";
import { applyTemplateChoice } from "@/lib/site-templates/apply";
import { getDisplayPackages } from "@/lib/queries/display-packages";

export const metadata: Metadata = { title: "New client request" };

export default async function NewProjectPage({ searchParams }: PageProps<"/projects/new">) {
  const { template } = await searchParams;
  const user = await requireCapability("project.create");
  const supabase = await createClient();
  const { data: settings } = await supabase
    .from("app_settings")
    .select("key, value")
    .in("key", ["default_deadline_days", "default_priority"]);
  const map = Object.fromEntries((settings ?? []).map((s) => [s.key, s.value]));
  const days = typeof map.default_deadline_days === "number" ? map.default_deadline_days : 21;
  const priority = (PRIORITIES as readonly string[]).includes(map.default_priority) ? (map.default_priority as Priority) : "normal";
  const deadline = isoDateFromToday(days);
  const livePackages = await getDisplayPackages();
  const packagePrices = Object.fromEntries(livePackages.map((item) => [item.slug, item.displayPrice]));

  return (
    <div className="mx-auto grid max-w-4xl gap-6">
      <PageHeader
        title="New client request"
        description={user.role === "sales"
          ? "Add the client details, choose a design with its fixed price, and create the secure booking link. Management gets the project after payment is confirmed."
          : "Fill in what the client told you. You can save a draft at any time and finish later."}
        back={{ href: "/projects", label: "Projects" }}
      />
      <IntakeWizard mode="create" salesMode={user.role === "sales"} initialValues={applyTemplateChoice({ ...EMPTY_INTAKE, deadline, priority }, template)} packagePrices={packagePrices} />
    </div>
  );
}
