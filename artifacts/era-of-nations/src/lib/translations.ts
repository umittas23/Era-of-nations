export type Lang = "tr" | "en";

export interface DiplomacyToastEntry {
  title: (n: string) => string;
  desc: string;
}

export interface Translations {
  locale: string;
  lang: { tr: string; en: string };
  menu: { newGame: string; multiplayer: string; load: string; scenarios: string; settings: string; exit: string };
  settings: {
    title: string; language: string; sound: string; soundOn: string; soundOff: string; volume: string; testSound: string; display: string; comingSoon: string; close: string;
    graphics: string; graphicsLow: string; graphicsMedium: string; graphicsHigh: string;
    fpsCap: string; fpsCapUnlimited: string;
  };
  load: { title: string; noSaves: string; delete: string };
  exit: { banned: string; kicked: string; bannedDesc: string; kickedDesc: string; ok: string };
  scenario: { title: string; modernWorld: string; modernWorldDesc: string; play: string };
  countrySelect: {
    title: string; selectFromMap: string; play: string;
    settings: string; fogOfWar: string; fogOfWarDesc: string;
    difficulty: string; diffEasy: string; diffNormal: string; diffHard: string; diffVeryHard: string;
    diffEasyDesc: string; diffNormalDesc: string; diffHardDesc: string; diffVeryHardDesc: string;
  };
  mp: { title: string; createRoom: string; joinRoom: string };
  createRoom: {
    title: string; yourName: string; roomName: string; passwordOptional: string;
    start: string; newGameOption: string; noSaves: string; creating: string; create: string;
    roomNameDefault: string; playerNameDefault: string; createError: string;
    settings: string; fogOfWar: string; fogOfWarDesc: string;
  };
  joinRoom: {
    title: string; yourName: string; searchRoom: string; noRooms: string;
    players: string; join: string; password: string; playerNameDefault: string; joinError: string;
  };
  lobby: {
    loading: string; continued: string; players: string; ready: string; notReady: string;
    starting: string; start: string; playerLeft: string; playerBanned: string;
    transferAdmin: (name: string) => string; reclaimedAdmin: string; startError: string;
    openMenu: string; closeMenu: string; selectedCountries: string; gameMenu: string; leave: string;
  };
  game: {
    selectCountryFirst: string; attackFailed: string;
    months: string[]; daysOfWeek: string[]; exitLabel: string;
  };
  diplomacy: {
    title: string; attack: string; attackActive: string; alliance: string; allianceActive: string; breakAlliance: string; callAlly: string;
    nonAggression: string; improve: string; insult: string; borderPass: string; borderPassActive: string; ultimatum: string; actions: string;
  };
  diplomacyToast: {
    attack: DiplomacyToastEntry; alliance: DiplomacyToastEntry; non_aggression: DiplomacyToastEntry;
    improve: DiplomacyToastEntry; insult: DiplomacyToastEntry; border_pass: DiplomacyToastEntry;
    border_pass_granted: DiplomacyToastEntry; border_pass_denied: DiplomacyToastEntry;
    ultimatum: DiplomacyToastEntry;
  };
  relation: { ally: string; friendly: string; neutral: string; tense: string; hostile: string; war: string; score: string; scale: string };
  header: { treasury: string; population: string; diplomacy: string; army: string; oil: string; pauseHostOnly: string; speedHostOnly: string };
  panel: {
    menu: string; save: string; settings: string; country: string; players: string; back: string;
    newSave: string; overwriteLabel: string; overwriteExisting: string; noSaves: string;
    savedNew: string; savedOverwrite: string; countryMapColor: string; colorDefault: string;
    colorChange: string; colorReset: string; colorNoMode: string; countryName: string;
    nameUpdated: string; apply: string; reset: string; nameNoMode: string; flag: string;
    flagDefault: string; flagNoAlternative: string; flagNoMode: string;
    gameSpeed: string; gameSpeedDesc: string; sound: string; soundComingSoon: string;
    language: string; soundOn: string; soundOff: string; volume: string;
    graphics: string; graphicsDesc: string; graphicsLow: string; graphicsMedium: string; graphicsHigh: string;
    fpsCap: string; fpsCapDesc: string; fpsCapUnlimited: string;
    reclaimAdmin: string; playersInRoom: string; adminRequired: string;
    transferAdmin: string; kick: string; ban: string; me: string;
    colorPickerTitle: string; colorPickerReset: string; colorPickerApply: string;
    multiplayerSettings: string; fogOfWar: string; fogOfWarDesc: string;
  };
  tabs: { economy: string; diplomacy: string; military: string; technology: string; provinces: string };
  eco: { treasury: string; gold: string; income: string; expenses: string; balance: string; agriculture: string; trade: string; total: string; army: string; management: string };
  military: { totalSoldiers: string; capacity: string; defense: string; level: string };
  foreignPanel: {
    general: string; diplomacy: string; info: string;
    activeWarWith: string; activeWarDesc: (name: string) => string;
    peaceWith: string; peaceDesc: (name: string) => string;
    activeWarsLabel: (name: string) => string; noWars: string;
  };
  foreignInfo: { population: string; army: string; provinces: string; capital: string; government: string; religion: string; sect: string };
  countryInfo: { noLeaderInfo: string; toggleOpen: string; toggleClose: string; birthDate: string; country: string };
  provinceInfo: { you: string; population: string; army: string; defense: string; production: string };
  contextMenu: { provinces: string; population: string; capital: string; government: string; economy: string; relation: string };
  panel2: {
    noWarActive: string; warHint: string;
    activeWars: (n: number) => string; soldiers: (n: string) => string;
    provinces: (n: number) => string; governance: (n: number) => string;
    comingSoon: string;
  };
  store: { selectSourceFirst: string; targetNotFound: string; declareWarFirst: (iso3: string) => string };
}

