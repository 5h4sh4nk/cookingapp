import { NextResponse } from 'next/server';

const REALTIME_MODEL = process.env.OPENAI_REALTIME_MODEL ?? 'gpt-realtime-2';

export async function GET() {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { error: 'OPENAI_API_KEY not configured' },
      { status: 503 }
    );
  }

  try {
    const response = await fetch(
      'https://api.openai.com/v1/realtime/client_secrets',
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          expires_after: { anchor: 'created_at', seconds: 600 },
          session: {
            type: 'realtime',
            model: REALTIME_MODEL,
          },
        }),
      }
    );

    if (!response.ok) {
      const text = await response.text();
      console.error(`OpenAI error: ${response.status} ${text}`);
      return NextResponse.json(
        { error: 'Failed to create realtime session' },
        { status: 502 }
      );
    }

    const payload = (await response.json()) as {
      value?: string;
      client_secret?: { value?: string };
      session?: { client_secret?: { value?: string } };
    };

    const ephemeral_key =
      payload.value ?? payload.client_secret?.value ?? payload.session?.client_secret?.value;

    if (!ephemeral_key || !ephemeral_key.startsWith('ek_')) {
      console.error('OpenAI response missing ephemeral key:', payload);
      return NextResponse.json(
        { error: 'Missing valid ephemeral key in response' },
        { status: 502 }
      );
    }

    return NextResponse.json({ ephemeral_key, model: REALTIME_MODEL });
  } catch (err) {
    console.error('Session creation error:', err);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}
