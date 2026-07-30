#!/usr/bin/env python3
"""
Generate a whitelist of province IDs allowed to build ports.
Matches the province names from the coastal provinces text file against provinces.json.
"""

import json
import unicodedata
import re
import sys

def normalize(s: str) -> str:
    """Normalize string for fuzzy matching: lowercase, remove accents, remove non-alpha."""
    s = s.lower().strip()
    # Turkish-specific replacements first
    s = s.replace('ı', 'i').replace('İ', 'i').replace('ğ', 'g').replace('ş', 's')
    s = s.replace('ç', 'c').replace('ö', 'o').replace('ü', 'u')
    s = s.replace('â', 'a').replace('î', 'i').replace('û', 'u')
    # Remove accents using NFKD normalization
    s = ''.join(c for c in unicodedata.normalize('NFKD', s) if unicodedata.category(c) != 'Mn')
    # Keep only alphanumeric and spaces
    s = re.sub(r'[^a-z0-9 ]', '', s)
    s = re.sub(r'\s+', ' ', s).strip()
    return s

# Load provinces data
with open('lib/game-engine/data/provinces.json', 'r', encoding='utf-8') as f:
    provinces = json.load(f)

# Build lookup: normalized_name -> [province_id, ...]
by_name = {}
for p in provinces:
    if p.get('name'):
        key = normalize(p['name'])
        by_name.setdefault(key, []).append(p['id'])
    if p.get('nameLocal'):
        key2 = normalize(p['nameLocal'])
        by_name.setdefault(key2, []).append(p['id'])

# Also build lookup by country+name
by_country_name = {}
for p in provinces:
    if p.get('name'):
        key = (p['countryIso3'], normalize(p['name']))
        by_country_name[key] = p['id']

# Country name -> ISO3 mapping (for matching)
COUNTRY_MAP = {
    'turkey': 'TUR',
    'turkiye': 'TUR',
    'spain': 'ESP',
    'espana': 'ESP',
    'ispanya': 'ESP',
    'italy': 'ITA',
    'italya': 'ITA',
    'france': 'FRA',
    'fransa': 'FRA',
    'united kingdom': 'GBR',
    'birlesik krallik': 'GBR',
    'germany': 'DEU',
    'almanya': 'DEU',
    'norway': 'NOR',
    'norvec': 'NOR',
    'sweden': 'SWE',
    'isvec': 'SWE',
    'greece': 'GRC',
    'yunanistan': 'GRC',
    'croatia': 'HRV',
    'hirvatistan': 'HRV',
    'portugal': 'PRT',
    'portekiz': 'PRT',
    'netherlands': 'NLD',
    'hollanda': 'NLD',
    'belgium': 'BEL',
    'belcika': 'BEL',
    'denmark': 'DNK',
    'danimarka': 'DNK',
    'finland': 'FIN',
    'finlandiya': 'FIN',
    'ireland': 'IRL',
    'irlanda': 'IRL',
    'russia': 'RUS',
    'rusya': 'RUS',
    'ukraine': 'UKR',
    'ukrayna': 'UKR',
    'bulgaria': 'BGR',
    'bulgaristan': 'BGR',
    'romania': 'ROU',
    'romanya': 'ROU',
    'estonia': 'EST',
    'estonya': 'EST',
    'latvia': 'LVA',
    'letonya': 'LVA',
    'lithuania': 'LTU',
    'litvanya': 'LTU',
    'poland': 'POL',
    'polonya': 'POL',
    'albania': 'ALB',
    'arnavutluk': 'ALB',
    'montenegro': 'MNE',
    'karadag': 'MNE',
    'slovenia': 'SVN',
    'slovenya': 'SVN',
    'bosnia': 'BIH',
    'bosna': 'BIH',
    'iceland': 'ISL',
    'izlanda': 'ISL',
    'malta': 'MLT',
    'cyprus': 'CYP',
    'kibris': 'CYP',
    'monaco': 'MCO',
    'china': 'CHN',
    'cin': 'CHN',
    'japan': 'JPN',
    'japonya': 'JPN',
    'south korea': 'KOR',
    'guney kore': 'KOR',
    'india': 'IND',
    'hindistan': 'IND',
    'indonesia': 'IDN',
    'endonezya': 'IDN',
    'philippines': 'PHL',
    'filipinler': 'PHL',
    'vietnam': 'VNM',
    'thailand': 'THA',
    'tayland': 'THA',
    'malaysia': 'MYS',
    'malezya': 'MYS',
    'pakistan': 'PAK',
    'iran': 'IRN',
    'bangladesh': 'BGD',
    'banglades': 'BGD',
    'myanmar': 'MMR',
    'saudi arabia': 'SAU',
    'suudi arabistan': 'SAU',
    'uae': 'ARE',
    'birlesik arap emirlikleri': 'ARE',
    'oman': 'OMN',
    'umman': 'OMN',
    'yemen': 'YEM',
    'israel': 'ISR',
    'israil': 'ISR',
    'lebanon': 'LBN',
    'lubnan': 'LBN',
    'syria': 'SYR',
    'suriye': 'SYR',
    'iraq': 'IRQ',
    'irak': 'IRQ',
    'georgia': 'GEO',
    'gurcistan': 'GEO',
    'singapore': 'SGP',
    'singapur': 'SGP',
    'united states': 'USA',
    'abd': 'USA',
    'canada': 'CAN',
    'kanada': 'CAN',
    'mexico': 'MEX',
    'meksika': 'MEX',
    'cuba': 'CUB',
    'kuba': 'CUB',
    'costa rica': 'CRI',
    'kosta rika': 'CRI',
    'panama': 'PAN',
    'guatemala': 'GTM',
    'honduras': 'HND',
    'nicaragua': 'NIC',
    'nikaragua': 'NIC',
    'el salvador': 'SLV',
    'belize': 'BLZ',
    'brazil': 'BRA',
    'brezilya': 'BRA',
    'argentina': 'ARG',
    'arjantin': 'ARG',
    'chile': 'CHL',
    'sili': 'CHL',
    'peru': 'PER',
    'colombia': 'COL',
    'kolombiya': 'COL',
    'venezuela': 'VEN',
    'ecuador': 'ECU',
    'ekvador': 'ECU',
    'uruguay': 'URY',
    'egypt': 'EGY',
    'misir': 'EGY',
    'south africa': 'ZAF',
    'guney afrika': 'ZAF',
    'morocco': 'MAR',
    'fas': 'MAR',
    'algeria': 'DZA',
    'cezayir': 'DZA',
    'tunisia': 'TUN',
    'tunus': 'TUN',
    'libya': 'LBY',
    'nigeria': 'NGA',
    'nijerya': 'NGA',
    'kenya': 'KEN',
    'tanzania': 'TZA',
    'tanzanya': 'TZA',
    'angola': 'AGO',
    'mozambique': 'MOZ',
    'mozambik': 'MOZ',
    'senegal': 'SEN',
    'ivory coast': 'CIV',
    'fildisi sahili': 'CIV',
    'ghana': 'GHA',
    'somalia': 'SOM',
    'somali': 'SOM',
    'australia': 'AUS',
    'avustralya': 'AUS',
    'new zealand': 'NZL',
    'yeni zelanda': 'NZL',
}