export const tr: Translations = {
  locale: "tr-TR",
  lang: { tr: "Türkçe", en: "English" },
  menu: { newGame: "Yeni Oyun", multiplayer: "Çok Oyunculu", load: "Yükle", scenarios: "Senaryolar", settings: "Ayarlar", exit: "Çıkış" },
  settings: {
    title: "Ayarlar", language: "Dil", sound: "Ses", soundOn: "Açık", soundOff: "Kapalı", volume: "Ses seviyesi", testSound: "Sesi Test Et", display: "Görüntü", comingSoon: "Yakında eklenecek", close: "Kapat",
    graphics: "Grafik Kalitesi", graphicsLow: "Düşük", graphicsMedium: "Orta", graphicsHigh: "Yüksek",
    fpsCap: "FPS Sınırı", fpsCapUnlimited: "Sınırsız",
  },
  load: { title: "Kayıtlı Oyunu Yükle", noSaves: "Kayıtlı oyun bulunamadı.", delete: "Sil" },
  exit: { banned: "ODADAN BANLANDINIZ", kicked: "ODADAN ATILDINIZ", bannedDesc: "Oda yöneticisi sizi kalıcı olarak odadan engelledi.", kickedDesc: "Oda yöneticisi sizi odadan attı.", ok: "Tamam" },
  scenario: { title: "Senaryo Seç", modernWorld: "Modern Dünya", modernWorldDesc: "Günümüz sınırlarıyla gerçek dünya haritası.", play: "Oyna" },
  countrySelect: {
    title: "Ülke Seç", selectFromMap: "Haritadan bir ülke seçin", play: "Oyna",
    settings: "Ayarlar", fogOfWar: "Savaş Sisi",
    fogOfWarDesc: "Açıksa, sizinle savaşmayan ülkelerin ordularını haritada göremezsiniz — sadece sizinle çatışan orduları görürsünüz.",
    difficulty: "Zorluk Seviyesi",
    diffEasy: "Kolay", diffNormal: "Normal", diffHard: "Zor", diffVeryHard: "Çok Zor",
    diffEasyDesc: "Yapay zeka daha az saldırgan, gerilim yavaş tırmanır.",
    diffNormalDesc: "Dengeli yapay zeka davranışı.",
    diffHardDesc: "Yapay zeka daha agresif, gerilim hızlı tırmanır.",
    diffVeryHardDesc: "Yapay zeka çok agresif, küçük dezavantajlarda bile saldırır.",
  },
  mp: { title: "Çok Oyunculu", createRoom: "Oda Kur", joinRoom: "Odaya Katıl" },
  createRoom: {
    title: "Oda Kur", yourName: "Adınız", roomName: "Oda Adı", passwordOptional: "Şifre (opsiyonel)", start: "Başlangıç", newGameOption: "Yeni bir oyun başlat", noSaves: "Henüz kayıtlı çok oyunculu oyun yok.", creating: "Oluşturuluyor...", create: "Oda Oluştur", roomNameDefault: "Oda", playerNameDefault: "Oyuncu", createError: "Oda oluşturulamadı",
    settings: "Ayarlar", fogOfWar: "Savaş Sisi",
    fogOfWarDesc: "Açıksa, oyuncular sizinle savaşmayan diğer oyuncuların ordularını haritada göremez.",
  },
  joinRoom: { title: "Odaya Katıl", yourName: "Adınız", searchRoom: "Oda ara...", noRooms: "Şu anda açık oda yok.", players: "oyuncu", join: "Katıl", password: "Şifre", playerNameDefault: "Oyuncu", joinError: "Odaya katılınamadı" },
  lobby: { loading: "Oda yükleniyor...", continued: "(kayıtlı oyundan devam)", players: "Oyuncular", ready: "Hazır", notReady: "Hazır Değil", starting: "Başlatılıyor...", start: "Oyunu Başlat", playerLeft: "odadan ayrıldı", playerBanned: "banlandı", transferAdmin: (name) => `Oda sahipliği ${name} adlı oyuncuya devredildi`, reclaimedAdmin: "Oda sahipliği geri alındı", startError: "Oyun başlatılamadı", openMenu: "Lobi menüsünü aç", closeMenu: "Lobi menüsünü kapat", selectedCountries: "Seçilen Ülkeler", gameMenu: "Oyun", leave: "Çık" },
  game: {
    selectCountryFirst: "Önce bir ülke seçmelisiniz.",
    attackFailed: "Saldırı Başarısız",
    months: ['Ocak','Şubat','Mart','Nisan','Mayıs','Haziran','Temmuz','Ağustos','Eylül','Ekim','Kasım','Aralık'],
    daysOfWeek: ['Pazar','Pazartesi','Salı','Çarşamba','Perşembe','Cuma','Cumartesi'],
    exitLabel: "Ana Menüye Dön",
  },
  diplomacy: { title: "Diplomasi", attack: "Savaş Aç", attackActive: "Savaş Devam Ediyor", alliance: "İttifak Teklif Et", allianceActive: "İttifakı Boz", breakAlliance: "İttifakı Boz", callAlly: "Müttefiki Savaşa Çağır", nonAggression: "Saldırmazlık Paktı", improve: "İlişkileri Geliştir", insult: "Hakaret Et / İlişkileri Boz", borderPass: "Sınır Geçiş İzni İste", borderPassActive: "Geçiş İzni Aktif ✓", ultimatum: "Ültimatom Gönder", actions: "Diplomatik Aksiyonlar" },
  diplomacyToast: {
    attack:         { title: (n) => `⚔️ ${n}'e Savaş Açıldı!`,             desc: "Kendi eyaletini seçip düşman eyaletine tıkla." },
    alliance:       { title: (n) => `🤝 İttifak Teklifi → ${n}`,           desc: "Teklifiniz iletildi. İlişkiler zamanla güçlenecek." },
    non_aggression: { title: (n) => `🕊️ Saldırmazlık Paktı → ${n}`,        desc: "Pakt imzalandı. Gerilim zamanla düşecek." },
    improve:        { title: (n) => `📈 İlişki Geliştirme → ${n}`,          desc: "Diplomatik temas başlatıldı. İlişkiler zamanla artacak." },
    insult:         { title: (n) => `💬 ${n} Hakarete Uğradı!`,             desc: "Açıklama yapıldı. İlişkiler zamanla bozulacak." },
    border_pass:    { title: (n) => `🚶 Sınır İzni Talebi → ${n}`,          desc: "Talebiniz iletildi." },
    border_pass_granted: { title: (n) => `✅ ${n} Geçiş İznini Kabul Etti`, desc: "Ordularınız bu ülkenin topraklarından serbestçe geçebilir." },
    border_pass_denied:  { title: (n) => `❌ ${n} Talebi Reddetti`,          desc: "Bu ülke şu an geçiş iznine sıcak bakmıyor. İlişkileri geliştirip tekrar deneyebilirsiniz." },
    ultimatum:      { title: (n) => `📜 Ültimatom → ${n}`,                  desc: "Ültimatom teslim edildi. Gerilim tırmanıyor." },
  },
  relation: { ally: "Müttefik", friendly: "Dostane", neutral: "Tarafsız", tense: "Gergin", hostile: "Düşmanca", war: "Savaş Hali", score: "İlişki Skoru", scale: "İlişki Skalası" },
  header: { treasury: "Hazine", population: "Nüfus", diplomacy: "Diplomasi", army: "Ordu", oil: "Petrol", pauseHostOnly: "Sadece oda sahibi oyunu durdurabilir", speedHostOnly: "Sadece oda sahibi hızı değiştirebilir" },
  panel: {
    menu: "Menü", save: "Kaydet", settings: "Ayarlar", country: "Ülke Ayarları", players: "Oyuncular", back: "Geri",
    newSave: "Yeni Kayıt Oluştur", overwriteLabel: "Üzerine Yaz", overwriteExisting: "Mevcut kayıtların üzerine yaz:", noSaves: "Henüz kayıt yok — ilk kaydı oluşturmak için yukarıya tıklayın.",
    savedNew: "Yeni kayıt oluşturuldu ✓", savedOverwrite: "Üzerine yazıldı ✓",
    countryMapColor: "Ülke Harita Rengi", colorDefault: "Varsayılan", colorChange: "Rengi değiştir →", colorReset: "Varsayılan renge sıfırla", colorNoMode: "Renk değiştirme bu modda mevcut değil.",
    countryName: "Ülke Adı", nameUpdated: "Ülke adı güncellendi ✓", apply: "Uygula", reset: "Sıfırla", nameNoMode: "Bu modda mevcut değil.",
    flag: "Bayrak", flagDefault: "Varsayılan", flagNoAlternative: "Bu ülke için alternatif bayrak yok.", flagNoMode: "Bu modda mevcut değil.",
    gameSpeed: "Oyun Hızı", gameSpeedDesc: "Oyun hızını üst çubuktan 1x–5x arasında ayarlayabilirsiniz.", sound: "Ses", soundComingSoon: "Yakında eklenecek.",
    language: "Dil", soundOn: "Açık", soundOff: "Kapalı", volume: "Ses seviyesi",
    graphics: "Grafik Kalitesi", graphicsDesc: "Harita takılıyorsa kaliteyi düşürün — animasyonlar ve parlama efektleri azalır, performans artar.",
    graphicsLow: "Düşük", graphicsMedium: "Orta", graphicsHigh: "Yüksek",
    fpsCap: "FPS Sınırı", fpsCapDesc: "Haritayı gezinirken kullanılan en yüksek kare hızını sınırlar — düşük değer, eski/yavaş bilgisayarlarda takılmayı azaltır.", fpsCapUnlimited: "Sınırsız",
    reclaimAdmin: "Yetkiyi Geri Al", playersInRoom: "Odadaki Oyuncular", adminRequired: "Oyuncu yönetimi için oda yöneticisi olmanız gerekir.",
    transferAdmin: "Yetkiyi Devret", kick: "At (Kick)", ban: "Banla", me: "(Sen)",
    colorPickerTitle: "Renk Seç", colorPickerReset: "Varsayılana sıfırla", colorPickerApply: "Uygula",
    multiplayerSettings: "Çok Oyunculu Ayarları", fogOfWar: "Savaş Sisi",
    fogOfWarDesc: "Açıksa, sizinle savaşmayan oyuncuların orduları haritada görünmez.",
  },
  tabs: { economy: "Ekonomi", diplomacy: "Diplomasi", military: "Askeri", technology: "Teknoloji", provinces: "Eyaletler" },
  eco: { treasury: "Hazine", gold: "Altın", income: "Gelirler (aylık)", expenses: "Giderler (aylık)", balance: "Aylık Denge", agriculture: "Tarım", trade: "Ticaret", total: "Toplam", army: "Ordu", management: "Yönetim" },
  military: { totalSoldiers: "Toplam Asker", capacity: "Ordu Kapasitesi", defense: "Savunma", level: "Yönetim Seviyesi" },
  foreignPanel: {
    general: "Genel", diplomacy: "Diplomasi", info: "Bilgi",
    activeWarWith: "Aktif Savaş — Sizinle",
    activeWarDesc: (name) => `${name} ile savaş halindeyiz. Haritada kendi eyaletinizi seçip düşman eyaletine tıklayarak saldırabilirsiniz.`,
    peaceWith: "Sizinle Barış Durumunda",
    peaceDesc: (name) => `${name} ile herhangi bir aktif savaş bulunmuyor. Savaş ilan etmek için Genel sekmesini kullanın.`,
    activeWarsLabel: (name) => `${name.toLocaleUpperCase("tr-TR")}'İN AKTİF SAVAŞLARI`,
    noWars: "Aktif savaş bulunmuyor",
  },
  foreignInfo: { population: "Nüfus", army: "Ordu", provinces: "Eyalet Sayısı", capital: "Başkent", government: "Yönetim", religion: "Din", sect: "Mezhep" },
  countryInfo: { noLeaderInfo: "Devlet başkanlığı bilgisi mevcut değil.", toggleOpen: "Bilgi panelini aç", toggleClose: "Bilgi panelini kapat", birthDate: "Doğum Tarihi", country: "Ülke" },
  provinceInfo: { you: "SEN", population: "Nüfus", army: "Asker", defense: "Savunma", production: "Üretim" },
  contextMenu: { provinces: "Eyaletler", population: "Nüfus", capital: "Başkent", government: "Yönetim", economy: "Ekonomi", relation: "İlişkiler" },
  panel2: {
    noWarActive: "Şu anda aktif savaşınız bulunmuyor.",
    warHint: "Bir ülkenin eyaletine sağ tıklayıp\nDiplomasi → Savaş Aç seçeneğini kullanın.",
    activeWars: (n) => `Aktif Savaşlar (${n})`,
    soldiers: (n) => `⚔ ${n} birim`,
    provinces: (n) => `${n} eyalet`,
    governance: (n) => `Yönetim: ${n}`,
    comingSoon: "Yakında eklenecek",
  },
  store: {
    selectSourceFirst: "Önce kendi bölgenizi seçin",
    targetNotFound: "Hedef bölge bulunamadı",
    declareWarFirst: (iso3) => `Önce ${iso3} ülkesine savaş ilan etmelisiniz`,
  },
};

