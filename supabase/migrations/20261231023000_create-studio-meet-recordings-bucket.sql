-- Bucket privado para gravações em chunks (vídeo+áudio e áudio) do Studio Meet.
-- Sem policy de leitura pública em storage.objects: upload e download ocorrem
-- exclusivamente via URLs assinadas geradas pelo backend.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'studio-meet-recordings',
  'studio-meet-recordings',
  false,
  52428800,
  ARRAY['video/webm', 'video/mp4', 'audio/webm', 'audio/ogg', 'audio/mp4']::text[]
)
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;
