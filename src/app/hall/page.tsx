import type { Metadata } from 'next';
import HallExperience from '../components/HallExperience';

export const metadata: Metadata = {
  title: 'رواق الإنجازات — نادي التمريض',
  description: 'رواق تفاعلي تمشي فيه بين إنجازات طلبة كلية التمريض في جامعة حفر الباطن.',
};

export default function HallPage() {
  return <HallExperience />;
}
