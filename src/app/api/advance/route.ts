import { NextResponse } from 'next/server';

export async function POST() {
  return NextResponse.json({ error: 'Endpoint moved. Use POST /advance.' }, { status: 410 });
}

export const dynamic = 'force-dynamic';