# Parse the text file
with open('attached_assets/Pasted--AVRUPA-T-rkiye-28-l-stanbul-zmir-Antalya-Mersin--17854_1785416315624.txt', 'r', encoding='utf-8') as f:
    content = f.read()

# Extract province names for each country
# Pattern: "Country (details): province1, province2, ..."
# We'll parse line by line

allowed_province_ids = set()
unmatched = []
stats = {'matched': 0, 'unmatched': 0}

# Build set of all coastal provinces from current coastal data
with open('lib/game-engine/data/coastal-provinces.json', 'r') as f:
    coastal_provinces = set(json.load(f))
with open('lib/game-engine/data/coastal-provinces-overrides.json', 'r') as f:
    overrides = json.load(f)
for pid in overrides.get('add', []):
    coastal_provinces.add(pid)
for pid in overrides.get('remove', []):
    coastal_provinces.discard(pid)

# Strategy: Use coastal_provinces as the base whitelist
# The text file defines which countries' coastal provinces are allowed
# So we include all coastal provinces of any country mentioned in the file

# Extract country ISO3 codes from the file
mentioned_countries = set()

lines = content.split('\n')
for line in lines:
    line = line.strip()
    if not line or line.startswith('--') or line.startswith('#'):
        continue
    # Remove bullet
    line = re.sub(r'^\*\s*', '', line)
    # Try to extract country name (before parenthesis or colon)
    match = re.match(r'^([^:(]+)', line)
    if not match:
        continue
    country_raw = match.group(1).strip()
    country_norm = normalize(country_raw)
    
    if country_norm in COUNTRY_MAP:
        iso3 = COUNTRY_MAP[country_norm]
        mentioned_countries.add(iso3)
    else:
        # Try partial match
        found = False
        for key, iso3 in COUNTRY_MAP.items():
            if key in country_norm or country_norm in key:
                mentioned_countries.add(iso3)
                found = True
                break

