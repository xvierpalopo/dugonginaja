import type { OrtSession } from '../ml/ort-runtime';
import { cachedFetchArrayBuffer } from '../asset-cache';
import { ENGINE_ASSET_PATHS } from '../asset-url';
import { loadOrt } from '../ml/ort-runtime';
import { isAcronymCandidate } from '../ml/acronym-classifier';
import entitiesJson from '../protected-entities.json';
import type { SourceToken } from '../types';

export const NER_FEATURE_DIM = 22;

const CURATED_ENTITIES = new Set<string>([
  ...entitiesJson.brands_objects,
  ...entitiesJson.artists_groups,
  ...entitiesJson.places,
  ...entitiesJson.person_names,
  ...entitiesJson.acronyms,
]);

const AMBIGUOUS_ENTITIES = new Set<string>(
  entitiesJson.ambiguous_allcaps_entities ?? []
);

const HONORIFIC_PREV = new Set([
  'mr', 'mr.', 'mrs', 'mrs.', 'ms', 'ms.', 'miss', 'dr', 'dr.', 'prof', 'prof.',
  'sir', 'madam', 'pak', 'bapak', 'bu', 'ibu', 'mas', 'mbak', 'kak', 'kakak',
  'bang', 'abang', 'om', 'tante', 'koh', 'ci', 'cece', 'koko', 'bung', 'nona',
]);

const HONORIFIC_NEXT = new Set([
  'san', 'chan', 'kun', 'sama', 'ssi', 'nim', 'oppa', 'hyung', 'unnie', 'noona',
  'jr', 'jr.', 'sr', 'sr.',
]);

// Strict location/media prepositions so generic words like "for Love" or "with You" never trigger NER
const PREP_LOC_MEDIA = new Set([
  'in', 'at', 'from', 'on', 'via',
  'di', 'ke', 'dari', 'pakai', 'pake', 'lewat', 'melalui',
  'nonton', 'dengar', 'dengerin', 'listen', 'listening', 'watch', 'watching', 'use', 'using',
]);

const STRICT_PLACE_PREP = new Set(['di', 'ke', 'in', 'at', 'from']);

const COMMON_SENTENCE_STARTERS = new Set([
  'the', 'a', 'an', 'i', 'you', 'he', 'she', 'it', 'we', 'they', 'my', 'your',
  'his', 'her', 'our', 'their', 'this', 'that', 'these', 'those', 'there', 'here',
  'give', 'take', 'make', 'let', 'just', 'because', 'if', 'when', 'while', 'where',
  'what', 'who', 'why', 'how', 'and', 'but', 'or', 'so', 'for', 'to', 'in', 'on',
  'at', 'by', 'with', 'from', 'of', 'promise', 'know', 'treat', 'hold', 'stay',
  "don't", "won't", "we'll", "i'm", "you're", "it's", "can't", 'never', 'always',
  'bonjour', 'bonsoir', 'merci', 'je', 'tu', 'il', 'elle', 'nous', 'vous', 'dans',
  'chaque', 'un', 'une', 'le', 'la', 'les', 'buenos', 'buenas', 'hola', 'gracias',
  'por', 'para', 'con', 'sobre', 'uber', 'über', 'ich', 'du', 'wir', 'der', 'die', 'das',
  'buongiorno', 'ciao', 'oggi', 'gue', 'gua', 'aku', 'saya', 'kamu',
  'mau', 'jangan', 'kalau', 'kalo', 'sudah', 'udah', 'tidak', 'gak', 'nggak',
]);

