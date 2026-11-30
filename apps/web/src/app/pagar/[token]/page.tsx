import { PaymentCheckout } from "@/components/payment-checkout";

type PageProps = {
  params: Promise<{ token: string }>;
};

export default async function PagarPage({ params }: PageProps) {
  const { token } = await params;

  return (
    <main className="relative min-h-screen overflow-hidden">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,_hsl(28_70%_94%)_0%,_hsl(0_0%_100%)_55%,_hsl(200_40%_96%)_100%)]"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute -right-24 top-16 h-72 w-72 rounded-full bg-[hsl(28_85%_70%_/_0.25)] blur-3xl"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute -left-16 bottom-10 h-64 w-64 rounded-full bg-[hsl(200_60%_70%_/_0.2)] blur-3xl"
      />

      <div className="relative mx-auto flex min-h-screen w-full max-w-lg flex-col justify-center gap-8 px-6 py-16">
        <header className="space-y-3 text-center animate-in fade-in duration-700">
          <p className="text-xs font-medium uppercase tracking-[0.2em] text-muted-foreground">
            Impressão Sua
          </p>
          <h1 className="text-4xl font-semibold tracking-tight text-foreground sm:text-5xl">
            Pagar orçamento
          </h1>
          <p className="text-muted-foreground">
            Escolha Pix ou cartão para concluir o pedido.
          </p>
        </header>

        <PaymentCheckout token={token} />
      </div>
    </main>
  );
}
