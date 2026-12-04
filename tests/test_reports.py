import sys
import tempfile
import unittest
from pathlib import Path
from xml.etree import ElementTree

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
from build import normalize
from reports import reports


class Reports(unittest.TestCase):
    def test_french_counts_links_and_sitemap(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            (root/'index.html').write_text('<!-- preview -->')
            config = dict(pairs=[['new-pair','accès','santé','fr']], dataset='https://example.org/',
                          sourceSearch='https://example.org/')
            rows = []
            for i, (date, fr) in enumerate([('2025-04-10','accès accès'), ('2025-01-01','santé'),
                                            ('2025-02-01',''), ('','accès')]):
                fields = ['']*15
                fields[9] = ' acces '
                fields[10] = ' '+normalize(fr)+' ' if fr else ''
                row = dict(date=date,id=str(i),titles=['Example','A & B'],institution='Org',org='org',ref='X / Y')
                rows.append((row, [], fields))
            reports(root, rows, config, normalize)
            page = (root/'phrases/new-pair/index.html').read_text()
            self.assertEqual(page.count('1 · 50.0%'), 2)
            for fragment in ['language=fr','period=2025','term=1','pair=1%2C0','A &amp; B','org%2CX%20%2F%20Y']:
                self.assertIn(fragment,page)
            self.assertIn('1 · 50.0%',(root/'index.html').read_text())
            self.assertEqual(len(ElementTree.parse(root/'sitemap.xml').getroot()),3)
