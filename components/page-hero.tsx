import { getImageProps, type StaticImageData } from 'next/image';

type Props = { title: string; lead: string; img?: StaticImageData; /** Portrait framing of the same picture, for phones. */ tall?: StaticImageData; alt?: string };

function Picture({ img, tall, alt }: { img: StaticImageData; tall: StaticImageData; alt: string }) {
  const common = { alt, sizes: '100vw', quality: 75, loading: 'eager', fetchPriority: 'high' } as const;
  const { props: { srcSet: portrait } } = getImageProps({ ...common, src: tall });
  const { props } = getImageProps({ ...common, src: img });
  return (
    <picture>
      <source media="(max-aspect-ratio: 9/10)" srcSet={portrait} sizes="100vw" />
      <img {...props} alt={alt} />
    </picture>
  );
}

/** Opening of the inner pages: one full-bleed picture, or a plain light ground when there is none. */
export function PageHero({ title, lead, img, tall, alt }: Props) {
  return (
    <header className={`hero${img ? ' hero--img' : ''}`} data-head={img ? 'dark' : 'light'}>
      {img && (
        <div className="hero-img">
          <Picture img={img} tall={tall ?? img} alt={alt ?? ''} />
        </div>
      )}
      <div className="hero-copy">
        <h1 className="h-page">{title}</h1>
        <p className="lead">{lead}</p>
      </div>
    </header>
  );
}
