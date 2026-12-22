import type { CourseId } from '@/lib/types';

/**
 * What each word means in its lesson sentence, in Indonesian. Keys are lower case, without punctuation.
 * The Indonesian course explains the formal word with its everyday version.
 */
const GLOSSES: Record<CourseId, Record<string, string>> = {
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
  },
  id: {
    selamat: '(dibuang)', pagi: 'pagi', bapak: 'Pak', apa: 'apa', kabar: 'kabar', anda: 'kamu', hari: 'hari', ini: 'ini',
    sudah: 'udah', lama: 'lama', kita: 'kita', tidak: 'nggak', bertemu: 'ketemu', nama: 'nama', saya: 'aku', rani: 'Rani',
    berasal: 'asalnya', dari: 'dari', surabaya: 'Surabaya', di: 'di', mana: 'mana', bekerja: 'kerja',
    terima: '(terima kasih) makasih', kasih: '(terima kasih) makasih', atas: 'buat', bantuan: 'bantuannya',
    mohon: 'tolong', maaf: 'maaf', keterlambatan: 'telatnya', permisi: 'permisi', bolehkah: 'boleh nggak', lewat: 'lewat',
    ingin: 'mau', memesan: 'pesan', nasi: 'nasi', goreng: 'goreng', apakah: '(dibuang)', makanan: 'makanan', pedas: 'pedes',
    tolong: 'tolong', jangan: 'jangan', terlalu: 'kebanyakan', manis: 'manis', makan: 'makan', sedang: 'lagi', perjalanan: 'jalan',
    sangat: 'banget', lelah: 'capek', halte: 'halte', bus: 'bus', terdekat: 'yang paling deket', berapa: 'berapa', harga: 'harganya', barang: 'barang',
    berhenti: 'setop', depan: 'depan', tunggu: 'tunggu', sebentar: 'bentar', bisakah: 'bisa nggak', rapatnya: 'rapatnya', ditunda: 'diundur',
    akan: 'bakal', mengirimkan: 'kirim', dokumennya: 'filenya', besok: 'besok', setuju: 'setuju', dengan: 'sama', pendapat: 'kata, pendapat',
    menurut: 'kata, kayaknya', kurang: 'kurang', tepat: 'pas', mengetahui: 'tahu', hal: 'soal', itu: 'itu',
  },
  fr: {
    bonjour: 'halo', ça: 'itu, ini', va: 'berjalan', je: 'saya', "m'appelle": 'bernama', sara: 'Sara',
    enchanté: 'senang', de: '(penghubung)', vous: 'Anda', connaître: 'mengenal', merci: 'terima kasih', beaucoup: 'banyak',
    'excusez-moi': 'permisi', monsieur: 'Pak', parlez: 'bicaralah', plus: 'lebih', lentement: 'pelan', "s'il": 'jika', plaît: 'berkenan',
    voudrais: 'ingin', un: 'satu', café: 'kopi', "c'est": 'ini adalah', combien: 'berapa', où: 'di mana', est: 'berada', la: '(penunjuk)', gare: 'stasiun',
  },
  es: {
    hola: 'halo', cómo: 'bagaimana', estás: 'keadaanmu', me: 'saya', llamo: 'bernama', sara: 'Sara',
    mucho: 'banyak', gusto: 'kesenangan', en: 'dalam', conocerte: 'mengenalmu', muchas: 'banyak', gracias: 'terima kasih',
    perdón: 'maaf', no: 'tidak', entiendo: 'mengerti', más: 'lebih', despacio: 'pelan', por: 'demi', favor: 'tolong (por favor)',
    quiero: 'saya mau', un: 'satu', café: 'kopi', cuánto: 'berapa', cuesta: 'harganya', esto: 'ini', dónde: 'di mana', está: 'berada', el: '(penunjuk)', baño: 'toilet',
  },
  de: {
    hallo: 'halo', wie: 'bagaimana', "geht's": 'kabarnya', ich: 'saya', heiße: 'bernama', sara: 'Sara',
    freut: 'menyenangkan', mich: 'saya', sie: 'Anda', kennenzulernen: 'berkenalan', vielen: 'banyak', dank: 'terima kasih',
    entschuldigung: 'permisi, maaf', darf: 'boleh', vorbei: 'lewat', bitte: 'tolong', sprechen: 'bicara', langsam: 'pelan',
    möchte: 'ingin', einen: 'satu', kaffee: 'kopi', was: 'apa', kostet: 'harganya', das: 'itu', wo: 'di mana', ist: 'berada', der: '(penunjuk)', bahnhof: 'stasiun',
  },
  zh: {
    你好: 'halo', 你: 'kamu', 好: 'baik', 吗: '(tanda tanya)', 我: 'saya', 叫: 'bernama', 莎拉: 'Sara', 谢谢: 'terima kasih',
    对不起: 'maaf', 请: 'tolong', 说: 'bicara', 慢: 'pelan', 一点: 'sedikit', 要: 'mau', 一杯: 'satu gelas', 咖啡: 'kopi',
    这个: 'ini', 多少: 'berapa', 钱: 'uang', 车站: 'stasiun', 在: 'berada di', 哪里: 'mana',
  },
  it: {
    ciao: 'halo', come: 'bagaimana', stai: 'keadaanmu', mi: 'saya', chiamo: 'bernama', sara: 'Sara',
    piacere: 'senang', di: '(penghubung)', conoscerti: 'mengenalmu', grazie: 'terima kasih', mille: 'seribu, banyak',
    scusi: 'maaf', non: 'tidak', capisco: 'saya mengerti', può: 'bisa', parlare: 'bicara', più: 'lebih', piano: 'pelan',
    vorrei: 'saya ingin', un: 'satu', caffè: 'kopi', per: 'demi', favore: 'tolong (per favore)', quanto: 'berapa', costa: 'harganya', questo: 'ini',
    "dov'è": 'di mana', la: '(penunjuk)', stazione: 'stasiun',
  },
  ar: {
    مرحبًا: 'halo', كيف: 'bagaimana', حالك: 'kabarmu', اسمي: 'nama saya', سارة: 'Sara', شكرًا: 'terima kasih', جزيلًا: 'banyak',
    عفوًا: 'maaf', لا: 'tidak', أفهم: 'saya mengerti', تكلم: 'bicaralah', ببطء: 'pelan-pelan', من: 'dari', فضلك: 'tolong (من فضلك)',
    أريد: 'saya mau', قهوة: 'kopi', بكم: 'berapa harganya', هذا: 'ini', أين: 'di mana', المحطة: 'stasiun',
  },
  ru: {
    привет: 'halo', как: 'bagaimana', дела: 'kabar', меня: 'saya', зовут: 'dipanggil', сара: 'Sara', очень: 'sangat', приятно: 'senang',
    большое: 'besar, banyak', спасибо: 'terima kasih', извините: 'maaf', я: 'saya', не: 'tidak', понимаю: 'mengerti',
    говорите: 'bicaralah', медленнее: 'lebih pelan', пожалуйста: 'tolong', один: 'satu', кофе: 'kopi',
    сколько: 'berapa', это: 'ini', стоит: 'harganya', где: 'di mana', здесь: 'di sini', метро: 'metro',
  },
  th: {
    สวัสดี: 'halo', ค่ะ: '(penutup sopan)', สบายดี: 'baik, sehat', ไหม: '(tanda tanya)', ฉัน: 'saya', ชื่อ: 'bernama', ซาร่า: 'Sara',
    ขอบคุณ: 'terima kasih', มาก: 'banyak', ขอโทษ: 'maaf', พูด: 'bicara', ช้าๆ: 'pelan-pelan', หน่อย: 'sedikit, tolong',
    ขอ: 'minta', กาแฟ: 'kopi', หนึ่ง: 'satu', แก้ว: 'gelas', อันนี้: 'ini', เท่าไหร่: 'berapa harganya', ห้องน้ำ: 'toilet', อยู่: 'berada', ที่ไหน: 'di mana',
  },
  pt: {
    oi: 'halo', tudo: 'semua', bem: 'baik', meu: 'saya (milik)', nome: 'nama', é: 'adalah', sara: 'Sara', prazer: 'senang', em: 'dalam', conhecer: 'mengenal', você: 'kamu',
    muito: 'banyak', obrigado: 'terima kasih', desculpe: 'maaf', não: 'tidak', entendi: 'saya mengerti', fale: 'bicaralah', mais: 'lebih', devagar: 'pelan',
    por: 'demi', favor: 'tolong (por favor)', eu: 'saya', queria: 'ingin', um: 'satu', café: 'kopi', quanto: 'berapa', custa: 'harganya', isso: 'ini, itu',
    onde: 'di mana', fica: 'berada', o: '(penunjuk)', banheiro: 'toilet',
  },
  nl: {
    hallo: 'halo', hoe: 'bagaimana', gaat: 'berjalan', het: 'itu', ik: 'saya', heet: 'bernama', sara: 'Sara', leuk: 'senang', je: 'kamu', te: 'untuk', ontmoeten: 'bertemu',
    dank: 'terima kasih', wel: '(penegas)', sorry: 'maaf', begrijp: 'mengerti', niet: 'tidak', kun: 'bisa', langzamer: 'lebih pelan', praten: 'bicara',
    wil: 'mau', graag: 'dengan senang hati', een: 'satu', koffie: 'kopi', hoeveel: 'berapa', kost: 'harganya', dit: 'ini', waar: 'di mana', is: 'berada', station: 'stasiun',
  },
  vi: {
    xin: 'mohon', chào: 'halo', bạn: 'kamu', khỏe: 'sehat', không: 'tidak; (tanda tanya)', tôi: 'saya', tên: 'nama', là: 'adalah', sara: 'Sara',
    cảm: 'merasa (cảm ơn: terima kasih)', ơn: 'budi (cảm ơn: terima kasih)', nhiều: 'banyak', lỗi: 'salah (xin lỗi: maaf)', hiểu: 'mengerti',
    làm: 'melakukan (làm ơn: tolong)', nói: 'bicara', chậm: 'pelan', lại: 'jadi, lagi', cho: 'beri', một: 'satu', ly: 'gelas', cà: '(cà phê) kopi', phê: '(cà phê) kopi',
    cái: 'benda', này: 'ini', bao: '(bao nhiêu) berapa', nhiêu: '(bao nhiêu) berapa', tiền: 'uang', nhà: 'bangunan', ga: 'stasiun', ở: 'di', đâu: 'mana',
  },
  tl: {
    kumusta: 'apa kabar', ka: 'kamu', ako: 'saya', si: '(sebelum nama orang)', sara: 'Sara', ikinagagalak: 'senang', kitang: 'saya kepadamu', makilala: 'mengenal',
    maraming: 'banyak', salamat: 'terima kasih', po: '(kata sopan)', pasensya: 'maaf', na: 'sudah, ya', pakibagalan: 'tolong pelankan', ang: '(penunjuk)', pagsasalita: 'cara bicara',
    isang: 'satu', kape: 'kopi', nga: 'tolong', magkano: 'berapa harganya', ito: 'ini', nasaan: 'di mana', istasyon: 'stasiun',
  },
};

/** Thai vowel signs are part of the word, so only real punctuation is cut off. */
const EDGES = /^[^\p{L}\p{M}\p{N}]+|[^\p{L}\p{M}\p{N}]+$/gu;

export const bareWord = (word: string): string => word.normalize('NFC').replace(/’/g, "'").replace(EDGES, '').toLowerCase();

export function glossOf(courseId: CourseId, word: string): string | undefined {
  const course = GLOSSES[courseId];
  const key = bareWord(word);
  return Object.hasOwn(course, key) ? course[key] : undefined;
}