// Compact multilingual everyday vocabulary (EN/ID/FR/ES/DE/IT) minus unambiguous entities.
// Read directly by ml-training/train_ner.py for zero train-serve lexical skew.
const COMMON_WORDS_RAW = 'ab abandoned abbia abbiamo abend aber ability able about above abroad absence absolute absolutely abuse academic academy acara accept accepted access accident accord according accordo account accounts accurate accused achieve achieved achievement acid acqua acquired across act acting action actions active activities activity actor actors actress acts actual actually acuerdo ad ada adalah adam adanya add added adding addition additional address adds adesso administration administrative admit admitted adopted adult adults advance advanced advantage adventure advertising advice affairs affect affected afford afin afraid africa african after afternoon afterwards again against agama agar age aged agencies agency agent agents ages agit agli ago agree agreed agreement agricultural agriculture agua agung ah ahead ahli ahora ai aid aide ailleurs aim aime ainsi air aircraft airport akan akhir akhirnya aktif aku akun al alam alan alasan alat album alcohol alcune alcuni alexander algo alguien alguna algunas algunos alive all alla allah alle alleged allein allem allen aller allerdings alles allez alliance allo allora allow allowed allowing allows almeno almost alone along alongside alors already alright als also alte alten alter alternative although alto altra altre altri altro always am aman amazing amazon ambassador amendment american americans amerika amici amigo amigos amis among amor amore amount amounts amour an anak analysis anche ancien ancient ancora and anda andare andere anderen anders anderson andrew andy anfang angel anger anggota anglais angle angry animal animals ann anna anni anniversary anno announced annoying annual another ans answer answers antara ante antes anthony anti anxiety any anybody anymore anyone anything anyway anywhere ap apa apakah apalagi apapun apart apartment api aplikasi apoyo app apparently appeal appear appearance appeared appears appena apple application applications applied apply appointed appointment appreciate approach appropriate approval approved approximately apps april aprile arab arah arbeit arbeiten architecture are area areas argent argentina argue argued argument arizona arm armed arms army around arrest arrested arrival arrive arrived art arthur article articles articolo artikel artinya artist artists arts as asal asian aside ask asked asking asks asleep asli aspect aspects ass assault assembly assessment assets assez asshole assigned assist assistance assistant associate associated association assume assumed at atas atau ate athletes atlanta atlantic atmosphere attached attack attacked attacks attempt attempted attempts attend attended attention attitude attorney attractive attraverso au auch aucun aucune audience audio auf augen august aunque aura aurait aus ausserdem aussi austin australian autant author authorities authority authors auto automatic automatically autre autres aux avaient available avais avait avant avanti avec avenue aver average avere avete aveva avevo avez avoid avoir avons avrebbe avuto awal award awarded awards aware awareness away awesome awful ayah ayant ayo ayuda babies baby back background bad badan badly bag bagaimana bagi bagian bags bagus bahan bahasa bahkan bahwa baik bajo balance bald ball balls bambini ban band bands bangsa bangun bank banking banks banned bantuan banyak bar barang barat barely bars baru bas base baseball based basic basically basis basketball basta bastante bath bathroom battery battle batu bawa bawah bay bayern bbc bc be beach bear beat beating beau beaucoup beautiful beauty bebas beberapa became because become becomes becoming bed bedroom been beer before began begin beginning begins begitu begun behalf behavior behaviour behind bei beide beiden beim being beispiel bekannt bekerja bekommen belajar belakang beli belief believe believed believes believing bell bella belle bello belong below belt belum ben benar bench benda bene benefit benefits bentuk berada berani berapa berarti berasal berat berbagai berbeda berdasarkan berdiri bereits bergabung berharap berhasil berhenti berikan berikut berikutnya berita berjalan berkata bermain bernama berpikir bersama bertahan bertemu berubah berusaha besar besides besoin besok besonders besser best beste besten bestimmt bet better between beyond biar biasa biasanya bible bid bidang bien big bigger biggest bike bila bilang bild bill billion bills bin bintang bird birds birth birthday bis bisa bisher bishop bisnis bisogno bisschen bist bit bitch bitte black blame bleiben bleibt blind block blocks blog blood blow blue board boat bob bodies body bola boleh bomb bon bond bone bonne bonus book books boost border boring born boss boston both bother bottle bottom bought bound bowl box boy boyfriend boys brain branch brand braucht brazil bread break breakfast breaking breaks breast breath breathing brian bridge brief bright brilliant bring bringen bringing brings britain british bro broad broadcast broke broken brother brothers brought brown buah buat buddy budget buen buena bueno buenos build building buildings built buka bukan bukti buku bulan bullshit bumi bunch bunga buon buona bureau buried burn burning buruk burung bus bush business businesses busy but butter butterflies button butuh buy buying by bye bzw ca cabeza cabinet cable cada cake call calle called calling calls calm cambio cambridge came camera camino camp campaign campo campus can canada canadian cancer candidate candidates cannot cant cantik cap capable capacity capire capital capito capo captain capture captured car cara carbon card cards care career careful carefully cares cari carolina carried carry carrying cars carter cas casa case cases cash casi caso casos cast castle cat catch category catholic cats caught causa cause caused causes causing cazzo cd ce cela celebrate cell celle cells celui cent center centers central centre centro cents century ceo cepat cerca ceremony cerita certain certaines certainly certains certo ces cet cette ceux chain chair chairman challenge challenges chamber chambre champion champions championship chance chances change changed changes changing channel channels chapter chaque character characters charge charged charges charity charles chart chase chat che cheap check checked checking cheese chef chelsea chemical chemistry chest chez chi chicken chief chiesa child childhood children chinese chocolate choice choices choix choose choosing chose chosen choses christ christian christians christmas church ci ciao cierto cinco cinq cinque cinta circa circle circuit circumstances cities citizen citizens citra city ciudad civil claim claimed claims clark claro clase class classes classic clean cleaning clear clearly click client clients climate clinical clinton clock close closed closely closer closing clothes clothing cloud club clubs co coach coal coast coat coba cocok code coffee col cold collect collected collection college colonel color colorado colors colour columbia combat combination combined come comedy comes comfort comfortable comic coming command commander comme comment comments commerce commercial commission commissioner commitment committed committee common commonly communication communications communities community como companies company compare compared comparison compete competition competitive complete completed completely complex complicated components comprehensive compris compte computer comune comunque con concept concern concerned concerns concert concluded conclusion concrete condition conditions conduct conducted conference confidence confident confirm confirmed conflict confused congratulations congress connect connected connection conseil consent consequences conservative consider considered considering consiglio consistent consists constant constantly constitution construction consumer consumers consumption contact contain contained containing contains contemporary content contest context continue continued continues continuing conto contra contract contracts contrast contre contributed contro control controlled controls convention conversation convinced cook cooking cool cop copies cops copy core corner corpo corporate corporation corps correct corruption corso cosa cosas cose cost costs cotton could council count counter countries country county coup couple cours course courses court courts cousin cover coverage covered covering covers crack crap crash crazy cream create created creating creation creative credit credo creek creo crew cricket crime crimes criminal crisis critical criticism critics crois cross crossed crowd crown cry crying crystal cual cualquier cuando cuanto cuatro cuenta cuerpo cui cukup cultura cultural culture cuma cuore cup curious currency current currently custom customer customers cut cute cuts cutting cycle da dabei dad daddy dado daerah daftar dagli daher dai daily dal dalam dalla dallas dalle damage damaged damals damit damn dan dana danach dance dancing danger dangerous dank danke dann dans dapat dapatkan dar darah daran darauf dare darf dari daripada dark das dasar dass data datang date dates dati dating dato datos daughter dave davis davon davvero day daylight days dazu dc de dead deal dealing deals dean dear death deaths debate debe debido debt debut decade decades december decent decide decided decir decision decisions deck declared decline dedicated deep deeply defeat defence defend defense defensive defined definitely definition degli degree degrees dei dein deine deja dejar dekat del delay deliver delivered delivery della delle dello dem demand demande demands demasiado demi democracy democratic democrats den denen dengan denied denke denn dentro depan department depending depends depression depth depuis deputy der derecho derechos deren dernier des desa desarrollo describe described describes description desde desert deserve deshalb design designed designer designs desire desk despite dessen dessus destroy destroyed destruction detail detailed details determine determined detroit detto deutlich deutsch deutsche deutschen deutschland deux devant deve develop developed developing development devi device devices devo devrait dewa dewasa di dia diam diamond diberikan dibuat dice dicen dich dicho dick did die died diego dies diese diesem diesen dieser dieses diet dieu diferentes difference differences different difficile difficult digital digo digunakan dijo dikenal dilakukan dimana dimulai dinero dinner dio dios dir dire direct directed direction directly director directors direkt diri dirimu dirinya diritto dirty dis disappointed disaster discount discover discovered discovery discuss discussed discussion disease diseases disebut disini display distance distribution district dit ditemukan diverse diversi divided division divorce dna do doc doch doctor doctors document documents does dog dogs doing doit dokter dollar dollars domanda domestic don donald donc donde done donna donne donner dont door doors dopo dort dos double doubt doute dove dovrebbe down download downtown dozen dr draft dragon drama dramatic draw drawing drawn dream dreaming dreams drei dress dressed drew drink drinking drinks drive driven driver drivers driving droit drop dropped drove drug drugs drunk dry du dude duduk due duke dulu dumb dunia durante durch during dust dutch duty dying each ear earlier early earn earned ears earth easier easily east eastern easy eat eating eau eben ebenfalls ecco echt economic economics economy ed edge edition editor education educational edward effect effective effectively effects effet efficiency efficient effort efforts egal egg eggs egypt eher eigenen eigentlich eight eighteen eighty ein eine einem einen einer eines einfach einige einmal either ejemplo ekonomi el elected election elections electric electrical electricity electronic element elements eleven elite elizabeth ella elle elles ello ellos else elsewhere eltern em email embargo emergency emotional emotions empat empire employed employee employees employment empresa empty en enak encore encourage end ende ended ending endlich ends enemies enemy energy enfant enfants enfin enforcement engage engaged engine engineer engineering engineers engines english enjoy enjoyed enjoying enough ensemble ensuite ensure enter entered entering enterprise entertainment entire entirely entitled entonces entrance entre entreprise entry environment environmental epic episode episodes equal equally equipment equipo equivalent er era eran erano eres erhalten eric error erst erste ersten es esa esas escape escuela ese esempio eso esos especial especially espero essen essential essentially essere est esta estaba estaban establish established establishment estado estados estamos estar estas estate este estimated esto estos estoy et etc etwa etwas eu euch euro europa european eux eve even evening event events eventually ever every everybody everyday everyone everything everywhere evidence evil evolution ex exact exactly example examples excellent except exception exchange excited exciting exclusive excuse executive exemple exercise exhibition exist existence existing exists exit expand expansion expect expectations expected expecting expensive experience experienced experiences experiment expert experts explain explained explains explanation exposed exposure express expressed expression extended extension extensive extent external extra extraordinary extreme extremely eye eyes fa faccia faccio face faced facendo faces facilities facility facing fact factor factors factory facts fading fai fail failed failure fair faire fairly fais fait faith fajar fake fall fallen falling falls false falta famiglia familia familiar familie families famille family famous fan fancy fanno fans fantastic fantasy far fare farm farmers fashion fast faster fat fate father fatta fatti fatto fault faut favor favore favorite favourite fbi fear feature featured features featuring feb february fed federal fee feed feel feeling feelings feels fees feet fell fellow felt female females femme femmes festival few fiction field fields fifteen fifth fifty fight fighting figli figlio figure figured figures file filed files fill fille filled film films fils fin final finally finals finance financial find finde finden findet finding findings finds fine finger fingers finish finished fino fire fired firm firms first fish fishing fit fitness five fix fixed flag flash flat flight floor florida flow flower flowers fly flying focus focused fois folge folks follow followed following follows font food foods foot football for force forced forces ford foreign forest forever forevermore forget forgetting forgiving forgot forgotten form forma formal format formation forme formed former forms formula forse fort forte forth forty forum forward forza fosse foto fotos fought found foundation founded founder four fourteen fourth fox fra frage fragen frame francis francisco frank frau fraud frauen free freedom french frente frequency frequently fresh friday friend friendly friends friendship from front fruit ft fu fuck fucked fucking fue fuel fuera fueron fuerte fuerza full fully fun function functions fund funding funds funeral funny fuori further fut future gab gain gained gak gallery gambar game games gaming gang ganz ganze ganzen gap gar garden gary gas gate gauche gave gay gaya gear geben gefunden gegen gehen geht geld gemacht genau gender gene general generale generally generation genere genre gens gente genug genuine george georgia gerade german gerne gesagt geschichte gesehen gesellschaft get gets getting gewesen ghost giant gibt gift gifts gilt ging gioco giorni giorno girl girlfriend girls giro giugno giusto give given gives giving glad glass glaube gleich gli global glory go goal goals gobierno god gods goes going gol gold golden golf gone gonna good goods gordon gorgeous got gott gotta gotten gouvernement government governments governo governor grace gracias grade grado graduate gran grand grandes grandi grands grant granted grass grateful gratis gray grazie great greater greatest greek green grew grey gros gross grosse grossen ground grounds group groupe groups grow growing grown growth grund grupo gruppe gruppo guarantee guard guerra guerre guess guest guests guide guilty guitar gun gunakan guns guru gusta gut gute guten guy guys gym ha hab habe haben haber habla hablar hace hacen hacer hacia haciendo had haha hai hair hak hal half hall halt halten hampir han hand handed handle handling hands hang hanging hanno hanya happen happened happening happens happiness happy hard harder hardly harga hari harm harris harus has hasil hast hasta hat hate hati hatte hatten haus haut have having hay haya he head headed heading headquarters heads healing health healthcare healthy hear heard hearing heart heartbreak hearts heat heaven heavily heavy hecho height heisst held hell hello help helped helpful helping helps hemos hence henry her here heritage hero heroes herr herself heure heures heute hey hi hidden hide hidup hier high higher highest highly highway hijo hijos hilang hilfe hill hills him himself hin hingga hinter hip hire hired his histoire historia historic historical history hit hitam hits hitting hizo ho hoch hockey hola hold holding holds hole holes holiday hollywood holy hombre hombres home homes homme hommes honest honestly honey hong honor honour hook hop hope hopefully hopes hoping hora horas horrible horror horse horses hospital host hot hotel hour hours house household houses housing houston how howard however hoy http https hubungan huge hukum human humans hundred hundreds hungry hunt hunter hunting hurt husband ia iba ibu ice ich ici id idea ideal ideas identified identify identity idiot if ignore igual ihm ihn ihnen ihr ihre ihrem ihren ihrer ii iii ikan ikut il ill illegal illinois illness ilmu ils im image images imagine immediate immediately immer immigrants immigration impact importance important importante importe impossible impression impressive improve improved improvement improving in inc inch inches incident include included includes including incluso income increase increased increases increasing increasingly incredible incredibly indah indeed independence independent index indian indicate individual individuals industrial industries industry infatti influence info informasi information informazioni informed infrastructure ingat inggris ingin inginkan ini inilah initial initially initiative injured injuries injury inner innocent inoltre input ins insane inside insieme inspiration inspired installed instance instead institute institution institutions instructions insurance intelligence intended intense interest interested interesting interests interior internacional internal international internet interview interviews into introduce introduced introduction invece investigation investment invited involved involving io ir iran iraq ireland irish iron is islam islamic island islands israel israeli issue issued issues ist istri it italia italian italiana italiani italiano item items its itself itu itulah iv ive iya ja jack jackson jadi jahr jahre jahren jail jalan jam jamais jan jangan january japanese jaringan jasa jason jatuh jauh jawa jawab jay je jean jede jeden jeder jedoch jeff jelas jemand jenis jersey jesus jetzt jeu jeune jeunes jewish jews jika jim jimmy job jobs joe johnny johnson join joined joining joint joke jones jordan joseph josh jouer jour journal journalist journey jours joy jr jual juan judge judges juego juga juice juin julio july jumlah jump june junge junior junto jury just juste justice juta kabar kabupaten kadang kaki kalah kalau kali kalian kam kamar kami kamu kan kann kannst kansas kantor kapal kapan karena kasih kasus kata katanya kau kaum ke keadaan keamanan kebanyakan kecil kedua keep keeping keeps kegiatan kehidupan kehilangan kein keine keinen kekuatan kelas kelly kelompok keluar keluarga kematian kembali kemudian kenal kenapa kepada kepala kept keras kereta kerja kesalahan kesehatan kesempatan ketiga ketika ketua key keys khusus kick kicked kid kids kill killed killer killing kim kind kinda kinder kinds king kingdom kings kini kiss kissing kit kita kitchen klar kleine kleinen km knew knife knock know knowing knowledge known knows kommen kommt kondisi kong konnte kopf korean kota ku kuat kurang kurz la lab label labor labour lack ladies lado lady lagi lagu laid lain lainnya lake laki lakukan lalu lama land landing lands landscape lane lang lange langsung language languages large largely larger largest largo las lassen last late lately later latest latin latter laugh laughing launch launched laut lavoro law laws lawyer lawyers lay layer le lead leader leaders leadership leading leads league learn learned learning least leather leave leaves leaving leben lebih led lee left leg legacy legal legend legge legislation legs lei leicht leider length les less lesson lessons let lets letter letters letting letto letzte letzten leur leurs leute level levels lewat lewis ley li liberal library libre libro license lie liebe lieber liegt lies lieu lieutenant life lifetime lift liga light lights ligne lihat like liked likely likes lima limit limited limits line lines link linked links lips liquid lire list lista listed listen listening lists literally literature little live lived livello lives living livre ll llegar lo load loan loans local located location locations lock locked log logic loi loin lokasi lol long longer longtemps look looked looking looks loose lord loro lors lorsque los lose losing loss losses lost lot lots loud love loved lovely loves loving low lower lowest ltd luar luas luck lucky luego lugar luglio lui luke lunch lungo luogo lupa luxury luz lying lyrics ma maaf mac macam machen machine machines macht mad made madre mag magazine maggio maggior magic mai mail main mainly maintain maintained maintenance maintenant mais maison major majority maka makan makanan make makes makeup making mal malam male mampu man mana manage managed management manager managers managing manera mann manner mano mantan manufacturers manufacturing manusia many map maps marah march marine mark marked market marketing markets marks marriage married marry mars martin mary marzo mas masa masalah masih masing mass massive master masters masuk masyarakat mata match matches mate material materials math mati matin matt matter matters matthew mau maupun mawar max maximum may maybe mayor me meal mean meaning means meant meanwhile measure measures meat medal media medical medicine medio medios medium meet meeting meetings meets meglio mehr mehrere meilleur mein meine meinem meinen meiner meisten mejor mejores melakukan melalui melati melawan melihat memakai memang membantu membawa member memberi memberikan members membership membres membuat membutuhkan memilih memiliki meminta memorial memories memory mempunyai memutuskan men menang menarik mencapai mencari mencoba mendapat mendapatkan menemukan menerima mengalami mengambil mengapa mengatakan mengenai mengerti menggunakan mengikuti menikah meninggal meninggalkan meningkatkan menit menjadi menjaga meno menos menschen mental mention mentioned mentre menuju menulis menunggu menunjukkan menurut menyebabkan menyenangkan merah merasa merci merde mereka merely merupakan mes mese meses mesi mesin meski meskipun mess message messages met metal method methods mettre mexican mexico mezzo mi mia mich michigan mid middle midnight miedo miei mientras mierda mieux might migliore mike mil milano mile miles milik milioni military milk mill miller million millionen millions millones min mind minds mine minggu mini minimum mining minister ministre ministry minor minority minta minum minute minuten minutes minuti minutos mio mir mirror mis mise misma mismo miss missed missing mission mistake mistakes mit mix mixed mm mo mobil mobile mode model models modern modo moi moins mois molte molti molto mom moment momento moments mon monday monde mondo money monitor monster month monthly months mood moon moonlight moral more morgan morgen morning mort morte mortgage moscow most mostly mot mother motion motor mount mountain mountains mouth move moved movement movements moves movie movies moving moyen mr mrs ms mu much muchas mucho muchos muda mudah muerte mujer mujeres mulai multi multiple mum muncul mundial mundo mungkin murah murder muscle museum music musical musik musim musique muslim muslims muss musste must mutter muy my myself mystery na nach nachdem nacht nacional nada nadie nah naik naked nama namanya name named namen names namun nanti narrative narrow nasional nation national nations native natural naturally nature navy nazionale ne near nearby nearly neben necessarily necessary neck need needed needs negara negative negeri negli nehmen nei neighborhood nein neither nel nella nelle nello nemmeno nervous nessuno net network networks neu neue neuen never new newly news newspaper next nggak ni nice nicht nichts nick nie niemand niente night nights nilai nine nineteen ninety ninguna niveau nivel no nobody noch noche noi noise nom nombre nome nomor non none noone nor nord normal normally north northern nos nose nosotros nostra nostri nostro not notamment note noted notes nothing notice noticed notre notte nous nouveau nouvelle nouvelles nov novel november now nowhere nuclear nuestra nuestro nuestros nueva nuevo nuit nulla number numbers numero numerous nun nunca nuova nuovo nur nurse ny nya nyaman ob obama obat oben object objective objects obra observed obtain obtained obvious obviously occasion occasionally occhi occur occurred ocean oct october odd oder of off offensive offer offered offering offers office officer officers offices official officially officials oft often oggi ogni oh ohio ohne oil ojos ok okay oke olahraga old older oleh oltre olympic olympics on once one ones online only ont onto op open opened opening opens operasi operate operated operating operation operations opinion opinions opportunities opportunity opposed opposite opposition option options or ora orang orange orden order ordered orders ordinary ordre ore organic organisation organization organizations organized origin original originally ormai ort os other others otherwise otra otras otro otros ottobre ou ought oui our ourselves out outcome output outside outstanding over overall own owned owner owners ownership oxford pa paar pace pacific pack package pada padre paese page pages pagi paid pain paint painted painting pair pak pakai pakistan palabras palace paling pan panas panel panjang pantai pants paper papers par para parce parece parent parents parfois park parking parla parlare parle parler parliament parmi parola parole part parte parti participants participate particolare particular particularly partido partie parties partir partito partner partners partnership parts party pas pasa pasado pasangan pasar paso pass passato passe passed passenger passer passes passing passion past pasti path patient patients patrick pattern patterns paul pay paying payment payments pays paz pc peace peak peduli peine pekerjaan pemain pembangunan pemerintah pen penalty pendant pendidikan pennsylvania pensar pense penso penting penuh people per perang percaya percent percentage perempuan perfect perfectly perform performance performed performing pergi perhaps period periodo perjalanan perlu permainan permanent permet permission pernah pero person persona personal personality personally personas persone personne personnel personnes persons perspective pertama pertandingan pertanyaan perubahan perusahaan pesan pesawat pet peter petit petite peu peur peut peuvent peux phase phil philadelphia philosophy phone phones photo photography photos physical physics piace piano pick picked picking picture pictures piece pieces pierre pihak pikiran pilihan pilot pink pitch place placed places plain plan plane planet planned planning plans plant plants plastic plate platform platz play played player players playing plays please pleased pleasure plein plenty plot plus plusieurs pm po pochi pocket podemos poder poetry poi point pointed points police policies policy polisi politica political politicians politics politik politique polizei poll poner pool poor pop pope popular population por porn porque port porta porte portion posible posisi position positions positive possa possession possibile possibility possible possibly posso possono post posted posting posto posts pot potential potentially potrebbe pounds pour pourquoi pourrait pouvoir poverty power powerful powers pp practical practice practices pray prayer pre prefer preferred pregnant pregunta premier prend prendere prendre prepare prepared presence present presente presented presents presiden president presidente presidential preso presque press presso pressure pretty prevent previous previously pria pribadi price prices pride prima primarily primary prime primer primera primero primo prince princess principal principles print printed prior priority pris prison prisoners privacy private prix prize pro probably problem problema problemas problemi problems procedure procedures proceso process processes processing produce produced producer producing product production products produk professional professor profile profit profits progetto program programa programme programming programs progress project projects projet promise promised promote promotion proof proper properly properties property proposal proposed propria proprio proses protect protected protection protein protest proud prova prove proved provide provided provides providing province proyecto pt pu pubblicato pubblico public publication published publishing pueblo pueda puede pueden puedes puedo pues puesto puis pula pulang pulau pull pulled pulling pun punto punya puoi purchase purchased pure purpose purposes pusat push pushed pushing put putih putra putri puts putting qu qualche qualcosa qualcuno quale quali qualified quality qualsiasi quand quando quanto quarter quasi quatre quattro que queda queen quei quel quella quelle quelli quello quelque quelques questa queste questi question questions questo qui quick quickly quien quienes quiere quieren quieres quiero quiet quindi quit quite quoi quote race races racing racist radio ragazza ragazzi ragione rail railway rain rainbow raindrop raise raised raising raison raja rakyat ran random range rank ranked rape rapid rapport rare rarely rasa rasanya rata rate rates rather rating ratio raw ray re reach reached reaching reaction read readers reading ready real realidad reality realize realized really realmente rear reason reasonable reasons recall receive received receiving recent recently recherche recht recognition recognize recognized recommend recommended record recorded recording records recovery red reduce reduced reducing reduction refer reference references referred referring reflect reform refuse refused regard regarding regardless region regional regions register registered regret regular regularly regulation regulations rejected related relations relationship relationships relative relatively release released relevant relief religion religious remain remained remaining remains remember remind remote removal remove removed rent rep repair repeat replace replaced replacement reply report reported reporter reporting reports represent representative representatives represented representing represents republic republican republicans reputation request require required requirements requires rescue research researchers reserve residence resident residents resistance resmi resolution resort resource resources respect respectively respecto respond response responsibility responsible rest restaurant reste result resulted resulting results retail retired retirement retour return returned returning returns reveal revealed revenue reverse review reviews revolution rey rice ricerca rich richard richtig rid ride ridiculous riding rien right rights ring rise rising risk risks rispetto river road roads rob robert rock rocks roger role roles roll rolling roman romantic roof room rooms root rose ross rough roughly round route routine row royal rp ruang rue rugby rule rules rumah run rund running runs rural rush russia russian ryan sa saat sabe saber sabes sache sad safe safety sagen sagt sagte said saint sais saison sait saja sake sakit salah salary sale sales saling salir salt salud sam sama same sampai sample san sana sand sang sangat sans santa sapere saranno sarebbe sat satu satunya saturday saudara save saved saving savings savoir saw say saya sayang saying says scale scared scary scene scenes schedule scheduled scheint scheme schnell schon school schools schreiben schule schwer science sciences scientific scientists score scored scores scoring scotland scott scottish screaming screen script scritto scuola se sea search searching season seasons seat seats sebab sebagai sebagian sebanyak sebelah sebelum sebelumnya sebenarnya sebesar sebuah secara second seconda secondary secondo seconds secret secretary section sections sector secure security sedang sedangkan sedikit see seed seeing seek seeking seem seemed seems seen sees segala segera seguir seguito segunda segundo seguridad seguro sehat sehen sehingga sehr sei sein seine seinem seinen seiner seit seite sejak sejarah sekali sekarang sekitar sekolah selain selalu selama selamat selanjutnya selatan selbst select selected selection selesai self sell selling selon seluruh semaine semakin semana semble sembra sementara semi semoga sempre sempurna semua semuanya senang senate senator send sending sendiri senior sens sense sensitive senso sent sentence sentido senza seorang sepanjang separate seperti sept september septembre sequence ser sera serait serie series sering serious seriously serius seront serta serve served server serves service services servicio servicios serving servizio ses seseorang session sessions sesuai sesuatu set setelah setiap sets settembre settimana setting settle settled settlement seul seule seulement seven seventeen seventy several severe sex sexual sexy shadow shaking shall shame shape shaped share shared shares sharing sharp she sheet shell shift shining ship shipping ships shirt shit shock shoes shoot shooting shop shopping short shortly shot shots should shoulder show showed shower showing shown shows shut si sia siamo siano siap siapa sich sicher sick sicurezza side sides sido sie sieht siempre siendo siento siete sight sign signal signed significant significantly signing signs sigue siguiente sih silahkan silence silent silly silver similar simon simple simply sin since sind sing singer singing single singles sini sino sir sisi sistem sistema sister sisters sit site sites sitio sito sitting situation situations situazione situs six sixteen sixth sixty size skill skills skin sky sleep sleeping slightly slow slowly sma small smaller smart smell smile smiling smith smoke smoking smooth snow so soal sobre soccer social sociales sociedad society sofort soft software sogar soil soir soit solar solche sold soldi soldier soldiers solid soll sollen sollte sollten solo solution solutions solve some somebody someday somehow someone something sometimes somewhat somewhere sommes somos son sondern song songs sono sons sonst sont soon soprattutto sorry sort sosial sotto sought soul sound sounds source sources sous south southern souvent soviet sowie soy space spanish spd speak speaker speaking speaks special species specific specifically speech speed spell spend spending spent spesso spiel spielen spin spirit spiritual split spoke spoken sport sports spot spread spring squad square st sta stable stadium stadt staff stage stages stai stand standard standards standing stands stanno star stark starlight stars start started starting starts stata state stated statement statements states stati station stations statistics stato statt status stay stayed staying steal steam steel stehen steht stellen step stephen steps stessa stesso steve stick still sto stock stolen stomach stone stood stop stopped stops storage store stores storia stories storm story strada straight strange strasse strategic strategy stream street streets strength stress stretch strike string strip strong stronger strongly struck structure structures struggle stuck student students studied studies studio study studying stuff stunden stupid style su sua suara suatu sub subito subject subjects subsequent success successful successfully successo such suck sucks sud sudah sudden suddenly sue suerte suffer suffered suffering sugar suggest suggested suggests sui suicide suis suit suitable suite sujet suka sukses sul sulit sulla sulle sumber summary summer sun sunday sunshine suo suoi super superior supplies supply support supported supporters supporting supports suppose supposed supreme sur surat sure surely surface surgery surprise surprised surrounded surrounding surtout survey survival survive surya sus suspect swear sweden sweet swimming switch sword symptoms syria system systems ta table tadi tag tage tahu tahun tak take taken takes taking takut tal tale talent talk talked talking talks tall tan tanah tanda tangan tanggal tank tanpa tant tanto tape tapi tard tarde target task taste tau taught tax taxes te tea teach teacher teachers teaching team teams tear tears tech technical technique techniques technology teeth teil teknologi telah telephone television tell tellement telling tells tema teman tempat temperature temple tempo temporary temps ten tend tenemos tener tengah tengo tennis tentang tentu tepat terakhir terbaik terbaru terdapat terhadap terima terjadi terkait terkenal terlalu terlihat term termasuk terms ternyata terra terre terrible territory terrorist tersebut terus terutama tes test testa tested testing tests tetap tetapi text than thank thanks that thats the theater theatre their them thema theme themselves then theory therapy there therefore these they thick thin thing things think thinking thinks third thirteen thirty this tho thomas those though thought thoughts thousand thousands thread threat threatened three threw through throughout throw throwing thrown thursday thus ti tiba ticket tickets tidak tidur tie tied tiempo tiene tienen tienes tierra ties tiga tight tiket till tim time times timur tinggal tinggi tingkat tiny tip tipo tips tired title titles titolo titre to toda todas today todo todos together toi told tolong tom tomar tomorrow ton tone tongue tonight tons tony too took tool tools top topic toronto total totally touch tough toujours tour tournament tous tout toute toutes toward towards tower town towns tra trabajo track tracks trade trading tradition traditional traffic trail train trained training trans transfer transferred transition translation transport transportation tras trash trata tratta travail travel tre treasure treat treated treatment tree trees treffen trend tres trial trick tried tries trip trois troops trop troppo trotzdem trouble trouve trouver trova trovare truc truck true truly trump trust truth try trying tu tua tube tubuh tuesday tugas tuhan tujuan tulus tun tunggu tuo turkey turn turned turning turns turun tus tutta tuttavia tutte tutti tutto tuvo tv twelve twenty twice two type types typical typically uang udara ugly uhr ulang ultimate ultimately um umum umumnya un una unable unas uncle und under understand understanding understood une unfortunately unica unico unidos union unique unis unit united units universal universe universidad universities university unknown unless unlike uno unos uns unser unsere unserer unter unternehmen until untuk unusual uomini uomo up update updated upon upper ups upset urban us usaha use used useful user users uses usia using uso usted usual usually utama utara va vacation vais valid valley valuable value values vamos van varias variety varios various vas vast ve veces vedere vedo vegas vehicle vehicles vengono veo ver verdad vero vers version versions verso very veut veux vez vi via vice victim victims victoria victory vida video videos vie viel viele vielen vielleicht viene vient vier view views village ville violence violent virgin virginia virus visible vision visit visited visiting visitors vista visto visual vita vital vite vivir voce voglio voi voice voices voir vois voit voix vol volta volte volume vom von vont vor vorrei vos vote voted voters votes voting votre vous voy vrai vraiment vs vu vue vuoi vuole wage wait waiting wajah wake waking waktu walaupun wales walk walked walker walking wall walls walter wanita wanna want wanted wanting wants war ward waren warga warm warna warning wars warum was wash washington wasser waste watch watched watching water waters wave waves way wayne ways we weak wealth weapon weapons wear wearing weather web website wedding wednesday week weekend weekly weeks weg wegen weight weil weird weiss weit weiter weitere welche welcome welfare well welt wenig weniger wenn went wer werde werden were west western wet what whatever wheel when whenever where whereas wherever whether which while whilst white who whoever whole whom whose why wichtig wide widely wie wieder wife wilayah wild will william williams willing wilson win wind window windows wine wing wings winner winners winning wins winter wir wird wire wirklich wisconsin wise wish wishes wissen with within without witness wo woche wochen wohl wolf wollen wollte woman women won wonder wonderful wondering wood woods word worden words work worked worker workers working works world worldwide worried worry worse worst worth would wow write writer writers writes writing written wrong wrote wurde wurden ya yah yaitu yakin yang yard yards yeah year years yellow yep yes yesterday yet yeux yo you young younger your yours yourself youth zealand zeigen zeigt zeit zero zona zone zu zum zur zusammen zwar zwei zweiten zwischen';
const COMMON_WORDS = new Set<string>(COMMON_WORDS_RAW.split(' '));

