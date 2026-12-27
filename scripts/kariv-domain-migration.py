#!/usr/bin/env python3
"""Optional old-domain vhost for a same-machine Kariv installation.

Run with no arguments for read-only checks. Never invoked by an app deployment.
Before --install, point both legacy names at this VPS, verify A/AAAA and issue
a trusted certificate with both names using the existing certificate manager.
If DNS, an old vhost or service paths are managed separately, merge manually
with the hosting provider. Keep the current webhook, Clerk and ACME handlers.
Use --rollback from the same git revision to remove only this exact vhost.
"""
import argparse
import os
from pathlib import Path
import re
import ssl
import subprocess
import sys
import time

NAMES = ('karivglamour.com', 'www.karivglamour.com')
ORIGIN = 'https://24kariv.com'
SOURCE = Path(__file__).resolve().parents[1] / 'deploy/nginx/karivglamour-redirect.conf'
TARGET = Path('/etc/nginx/conf.d') / SOURCE.name
CERT = Path('/etc/letsencrypt/live') / NAMES[0]
ENV = {'PATH': '/usr/sbin:/usr/bin:/sbin:/bin', 'LC_ALL': 'C'}


def require(condition, message):
    if not condition:
        raise RuntimeError(message)


def run(*cmd):
    result = subprocess.run(cmd, capture_output=True, text=True, env=ENV, timeout=30)
    require(result.returncode == 0, f'{cmd[0]} {cmd[1]} failed, exit {result.returncode}')
    if cmd[0] == 'nginx':
        require('conflicting server name' not in result.stderr.lower(), 'Conflicting nginx hostnames, review manually')
    return result.stdout


def check_layout(dump):
    clean = re.sub(r'#[^\n]*', '', dump)
    require(re.search(r'\binclude\s+/etc/nginx/conf\.d/\*\.conf\s*;', clean),
            'Expected Debian nginx conf.d include not found, merge manually')
    names = re.findall(r'\bserver_name\s+([^;]+);', clean)
    require(any('24kariv.com' in row.split() for row in names), 'No canonical storefront on this nginx instance')
    require(not any('karivglamour' in row.lower() or '~' in row for row in names),
            'Existing legacy or regex server name, preserve its service locations and merge manually')
    # conf.d may be read before sites-enabled. Do not become the default host.
    for bind in ['80', '443', '[::]:80', '[::]:443']:
        require(re.search(r'\blisten\s+' + re.escape(bind) + r'\s+[^;]*\bdefault_server\b', clean),
                f'No explicit default server for {bind}, review listener ordering before manual installation')


def check_certificate():
    for name in NAMES:
        run('openssl', 'verify', '-verify_hostname', name, '-purpose', 'sslserver',
            '-untrusted', str(CERT / 'chain.pem'), str(CERT / 'cert.pem'))
    run('openssl', 'x509', '-checkend', '604800', '-noout', '-in', str(CERT / 'fullchain.pem'))
    ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER).load_cert_chain(
        CERT / 'fullchain.pem', CERT / 'privkey.pem', password=lambda: '')


def probe(url, expected, location=None, *options):
    raw = run('curl', '-q', '--noproxy', '*', '-sS', '--max-time', '15',
              '-o', '/dev/null', '-w', '%{http_code}\n%{redirect_url}', *options, url)
    status, _, target = raw.partition('\n')
    require(status in expected and (location is None or target == location),
            f'Unexpected response for {url} ({status}). Check redirect mapping and TLS.')


def preflight():
    require(not os.path.lexists(TARGET), 'An old-site configuration already exists, do not overwrite it')
    check_layout(run('nginx', '-T'))
    check_certificate()
    # Read-only GET against the tracked webhook receiver must refuse the method.
    probe('http://127.0.0.1:9003/deploy-hook', ['405'])
    for path, target in [('/de/shop', '/shop'), ('/en/brands/rolex', '/brands/rolex')]:
        probe('http://127.0.0.1:3002' + path, ['301', '308'], None,
              '-H', 'Host: 24kariv.com', '-H', 'X-Forwarded-Proto: https')
        probe(ORIGIN + target, ['200'], None, '--resolve', '24kariv.com:443:127.0.0.1')


def smoke():
    for name in NAMES:
        for scheme, port in [('http', 80), ('https', 443)]:
            base = f'{scheme}://{name}'
            resolve = ('--resolve', f'{name}:{port}:127.0.0.1')
            for src, dest in [('/', '/'), ('/de/shop?a=1&a=2', '/shop?a=1&a=2'),
                              ('/en/brands/rolex', '/brands/rolex'), ('/cs/contact', '/customer-service')]:
                probe(base + src, ['301', '308'], ORIGIN + dest, *resolve)
            probe(base + '/en/no-such-kariv-page-qa', ['404'], None, *resolve)
            probe(base + '/de/checkout/example', ['404'], None, *resolve)
        probe('https://' + name + '/deploy-hook', ['405'], None, '--resolve', f'{name}:443:127.0.0.1')
    probe(ORIGIN + '/', ['200'], None, '--resolve', '24kariv.com:443:127.0.0.1')


def reload_nginx():
    run('nginx', '-t')
    run('systemctl', 'reload', 'nginx')
    time.sleep(1)


def rollback():
    require(not TARGET.is_symlink() and TARGET.is_file() and TARGET.read_bytes() == SOURCE.read_bytes(),
            'Refusing to remove a missing or changed vhost. Review the installed file manually.')
    TARGET.unlink()
    reload_nginx()


def install():
    preflight()
    # A hard link publishes the complete file atomically and cannot overwrite
    # an existing file or symlink, even if another operator has just added it.
    import tempfile
    with tempfile.TemporaryDirectory(dir=TARGET.parent) as directory:
        stage = Path(directory) / 'staged'
        stage.write_bytes(SOURCE.read_bytes())
        os.link(stage, TARGET)
    try:
        reload_nginx()
        smoke()
    except BaseException:
        rollback()
        raise


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument('--install', action='store_true')
    mode.add_argument('--rollback', action='store_true')
    mode.add_argument('--verify', action='store_true')
    args = parser.parse_args()
    require(sys.platform == 'linux' and os.geteuid() == 0, 'Run on the intended Linux nginx host as root')
    if args.install or args.rollback:
        import fcntl
        with open('/var/lock/kariv-domain-migration.lock', 'a') as lock:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
            (install if args.install else rollback)()
        print('Kariv old-domain installation verified.' if args.install else 'Removed the managed old-domain vhost.')
    elif args.verify:
        smoke()
        print('Both legacy domain names passed local HTTP and TLS checks.')
    else:
        preflight()
        print('Preflight passed. No changes made. Verify external DNS, listeners and certificate renewal before --install.')


if __name__ == '__main__':
    try:
        main()
    except (OSError, RuntimeError, subprocess.TimeoutExpired) as error:
        sys.exit(str(error))
