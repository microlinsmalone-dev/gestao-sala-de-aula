import { createClient } from '@supabase/supabase-js';

export const SUPABASE_URL =
  process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://apfcbkucxjcleqxarlmv.supabase.co';
const supabaseAnonKey =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  'sb_publishable_DZAXwbvMzgz31wR-pmbNkg_aNg3ofG0';

export const supabase = createClient(SUPABASE_URL, supabaseAnonKey, {
  realtime: {
    params: {
      eventsPerSecond: 10,
    },
  },
});

export interface SchemaHealth {
  ready: boolean;
  errorCode?: string;
  message?: string;
}

export async function checkSalaSchemaReady(): Promise<SchemaHealth> {
  const { error } = await supabase
    .from('sala_configuracoes')
    .select('chave')
    .limit(1);

  if (!error) {
    return { ready: true };
  }

  return {
    ready: false,
    errorCode: error.code,
    message: error.message,
  };
}
