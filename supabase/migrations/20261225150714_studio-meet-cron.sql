-- Studio Meet: Supabase pg_cron job para encerrar salas expiradas (VID-D14)
-- Idempotente e seguro mesmo quando pg_cron/pg_net não estão habilitados em ambientes de teste.

DO $$
DECLARE
  v_app_url text;
  v_cron_secret text;
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron')
     AND EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_net') THEN
    BEGIN
      PERFORM cron.unschedule('studio-meet-close-expired');
    EXCEPTION WHEN OTHERS THEN
      NULL;
    END;

    v_app_url := COALESCE(
      NULLIF(current_setting('app.settings.studio_meet_base_url', true), ''),
      'https://www.corretorstudio.com'
    );
    v_cron_secret := NULLIF(current_setting('app.settings.cron_secret', true), '');

    IF v_cron_secret IS NOT NULL THEN
      PERFORM cron.schedule(
        'studio-meet-close-expired',
        '* * * * *',
        format(
          $job$
          SELECT net.http_post(
            url := %L,
            headers := jsonb_build_object(
              'Content-Type', 'application/json',
              'Authorization', %L
            ),
            body := '{}'::jsonb
          );
          $job$,
          v_app_url || '/api/cron/studio-meet/close-expired',
          'Bearer ' || v_cron_secret
        )
      );
    END IF;
  END IF;
END
$$;