let nerSessionPromise: Promise<OrtSession> | null = null;

async function getNerSession(): Promise<OrtSession> {
  if (!nerSessionPromise) {
    nerSessionPromise = (async () => {
      const [modelBuffer, ort] = await Promise.all([
        cachedFetchArrayBuffer(ENGINE_ASSET_PATHS.entityNer),
        loadOrt(),
      ]);
      return ort.InferenceSession.create(new Uint8Array(modelBuffer), {
        executionProviders: ['wasm'],
      });
    })();
  }
  return nerSessionPromise;
}

const CONTRACTION_SUFFIX_RE = /(?:'s|n't|'t|'re|'ve|'ll|'d|'m)$/i;
const STEM_SUFFIXES = ['ings', 'ing', 'ness', 'ment', 'less', 'ful', 'est', 'ers', 'er', 'ed', 'ly', 'es', 's'];

function normalizeEntityLookup(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[’‘`]/g, "'")
    .replace(/'s$/i, '')
    .replace(/^[^a-z0-9]+|[^a-z0-9]+$/g, '');
}

function stripDiacriticsLower(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z]/g, '');
}

export function isCommonWord(cleanLower: string): boolean {
  const ascii = stripDiacriticsLower(cleanLower);
  if (!ascii) return false;
  return COMMON_WORDS.has(ascii) || COMMON_SENTENCE_STARTERS.has(cleanLower);
}

export function isCommonWordStem(cleanLower: string): boolean {
  const ascii = stripDiacriticsLower(cleanLower);
  if (!ascii) return false;
  if (COMMON_WORDS.has(ascii)) return true;
  for (const suf of STEM_SUFFIXES) {
    if (ascii.length > suf.length + 2 && ascii.endsWith(suf)) {
      const stem = ascii.slice(0, -suf.length);
      if (COMMON_WORDS.has(stem)) return true;
      // Handle dropped silent 'e' (dancing -> dance, making -> make, loving -> love)
      if ((suf === 'ing' || suf === 'ed' || suf === 'er' || suf === 'est') && COMMON_WORDS.has(`${stem}e`)) {
        return true;
      }
      // Handle doubled consonant (running -> run, stopping -> stop)
      if ((suf === 'ing' || suf === 'ed' || suf === 'er') && stem.length >= 3 && stem[stem.length - 1] === stem[stem.length - 2]) {
        if (COMMON_WORDS.has(stem.slice(0, -1))) return true;
      }
    }
  }
  return false;
}

export interface NerFeatureContext {
  text: string;
  isMidSentence: boolean;
  prevLower: string;
  nextLower: string;
  prevIsCap: boolean;
  nextIsCap: boolean;
  lineIsAllCaps: boolean;
  lineIsTitleCase: boolean;
  inCuratedDictOverride?: boolean;
}

/**
 * Extracts 22 pure deterministic lexical, character, and contextual features
 * matching ml-training/train_ner.py 1-to-1.
 */
export function extractNerFeatures(ctx: NerFeatureContext): Float32Array {
  const text = ctx.text;
  const cleanLower = normalizeEntityLookup(text);
  const normText = text.replace(/[’‘`]/g, "'");
  const isContraction = CONTRACTION_SUFFIX_RE.test(normText);

  const isCapitalized = /^[A-Z]/.test(text);
  const isCamelCase = /[a-z][A-Z]/.test(text);
  const isAllCapsAcronym =
    !ctx.lineIsAllCaps &&
    isAcronymCandidate(text) &&
    !COMMON_SENTENCE_STARTERS.has(cleanLower);
  const hasDigit = /\d/.test(text);
  const prevIsHonorific = HONORIFIC_PREV.has(ctx.prevLower);
  const nextIsHonorificSuffix = HONORIFIC_NEXT.has(ctx.nextLower);
  const prevIsPrep = PREP_LOC_MEDIA.has(ctx.prevLower);
  const inCuratedDict =
    ctx.inCuratedDictOverride !== undefined
      ? ctx.inCuratedDictOverride
      : CURATED_ENTITIES.has(cleanLower);
  const wordLenNorm = Math.min(cleanLower.length, 15) / 15.0;
  const endsWithIndoSuffix =
    isCapitalized &&
    ctx.isMidSentence &&
    /(wan|wati|man|to|no|di|ni|ti|ri|ka|ra)$/i.test(cleanLower);
  const hasDotOrApos = /['’.]/.test(text);
  const commonExact = isCommonWord(cleanLower);
  const commonStem = isCommonWordStem(cleanLower);

  const letters = stripDiacriticsLower(text);
  const vowelCount = (letters.match(/[aeiouy]/g) ?? []).length;
  const vowelRatio = letters.length > 0 ? vowelCount / letters.length : 0.0;
  const hasRareOrForeignChar = /[^\x00-\x7f]/.test(text) || /[qxzjkw]/i.test(letters);

  return new Float32Array([
    isCapitalized ? 1 : 0,
    ctx.isMidSentence ? 1 : 0,
    isCamelCase ? 1 : 0,
    isAllCapsAcronym ? 1 : 0,
    hasDigit ? 1 : 0,
    prevIsHonorific ? 1 : 0,
    nextIsHonorificSuffix ? 1 : 0,
    prevIsPrep ? 1 : 0,
    ctx.nextIsCap ? 1 : 0,
    ctx.prevIsCap ? 1 : 0,
    inCuratedDict ? 1 : 0,
    wordLenNorm,
    endsWithIndoSuffix ? 1 : 0,
    0, // pronoun I handled before calling extractor
    hasDotOrApos ? 1 : 0,
    commonExact ? 1 : 0,
    commonStem ? 1 : 0,
    ctx.lineIsTitleCase ? 1 : 0,
    ctx.lineIsAllCaps ? 1 : 0,
    isContraction ? 1 : 0,
    vowelRatio,
    hasRareOrForeignChar ? 1 : 0,
  ]);
}

