import Link from "next/link";
import { Model3DViewerDemo } from "@/components/model-3d-viewer-demo";

export default function AdminVisualizador3DPage() {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-3xl flex-col gap-8 px-6 py-16">
      <header className="space-y-2">
        <p className="text-sm text-muted-foreground">
          <Link href="/" className="underline-offset-4 hover:underline">
            ← Voltar
          </Link>
        </p>
        <h1 className="text-3xl font-semibold tracking-tight">
          Visualizador 3D (Backoffice)
        </h1>
        <p className="text-muted-foreground">
          Mesmo componente compartilhado do site — útil para revisar modelos
          antes de aprovar orçamentos.
        </p>
      </header>

      <Model3DViewerDemo />
    </main>
  );
}
