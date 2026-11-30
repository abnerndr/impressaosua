"use client";

import { useState } from "react";
import { Model3DViewer, type Model3DOption } from "@impressaosua/model-3d-viewer";

const DEMO_MODELS: Model3DOption[] = [
  {
    id: "model-1",
    label: "Modelo 3D #1",
    glbUrl: "/models/sample-a.glb",
  },
  {
    id: "model-2",
    label: "Modelo 3D #2",
    glbUrl: "/models/sample-b.glb",
  },
];

export function Model3DViewerDemo() {
  const [approvedId, setApprovedId] = useState<string | null>(null);

  return (
    <div className="space-y-3">
      <Model3DViewer models={DEMO_MODELS} onApprove={setApprovedId} />
      {approvedId ? (
        <p className="text-sm text-muted-foreground">
          Seleção registrada (demo): <code>{approvedId}</code>
        </p>
      ) : null}
    </div>
  );
}
