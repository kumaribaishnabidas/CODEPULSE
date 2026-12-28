import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = {
  title: 'Privacy Policy',
  description: 'How CODEPULSE handles account, repository, and integration data.',
  alternates: { canonical: '/privacy' },
  robots: { index: false, follow: true },
};

const sections = [
  {
    title: 'Information handled by CODEPULSE',
    body: [
      'Account information: the name and email address supplied during registration, plus authentication and session records needed to operate your account.',
      'Repository information: repository identifiers and metadata, and the GitHub activity data requested by features you use, such as commits, pull requests, issues, reviews, and source-file metadata.',
      'Integration credentials: when personal GitHub OAuth is enabled, the API stores the OAuth credential encrypted at rest so it can request the permitted GitHub data. The GitHub App import flow uses short-lived installation credentials server-side and does not return those credentials to the browser.',
      'Operational information: the service may process request, error, and security information required to operate and protect the application. Confirm the actual production logging and retention configuration before launch.',
    ],
  },
  {
    title: 'How information is used',
    body: [
      'To create and secure accounts, authenticate requests, associate imported repositories with the correct workspace, provide repository insights, generate bounded source-quality indicators, and maintain historical snapshots.',
      'CODEPULSE is designed for read-only GitHub activity and repository metadata access. It does not intentionally write commits, issues, pull requests, or other content to GitHub.',
    ],
  },
  {
    title: 'Browser storage and cookies',
    body: [
      'The current web client stores CODEPULSE access and refresh tokens in sessionStorage under CODEPULSE-specific keys. This is browser session storage, not a cookie. The current application does not intentionally set an analytics or advertising cookie.',
      'Reassess this section if the deployment adds cookies, analytics, advertising, embedded media, or other third-party scripts. Obtain any consent required by applicable law before enabling non-essential tracking.',
    ],
  },
  {
    title: 'Sharing and service providers',
    body: [
      'CODEPULSE sends requests to GitHub to retrieve the repository information needed for enabled integrations. The application is hosted using infrastructure selected by the operator; identify the actual hosting, database, email, monitoring, and other processors used in production before publishing this policy.',
      'Do not place OAuth secrets, access tokens, refresh tokens, or encryption keys in client-visible code or public logs. The operator should document any legally required disclosures and subprocessors.',
    ],
  },
  {
    title: 'Retention and account controls',
    body: [
      'Repository activity and source-quality history are retained within documented application limits. Current retention logic keeps at most 100 activity snapshots and 100 source-quality snapshots per repository per user; older snapshots are pruned as new successful snapshots are saved.',
      'The current profile interface supports changing a display name. A self-service account deletion and data export workflow is not documented as implemented. Before public launch, the operator must define a verified contact process for privacy requests, deletion requests, and applicable statutory rights.',
    ],
  },
  {
    title: 'Security',
    body: [
      'The project includes password hashing, session-bound refresh-token rotation, account-wide refresh-session revocation, API security headers, production configuration checks, and baseline authentication rate limits. No software can guarantee absolute security.',
      'The current authentication rate limiter is process-local. Production deployments with multiple workers or replicas require shared rate limiting at the gateway or through a shared atomic store.',
    ],
  },
  {
    title: 'Children and policy changes',
    body: [
      'The service is a developer-workflow tool and is not designed for children. The operator must set and publish an age policy appropriate to its intended audience and applicable law.',
      'The operator may update this policy as the service changes. Publish the effective date and a clear notice when material changes are made.',
    ],
  },
];

export default function PrivacyPage() {
  return (
    <main className="shell" style={{ maxWidth: 900, minHeight: '100vh' }}>
      <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 18, flexWrap: 'wrap' }}>
        <Link className="brand" href="/">CODE<span>PULSE</span></Link>
        <Link className="text-link" href="/">Back to home</Link>
      </header>
      <article style={{ maxWidth: 760, margin: '72px auto 90px' }}>
        <div className="eyebrow">LEGAL / DATA HANDLING</div>
        <h1 style={{ fontSize: 'clamp(36px, 6vw, 54px)', letterSpacing: -2, margin: '14px 0' }}>Privacy Policy</h1>
        <p className="muted">Draft for operator and legal review. Do not publish as a final legal policy until every operator-specific placeholder and production data flow has been verified.</p>
        <p className="muted">Effective date: [Add publication date]</p>
        <div className="panel" style={{ margin: '28px 0', borderRadius: 4 }}>
          <strong>Operator details must be completed before launch</strong>
          <p className="muted">Service operator / legal entity: [Insert legal name]</p>
          <p className="muted">Registered or business address: [Insert address, if applicable]</p>
          <p className="muted">Privacy contact: [Insert monitored privacy contact email]</p>
          <p className="muted">Production hosting and subprocessors: [Verify and list actual providers and locations]</p>
        </div>
        {sections.map(section => (
          <section key={section.title} style={{ marginTop: 30 }}>
            <h2 style={{ fontSize: 22 }}>{section.title}</h2>
            {section.body.map(paragraph => <p key={paragraph} className="muted" style={{ lineHeight: 1.85 }}>{paragraph}</p>)}
          </section>
        ))}
        <section style={{ marginTop: 34 }}>
          <h2 style={{ fontSize: 22 }}>Contact</h2>
          <p className="muted" style={{ lineHeight: 1.85 }}>For privacy questions or requests, contact the service operator at [Insert verified privacy contact email]. This placeholder must be replaced with a monitored contact before publication.</p>
        </section>
        <p className="muted" style={{ marginTop: 44, fontSize: 12 }}>This page is a product-specific drafting aid, not legal advice. Have qualified counsel review it for the operator's jurisdiction, users, and actual production data flows.</p>
      </article>
    </main>
  );
}
