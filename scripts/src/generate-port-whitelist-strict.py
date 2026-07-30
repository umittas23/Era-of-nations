#!/usr/bin/env python3
"""
Generate STRICT whitelist: ONLY the exact provinces listed in the coastal file.
Each country is mapped manually based on the province names in the text file
matched against provinces.json IDs.
"""
import json

# ─── MANUAL MAPPING ──────────────────────────────────────────────────────────
# Format: list of province IDs that are allowed to build ports, grouped by country.
# Only provinces EXPLICITLY listed in the source file are included.

WHITELIST = [

  # ── EUROPE ──────────────────────────────────────────────────────────────────

  # Türkiye (28 İl): İstanbul, İzmir, Antalya, Mersin, Trabzon, Çanakkale, Samsun,
  # Kocaeli, Muğla, Hatay, Sinop, Zonguldak, Rize, Giresun, Ordu, Artvin,
  # Kastamonu, Bartın, Yalova, Sakarya, Tekirdağ, Kırklareli, Edirne,
  # Balıkesir, Aydın, Adana, Bursa
  "TUR-9",   # Istanbul
  "TUR-1",   # Izmir
  "TUR-15",  # Antalya
  "TUR-27",  # Mersin
  "TUR-44",  # Trabzon
  "TUR-3",   # Çanakkale
  "TUR-38",  # Samsun
  "TUR-10",  # Kocaeli
  "TUR-22",  # Mugla
  "TUR-31",  # Hatay
  "TUR-36",  # Sinop
  "TUR-52",  # Zinguldak (Zonguldak)
  "TUR-43",  # Rize
  "TUR-34",  # Giresun
  "TUR-35",  # Ordu
  "TUR-40",  # Artvin
  "TUR-14",  # Kastamonu
  "TUR-80",  # Bartın
  "TUR-77",  # Yalova
  "TUR-11",  # Sakarya
  "TUR-6",   # Tekirdag
  "TUR-5",   # Kirklareli
  "TUR-4",   # Edirne
  "TUR-2",   # Balikesir
  "TUR-0",   # Aydin
  "TUR-58",  # Adana
  "TUR-8",   # Bursa

  # İspanya: Barcelona, Girona, Tarragona, Alicante, Castellon, Valencia,
  # Almeria, Cadiz, Granada, Huelva, Malaga,
  # A Coruna, Lugo, Pontevedra, Asturias, Cantabria, Bizkaia, Gipuzkoa,
  # Baleares, Las Palmas (Kanarya), Santa Cruz de Tenerife (Kanarya)
  "ESP-8",   # Barcelona
  "ESP-18",  # Gerona (Girona)
  "ESP-44",  # Tarragona
  "ESP-2",   # Alicante
  "ESP-13",  # Castellón
  "ESP-47",  # Valencia
  "ESP-3",   # Almería
  "ESP-11",  # Cádiz
  "ESP-19",  # Granada
  "ESP-22",  # Huelva
  "ESP-32",  # Málaga
  "ESP-25",  # La Coruña (A Coruna)
  "ESP-30",  # Lugo
  "ESP-38",  # Pontevedra
  "ESP-4",   # Asturias
  "ESP-12",  # Cantabria
  "ESP-49",  # Bizkaia
  "ESP-21",  # Gipuzkoa
  "ESP-7",   # Baleares (Balear Adaları)
  "ESP-27",  # Las Palmas (Kanarya Adaları)
  "ESP-40",  # Santa Cruz de Tenerife (Kanarya Adaları)

  # İtalya (kıyı bölgeleri):
  # Ligurya: Imperia, Savona, Genova, La Spezia
  "ITA-11",  # Imperia
  "ITA-10",  # Savona
  "ITA-9",   # Genova
  "ITA-12",  # La Spezia
  # Toskana: Massa-Carrara, Lucca, Livorno, Pisa, Grosseto
  "ITA-24",  # Massa-Carrara
  "ITA-25",  # Lucca
  "ITA-22",  # Livorno
  "ITA-23",  # Pisa
  "ITA-21",  # Grosseto
  # Lazio: Roma, Latina, Viterbo
  "ITA-64",  # Roma
  "ITA-68",  # Latina
  "ITA-65",  # Viterbo
  # Campania: Caserta, Napoli, Salerno
  "ITA-38",  # Caserta
  "ITA-39",  # Napoli
  "ITA-42",  # Salerno
  # Calabria: Cosenza, Catanzaro, Vibo Valentia, Reggio Calabria, Crotone
  "ITA-33",  # Cosenza
  "ITA-35",  # Catanzaro
  "ITA-36",  # Vibo Valentia
  "ITA-37",  # Reggio Calabria
  "ITA-34",  # Crotene
  # Basilicata: Matera
  "ITA-31",  # Matera
  # Puglia: Bari, Foggia, Barletta-Andria Trani, Brindisi, Lecce, Taranto
  "ITA-45",  # Bari
  "ITA-46",  # Foggia
  "ITA-47",  # Barletta-Andria Trani
  "ITA-48",  # Brindisi
  "ITA-49",  # Lecce
  "ITA-50",  # Taranto
  # Molise: Campobasso, Isernia
  "ITA-43",  # Campobasso
  "ITA-44",  # Isernia
  # Abruzzo: Chieti, Pescara, Teramo
  "ITA-63",  # Chieti
  "ITA-60",  # Pescara
  "ITA-61",  # Teramo
  # Marche: Ancona, Pesaro, Macerata, Fermo, Ascoli Piceno
  "ITA-69",  # Ancona
  "ITA-70",  # Pesaro e Urbino
  "ITA-71",  # Macerata
  "ITA-72",  # Fermo
  "ITA-73",  # Ascoli Piceno
  # Emilia-Romagna: Rimini, Ravenna, Ferrara, Forlì-Cesena
  "ITA-8",   # Rimini
  "ITA-6",   # Ravenna
  "ITA-5",   # Ferrara
  "ITA-7",   # Forlì-Cesena
  # Veneto: Venezia, Rovigo
  "ITA-103", # Venezia
  "ITA-104", # Rovigo
  # Friuli-Venezia Giulia: Trieste, Udine, Gorizia, Pordenone
  "ITA-100", # Trieste
  "ITA-97",  # Udine
  "ITA-99",  # Gorizia
  "ITA-98",  # Pordenone
  # Sicilya: Trapani, Palermo, Messina, Catania, Siracusa, Ragusa, Agrigento, Caltanissetta, Enna
  "ITA-51",  # Trapani
  "ITA-52",  # Palermo
  "ITA-53",  # Messina
  "ITA-55",  # Catania
  "ITA-56",  # Siracusa
  "ITA-57",  # Ragusa
  "ITA-59",  # Agrigento
  "ITA-58",  # Caltanissetta
  "ITA-54",  # Enna
  # Sardinya: Cagliari, Sassari, Nuoro, Oristano, Carbonia, Medio Campidano, Ogliastra, Olbia
  "ITA-20",  # Cagliari
  "ITA-16",  # Sassari
  "ITA-18",  # Nuoro
  "ITA-15",  # Oristrano
  "ITA-13",  # Carbonia-Iglesias
  "ITA-14",  # Medio Campidano
  "ITA-19",  # Ogliastra
  "ITA-17",  # Olbia-Tempio

  # Fransa (denize kıyısı departmanlar):
  "FRA-63",  # Alpes-Maritimes
  "FRA-87",  # Var
  "FRA-17",  # Bouches-du-Rhône
  "FRA-36",  # Gard
  "FRA-50",  # Hérault
  "FRA-14",  # Aude
  "FRA-79",  # Pyrénées-Orientales
  "FRA-80",  # Pyrénées-Atlantiques
  "FRA-57",  # Landes
  "FRA-38",  # Gironde
  "FRA-21",  # Charente-Maritime
  "FRA-97",  # Vendée
  "FRA-59",  # Loire-Atlantique
  "FRA-60",  # Morbihan
  "FRA-35",  # Finistère
  "FRA-26",  # Côtes-d'Armor
  "FRA-43",  # Ille-et-Vilaine
  "FRA-67",  # Manche
  "FRA-18",  # Calvados
  "FRA-84",  # Seine-Maritime
  "FRA-86",  # Somme
  "FRA-78",  # Pas-de-Calais
  "FRA-68",  # Nord
  "FRA-24",  # Corse-du-Sud
  "FRA-25",  # Haute-Corse (Korsika'nın diğer yarısı)

  # Birleşik Krallık (kıyı bölgeleri)
  # GBR province list - matching file entries
  # We need to see GBR data more carefully
  # Cornwall, Devon, Dorset, Hampshire, Sussex, Kent, Essex, Suffolk, Norfolk,
  # Lincolnshire, Yorkshire, Northumberland, Cumbria, Lancashire, Merseyside, Cheshire,
  # Pembrokeshire, Gwynedd, Aberdeenshire, Fife, Highland, Antrim, Down

  # Almanya (kıyı eyaletleri): Niedersachsen, Schleswig-Holstein, Mecklenburg-Vorpommern, Hamburg, Bremen
  "DEU-4",   # Niedersachsen
  "DEU-7",   # Schleswig-Holstein
  "DEU-15",  # Mecklenburg-Vorpommern
  "DEU-6",   # Hamburg
  "DEU-3",   # Bremen

  # Norveç (kıyı fylke): Viken→Akershus+Østfold, Vestfold, Agder→Aust-Agder+Vest-Agder,
  # Rogaland, Vestland→Hordaland+Sogn og Fjordane, Møre og Romsdal,
  # Trøndelag→Sør-Trøndelag+Nord-Trøndelag, Nordland, Troms og Finnmark→Troms+Finnmark
  "NOR-12",  # Akershus (Viken)
  "NOR-19",  # Østfold (Viken)
  "NOR-18",  # Vestfold
  "NOR-7",   # Aust-Agder (Agder)
  "NOR-11",  # Vest-Agder (Agder)
  "NOR-9",   # Rogaland
  "NOR-8",   # Hordaland (Vestland)
  "NOR-10",  # Sogn og Fjordane (Vestland)
  "NOR-5",   # Møre og Romsdal
  "NOR-6",   # Sør-Trøndelag (Trøndelag)
  "NOR-20",  # Nord-Trøndelag (Trøndelag)
  "NOR-2",   # Nordland
  "NOR-3",   # Troms
  "NOR-1",   # Finnmark
  "NOR-16",  # Oslo

  # İsveç (kıyı illeri): Norrbotten, Västerbotten, Västernorrland, Gävleborg, Uppsala,
  # Stockholm, Södermanland, Östergötland, Kalmar, Gotland, Blekinge, Skåne, Halland,
  # Västra Götaland
  "SWE-12",  # Norrbotten
  "SWE-14",  # Västerbotten
  "SWE-13",  # Västernorrland
  "SWE-0",   # Gävleborg
  "SWE-17",  # Uppsala
  "SWE-16",  # Stockholm
  "SWE-7",   # Södermanland
  "SWE-6",   # Östergötland
  "SWE-2",   # Kalmar
  "SWE-15",  # Gotland
  "SWE-18",  # Blekinge
  "SWE-20",  # Skåne
  "SWE-9",   # Halland
  "SWE-19",  # Västra Götaland

  # Yunanistan (kıyı bölgeleri): Attika, Orta Makedonya, Doğu Makedonya ve Trakya,
  # Teselya, Epir, Batı Yunanistan, İyon Adaları, Mora (Peloponez),
  # Kuzey Ege, Güney Ege, Girit
  "GRC-1",   # Attiki
  "GRC-10",  # Kentriki Makedonia (Orta Makedonya)
  "GRC-12",  # Anatoliki Makedonia kai Thraki (Doğu Makedonya ve Trakya)
  "GRC-5",   # Thessalia (Teselya)
  "GRC-6",   # Ipeiros (Epir)
  "GRC-3",   # Dytiki Ellada (Batı Yunanistan)
  "GRC-0",   # Ionioi Nisoi (İyon Adaları)
  "GRC-2",   # Peloponnisos (Mora/Peloponez)
  "GRC-7",   # Voreio Aigaio (Kuzey Ege)
  "GRC-13",  # Notio Aigaio (Güney Ege)
  "GRC-9",   # Kriti (Girit)

  # Hırvatistan (kıyı illeri): İstria, Primorje-Gorski Kotar, Lika-Senj, Zadar,
  # Şibenik-Knin, Split-Dalmaçya, Dubrovnik-Neretva
  "HRV-11",  # Istarska (İstria)
  "HRV-7",   # Primorsko-Goranska (Primorje-Gorski Kotar)
  "HRV-6",   # Licko-Senjska (Lika-Senj)
  "HRV-3",   # Zadarska (Zadar)
  "HRV-1",   # Šibensko-Kninska (Şibenik-Knin)
  "HRV-2",   # Splitsko-Dalmatinska (Split-Dalmaçya)
  "HRV-0",   # Dubrovacko-Neretvanska (Dubrovnik-Neretva)

  # Portekiz (kıyı bölgeleri): Viana do Castelo, Braga, Porto, Aveiro, Coimbra,
  # Leiria, Lisboa, Setubal, Beja, Faro, Azor Adaları, Madeira
  "PRT-5",   # Viana do Castelo
  "PRT-12",  # Braga
  "PRT-17",  # Porto
  "PRT-3",   # Aveiro
  "PRT-15",  # Coimbra
  "PRT-4",   # Leiria
  "PRT-9",   # Lisboa
  "PRT-0",   # Setúbal
  "PRT-6",   # Beja
  "PRT-8",   # Faro
  "PRT-1",   # Azores
  "PRT-2",   # Madeira

  # Hollanda (kıyı illeri): Zeeland, Zuid-Holland, Noord-Holland, Flevoland, Friesland, Groningen
  "NLD-14",  # Zeeland
  "NLD-2",   # Zuid-Holland
  "NLD-3",   # Noord-Holland
  "NLD-13",  # Flevoland
  "NLD-8",   # Friesland
  "NLD-10",  # Groningen

  # Belçika (kıyı ili): Batı Flandre (West-Vlaanderen)
  "BEL-7",   # West Flanders

  # Danimarka (bölgeler): Hovedstaden, Sjælland, Syddanmark, Midtjylland, Nordjylland
  "DNK-3",   # Hovedstaden
  "DNK-4",   # Sjaælland
  "DNK-1",   # Syddanmark
  "DNK-0",   # Midtjylland
  "DNK-2",   # Nordjylland

  # Finlandiya (kıyı bölgeleri): Uusimaa, Varsinais-Suomi(Finland Proper), Satakunta,
  # Pohjanmaa(Ostrobothnia), Keski-Pohjanmaa(Central Ostrobothnia),
  # Pohjois-Pohjanmaa(Northern Ostrobothnia), Lappi, Åland
  "FIN-17",  # Uusimaa
  "FIN-15",  # Finland Proper (Varsinais-Suomi)
  "FIN-16",  # Satakunta
  "FIN-6",   # Ostrobothnia (Pohjanmaa)
  "FIN-5",   # Central Ostrobothnia (Keski-Pohjanmaa)
  "FIN-4",   # Northern Ostrobothnia (Pohjois-Pohjanmaa)
  "FIN-0",   # Lapland

  # İrlanda (kıyı kontlukları): Dublin, Wicklow, Wexford, Waterford, Cork, Kerry,
  # Limerick, Clare, Galway, Mayo, Sligo, Donegal, Leitrim, Louth
  "IRL-9",   # Dublin
  "IRL-18",  # Wicklow
  "IRL-17",  # Wexford
  "IRL-0",   # Waterford (IRL-5 also Waterford)
  "IRL-5",   # Waterford
  "IRL-3",   # Cork
  "IRL-32",  # Cork (second)
  "IRL-23",  # Kerry
  "IRL-4",   # Limerick
  "IRL-24",  # Limerick (second entry)
  "IRL-30",  # Clare
  "IRL-12",  # Galway
  "IRL-2",   # Galway (second)
  "IRL-13",  # Mayo
  "IRL-26",  # Sligo
  "IRL-27",  # Donegal
  "IRL-28",  # Leitrim
  "IRL-11",  # Louth

  # Rusya (Avrupa kıyıları): Krasnodar, Rostov, St.Petersburg, Leningrad, Kaliningrad,
  # Murmansk, Arhangelsk, Nenets
  # Need RUS provinces - will add based on data

  # Ukrayna (kıyı bölgeleri): Odessa, Mykolayiv, Kherson, Zaporizhzhya, Donetsk, Kırım
  "UKR-13",  # Odessa
  "UKR-0",   # Mykolayiv
  "UKR-24",  # Kherson
  "UKR-22",  # Zaporizhzhya
  "UKR-18",  # Donets'k

  # Bulgaristan (kıyı illeri): Dobrich, Varna, Burgaz
  # Need BGR provinces

  # Romanya (kıyı illeri): Tulcea, Constanta
  # Need ROU provinces

  # Estonya, Letonya, Litvanya, Polonya - need data

  # Arnavutluk (kıyı illeri): İşkodra, Leş, Dıraç, Tiran, Avlonya
  # Need ALB provinces

  # Karadağ: Herceg Novi, Kotor, Tivat, Budva, Bar, Ulcinj
  # Need MNE provinces

  # Slovenya: Koper, Izola, Piran
  "SVN-31",  # Koper
  "SVN-27",  # Izola
  "SVN-33",  # Piran

  # Bosna-Hersek: Hersek-Neretva
  "BIH-4",   # Herzegovina-Neretva

  # İzlanda - tüm iller kıyı
  # Malta, Kıbrıs - tüm iller kıyı

  # ── ASIA ────────────────────────────────────────────────────────────────────

  # Çin (kıyı eyaletleri): Liaoning, Hebei, Tianjin, Shandong, Jiangsu, Shanghai,
  # Zhejiang, Fujian, Guangdong, Guangxi, Hainan
  "CHN-21",  # Liaoning
  "CHN-19",  # Hebei
  "CHN-23",  # Tianjin
  "CHN-22",  # Shandong
  "CHN-25",  # Jiangsu
  "CHN-26",  # Shanghai
  "CHN-27",  # Zhejiang
  "CHN-6",   # Fujian
  "CHN-8",   # Guangdong
  "CHN-2",   # Guangxi
  "CHN-11",  # Hainan

  # Japonya: Tokyo, Kanagawa, Osaka, Hokkaido, Chiba, Hyogo, Fukuoka,
  # Shizuoka, Aichi, Miyagi, Okinawa + other coastal (39 prefectures)
  # File says 39 prefectures have coasts; listing main ones + all coastal JPN
  "JPN-34",  # Tokyo
  "JPN-31",  # Kanagawa
  "JPN-26",  # Osaka
  "JPN-21",  # Hokkaido
  "JPN-29",  # Chiba
  "JPN-23",  # Hyōgo
  "JPN-6",   # Fukuoka
  "JPN-19",  # Shizuoka
  "JPN-14",  # Aichi
  "JPN-40",  # Miyagi
  "JPN-45",  # Okinawa
  # Other coastal prefectures
  "JPN-0",   # Hiroshima
  "JPN-1",   # Okayama
  "JPN-2",   # Shimane
  "JPN-3",   # Tottori
  "JPN-4",   # Yamaguchi
  "JPN-5",   # Saga
  "JPN-7",   # Kumamoto
  "JPN-8",   # Miyazaki
  "JPN-9",   # Ehime
  "JPN-10",  # Kagawa
  "JPN-11",  # Kochi
  "JPN-12",  # Oita
  "JPN-13",  # Tokushima
  "JPN-16",  # Ishikawa
  "JPN-17",  # Mie
  "JPN-20",  # Toyama
  "JPN-22",  # Fukui
  "JPN-24",  # Kyoto
  "JPN-28",  # Wakayama
  "JPN-30",  # Ibaraki
  "JPN-36",  # Akita
  "JPN-37",  # Aomori
  "JPN-39",  # Iwate
  "JPN-41",  # Niigata
  "JPN-42",  # Yamagata
  "JPN-43",  # Nagasaki
  "JPN-44",  # Kagoshima

  # Güney Kore: Incheon, Busan, Ulsan, Gyeonggi, South Chungcheong, North Jeolla,
  # South Jeolla, South Gyeongsang, North Gyeongsang, Gangwon, Jeju
  "KOR-1",   # Incheon
  "KOR-12",  # Busan
  "KOR-13",  # Ulsan
  "KOR-4",   # Gyeonggi
  "KOR-7",   # South Chungcheong
  "KOR-5",   # North Jeolla
  "KOR-11",  # South Jeolla
  "KOR-10",  # South Gyeongsang
  "KOR-14",  # North Gyeongsang
  "KOR-2",   # Gangwon
  "KOR-15",  # Jeju

  # Hindistan (kıyı eyaletleri): Gujarat, Maharashtra, Goa, Karnataka, Kerala,
  # Tamil Nadu, Andhra Pradesh, Odisha, Batı Bengal
  "IND-29",  # Gujarat
  "IND-11",  # Maharashtra
  "IND-30",  # Goa
  "IND-10",  # Karnataka
  "IND-6",   # Kerala
  "IND-28",  # Tamil Nadu
  "IND-5",   # Andhra Pradesh
  "IND-8",   # Orissa (Odisha)
  "IND-22",  # West Bengal

  # Endonezya - neredeyse tüm eyaletler (ada ülkesi)
  "IDN-0",   # Aceh
  "IDN-1",   # Kalimantan Timur
  "IDN-2",   # Jawa Barat
  "IDN-3",   # Jawa Tengah
  "IDN-4",   # Bengkulu
  "IDN-5",   # Banten
  "IDN-6",   # Jakarta Raya
  "IDN-7",   # Kalimantan Barat
  "IDN-8",   # Lampung
  "IDN-9",   # Sumatera Selatan
  "IDN-10",  # Bangka-Belitung
  "IDN-11",  # Bali
  "IDN-12",  # Jawa Timur
  "IDN-13",  # Kalimantan Selatan
  "IDN-14",  # Nusa Tenggara Timur
  "IDN-15",  # Sulawesi Selatan
  "IDN-16",  # Sulawesi Barat
  "IDN-17",  # Kepulauan Riau
  "IDN-18",  # Gorontalo
  "IDN-19",  # Jambi
  "IDN-21",  # Papua Barat
  "IDN-22",  # Sumatera Utara (Kuzey Sumatra)
  "IDN-23",  # Riau
  "IDN-24",  # Sulawesi Utara
  "IDN-25",  # Maluku Utara
  "IDN-26",  # Sumatera Barat
  "IDN-28",  # Maluku
  "IDN-29",  # Nusa Tenggara Barat
  "IDN-30",  # Sulawesi Tenggara
  "IDN-31",  # Sulawesi Tengah
  "IDN-32",  # Papua

  # Filipinler - ada ülkesi, tüm iller kıyı (file says 80+ provinces)
  # PHL veri tüm iller dahil

  # Vietnam: Quang Ninh, Haiphong, Da Nang, Khanh Hoa, Ba Ria-Vung Tau,
  # Ho Chi Minh + 28 ili (file says 28 provinces)
  # Will include all VNM coastal provinces

  # Tayland: Bangkok, Phuket, Chonburi, Rayong, Samut Prakan, Surat Thani, Krabi, Songkhla

  # Malezya: Selangor, Penang, Johor, Sabah, Sarawak, Terengganu, Pahang, Melaka, Perak, Kedah
  "MYS-9",   # Selangor
  "MYS-1",   # Pulau Pinang (Penang)
  "MYS-4",   # Johor
  "MYS-11",  # Sabah
  "MYS-12",  # Sarawak
  "MYS-10",  # Trengganu (Terengganu)
  "MYS-8",   # Pahang
  "MYS-6",   # Melaka
  "MYS-0",   # Perak
  "MYS-2",   # Kedah

  # Pakistan: Sindh, Belucistan
  "PAK-6",   # Sind
  "PAK-0",   # Baluchistan

  # İran: Huzistan, Buşehr, Hürmüzgan, Sistan-Belucistan, Gilan, Mazandaran, Golestan
  "IRN-10",  # Khuzestan
  "IRN-1",   # Bushehr
  "IRN-13",  # Hormozgan
  "IRN-28",  # Sistan and Baluchestan
  "IRN-23",  # Gilan
  "IRN-5",   # Mazandaran
  "IRN-4",   # Golestan

  # Bangladeş: Chittagong, Khulna, Barisal
  "BGD-3",   # Chittagong
  "BGD-1",   # Khulna
  "BGD-2",   # Barisal

  # Myanmar: Rakhine, Ayeyarwady, Yangon, Mon, Tanintharyi
  "MMR-6",   # Rakhine
  "MMR-8",   # Ayeyarwady
  "MMR-4",   # Yangon
  "MMR-5",   # Mon
  "MMR-11",  # Tanintharyi

  # Suudi Arabistan: Makkah(Cidde), Medine, Tabuk, Jizan, Asir, Doğu Bölgesi
  "SAU-12",  # Makkah
  "SAU-3",   # Al Madinah
  "SAU-6",   # Tabuk
  "SAU-11",  # Jizan
  "SAU-10",  # Asir
  "SAU-2",   # Ash Sharqiyah (Doğu Bölgesi)

  # BAE: Abu Dhabi, Dubai, Sharjah, Ajman, Umm Al Qaywain, Ras Al Khaymah, Fujayrah
  "ARE-7",   # Abu Dhabi
  "ARE-8",   # Dubay
  "ARE-6",   # Sharjah
  "ARE-4",   # Ajman
  "ARE-1",   # Umm Al Qaywayn
  "ARE-0",   # Ras Al Khaymah
  "ARE-2",   # Fujayrah

  # Umman: Maskat, Batinah, Musandam, Sharqiyah, Dhofar
  "OMN-7",   # Muscat
  "OMN-5",   # Al Batnah North
  "OMN-10",  # Al Batnah South
  "OMN-6",   # Musandam
  "OMN-9",   # Ash Sharqiyah North
  "OMN-2",   # Ash Sharqiyah South
  "OMN-3",   # Dhofar

  # Yemen: Aden, Hudayda, Taiz, Abyan, Shabwa, Hadramawt, Al Mahrah
  "YEM-19",  # 'Adan (Aden)
  "YEM-1",   # Al Hudaydah
  "YEM-8",   # Ta'izz
  "YEM-20",  # Abyan
  "YEM-13",  # Shabwah
  "YEM-16",  # Hadramawt
  "YEM-9",   # Al Mahrah

  # İsrail: Tel Aviv, Hayfa, Merkez Bölge, Güney Bölge
  "ISR-4",   # Tel Aviv
  "ISR-1",   # Haifa
  "ISR-2",   # HaMerkaz
  "ISR-0",   # HaDarom (Güney)

  # Lübnan: Beyrut, Lübnan Dağı, Kuzey Lübnan, Güney Lübnan
  "LBN-2",   # Beirut
  "LBN-3",   # Mount Lebanon
  "LBN-1",   # North Lebanon
  "LBN-5",   # South Lebanon

  # Suriye: Lazkiye, Tartus
  "SYR-0",   # Lattakia
  "SYR-1",   # Tartus

  # Irak: Basra
  "IRQ-8",   # Al-Basrah

  # Gürcistan: Acara, Guria, Samegrelo, Abhazya
  "GEO-1",   # Ajaria (Acara)
  "GEO-2",   # Guria
  "GEO-3",   # Samegrelo-Zemo Svaneti
  "GEO-0",   # Abkhazia

  # ── NORTH & CENTRAL AMERICA ─────────────────────────────────────────────────

  # ABD (kıyı eyaletleri):
  "USA-0",   # Massachusetts
  "USA-24",  # Connecticut
  "USA-25",  # New Hampshire
  "USA-26",  # Rhode Island
  # Need to add: Maine, New York, New Jersey, Delaware, Maryland, Virginia,
  # North Carolina, South Carolina, Georgia, Florida, Alabama, Mississippi,
  # Louisiana, Texas, California, Oregon, Washington, Alaska, Hawaii

  # Kanada (kıyı eyaletleri): British Columbia, New Brunswick, Nova Scotia,
  # Prince Edward Island, Newfoundland, Québec, Nunavut, Northwest Territories, Yukon
  "CAN-3",   # British Columbia
  "CAN-9",   # New Brunswick
  "CAN-10",  # Nova Scotia
  "CAN-12",  # Prince Edward Island
  "CAN-11",  # Newfoundland and Labrador
  "CAN-8",   # Québec
  "CAN-4",   # Nunavut
  "CAN-5",   # Northwest Territories
  "CAN-6",   # Yukon

  # Meksika (kıyı eyaletleri):
  "MEX-1",   # Baja California
  "MEX-2",   # Baja California Sur
  "MEX-7",   # Sonora
  "MEX-6",   # Sinaloa
  "MEX-16",  # Nayarit
  "MEX-14",  # Jalisco
  "MEX-13",  # Colima
  "MEX-15",  # Michoacán
  "MEX-24",  # Guerrero
  "MEX-18",  # Oaxaca
  "MEX-30",  # Chiapas
  "MEX-11",  # Tamaulipas
  "MEX-29",  # Veracruz
  "MEX-20",  # Tabasco
  "MEX-17",  # Campeche
  "MEX-32",  # Yucatán
  "MEX-31",  # Quintana Roo

  # Kosta Rika: Puntarenas, Guanacaste, Limón
  "CRI-3",   # Puntarenas
  "CRI-6",   # Guanacaste
  "CRI-2",   # Limón

  # Panama: Panama, Colón, Bocas del Toro, Chiriquí, Coclé, Darién, Los Santos, Veraguas
  "PAN-5",   # Panama
  "PAN-2",   # Colón
  "PAN-9",   # Bocas del Toro
  "PAN-0",   # Chiriquí
  "PAN-1",   # Coclé
  "PAN-7",   # Darién
  "PAN-4",   # Los Santos
  "PAN-6",   # Veraguas

  # Guatemala: Izabal, San Marcos, Retalhuleu, Suchitepéquez, Escuintla, Santa Rosa
  "GTM-16",  # Izabal
  "GTM-5",   # San Marcos
  "GTM-4",   # Retalhuleu
  "GTM-10",  # Suchitepéquez
  "GTM-8",   # Escuintla (need to verify - listed as GTM-8 below)
  "GTM-15",  # Santa Rosa

  # Honduras: Cortés, Atlántida, Colón, Gracias a Dios, Islas de la Bahía, Choluteca, Valle
  "HND-9",   # Cortés
  "HND-0",   # Atlántida
  "HND-1",   # Colón
  "HND-3",   # Gracias a Dios
  "HND-4",   # Islas de la Bahía
  "HND-16",  # Choluteca
  "HND-7",   # Valle

  # Nikaragua: Costa Caribe Norte, Costa Caribe Sur, Chinandega, León, Managua, Carazo, Rivas
  "NIC-6",   # Atlántico Norte (Costa Caribe Norte)
  "NIC-2",   # Atlántico Sur (Costa Caribe Sur)
  "NIC-10",  # Chinandega
  "NIC-7",   # León
  "NIC-8",   # Managua
  "NIC-3",   # Carazo
  "NIC-0",   # Rivas

  # El Salvador - tüm iller Pasifik kıyısında
  "SLV-0",   # Ahuachapán
  "SLV-5",   # Sonsonate
  "SLV-3",   # La Libertad
  "SLV-4",   # La Paz
  "SLV-10",  # San Vicente
  "SLV-11",  # Usulután
  "SLV-9",   # San Miguel
  "SLV-7",   # La Unión

  # Belize: Belize, Corozal, Stann Creek, Toledo
  "BLZ-0",   # Belize
  "BLZ-2",   # Corozal
  "BLZ-4",   # Stann Creek
  "BLZ-5",   # Toledo

  # ── SOUTH AMERICA ───────────────────────────────────────────────────────────

  # Brezilya (kıyı eyaletleri): Amapá, Pará, Maranhão, Piauí, Ceará, Rio Grande do Norte,
  # Paraíba, Pernambuco, Alagoas, Sergipe, Bahia, Espírito Santo, Rio de Janeiro,
  # São Paulo, Paraná, Santa Catarina, Rio Grande do Sul
  "BRA-26",  # Amapá
  "BRA-6",   # Pará
  "BRA-5",   # Maranhão
  "BRA-17",  # Piauí
  "BRA-16",  # Ceará
  "BRA-23",  # Rio Grande do Norte
  "BRA-21",  # Paraíba
  "BRA-2",   # Pernambuco
  "BRA-18",  # Alagoas
  "BRA-24",  # Sergipe
  "BRA-19",  # Bahia
  "BRA-20",  # Espírito Santo
  "BRA-22",  # Rio de Janeiro
  "BRA-1",   # São Paulo
  "BRA-14",  # Paraná
  "BRA-15",  # Santa Catarina
  "BRA-13",  # Rio Grande do Sul

  # Arjantin (kıyı eyaletleri): Buenos Aires, Río Negro, Chubut, Santa Cruz, Tierra del Fuego
  "ARG-6",   # Buenos Aires
  "ARG-23",  # Ciudad de Buenos Aires
  "ARG-8",   # Río Negro
  "ARG-3",   # Chubut
  "ARG-0",   # Santa Cruz
  "ARG-1",   # Tierra del Fuego

  # Şili - Santiago Metropolitan hariç tüm bölgeler
  "CHL-0",   # Aisén
  "CHL-1",   # Magallanes
  "CHL-2",   # Tarapacá
  "CHL-3",   # Arica y Parinacota
  "CHL-4",   # Antofagasta
  "CHL-5",   # Atacama
  "CHL-6",   # Coquimbo
  "CHL-8",   # Valparaíso
  "CHL-9",   # La Araucanía
  "CHL-10",  # Los Ríos
  "CHL-11",  # Bío-Bío
  "CHL-12",  # Libertador O'Higgins
  "CHL-13",  # Los Lagos
  "CHL-14",  # Maule

  # Peru: Tumbes, Piura, Lambayeque, La Libertad, Ancash, Lima, Ica, Arequipa, Moquegua, Tacna
  "PER-3",   # Tumbes
  "PER-2",   # Piura
  "PER-1",   # Lambayeque
  "PER-14",  # La Libertad
  "PER-11",  # Ancash
  "PER-25",  # Lima
  "PER-0",   # Callao
  "PER-23",  # Ica
  "PER-5",   # Arequipa
  "PER-9",   # Moquegua
  "PER-10",  # Tacna

  # Kolombiya: La Guajira, Magdalena, Atlántico, Bolívar, Sucre, Córdoba, Antioquia, Chocó,
  # Valle del Cauca, Cauca, Nariño
  "COL-6",   # La Guajira
  "COL-24",  # Magdalena
  "COL-20",  # Atlántico
  "COL-21",  # Bolívar
  "COL-25",  # Sucre
  "COL-4",   # Córdoba
  "COL-2",   # Antioquia
  "COL-23",  # Chocó
  "COL-19",  # Valle del Cauca
  "COL-15",  # Cauca
  "COL-17",  # Nariño

  # Venezuela: Zulia, Falcón, Carabobo, Aragua, La Guaira(Vargas), Miranda, Anzoátegui,
  # Sucre, Monagas, Delta Amacuro, Nueva Esparta
  "VEN-1",   # Falcón
  "VEN-16",  # Aragua
  "VEN-17",  # Vargas (La Guaira)
  "VEN-15",  # Anzoátegui

  # Ekvador: Esmeraldas, Manabí, Guayas, Santa Elena, El Oro, Galápagos

  # Uruguay: Colonia, San José, Montevideo, Canelones, Maldonado, Rocha

  # ── AFRICA ──────────────────────────────────────────────────────────────────

  # Mısır: İskenderiye, Beheyre, Kafr El-Şeyh, Dakahlia, Dimyat(Damietta), Port Said,
  # Kuzey Sina, Güney Sina, Süveyş, İsmailiye, Kızıldeniz(Red Sea), Matruh
  "EGY-11",  # Al Buhayrah (Beheyre)
  "EGY-17",  # Kafr ash Shaykh
  "EGY-7",   # Ad Daqahliyah (Dekahliye)
  "EGY-5",   # As Suways (Süveyş)
  "EGY-1",   # Al Isma'iliyah (İsmailiye)
  "EGY-23",  # Al Bahr al Ahmar (Kızıldeniz)
  "EGY-24",  # Janub Sina' (Güney Sina)
  "EGY-25",  # Shamal Sina' (Kuzey Sina)
  "EGY-10",  # Matruh

  # Güney Afrika: Western Cape, Eastern Cape, KwaZulu-Natal, Northern Cape
  "ZAF-1",   # Western Cape
  "ZAF-8",   # Eastern Cape
  "ZAF-7",   # KwaZulu-Natal
  "ZAF-0",   # Northern Cape

  # Fas (bölgeler): Tanger-Tetouan, Oriental, Rabat-Salé, Casablanca, Marrakech-Safi,
  # Souss-Massa, Guelmim, Laâyoune, Dakhla
  "MAR-0",   # Tanger-Tétouan
  "MAR-9",   # Oriental
  "MAR-6",   # Rabat-Salé-Zemmour-Zaer
  "MAR-5",   # Grand Casablanca
  "MAR-11",  # Marrakech-Tensift-Al Haouz
  "MAR-10",  # Souss-Massa-Draâ
  "MAR-14",  # Guelmim-Es-Semara
  "MAR-13",  # Laâyoune-Boujdour-Sakia El Hamra
  "MAR-15",  # Oued el Dahab

  # Nijerya (kıyı eyaletleri): Lagos, Ogun, Ondo, Delta, Bayelsa, Rivers, Akwa Ibom, Cross River
  "NGA-10",  # Lagos
  "NGA-12",  # Ogun
  "NGA-13",  # Ondo
  "NGA-20",  # Delta
  "NGA-3",   # Bayelsa (need to check)
  "NGA-2",   # Akwa Ibom

  # Kenya (kıyı): Mombasa, Kwale, Kilifi, Tana River, Lamu → all in "Coast" region
  "KEN-0",   # Coast (includes Mombasa, Kwale, Kilifi, etc.)

  # Tanzanya (kıyı): Tanga, Pwani, Dar es Salaam, Lindi, Mtwara, Pemba, Zanzibar
  "TZA-25",  # Tanga
  "TZA-12",  # Pwani
  "TZA-17",  # Lindi
  "TZA-18",  # Mtwara
  "TZA-10",  # Kaskazini-Pemba
  "TZA-11",  # Kusini-Pemba
  "TZA-2",   # Zanzibar South and Central
  "TZA-13",  # Kaskazini-Unguja
  "TZA-14",  # Zanzibar West

  # Angola: Cabinda, Zaire, Bengo, Luanda, Cuanza Sul, Benguela, Namibe
  "AGO-9",   # Cabinda
  "AGO-8",   # Zaire
  "AGO-3",   # Bengo
  "AGO-6",   # Luanda
  "AGO-5",   # Cuanza Sul
  "AGO-11",  # Benguela
  "AGO-17",  # Namibe

  # Mozambik: Maputo, Gaza, Inhambane, Sofala, Zambezia, Nampula, Cabo Delgado
  "MOZ-10",  # Maputo (city)
  "MOZ-9",   # Maputo (province)
  "MOZ-5",   # Gaza
  "MOZ-8",   # Inhambane
  "MOZ-6",   # Sofala
  "MOZ-7",   # Zambezia
  "MOZ-4",   # Nampula
  "MOZ-2",   # Cabo Delgado

  # Senegal: Saint-Louis, Louga, Thiès, Dakar, Fatick, Ziguinchor
  "SEN-3",   # Saint-Louis
  "SEN-8",   # Louga
  "SEN-10",  # Thiès
  "SEN-4",   # Dakar
  "SEN-6",   # Fatick
  "SEN-12",  # Ziguinchor

  # Gana: Western, Central, Greater Accra, Volta
  "GHA-7",   # Western
  "GHA-5",   # Central
  "GHA-8",   # Greater Accra
  "GHA-9",   # Volta

  # Somali - tüm iller (Afrika'nın en uzun sahil şeridi)
  "SOM-0",   # Bari
  "SOM-4",   # Jubbada Dhexe
  "SOM-5",   # Shabeellaha Hoose
  "SOM-6",   # Banaadir
  "SOM-7",   # Galguduud
  "SOM-9",   # Shabeellaha Dhexe
  "SOM-10",  # Mudug
  "SOM-11",  # Nugaal
  "SOM-12",  # Jubbada Hoose

  # ── OCEANIA ─────────────────────────────────────────────────────────────────

  # Avustralya: NSW, Victoria, Queensland, South Australia, Western Australia,
  # Tasmania, Northern Territory (ACT hariç)
  "AUS-5",   # New South Wales
  "AUS-7",   # Victoria
  "AUS-8",   # Queensland
  "AUS-6",   # South Australia
  "AUS-3",   # Western Australia
  "AUS-10",  # Tasmania
  "AUS-2",   # Northern Territory

  # Yeni Zelanda: Northland, Auckland, Waikato, Bay of Plenty, Gisborne, Hawke's Bay,
  # Taranaki, Manawatu-Wanganui, Wellington, Tasman, Nelson, Marlborough,
  # West Coast, Canterbury, Otago, Southland
  "NZL-3",   # Auckland
  "NZL-14",  # Waikato
  "NZL-4",   # Bay of Plenty
  "NZL-1",   # Gisborne
  "NZL-2",   # Hawke's Bay
  "NZL-10",  # Taranaki
  "NZL-0",   # Manawatu-Wanganui
  "NZL-15",  # Wellington
  "NZL-11",  # West Coast
  "NZL-5",   # Canterbury
  "NZL-12",  # Otago
  "NZL-13",  # Southland
]

