"""Build indexable, source-linked region calendars from the same validated capture as the app."""
from calendar import month_name
from collections import Counter
from html import escape
from urllib.parse import urlencode
from xml.etree import ElementTree as ET


PROVINCES = {"AB":"Alberta","BC":"British Columbia","MB":"Manitoba","NS":"Nova Scotia","ON":"Ontario"}


def link(label, href):
    return f'<a href="{escape(href, quote=True)}">{escape(str(label))}</a>'


def table(headers, body):
    heads = ''.join(f'<th scope="col">{escape(str(name))}</th>' for name in headers)
    rows = []
    for label, cells in body:
        rows.append('<tr><th scope="row">'+label+'</th>'+''.join('<td>'+str(c)+'</td>' for c in cells)+'</tr>')
    return '<div class="grid-scroll" tabindex="0"><table><thead><tr>'+heads+'</tr></thead><tbody>'+''.join(rows)+'</tbody></table></div>'


def region_pages(stage, tool, payload):
    base = 'https://coolcode.ca' + tool['url']
    areas = payload['areas']
    queries = {q['area']:q for q in payload['queries']}
    records = {key:[] for key in areas}
    for row in payload['records']:
        if row['quality']=='research' and not row['captive']:
            records[row['area']].append(row)
    year_range = range(int(payload['period']['start'][:4]), int(payload['period']['end'][:4])+1)
    years = f'{year_range.start}–{year_range.stop-1}'
    check = payload.get('checked_at',payload['captured_at'])[:10]
    paths = ['']

    def page(path,title,description,body):
        paths.append(path)
        dest=stage/path
        dest.mkdir(parents=True,exist_ok=True)
        root='../'*path.count('/')
        contents=f'''<!doctype html><html lang="en-CA"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>{escape(title)} · Mushroom Calendar</title><meta name="description" content="{escape(description,quote=True)}"><link rel="canonical" href="{base+path}"><link rel="stylesheet" href="{root}style.css"><script defer src="/assets/tool-metrics.js" referrerpolicy="no-referrer"></script></head>
<body><a class="skip" href="#main">Skip to calendar</a><header><a class="brand" href="/">CoolCode</a><nav>{link("Mushroom Calendar",root)}</nav></header><main class="regional-guide" id="main"><h1>{escape(title)}</h1><p>{escape(description)}</p>{body}</main><footer>{link("Compare regions",root)} {link("Regional calendars",root+"regions/")} {link("Report an issue","/report/?tool=mushroomcalendar")}</footer></body></html>'''
        (dest/'index.html').write_text(contents,encoding='utf-8')

    overview=[]
    for key,area in areas.items():
        rows=records[key]
        city=area['name']
        place,province=city.rsplit(', ',1)
        full_name=place+', '+PROVINCES.get(province,province)
        counts=Counter((r['year'],r['month']) for r in rows)
        months=Counter(r['month'] for r in rows)
        peak=max(months.values(), default=0)
        busiest=', '.join(month_name[m] for m in range(1,13) if peak and months[m]==peak)
        query=queries[key]
        overview.append((link(full_name,key+'/'),[f"{query['included']:,}",f'{len(rows):,}',escape(busiest or '—')]))
        monthly=[]
        for m in range(1,13):
            monthly.append((link(month_name[m],'../../?'+urlencode({'area':key,'month':m})),
                            [f'{counts[y,m]:,}' for y in year_range]+[f'{months[m]:,}']))
        bounds=', '.join(str(x) for x in area['bounds'])
        totals=f"{query['included']:,} licensed observations met the source filters. Of these, {len(rows):,} were research grade and were outside the captive or cultivated category."
        intro=f'Monthly fungi observations from the fixed {full_name} study area in {years}. {totals}'
        description=f'{full_name} fungi observation calendar'
        content='<section class="panel"><h2>Monthly observation counts</h2>'
        if peak:
            content+=f'<p>{escape(busiest)} had the highest recorded monthly count across the three years ({peak:,}). Select a month to inspect the individual records, attribution and original observation links.</p>'
        content+=table(['Month',*year_range,'All years'],monthly)+'</section>'
        taxa=Counter(r['taxon_id'] for r in rows)
        names={r['taxon_id']:r['name'] for r in rows}
        leaders=sorted(taxa,key=lambda taxon:(-taxa[taxon],names[taxon]))[:5]
        content+='<section class="panel"><h2>Frequently recorded taxa</h2><p>The recorded identification can be broader than a species.</p>'
        content+=table(['Taxon','Observations'],[(link(names[t],'https://www.inaturalist.org/taxa/'+str(t)),[f'{taxa[t]:,}']) for t in leaders])+'</section>'
        content+='<section class="panel"><h2>Compare this region</h2><ul>'+''.join('<li>'+link(city+' and '+other['name'],'../../?'+urlencode({'area':key,'compare':otherkey}))+'</li>' for otherkey,other in areas.items() if otherkey!=key)+'</ul></section>'
        content+=f'<section class="panel"><h2>Area and sources</h2><p>South, west, north and east bounds are {escape(bounds)} degrees. The rectangle includes nearby communities. Recording effort, weather, access and identification activity influence counts. Monthly totals include obscured observations. Their exact dates and map positions are withheld.</p><p>Public iNaturalist observations of kingdom Fungi, including lichens, with CC0, CC BY or CC BY-NC observation licences. Source checked {escape(check)}. '+link('Original iNaturalist query',query['url'])+' · '+link('Source receipt and data','../../data/current.json')+' · '+link('iNaturalist geoprivacy','https://help.inaturalist.org/en/support/solutions/articles/151000169938')+'</p></section>'
        page('regions/'+key+'/',description,intro,content)

    intro=f'Compare fungi observations across {len(areas)} Canadian regional study areas in {years}. Each published calendar uses the same three-year window and iNaturalist licence filters.'
    content='<section class="panel"><h2>Regional records and their busiest months</h2>'+table(['Study area','All licensed records','Wild research grade','Busiest month'],overview)
    content+='<p>The last two columns use research-grade records after excluding captive or cultivated observations. Each region has its own denominator. Busiest months are based on pooled counts over the three years. Observation counts depend on where and when people recorded and identified fungi.</p></section>'
    content+='<p>'+link('Explore month and week charts, original records and downloads','../')+'</p>'
    page('regions/','Regional fungi observation calendars',intro,content)
    sitemap=ET.Element('urlset',xmlns='http://www.sitemaps.org/schemas/sitemap/0.9')
    for path in sorted(paths):
        ET.SubElement(ET.SubElement(sitemap,'url'),'loc').text=base+path
    ET.ElementTree(sitemap).write(stage/'sitemap.xml',encoding='utf-8',xml_declaration=True)
