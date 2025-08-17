import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabaseAdmin'
import { executeInformixQuery } from '@/lib/informix'
import { readFileSync } from 'fs'
import path from 'path'

function mapLoadsFromResult(rows: any[]) {
  return rows.map(r => ({
    load_id: `${(r.trn_transp_pfx || '').trim()}${(r.trn_transp_no || '').toString().trim()}`,
    ship_from_loc: r.trn_trpln_whs || 'UNKNOWN',
    carrier_code: r.trn_crr_nm || null,
    status: 'Open',
    trailer_no: r.trn_trlr_no || null,
    driver_name: r.trn_drvr_1 || null,
    eta: null,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString()
  }))
}

async function ensureAdmin(userJwt: string) {
  const { data: { user }, error: userErr } = await supabaseAdmin.auth.getUser(userJwt)
  if (userErr || !user) throw new Error('Invalid token')
  const { data: profile, error: profErr } = await supabaseAdmin
    .from('user_profiles')
    .select('role')
    .eq('id', user.id)
    .single()
  if (profErr || !profile || profile.role !== 'ADMIN') throw new Error('Forbidden')
  return user
}

export async function POST(req: NextRequest) {
  try {
    const authHeader = req.headers.get('authorization')
    if (!authHeader?.startsWith('Bearer ')) {
      return NextResponse.json({ error: 'Missing auth' }, { status: 401 })
    }
    const jwt = authHeader.slice('Bearer '.length)
    await ensureAdmin(jwt)

    // Load SQL text (currently we only implement loads) - adapt later for details/stops
    const loadsSqlPath = path.join(process.cwd(), 'queries', 'loads_8.3.sql')
    const loadsSql = readFileSync(loadsSqlPath, 'utf8')

    // Execute Informix query (for now we execute a simplified equivalent - adjust after testing driver compatibility)
    // TODO: Replace with full loadsSql once confirmed it runs under ibm_db without modifications
    const rows = await executeInformixQuery('SELECT FIRST 25 * FROM trttrn_rec')

    const loadRows = mapLoadsFromResult(rows)

    if (loadRows.length === 0) {
      return NextResponse.json({ success: true, loads_upserted: 0, note: 'No rows returned from source' })
    }

    const { error: upErr } = await supabaseAdmin
      .from('loads')
      .upsert(loadRows, { onConflict: 'load_id' })
    if (upErr) throw upErr

    return NextResponse.json({ success: true, loads_upserted: loadRows.length })
  } catch (e: any) {
    const msg = e.message || 'Sync failed'
    const status = msg === 'Forbidden' ? 403 : (msg === 'Invalid token' ? 401 : 500)
    return NextResponse.json({ error: msg }, { status })
  }
}
