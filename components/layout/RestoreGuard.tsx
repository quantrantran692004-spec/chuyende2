"use client";
import { useEffect } from "react";

export function RestoreGuard() {
  useEffect(() => {
    function restore(event: PageTransitionEvent) {
      if (event.persisted) location.reload();
    }
    window.addEventListener("pageshow", restore);
    return () => window.removeEventListener("pageshow", restore);
  }, []);
  return null;
}
