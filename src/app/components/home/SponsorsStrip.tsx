import Link from 'next/link';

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
    <Link
      href="/discover#discover-sponsors"
      aria-label="الانتقال إلى شركاء النجاح والرعاة"
      className="group block overflow-hidden border-y border-[#F5D061]/20 bg-[#140308] py-3 sm:py-4 transition hover:bg-[#1c070c]"
    >
      <p className="mb-2 text-center text-[11px] font-black text-[#F5D061] sm:mb-3">
        رعاة النادي
        <span className="mx-2 text-[#F5D061]/45">·</span>
        <span className="text-[#FFF6D6]/75 group-hover:text-[#F5D061] transition-colors">
          اضغط لاستعراض شركاء النجاح
        </span>
      </p>
      <div className="overflow-hidden [mask-image:linear-gradient(to_left,transparent,black_4%,black_96%,transparent)]" dir="ltr">
        <div className="sponsor-track">
          <SponsorRun labelled />
          <SponsorRun />
        </div>
      </div>
    </Link>
  );
}