export const en: Translations = {
  locale: "en-US",
  lang: { tr: "Türkçe", en: "English" },
  menu: { newGame: "New Game", multiplayer: "Multiplayer", load: "Load", scenarios: "Scenarios", settings: "Settings", exit: "Exit" },
  settings: {
    title: "Settings", language: "Language", sound: "Sound", soundOn: "On", soundOff: "Off", volume: "Volume", testSound: "Test Sound", display: "Display", comingSoon: "Coming soon", close: "Close",
    graphics: "Graphics Quality", graphicsLow: "Low", graphicsMedium: "Medium", graphicsHigh: "High",
    fpsCap: "FPS Cap", fpsCapUnlimited: "Unlimited",
  },
  load: { title: "Load Saved Game", noSaves: "No saved games found.", delete: "Delete" },
  exit: { banned: "YOU HAVE BEEN BANNED", kicked: "YOU HAVE BEEN KICKED", bannedDesc: "The room admin has permanently banned you from this room.", kickedDesc: "The room admin has removed you from the room.", ok: "OK" },
  scenario: { title: "Select Scenario", modernWorld: "Modern World", modernWorldDesc: "Real world map with current borders.", play: "Play" },
  countrySelect: {
    title: "Select Country", selectFromMap: "Select a country from the map", play: "Play",
    settings: "Settings", fogOfWar: "Fog of War",
    fogOfWarDesc: "When on, you can't see the armies of countries you aren't at war with — only armies actively fighting you are visible.",
    difficulty: "Difficulty",
    diffEasy: "Easy", diffNormal: "Normal", diffHard: "Hard", diffVeryHard: "Very Hard",
    diffEasyDesc: "AI is less aggressive, tensions escalate slowly.",
    diffNormalDesc: "Balanced AI behaviour.",
    diffHardDesc: "AI is more aggressive, tensions escalate quickly.",
    diffVeryHardDesc: "AI is very aggressive and will attack even when slightly outgunned.",
  },
  mp: { title: "Multiplayer", createRoom: "Create Room", joinRoom: "Join Room" },
  createRoom: {
    title: "Create Room", yourName: "Your Name", roomName: "Room Name", passwordOptional: "Password (optional)", start: "Start", newGameOption: "Start a new game", noSaves: "No saved multiplayer games yet.", creating: "Creating...", create: "Create Room", roomNameDefault: "Room", playerNameDefault: "Player", createError: "Failed to create room",
    settings: "Settings", fogOfWar: "Fog of War",
    fogOfWarDesc: "When on, players can't see the armies of other players they aren't at war with.",
  },
  joinRoom: { title: "Join Room", yourName: "Your Name", searchRoom: "Search rooms...", noRooms: "No open rooms available.", players: "players", join: "Join", password: "Password", playerNameDefault: "Player", joinError: "Failed to join room" },
  lobby: { loading: "Loading room...", continued: "(continued from save)", players: "Players", ready: "Ready", notReady: "Not Ready", starting: "Starting...", start: "Start Game", playerLeft: "left the room", playerBanned: "was banned", transferAdmin: (name) => `Room ownership transferred to ${name}`, reclaimedAdmin: "Room ownership reclaimed", startError: "Failed to start game", openMenu: "Open lobby menu", closeMenu: "Close lobby menu", selectedCountries: "Selected Countries", gameMenu: "Game", leave: "Exit" },
  game: {
    selectCountryFirst: "You must select a country first.",
    attackFailed: "Attack Failed",
    months: ['January','February','March','April','May','June','July','August','September','October','November','December'],
    daysOfWeek: ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'],
    exitLabel: "Return to Main Menu",
  },
  diplomacy: { title: "Diplomacy", attack: "Declare War", attackActive: "War Ongoing", alliance: "Propose Alliance", allianceActive: "Break Alliance", breakAlliance: "Break Alliance", callAlly: "Call Ally to War", nonAggression: "Non-Aggression Pact", improve: "Improve Relations", insult: "Insult / Harm Relations", borderPass: "Request Border Passage", borderPassActive: "Border Passage Active ✓", ultimatum: "Send Ultimatum", actions: "Diplomatic Actions" },
  diplomacyToast: {
    attack:         { title: (n) => `⚔️ War Declared on ${n}!`,              desc: "Select your province and click an enemy province to attack." },
    alliance:       { title: (n) => `🤝 Alliance Proposed to ${n}`,          desc: "Offer sent. Relations will strengthen over time." },
    non_aggression: { title: (n) => `🕊️ Non-Aggression Pact with ${n}`,      desc: "Pact signed. Tensions will ease over time." },
    improve:        { title: (n) => `📈 Improving Relations with ${n}`,       desc: "Diplomatic contact initiated. Relations will improve." },
    insult:         { title: (n) => `💬 ${n} Insulted!`,                      desc: "Statement made. Relations will deteriorate over time." },
    border_pass:    { title: (n) => `🚶 Border Passage Request to ${n}`,      desc: "Request sent." },
    border_pass_granted: { title: (n) => `✅ ${n} Granted Border Passage`,    desc: "Your armies may freely move through this country's territory." },
    border_pass_denied:  { title: (n) => `❌ ${n} Refused the Request`,       desc: "This country is unwilling to grant passage right now. Improve relations and try again." },
    ultimatum:      { title: (n) => `📜 Ultimatum to ${n}`,                   desc: "Ultimatum delivered. Tensions escalating." },
  },
  relation: { ally: "Allied", friendly: "Friendly", neutral: "Neutral", tense: "Tense", hostile: "Hostile", war: "At War", score: "Relation Score", scale: "Relation Scale" },
  header: { treasury: "Treasury", population: "Population", diplomacy: "Diplomacy", army: "Army", oil: "Oil", pauseHostOnly: "Only the host can pause the game", speedHostOnly: "Only the host can change game speed" },
  panel: {
    menu: "Menu", save: "Save", settings: "Settings", country: "Country Settings", players: "Players", back: "Back",
    newSave: "Create New Save", overwriteLabel: "Overwrite", overwriteExisting: "Overwrite existing saves:", noSaves: "No saves yet — click above to create the first one.",
    savedNew: "New save created ✓", savedOverwrite: "Overwritten ✓",
    countryMapColor: "Country Map Color", colorDefault: "Default", colorChange: "Change color →", colorReset: "Reset to default color", colorNoMode: "Color change not available in this mode.",
    countryName: "Country Name", nameUpdated: "Country name updated ✓", apply: "Apply", reset: "Reset", nameNoMode: "Not available in this mode.",
    flag: "Flag", flagDefault: "Default", flagNoAlternative: "No alternative flags for this country.", flagNoMode: "Not available in this mode.",
    gameSpeed: "Game Speed", gameSpeedDesc: "Adjust game speed from 1x–5x using the top bar.", sound: "Sound", soundComingSoon: "Coming soon.",
    language: "Language", soundOn: "On", soundOff: "Off", volume: "Volume",
    graphics: "Graphics Quality", graphicsDesc: "If the map is stuttering, lower the quality — fewer animations and glow effects, better performance.",
    graphicsLow: "Low", graphicsMedium: "Medium", graphicsHigh: "High",
    fpsCap: "FPS Cap", fpsCapDesc: "Limits the max frame rate used while panning/zooming the map — a lower cap reduces stutter on slower computers.", fpsCapUnlimited: "Unlimited",
    reclaimAdmin: "Reclaim Admin", playersInRoom: "Players in Room", adminRequired: "You must be room admin to manage players.",
    transferAdmin: "Transfer Admin", kick: "Kick", ban: "Ban", me: "(You)",
    colorPickerTitle: "Pick Color", colorPickerReset: "Reset to default", colorPickerApply: "Apply",
    multiplayerSettings: "Multiplayer Settings", fogOfWar: "Fog of War",
    fogOfWarDesc: "When enabled, armies of players you are not at war with are hidden.",
  },
  tabs: { economy: "Economy", diplomacy: "Diplomacy", military: "Military", technology: "Technology", provinces: "Provinces" },
  eco: { treasury: "Treasury", gold: "Gold", income: "Income (monthly)", expenses: "Expenses (monthly)", balance: "Monthly Balance", agriculture: "Agriculture", trade: "Trade", total: "Total", army: "Army", management: "Management" },
  military: { totalSoldiers: "Total Soldiers", capacity: "Army Capacity", defense: "Defense", level: "Governance Level" },
  foreignPanel: {
    general: "General", diplomacy: "Diplomacy", info: "Info",
    activeWarWith: "Active War — With You",
    activeWarDesc: (name) => `We are at war with ${name}. Select your province on the map and click an enemy province to attack.`,
    peaceWith: "At Peace With You",
    peaceDesc: (name) => `No active war with ${name}. Use the General tab to declare war.`,
    activeWarsLabel: (name) => `${name.toUpperCase()}'S ACTIVE WARS`,
    noWars: "No active wars",
  },
  foreignInfo: { population: "Population", army: "Army", provinces: "Provinces", capital: "Capital", government: "Government", religion: "Religion", sect: "Denomination" },
  countryInfo: { noLeaderInfo: "No head of state information available.", toggleOpen: "Open info panel", toggleClose: "Close info panel", birthDate: "Date of Birth", country: "Country" },
  provinceInfo: { you: "YOU", population: "Population", army: "Army", defense: "Defense", production: "Production" },
  contextMenu: { provinces: "Provinces", population: "Population", capital: "Capital", government: "Government", economy: "Economy", relation: "Relations" },
  panel2: {
    noWarActive: "No active wars at the moment.",
    warHint: "Right-click a country's province and use\nDiplomacy → Declare War.",
    activeWars: (n) => `Active Wars (${n})`,
    soldiers: (n) => `⚔ ${n} units`,
    provinces: (n) => `${n} provinces`,
    governance: (n) => `Governance: ${n}`,
    comingSoon: "Coming soon",
  },
  store: {
    selectSourceFirst: "Select your own province first",
    targetNotFound: "Target province not found",
    declareWarFirst: (iso3) => `You must declare war on ${iso3} first`,
  },
};

export const translations: Record<Lang, Translations> = { tr, en };
