#!/usr/bin/env bash
# ==============================================================================
# OCI 6GB ARM VM Automated Bootstrap & Performance Tuning Script for Skylog
# OS Target: Ubuntu 22.04 / 24.04 LTS (AArch64 / ARM64)
# ==============================================================================

set -euo pipefail

echo "=========================================================="
echo "  Setting up Skylog High-Performance Production on OCI VM"
echo "=========================================================="

# 1. SWAPFILE SETUP (2GB)
if [ ! -f /swapfile ]; then
    echo "[1/6] Creating 2GB Swapfile..."
    sudo fallocate -l 2G /swapfile
    sudo chmod 600 /swapfile
    sudo mkswap /swapfile
    sudo swapon /swapfile
    echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
    echo "Swapfile created and enabled."
else
    echo "[1/6] Swapfile already exists. Skipping."
fi

# 2. INSTALL ESSENTIALS (Node 22, Caddy, Valkey/Redis, PostgreSQL)
echo "[2/6] Installing Caddy, Redis/Valkey, PostgreSQL & Node.js..."
sudo apt-get update -y
sudo apt-get install -y debian-keyring debian-archive-keyring apt-transport-https curl gnupg ufw redis-server postgresql postgresql-contrib

# Install Caddy with HTTP/3 support
if ! command -v caddy &> /dev/null; then
    curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | sudo gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
    curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' | sudo tee /etc/apt/sources.list.d/caddy-stable.list
    sudo apt-get update -y
    sudo apt-get install -y caddy
fi

# Install Node 22 LTS
if ! command -v node &> /dev/null || [[ $(node -v) != v22* ]]; then
    curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
    sudo apt-get install -y nodejs
fi

# 3. CONFIGURE FIREWALL (Open HTTP/80, HTTPS/443 TCP + UDP for HTTP/3 QUIC)
echo "[3/6] Configuring OCI & UFW Firewall for HTTP/3..."
sudo ufw allow 22/tcp
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw allow 443/udp comment 'HTTP/3 QUIC'
sudo ufw --force enable || true

# Also ensure iptables on Oracle Linux images allows 80 and 443
sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 80 -j ACCEPT || true
sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 443 -j ACCEPT || true
sudo iptables -I INPUT 6 -m state --state NEW -p udp --dport 443 -j ACCEPT || true

# 4. START & ENABLE REDIS / VALKEY
echo "[4/6] Starting & Enabling Redis/Valkey Cache..."
sudo systemctl enable redis-server
sudo systemctl restart redis-server

# 5. TUNE POSTGRESQL FOR 6GB RAM
echo "[5/6] Tuning PostgreSQL for 6GB RAM..."
PG_CONF_DIR=$(sudo find /etc/postgresql -name "postgresql.conf" | head -n 1)
if [ -n "$PG_CONF_DIR" ] && [ -f "db/postgresql-prod.conf" ]; then
    echo "Appending production parameters to $PG_CONF_DIR..."
    cat db/postgresql-prod.conf | sudo tee -a "$PG_CONF_DIR"
    sudo systemctl restart postgresql
    echo "PostgreSQL restarted with 6GB tuning profile."
fi

# 6. SETUP SYSTEMD SERVICE & CADDY
echo "[6/6] Setting up Systemd Skylog Service & Caddy..."
if [ -f "scripts/deploy/skylog.service" ]; then
    sudo cp scripts/deploy/skylog.service /etc/systemd/system/skylog.service
    sudo systemctl daemon-reload
    sudo systemctl enable skylog.service
fi

if [ -f "Caddyfile" ]; then
    sudo cp Caddyfile /etc/caddy/Caddyfile
    sudo systemctl restart caddy
fi

echo ""
echo "=========================================================="
echo "  Deployment Environment Setup Complete!"
echo "  Next steps:"
echo "    1. Configure your .env with DATABASE_URL, REDIS_URL, IGDB keys"
echo "    2. Run: npm run build"
echo "    3. Run: sudo systemctl restart skylog"
echo "    4. Check status: sudo systemctl status skylog"
echo "=========================================================="
