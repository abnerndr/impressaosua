import Link from "next/link";
import { ART_STYLE_LABELS } from "@impressaosua/shared";
import { HeroSculpture } from "@/components/hero-sculpture";

const HOW_IT_WORKS = [
  {
    title: "Envie uma foto",
    text: "Escolha o estilo e, se quiser, acrescente detalhes no prompt opcional.",
  },
  {
    title: "Aprove o visual",
    text: "Compare três propostas em 2D e depois dois modelos 3D interativos.",
  },
  {
    title: "Receba impresso",
    text: "Solicite o orçamento com WhatsApp e endereço — nós cuidamos da impressão.",
  },
] as const;

export default function HomePage() {
  return (
    <>
      <section className="home-hero" aria-label="Apresentação">
        <div className="home-hero__inner">
          <div className="home-hero__copy">
            <p className="home-hero__brand">Impressão Sua</p>
            <h1 className="home-hero__headline">
              Colecionáveis 3D feitos sob medida a partir da sua foto.
            </h1>
            <p className="home-hero__lead">
              Do ateliê digital à impressora: transforme momentos em peças
              sólidas, autorais e prontas para a prateleira.
            </p>
            <div className="home-hero__actions">
              <Link href="/criar-arte" className="btn-primary">
                Crie sua Arte
              </Link>
              <Link href="/catalogo" className="btn-ghost">
                Ver catálogo
              </Link>
            </div>
          </div>
          <div className="home-hero__visual">
            <HeroSculpture />
          </div>
        </div>
      </section>

      <section className="home-section" aria-labelledby="tipos-titulo">
        <p className="home-section__eyebrow">Projetos</p>
        <h2 id="tipos-titulo" className="home-section__title">
          Tipos de projetos 3D
        </h2>
        <p className="home-section__lead">
          Três caminhos criativos no estúdio — todos pensados para geometria
          robusta e impressão estável.
        </p>
        <div className="project-types">
          {(
            Object.entries(ART_STYLE_LABELS) as Array<[string, string]>
          ).map(([key, label]) => (
            <article key={key} className="project-type">
              <h3 className="project-type__title">{label}</h3>
              <p className="project-type__text">
                {key === "toy_box" &&
                  "Personagem estilizado com acessórios temáticos e presença de vitrine."}
                {key === "vinyl_chibi" &&
                  "Proporções cabeçudas, acabamento mate e base circular estável."}
                {key === "realistic_miniature" &&
                  "Miniatura fiel à foto, pose compacta e base sólida para impressão."}
              </p>
            </article>
          ))}
        </div>
      </section>

      <section className="home-section" aria-labelledby="como-titulo">
        <p className="home-section__eyebrow">Processo</p>
        <h2 id="como-titulo" className="home-section__title">
          Como funciona
        </h2>
        <p className="home-section__lead">
          Um fluxo curto, visual e transparente — sem expor parâmetros técnicos
          de filamento ou tempo de máquina.
        </p>
        <div className="how-steps">
          {HOW_IT_WORKS.map((step) => (
            <article key={step.title} className="how-step">
              <h3 className="how-step__title">{step.title}</h3>
              <p className="how-step__text">{step.text}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="home-cta-band" aria-label="Próximo passo">
        <div>
          <h2 className="home-cta-band__title">Pronto para começar?</h2>
          <p className="home-cta-band__text">
            Abra o estúdio ou explore peças prontas do catálogo.
          </p>
        </div>
        <div className="home-hero__actions">
          <Link href="/criar-arte" className="btn-primary">
            Crie sua Arte
          </Link>
          <Link href="/catalogo" className="btn-ghost">
            Ir ao catálogo
          </Link>
        </div>
      </section>
    </>
  );
}
