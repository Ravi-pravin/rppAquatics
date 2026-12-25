export default function PageIntro({ eyebrow, title, description }) {
  return (
    <section className="page-intro">
      {eyebrow ? <p className="eyebrow">{eyebrow}</p> : null}
      <h1>{title}</h1>
      {description ? <p className="page-lead">{description}</p> : null}
    </section>
  );
}
