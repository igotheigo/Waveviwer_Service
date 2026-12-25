"""Fixa no instalar.sh o commit (REV) e o manifesto sha256 da pasta servidor/ nesse commit. Uso: python fixar_versao.py [commit]"""
import hashlib
import re
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent


def git(*a, **k):
    return subprocess.check_output(["git", "-C", str(HERE.parent), *a], **k)


rev = git("rev-parse", sys.argv[1] if len(sys.argv) > 1 else "HEAD", text=True).strip()
nomes = [n for n in git("ls-tree", "-r", "-z", "--name-only", rev, "--", "servidor", text=True).split("\0") if n]
linhas = ["%s  %s" % (hashlib.sha256(git("show", "%s:%s" % (rev, n))).hexdigest(), n[len("servidor/"):]) for n in sorted(nomes)]
p = HERE / "instalar.sh"
s = p.read_text()
s = re.sub(r"^REV=[0-9a-f]+$", "REV=" + rev, s, count=1, flags=re.M)
s = re.sub(r"(<<'MANIFESTO'\n).*?(MANIFESTO\n)", lambda m: m.group(1) + "\n".join(linhas) + "\n" + m.group(2), s, count=1, flags=re.S)
p.write_text(s)
print("REV", rev[:7], "-", len(linhas), "arquivos")
