import type { Metadata } from "next";
import { StudioWizard } from "@/components/studio/studio-wizard";

export const metadata: Metadata = {
  title: "Crie sua Arte",
  description:
    "Estúdio Impressão Sua — foto, estilo, propostas 2D, modelos 3D e orçamento sem expor filamento ou tempo de impressão.",
};

export default function CriarArtePage() {
  return (
    <main className="page-wrap page-wrap--studio">
      <StudioWizard />
    </main>
  );
}
