import React from "react";
import {AIAnalysis} from "../../../shared/components/ui/AIAnalysis";

function PropertyAISummary({
  property,
  csrfToken,
}: {
  property: any;
  csrfToken?: string;
}) {
  const title = property?.title || "ملک";
  const id = property?.id;
  if (id == null) {
    return null;
  }
  return (
    <AIAnalysis
      key={id}
      entity="property"
      id={id}
      csrfToken={csrfToken}
      title={`تحلیل ملک «${title}» توسط هوش مصنوعی`}
    />
  );
}

export { PropertyAISummary };
