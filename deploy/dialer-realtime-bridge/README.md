# Dialer Realtime Bridge (VPS Hostinger)

Worker leve em Node 22 que mantém conexões `socket.io-client` com o servidor de eventos da discadora usando tokens de serviço mantidos exclusivamente no servidor, e republica os eventos normalizados no **Supabase Realtime Broadcast** (`dialer:team:{teamId}:agent:{externalAgentId}` e `dialer:team:{teamId}:live`).

## Como executar na VPS

1. Copie `.env.example` para `/opt/lead-flow-bot/.env.dialer-bridge` e preencha os valores.
2. Garanta que `DIALER_BRIDGE_API_TOKEN` seja idêntico ao configurado na Vercel.
3. Suba com o profile `dialer`:

```bash
docker compose -f docker-compose.vps.yml --profile dialer up -d --build dialer-realtime-bridge
```

## Saúde

`GET http://127.0.0.1:3340/healthz` retorna status e contagem de sockets ativos.
