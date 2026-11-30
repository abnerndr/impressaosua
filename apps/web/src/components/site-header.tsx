"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

const NAV = [
  { href: "/", label: "Início" },
  { href: "/catalogo", label: "Catálogo" },
  { href: "/criar-arte", label: "Crie sua Arte" },
  { href: "/minhas-artes", label: "Minhas artes" },
] as const;

export function SiteHeader() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  return (
    <header className="site-header">
      <div className="site-header__inner">
        <Link href="/" className="site-brand" aria-label="Impressão Sua — início">
          <span className="site-brand__mark" aria-hidden />
          <span className="site-brand__name">Impressão Sua</span>
        </Link>

        <button
          type="button"
          className="site-nav-toggle"
          aria-expanded={open}
          aria-controls="site-nav"
          onClick={() => setOpen((v) => !v)}
        >
          <span className="sr-only">{open ? "Fechar menu" : "Abrir menu"}</span>
          <span aria-hidden className={cn("site-nav-toggle__bars", open && "is-open")} />
        </button>

        <nav
          id="site-nav"
          className={cn("site-nav", open && "is-open")}
          aria-label="Principal"
        >
          {NAV.map((item) => {
            const active =
              item.href === "/"
                ? pathname === "/"
                : pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn("site-nav__link", active && "is-active")}
              >
                {item.label}
              </Link>
            );
          })}
          <Link href="/criar-arte" className="site-nav__cta">
            Crie sua Arte
          </Link>
        </nav>
      </div>
    </header>
  );
}
