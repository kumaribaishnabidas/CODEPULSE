import './globals.css';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'CODEPULSE — Developer Intelligence',
  description: 'Understand repository activity with trustworthy engineering analytics.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
