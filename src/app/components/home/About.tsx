const AXES = ['المعرفة', 'القيادة', 'الأثر', 'الفعاليات', 'خدمة المجتمع'];

export default function About() {
  return (
    <section data-home="about" data-home-mobile className="bg-[#FBF8F1] py-10 sm:py-16" dir="rtl">
      <div className="mx-auto max-w-3xl space-y-4 px-5 text-center sm:space-y-5 sm:px-6">
        <h2 data-home="about-title" data-home-reveal className="text-3xl font-black text-[#630517] sm:text-4xl">
          من نحن؟
        </h2>
        <div data-home="about-line" data-home-reveal className="mx-auto h-1 w-16 rounded-full bg-[#F5D061]" />
        <p data-home="about-copy" data-home-reveal className="leading-relaxed text-slate-700">
          نادي التمريض بجامعة حفر الباطن مجتمع طلابي يهدف إلى تطوير المعرفة، وبناء المهارات القيادية، وصناعة أثر في مجال التمريض.
        </p>
        <p data-home="about-copy" data-home-reveal className="leading-relaxed text-slate-600">
          نعمل عبر لجان طلابية تنظّم الفعاليات، وتدعم الطلبة، وتسهم في خدمة الكلية والمجتمع.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
          {AXES.map((axis) => (
            <span
              key={axis}
              data-home-reveal
              className="inline-flex rounded-full border border-[#630517]/15 bg-white px-3 py-1.5 text-xs font-black text-[#630517] shadow-sm"
            >
              {axis}
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}
