import React from "react";
import { RouteLoading } from "@/components/RouteLoading";

export default function Loading() {
  return (
    <RouteLoading
      fullScreen
      title="Opening the full chart…"
      subtitle="Laying out the whole clan"
    />
  );
}