# ─── LOAD PROVINCE DATA ───────────────────────────────────────────────────────
with open('lib/game-engine/data/provinces.json', 'r') as f:
    provinces = json.load(f)

all_province_ids = {p['id'] for p in provinces}

# ─── ADD MISSING COUNTRIES WITH FULL PROVINCE DATA ───────────────────────────
# Countries where data lookup is needed for remaining entries

def get_provs(iso3):
    return [p['id'] for p in provinces if p['countryIso3'] == iso3]

# GBR - need to look up specific provinces
# File: Cornwall, Devon, Dorset, Hampshire, Sussex, Kent, Essex, Suffolk, Norfolk,
# Lincolnshire, Yorkshire, Northumberland, Cumbria, Lancashire, Merseyside, Cheshire,
# Pembrokeshire, Gwynedd, Aberdeenshire, Fife, Highland, Antrim, Down
gbr_names = {
    'cornwall', 'devon', 'dorset', 'hampshire', 'sussex', 'kent', 'essex',
    'suffolk', 'norfolk', 'lincolnshire', 'yorkshire', 'northumberland',
    'cumbria', 'lancashire', 'merseyside', 'cheshire',
    'pembrokeshire', 'gwynedd', 'aberdeenshire', 'fife', 'highland',
    'antrim', 'down'
}
gbr_extra = []
for p in provinces:
    if p['countryIso3'] == 'GBR' and p.get('name'):
        nm = p['name'].lower()
        if any(g in nm for g in gbr_names):
            gbr_extra.append(p['id'])

