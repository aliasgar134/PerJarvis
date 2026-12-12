import { JarvisApp } from '../components/jarvis-app';

export default function Page() {
  const environment = process.env.VERCEL_ENV === 'production' ? 'Production'
    : process.env.VERCEL_ENV === 'preview' ? 'Preview' : 'Local';
  return <JarvisApp environment={environment} />;
}
