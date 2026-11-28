# Production deployment

The application runs at https://caela.rxnnie.tech with its backend at https://api.caela.rxnnie.tech.

The checkout on the Ubuntu server is `/opt/caela-hackathon`. Runtime secrets live in `.env.production` with owner-only permissions. Set `POSTGRES_PASSWORD`, `DATABASE_URL`, `JWT_SECRET`, `GEMINI_API_KEY`, and `PORT=3000`. The database hostname is `postgres`. Never commit this file.

Build and start using Docker Compose:

```sh
sudo docker compose --env-file .env.production -f compose.production.yaml build backend
sudo docker compose --env-file .env.production -f compose.production.yaml build web
sudo docker compose --env-file .env.production -f compose.production.yaml up -d --wait
```

Compose applies migrations before starting the backend. PostgreSQL data persists in the `caela-hackathon_postgres-data` volume. The existing `caela-proxy` Docker network connects the app to Caddy; neither the app nor its database exposes public container ports.

Caddy configuration is `/opt/drift/deploy/aws/Caddyfile`. Route `api.caela.rxnnie.tech` to `caela-hackathon-backend:3000` and `caela.rxnnie.tech` to `caela-hackathon-web:3000`. Preserve the other sites in that file. Caddy handles HTTPS and WebSocket upgrades.

The previous API and landing containers are stopped, with their data retained. To restore them:

```sh
sudo docker start caela-api-1 caela-landing-landing-1
sudo cp /opt/caela-hackathon/Caddyfile.previous /opt/drift/deploy/aws/Caddyfile
sudo docker exec drift-caddy-1 caddy reload --config /etc/caddy/Caddyfile
```

The previous Caddy configuration was saved immediately before deployment. Review it before rollback if other domains have changed since then.