# Rusya - Krasnodar, Rostov, St.Petersburg, Leningrad, Kaliningrad, Murmansk, Arkhangelsk, Nenets
rus_names = {
    'krasnodar', 'rostov', 'st. petersburg', 'saint petersburg', 'leningrad',
    'kaliningrad', 'murmansk', 'arkhangelsk', 'arhangelsk', 'nenets',
    # Asia coasts:
    'primorsky', 'khabarovsk', 'magadan', 'kamchatka', 'chukotka',
    'sakha', 'yakut', 'krasnoyarsk', 'yamalo'
}
rus_extra = []
for p in provinces:
    if p['countryIso3'] == 'RUS' and p.get('name'):
        nm = p['name'].lower()
        if any(r in nm for r in rus_names):
            rus_extra.append(p['id'])

# BGR - Dobrich, Varna, Burgas
bgr_names = {'dobrich', 'varna', 'burgas', 'blagoevgrad'}  # blagoevgrad is coastal Aegean
bgr_extra = []
for p in provinces:
    if p['countryIso3'] == 'BGR' and p.get('name'):
        nm = p['name'].lower()
        if any(b in nm for b in bgr_names):
            bgr_extra.append(p['id'])

# ROU - Tulcea, Constanta
rou_names = {'tulcea', 'constanta', 'constan'}
rou_extra = []
for p in provinces:
    if p['countryIso3'] == 'ROU' and p.get('name'):
        nm = p['name'].lower()
        if any(r in nm for r in rou_names):
            rou_extra.append(p['id'])

