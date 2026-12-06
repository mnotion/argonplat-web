// One Supabase client per page context. Settings modules share this instance.
import {createClient} from "https://esm.sh/@supabase/supabase-js@2.119.0";
const SUPABASE_URL="https://nacwftrsdpglzrhasmit.supabase.co";
const SUPABASE_PUBLISHABLE_KEY="sb_publishable_4OLO5cw2lr_l90MECEAG0A_MJY1NQQF";
export const supabase=createClient(SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY,{
 auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:false,storage:window.localStorage,experimental:{passkey:true}}
});