function isContextualAmbiguousEntity(
  text: string,
  cleanLower: string,
  prevLower: string,
  nextLower: string,
  isCapitalized: boolean,
  lineIsAllCaps: boolean
): boolean {
  if (!AMBIGUOUS_ENTITIES.has(cleanLower)) return false;
  if (!lineIsAllCaps && /^[A-Z0-9]{2,}$/.test(text)) return true;
  if (cleanLower === 'v' && text === 'V' && !lineIsAllCaps) return true;
  if (cleanLower === 'official' && nextLower === 'hige') return true;
  if (cleanLower === 'lady' && nextLower === 'gaga') return true;
  if (cleanLower === 'mars' && prevLower === 'bruno') return true;
  if (cleanLower === 'solo' && isCapitalized && STRICT_PLACE_PREP.has(prevLower)) return true;
  return false;
}

/**
 * 2-layer local Entity Protection (Curated Dictionary + ONNX Lexical/Contextual NER Classifier).
 * Returns the set of `wordIndex` values that should keep their original spelling.
 */
export async function detectProtectedWordIndices(
  paragraphs: SourceToken[][]
): Promise<Set<number>> {
  const protectedIndices = new Set<number>();

  interface CandidateWord {
    wordIndex: number;
    features: Float32Array;
  }

  const candidates: CandidateWord[] = [];

  for (const tokens of paragraphs) {
    const wordTokens = tokens.filter((t) => t.kind === 'word' && t.wordIndex !== null);
    if (wordTokens.length === 0) continue;

    const alphaWords = wordTokens.filter((w) => /[A-Za-z]/.test(w.text));
    const allCapsCount = alphaWords.filter(
      (w) => w.text.length >= 2 && !/[a-z]/.test(w.text)
    ).length;
    const lineIsAllCaps = alphaWords.length >= 2 && allCapsCount / alphaWords.length > 0.6;
    const titleCapCount = alphaWords.filter((w) =>
      /^[A-Z]/.test(w.text.replace(/^[^A-Za-z]+/, ''))
    ).length;
    const lineIsTitleCase = alphaWords.length >= 2 && titleCapCount / alphaWords.length >= 0.65;

    const afterBreakByWord = new Map<number, boolean>();
    let afterSentenceBreak = true;
    let prevWasNonLatin = false;
    for (const tok of tokens) {
      if (tok.kind === 'word' && tok.wordIndex !== null) {
        const isLatinWord =
          /[A-Za-z]/.test(tok.text) &&
          !/[\uAC00-\uD7AF\u3040-\u30FF\u4E00-\u9FFF\u0E00-\u0E7F]/.test(tok.text);
        afterBreakByWord.set(
          tok.wordIndex,
          afterSentenceBreak || (prevWasNonLatin && isLatinWord)
        );
        afterSentenceBreak = false;
        prevWasNonLatin = !isLatinWord;
      } else if (tok.kind === 'punct' && /[.!?。！？("「『\[“‘]/.test(tok.text)) {
        afterSentenceBreak = true;
        prevWasNonLatin = false;
      }
    }

    for (let i = 0; i < wordTokens.length; i++) {
      const tok = wordTokens[i];
      const idx = tok.wordIndex!;
      const text = tok.text;
      const cleanLower = normalizeEntityLookup(text);

      if (!/[a-zA-Z]/.test(text)) continue;

      const isPronounI =
        text === 'I' || /^i('[md]|'ll|'ve)?$/i.test(text.replace(/[’‘`]/g, "'"));
      if (isPronounI) continue;

      const normText = text.replace(/[’‘`]/g, "'");
      const isContraction = CONTRACTION_SUFFIX_RE.test(normText);

      const prevTok = i > 0 ? wordTokens[i - 1] : null;
      const nextTok = i + 1 < wordTokens.length ? wordTokens[i + 1] : null;
      const prevLower = prevTok ? normalizeEntityLookup(prevTok.text) : '';
      const nextLower = nextTok ? normalizeEntityLookup(nextTok.text) : '';

      const isCapitalized = /^[A-Z]/.test(text);
      const isMidSentence = !(afterBreakByWord.get(idx) ?? true);
      const isCamelCase = /[a-z][A-Z]/.test(text);
      const prevIsHonorific = HONORIFIC_PREV.has(prevLower);
      const nextIsHonorificSuffix = HONORIFIC_NEXT.has(nextLower);
      const nextIsCap = nextTok
        ? /^[A-Z]/.test(nextTok.text) && !isCommonWord(nextLower)
        : false;
      const prevIsCap =
        prevTok && i > 0
          ? /^[A-Z]/.test(prevTok.text) &&
            !(afterBreakByWord.get(prevTok.wordIndex!) ?? true) &&
            !isCommonWord(prevLower)
          : false;
      const inCuratedDict = CURATED_ENTITIES.has(cleanLower);
      const isAmbiguousProtected = isContextualAmbiguousEntity(
        text,
        cleanLower,
        prevLower,
        nextLower,
        isCapitalized,
        lineIsAllCaps
      );

      const feats = extractNerFeatures({
        text,
        isMidSentence,
        prevLower,
        nextLower,
        prevIsCap,
        nextIsCap,
        lineIsAllCaps,
        lineIsTitleCase,
      });

      const forceProtect =
        inCuratedDict ||
        isAmbiguousProtected ||
        isCamelCase ||
        (isCapitalized && (prevIsHonorific || nextIsHonorificSuffix));

      const neverProtect =
        (!isCapitalized && !isCamelCase && !inCuratedDict) ||
        (lineIsAllCaps && !inCuratedDict) ||
        (lineIsTitleCase && !inCuratedDict) ||
        (isAcronymCandidate(text) && !inCuratedDict && !isAmbiguousProtected) ||
        (isContraction && !inCuratedDict);

      // A capital says little at line start (lyrics capitalize every first word) or in German nouns.
      // Listed entities, camelCase brands, and honorific names are still protected via `forceProtect`,
      // and mid-sentence unseen proper nouns remain handled by `entity_ner.onnx`.
      const lang = tok.detectedLang;
      const capitalMeansNothing =
        lang === 'de' ||
        (!isMidSentence &&
          (lang === 'en-us' ||
            lang === 'en-gb' ||
            lang === 'fr-fr' ||
            lang === 'es' ||
            lang === 'it' ||
            lang === 'pt' ||
            lang === 'nl' ||
            lang === 'vi' ||
            lang === 'tl'));

      if (forceProtect) {
        protectedIndices.add(idx);
      } else if (!neverProtect && !capitalMeansNothing) {
        candidates.push({
          wordIndex: idx,
          features: feats,
        });
      }
    }
  }

  if (candidates.length === 0) {
    return protectedIndices;
  }

  try {
    const [session, ort] = await Promise.all([getNerSession(), loadOrt()]);
    const n = candidates.length;
    const flat = new Float32Array(n * NER_FEATURE_DIM);
    for (let i = 0; i < n; i++) {
      flat.set(candidates[i].features, i * NER_FEATURE_DIM);
    }
    const outputs = await session.run({
      token_features: new ort.Tensor('float32', flat, [n, NER_FEATURE_DIM]),
    });
    const probs = outputs.entity_prob.data as Float32Array;
    for (let i = 0; i < n; i++) {
      if ((probs[i] ?? 0) >= 0.55) {
        protectedIndices.add(candidates[i].wordIndex);
      }
    }
  } catch {
    for (const c of candidates) {
      const isCap = c.features[0] === 1;
      const commonExact = c.features[15] === 1;
      const commonStem = c.features[16] === 1;
      if (isCap && !commonExact && !commonStem) {
        protectedIndices.add(c.wordIndex);
      }
    }
  }

  return protectedIndices;
}