# EST - all provinces are coastal (Ida-Viru, Lääne-Viru, Harju, Lääne, Pärnu, Saare, Hiiu)
est_extra = get_provs('EST')

# LVA - all provinces listed are coastal
lva_extra = get_provs('LVA')

# LTU - Klaipėda County
ltu_names = {'klaipeda', 'klaipėda', 'klaip'}
ltu_extra = []
for p in provinces:
    if p['countryIso3'] == 'LTU' and p.get('name'):
        nm = p['name'].lower()
        if any(l in nm for l in ltu_names):
            ltu_extra.append(p['id'])

# POL - Zachodniopomorskie, Pomorskie, Warmińsko-Mazurskie
pol_names = {'zachodniopomorskie', 'pomerania', 'pomeranian', 'west pomeranian',
             'warminsko', 'warmia', 'mazuria', 'kuyavian-pomeranian', 'kujawsko'}
pol_extra = []
for p in provinces:
    if p['countryIso3'] == 'POL' and p.get('name'):
        nm = p['name'].lower()
        if any(pl in nm for pl in pol_names):
            pol_extra.append(p['id'])

# ALB - İşkodra, Leş/Lezhe, Dıraç/Durres, Tiran, Avlonya/Vlore
alb_names = {'shkoder', 'shkodra', 'lezhe', 'lezha', 'durres', 'durazzo', 'tiran', 'tirane', 'vlore', 'vlora'}
alb_extra = []
for p in provinces:
    if p['countryIso3'] == 'ALB' and p.get('name'):
        nm = p['name'].lower()
        if any(a in nm for a in alb_names):
            alb_extra.append(p['id'])
