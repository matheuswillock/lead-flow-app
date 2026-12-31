-- Devolve a duas contas o ciclo que elas já pagaram e que foi sobrescrito depois do pagamento.
-- Correção autorizada pelo dono em 2026-12-28. Só dados: nenhuma mudança de estrutura.
--
-- Regra do vencimento (resolveRenewedPeriod): vencimento anterior + meses do ciclo pago. Quem paga
-- atrasado não ganha dias, então a conta não parte da data do pagamento.
--
-- 1) Avantar Corretora de Seguros (master 3b1c6493-698e-4816-a244-f092df5e9331)
--    Pagou o ciclo MENSAL em 16/12/2026 (billing_grace_payments 832530a2-..., R$ 149,70).
--    Vencimento anterior 13/12/2026 + 1 mês = 13/01/2027.
--    O que quebrou: em 23/12/2026 um UPDATE manual voltou a conta para past_due com vencimento
--    04/10/2026, e em 28/12 ela caiu em somente leitura mesmo tendo pago.
--    O que corrige: status active, vencimento 13/01/2027 e o provedor que recebeu.
--
-- 2) You Pop Corretora de Seguros (master 2fc0b720-8bf3-468d-b040-fa2651b0a65f)
--    Pagou o ciclo ANUAL em 11/12/2026 (billing_grace_payments ac035804-..., R$ 958,80).
--    Vencimento anterior 04/12/2026 + 12 meses = 04/12/2027 (já é o que está gravado).
--    O que quebrou: a rotina de expiração do Member PRO marcou a conta como past_due em 12/12/2026,
--    13 horas depois do pagamento.
--    O que corrige: status active e o provedor que recebeu. O vencimento não muda.
--
-- Travas: cada conta só muda se o pagamento citado está concluído, se ela ainda está no estado
-- errado descrito acima e se o período pago não terminou. Fora disso a linha é ignorada, então
-- rodar de novo, ou rodar depois de um novo pagamento, não altera nada. Em banco sem essas contas
-- (local e CI) não faz nada.
-- Cada correção grava uma linha em corretor_studio_subscription_change_logs com antes, depois e o
-- que foi resolvido. Para desfazer, use os valores de "before" dessa linha.
DO $$
DECLARE
  correction RECORD;
BEGIN
  FOR correction IN
    SELECT
      fix.profile_id,
      fix.payment_id,
      fix.paid_due_date,
      fix.resolution,
      payment.cycle AS paid_cycle,
      payment.provider AS paid_provider,
      payment.completed_at,
      profile."subscriptionStatus" AS profile_status,
      profile."subscriptionNextDueDate" AS profile_due_date,
      subscription."subscriptionStatus" AS subscription_status,
      subscription."subscriptionNextDueDate" AS subscription_due_date,
      subscription."subscriptionCycle" AS subscription_cycle,
      subscription."provider" AS subscription_provider
    FROM (
      VALUES
        (
          '3b1c6493-698e-4816-a244-f092df5e9331'::uuid,
          '832530a2-82da-4d57-962a-f963c9f2594f'::uuid,
          'monthly',
          '2026-10-04 00:00:00+00'::timestamptz,
          '2027-01-13 00:00:00+00'::timestamptz,
          'Avantar: devolvido o ciclo mensal pago em 16/12/2026. Um UPDATE manual de 23/12/2026 tinha voltado a conta para em atraso com vencimento 04/10/2026, o que a deixou em somente leitura. Vencimento correto: 13/12/2026 + 1 mês = 13/01/2027.'
        ),
        (
          '2fc0b720-8bf3-468d-b040-fa2651b0a65f'::uuid,
          'ac035804-0ec4-4159-950d-1206d177bd2a'::uuid,
          'annual',
          '2027-12-04 03:00:00+00'::timestamptz,
          '2027-12-04 03:00:00+00'::timestamptz,
          'You Pop: devolvido o status ativo do ciclo anual pago em 11/12/2026. A rotina de expiração do Member PRO tinha marcado a conta como em atraso em 12/12/2026. Vencimento mantido: 04/12/2026 + 12 meses = 04/12/2027.'
        )
    ) AS fix (profile_id, payment_id, cycle, wrong_due_date, paid_due_date, resolution)
    JOIN "public"."billing_grace_payments" AS payment
      ON payment.id = fix.payment_id
      AND payment.account_id = fix.profile_id
      AND payment.status = 'completed'
      AND payment.cycle = fix.cycle
    JOIN "public"."corretor_studio_profiles" AS profile
      ON profile.id = fix.profile_id
      AND profile."subscriptionStatus" = 'past_due'
      AND profile."subscriptionNextDueDate" = fix.wrong_due_date
    JOIN "public"."corretor_studio_profile_subscriptions" AS subscription
      ON subscription."profileId" = fix.profile_id
      AND subscription."subscriptionStatus" = 'past_due'
      AND subscription."subscriptionNextDueDate" = fix.wrong_due_date
    WHERE fix.paid_due_date > now()
    FOR UPDATE OF profile, subscription
  LOOP
    UPDATE "public"."corretor_studio_profiles"
    SET "subscriptionStatus" = 'active',
        "subscriptionNextDueDate" = correction.paid_due_date,
        "subscriptionCycle" = correction.paid_cycle,
        "updatedAt" = now()
    WHERE id = correction.profile_id;

    UPDATE "public"."corretor_studio_profile_subscriptions"
    SET "subscriptionStatus" = 'active',
        "subscriptionNextDueDate" = correction.paid_due_date,
        "subscriptionCycle" = correction.paid_cycle,
        "provider" = correction.paid_provider,
        "updatedAt" = now()
    WHERE "profileId" = correction.profile_id;

    INSERT INTO "public"."corretor_studio_subscription_change_logs"
      ("profileId", "source", "changeType", "eventType", "before", "after", "metadata")
    VALUES (
      correction.profile_id,
      'migration_20261228170714',
      'paid_cycle_restored',
      'restored',
      jsonb_build_object(
        'profileStatus', correction.profile_status,
        'profileSubscriptionStatus', correction.subscription_status,
        'profileDueDate', correction.profile_due_date,
        'subscriptionDueDate', correction.subscription_due_date,
        'subscriptionCycle', correction.subscription_cycle,
        'provider', correction.subscription_provider
      ),
      jsonb_build_object(
        'profileStatus', 'active',
        'profileSubscriptionStatus', 'active',
        'profileDueDate', correction.paid_due_date,
        'subscriptionDueDate', correction.paid_due_date,
        'subscriptionCycle', correction.paid_cycle,
        'provider', correction.paid_provider
      ),
      jsonb_build_object(
        'resolution', correction.resolution,
        'paymentId', correction.payment_id,
        'paidAt', correction.completed_at
      )
    );

    RAISE NOTICE 'Ciclo pago restaurado: %', correction.resolution;
  END LOOP;
END $$;
