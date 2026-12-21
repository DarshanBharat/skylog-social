# Deploy Skylog to the existing VM with Docker

This deployment keeps the VM's existing PostgreSQL, Redis/Valkey, Caddy, `.env`, and domain configuration. Only the Skylog application process moves into Docker. The app container uses Linux host networking so existing `127.0.0.1` database and cache URLs continue to work.

## 1. Create the release archive on Windows

From the project directory:

```powershell
powershell -ExecutionPolicy Bypass -File scripts/deploy/package-release.ps1
```

Copy the generated `dist/skylog-vm-*.tar.gz` file to the VM.

## 2. Replace the source on the VM

Assuming the existing installation is `/var/www/tracker`:

```bash
sudo mkdir -p /var/www/tracker
sudo chown -R "$USER":"$USER" /var/www/tracker
cd /var/www/tracker
tar -xzf ~/skylog-vm-YYYYMMDD-HHMMSS.tar.gz
chmod +x scripts/deploy/*.sh
```

The archive does not contain `.env` or `data`, so the VM's existing values remain in place. Confirm that `.env` contains the current production `DATABASE_URL`, `REDIS_URL`, API keys, admin DID, and session secret.

## 3. Install Docker if the old VM does not have it

```bash
./scripts/deploy/install-docker-ubuntu.sh
```

The deployer can use `sudo docker` immediately, so reconnecting the SSH session is optional.

## 4. Run the one-command upgrade

```bash
cd /var/www/tracker
./scripts/deploy/deploy-vm-docker.sh
```

The script:

1. Creates a compressed PostgreSQL backup under `.deploy/backups/`.
2. Builds the ARM-native Docker image on the VM.
3. Stops the old `skylog.service` or container only after the image builds.
4. Starts the new container and runs pending migrations.
5. Waits for the local health endpoint.
6. Switches Caddy to proxy all assets and requests to the container.
7. Disables the old systemd app service after success.

## Operations

```bash
docker compose -f docker-compose.vm.yml ps
docker compose -f docker-compose.vm.yml logs -f --tail=200 app
docker stats skylog-app
```

Redeploy a newer release by extracting it over `/var/www/tracker` and running the same deployment command again.

To restore the previous Docker image:

```bash
./scripts/deploy/rollback-vm-docker.sh
```

The rollback changes the application image only. It does not reverse database migrations. The pre-deployment PostgreSQL backup path is stored in `.deploy/last-backup` if a database restore is ever required.