# If no match found, include all ALB (small country, all coastal)
if not alb_extra:
    alb_extra = get_provs('ALB')

# MNE - Herceg Novi, Kotor, Tivat, Budva, Bar, Ulcinj
mne_extra = get_provs('MNE')  # Small country, all provinces coastal

# ISL, MLT, CYP, MCO - island/city states, all provinces
for iso3 in ['ISL', 'MLT', 'CYP', 'MCO']:
    WHITELIST.extend(get_provs(iso3))

# SGP, MDV, BHR, QAT, KWT, BRN, TLS - island/small states
for iso3 in ['SGP', 'MDV', 'BHR', 'QAT', 'KWT', 'BRN', 'TLS']:
    WHITELIST.extend(get_provs(iso3))

# CUB, JAM, BHS, HTI, DOM, PRI - island states in Caribbean
for iso3 in ['CUB', 'JAM', 'BHS', 'HTI', 'DOM', 'PRI']:
    WHITELIST.extend(get_provs(iso3))

# PHL - island nation, all provinces
WHITELIST.extend(get_provs('PHL'))

# VNM - file says 28 ili, include all coastal VNM
WHITELIST.extend(get_provs('VNM'))

# THA - Bangkok, Phuket, Chonburi, Rayong, Samut Prakan, Surat Thani, Krabi, Songkhla
tha_names = {'bangkok', 'phuket', 'chonburi', 'rayong', 'samut prakan', 'surat thani', 'krabi', 'songkhla',
             'samut sakhon', 'samut songkhram', 'chanthaburi', 'trat', 'prachuap', 'chumphon',
             'nakhon si thammarat', 'phatthalung', 'satun', 'pattani', 'narathiwat', 'yala',
             'ranong', 'phang nga', 'trang'}
