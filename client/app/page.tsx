import LandingClient from '@/components/pages/LandingClient';
import { fetchPublishedFaqs } from '@/lib/publicBlog';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const faqData = await fetchPublishedFaqs({ home: true });
  return <LandingClient faqs={faqData?.faqs || []} />;
}
