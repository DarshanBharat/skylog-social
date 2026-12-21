#!/usr/bin/env python3
"""Replace the default administrator password and register the Skylog website."""
import json
import os
from pathlib import Path
import secrets
import urllib.error
import urllib.request

os.umask(0o077)
root = Path('/opt/umami')
origin = 'http://127.0.0.1:3001'
access_path = root / 'admin-access.json'
dashboard_url = os.environ.get('UMAMI_DASHBOARD_URL', 'https://analytics.example.com').rstrip('/')
access = json.loads(access_path.read_text()) if access_path.exists() else {
    'dashboard': dashboard_url,
    'username': 'admin', 'password': secrets.token_urlsafe(32)
}

def request(path, data=None, token=None):
    headers = {'Content-Type': 'application/json'}
    if token:
        headers['Authorization'] = f'Bearer {token}'
    req = urllib.request.Request(origin + path,
        data=json.dumps(data).encode() if data is not None else None, headers=headers)
    with urllib.request.urlopen(req, timeout=30) as response:
        return json.load(response)

try:
    login = request('/api/auth/login', {'username': access['username'], 'password': access['password']})
except urllib.error.HTTPError as error:
    if error.code != 401:
        raise
    login = request('/api/auth/login', {'username': 'admin', 'password': 'umami'})
    # Save the new secret before changing it, so a interrupted request is recoverable.
    access_path.write_text(json.dumps(access, indent=2) + '\n')
    access_path.chmod(0o600)
    request('/api/me/password', {'currentPassword': 'umami', 'newPassword': access['password']}, login['token'])
    login = request('/api/auth/login', {'username': access['username'], 'password': access['password']})

websites = request('/api/websites', token=login['token'])
items = websites.get('data', []) if isinstance(websites, dict) else websites
website = next((item for item in items if item.get('domain') == 'skylog.social'), None)
if not website:
    website = request('/api/websites', {'name': 'Skylog', 'domain': 'skylog.social'}, login['token'])
website_id = website.get('id') or website.get('websiteId')
if not website_id:
    raise SystemExit('The website response did not include an ID.')
config = {
    'website_id': website_id,
    'script_url': f'{dashboard_url}/script.js',
    'domains': 'skylog.social,www.skylog.social'
}
(root / 'skylog-website.json').write_text(json.dumps(config, indent=2) + '\n')
access['website_id'] = website_id
access_path.write_text(json.dumps(access, indent=2) + '\n')
access_path.chmod(0o600)
print(json.dumps(config))
print('Administrator login verified; default password replaced and credentials saved privately.')