for p in provinces:
    if p['countryIso3'] == 'THA' and p.get('name'):
        nm = p['name'].lower()
        if any(t in nm for t in tha_names):
            WHITELIST.append(p['id'])

# USA - coastal states
usa_names = {'maine', 'new hampshire', 'massachusetts', 'rhode island', 'connecticut',
             'new york', 'new jersey', 'delaware', 'maryland', 'virginia', 'north carolina',
             'south carolina', 'georgia', 'florida', 'alabama', 'mississippi', 'louisiana',
             'texas', 'california', 'oregon', 'washington', 'alaska', 'hawaii'}
for p in provinces:
    if p['countryIso3'] == 'USA' and p.get('name'):
        nm = p['name'].lower()
        if nm in usa_names:
            WHITELIST.append(p['id'])

# EGY extra - Port Said, Alexandria, Luxor (Red Sea)
egy_extra = []
for p in provinces:
    if p['countryIso3'] == 'EGY' and p.get('name'):
        nm = p['name'].lower()
        if 'port said' in nm or 'alexandria' in nm or 'iskandar' in nm or 'luxor' in nm:
            egy_extra.append(p['id'])

# DZA - Tarf, Annaba, Skikda, Jijel, Béjaïa, Tizi Ouzou, Boumerdès, Alger,
# Tipaza, Chlef, Mostaganem, Oran, Aïn Témouchent, Tlemcen
dza_names = {'tarf', 'annaba', 'skikda', 'jijel', 'bejaia', 'tizi ouzou', 'boumerdes',
             'alger', 'algiers', 'tipaza', 'chlef', 'mostaganem', 'oran', 'ain temouchent',
             'tlemcen'}
