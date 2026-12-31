-- Bucket privado para comprovantes de pagamento externo enviados pelo backoffice.
-- Sem policy em storage.objects: o arquivo só é lido por URL assinada, gerada pelo backend
-- depois de conferir o acesso ao backoffice.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'payment-proofs',
  'payment-proofs',
  false,
  4194304,
  ARRAY['application/pdf', 'image/jpeg', 'image/png', 'image/webp']::text[]
)
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;
