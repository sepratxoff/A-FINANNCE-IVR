import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  // Only explicitly publishable values are exposed to the browser. Never expose
  // the service-role key or use an sb_secret key in the public key slot.
  const key = env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';
  if (key && !key.startsWith('sb_publishable_')) {
    throw new Error('NEXT_PUBLIC_SUPABASE_ANON_KEY must be a publishable key, not a secret.');
  }
  return {
    plugins: [react()],
    define: {
      __PUBLIC_SUPABASE_URL__: JSON.stringify(env.NEXT_PUBLIC_SUPABASE_URL || ''),
      __PUBLIC_SUPABASE_KEY__: JSON.stringify(key),
      __PUBLIC_APP_URL__: JSON.stringify(env.NEXT_PUBLIC_APP_URL || ''),
      __PUBLIC_PHONE_OTP_ENABLED__: JSON.stringify(env.NEXT_PUBLIC_PHONE_OTP_ENABLED === 'true'),
      __PUBLIC_SERVICE_REQUESTS_ENABLED__: JSON.stringify(env.NEXT_PUBLIC_SERVICE_REQUESTS_ENABLED === 'true'),
      __PUBLIC_NOTIFICATIONS_ENABLED__: JSON.stringify(env.NEXT_PUBLIC_NOTIFICATIONS_ENABLED === 'true'),
      __PUBLIC_DEMO_MODE__: JSON.stringify(env.NEXT_PUBLIC_DEMO_MODE === 'true'),
    },
    server: { host: '0.0.0.0', allowedHosts: true },
    preview: { host: '0.0.0.0', allowedHosts: true },
  };
});
