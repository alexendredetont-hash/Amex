#!/usr/bin/env python3
"""Assemble Webcraft en une seule page HTML autonome (CSS et JS en ligne).
Usage : python3 tools/build-single.py <sortie.html> [--fragment]
--fragment : sans doctype/html/head/body (pour l'hébergement claude.ai)."""
import re, sys, pathlib
root = pathlib.Path(__file__).resolve().parent.parent
out = pathlib.Path(sys.argv[1]); frag = '--fragment' in sys.argv
html = (root / 'index.html').read_text(encoding='utf-8')
css = (root / 'css/style.css').read_text(encoding='utf-8')
scripts = re.findall(r'<script src="([^"]+)"></script>', html)
js = '\n'.join((root / s).read_text(encoding='utf-8').replace('</script', '<\\/script') for s in scripts)
body = re.search(r'<body>(.*?)<script', html, re.S).group(1)
title = re.search(r'<title>.*?</title>', html).group(0)
icon = re.search(r'<link rel="icon"[^>]*>', html).group(0)
head = f'{title}\n<meta name="description" content="Webcraft : montage vidéo dans le navigateur.">\n{icon}\n<style>\n{css}\n</style>\n'
page = head + body + f'<script>\n{js}\n</script>\n'
if not frag:
    page = '<!doctype html>\n<html lang="fr">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n' + head + '</head>\n<body>\n' + body + f'<script>\n{js}\n</script>\n</body>\n</html>\n'
out.write_text(page, encoding='utf-8')
print(out, len(page.encode()) // 1024, 'Ko')
