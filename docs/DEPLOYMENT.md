# Deploying PlanCrest

PlanCrest is one program and one database. The program serves the web app and the API from the same address, so there is nothing to wire together. Plan for 1 GB of memory.

## A server of your own (VPS, home server)

You need Docker with Compose.

```bash
git clone https://github.com/KumarRoushan9234/PlanCrest.git
cd PlanCrest
docker compose up -d --build
docker compose logs app        # shows the setup address and code
```

Open the address, enter the code and create the first account. Everything else, including email, AI and file storage, is set on the Admin page.

### HTTPS

Point your domain at the server, open ports 80 and 443, then:

```bash
DOMAIN=plan.example.com APP_PORT=127.0.0.1:8000 docker compose --profile https up -d --build
```

Caddy gets and renews the certificate. Put `DOMAIN` and `APP_PORT` in a `.env` file beside `docker-compose.yml` to keep them.

### Update

```bash
git pull
docker compose up -d --build
```

### Back up and restore

The **Admin → System** page downloads a backup. From a terminal:

```bash
docker compose exec app node scripts/backup.js /tmp/backup.gz
docker compose cp app:/tmp/backup.gz ./plancrest-backup.gz
```

```bash
docker compose cp ./plancrest-backup.gz app:/tmp/backup.gz
docker compose exec app node scripts/restore.js /tmp/backup.gz --replace
docker compose restart app
```

A backup holds accounts and keys. Keep it private.

## Railway

1. Create a project from your copy of the repository. `railway.json` selects the Dockerfile.
2. Add a MongoDB service, and on the app set `MONGO_URL` to its connection string.
3. Attach a volume at `/data` and set `RAILWAY_RUN_UID=0` so the app can write to it. Without a volume, uploads and generated keys are lost on every deploy.
4. Generate a public domain, then read the setup code in the deploy log.

## Other container hosts

Any host that runs a Dockerfile as a long-running process works (Render, Fly.io, a plain VM). Give it `DATABASE` or `MONGO_URL` and a disk at `/data`. Without a lasting disk, set `JWT_SECRET` and `ENCRYPTION_KEY` yourself (two different values from `openssl rand -hex 32`) and use Cloudinary for files.

Run one instance. Live updates are held in memory.

## Vercel, Netlify and other serverless hosts

They cannot run the PlanCrest server: chat and live updates need a process that stays running, and uploads need a disk. You can host only the web app there, with the server elsewhere:

- build `client/` with `VITE_API_URL=https://api.example.com/api` and rewrite all paths to `/index.html`
- set `CLIENT_URL=https://app.example.com` on the server
- keep both on the same site (subdomains of one domain), or browsers may block the sign-in cookie

## Settings

Everything can stay unset. See [Configuration](CONFIGURATION.md). A value set in the environment wins over the Admin page and locks it there.

For sign-in with Google and integrations, register these addresses with the provider:

```
{your address}/api/integrations/google/callback
{your address}/api/integrations/github/callback
{your address}/api/integrations/slack/callback
```

The server trusts one reverse proxy in front of it, so rate limits see real visitor addresses.
