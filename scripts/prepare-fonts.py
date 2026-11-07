"""Download the openly licensed Noto Sans Thai subsets for self-hosted typography."""
from pathlib import Path
import re
import urllib.request

root = Path(__file__).resolve().parents[1]
font_dir = root / 'public' / 'fonts'
font_dir.mkdir(parents=True, exist_ok=True)
request = urllib.request.Request('https://fonts.googleapis.com/css2?family=Noto+Sans+Thai:wght@100..900&display=swap', headers={'User-Agent': 'Mozilla/5.0'})
css = urllib.request.urlopen(request, timeout=45).read().decode()
for index, url in enumerate(dict.fromkeys(re.findall(r'url\((https://[^)]+)\)', css))):
    extension = '.woff2' if '.woff2' in url else '.ttf'
    name = f'noto-sans-thai-{index}{extension}'
    (font_dir / name).write_bytes(urllib.request.urlopen(url, timeout=45).read())
    css = css.replace(url, f'/fonts/{name}')
(root / 'src' / 'styles' / 'fonts.css').write_text(css, encoding='utf-8')
license_url = 'https://raw.githubusercontent.com/google/fonts/main/ofl/notosansthai/OFL.txt'
(font_dir / 'OFL.txt').write_bytes(urllib.request.urlopen(license_url, timeout=45).read())
print('Prepared local font subsets and SIL Open Font License.')
