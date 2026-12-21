#!/usr/bin/env python3
"""Initialize a separate Umami database and protected runtime configuration."""
import os
from pathlib import Path
import secrets
import subprocess

root = Path('/opt/umami')
if not root.is_dir():
    raise SystemExit('Create /opt/umami owned by the deployment user first.')
os.umask(0o077)
env_path = root / '.env'
if env_path.exists():
    raise SystemExit('Umami configuration already exists; preserve it and inspect before updating.')

def sql(statement):
    result = subprocess.run(
        ['sudo', '-n', 'docker', 'exec', '-i', 'skylog-db', 'psql',
         '-U', 'skylog_user', '-d', 'postgres', '-v', 'ON_ERROR_STOP=1', '-At'],
        input=statement, text=True, capture_output=True, check=True
    )
    return result.stdout.strip()

if sql("SELECT count(*) FROM pg_roles WHERE rolname='umami_user';") != '0':
    raise SystemExit('umami_user already exists; no credentials were replaced.')
if sql("SELECT count(*) FROM pg_database WHERE datname='umami';") != '0':
    raise SystemExit('Umami database already exists; no database was changed.')

password = secrets.token_hex(32)
sql(f"CREATE ROLE umami_user LOGIN PASSWORD '{password}';")
sql('CREATE DATABASE umami OWNER umami_user;')
sql('REVOKE ALL ON DATABASE umami FROM PUBLIC;')
sql('ALTER DATABASE umami SET timezone TO \'UTC\';')
env_path.write_text(
    f'DATABASE_URL=postgresql://umami_user:{password}@127.0.0.1:5432/umami\n'
    f'APP_SECRET={secrets.token_hex(32)}\n'
    f'TWO_FACTOR_ENCRYPTION_KEY={secrets.token_hex(32)}\n'
)
env_path.chmod(0o600)
print('Created isolated Umami database and protected runtime configuration.')
