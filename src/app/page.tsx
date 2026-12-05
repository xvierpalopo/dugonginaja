import { WelcomeView } from '@/components/WelcomeView';

// Legacy `/?mode=dokumen|teleprompter|karaoke` links are redirected in src/middleware.ts.
export default function HomePage() {
  return <WelcomeView />;
}
