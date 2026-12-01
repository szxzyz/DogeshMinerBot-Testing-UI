import CreatePanel from "@/components/CreatePanel";
import { useLocation } from "wouter";
import { useCallback } from "react";

export default function CreateTaskPage() {
  const [, setLocation] = useLocation();
  const handleClose = useCallback(() => setLocation("/"), [setLocation]);
  return <CreatePanel open onClose={handleClose} pageMode />;
}