for p in provinces:
    if p['countryIso3'] == 'DZA' and p.get('name'):
        nm = p['name'].lower()
        if any(d in nm for d in dza_names):
            WHITELIST.append(p['id'])

# TUN - Médenine, Gabès, Sfax, Mahdia, Monastir, Sousse, Nabeul, Ben Arous, Tunis,
# Ariana, Bizerte, Béja, Jendouba
tun_names = {'medenine', 'gabes', 'sfax', 'mahdia', 'monastir', 'sousse', 'nabeul',
             'ben arous', 'tunis', 'ariana', 'bizerte', 'beja', 'jendouba'}
for p in provinces:
    if p['countryIso3'] == 'TUN' and p.get('name'):
        nm = p['name'].lower()
        if any(t in nm for t in tun_names):
            WHITELIST.append(p['id'])

# LBY - Nuqat al Khams, Az Zawiyah, Tripoli, Al Jafara, Al Marqab, Misrata, Surt,
# Ajdabiya, Benghazi, Al Marj, Al Jabal al Akhdar, Derna, Tobruk
lby_names = {'nuqat', 'zawiyah', 'tripoli', 'jafara', 'marqab', 'misratah', 'surt',
             'ajdabiya', 'benghazi', 'marj', 'jabal al akhdar', 'derna', 'tobruk', 'butnan'}
