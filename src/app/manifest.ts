import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'نادي التمريض',
    short_name: 'نادي التمريض',
    description: 'موقع نادي التمريض بجامعة حفر الباطن',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: '#140308',
    theme_color: '#630517',
    lang: 'ar',
    dir: 'rtl',
    icons: [
      { src: '/logo.png', sizes: '192x192', type: 'image/png' },
      { src: '/logo.png', sizes: '512x512', type: 'image/png' },
    ],
  };
}
