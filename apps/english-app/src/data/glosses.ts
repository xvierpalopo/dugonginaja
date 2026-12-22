import { hasTranslation, tr } from '@/lib/i18n';
import type { CourseId } from '@/lib/types';

/**
 * What each word means in its lesson sentence, in Indonesian. Keys are lower case, without punctuation.
 * The other app languages look the meanings up in `messages/content.*.json`.
 */
export const GLOSSES: Record<CourseId, Record<string, string>> = {
  en: {
    how: 'bagaimana', are: '(kata bantu)', you: 'kamu', doing: 'kabarnya', today: 'hari ini',
    could: 'bolehkah', i: 'saya', get: 'dapat', a: 'satu', glass: 'gelas', of: 'dari, berisi', water: 'air',
    nice: 'senang', to: 'ke, untuk', meet: 'bertemu', finally: 'akhirnya',
    am: 'adalah', from: 'dari', jakarta: 'Jakarta', indonesia: 'Indonesia',
    better: 'sebaiknya, lebih baik', learn: 'mempelajari', this: 'ini', phrase: 'frasa', carefully: 'baik-baik',
    please: 'tolong', speak: 'bicara', little: 'sedikit', slower: 'lebih pelan',
    thank: 'berterima kasih', so: 'sangat', much: 'banyak', for: 'untuk, karena', waiting: 'menunggu',
    excuse: 'permisi', me: 'saya', is: 'adalah', seat: 'kursi', free: 'kosong',
    never: 'jangan, tidak pernah', mind: 'dipikirkan', see: 'bertemu', later: 'nanti',
    would: 'ingin (sopan)', like: 'suka, mau', an: 'satu', iced: 'es', coffee: 'kopi',
    no: 'tanpa', sugar: 'gula', just: 'cukup', milk: 'susu',
    we: 'kami, kita', have: 'mendapat, punya', the: '(penunjuk)', bill: 'tagihan',
    my: 'saya (milik)', brother: 'saudara laki-laki', wakes: 'bangun', up: '(pasangan “wakes”)', very: 'sangat', early: 'pagi-pagi',
    usually: 'biasanya', eat: 'makan', dinner: 'makan malam', together: 'bersama',
    mother: 'ibu', cooks: 'memasak', rice: 'nasi', every: 'setiap', morning: 'pagi',
    long: 'lama', does: '(kata tanya)', train: 'kereta', take: 'memakan waktu',
    turn: 'belok', left: 'kiri', right: 'tepat', after: 'setelah', station: 'stasiun',
    where: 'di mana', can: 'bisa', buy: 'membeli', return: 'pulang-pergi', ticket: 'tiket',
    move: 'memindahkan', meeting: 'rapat', tomorrow: 'besok',
    will: 'akan', share: 'membagikan', notes: 'catatan', tonight: 'malam ini',
    let: 'biarkan', know: 'tahu', if: 'kalau', need: 'butuh', help: 'bantuan',
    think: 'berpikir, merasa', plan: 'rencana', works: 'berjalan',
    explain: 'menjelaskan', that: 'itu', part: 'bagian', again: 'lagi',
    sounds: 'kedengarannya', good: 'bagus', agree: 'setuju', with: 'dengan',
    ship: 'kapal', cheap: 'murah', sit: 'duduk', in: 'di, dalam', cat: 'kucing', has: 'punya', cup: 'cangkir', both: 'keduanya', father: 'ayah', there: 'di sana', too: 'juga', light: 'lampu', drive: 'menyetir', well: 'dengan baik', river: 'sungai', really: 'benar-benar',
    answer: 'jawaban', listen: 'dengarkan', half: 'setengah', hour: 'jam', it: 'itu', quiet: 'tenang', night: 'malam', walked: 'berjalan', and: 'dan', talked: 'mengobrol', she: 'dia (perempuan)', wanted: 'ingin', two: 'dua', tickets: 'tiket', he: 'dia (laki-laki)', plays: 'bermain', watches: 'menonton',
    one: 'satu', younger: 'lebih muda', been: 'sudah menjadi', friends: 'teman', years: 'tahun', cool: 'keren', serious: 'serius', way: 'jalan, cara', crazy: 'gila', do: 'melakukan', not: 'tidak, jangan', worry: 'khawatir', about: 'tentang', us: 'kami, kita', go: 'pergi',
    miss: 'rindu', still: 'masih', stay: 'tinggal', here: 'di sini', by: 'di dekat', side: 'sisi', feels: 'terasa', dream: 'mimpi', hold: 'peluk, pegang', close: 'dekat', dance: 'menari', everything: 'semuanya', fine: 'baik-baik saja',
  },
  ko: {
    안녕하세요: 'halo', 잘: 'dengan baik', 지내요: 'menjalani hari', 만나서: 'karena bertemu', 반가워요: 'senang',
    이름이: 'nama', 뭐예요: 'apa', 제: 'saya (milik)', 이름은: 'nama', 사라예요: 'adalah Sara',
    저는: 'saya', 인도네시아: 'Indonesia', 사람이에요: 'adalah orang', 정말: 'sungguh', 감사합니다: 'terima kasih',
    괜찮아요: 'tidak apa-apa', 늦어서: 'karena telat', 죄송합니다: 'maaf', 물: 'air', 좀: 'sedikit, tolong',
    주세요: 'tolong beri', 아메리카노: 'americano', 한: 'satu', 잔: 'gelas, cangkir', 계산해: 'menghitung',
    지금: 'sekarang', 배가: 'perut', 고파요: 'lapar', 오늘: 'hari ini', 날씨가: 'cuaca', 좋아요: 'bagus, suka',
    매일: 'setiap hari', 한국어를: 'bahasa Korea', 공부해요: 'belajar', 이거: 'ini', 얼마예요: 'berapa harganya',
    지하철역이: 'stasiun kereta bawah tanah', 어디예요: 'di mana', 여기에서: 'dari sini', 얼마나: 'berapa lama', 걸려요: 'memakan waktu',
    내일: 'besok', 시간: 'waktu', 있어요: 'ada', 세: 'tiga', 시에: 'pada jam', 만나요: 'bertemu',
    조금: 'sedikit', 늦을: 'telat', 것: 'hal', 같아요: 'sepertinya', 저도: 'saya juga', 그렇게: 'begitu', 생각해요: 'berpikir',
    천천히: 'pelan-pelan', 말해: 'bicara', 이: 'ini', 노래: 'lagu',
    아이: 'anak', 오이: 'timun', 우유: 'susu', 나무: 'pohon', 바다: 'laut', 가수: 'penyanyi', 한국: 'Korea', 사랑: 'cinta', 밥: 'nasi, makanan', 먹어요: 'makan', 커피: 'kopi', 오빠: 'kakak laki-laki', 진짜: 'benar-benar', 예뻐요: 'cantik', 음악: 'musik', 한국어: 'bahasa Korea', 같이: 'bersama', 가요: 'pergi',
    이분은: 'orang ini (sopan)', 저희: 'kami (sopan)', 어머니예요: 'adalah ibu', 남동생이: 'adik laki-laki', 명: '(hitungan orang)', 우리는: 'kami, kita', 친구예요: 'adalah teman', 대박: 'keren', 진짜요: 'benarkah', 말도: 'kata pun', 안: 'tidak', 돼요: 'bisa, jadi',
    파이팅: 'semangat', 힘내세요: 'yang kuat, ya', 걱정하지: 'khawatir', 마세요: 'jangan (sopan)', 보고: 'melihat, bertemu', 싶어요: 'ingin', 사랑해요: 'cinta', 내: 'saya (milik)', 곁에: 'di sisi', 있어: 'berada', 줘: 'tolong', 밤: 'malam', 꿈을: 'mimpi', 꿔요: 'bermimpi', 너와: 'denganmu', 함께라면: 'kalau bersama', 괜찮아: 'tidak apa-apa',
  },
  ja: {
    こんにちは: 'halo', おはよう: 'selamat pagi', ございます: '(bentuk sopan)', お元気: 'sehat', です: 'adalah', か: '(tanda tanya)',
    お名前: 'nama', は: '(penanda topik)', 何: 'apa', 私: 'saya', サラ: 'Sara', インドネシア: 'Indonesia', から: 'dari', 来ました: 'datang',
    ありがとう: 'terima kasih', すみません: 'permisi, maaf', 遅れて: 'karena telat', ごめんなさい: 'maaf',
    水: 'air', を: '(penanda objek)', ください: 'tolong beri', コーヒー: 'kopi', 一つ: 'satu', お願いします: 'tolong', お会計: 'tagihan',
    お腹: 'perut', が: '(penanda subjek)', すきました: 'kosong, lapar', 今日: 'hari ini', 暑い: 'panas', ね: 'ya',
    毎日: 'setiap hari', 日本語: 'bahasa Jepang', 勉強します: 'belajar', 駅: 'stasiun', どこ: 'di mana', これ: 'ini', いくら: 'berapa harganya',
    右: 'kanan', に: 'ke, pada', 曲がって: 'belok', 明日: 'besok', 時間: 'waktu', あります: 'ada', 三時: 'jam tiga', 会いましょう: 'ayo bertemu',
    少し: 'sedikit', 遅れます: 'telat', も: 'juga', そう: 'begitu', 思います: 'berpikir', ゆっくり: 'pelan-pelan', 話して: 'bicara',
    この: 'ini', 歌: 'lagu', 好き: 'suka',
    あお: 'biru', いえ: 'rumah', いい: 'bagus', すし: 'sushi', くつ: 'sepatu', あさ: 'pagi', の: '(milik)', そら: 'langit', がっこう: 'sekolah', でんしゃ: 'kereta', きっぷ: 'tiket', カメラ: 'kamera', ケーキ: 'kue', アイス: 'es krim', 人: 'orang', 山: 'gunung', 日本: 'Jepang',
    こちら: 'ini (sopan)', 母: 'ibu', 弟: 'adik laki-laki', 一人: 'satu orang', います: 'ada', 私たち: 'kami, kita', 友達: 'teman', すごい: 'hebat', 本当: 'benar', まさか: 'tidak mungkin', 頑張って: 'semangat', 大丈夫: 'tidak apa-apa', だ: 'adalah', よ: '(penegas)', 一緒: 'bersama', 行こう: 'ayo pergi',
    会いたい: 'ingin bertemu', 大好き: 'sangat suka', ずっと: 'terus', そば: 'sisi', いて: 'tetaplah berada', 今夜: 'malam ini', 夢: 'mimpi', 見て: 'melihat', いる: 'sedang', 君: 'kamu', と: 'dengan, dan', なら: 'kalau',
  },
  /** Learned from other languages, so its words are the keys of their own translation. */
  id: {},
  fr: {
    me: 'saya', bonjour: 'halo', ça: 'itu, ini', va: 'berjalan', je: 'saya', "m'appelle": 'bernama', sara: 'Sara',
    enchanté: 'senang', de: '(penghubung)', vous: 'Anda', connaître: 'mengenal', merci: 'terima kasih', beaucoup: 'banyak',
    'excusez-moi': 'permisi', monsieur: 'Pak', parlez: 'bicaralah', plus: 'lebih', lentement: 'pelan', "s'il": 'jika', plaît: 'berkenan',
    voudrais: 'ingin', un: 'satu', café: 'kopi', "c'est": 'ini adalah', combien: 'berapa', où: 'di mana', est: 'berada', la: '(penunjuk)', gare: 'stasiun',
    le: '(penunjuk)', prêt: 'siap', ma: 'saya (milik)', clé: 'kunci', bon: 'baik, enak', pain: 'roti', mon: 'saya (milik)', enfant: 'anak', chante: 'bernyanyi', cinq: 'lima', ans: 'tahun', deux: 'dua', petits: 'kecil', chats: 'kucing', il: 'dia, itu', fait: 'membuat (cuaca)', chaud: 'panas', les: '(penunjuk)', amis: 'teman', arrivent: 'datang',
    'aidez-moi': 'bantu saya', suis: 'adalah', perdu: 'tersesat', "j'ai": 'saya punya', besoin: 'kebutuhan', "d'un": 'akan satu', médecin: 'dokter',
  },
  es: {
    hola: 'halo', cómo: 'bagaimana', estás: 'keadaanmu', me: 'saya', llamo: 'bernama', sara: 'Sara',
    mucho: 'banyak', gusto: 'kesenangan', en: 'dalam', conocerte: 'mengenalmu', muchas: 'banyak', gracias: 'terima kasih',
    perdón: 'maaf', no: 'tidak', entiendo: 'mengerti', más: 'lebih', despacio: 'pelan', por: 'demi', favor: 'tolong (por favor)',
    quiero: 'saya mau', un: 'satu', café: 'kopi', cuánto: 'berapa', cuesta: 'harganya', esto: 'ini', dónde: 'di mana', está: 'berada', el: '(penunjuk)', baño: 'toilet',
    la: '(penunjuk)', casa: 'rumah', azul: 'biru', té: 'teh', frío: 'dingin', mi: 'saya (milik)', mamá: 'ibu', canta: 'bernyanyi', niño: 'anak laki-laki', juega: 'bermain', josé: 'José', mañana: 'besok', llueve: 'hujan', perro: 'anjing', corre: 'berlari', hoy: 'hari ini', hace: 'membuat (cuaca)', calor: 'panas', pero: 'tapi', es: 'adalah', caro: 'mahal',
    ayúdeme: 'bantu saya', estoy: 'saya sedang', perdido: 'tersesat', necesito: 'saya butuh', médico: 'dokter',
  },
  de: {
    hallo: 'halo', wie: 'bagaimana', "geht's": 'kabarnya', ich: 'saya', heiße: 'bernama', sara: 'Sara',
    freut: 'menyenangkan', mich: 'saya', sie: 'Anda', kennenzulernen: 'berkenalan', vielen: 'banyak', dank: 'terima kasih',
    entschuldigung: 'permisi, maaf', darf: 'boleh', vorbei: 'lewat', bitte: 'tolong', sprechen: 'bicara', langsam: 'pelan',
    möchte: 'ingin', einen: 'satu', kaffee: 'kopi', was: 'apa', kostet: 'harganya', das: 'itu', wo: 'di mana', ist: 'berada', der: '(penunjuk)', bahnhof: 'stasiun',
    mädchen: 'gadis', hört: 'mendengarkan', musik: 'musik', fünf: 'lima', schöne: 'indah', tage: 'hari', die: '(penunjuk)', tür: 'pintu', grün: 'hijau', auch: 'juga', schiff: 'kapal', schnell: 'cepat', sieben: 'tujuh', straßen: 'jalan', wir: 'kami, kita', wohnen: 'tinggal', hier: 'di sini', vier: 'empat', vögel: 'burung', singen: 'bernyanyi', zwei: 'dua', kleine: 'kecil', zimmer: 'kamar',
    helfen: 'membantu', mir: 'saya', habe: '(kata bantu)', verlaufen: 'tersesat', brauche: 'butuh', arzt: 'dokter',
  },
  zh: {
    你好: 'halo', 你: 'kamu', 好: 'baik', 吗: '(tanda tanya)', 我: 'saya', 叫: 'bernama', 莎拉: 'Sara', 谢谢: 'terima kasih',
    对不起: 'maaf', 请: 'tolong', 说: 'bicara', 慢: 'pelan', 一点: 'sedikit', 要: 'mau', 一杯: 'satu gelas', 咖啡: 'kopi',
    这个: 'ini', 多少: 'berapa', 钱: 'uang', 车站: 'stasiun', 在: 'berada di', 哪里: 'mana',
    妈妈: 'ibu', 茶: 'teh', 不: 'tidak', 喝: 'minum', 中国: 'Tiongkok', 老师: 'guru', 他: 'dia (laki-laki)', 是: 'adalah', 七: 'tujuh', 小: 'kecil', 猫: 'kucing', 现在: 'sekarang', 几: 'berapa', 点: 'jam', 帮: 'bantu', 迷路: 'tersesat', 了: 'sudah', 需要: 'butuh', 医生: 'dokter',
  },
  it: {
    ciao: 'halo', come: 'bagaimana', stai: 'keadaanmu', mi: 'saya', chiamo: 'bernama', sara: 'Sara',
    piacere: 'senang', di: '(penghubung)', conoscerti: 'mengenalmu', grazie: 'terima kasih', mille: 'seribu, banyak',
    scusi: 'maaf', non: 'tidak', capisco: 'saya mengerti', può: 'bisa', parlare: 'bicara', più: 'lebih', piano: 'pelan',
    vorrei: 'saya ingin', un: 'satu', caffè: 'kopi', per: 'demi', favore: 'tolong (per favore)', quanto: 'berapa', costa: 'harganya', questo: 'ini',
    "dov'è": 'di mana', la: '(penunjuk)', stazione: 'stasiun',
    una: 'satu', cena: 'makan malam', calda: 'hangat', il: '(penunjuk)', gelato: 'es krim', è: 'adalah', buono: 'enak', che: 'apa', ora: 'jam', palla: 'bola', rossa: 'merah', nove: 'sembilan', nonni: 'kakek', mamma: 'ibu', mangia: 'makan', pizza: 'piza', famiglia: 'keluarga', dorme: 'tidur', ogni: 'setiap', giorno: 'hari', pesce: 'ikan', fresco: 'segar',
    aiuti: 'bantu', sono: 'adalah', perso: 'tersesat', ho: 'saya punya', bisogno: 'kebutuhan', medico: 'dokter',
  },
  ar: {
    مرحبًا: 'halo', كيف: 'bagaimana', حالك: 'kabarmu', اسمي: 'nama saya', سارة: 'Sara', شكرًا: 'terima kasih', جزيلًا: 'banyak',
    عفوًا: 'maaf', لا: 'tidak', أفهم: 'saya mengerti', تكلم: 'bicaralah', ببطء: 'pelan-pelan', من: 'dari', فضلك: 'tolong (من فضلك)',
    أريد: 'saya mau', قهوة: 'kopi', بكم: 'berapa harganya', هذا: 'ini', أين: 'di mana', المحطة: 'stasiun',
    باب: 'pintu', بيت: 'rumah', البيت: 'rumah itu', نور: 'cahaya', كبير: 'besar', كتاب: 'buku', حب: 'cinta', عين: 'mata', صباح: 'pagi', الخير: 'kebaikan', ساعدني: 'bantu saya', أنا: 'saya', تائه: 'tersesat', أحتاج: 'saya butuh', إلى: 'ke, akan', طبيب: 'dokter',
  },
  ru: {
    привет: 'halo', как: 'bagaimana', дела: 'kabar', меня: 'saya', зовут: 'dipanggil', сара: 'Sara', очень: 'sangat', приятно: 'senang',
    большое: 'besar, banyak', спасибо: 'terima kasih', извините: 'maaf', я: 'saya', не: 'tidak', понимаю: 'mengerti',
    говорите: 'bicaralah', медленнее: 'lebih pelan', пожалуйста: 'tolong', один: 'satu', кофе: 'kopi',
    сколько: 'berapa', это: 'ini', стоит: 'harganya', где: 'di mana', здесь: 'di sini', метро: 'metro',
    нос: 'hidung', ресторан: 'restoran', вот: 'ini dia', чай: 'teh', журнал: 'majalah', ещё: 'lagi', мы: 'kami, kita', мать: 'ibu', люблю: 'cinta', тебя: 'kamu', помогите: 'tolong bantu', заблудился: 'tersesat', мне: 'untuk saya', нужен: 'dibutuhkan', врач: 'dokter',
  },
  th: {
    สวัสดี: 'halo', ค่ะ: '(penutup sopan)', สบายดี: 'baik, sehat', ไหม: '(tanda tanya)', ฉัน: 'saya', ชื่อ: 'bernama', ซาร่า: 'Sara',
    ขอบคุณ: 'terima kasih', มาก: 'banyak', ขอโทษ: 'maaf', พูด: 'bicara', ช้าๆ: 'pelan-pelan', หน่อย: 'sedikit, tolong',
    ขอ: 'minta', กาแฟ: 'kopi', หนึ่ง: 'satu', แก้ว: 'gelas', อันนี้: 'ini', เท่าไหร่: 'berapa harganya', ห้องน้ำ: 'toilet', อยู่: 'berada', ที่ไหน: 'di mana',
    กา: 'gagak', มา: 'datang', แล้ว: 'sudah', เท: 'tuang', ปู: 'kepiting', ดี: 'bagus', ไม่: 'tidak', ข้าว: 'nasi', กิน: 'makan', ช่วย: 'bantu', ด้วย: '(memohon)', หลงทาง: 'tersesat', ต้องการ: 'butuh', หมอ: 'dokter',
  },
  pt: {
    oi: 'halo', tudo: 'semua', bem: 'baik', meu: 'saya (milik)', nome: 'nama', é: 'adalah', sara: 'Sara', prazer: 'senang', em: 'dalam', conhecer: 'mengenal', você: 'kamu',
    muito: 'banyak', obrigado: 'terima kasih', desculpe: 'maaf', não: 'tidak', entendi: 'saya mengerti', fale: 'bicaralah', mais: 'lebih', devagar: 'pelan',
    por: 'demi', favor: 'tolong (por favor)', eu: 'saya', queria: 'ingin', um: 'satu', café: 'kopi', quanto: 'berapa', custa: 'harganya', isso: 'ini, itu',
    onde: 'di mana', fica: 'berada', o: '(penunjuk)', banheiro: 'toilet',
    pão: 'roti', com: 'dengan', manteiga: 'mentega', a: '(penunjuk)', maçã: 'apel', boa: 'baik, enak', minha: 'saya (milik)', irmã: 'saudara perempuan', chegou: 'sudah datang', filho: 'anak laki-laki', dorme: 'tidur', chave: 'kunci', peixe: 'ikan', grande: 'besar', rio: 'sungai', lindo: 'indah', noite: 'malam', bom: 'baik', dia: 'hari', me: 'saya', ajude: 'bantu', estou: 'saya sedang', perdido: 'tersesat', preciso: 'saya butuh', de: '(penghubung)', médico: 'dokter',
  },
  nl: {
    hallo: 'halo', hoe: 'bagaimana', gaat: 'berjalan', het: 'itu', ik: 'saya', heet: 'bernama', sara: 'Sara', leuk: 'senang', je: 'kamu', te: 'untuk', ontmoeten: 'bertemu',
    dank: 'terima kasih', wel: '(penegas)', sorry: 'maaf', begrijp: 'mengerti', niet: 'tidak', kun: 'bisa', langzamer: 'lebih pelan', praten: 'bicara',
    wil: 'mau', graag: 'dengan senang hati', een: 'satu', koffie: 'kopi', hoeveel: 'berapa', kost: 'harganya', dit: 'ini', waar: 'di mana', is: 'berada', station: 'stasiun',
    goedemorgen: 'selamat pagi', allemaal: 'semuanya', groot: 'besar', schip: 'kapal', zie: 'melihat', de: '(penunjuk)', school: 'sekolah', mijn: 'saya (milik)', huis: 'rumah', klein: 'kecil', goed: 'baik, bagus', boek: 'buku', vijf: 'lima', koekjes: 'kue kering', man: 'pria', eet: 'makan', brood: 'roti', twee: 'dua', manen: 'bulan', raam: 'jendela', open: 'terbuka', help: 'bantu', me: 'saya', alstublieft: 'tolong (sopan)', ben: 'adalah', verdwaald: 'tersesat', heb: 'punya', dokter: 'dokter', nodig: 'butuh',
  },
  vi: {
    xin: 'mohon', chào: 'halo', bạn: 'kamu', khỏe: 'sehat', không: 'tidak; (tanda tanya)', tôi: 'saya', tên: 'nama', là: 'adalah', sara: 'Sara',
    cảm: 'merasa (cảm ơn: terima kasih)', ơn: 'budi (cảm ơn: terima kasih)', nhiều: 'banyak', lỗi: 'salah (xin lỗi: maaf)', hiểu: 'mengerti',
    làm: 'melakukan (làm ơn: tolong)', nói: 'bicara', chậm: 'pelan', lại: 'jadi, lagi', cho: 'beri', một: 'satu', ly: 'gelas', cà: '(cà phê) kopi', phê: '(cà phê) kopi',
    cái: 'benda', này: 'ini', bao: '(bao nhiêu) berapa', nhiêu: '(bao nhiêu) berapa', tiền: 'uang', nhà: 'bangunan', ga: 'stasiun', ở: 'di', đâu: 'mana',
    má: 'ibu', mua: 'membeli', cá: 'ikan', mẹ: 'ibu', đẹp: 'cantik, indah', quá: 'sekali', to: 'besar', cơm: 'nasi', ngon: 'enak', ăn: 'makan', phở: 'pho', trời: 'langit', mưa: 'hujan', rồi: 'sudah', đi: 'pergi', năm: 'lima', người: 'orang', nhanh: 'cepat', lên: 'naik, ayo', giúp: 'bantu', với: '(memohon)', bị: 'mengalami', lạc: 'tersesat', đường: 'jalan', cần: 'butuh', bác: '(bác sĩ) dokter', sĩ: '(bác sĩ) dokter',
  },
  tl: {
    kumusta: 'apa kabar', ka: 'kamu', ako: 'saya', si: '(sebelum nama orang)', sara: 'Sara', ikinagagalak: 'senang', kitang: 'saya kepadamu', makilala: 'mengenal',
    maraming: 'banyak', salamat: 'terima kasih', po: '(kata sopan)', pasensya: 'maaf', na: 'sudah, ya', pakibagalan: 'tolong pelankan', ang: '(penunjuk)', pagsasalita: 'cara bicara',
    isang: 'satu', kape: 'kopi', nga: 'tolong', magkano: 'berapa harganya', ito: 'ini', nasaan: 'di mana', istasyon: 'stasiun',
    bata: 'anak', mga: '(tanda jamak)', maganda: 'indah', kulay: 'warna', ng: '(penghubung)', langit: 'langit', gabi: 'malam', basa: 'basah', damit: 'baju', bukas: 'besok', umaga: 'pagi', kumakain: 'sedang makan', umiinom: 'sedang minum', siya: 'dia', tubig: 'air', tumatawa: 'sedang tertawa', lola: 'nenek', tulungan: 'bantu', ninyo: 'kalian, Anda', naliligaw: 'tersesat', kailangan: 'butuh', ko: 'saya', doktor: 'dokter',
  },
};

/** Thai vowel signs are part of the word, so only real punctuation is cut off. */
const EDGES = /^[^\p{L}\p{M}\p{N}]+|[^\p{L}\p{M}\p{N}]+$/gu;

export const bareWord = (word: string): string => word.normalize('NFC').replace(/’/g, "'").replace(EDGES, '').toLowerCase();

export function glossOf(courseId: CourseId, word: string): string | undefined {
  const course = GLOSSES[courseId];
  const key = bareWord(word);
  if (courseId === 'id') return hasTranslation(key) ? tr(key) : undefined;
  return Object.hasOwn(course, key) ? tr(course[key]) : undefined;
}
