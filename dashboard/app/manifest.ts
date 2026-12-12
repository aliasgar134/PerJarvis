import type { MetadataRoute } from 'next';
export default function manifest(): MetadataRoute.Manifest {
  return { name: 'JARVIS Personal Assistant', short_name: 'JARVIS', description: 'Private personal assistant and device workspace', start_url: '/', display: 'standalone', background_color: '#080c13', theme_color: '#080c13', icons: [{ src: '/pdx.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' }] };
}
