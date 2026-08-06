#!/usr/bin/env python3
"""
Generate province-level population data for all ~4584 provinces.
Uses the latest available UN WPP 2024 country totals, official/census data
seeds for major countries, and area-weighted fallback for the rest.
Run: python3 scripts/src/generate-province-populations.py
Output: lib/game-engine/data/province-populations.json
"""

import json, os

BASE = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'lib', 'game-engine', 'data')

provinces_raw = json.load(open(os.path.join(BASE, 'provinces.json'), encoding='utf-8'))
areas         = json.load(open(os.path.join(BASE, 'provinceAreas.json'), encoding='utf-8'))
country_pops  = json.load(open(os.path.join(BASE, 'populations.json'), encoding='utf-8'))
population_overrides = json.load(
    open(os.path.join(BASE, 'province-population-overrides.json'), encoding='utf-8')
)

from collections import defaultdict
by_country = defaultdict(list)
for p in provinces_raw:
    by_country[p['countryIso3']].append(p['id'])

# ── Hard-coded real populations by province ID ─────────────────────────────────
# Sources: UN WPP 2024 country estimates plus national census / official
# subnational data where available. These are seeds; every country is then
# reconciled to its current country total below.
# These are "seeds"; all provinces for a country are then proportionally scaled
# to exactly match the country total in populations.json.
PROVINCE_POPS = {

    # ── CHINA (2020 census) ────────────────────────────────────────────────────
    'CHN-0':  25020000,  'CHN-1':   5923000,  'CHN-2':  50126000,
    'CHN-3':  38562000,  'CHN-4':  32054000,  'CHN-5':  21893000,
    'CHN-6':  41540000,  'CHN-7':  61027000,  'CHN-8': 126012000,
    'CHN-9':   3648000,  'CHN-10': 25852000,  'CHN-11': 10081000,
    'CHN-12':  7202000,  'CHN-13': 39528000,  'CHN-14': 34915000,
    'CHN-15': 57752000,  'CHN-16': 66444000,  'CHN-17': 83674000,
    'CHN-18': 47209000,  'CHN-19': 74610000,  'CHN-20': 99365000,
    'CHN-21': 42591000,  'CHN-22':101527000,  'CHN-23': 13866000,
    'CHN-24': 45189000,  'CHN-25': 84748000,  'CHN-26': 24870000,
    'CHN-27': 64567000,  'CHN-28': 24073000,  'CHN-29': 24049000,
    'CHN-30': 31850000,  'CHN-31':      500,  # Paracel Islands

    # ── INDIA (2011 census + 2024 extrapolation) ──────────────────────────────
    'IND-0':  1055450,   'IND-1':  16787941,  'IND-2':   6864602,
    'IND-3':  25351462,  'IND-4':  12541302,  'IND-5':  53202000,
    'IND-6':  33406061,  'IND-7':      64473, 'IND-8':  41974218,
    'IND-9':    342853,  'IND-10': 61095297,  'IND-11':112374333,
    'IND-12':   380581,  'IND-13': 31205576,  'IND-14':  2855794,
    'IND-15':  1978502,  'IND-16':  2966889,  'IND-17': 27743338,
    'IND-18': 68548437,  'IND-19':199812341,  'IND-20': 10086292,
    'IND-21': 32988134,  'IND-22': 91276115,  'IND-23':104099452,
    'IND-24':   610577,  'IND-25': 25545198,  'IND-26': 72626809,
    'IND-27':  1247953,  'IND-28': 72147030,  'IND-29': 60439692,
    'IND-30':  1458545,  'IND-31':  1383727,  'IND-32':  1097206,
    'IND-33':  3673917,  'IND-34':   243247,

    # ── USA (2020 census) ──────────────────────────────────────────────────────
    'USA-0':  6981974,  'USA-1':  5709752,  'USA-2':  1084225,  'USA-3':   779094,
    'USA-4':  1455271,  'USA-5':  1839106,  'USA-6':  7705281,  'USA-7':  7151502,
    'USA-8': 39538223,  'USA-9':  5773714,  'USA-10': 3104614,  'USA-11': 2117522,
    'USA-12': 4237256,  'USA-13': 3271616,  'USA-14':  576851,  'USA-15': 3011524,
    'USA-16': 3190369,  'USA-17': 2937880,  'USA-18': 6154913,  'USA-19': 1961504,
    'USA-20': 3959353,  'USA-21':  886667,  'USA-22': 4657757,  'USA-23':29145505,
    'USA-24': 3605944,  'USA-25': 1377529,  'USA-26': 1097379,  'USA-27':  643077,
    'USA-28': 5024279,  'USA-29':21538187,  'USA-30':10711908,  'USA-31': 2961279,
    'USA-32': 5118425,  'USA-33':12812508,  'USA-34': 6785528,  'USA-35': 4505836,
    'USA-36':10439388,  'USA-37':11799448,  'USA-38': 6910840,  'USA-39': 8631393,
    'USA-40': 5893718,  'USA-41': 1793716,  'USA-42':  989948,  'USA-43':  689545,
    'USA-44': 6177224,  'USA-45': 9288994,  'USA-46':20201249,  'USA-47':13002700,
    'USA-48': 1362359,  'USA-49':10077331,  'USA-50':  733391,

    # ── INDONESIA (2020 census) ────────────────────────────────────────────────
    'IDN-0':  5274871,  'IDN-1':  3766039,  'IDN-2': 48274140,  'IDN-3': 36516035,
    'IDN-4':  1934269,  'IDN-5': 11904562,  'IDN-6': 10562088,  'IDN-7':  5414166,
    'IDN-8':  9007848,  'IDN-9':  8467432,  'IDN-10': 1455678,  'IDN-11': 4317404,
    'IDN-12':40665696,  'IDN-13': 4055479,  'IDN-14': 5325566,  'IDN-15': 9073509,
    'IDN-16': 1419229,  'IDN-17': 2064564,  'IDN-18': 1171681,  'IDN-19': 3548228,
    'IDN-20': 2669969,  'IDN-21': 1134068,  'IDN-22':14799361,  'IDN-23': 6394087,
    'IDN-24': 2621923,  'IDN-25': 1282937,  'IDN-26': 5534472,  'IDN-27': 3668719,
    'IDN-28': 2836929,  'IDN-29': 5745504,  'IDN-30': 2624875,  'IDN-31': 3002792,
    'IDN-32': 4303707,

    # ── PAKISTAN (2023 census) ─────────────────────────────────────────────────
    'PAK-0': 14893000,  # Balochistan
    'PAK-1':  4045366,  # Azad Kashmir
    'PAK-2':  2006572,  # Islamabad Capital Territory
    'PAK-3':  1492924,  # Gilgit-Baltistan
    'PAK-4': 35525047,  # Khyber Pakhtunkhwa
    'PAK-5':110012442,  # Punjab
    'PAK-6': 47886051,  # Sindh
    'PAK-7': 14893000,  # FATA (merged into KPK — keep as separate for game)

    # ── BRAZIL (2022 census) ───────────────────────────────────────────────────
    'BRA-0':  7056495,  'BRA-1': 44420459,  'BRA-2':  9674793,  'BRA-3':   906876,
    'BRA-4':  4269995,  'BRA-5':  4101421,  'BRA-6':  3784239,  'BRA-7': 21411923,
    'BRA-8': 14873064,  'BRA-9':  3302729,  'BRA-10': 9187103,  'BRA-11': 1559659,
    'BRA-12': 1815278,  'BRA-13':  523886,  'BRA-14':  773416,  'BRA-15': 8120685,
    'BRA-16':11466630,  'BRA-17': 7153262,  'BRA-18': 4064052,  'BRA-19':17366189,
    'BRA-20':11516840,  'BRA-21': 3671634,  'BRA-22': 3337357,  'BRA-23': 3302087,
    'BRA-24': 1316071,  'BRA-25': 2817068,  'BRA-26':11516840,

    # ── NIGERIA (2023 estimate) ────────────────────────────────────────────────
    'NGA-0':  5917000,  'NGA-1':  3728000,  'NGA-2':  5490000,  'NGA-3':  5408000,
    'NGA-4':  7303000,  'NGA-5':  5843000,  'NGA-6':  4737000,  'NGA-7':  4253000,
    'NGA-8':  2753000,  'NGA-9':  2558000,  'NGA-10':  614000,  'NGA-11':10018000,
    'NGA-12': 4361000,  'NGA-13': 4689000,  'NGA-14': 5726000,  'NGA-15': 4361000,
    'NGA-16': 4443000,  'NGA-17': 3828000,  'NGA-18': 4439000,  'NGA-19': 4357000,
    'NGA-20': 2321000,  'NGA-21': 3178000,  'NGA-22': 2599000,  'NGA-23': 1702000,
    'NGA-24':14862000,  'NGA-25': 4494000,  'NGA-26': 5580000,  'NGA-27': 4706000,
    'NGA-28': 3218000,  'NGA-29': 3218000,  'NGA-30': 3295000,  'NGA-31': 2143000,
    'NGA-32': 4361000,  'NGA-33': 2555000,  'NGA-34': 2166000,  'NGA-35': 2441000,
    'NGA-36': 1840000,

    # ── RUSSIA (2021 census, 86 federal subjects) ─────────────────────────────
    # Using oblast/republic populations
    'RUS-0':   446000,   # Tomsk (RUS-0 in game may vary — seed with area-weight)
    'RUS-1':  1079281,   # Tomsk Oblast
    'RUS-2':   463000,   # Adygea
    'RUS-3':   476000,   # Karachay-Cherkessia
    'RUS-4':   481000,   # Ingushetia
    'RUS-5':  1013000,   # Chechen Republic
    'RUS-6':   872000,   # Dagestan (partial — Dagestan main below)
    'RUS-7':  3095000,   # Dagestan (main)
    'RUS-8':  1547000,   # Stavropol
    'RUS-9':   700000,   # Kalmykia
    'RUS-10': 1166000,   # Astrakhan
    'RUS-11': 2576000,   # Volgograd
    'RUS-12': 2570000,   # Saratov
    'RUS-13': 3289000,   # Samara
    'RUS-14': 3791000,   # Orenburg (large area)
    'RUS-15': 2000000,   # Bashkortostan (partial)
    'RUS-16': 4072000,   # Bashkortostan
    'RUS-17': 4070000,   # Tatarstan
    'RUS-18': 1461000,   # Udmurtia
    'RUS-19':  453000,   # Mari El
    'RUS-20':  818000,   # Mordovia
    'RUS-21': 1224000,   # Chuvashia
    'RUS-22': 1290000,   # Nizhny Novgorod (partial)
    'RUS-23': 3201000,   # Nizhny Novgorod
    'RUS-24': 1236000,   # Ulyanovsk
    'RUS-25': 1630000,   # Penza
    'RUS-26':  652000,   # Kirov
    'RUS-27': 3077000,   # Kirov Oblast
    'RUS-28': 7004000,   # Sverdlovsk (Yekaterinburg)
    'RUS-29': 2177000,   # Chelyabinsk (partial)
    'RUS-30': 3456000,   # Chelyabinsk
    'RUS-31': 2155000,   # Kurgan
    'RUS-32': 3386000,   # Tyumen (inc. Yugra, YNAO)
    'RUS-33':  536000,   # Kurgan Oblast
    'RUS-34':  500000,   # Yamal-Nenets AO
    'RUS-35': 1653000,   # Yugra (Khanty-Mansiysk)
    'RUS-36': 2165000,   # Omsk
    'RUS-37': 2835000,   # Novosibirsk
    'RUS-38': 2876000,   # Kemerovo (Kuzbass)
    'RUS-39': 2174000,   # Altai Krai
    'RUS-40':  213000,   # Altai Republic
    'RUS-41': 1068000,   # Krasnoyarsk (partial)
    'RUS-42': 2835000,   # Krasnoyarsk Krai
    'RUS-43':  274000,   # Tuva (Tyva)
    'RUS-44':  276000,   # Buryatia (partial)
    'RUS-45':  985000,   # Buryatia
    'RUS-46':  466000,   # Trans-Baikal (Zabaykalsky)
    'RUS-47':  571000,   # Irkutsk (partial)
    'RUS-48': 2382000,   # Irkutsk Oblast
    'RUS-49':  154000,   # Nenets AO
    'RUS-50':  625000,   # Komi Republic
    'RUS-51':  807000,   # Arkhangelsk
    'RUS-52':  177000,   # Murmansk
    'RUS-53':  696000,   # Vologda
    'RUS-54':  630000,   # Novgorod
    'RUS-55':  673000,   # Pskov
    'RUS-56': 5384000,   # Leningrad Oblast + St. Petersburg area
    'RUS-57': 5381000,   # St. Petersburg
    'RUS-58': 1404000,   # Karelia
    'RUS-59': 1070000,   # Tver
    'RUS-60': 1025000,   # Yaroslavl
    'RUS-61': 1203000,   # Ivanovo
    'RUS-62':  630000,   # Kostroma
    'RUS-63': 1291000,   # Vladimir
    'RUS-64':  819000,   # Ryazan
    'RUS-65': 1003000,   # Tula
    'RUS-66': 1013000,   # Bryansk
    'RUS-67': 1163000,   # Kaluga
    'RUS-68': 1004000,   # Smolensk
    'RUS-69': 2372000,   # Oryol (Orel)
    'RUS-70':12500000,   # Moscow (city)
    'RUS-71': 8524000,   # Moscow Oblast
    'RUS-72':  974000,   # Lipetsk
    'RUS-73': 1028000,   # Tambov
    'RUS-74': 1093000,   # Voronezh (partial)
    'RUS-75': 2333000,   # Voronezh Oblast
    'RUS-76': 1129000,   # Belgorod
    'RUS-77': 1095000,   # Kursk
    'RUS-78':  542000,   # Krasnodar partial
    'RUS-79': 5810000,   # Krasnodar Krai
    'RUS-80':  998000,   # Rostov (partial)
    'RUS-81': 4224000,   # Rostov Oblast
    'RUS-82':  518000,   # North Ossetia (Alania)
    'RUS-83':  290000,   # Kabardino-Balkaria
    'RUS-84':  427000,   # Sakha (Yakutia)
    'RUS-85':  558000,   # Amur Oblast

    # ── MEXICO (2020 census) ───────────────────────────────────────────────────
    # RUS-0 mapping in game may not align perfectly; Mexico is similar.
    # Use area-weighted for the ~33 Mexican states we don't have exact IDs for.
    # Override what we can identify by name from the province list:
    'MEX-1':  3769020,   # Baja California
    'MEX-2':   798447,   # Baja California Sur
    'MEX-3':  3146771,   # Coahuila
    'MEX-4':  3741869,   # Chihuahua
    'MEX-5': 16992418,   # Estado de México
    'MEX-6':   731391,   # Colima
    'MEX-7':  5543828,   # Chiapas
    'MEX-8':  8348151,   # Jalisco
    'MEX-9':  9209944,   # Ciudad de México (CDMX)
    'MEX-10': 1235456,   # Aguascalientes
    'MEX-11': 1235456,   # Nayarit
    'MEX-12': 3026943,   # Sinaloa
    'MEX-13': 2929765,   # Sonora
    'MEX-14': 6166934,   # Guanajuato
    'MEX-15': 2368467,   # Querétaro
    'MEX-16': 4748846,   # Michoacán
    'MEX-17': 3657009,   # Guerrero
    'MEX-18': 8062579,   # Veracruz
    'MEX-19': 1622138,   # Zacatecas
    'MEX-20': 1832650,   # Durango
    'MEX-21': 3082841,   # Hidalgo
    'MEX-22': 6583278,   # Puebla
    'MEX-23': 5784442,   # Nuevo León
    'MEX-24': 3527735,   # Tamaulipas
    'MEX-25': 2822255,   # San Luis Potosí
    'MEX-26': 4132148,   # Oaxaca
    'MEX-27': 1342977,   # Tlaxcala
    'MEX-28': 1971520,   # Morelos
    'MEX-29': 2402598,   # Tabasco
    'MEX-30': 2320898,   # Yucatán
    'MEX-31': 1857985,   # Quintana Roo
    'MEX-32': 928363,    # Campeche

    # ── ETHIOPIA (2022 estimate) ───────────────────────────────────────────────
    'ETH-0':  22117000,  'ETH-1':   7070427,  'ETH-2':   1812977,
    'ETH-3':  23482827,  'ETH-4':    523000,  'ETH-5':    764000,
    'ETH-6':  36713000,  'ETH-7':   5765000,  'ETH-8':   7200000,
    'ETH-9':    592000,  'ETH-10':   237000,

    # ── BANGLADESH (2022 census) ───────────────────────────────────────────────
    'BGD-0': 36054418,  'BGD-1': 15687759,  'BGD-2':  8325666,
    'BGD-3': 28423019,  'BGD-4':  9910219,  'BGD-5': 18484858,  'BGD-6': 15665000,

    # ── TURKEY (2024 ADNKS / TUIK) ────────────────────────────────────────────
    'TUR-0': 1165943, 'TUR-1': 4493242, 'TUR-2': 1276096, 'TUR-3': 568966,
    'TUR-4': 421247, 'TUR-5': 379031, 'TUR-6': 1187162, 'TUR-7': 228495,
    'TUR-8': 3238618, 'TUR-9': 15701602, 'TUR-10': 2130006, 'TUR-11': 1110735,
    'TUR-12': 326409, 'TUR-13': 921630, 'TUR-14': 381991, 'TUR-15': 2722103,
    'TUR-16': 750193, 'TUR-17': 275826, 'TUR-18': 1061371, 'TUR-19': 446409,
    'TUR-20': 571078, 'TUR-21': 1475353, 'TUR-22': 1081867, 'TUR-23': 611037,
    'TUR-24': 603941, 'TUR-25': 1134105, 'TUR-26': 750491, 'TUR-27': 1954279,
    'TUR-28': 244546, 'TUR-29': 1452458, 'TUR-30': 317952, 'TUR-31': 1562185,
    'TUR-32': 342378, 'TUR-33': 521335, 'TUR-34': 455922, 'TUR-35': 770711,
    'TUR-36': 226957, 'TUR-37': 637007, 'TUR-38': 1382376, 'TUR-39': 612674,
    'TUR-40': 169280, 'TUR-41': 745005, 'TUR-42': 241239, 'TUR-43': 346977,
    'TUR-44': 822270, 'TUR-45': 499801, 'TUR-46': 283276, 'TUR-47': 1833684,
    'TUR-48': 392301, 'TUR-49': 359808, 'TUR-50': 5864049, 'TUR-51': 199981,
    'TUR-52': 586802, 'TUR-53': 2330024, 'TUR-54': 262791, 'TUR-55': 375310,
    'TUR-56': 2193363, 'TUR-57': 2237745, 'TUR-58': 2280484, 'TUR-59': 283053,
    'TUR-60': 372708, 'TUR-61': 439474, 'TUR-62': 413161, 'TUR-63': 142617,
    'TUR-64': 83676, 'TUR-65': 272300, 'TUR-66': 895911, 'TUR-67': 654528,
    'TUR-68': 336453, 'TUR-69': 570826, 'TUR-70': 86612, 'TUR-71': 282191,
    'TUR-72': 1118087, 'TUR-73': 91354, 'TUR-74': 206857, 'TUR-75': 156739,
    'TUR-76': 561061, 'TUR-77': 307882, 'TUR-78': 412344, 'TUR-79': 250478,
    'TUR-80': 206715,

    # ── IRAN (2021 census) ─────────────────────────────────────────────────────
    'IRN-0':   713052,  'IRN-1':  1163400,  'IRN-2':  5172000,  'IRN-3':  4851000,
    'IRN-4':  1900000,  'IRN-5':  2530000,  'IRN-6':   857700,  'IRN-7':  3258000,
    'IRN-8':   673900,  'IRN-9':   791000,  'IRN-10': 1319000,  'IRN-11': 4711000,
    'IRN-12': 1600000,  'IRN-13': 2219000,  'IRN-14': 1300000,  'IRN-15': 1402000,
    'IRN-16':14000000,  'IRN-17': 1500000,  'IRN-18': 1789000,  'IRN-19': 3309000,
    'IRN-20': 3910000,  'IRN-21': 1270000,  'IRN-22':  957000,  'IRN-23': 2163000,
    'IRN-24':  580000,  'IRN-25': 1303000,  'IRN-26': 2775000,  'IRN-27':  894000,
    'IRN-28':  953000,  'IRN-29': 2250000,  'IRN-30': 3249000,

    # ── EGYPT (2023 estimate) ──────────────────────────────────────────────────
    'EGY-0':   770000,  'EGY-1':  3700000,  'EGY-2':  9900000,  'EGY-3':  7000000,
    'EGY-4':   750000,  'EGY-5':  1200000,  'EGY-6':  5500000,  'EGY-7':  4600000,
    'EGY-8':  6200000,  'EGY-9':   466000,  'EGY-10': 4100000,  'EGY-11': 5600000,
    'EGY-12': 3800000,  'EGY-13': 3700000,  'EGY-14': 4400000,  'EGY-15': 5200000,
    'EGY-16': 4900000,  'EGY-17':  330000,  'EGY-18': 1600000,  'EGY-19': 1300000,
    'EGY-20':  600000,

    # ── GERMANY (2022 census) ──────────────────────────────────────────────────
    'DEU-0': 17925000,  'DEU-1': 11280000,  'DEU-2':  6392000,  'DEU-3':   683000,
    'DEU-4':  8003000,  'DEU-5': 13176000,  'DEU-6':  2140000,  'DEU-7':  2150000,
    'DEU-8':  4084000,  'DEU-9':  2648000,  'DEU-10': 1609000,  'DEU-11':  993000,
    'DEU-12': 2922000,  'DEU-13': 3677000,  'DEU-14': 4106000,  'DEU-15': 1007000,

    # ── SOUTH AFRICA (2022 census) ─────────────────────────────────────────────
    'ZAF-0':  1292786,  'ZAF-1':  7287671,  'ZAF-2':  4072848,  'ZAF-3':  2928903,
    'ZAF-4': 15810388,  'ZAF-5': 11289086,  'ZAF-6': 7400000,   'ZAF-7':  5716319,
    'ZAF-8':  4350000,

    # ── KENYA (2019 census) ────────────────────────────────────────────────────
    'KEN-0':  3325000,  'KEN-1':  4321000,  'KEN-2':  4397000,  'KEN-3':  5442000,
    'KEN-4':  6109000,  'KEN-5':  4500000,  'KEN-6': 10006000,  'KEN-7':  4334000,

    # ── ARGENTINA (2022 census) ────────────────────────────────────────────────
    'ARG-0':   374000,  'ARG-1':   173000,  'ARG-2':   781000,  'ARG-3':   618000,
    'ARG-4':  2014000,  'ARG-5':   549000,  'ARG-6':   501000,  'ARG-7':   664000,
    'ARG-8':   716000,  'ARG-9':   397000,  'ARG-10':  415000,  'ARG-11': 1000000,
    'ARG-12':  605000,  'ARG-13': 1204000,  'ARG-14': 1424000,  'ARG-15': 1694000,
    'ARG-16':17268000,  'ARG-17': 3076000,  'ARG-18': 3794000,  'ARG-19': 1358000,
    'ARG-20': 1120000,  'ARG-21': 1273000,  'ARG-22': 3545000,  'ARG-23': 1200000,

    # ── UKRAINE (2022 pre-war estimate) ───────────────────────────────────────
    'UKR-0':  1059000,  'UKR-1':   979000,  'UKR-2':  1158000,  'UKR-3':   901000,
    'UKR-4':  1383000,  'UKR-5':  1260000,  'UKR-6':  2516000,  'UKR-7':  1218000,
    'UKR-8':  1061000,  'UKR-9':  1440000,  'UKR-10': 1249000,  'UKR-11': 1625000,
    'UKR-12': 1043000,  'UKR-13': 1449000,  'UKR-14': 2631000,  'UKR-15': 3800000,
    'UKR-16': 1677000,  'UKR-17': 1116000,  'UKR-18': 3200000,  'UKR-19': 2800000,
    'UKR-20': 3375000,  'UKR-21': 2100000,  'UKR-22': 1752000,  'UKR-23': 1079000,
    'UKR-24': 2380000,

    # ── SAUDI ARABIA (2022 census) ─────────────────────────────────────────────
    'SAU-0':   608000,  'SAU-1':  8217000,  'SAU-2':  4810000,  'SAU-3':  2132000,
    'SAU-4':  1431000,  'SAU-5':  4390000,  'SAU-6':  2258000,  'SAU-7':  1038000,
    'SAU-8':   541000,  'SAU-9':   586000,  'SAU-10':  614000,  'SAU-11': 1437000,
    'SAU-12':  600000,

    # ── IRAQ (2022 estimate) ────────────────────────────────────────────────────
    'IRQ-0':  1200000,  'IRQ-1':  2118000,  'IRQ-2':  1932000,  'IRQ-3':  4201000,
    'IRQ-4':  1600000,  'IRQ-5':  1600000,  'IRQ-6':  2032000,  'IRQ-7':  1540000,
    'IRQ-8':  8765000,  'IRQ-9':  1200000,  'IRQ-10': 2000000,  'IRQ-11': 1220000,
    'IRQ-12':  950000,  'IRQ-13': 1600000,  'IRQ-14': 1700000,  'IRQ-15':  800000,
    'IRQ-16': 1660000,  'IRQ-17': 2100000,

    # ── POLAND (2021 census) ────────────────────────────────────────────────────
    'POL-0':  2492000,  'POL-1':  2356000,  'POL-2':  2956000,  'POL-3':  1723000,
    'POL-4':  1021000,  'POL-5':  5567000,  'POL-6':  2454000,  'POL-7':  4570000,
    'POL-8':  1300000,  'POL-9':  1600000,  'POL-10': 3565000,  'POL-11': 2127000,
    'POL-12': 1210000,  'POL-13': 2070000,  'POL-14': 1228000,  'POL-15': 3475000,

    # ── GHANA (2021 census) ────────────────────────────────────────────────────
    'GHA-0':  3389000,  'GHA-1':  1210000,  'GHA-2':   702000,  'GHA-3':  5741000,
    'GHA-4':  3200000,  'GHA-5':  3363000,  'GHA-6':  5371000,  'GHA-7':  2380000,
    'GHA-8':  2369000,  'GHA-9':  2460000,

    # ── PERU (2017 census) ─────────────────────────────────────────────────────
    'PER-0':  1129854,  'PER-1':  1310785,  'PER-2':  2047954,  'PER-3':   244187,
    'PER-4':   522444,  'PER-5':  1341000,  'PER-6':  1215000,  'PER-7':   491459,
    'PER-8':   354952,  'PER-9':  1784551,  'PER-10':  740000,  'PER-11': 9485405,
    'PER-12':  879000,  'PER-13': 2017000,  'PER-14':  693000,  'PER-15': 1370000,
    'PER-16':  416000,  'PER-17':  391000,  'PER-18': 1067000,  'PER-19': 1197000,
    'PER-20':  774000,  'PER-21':  507000,  'PER-22':  839000,  'PER-23':  990000,
    'PER-24': 1073000,  'PER-25':  447000,

    # ── AUSTRALIA (ABS estimated resident population, 30 June 2024) ───────────
    # The map contains Australia's six states and two mainland territories,
    # plus three small external/island records. Keep each record distinct
    # instead of assigning the same national fallback to every province.
    'AUS-0':     1000,  # Macquarie Island
    'AUS-1':     1000,  # Jervis Bay Territory
    'AUS-2':   255000,  # Northern Territory
    'AUS-3':  2965000,  # Western Australia
    'AUS-4':   474000,  # Australian Capital Territory
    'AUS-5':  8484000,  # New South Wales
    'AUS-6':  1878000,  # South Australia
    'AUS-7':  6981000,  # Victoria
    'AUS-8':  5586000,  # Queensland
    'AUS-9':     1000,  # Lord Howe Island
    'AUS-10':  575000,  # Tasmania
}

