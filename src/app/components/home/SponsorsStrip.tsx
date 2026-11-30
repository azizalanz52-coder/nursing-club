const STRIP = '/sponsors-strip.png';
const COPIES = 8;

function SponsorRun({ labelled = false }: { labelled?: boolean }) {
  return (
    <div className="flex shrink-0 items-center">
      {Array.from({ length: COPIES }, (_, index) => (
        <img
          key={index}
          src={STRIP}
          alt={labelled && index === 0 ? 'رعاة نادي التمريض' : ''}
          aria-hidden={labelled && index === 0 ? undefined : true}
          draggable={false}
          className="h-12 w-auto shrink-0 sm:h-16"
        />
      ))}
    </div>
  );
}

export default function SponsorsStrip() {
  return (
    <section aria-label="رعاة النادي" className="overflow-hidden border-y border-[#F5D061]/20 bg-[#140308] py-3 sm:py-4">
      <p className="mb-2 text-center text-[11px] font-black text-[#F5D061] sm:mb-3">رعاة النادي</p>
      <div className="overflow-hidden [mask-image:linear-gradient(to_left,transparent,black_4%,black_96%,transparent)]" dir="ltr">
        <div className="sponsor-track">
          <SponsorRun labelled />
          <SponsorRun />
        </div>
      </div>
    </section>
  );
}
