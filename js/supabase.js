import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';

const SUPABASE_URL = 'https://osbvenciouyygbocnzol.supabase.co';

const SUPABASE_KEY = 'sb_publishable_yXnvWp2oVHr4LX_t_RVX1A_CmdgYwob';

export const supabase = createClient(
    SUPABASE_URL,
    SUPABASE_KEY
);