import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Karyoflow',
    short_name: 'Karyoflow',
    description: 'Co-operative CRM and project management for teams.',
    start_url: '/dashboard',
    display: 'standalone',
    background_color: '#F6F8FB',
    theme_color: '#0F1E3D',
    icons: [
      { src: '/icon.svg', sizes: 'any', type: 'image/svg+xml' },
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
  };
}
