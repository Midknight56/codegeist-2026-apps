"""Makes apps/before-install/test/npm-people.hashes from the local list of personal npm accounts.

    python -I tools/npm-people-hashes.py [list]

The list (one account per line, # starts a note) is never in the repository: it names real people. Its path is the
argument or NPM_PEOPLE_FILE (set in the machine paths file that tools/env.sh reads). The hashes file holds a salt and,
for each account, the first 16 hex characters of sha256(salt + account) and the account's length. The picture name
check (apps/between-queues/tools/picture-name-check.py --hashes) hashes each word it reads the same way.
"""
import hashlib
import os
import secrets
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'apps', 'before-install', 'test', 'npm-people.hashes')


def main():
    src = sys.argv[1] if len(sys.argv) > 1 else os.environ.get('NPM_PEOPLE_FILE')
    if not src or not os.path.isfile(src):
        sys.exit('give the list as the argument or set NPM_PEOPLE_FILE')
    names = sorted({l.split('#')[0].strip().lower() for l in open(src, encoding='utf-8') if l.split('#')[0].strip()})
    salt = secrets.token_hex(8)
    rows = sorted(f'{hashlib.sha256((salt + n).encode()).hexdigest()[:16]} {len(n)}' for n in names)
    with open(OUT, 'w', encoding='utf-8', newline='\n') as f:
        f.write('# Personal npm accounts that Before Install\'s "A different publisher" finding can show, as salted hashes\n'
                '# (made by tools/npm-people-hashes.py from a local list that is not in the repository). Each row: the first\n'
                '# 16 hex characters of sha256(salt + account), then the account\'s length. Bots and organisation accounts are\n'
                '# not listed. Read by test/npm-names-in-pictures.test.ts.\n')
        f.write(f'salt {salt}\n' + '\n'.join(rows) + '\n')
    print(f'{len(rows)} accounts hashed into {os.path.relpath(OUT, ROOT)}')


if __name__ == '__main__':
    main()
