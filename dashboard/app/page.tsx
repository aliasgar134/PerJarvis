import { NetworkOverview } from '../components/network-overview';

export default function Page() {
  const environment = process.env.VERCEL_ENV === 'production' ? 'Production'
    : process.env.VERCEL_ENV === 'preview' ? 'Preview' : 'Local';
  return <NetworkOverview environment={environment} />;
}
