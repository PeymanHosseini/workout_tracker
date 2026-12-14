import { createClient } from '@supabase/supabase-js';
import { NextResponse, type NextRequest } from 'next/server';
import { HealthPayloadError, parseHealthPayload } from '../../../../lib/health-import';

/**
 * POST /api/health/ingest — where the iPhone sends Apple Health numbers.
 *
 * Auth is a personal sync key (Settings → Apple Health), sent as `Authorization: Bearer ft_…`.
 * There's no session here: the key is the credential, and `ingest_health` resolves the user from
 * its hash. The route only uses the anon key — never the service_role key.
 */

export const dynamic = 'force-dynamic';

/** Plenty for 62 summarized days of every metric; an unsummarized month of samples fits too. */
const MAX_BODY_BYTES = 4 * 1024 * 1024;
/** `ingest_health` takes at most 62 days a call. */
const DAYS_PER_CALL = 62;

function json(status: number, body: Record<string, unknown>) {
  return NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
}

function keyFrom(request: NextRequest): string | null {
  const auth = request.headers.get('authorization') ?? '';
  const bearer = /^Bearer\s+(\S+)$/i.exec(auth.trim());
  const key = bearer?.[1] ?? request.headers.get('x-api-key')?.trim() ?? '';
  return /^ft_[0-9a-f]{48}$/.test(key) ? key : null;
}

export async function POST(request: NextRequest) {
  const key = keyFrom(request);
  if (!key) return json(401, { error: 'Missing or malformed sync key. Send "Authorization: Bearer ft_…".' });

  const declared = Number(request.headers.get('content-length') ?? 0);
  if (declared > MAX_BODY_BYTES) return json(413, { error: 'Payload too large.' });
  const text = await request.text();
  if (text.length > MAX_BODY_BYTES) return json(413, { error: 'Payload too large.' });

  let days;
  try {
    days = parseHealthPayload(JSON.parse(text));
  } catch (error) {
    const message = error instanceof HealthPayloadError ? error.message : 'Body is not valid JSON.';
    return json(400, { error: message });
  }

  const supabase = createClient(
    // `||`: a deploy that defines the internal URL but leaves it blank falls back to the public one.
    process.env.SUPABASE_INTERNAL_URL || process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );

  let received = 0;
  let changed = 0;
  // Always one call, even with no days: it checks the key and records that the phone checked in.
  for (let i = 0; i === 0 || i < days.length; i += DAYS_PER_CALL) {
    const { data, error } = await supabase.rpc('ingest_health', {
      p_token: key,
      p_days: days.slice(i, i + DAYS_PER_CALL),
    });
    if (error) {
      if (error.code === '28000') return json(401, { error: 'Unknown or revoked sync key.' });
      return json(error.code === '22023' ? 400 : 502, { error: 'Could not save the data.' });
    }
    received += Number((data as { days?: number } | null)?.days ?? 0);
    changed += Number((data as { changed?: number } | null)?.changed ?? 0);
  }

  return json(200, { ok: true, days: received, changed });
}

export function GET() {
  return json(405, { error: 'POST Apple Health data here, with your sync key.' });
}
