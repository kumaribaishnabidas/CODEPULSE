import './globals.css';
import type { Metadata } from 'next';
import CommandPalette from '../components/CommandPalette';

const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || 'https://codepulse-aold.vercel.app').replace(/\/$/, '');
const description = 'Explore GitHub repository activity, collaboration signals, work queues, and transparent source-health indicators in one developer intelligence workspace.';

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: 'CODEPULSE | Developer Intelligence Platform',
    template: '%s | CODEPULSE',
  },
  description,
  applicationName: 'CODEPULSE',
  alternates: { canonical: '/' },
  openGraph: {
    type: 'website',
    url: siteUrl,
    siteName: 'CODEPULSE',
    title: 'CODEPULSE | Developer Intelligence Platform',
    description,
  },
  twitter: {
    card: 'summary',
    title: 'CODEPULSE | Developer Intelligence Platform',
    description,
  },
  robots: { index: true, follow: true },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <CommandPalette />
        {children}
      </body>
    </html>
  );
}
