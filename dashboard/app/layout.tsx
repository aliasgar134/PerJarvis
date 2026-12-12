import type { Metadata } from 'next';
import '@fontsource-variable/geist';
import './globals.css';

export const metadata: Metadata = {
  title: 'Network overview · PDX Control Centre',
  description: 'Live connectivity checks for the Personal Device Ecosystem.',
  robots: { index: false, follow: false },
  icons: { icon: '/pdx.svg' },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
