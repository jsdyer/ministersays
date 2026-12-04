"""Build accessible, shareable examples directly from the indexed response fields."""
from collections import defaultdict
from html import escape as h
from urllib.parse import urlencode, quote

BASE = 'https://coolcode.ca/ministersays/'


def page(stage, path, title, description, body):
    dest = stage / path
    dest.mkdir(parents=True, exist_ok=True)
    root = '../' * len(path.strip('/').split('/'))
    (dest / 'index.html').write_text(f'''<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>{h(title)} · Minister Says · CoolCode</title><meta name="description" content="{h(description)}">
<link rel="canonical" href="{BASE}{path}"><link rel="stylesheet" href="{root}styles.css">
<script defer src="/assets/tool-metrics.js" referrerpolicy="no-referrer"></script></head>
<body><header class="mast"><nav class="wrap mast-inner"><a href="{root}">Minister Says</a>
<a href="{root}phrases/">All phrase comparisons</a></nav></header>
<main class="wrap report"><p class="kicker">QUESTION PERIOD · PREPARED RESPONSES</p>
<h1>{h(title)}</h1><p>{h(description)}</p>{body}</main>
<footer><div class="wrap"><a href="{root}">Explore your own phrases</a>
<a href="https://coolcode.ca/hansardlines/">Read House debates in Hansard Lines</a>
<a href="https://open.canada.ca/en/open-government-licence-canada">Open Government Licence – Canada</a></div></footer></body></html>''')


def reports(stage, records, config, normalize):
    paths = ['', 'phrases/']
    cards = []
    for slug, a, b, lang in config['pairs']:
        path = 'phrases/' + slug + '/'
        if path in paths or not slug.replace('-', '').isascii() or not slug.replace('-', '').isalnum():
            raise ValueError('Use distinct ASCII phrase slugs')
        paths.append(path)
        language = 'English' if lang == 'en' else 'French'
        index = 9 if lang == 'en' else 10
        terms = [f' {normalize(q)} ' for q in (a, b)]
        years = defaultdict(lambda: [0, [], []])
        matches = []
        for row, _, fields in records:
            if not row['date'] or not fields[index]:
                continue
            bucket = years[row['date'][:4]]
            bucket[0] += 1
            hit = False
            for i, term in enumerate(terms, 1):
                if term in fields[index]:
                    bucket[i].append(row)
                    hit = True
            if hit:
                matches.append(row)
        params = dict(phrase=a, second=b, language=lang)
        def url(**extra):
            return '../../#' + h(urlencode(params | extra))
        peak = max((len(group)/total for total,*series in years.values() for group in series), default=0) or 1
        def table(linked):
            rows = []
            for year, (total, *series) in sorted(years.items()):
                cells = []
                for i, group in enumerate(series):
                    count = len(group)
                    text = f'{count:,} · {count/total:.1%}'
                    if linked and count:
                        text = f'<a href="{url(period=year, term=str(i+1))}">{text}</a>'
                    width = 100*count/total/peak
                    cells.append(f'<td class="share series{i}" style="--width:{width:.3f}%">{text}</td>')
                rows.append(f'<tr><th scope="row">{year}</th><td>{total:,}</td>{"".join(cells)}</tr>')
            return (f'<table><thead><tr><th>Year</th><th>Available notes</th><th>{h(a)}</th><th>{h(b)}</th></tr></thead>'
                    f'<tbody>{"".join(rows)}</tbody></table>')
        label = f'{a} and {b}'
        summary = f'Compare “{a}” and “{b}” in {language} Question Period responses by year received. Open a count to read the matching notes.'
        body = f'''<p><a class="launch" href="{url()}">Explore this comparison →</a></p>
        {table(True)}
        <p>Each percentage uses all dated notes with searchable {language} response text that year.
        A note counts once per phrase and can match both. Whole words match across punctuation, case and accents.
        Years without eligible notes are omitted. Partial releases, redactions and repeated wording can affect comparisons.</p>'''
        if matches:
            body += '<h2>Read the wording</h2>'
            if len(matches) > 1:
                ids = matches[-1]['id'] + ',' + matches[0]['id']
                body += f'<p><a href="{url(pair=ids)}">Compare the earliest and latest matching notes side by side</a></p>'
            for row in (matches[::-1][:1] + (matches[:1] if len(matches)>1 else [])):
                name = row['titles'][lang == 'fr'] or row['ref'] or 'Read note'
                body += f'<p>{row["date"]} · {h(row["institution"])}<br><a href="{url(record=row["id"])}">{h(name)}</a>'
                if row['org'] and row['ref']:
                    ref = quote(row['org'] + ',' + row['ref'], safe='')
                    body += f' · <a href="{config["sourceSearch"]}record/{ref}">Official disclosure</a>'
                body += '</p>'
        body += f'<p>These are preparations for ministers. Check Hansard for what was said. <a href="{config["dataset"]}">Treasury Board of Canada Secretariat data</a>.</p>'
        if lang == 'en':
            query = h(urlencode(dict(q=a, **{'with':b})))
            body += (f'<h2>What reached the House floor?</h2><p><a href="/hansardlines/#{query}">'
                     f'Search recent House debates for {h(a)} and {h(b)}</a>. Hansard Lines counts mentions '
                     'in the English debate record. Its dates and units differ from these note shares.</p>')
            if slug == 'tariffs':
                body += '<p><a href="/hansardlines/history/tariffs/">Compare tariff and tariffs in historical sittings around March 4, 2025</a>.</p>'
        page(stage, path, f'{label} in prepared ministerial responses', summary, body)
        cards.append(f'<a class="panel" href="{slug}/"><strong>{h(label)}</strong><br>{language} · {len(matches):,} matching notes</a>')
        if len(cards) == 1:
            preview = (f'<h3>{h(label)} · {language} responses by year received</h3>'
                       f'<p><a href="./{path}">Read the published comparison</a>. '
                       'Shares count each matching note once per phrase.</p>' + table(False))
    page(stage, 'phrases/', 'Compare phrases in ministerial briefing notes',
         'Choose two phrases to see how often they appeared in prepared answers. Each report links to the underlying notes and a customizable chart.',
         '<div class="directory">' + ''.join(cards) + '</div>')
    home = stage / 'index.html'
    home.write_text(home.read_text().replace('<!-- preview -->', preview)
                    .replace('id="record-count">—', f'id="record-count">{len(records):,}'))
    (stage / 'sitemap.xml').write_text('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
        ''.join(f'<url><loc>{BASE}{p}</loc></url>\n' for p in paths) + '</urlset>\n')
