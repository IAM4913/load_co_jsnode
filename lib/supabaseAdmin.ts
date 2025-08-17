// lib/supabaseAdmin.ts
// Service-role Supabase client (server-side only). DO NOT import this in client components.
import { createClient } from '@supabase/supabase-js'

const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY
const url = process.env.NEXT_PUBLIC_SUPABASE_URL

if (!url) throw new Error('NEXT_PUBLIC_SUPABASE_URL is required')
if (!serviceRoleKey) {
  console.warn('SUPABASE_SERVICE_ROLE_KEY not set. Sync API routes will fail until it is added to .env.local')
}

export const supabaseAdmin = createClient(url, serviceRoleKey || 'missing-key', {
  auth: { autoRefreshToken: false, persistSession: false }
})
