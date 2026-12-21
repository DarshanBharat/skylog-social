#!/usr/bin/env bash

set -Eeuo pipefail

if ! command -v apt-get >/dev/null 2>&1; then
  echo "This helper supports Ubuntu/Debian VMs with apt. Install Docker Engine and Compose v2 for this OS, then run deploy-vm-docker.sh." >&2
  exit 1
fi

echo "Installing Docker Engine from the Ubuntu/Debian package repository..."
sudo apt-get update
sudo apt-get install -y docker.io

if ! docker compose version >/dev/null 2>&1; then
  if apt-cache show docker-compose-v2 >/dev/null 2>&1; then
    sudo apt-get install -y docker-compose-v2
  elif apt-cache show docker-compose-plugin >/dev/null 2>&1; then
    sudo apt-get install -y docker-compose-plugin
  else
    echo "Docker was installed, but this repository does not provide Compose v2." >&2
    echo "Install the Docker Compose v2 plugin for this OS, then rerun the deploy script." >&2
    exit 1
  fi
fi

sudo systemctl enable --now docker
sudo usermod -aG docker "$USER"

echo
echo "Docker and Compose v2 are installed."
echo "You can run the Skylog deployer immediately; it will use sudo until your next login."
