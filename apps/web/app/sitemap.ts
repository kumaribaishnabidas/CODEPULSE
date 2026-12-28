import type { MetadataRoute } from 'next';

const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || 'https://codepulse-aold.vercel.app').replace(/\/$/, '');

export default function sitemap(): MetadataRoute.Sitemap {
  // Legal pages stay out of the index until operator details and legal review are complete.
  return [{ url: siteUrl, changeFrequency: 'weekly', priority: 1 }];
}
