import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = {
  title: 'Terms of Service',
  description: 'Terms for accessing and using CODEPULSE.',
  alternates: { canonical: '/terms' },
  robots: { index: false, follow: true },
};

const sections = [
  ['1. Operator and acceptance', 'CODEPULSE is operated by [Insert legal entity or responsible operator]. By accessing or using the service, you agree to the terms that the operator finalizes and publishes. Replace this draft with reviewed terms and a valid effective date before public launch.'],
  ['2. Accounts and security', 'You are responsible for providing accurate registration information, protecting your credentials, and activity performed through your account. Notify the operator promptly if you believe your account or credentials have been compromised. The operator may suspend access where reasonably necessary to protect the service or users, subject to applicable law.'],
  ['3. Permitted use', 'Use CODEPULSE only for lawful purposes and only with GitHub accounts and repositories you are authorized to access. Do not attempt to bypass access controls, interfere with the service, introduce malicious code, abuse API limits, or access another user workspace without permission.'],
  ['4. GitHub integrations', 'GitHub is a third-party service governed by its own terms and policies. CODEPULSE requests repository metadata and activity through configured integrations. The current product is designed for read-only GitHub access and does not promise to modify repository content. Integration availability and returned data depend on GitHub permissions, API availability, and rate limits.'],
  ['5. Analytics and source indicators', 'Repository activity counts, collaboration timings, attention queues, and source-quality indicators are informational tools. They may be bounded by API sampling, data availability, and heuristic analysis. They are not employment, performance, security, compliance, or legal assessments and should not be the sole basis for consequential decisions about individuals or software.'],
  ['6. Availability and changes', 'The service may change, become temporarily unavailable, or contain errors. The operator should define any service-level commitments, maintenance notices, support response times, and paid plan terms here before offering them. No paid plans or service-level guarantees are represented by this draft.'],
  ['7. Intellectual property and user data', 'You retain rights you hold in content and data you submit or connect. You grant the operator only the permissions necessary to host, process, and display that information to provide the service. The operator must add a clear description of its own software and brand rights and any open-source license before publication.'],
  ['8. Disclaimers and liability', 'To the extent permitted by applicable law, CODEPULSE is provided without a guarantee that repository data, metrics, or analysis will be complete, uninterrupted, or error-free. The operator must have counsel draft jurisdiction-appropriate warranty, liability, indemnity, and consumer-rights provisions rather than relying on generic boilerplate.'],
  ['9. Suspension and termination', 'The operator may restrict or terminate access for misuse or security reasons, subject to applicable law. Explain the actual account closure, data export, deletion, and appeal processes here once those processes are implemented and verified.'],
  ['10. Governing law and contact', 'Governing law, jurisdiction, dispute resolution, and required notices must be completed by the operator with qualified legal advice. Contact: [Insert legal notice and support email].'],
];

export default function TermsPage() {
  return (
    <main className="shell" style={{ maxWidth: 900, minHeight: '100vh' }}>
      <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 18, flexWrap: 'wrap' }}>
        <Link className="brand" href="/">CODE<span>PULSE</span></Link>
        <Link className="text-link" href="/">Back to home</Link>
      </header>
      <article style={{ maxWidth: 760, margin: '72px auto 90px' }}>
        <div className="eyebrow">LEGAL / SERVICE USE</div>
        <h1 style={{ fontSize: 'clamp(36px, 6vw, 54px)', letterSpacing: -2, margin: '14px 0' }}>Terms of Service</h1>
        <p className="muted">Draft for operator and legal review. This is not a final contract and must be completed before public launch.</p>
        <p className="muted">Effective date: [Add publication date]</p>
        <div className="panel" style={{ margin: '28px 0', borderRadius: 4 }}>
          <strong>Required operator details</strong>
          <p className="muted">Legal operator name: [Insert legal entity or responsible operator]</p>
          <p className="muted">Notice / support email: [Insert monitored contact]</p>
          <p className="muted">Governing law and jurisdiction: [Obtain legal advice and complete]</p>
        </div>
        {sections.map(([heading, body]) => (
          <section key={heading} style={{ marginTop: 28 }}>
            <h2 style={{ fontSize: 21 }}>{heading}</h2>
            <p className="muted" style={{ lineHeight: 1.85 }}>{body}</p>
          </section>
        ))}
        <p className="muted" style={{ marginTop: 44, fontSize: 12 }}>This page is a drafting aid, not legal advice. Have qualified counsel review it for the operator's jurisdiction, business model, and intended users.</p>
      </article>
    </main>
  );
}