# Corrections for legacy seed rows whose numeric province IDs were mapped to
# the wrong names in the source table.  Keep these explicit and name-reviewed:
# an automatic density filter can remove an obvious outlier, but it cannot tell
# whether a large city belongs to the province next to it.
#
# Values are approximate recent census/official estimates.  They are used as
# relative seeds and are reconciled to the current country total below.
PROVINCE_POP_CORRECTIONS = {
    # Argentina — 2022 census
    'ARG-0': 337000, 'ARG-1': 190000, 'ARG-2': 818000, 'ARG-3': 603000,
    'ARG-4': 2010000, 'ARG-5': 726000, 'ARG-6': 17570000, 'ARG-7': 361000,
    'ARG-8': 750000, 'ARG-9': 432000, 'ARG-10': 3980000, 'ARG-11': 429000,
    'ARG-12': 811000, 'ARG-13': 384000, 'ARG-14': 1440000, 'ARG-15': 1060000,
    'ARG-16': 1730000, 'ARG-17': 1140000, 'ARG-18': 606000, 'ARG-19': 1210000,
    'ARG-20': 1430000, 'ARG-21': 3560000, 'ARG-22': 1280000, 'ARG-23': 3120000,

    # Brazil — 2022 census
    'BRA-0': 7056000, 'BRA-1': 44420000, 'BRA-2': 9050000, 'BRA-3': 830000,
    'BRA-4': 3940000, 'BRA-5': 6780000, 'BRA-6': 8120000, 'BRA-7': 1580000,
    'BRA-8': 1510000, 'BRA-9': 2820000, 'BRA-10': 2760000, 'BRA-11': 20540000,
    'BRA-12': 3660000, 'BRA-13': 10880000, 'BRA-14': 11440000, 'BRA-15': 7610000,
    'BRA-16': 8790000, 'BRA-17': 3270000, 'BRA-18': 3130000, 'BRA-19': 14140000,
    'BRA-20': 3830000, 'BRA-21': 3970000, 'BRA-22': 16050000, 'BRA-23': 3300000,
    'BRA-24': 2210000, 'BRA-25': 636000, 'BRA-26': 733000,

    # Ethiopia — current regional boundaries are not identical to the legacy
    # map, so these preserve the broad regional concentration without the old
    # Oromiya/Benishangul ID swap.
    'ETH-0': 24000000, 'ETH-1': 6000000, 'ETH-2': 2200000, 'ETH-3': 20000000,
    'ETH-4': 500000, 'ETH-5': 44000000, 'ETH-6': 1300000, 'ETH-7': 6000000,
    'ETH-8': 8000000, 'ETH-9': 600000, 'ETH-10': 300000,

    # Pakistan — 2023 census / official estimates; FATA remains a separate
    # game province although it was administratively merged into Khyber
    # Pakhtunkhwa.
    'PAK-0': 12300000, 'PAK-1': 4050000, 'PAK-2': 2360000, 'PAK-3': 1700000,
    'PAK-4': 5000000, 'PAK-5': 127700000, 'PAK-6': 55700000, 'PAK-7': 40900000,

    # Peru — 2017 census with recent scaling; Ancash was accidentally given
    # the population of a much larger region in the previous seed block.
    'PER-0': 1130000, 'PER-1': 1300000, 'PER-2': 2050000, 'PER-3': 245000,
    'PER-4': 530000, 'PER-5': 1500000, 'PER-6': 1400000, 'PER-7': 170000,
    'PER-8': 1200000, 'PER-9': 185000, 'PER-10': 380000, 'PER-11': 1200000,
    'PER-12': 1400000, 'PER-13': 760000, 'PER-14': 2100000, 'PER-15': 270000,
    'PER-16': 900000, 'PER-17': 500000, 'PER-18': 380000, 'PER-19': 1100000,
    'PER-20': 620000, 'PER-21': 1100000, 'PER-22': 370000, 'PER-23': 1000000,
    'PER-24': 1400000, 'PER-25': 1000000,

    # Saudi Arabia — 2022 census
    'SAU-0': 600000, 'SAU-1': 8600000, 'SAU-2': 5100000, 'SAU-3': 2100000,
    'SAU-4': 1100000, 'SAU-5': 750000, 'SAU-6': 900000, 'SAU-7': 400000,
    'SAU-8': 600000, 'SAU-9': 340000, 'SAU-10': 2000000, 'SAU-11': 1400000,
    'SAU-12': 9000000,

    # South Africa — 2022 census
    'ZAF-0': 1360000, 'ZAF-1': 7430000, 'ZAF-2': 3800000, 'ZAF-3': 2960000,
    'ZAF-4': 15100000, 'ZAF-5': 5000000, 'ZAF-6': 6570000, 'ZAF-7': 12400000,
    'ZAF-8': 7230000,

    # Other previously audited ID/name mismatches
    'DEU-5': 2100000, 'DEU-10': 13400000, 'DEU-11': 3700000,
    'IRN-7': 14000000, 'IRN-16': 1400000, 'IRN-21': 3900000,
    'IRN-30': 3200000, 'KEN-2': 4400000, 'KEN-5': 12700000, 'KEN-6': 3300000,
    'IRQ-7': 9000000, 'IRQ-8': 3300000, 'POL-9': 5500000,
    'RUS-16': 900000, 'RUS-27': 1100000, 'RUS-30': 700000, 'RUS-32': 1900000,

    # Mexico — 2020 census.  The old block used the state values from a
    # different ordering (for example it put Estado de México on Durango).
    'MEX-1': 3770000, 'MEX-2': 800000, 'MEX-3': 3150000, 'MEX-4': 3740000,
    'MEX-5': 1830000, 'MEX-6': 3000000, 'MEX-7': 3020000, 'MEX-8': 1670000,
    'MEX-9': 5780000, 'MEX-10': 2820000, 'MEX-11': 3530000, 'MEX-12': 1430000,
    'MEX-13': 730000, 'MEX-14': 8350000, 'MEX-15': 4750000, 'MEX-16': 1240000,
    'MEX-17': 930000, 'MEX-18': 4130000, 'MEX-19': 6580000, 'MEX-20': 2400000,
    'MEX-21': 1340000, 'MEX-22': 9200000, 'MEX-23': 6170000, 'MEX-24': 3540000,
    'MEX-25': 3080000, 'MEX-26': 16990000, 'MEX-27': 1970000, 'MEX-28': 2370000,
    'MEX-29': 8060000, 'MEX-30': 5540000, 'MEX-31': 1860000, 'MEX-32': 2320000,

    # Egypt — represented governorates only.  The source map has gaps in the
    # legacy numbering, so this is keyed to the actual province names/IDs.
    'EGY-1': 1500000, 'EGY-2': 4800000, 'EGY-3': 10300000, 'EGY-5': 8000000,
    'EGY-6': 800000, 'EGY-7': 7000000, 'EGY-10': 500000, 'EGY-11': 6700000,
    'EGY-12': 4000000, 'EGY-14': 9500000, 'EGY-15': 6300000, 'EGY-17': 3800000,
    'EGY-18': 1700000, 'EGY-19': 5000000, 'EGY-20': 300000, 'EGY-21': 3500000,
    'EGY-22': 5700000, 'EGY-23': 400000, 'EGY-24': 100000, 'EGY-25': 500000,
    'EGY-26': 1400000,

    # Peru's map contains separate Lima and Callao records.
    'PER-0': 1200000, 'PER-21': 1100000, 'PER-25': 10100000,

    # Russia — repair the most consequential city/oblast shifts in the legacy
    # 86-record block; the remaining records retain the existing census seeds.
    'RUS-14': 5600000, 'RUS-28': 8600000, 'RUS-29': 13200000,
    'RUS-56': 3150000, 'RUS-70': 2400000, 'RUS-71': 2800000,
    'RUS-79': 1300000, 'RUS-85': 550000,
}

