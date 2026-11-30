import Link from "next/link";

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="site-footer__inner">
        <p className="site-footer__brand">Impressão Sua</p>
        <p className="site-footer__copy">
          Peças em impressão 3D sob encomenda — colecionáveis autorais, feitos
          sob medida.
        </p>
        <div className="site-footer__links">
          <Link href="/catalogo">Catálogo</Link>
          <Link href="/criar-arte">Crie sua Arte</Link>
          <Link href="/minhas-artes">Minhas artes</Link>
        </div>
      </div>
    </footer>
  );
}
