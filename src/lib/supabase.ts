import { createClient } from '@supabase/supabase-js'

const url: string | undefined = import.meta.env.VITE_SUPABASE_URL
const cle: string | undefined = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

/** null tant que le projet Supabase n'est pas configuré. */
export const supabase = url && cle ? createClient(url, cle) : null
