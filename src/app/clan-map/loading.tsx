import React from "react";
import { RouteLoading } from "@/components/RouteLoading";

export default function Loading() {
  return (
    <RouteLoading
      title="Opening the Clan Map…"
      subtitle="Placing every published clan and the members they share"
    />
  );
}
