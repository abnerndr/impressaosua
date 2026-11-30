import type { Metadata } from "next";
import { Model3DViewerDemo } from "@/components/model-3d-viewer-demo";

export const metadata: Metadata = {
  title: "Visualizador 3D",
};

export default function Visualizador3DPage() {
  return (
    <main className="page-wrap" style={{ maxWidth: "48rem" }}>
      <header className="page-hero">
        <h1>Visualizador 3D</h1>
        <p>
          Compare as duas variações do modelo, gire, dê zoom e aprove a
          escolhida.
        </p>
      </header>
      <Model3DViewerDemo />
    </main>
  );
}