print(f"Mentioned country ISO3s: {sorted(mentioned_countries)}", file=sys.stderr)

# Also try to extract specific province names where listed
# For each line with provinces, try to match province names
province_whitelist = []

for line in lines:
    line = line.strip()
    if not line or line.startswith('--') or line.startswith('#'):
        continue
    line = re.sub(r'^\*\s*', '', line)
    
    # Find country
    country_match = re.match(r'^([^:(]+)', line)
    if not country_match:
        continue
    country_raw = country_match.group(1).strip()
    country_norm = normalize(country_raw)
    
    iso3 = None
    if country_norm in COUNTRY_MAP:
        iso3 = COUNTRY_MAP[country_norm]
    else:
        for key, v in COUNTRY_MAP.items():
            if key in country_norm or country_norm in key:
                iso3 = v
                break
    
    if not iso3:
        continue
    
    # Extract province list from parentheses or after colon
    prov_text = ''
    paren_match = re.search(r'\(([^)]+)\)', line)
    colon_match = re.search(r':\s*(.+)$', line)
    
    if colon_match:
        prov_text = colon_match.group(1)
    elif paren_match:
        prov_text = paren_match.group(1)
    
    if not prov_text:
        continue
    
    # Split province names
    # Remove sub-parenthetical like "Bask Bölgesi (Bizkaia, Gipuzkoa)" -> keep inner
    # Flatten all text within nested parens too
    prov_text = re.sub(r'\(([^)]+)\)', r', \1', prov_text)
    
    # Split by comma, semicolon
    raw_names = re.split(r'[,;/]', prov_text)
    
    for raw in raw_names:
        raw = raw.strip()
        # Remove parenthetical qualifiers like "(Karayip)", "(Pasifik)"
        raw = re.sub(r'\([^)]*\)', '', raw).strip()
        if not raw or len(raw) < 2:
            continue
        # Skip words like "Kıyı", "Özerk", etc. that aren't province names
        if normalize(raw) in {'kiyilar', 'tum', 'neredeyse', 'baslicalari', 'dahil', 've', 'veya', 'olan', 'bolgeleri'}:
            continue
        
        norm_name = normalize(raw)
        
        # Try exact match with country
        key = (iso3, norm_name)
        if key in by_country_name:
            pid = by_country_name[key]
            allowed_province_ids.add(pid)
            province_whitelist.append({'id': pid, 'name': raw, 'country': iso3})
            stats['matched'] += 1
        else:
            # Try global name match
            matches = by_name.get(norm_name, [])
            # Filter to same country
            country_matches = [pid for pid in matches if pid.startswith(iso3 + '-')]
            if country_matches:
                for pid in country_matches:
                    allowed_province_ids.add(pid)
                    province_whitelist.append({'id': pid, 'name': raw, 'country': iso3})
                stats['matched'] += len(country_matches)
            elif matches:
                # Use all matches if no country filter
                for pid in matches:
                    allowed_province_ids.add(pid)
                stats['matched'] += len(matches)
            else:
                # Try partial name match
                partial = []
                for pname, pids in by_name.items():
                    if norm_name in pname or pname in norm_name:
                        for pid in pids:
                            if pid.startswith(iso3 + '-'):
                                partial.append(pid)
                if partial:
                    for pid in partial:
                        allowed_province_ids.add(pid)
                    stats['matched'] += len(partial)
                else:
                    unmatched.append(f"{iso3}: {raw}")
                    stats['unmatched'] += 1

print(f"\nStats: {stats}", file=sys.stderr)
print(f"Matched province IDs: {len(allowed_province_ids)}", file=sys.stderr)
if unmatched[:20]:
    print(f"\nSample unmatched: {unmatched[:20]}", file=sys.stderr)

# Now: for each mentioned country, also include ALL their coastal provinces
# (since file often says "all provinces" or lists regions, not individual provinces)
all_prov_by_country = {}
for p in provinces:
    all_prov_by_country.setdefault(p['countryIso3'], []).append(p['id'])

# Add all coastal provinces for mentioned countries
for iso3 in mentioned_countries:
    country_provs = all_prov_by_country.get(iso3, [])
    for pid in country_provs:
        if pid in coastal_provinces:
            allowed_province_ids.add(pid)

print(f"\nFinal whitelist size: {len(allowed_province_ids)}", file=sys.stderr)
print(f"Total coastal provinces: {len(coastal_provinces)}", file=sys.stderr)

# Output the whitelist
result = sorted(allowed_province_ids)
print(json.dumps(result, indent=2))
