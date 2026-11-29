export default function About() {
  return (
    <section data-home="about" data-home-mobile className="py-16 sm:py-20 bg-[#FBF8F1]" dir="rtl">
      <div className="max-w-3xl mx-auto px-6 text-center space-y-5">
        <h2 data-home="about-title" className="text-3xl sm:text-4xl font-black text-[#630517]">
          من نحن؟
        </h2>
        <div data-home="about-line" className="mx-auto h-1 w-16 rounded-full bg-[#F5D061]" />
        <p data-home="about-copy" className="text-slate-700 leading-relaxed">
          نادي التمريض بجامعة حفر الباطن مجتمع طلابي يهدف إلى تطوير المعرفة، وبناء المهارات القيادية، وصناعة أثر في مجال التمريض.
        </p>
        <p data-home="about-copy" className="text-slate-600 leading-relaxed">
          نعمل عبر لجان طلابية تنظّم الفعاليات، وتدعم الطلبة، وتسهم في خدمة الكلية والمجتمع.
        </p>
      </div>
    </section>
  );
}
