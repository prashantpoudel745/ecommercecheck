import CustomerOverview from "@/components/crm/CustomerOverview";
import { ModulePageFrame } from "@/components/layout/ModulePageFrame";

export default function CRM() {
  return (
    <ModulePageFrame
      kicker=""
      title="Customer Relationship Management"
      subtitle=""
    >
      <CustomerOverview />
    </ModulePageFrame>
  );
}
