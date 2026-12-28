import { getToken } from '@vercel/connect';
import { NextRequest, NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const CONNECTOR = 'github/killer';
const GITHUB_API = 'https://api.github.com';

export async function GET(request: NextRequest) {
  const authorization = request.headers.get('authorization');
  if (!authorization?.startsWith('Bearer ')) {
    return NextResponse.json({ detail: 'Authentication required.' }, { status: 401 });
  }

  // Validate the CODEPULSE session with the API before exposing installation metadata.
  try {
    const sessionCheck = await fetch(new URL('/api/v1/auth/me', request.url), {
      headers: { Authorization: authorization },
      cache: 'no-store',
    });
    if (!sessionCheck.ok) {
      return NextResponse.json({ detail: 'Your CODEPULSE session is invalid or expired.' }, { status: 401 });
    }
  } catch {
    return NextResponse.json({ detail: 'Unable to validate your CODEPULSE session.' }, { status: 503 });
  }

  try {
    const installationToken = await getToken(CONNECTOR, {
      subject: { type: 'app' },
    });

    const allRepositories: Array<{
      id: number;
      full_name: string;
      html_url: string;
      private?: boolean;
      description: string | null;
      language: string | null;
      stargazers_count: number;
      forks_count?: number;
      default_branch: string;
    }> = [];

    // GitHub returns at most 100 installation repositories per page.
    // Bound pagination to protect function duration and provider rate limits.
    for (let page = 1; page <= 10; page += 1) {
      const githubResponse = await fetch(
        `${GITHUB_API}/installation/repositories?per_page=100&page=${page}`,
        {
          headers: {
            Accept: 'application/vnd.github+json',
            Authorization: `Bearer ${installationToken}`,
            'X-GitHub-Api-Version': '2022-11-28',
          },
          cache: 'no-store',
        },
      );

      if (!githubResponse.ok) {
        return NextResponse.json(
          { detail: 'GitHub rejected the app installation request. Check the GitHub App installation and repository permissions.' },
          { status: 502, headers: { 'Cache-Control': 'private, no-store' } },
        );
      }

      const payload: { repositories?: typeof allRepositories } = await githubResponse.json();
      const batch = Array.isArray(payload.repositories) ? payload.repositories : [];
      allRepositories.push(...batch);
      if (batch.length < 100) break;
    }

    const repositories = allRepositories
      .filter((repository) => repository.private === false)
      .map((repository) => ({
        id: repository.id,
        full_name: repository.full_name,
        html_url: repository.html_url,
        description: repository.description,
        language: repository.language,
        stars: repository.stargazers_count,
        forks: repository.forks_count ?? 0,
        default_branch: repository.default_branch,
      }));

    return NextResponse.json(
      { repositories, total_count: repositories.length, truncated: allRepositories.length === 1000 },
      { headers: { 'Cache-Control': 'private, no-store' } },
    );
  } catch {
    return NextResponse.json(
      { detail: 'Vercel Connect could not issue a GitHub app token. Confirm that github/killer exists and is attached to this Vercel project and environment.' },
      { status: 503 },
    );
  }
}


export async function POST(request: NextRequest) {
  const authorization = request.headers.get('authorization');
  if (!authorization?.startsWith('Bearer ')) {
    return NextResponse.json({ detail: 'Authentication required.' }, { status: 401 });
  }

  let repositoryIds: number[];
  try {
    const body = await request.json();
    repositoryIds = body?.repository_ids;
    if (
      !Array.isArray(repositoryIds) ||
      repositoryIds.length < 1 ||
      repositoryIds.length > 100 ||
      repositoryIds.some((id: unknown) => !Number.isSafeInteger(id) || (id as number) <= 0)
    ) {
      return NextResponse.json(
        { detail: 'Select between 1 and 100 valid repositories.' },
        { status: 422 },
      );
    }
    if (new Set(repositoryIds).size !== repositoryIds.length) {
      return NextResponse.json({ detail: 'Duplicate repository selections are not allowed.' }, { status: 422 });
    }
  } catch {
    return NextResponse.json({ detail: 'A valid JSON repository selection is required.' }, { status: 400 });
  }

  // Validate the CODEPULSE session before issuing or using the installation token.
  try {
    const sessionCheck = await fetch(new URL('/api/v1/auth/me', request.url), {
      headers: { Authorization: authorization },
      cache: 'no-store',
    });
    if (!sessionCheck.ok) {
      return NextResponse.json({ detail: 'Your CODEPULSE session is invalid or expired.' }, { status: 401 });
    }
  } catch {
    return NextResponse.json({ detail: 'Unable to validate your CODEPULSE session.' }, { status: 503 });
  }

  try {
    const installationToken = await getToken(CONNECTOR, {
      subject: { type: 'app' },
    });
    const importResponse = await fetch(new URL('/api/v1/integrations/github/app-import', request.url), {
      method: 'POST',
      headers: {
        Authorization: authorization,
        'Content-Type': 'application/json',
        'X-GitHub-App-Token': installationToken,
      },
      body: JSON.stringify({ repository_ids: repositoryIds }),
      cache: 'no-store',
    });
    const payload = await importResponse.json().catch(() => ({ detail: 'Repository import failed.' }));
    return NextResponse.json(payload, {
      status: importResponse.status,
      headers: { 'Cache-Control': 'private, no-store' },
    });
  } catch {
    return NextResponse.json(
      { detail: 'Vercel Connect could not issue a GitHub app token. Confirm that github/killer exists and is attached to this Vercel project and environment.' },
      { status: 503, headers: { 'Cache-Control': 'private, no-store' } },
    );
  }
}
