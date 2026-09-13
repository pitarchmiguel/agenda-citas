function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Falta la variable de entorno ${name}`);
  return value;
}

export const env = {
  supabaseUrl: () => required("NEXT_PUBLIC_SUPABASE_URL"),
  supabaseAnonKey: () => required("NEXT_PUBLIC_SUPABASE_ANON_KEY"),
  supabaseServiceRoleKey: () => required("SUPABASE_SERVICE_ROLE_KEY"),
  appUrl: () => (process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000").replace(/\/$/, ""),
  tokensSecret: () => required("TOKENS_SECRET"),
  cronSecret: () => required("CRON_SECRET"),
  google: {
    clientId: () => required("GOOGLE_CLIENT_ID"),
    clientSecret: () => required("GOOGLE_CLIENT_SECRET"),
    redirectUri: () => process.env.GOOGLE_REDIRECT_URI ?? `${env.appUrl()}/api/google/oauth`,
    configured: () => Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET),
  },
  meta: {
    accessToken: () => required("META_ACCESS_TOKEN"),
    phoneNumberId: () => required("META_PHONE_NUMBER_ID"),
    appSecret: () => required("META_APP_SECRET"),
    verifyToken: () => required("META_VERIFY_TOKEN"),
    apiVersion: () => process.env.META_API_VERSION ?? "v21.0",
    configured: () => Boolean(process.env.META_ACCESS_TOKEN && process.env.META_PHONE_NUMBER_ID),
  },
};
