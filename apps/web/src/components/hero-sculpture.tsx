/** Escultura CSS de colecionável — âncora visual do hero (sem marcas de terceiros). */
export function HeroSculpture() {
  return (
    <div className="hero-sculpture" aria-hidden>
      <div className="hero-sculpture__glow" />
      <div className="hero-sculpture__pedestal" />
      <div className="hero-sculpture__body">
        <div className="hero-sculpture__head" />
        <div className="hero-sculpture__torso" />
        <div className="hero-sculpture__legs">
          <span />
          <span />
        </div>
      </div>
      <div className="hero-sculpture__orbit" />
    </div>
  );
}
