import { notFound } from 'next/navigation';
import PorschePreviewPage from '../../../../views/PorschePreviewPage';

export default function Page() {
  if (process.env.NODE_ENV === 'production') {
    notFound();
  }
  return <PorschePreviewPage />;
}