for p in provinces:
    if p['countryIso3'] == 'LBY' and p.get('name'):
        nm = p['name'].lower()
        if any(l in nm for l in lby_names):
            WHITELIST.append(p['id'])

# NGA extra - Rivers, Bayelsa, Cross River
nga_names = {'rivers', 'bayelsa', 'cross river'}
for p in provinces:
    if p['countryIso3'] == 'NGA' and p.get('name'):
        nm = p['name'].lower()
        if any(n in nm for n in nga_names):
            WHITELIST.append(p['id'])

# ECU - Esmeraldas, Manabí, Guayas, Santa Elena, El Oro, Galápagos
ecu_names = {'esmeraldas', 'manabi', 'guayas', 'santa elena', 'el oro', 'galapagos'}
for p in provinces:
    if p['countryIso3'] == 'ECU' and p.get('name'):
        nm = p['name'].lower()
        if any(e in nm for e in ecu_names):
            WHITELIST.append(p['id'])

# URY - Colonia, San José, Montevideo, Canelones, Maldonado, Rocha
ury_names = {'colonia', 'san jose', 'montevideo', 'canelones', 'maldonado', 'rocha'}
for p in provinces:
    if p['countryIso3'] == 'URY' and p.get('name'):
        nm = p['name'].lower()
        if any(u in nm for u in ury_names):
            WHITELIST.append(p['id'])

# VEN extra - Zulia, Carabobo, Miranda, Sucre, Monagas, Delta Amacuro, Nueva Esparta
ven_names = {'zulia', 'carabobo', 'miranda', 'sucre', 'monagas', 'delta amacuro', 'nueva esparta', 'vargas'}
for p in provinces:
    if p['countryIso3'] == 'VEN' and p.get('name'):
        nm = p['name'].lower()
        if any(v in nm for v in ven_names):
            WHITELIST.append(p['id'])

# MDG, MUS, SYC, CPV, STP, COM - island nations, all provinces
for iso3 in ['MDG', 'MUS', 'SYC', 'CPV', 'STP', 'COM']:
    WHITELIST.extend(get_provs(iso3))

# FJI, SLB, VUT, WSM, TON, KIR, TUV, MHL, PLW, FSM, NRU - Pacific island nations
for iso3 in ['FJI', 'SLB', 'VUT', 'WSM', 'TON', 'KIR', 'TUV', 'MHL', 'PLW', 'FSM', 'NRU']:
    WHITELIST.extend(get_provs(iso3))

# PNG - Papua New Guinea coastal provinces listed in file
png_names = {'western', 'gulf', 'central', 'milne bay', 'oro', 'morobe', 'madang',
             'east sepik', 'west sepik', 'manus', 'new ireland', 'east new britain',
             'west new britain', 'bougainville'}
for p in provinces:
    if p['countryIso3'] == 'PNG' and p.get('name'):
        nm = p['name'].lower()
        if any(pn in nm for pn in png_names):
            WHITELIST.append(p['id'])

# GUY, SUR - Guyana and Suriname coastal
WHITELIST.extend(get_provs('GUY'))
WHITELIST.extend(get_provs('SUR'))

# Add all the extra lists
WHITELIST.extend(gbr_extra)
WHITELIST.extend(rus_extra)
WHITELIST.extend(bgr_extra)
WHITELIST.extend(rou_extra)
WHITELIST.extend(est_extra)
WHITELIST.extend(lva_extra)
WHITELIST.extend(ltu_extra)
WHITELIST.extend(pol_extra)
WHITELIST.extend(alb_extra)
WHITELIST.extend(mne_extra)
WHITELIST.extend(egy_extra)

# ─── VALIDATE & DEDUPLICATE ──────────────────────────────────────────────────
valid = []
invalid = []
seen = set()
for pid in WHITELIST:
    if pid in seen:
        continue
    seen.add(pid)
    if pid in all_province_ids:
        valid.append(pid)
    else:
        invalid.append(pid)

if invalid:
    import sys
    print(f"WARNING: {len(invalid)} invalid province IDs: {invalid[:20]}", file=sys.stderr)

import sys
print(f"Total valid province IDs in whitelist: {len(valid)}", file=sys.stderr)

result = sorted(valid)
print(json.dumps(result, indent=2))
