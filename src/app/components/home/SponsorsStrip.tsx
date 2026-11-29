const STRIP = '/sponsors-strip.png';

export default function SponsorsStrip() {
  return (
    <section aria-label="رعاة النادي" className="overflow-hidden border-y border-[#F5D061]/20 bg-[#140308] py-3 sm:py-4">
      <p className="mb-2 text-center text-[11px] font-black text-[#F5D061] sm:mb-3">رعاة النادي</p>
      <div className="overflow-hidden [mask-image:linear-gradient(to_left,transparent,black_7%,black_93%,transparent)]">
        <div className="sponsor-track flex w-max items-center" dir="ltr">
          <img src={STRIP} alt="رعاة نادي التمريض" className="h-12 w-auto sm:h-16" />
          <img src={STRIP} alt="" aria-hidden="true" className="h-12 w-auto sm:h-16" />
        </div>
      </div>
    </section>
  );
}
