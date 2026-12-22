import { createClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

export const supabase = createClient(supabaseUrl, supabaseAnonKey)

export const LEETCODE_STATS_URL = `${supabaseUrl}/functions/v1/leetcode-stats`

export const MENTOR_DOMAIN = 'kalvium.com'
export const STUDENT_DOMAIN = 'kalvium.community'
