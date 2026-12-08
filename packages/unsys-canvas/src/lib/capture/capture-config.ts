import type { UnsysCanvasCaptureSchemaMeta } from "@/lib/capture/types";
import type { UnsysCanvasCaptureStore } from "@/lib/capture/store";

export type UnsysCanvasCaptureProps = {
  enabled: boolean;
  label?: string;
  schema?: UnsysCanvasCaptureSchemaMeta | null;
  modelId?: string;
  onOpenSettings?: () => void;
  store?: UnsysCanvasCaptureStore;
};
