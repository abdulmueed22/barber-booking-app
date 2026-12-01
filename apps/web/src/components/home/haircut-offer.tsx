import Image from 'next/image';
import Link from 'next/link';

/** Home promo banner: the haircut offer artwork, linking to shops that offer haircuts. */
export function HaircutOffer() {
  return (
    <section aria-label="Haircut offer" className="mx-auto w-full max-w-6xl px-4 pt-12">
      <Link
        href="/shops?category=haircut"
        className="group mx-auto block max-w-4xl cursor-pointer overflow-hidden rounded-xl shadow-sm transition-shadow duration-200 hover:shadow-md focus-visible:ring-[3px] focus-visible:ring-ring/60 focus-visible:outline-none motion-reduce:transition-none"
      >
        <Image
          src="/illustrations/haircut-offer.webp"
          alt="50% off any haircut. Browse barbershops that offer haircuts."
          width={932}
          height={398}
          sizes="(min-width: 928px) 896px, 100vw"
          className="h-auto w-full transition-transform duration-300 group-hover:scale-[1.01] motion-reduce:transition-none motion-reduce:group-hover:scale-100"
        />
      </Link>
    </section>
  );
}