# ── Algorithm ──────────────────────────────────────────────────────────────────
# For each country:
#   1. Collect seed values (hard-coded or area-weighted for unknowns)
#   2. Scale ALL province values so their sum == country_total
result = {}

for iso3, prov_ids in by_country.items():
    country_total = country_pops.get(iso3, 0)
    if not prov_ids:
        continue
    if country_total == 0:
        for pid in prov_ids:
            result[pid] = 0
        continue

    # Step 1: assign seeds
    seeds = {}
    for pid in prov_ids:
        if pid in population_overrides:
            seeds[pid] = population_overrides[pid]
        elif pid in PROVINCE_POP_CORRECTIONS:
            seeds[pid] = PROVINCE_POP_CORRECTIONS[pid]
        elif pid in PROVINCE_POPS:
            seeds[pid] = PROVINCE_POPS[pid]
        else:
            # Area values are normalized fractions and are intentionally below
            # 1 for almost every province. Do not clamp them to 1 here: doing
            # so silently turns every unseeded country into an equal split.
            # A sub-linear exponent avoids making a very large empty polygon
            # absorb the whole country while retaining geographic differences.
            seeds[pid] = max(1e-12, areas.get(pid, 0)) ** 0.65

    # For countries without any reviewed province seeds, give the designated
    # capital a modest urban concentration. This is deliberately additive, not
    # a hard-coded percentage, so small islands and microstates remain stable.
    if not any(pid in population_overrides or pid in PROVINCE_POP_CORRECTIONS
               or pid in PROVINCE_POPS for pid in prov_ids):
        capital_path = os.path.join(BASE, 'capital-provinces.json')
        if 'capital_provinces' not in globals():
            capital_provinces = json.load(open(capital_path, encoding='utf-8'))
        capital_pid = capital_provinces.get(iso3)
        if capital_pid in seeds:
            seeds[capital_pid] += sum(seeds.values()) * 0.35

    seed_total = sum(seeds.values())
    if seed_total == 0:
        seed_total = len(prov_ids)
        seeds = {pid: 1 for pid in prov_ids}

    # Step 2: scale to country_total. Reconcile rounding so the sum of every
    # province is exactly the country total, including countries with explicit
    # province overrides.
    scaled_values = {}
    for pid in prov_ids:
        scaled = round(seeds[pid] * country_total / seed_total)
        scaled_values[pid] = max(0, scaled)

    delta = country_total - sum(scaled_values.values())
    ordered = sorted(prov_ids, key=lambda pid: (seeds[pid], pid), reverse=True)
    if delta > 0:
        scaled_values[ordered[0]] += delta
    elif delta < 0:
        remaining = -delta
        for pid in ordered:
            take = min(scaled_values[pid], remaining)
            scaled_values[pid] -= take
            remaining -= take
            if remaining == 0:
                break
        if remaining:
            raise RuntimeError(f"Could not reconcile population total for {iso3}")

    result.update(scaled_values)

# Verify
print("=== Population check (country total vs sum of provinces) ===")
for iso3 in ['CHN','IND','USA','IDN','PAK','BRA','NGA','TUR','DEU','RUS','EGY','ETH','IRN','IRQ','SAU','POL','GHA']:
    pids = by_country.get(iso3, [])
    calc = sum(result.get(pid, 0) for pid in pids)
    real = country_pops.get(iso3, 0)
    ratio = calc/real if real else 0
    print(f"  {iso3}: real={real:>14,}  calc={calc:>14,}  ratio={ratio:.3f}")

print(f"\nTotal provinces: {len(result)}")
all_mismatches = []
for iso3, pids in by_country.items():
    calculated = sum(result.get(pid, 0) for pid in pids)
    expected = country_pops.get(iso3, 0)
    if calculated != expected:
        all_mismatches.append((iso3, expected, calculated))
if all_mismatches:
    raise RuntimeError(f"Country population mismatches: {all_mismatches[:10]}")
print("All province totals reconcile exactly to country totals.")

out_path = os.path.join(BASE, 'province-populations.json')
with open(out_path, 'w', encoding='utf-8') as f:
    json.dump(result, f, ensure_ascii=False)
print(f"Saved → {out_path}")
