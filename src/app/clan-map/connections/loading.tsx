import React from "react";
import { RouteLoading } from "@/components/RouteLoading";

export default function Loading() {
  return (
    <RouteLoading
      title="Finding connected clans…"
      subtitle="Comparing members across clans"
    />
  );
}
