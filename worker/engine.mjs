// Domain mutations are synchronous, deterministic and JSON-serializable. Both joinGame and
// applyAction return the same state object. The HTTP adapter persists with revision-based CAS.
import {PACKS} from './questions.mjs';
export const API_VERSION=29;
export class DomainError extends Error {
  constructor(status, message){super(message);this.name='DomainError';this.status=status}
}
function requireThat(condition,message,status=409){if(!condition)throw new DomainError(status,message)}
const indexPack=p=>({...p,byId:new Map(p.categories.flatMap(c=>c.questions.map(q=>[q.id,{...q,category:c.title}])))});
const packs=new Map(PACKS.map(p=>[p.id,indexPack(p)]));
function packById(id,g=null){const p=id==='custom'&&g?.customPack?.id==='custom'?indexPack(g.customPack):packs.get(id);requireThat(p,'Такого набора вопросов нет.',400);return p}
const tokenValid=t=>typeof t==='string'&&t.length>0;
const auth=(a,b)=>tokenValid(a)&&a===b;
const norm=s=>s.normalize('NFKC').toLocaleLowerCase('ru').replace(/ё/g,'е').replace(/[‐‑‒–—−]/g,'-').replace(/[.,!?:;«»"“”'’()[\]{}]+$/gu,'').replace(/^[«"“'‘]+/gu,'').replace(/\s+/gu,' ').trim();
const text=(value,max,msg)=>{requireThat(typeof value==='string',msg,400);const s=value.normalize('NFC').trim().replace(/\s+/gu,' ');requireThat(s.length>0&&[...s].length<=max&&!/[\p{Cc}\p{Cf}]/u.test(s),msg,400);return s};
const freshScore=()=>({score:0,correct:0,wrong:0,buzzes:0});
function customText(value,max,message){const s=text(value,max,message);requireThat(!/[<>]/u.test(s),message+' HTML-разметка не допускается.',400);return s}
function buildCustomPack(title,lines,serial){
  const name=customText(title,48,'Название набора: от 1 до 48 символов.');
  requireThat(typeof lines==='string'&&lines.length<=6000&&new TextEncoder().encode(lines).byteLength<=6000,'Текст вопросов должен занимать не более 6000 байт (примерно 3000 кириллических символов).',400);
  const rows=lines.split(/\r?\n|\r/u).map((value,index)=>({value:value.trim(),line:index+1})).filter(x=>x.value);
  requireThat(rows.length>=1&&rows.length<=25,'Добавьте от 1 до 25 непустых строк с вопросами.',400);
  const categories=[],byCategory=new Map();
  for(const {value,line} of rows){
    const parts=value.split('|').map(v=>v.trim());
    requireThat(parts.length===3||parts.length===4,'Строка '+line+': укажите категорию | вопрос | ответ | пояснение (необязательно).',400);
    const category=customText(parts[0],40,'Строка '+line+': название категории от 1 до 40 символов.');
    const question=customText(parts[1],260,'Строка '+line+': вопрос от 1 до 260 символов.');
    const rawAnswers=parts[2].split(';').map(v=>v.trim()).filter(Boolean);
    requireThat(rawAnswers.length>=1&&rawAnswers.length<=8,'Строка '+line+': укажите от 1 до 8 вариантов ответа через точку с запятой.',400);
    const answers=rawAnswers.map(v=>customText(v,100,'Строка '+line+': каждый ответ от 1 до 100 символов.'));
    const explanation=parts[3]?customText(parts[3],240,'Строка '+line+': пояснение до 240 символов.') : '';
    const key=category.normalize('NFKC').toLocaleLowerCase('ru').replace(/ё/g,'е');
    let c=byCategory.get(key);
    if(!c){requireThat(categories.length<5,'Строка '+line+': допускается не более 5 категорий.',400);c={id:'custom-'+serial+'-c'+(categories.length+1),title:category,questions:[]};categories.push(c);byCategory.set(key,c)}
    requireThat(c.questions.length<5,'Строка '+line+': в категории «'+c.title+'» не должно быть более 5 вопросов.',400);
    const n=c.questions.length+1;c.questions.push({id:c.id+'-q'+n,points:n*100,question,answers,explanation});
  }
  return {id:'custom',title:name,description:'Собственные вопросы ведущего',categories};
}
// Fixed numeric questions are kept server-side. Identifiers of individual rounds also
// include a monotonic counter, so an old phone submission can't match a replayed question.
const MINI_QUESTIONS=[
  ['year-minutes','Сколько минут в одном невисокосном году?',525600,'мин','365 × 24 × 60 = 525 600 минут.'],
  ['marathon','Какова официальная длина марафона?',42.195,'км','Марафонская дистанция составляет 42 км 195 м.'],
  ['domino','Сколько костяшек в классическом наборе домино от нуля до шести?',28,'шт.','Каждая неупорядоченная пара чисел от 0 до 6 встречается один раз.'],
  ['piano','Сколько клавиш у стандартного современного фортепиано?',88,'шт.','52 белые и 36 чёрных клавиш.'],
  ['cube','Сколько отдельных цветных квадратиков находится на всех шести внешних гранях классического кубика 3 × 3 × 3?',54,'шт.','По девять квадратов на каждой из шести граней.'],
  ['football','В каком году прошёл первый чемпионат мира по футболу среди мужчин?',1930,'год','Первый турнир был проведён в Уругвае в 1930 году.'],
  ['space','В каком году состоялся первый полёт человека в космос?',1961,'год','Юрий Гагарин совершил полёт на корабле «Восток-1» в 1961 году.'],
  ['bowling','Сколько очков можно набрать максимум за одну классическую игру в боулинг с десятью кеглями?',300,'очков','Идеальная партия содержит двенадцать страйков.'],
  ['sea-mile','Чему равна международная морская миля в километрах?',1.852,'км','По определению одна морская миля равна 1852 метрам.'],
  ['ornaments','В скольких разных порядках можно повесить в один ряд восемь разных ёлочных игрушек?',40320,'вариантов','8! = 8 × 7 × 6 × 5 × 4 × 3 × 2 × 1.'],
  ['diagonals','Сколько разных клеток на двух главных диагоналях квадратного поля 15 × 15?',29,'клеток','Две диагонали по 15 клеток пересекаются в центре: 15 + 15 − 1.'],
  ['seven','Сколько целых чисел от 1 до 100 включительно содержат цифру семь хотя бы один раз?',19,'чисел','Десять чисел с семёркой в десятках, десять в единицах, из них одно посчитано дважды.'],
  ['teeth','Сколько постоянных зубов в полном комплекте взрослого человека, включая зубы мудрости?',32,'зуба','Полный постоянный комплект включает четыре зуба мудрости.'],
  ['bones','Сколько костей обычно насчитывают в скелете взрослого человека?',206,'костей','В типичном скелете взрослого насчитывают 206 костей.'],
  ['ascii','Сколько отдельных кодовых значений в исходной семибитной таблице ASCII?',128,'значений','Семь бит дают 2⁷ = 128 различных значений.'],
  ['boiling','При какой температуре по шкале Фаренгейта кипит вода при стандартном атмосферном давлении?',212,'°F','100 °C соответствуют 212 °F.'],
  ['tonne','Сколько граммов в одной метрической тонне?',1000000,'г','Одна тонна — тысяча килограммов, в каждом килограмме тысяча граммов.'],
  ['land-mile','Сколько метров в международной сухопутной миле?',1609.344,'м','Международная миля точно равна 1609,344 метра.'],
  ['century-war','Какова разность годов начала и окончания Столетней войны?',116,'лет','Войну датируют 1337–1453 годами.'],
  ['dice','Сколько всего точек на всех гранях двух обычных шестигранных игральных костей?',42,'точки','На одной кости 1 + 2 + 3 + 4 + 5 + 6 = 21 точка.'],
].map(([id,prompt,target,unit,explanation])=>({id,prompt,target,unit,explanation}));
const BLITZ_QUESTIONS=[
 ['brass','У какого инструмента из списка нет струн?',['Арфа','Гитара','Тромбон','Балалайка'],2,'Тромбон — медный духовой инструмент.'],
 ['oak','Какой материал получают из коры особого вида дуба?',['Пробка','Хлопок','Шёлк','Фетр'],0,'Пробковое покрытие и винные пробки делают из коры пробкового дуба.'],
 ['bird','Какая нелетающая птица стала символом Новой Зеландии?',['Пингвин','Страус','Эму','Киви'],3,'Птица киви обитает в Новой Зеландии.'],
 ['zest','Как называют тонкий окрашенный наружный слой апельсиновой кожуры?',['Цукат','Цедра','Сироп','Нектар'],1,'Цедра содержит ароматические эфирные масла.'],
 ['mosaic','Как называется картина, сложенная из отдельных небольших кусочков камня или стекла?',['Мозаика','Эскиз','Фреска','Гравюра'],0,'Мозаика состоит из множества соединённых фрагментов.'],
 ['territory','В какой настольной игре игроки используют чёрные и белые камни, чтобы окружать территорию?',['Шашки','Нарды','Го','Домино'],2,'В го камни ставят на пересечения линий доски.'],
 ['dance','Какой танец обычно танцуют под музыку в размере три четверти?',['Полька','Вальс','Танго','Марш'],1,'Для вальса характерен счёт «раз-два-три».'],
 ['pressure','Какой прибор измеряет атмосферное давление?',['Компас','Термометр','Флюгер','Барометр'],3,'Барометр измеряет давление воздуха.'],
 ['note','Какая нота находится между до и ми в обычном звукоряде?',['Соль','Ре','Ля','Фа'],1,'В звукоряде до, ре, ми следуют друг за другом.'],
 ['sound','Как называют повторение звука, отражённого от далёкого препятствия?',['Шёпот','Ритм','Эхо','Гул'],2,'Эхо возникает, когда отражённый звук возвращается с заметной задержкой.'],
 ['builder','Кто из перечисленных животных строит плотины поперёк ручьёв?',['Бобр','Ёж','Барсук','Крот'],0,'Бобры используют ветки и другие материалы для сооружения плотин.'],
 ['sea-god','Какая планета названа в честь римского бога морей?',['Марс','Сатурн','Венера','Нептун'],3,'Нептун — римский бог моря.'],
 ['paella','С какой страной традиционно связывают блюдо паэлья?',['Италия','Испания','Греция','Франция'],1,'Паэлья — испанское блюдо, возникшее в Валенсии.'],
 ['date','Какой плод растёт на финиковой пальме?',['Инжир','Киви','Финик','Каштан'],2,'Финики — плоды финиковой пальмы.'],
 ['rail','Как называется устройство, переводящее поезд с одного железнодорожного пути на другой?',['Стрелочный перевод','Турникет','Пантограф','Семафор'],0,'Стрелочный перевод направляет колёсные пары на выбранный путь.'],
 ['paint','Какой цвет обычно получается при смешивании красной и жёлтой краски?',['Фиолетовый','Зелёный','Синий','Оранжевый'],3,'Красный и жёлтый пигменты в традиционной цветовой модели дают оранжевый.'],
 ['palindrome','Какое слово читается одинаково слева направо и справа налево?',['Сарай','Домик','Шалаш','Палатка'],2,'Слово «шалаш» — палиндром.'],
 ['wind','Как называется указатель направления ветра, который часто размещают на крыше?',['Флюгер','Секундомер','Метроном','Телескоп'],0,'Флюгер поворачивается в зависимости от направления ветра.'],
 ['tripod','Как называется трёхногая опора для фотоаппарата?',['Монопод','Штатив','Фильтр','Видоискатель'],1,'Штатив удерживает камеру устойчиво.'],
 ['spice','Какую пряность получают из внутренней коры дерева?',['Ваниль','Гвоздика','Перец','Корица'],3,'Высушенные полоски коры коричного дерева сворачиваются в палочки.'],
].map(([id,prompt,options,answerIndex,explanation])=>({id,prompt,options,answerIndex,explanation}));
const MAJORITY_QUESTIONS=[
 ['first-minute','Что приятнее всего сделать сразу после боя курантов?',['Обняться','Загадать желание','Поздравить всех','Включить любимую музыку']],
 ['tree-style','Какую ёлку большинство выбрало бы для праздника?',['С золотыми шарами','Разноцветную','В ретро-стиле','С шишками и лентами']],
 ['party-break','Какой перерыв между раундами устроим?',['Танец','Совместное фото','Чай и угощение','Загадки']],
 ['dessert','Какой десерт поставить в центр праздничного стола?',['Имбирное печенье','Большой торт','Фруктовое ассорти','Шоколадные конфеты']],
 ['snow-day','Как лучше провести свободное снежное утро?',['Кататься с горки','Лепить снеговика','Играть в снежки','Пить чай у окна']],
 ['film-night','Что посмотреть всей компанией после игры?',['Комедию','Приключенческий фильм','Мультфильм','Новогоднюю классику']],
 ['playlist','Какая музыка лучше подойдёт для праздничного фона?',['Поп-хиты','Джаз','Ретро','Инструментальная']],
 ['gift-paper','Как упаковать подарок, чтобы он выглядел особенно нарядно?',['Крафт и бечёвка','Блестящая бумага','Яркий узор','Ткань и ленты']],
 ['holiday-symbol','Какой символ лучше всего передаёт зимний праздник?',['Снежинка','Звезда','Колокольчик','Шишка']],
 ['after-midnight','Куда переместиться для отдыха после полуночи?',['К дивану','Остаться за столом','К окну с видом','На короткую прогулку']],
 ['hot-or-cold','Какой напиток выбрать к сладостям?',['Горячий шоколад','Чай','Морс','Сок']],
 ['greeting','В каком формате приятнее поздравить компанию?',['Короткое пожелание','Открытка','Весёлая песенка','Рисунок']],
 ['lights','Какой свет создаст самое праздничное настроение?',['Тёплые гирлянды','Разноцветные огоньки','Мерцающие звёзды','Мягкий свет фонариков']],
 ['team-name','Как назвать нашу команду?',['Снежки','Мандарины','Куранты','Искры']],
 ['breakfast','Какой завтрак победит в голосовании на зимнем выходном?',['Блинчики','Сырники','Омлет','Овсяная каша']],
 ['next-game','Какую игру выбрать следующей?',['Викторину','Шарады','Настольную игру','Караоке']],
 ['party-accessory','Что надеть для шуточной праздничной фотографии?',['Красный колпак','Блестящий бант','Значок-снежинку','Весёлые очки']],
 ['group-gift','Какой общий подарок лучше порадует компанию?',['Настольная игра','Коробка сладостей','Большой пазл','Набор ароматного чая']],
 ['winter-sound','Какой зимний звук приятнее всего?',['Хруст снега','Звук чайника','Потрескивание дров','Звон колокольчиков']],
 ['photo-background','Какой фон выбрать для праздничной фотозоны?',['Сказочный лес','Сияющие фейерверки','Уютная комната','Звёздное небо']],
].map(([id,prompt,options])=>({id:'m-'+id,prompt,options}));
const CHARADES_QUESTIONS=[
 'Пингвин','Кот открывает подарок','Снеговик','Повар переворачивает блин','Чайник','Чемодан не закрывается',
 'Робот','Лыжник потерял палку','Ёлочная игрушка','Проспал будильник','Краб','Фотоаппарат не срабатывает',
 'Воздушный шар','Зонт унесло ветром','Пылесос','Пытаешься надеть тесный свитер','Велосипед','Мандарин оказался очень кислым',
 'Черепаха','Снег попал за воротник','Зеркало','Ищешь потерянный носок','Попкорн','Гусь изображает балерину',
 'Космонавт','Дед Мороз ищет потерянный мешок','Улитка','Пытаешься снять варежки зубами','Лифт','Подарок оказался пустой коробкой',
].map((word,i)=>({id:'ch-'+String(i+1).padStart(2,'0'),word,prompt:'Актёр показывает задание жестами, остальные угадывают вслух.'}));
const TIEBREAK_QUESTIONS=[
 ['Сколько високосных лет в полном 400-летнем цикле григорианского календаря?',97,'лет','Из 100 лет, кратных четырём, три века не являются високосными.'],
 ['Сколько граммов составляет один метрический карат?',0.2,'г','Один метрический карат — точно 200 миллиграммов.'],
 ['В каком году прошли первые Олимпийские игры современности?',1896,'год','Первые современные Олимпийские игры прошли в Афинах в 1896 году.'],
 ['В каком году банкноты и монеты евро впервые поступили в наличное обращение?',2002,'год','Евроналичные появились 1 января 2002 года.'],
 ['Сколько часов в полном високосном году?',8784,'ч','366 × 24 = 8 784 часа.'],
 ['Какова сумма внутренних углов выпуклого девятиугольника?',1260,'°','(9 − 2) × 180 = 1 260 градусов.'],
 ['Сколько разных последовательностей из четырёх цифр существует, если повторения и нули в начале разрешены?',10000,'вариантов','10 × 10 × 10 × 10 = 10 000.'],
 ['Сколькими способами можно расставить шесть разных книг в один ряд?',720,'вариантов','6! = 720 перестановок.'],
 ['Сколько минут содержит полный декабрь?',44640,'мин','31 × 24 × 60 = 44 640 минут.'],
 ['Какова площадь прямоугольной площадки размером 32 на 17 метров?',544,'м²','32 × 17 = 544 квадратных метра.'],
 ['Шесть участников пожали руки друг другу ровно один раз. Сколько рукопожатий получилось?',15,'рукопожатий','6 × 5 ÷ 2 = 15.'],
 ['Восемь раундов по три минуты и семь перерывов по две минуты. Сколько минут длится всё мероприятие?',38,'мин','8 × 3 + 7 × 2 = 38.'],
 ['Сколько миллилитров в двух целых семидесяти пяти сотых литра?',2750,'мл','2,75 × 1000 = 2750 миллилитров.'],
 ['Автомобиль ехал со скоростью 72 км/ч ровно 25 минут. Сколько километров он проехал?',30,'км','72 × 25 ÷ 60 = 30 км.'],
 ['Сколько сантиметров в одном международном ярде?',91.44,'см','Международный ярд точно равен 0,9144 метра.'],
].map(([prompt,target,unit,explanation],i)=>({id:'tb-'+String(i+1).padStart(2,'0'),prompt,target,unit,explanation}));
const MEMORY_QUESTIONS=[
  'варежка самовар мандарин лента орех свеча',
  'сундук маска конфета фонарь ключ барабан',
  'билет поезд мост вокзал чемодан рельс',
  'ложка вилка чашка чайник блюдце ковш',
  'кукла кубик мяч ракета юла шарик',
  'снегирь синица филин сорока галка ворона',
  'сосна дуб берёза клён ель липа',
  'парус якорь компас бинокль карта штурвал',
  'карандаш мел кисть бумага краска ластик',
  'туфля сапог рубашка пальто шарф шапка',
  'апельсин банан лимон груша слива яблоко',
  'штора окно диван лампа полка ковёр',
  'гитара флейта арфа труба скрипка рояль',
  'песок галька ракушка чайка волна краб',
  'лебедь тигр жираф зебра рысь лисица',
  'письмо марка конверт открытка посылка штемпель',
  'ведро лопата лейка грабли тачка метла',
  'корона трон замок рыцарь кубок знамя',
  'кофе сахар пряник какао мёд корица',
  'каток санки лыжи клюшка коньки шайба'
].map((line,i)=>{
  const items=line.split(' '),pos=(i*5+2)%items.length,answerIndex=(i*3+1)%4;
  const options=[1,3,5].map(offset=>items[(pos+offset)%items.length]);options.splice(answerIndex,0,items[pos]);
  return {id:'mem-'+(i+1),memoryItems:items,options,answerIndex,prompt:'Какое слово было на месте № '+(pos+1)+'?',explanation:'На месте № '+(pos+1)+' было слово «'+items[pos]+'».'};
});
const TOAST_PROMPTS=[
  'За что вы благодарны уходящему году?',
  'Вспомните самый смешной момент этого года.',
  'Какое маленькое открытие вас порадовало?',
  'Пожелайте соседу справа что-нибудь неожиданно прекрасное.',
  'Назовите радость, которой хотите поделиться с близкими.',
  'Какую новую традицию стоит придумать для нашей компании?',
  'Расскажите о добром поступке, который вы запомнили.',
  'Какой навык вы хотели бы освоить в новом году?',
  'Что стоит оставить в прошлом году?',
  'Назовите три слова, которыми хотите описать будущий год.',
  'Вспомните человека, который вас вдохновил.',
  'Придумайте общее пожелание для всех за этим столом.'
];
const toastIndexOf=g=>Number.isInteger(g.toastIndex)&&g.toastIndex>=0&&g.toastIndex<TOAST_PROMPTS.length?g.toastIndex:0;
const miniBank=kind=>kind==='memory'?MEMORY_QUESTIONS:kind==='tiebreak'?TIEBREAK_QUESTIONS:kind==='charades'?CHARADES_QUESTIONS:kind==='majority'?MAJORITY_QUESTIONS:kind==='blitz'?BLITZ_QUESTIONS:MINI_QUESTIONS;
const miniQuestion=m=>miniBank(m.kind).find(q=>q.id===m.questionId);
const isPaused=g=>Number.isFinite(g.pausedRemainingMs)&&g.pausedRemainingMs>0;
function clearRound(g){Object.assign(g,{questionId:null,answererId:null,answerText:'',deadline:null,pausedRemainingMs:null,excluded:[],result:null,mini:null})}
function stopClock(g,m=null){g.deadline=null;g.pausedRemainingMs=null;if(m)m.deadline=null}
function checkClockScope(g,a){phase(g,'question','answering','mini');if(a.miniId!=null)requireThat(g.phase==='mini'&&g.mini?.id===a.miniId,'Этот мини-раунд уже закончился.')}
function pauseClock(g,a,now){
  checkClockScope(g,a);requireThat(!isPaused(g)&&Number.isFinite(g.deadline)&&g.deadline>now,'Таймер уже остановлен или ещё не запущен.');
  g.pausedRemainingMs=g.deadline-now;g.deadline=null;if(g.phase==='mini')g.mini.deadline=null;
}
function resumeClock(g,a,now){
  checkClockScope(g,a);requireThat(isPaused(g),'Таймер не на паузе.');g.deadline=now+g.pausedRemainingMs;g.pausedRemainingMs=null;if(g.phase==='mini')g.mini.deadline=g.deadline;
}
function activeMini(g,a){phase(g,'mini');requireThat(g.mini&&g.mini.id===a.miniId,'Этот мини-раунд уже закончился.');return g.mini}
function startMini(g,now,kind='closest'){
  const tie=kind==='tiebreak';phase(g,tie?'finished':'board');requireThat(g.players.length,'За столом пока нет игроков.');
  const eligibleIds=tie?g.players.filter(p=>p.score===Math.max(...g.players.map(x=>x.score))).map(p=>p.id):null;
  if(tie)requireThat(eligibleIds.length>=2,'Суперфинал доступен только при ничьей за первое место.');
  if(kind==='majority'||kind==='charades')requireThat(g.players.length>=2,'Для этого раунда нужны хотя бы два игрока.');
  const field=kind==='memory'?'memoryUsed':tie?'tiebreakUsed':kind==='charades'?'charadesUsed':kind==='majority'?'majorityUsed':kind==='blitz'?'blitzUsed':'miniUsed',bank=miniBank(kind);
  const used=Array.isArray(g[field])?g[field]:[],available=bank.filter(q=>!used.includes(q.id));
  const q=(available.length?available:bank)[0];
  const counter=(g.miniCounter??0)+1;
  clearRound(g);g.miniCounter=counter;g[field]=[...(available.length?used:[]),q.id];
  g.phase='mini';g.deadline=now+(kind==='memory'?12:tie?30:kind==='charades'?45:kind==='majority'?30:kind==='blitz'?Math.min(20,g.settings.seconds):Math.max(30,g.settings.seconds))*1000;
  g.mini={id:q.id+'-'+counter,kind,questionId:q.id,deadline:g.deadline,guesses:[],revealed:false,results:null};
  if(kind==='memory')g.mini.memoryPhase='memorize';
  if(tie)Object.assign(g.mini,{eligibleIds,returnPhase:'finished'});else g.lastBonusAt=g.used.length;
  if(kind==='charades'){const prev=g.players.findIndex(p=>p.id===g.charadesLastActorId),actor=g.players[(prev+1)%g.players.length];g.charadesLastActorId=actor.id;g.mini.actorId=actor.id}
}
function submitMini(g,m,p,value,now){
  requireThat(m.kind!=='memory'||m.memoryPhase==='answer','Сначала ведущий открывает вопрос.');
  requireThat(m.kind!=='charades','В «Крокодиле» угадывают вслух; ведущий отмечает победителя.');
  if(m.kind==='tiebreak')requireThat(m.eligibleIds.includes(p.id),'В суперфинале отвечают только лидеры.',403);
  requireThat(!isPaused(g),'Таймер на паузе. Дождитесь продолжения игры.');
  requireThat(!m.revealed&&m.deadline!==null&&now<m.deadline,'Время на прогноз закончилось.');
  requireThat(!m.guesses.some(x=>x.playerId===p.id),'Прогноз этого игрока уже принят.');
  if(m.kind==='memory'||m.kind==='blitz'||m.kind==='majority')requireThat(Number.isInteger(value)&&value>=0&&value<=3,'Выберите один из четырёх вариантов.',400);
  else requireThat(typeof value==='number'&&Number.isFinite(value)&&Math.abs(value)<=1e9&&Number(value.toFixed(3))===value,'Введите число от −1 000 000 000 до 1 000 000 000 с точностью до трёх знаков после запятой.',400);
  m.guesses.push({playerId:p.id,value:Object.is(value,-0)?0:value});
}
function revealCharades(g,m,winner=null){
  requireThat(m.kind==='charades'&&!m.revealed,'Этот раунд уже закрыт или не является «Крокодилом».');
  const actor=g.players.find(p=>p.id===m.actorId);requireThat(actor,'Актёр не найден.');
  if(winner){requireThat(winner.id!==actor.id,'Актёр не может угадывать собственное слово.',400);actor.score+=150;winner.score+=150}
  m.winnerId=winner?.id??null;m.results=[{playerId:actor.id,name:actor.name,role:'actor',won:!!winner,points:winner?150:0},...(winner?[{playerId:winner.id,name:winner.name,role:'guesser',won:true,points:150}]:[])];
  m.explanation=winner?'Слово угадано! Актёр и угадавший получают по 150 очков.':'Раунд завершён без очков.';m.revealed=true;stopClock(g,m);
}
function revealMini(g,m){
  requireThat(!m.revealed,'Результат уже подсчитан.');
  if(m.kind==='charades'){revealCharades(g,m);return} 
  const q=miniQuestion(m);
  if(m.kind==='majority'){
    const counts=[0,0,0,0];for(const x of m.guesses)counts[x.value]++;
    const max=Math.max(...counts),leaders=counts.reduce((a,n,i)=>n===max?[...a,i]:a,[]),winnerIndex=max>0&&leaders.length===1?leaders[0]:null;
    const results=m.guesses.map(({playerId,value})=>({playerId,name:g.players.find(p=>p.id===playerId).name,guess:value,won:winnerIndex!==null&&value===winnerIndex,label:q.options[value]})).sort((a,b)=>Number(b.won)-Number(a.won)||a.name.localeCompare(b.name,'ru'));
    for(const r of results)if(r.won)g.players.find(p=>p.id===r.playerId).score+=150;
    m.counts=counts;m.winnerIndex=winnerIndex;m.explanation=max===0?'В этом раунде никто не проголосовал.':winnerIndex===null?'Ничья между лидирующими вариантами. Бонус не начисляется.':'Вы совпали с самым популярным выбором! Каждый выбравший этот вариант получает 150 очков.';
    m.results=results;m.revealed=true;stopClock(g,m);return;
  }
  requireThat(m.kind!=='memory'||m.memoryPhase==='answer','Сначала откройте вопрос.');
  if(m.kind==='memory'||m.kind==='blitz'){
    const results=m.guesses.map(({playerId,value})=>({playerId,name:g.players.find(p=>p.id===playerId).name,guess:value,won:value===q.answerIndex,label:q.options[value]})).sort((a,b)=>Number(b.won)-Number(a.won)||a.name.localeCompare(b.name,'ru'));
    for(const r of results)if(r.won)g.players.find(p=>p.id===r.playerId).score+=200;
    m.results=results;m.revealed=true;stopClock(g,m);return;
  }
  // Fixed-point integer distances prevent false losses on mathematically equal decimal guesses.
  const results=m.guesses.map(({playerId,value})=>{
    const p=g.players.find(x=>x.id===playerId);
    return {playerId,name:p.name,guess:value,distance:Math.abs(Math.round(value*1000)-Math.round(q.target*1000))/1000};
  }).sort((a,b)=>a.distance-b.distance||a.name.localeCompare(b.name,'ru'));
  const best=results[0]?.distance;
  for(const r of results){r.won=r.distance===best;if(r.won)g.players.find(p=>p.id===r.playerId).score+=m.kind==='tiebreak'?100:300}
  m.results=results;m.revealed=true;stopClock(g,m);
}
function viewMini(g,me,isHost,now){
  const m=g.mini;if(g.phase!=='mini'||!m)return null;
  const q=miniQuestion(m);
  if(m.kind==='charades')return {id:m.id,kind:'charades',title:'Крокодил',prompt:q.prompt,unit:'',deadline:m.deadline,actorId:m.actorId,actorName:g.players.find(p=>p.id===m.actorId)?.name??'',submittedIds:[],totalPlayers:g.players.length,guessCount:0,
    ...(isHost||me?.id===m.actorId||m.revealed?{word:q.word}:{}),
    ...(m.revealed?{winnerId:m.winnerId,explanation:m.explanation,results:m.results.map(r=>({...r}))}:{})};
  const mine=me&&m.guesses.find(x=>x.playerId===me.id);
  const memory=m.kind==='memory',showQuestion=!memory||m.memoryPhase==='answer';
  const tie=m.kind==='tiebreak',majority=m.kind==='majority',blitz=m.kind==='blitz';
  return {id:m.id,kind:memory?'memory':tie?'tiebreak':majority?'majority':blitz?'blitz':'closest',title:memory?'Память':tie?'Суперфинал':majority?'Совпадение':blitz?'Блиц':'Ближе всех',prompt:showQuestion?q.prompt:'Запомните слова по порядку.',unit:q.unit??'',deadline:m.deadline,
    ...(memory?{memoryPhase:m.memoryPhase}:{}),
    ...(memory&&(m.revealed||(!showQuestion&&!isPaused(g)&&now<m.deadline))?{memoryItems:[...q.memoryItems]}:{}),
    ...(blitz||majority||(memory&&showQuestion)?{options:[...q.options]}:{}),
    ...(tie?{eligibleIds:[...m.eligibleIds],returnPhase:'finished'}:{}),
    submittedIds:m.guesses.map(x=>x.playerId),totalPlayers:tie?m.eligibleIds.length:g.players.length,guessCount:m.guesses.length,
    ...(mine?{myGuess:mine.value}:{}),
    ...(m.revealed?{...(majority?{counts:[...m.counts],winnerIndex:m.winnerIndex}:(blitz||memory)?{answerIndex:q.answerIndex}:{target:q.target}),explanation:majority?m.explanation:q.explanation,results:m.results.map(r=>({...r}))}:{})
  };
}
export function newGame(packId,hostToken){
  const p=packById(packId??PACKS[0].id);requireThat(tokenValid(hostToken),'Нет ключа ведущего.',400);
  const g={packId:p.id,hostToken,phase:'lobby',round:0,questionSerial:0,used:[],lastBonusAt:0,mixCursor:0,toastIndex:0,miniCounter:0,miniUsed:[],memoryUsed:[],blitzUsed:[],majorityUsed:[],charadesUsed:[],charadesLastActorId:null,tiebreakUsed:[],players:[],settings:{seconds:30,penalty:true,voice:true,targetQuestions:0,theme:'forest'}};
  clearRound(g);return g;
}
function validatedPlayerName(g,value,excludeId=null){
  const n=text(value,24,'Введите имя длиной от 1 до 24 символов.');const clean=s=>s.normalize('NFKC').toLocaleLowerCase('ru').replace(/ё/g,'е');
  requireThat(!g.players.some(p=>p.id!==excludeId&&clean(p.name)===clean(n)),'Это имя уже занято. Добавьте букву или выберите другое.');return n;
}
export function joinGame(g,name,playerToken,playerId){
  requireThat(g.phase!=='finished'&&!(g.phase==='mini'&&g.mini?.kind==='tiebreak'),'Эта игра уже завершена.');requireThat(g.players.length<20,'За столом уже 20 игроков.');
  const n=validatedPlayerName(g,name);
  requireThat(tokenValid(playerToken)&&tokenValid(playerId)&&!auth(g.hostToken,playerToken)&&!g.players.some(p=>p.id===playerId||auth(p.token,playerToken)),'Не удалось выдать ключ игрока. Повторите вход.',400);
  g.players.push({id:playerId,token:playerToken,name:n,...freshScore()});return g;
}
const current=g=>packById(g.packId,g).byId.get(g.questionId);
const questionSerial=g=>Number.isSafeInteger(g.questionSerial)?g.questionSerial:Number.isSafeInteger(g.round)?g.round:0;
const phase=(g,...allowed)=>requireThat(allowed.includes(g.phase),'Этот этап уже закончился или ещё не начался.');
const consume=g=>{if(g.questionId&&!g.used.includes(g.questionId))g.used.push(g.questionId)};
const stamp=(g,now)=>now+g.settings.seconds*1000;
const windowOpen=(g,now)=>{requireThat(!isPaused(g),'Таймер на паузе. Дождитесь продолжения игры.');requireThat(g.deadline!==null&&now<g.deadline,'Время на ответ закончилось или кнопки ещё закрыты.')};
function packComplete(g){const total=packById(g.packId,g).byId.size,target=g.settings.targetQuestions??0;return g.used.length>=(target>0?Math.min(target,total):total)}
const MIX_KINDS=['closest','blitz','majority','charades','memory'];
const bonusBaseline=g=>Number.isSafeInteger(g.lastBonusAt)&&g.lastBonusAt>=0&&g.lastBonusAt<=g.used.length?g.lastBonusAt:0;
const mixCursorOf=g=>Number.isSafeInteger(g.mixCursor)&&g.mixCursor>=0?g.mixCursor%MIX_KINDS.length:0;
function nextBonus(g){let i=mixCursorOf(g);for(let n=0;n<MIX_KINDS.length;n++){const kind=MIX_KINDS[i];i=(i+1)%MIX_KINDS.length;if(g.players.length>=2||kind==='closest'||kind==='blitz'||kind==='memory')return {kind,nextCursor:i}}}
function mixedInfo(g){const sinceBonus=g.used.length-bonusBaseline(g);return {sinceBonus,bonusDue:sinceBonus>=3&&!packComplete(g),nextBonusKind:nextBonus(g).kind}}
function resetMix(g){g.lastBonusAt=0;g.mixCursor=0}
function selectQuestion(g,questionId){
  phase(g,'board');requireThat(!packComplete(g),'Все вопросы этой партии уже сыграны.');
  const q=packById(g.packId,g).byId.get(questionId);requireThat(q,'Вопрос не найден в этом наборе.',400);
  requireThat(!g.used.includes(q.id),'Этот вопрос уже сыгран.');g.questionSerial=questionSerial(g)+1;clearRound(g);g.questionId=q.id;g.phase='question';g.round++;
}
function nextMixed(g,a,now){
  phase(g,'board');requireThat(!packComplete(g),'Все вопросы этой партии уже сыграны.');requireThat(g.players.length,'За столом пока нет игроков.');
  if('seed' in a)requireThat(Number.isInteger(a.seed)&&a.seed>=0&&a.seed<=0xffffffff,'Некорректное число для выбора вопроса.',400);
  if(g.used.length-bonusBaseline(g)>=3){const next=nextBonus(g);startMini(g,now,next.kind);g.mixCursor=next.nextCursor;return}
  const available=[...packById(g.packId,g).byId.values()].filter(q=>!g.used.includes(q.id));requireThat(available.length,'Не осталось вопросов.');
  const seed=a.seed??((Math.imul(questionSerial(g)+1,2654435761)+g.used.length)>>>0);selectQuestion(g,available[seed%available.length].id);
}
function buzz(g,p,now){phase(g,'question');windowOpen(g,now);requireThat(!g.excluded.includes(p.id),'Вы уже отвечали на этот вопрос.');p.buzzes++;g.phase='answering';g.answererId=p.id;g.answerText='';g.deadline=stamp(g,now)}
function resolve(g,correct){
  const q=current(g);const p=g.players.find(x=>x.id===g.answererId);let points=0;
  if(correct!==null){
    requireThat(p&&!g.excluded.includes(p.id),'Этот ответ уже оценён.');
    if(correct){points=q.points;p.correct++}else{points=g.settings.penalty?-q.points:0;p.wrong++;g.excluded.push(p.id)}
    p.score+=points;
  }
  const canReopen=correct===false&&g.players.some(x=>!g.excluded.includes(x.id));
  if(!canReopen)consume(g);
  const success=['Ответ засчитан. Вот это праздничная форма!','Верно! Мандарины явно работают на память.','Отлично, очки отправляются в копилку.','Точно! Даже куранты аплодируют.'];const miss=['Не в этот раз. У кого ещё есть версия?','Ответ смелый, но не тот. Передаём ход.','Почти праздник, но не правильный ответ. Пробуем ещё!'];const comment=correct===true?success[g.round%success.length]:correct===null?'Вопрос закрыт без начисления очков.':canReopen?miss[g.round%miss.length]:'Больше некому отвечать. Смотрим разгадку.';
  g.result={correct,playerId:correct===null?null:p.id,points,comment,canReopen,answer:canReopen?'':q.answers[0],explanation:canReopen?'':q.explanation};
  g.phase='revealed';stopClock(g);
}
function reset(g,packId){
  const p=packById(packId,g);g.questionSerial=questionSerial(g);g.packId=p.id;g.round=0;g.used=[];resetMix(g);g.toastIndex=0;g.miniUsed=[];g.memoryUsed=[];g.blitzUsed=[];g.majorityUsed=[];g.charadesUsed=[];g.charadesLastActorId=null;g.tiebreakUsed=[];g.phase='lobby';g.players.forEach(p=>Object.assign(p,freshScore()));clearRound(g);
}
export function applyAction(g,a,token,now=Date.now()){
  requireThat(a&&typeof a==='object'&&typeof a.action==='string','Не указано действие.',400);
  const key=a.action,host=auth(token,g.hostToken),guest=g.players.find(p=>auth(p.token,token));
  if(key==='buzz'||key==='answer'||key==='miniguess')requireThat(guest,'Войдите как игрок.',403);
  else requireThat(host,'Это действие доступно только ведущему.',403);
  if(a.questionId!=null&&key!=='select')requireThat(a.questionId===g.questionId,'На экране уже другой вопрос. Обновите игру.');
  if(a.questionInstance!=null)requireThat(g.questionId!=null&&a.questionInstance===questionSerial(g),'Этот экземпляр вопроса уже сменился. Обновите игру.');
  switch(key){
  case 'start': phase(g,'lobby');requireThat(g.players.length,'Сначала добавьте хотя бы одного игрока.');g.phase='board';break;
  case 'startintermission': phase(g,'board');g.toastIndex=toastIndexOf(g);g.phase='intermission';break;
  case 'nexttoast': phase(g,'intermission');g.toastIndex=(toastIndexOf(g)+1)%TOAST_PROMPTS.length;break;
  case 'endintermission': phase(g,'intermission');g.phase='board';break;
  case 'startmini': startMini(g,now);break;
  case 'startmemory': startMini(g,now,'memory');break;
  case 'memoryask': {
    const m=activeMini(g,a);requireThat(m.kind==='memory'&&m.memoryPhase==='memorize'&&!isPaused(g)&&Number.isFinite(m.deadline)&&now>=m.deadline,'Вопрос пока недоступен.');
    m.memoryPhase='answer';m.deadline=g.deadline=now+20000;break;
  }
  case 'startblitz': startMini(g,now,'blitz');break;
  case 'startmajority': startMini(g,now,'majority');break;
  case 'startcharades': startMini(g,now,'charades');break;
  case 'starttiebreak': startMini(g,now,'tiebreak');break;
  case 'pause': pauseClock(g,a,now);break;
  case 'resume': resumeClock(g,a,now);break;
  case 'miniguess': submitMini(g,activeMini(g,a),guest,a.value,now);break;
  case 'minihostguess':{
    const m=activeMini(g,a),p=g.players.find(p=>p.id===a.playerId);
    requireThat(p,'Игрок не найден.',400);submitMini(g,m,p,a.value,now);break;
  }
  case 'charadesaward':{
    const m=activeMini(g,a),winner=g.players.find(p=>p.id===a.playerId);requireThat(m.kind==='charades'&&!m.revealed,'Этот раунд уже закрыт или не является «Крокодилом».');requireThat(winner&&winner.id!==m.actorId,'Выберите угадавшего игрока, не актёра.',400);revealCharades(g,m,winner);break;
  }
  case 'minireveal': revealMini(g,activeMini(g,a));break;
  case 'miniback':{
    const m=activeMini(g,a);requireThat(m.revealed,'Сначала откройте результат.');clearRound(g);g.phase=m.returnPhase==='finished'?'finished':'board';break;
  }
  case 'select': selectQuestion(g,a.questionId);break;
  case 'nextmixed': nextMixed(g,a,now);break;
  case 'open': phase(g,'question');requireThat(!isPaused(g),'Таймер на паузе. Продолжите игру.');requireThat(g.deadline===null,'Кнопки уже открыты.');g.deadline=stamp(g,now);break;
  case 'hostbuzz':{const p=g.players.find(p=>p.id===a.playerId);requireThat(p,'Игрок не найден.',400);buzz(g,p,now);break}
  case 'buzz': buzz(g,guest,now);break;
  case 'answer':{
    phase(g,'answering');requireThat(guest.id===g.answererId,'Сейчас отвечает другой игрок.',403);windowOpen(g,now);
    const ans=text(a.answer,220,'Введите ответ длиной от 1 до 220 символов.');g.answerText=ans;
    if(current(g).answers.some(x=>x.trim()===ans.trim()||(norm(ans)!==''&&norm(x.trim())===norm(ans))))resolve(g,true);else{g.phase='judging';stopClock(g)}break;
  }
  case 'judge': phase(g,'answering');g.phase='judging';stopClock(g);break;
  case 'correct': case 'wrong': phase(g,'answering','judging');resolve(g,key==='correct');break;
  case 'reveal':
    phase(g,'question','answering','judging','revealed');requireThat(g.phase!=='revealed'||g.result?.canReopen,'Ответ уже открыт.');resolve(g,null);break;
  case 'reopen':
    phase(g,'revealed');requireThat(g.result?.canReopen&&g.players.some(p=>!g.excluded.includes(p.id)),'Этот вопрос уже закрыт.');
    g.questionSerial=questionSerial(g)+1;Object.assign(g,{phase:'question',result:null,answererId:null,answerText:'',deadline:stamp(g,now),pausedRemainingMs:null});break;
  case 'back': phase(g,'revealed','question','judging','answering');consume(g);clearRound(g);g.phase=packComplete(g)?'finished':'board';break;
  case 'finish': phase(g,'board','question','judging','answering','revealed');consume(g);clearRound(g);g.phase='finished';break;
  case 'reset': reset(g,g.packId);break;
  case 'custompack':{
    phase(g,'lobby','finished');const nextPhase=g.phase==='finished'?'board':'lobby',serial=(g.customPackSerial??0)+1;
    const p=buildCustomPack(a.title,a.lines,serial);
    g.customPack=p;g.customPackSerial=serial;g.packId='custom';g.used=[];resetMix(g);clearRound(g);g.phase=nextPhase;break;
  }
  case 'newpack': phase(g,'lobby','finished');reset(g,a.packId);break;
  case 'continuepack':{
    phase(g,'finished');const p=packById(a.packId,g);
    g.packId=p.id;g.used=[];resetMix(g);clearRound(g);g.phase='board';break;
  }
  case 'renameplayer':{
    phase(g,'lobby','board','finished');const p=g.players.find(p=>p.id===a.playerId);requireThat(p,'Игрок не найден.',400);const name=validatedPlayerName(g,a.name,p.id);p.name=name;break;
  }
  case 'reissueplayer':{
    phase(g,'lobby','board','finished');const p=g.players.find(p=>p.id===a.playerId);requireThat(p,'Игрок не найден.',400);
    requireThat(tokenValid(a.newToken)&&!auth(g.hostToken,a.newToken)&&!g.players.some(x=>auth(x.token,a.newToken)),'Не удалось выдать новый ключ. Повторите операцию.',400);p.token=a.newToken;break;
  }
  case 'removeplayer':{
    phase(g,'lobby');const i=g.players.findIndex(p=>p.id===a.playerId);
    requireThat(i>=0,'Игрок не найден.',400);g.players.splice(i,1);break;
  }
  case 'settings':{
    phase(g,'lobby','board');const next={targetQuestions:0,theme:'forest',...g.settings};
    if('seconds' in a){requireThat(Number.isInteger(a.seconds)&&a.seconds>=5&&a.seconds<=120,'Выберите от 5 до 120 секунд.',400);next.seconds=a.seconds}
    for(const k of ['penalty','voice'])if(k in a){requireThat(typeof a[k]==='boolean','Параметр должен быть включён или выключен.',400);next[k]=a[k]}
    if('targetQuestions'in a){requireThat([0,5,10,15,20,25].includes(a.targetQuestions),'Выберите весь пакет или 5, 10, 15, 20, 25 вопросов.',400);next.targetQuestions=a.targetQuestions}
    if('theme' in a){requireThat(['forest','rose'].includes(a.theme),'Выберите тему «Классика» или «Розовый бархат».',400);next.theme=a.theme}
    g.settings=next;if(g.phase==='board'&&packComplete(g)){clearRound(g);g.phase='finished'}break;
  }
  case 'adjust':{
    phase(g,'lobby','board','finished');const p=g.players.find(p=>p.id===a.playerId);
    requireThat(p&&Number.isInteger(a.delta)&&a.delta!==0&&Math.abs(a.delta)<=10000&&Number.isSafeInteger(p.score+a.delta),'Выберите игрока и поправку от −10000 до +10000, кроме 0.',400);p.score+=a.delta;break;
  }
  default:throw new DomainError(400,'Неизвестное действие.');
  }
  return g;
}
export function viewGame(g,token,now=Date.now(),joinUrl='',code='',revision=0){
  const p=packById(g.packId,g),isHost=auth(token,g.hostToken),me=g.players.find(p=>auth(p.token,token));
  const q=current(g),show=q&&(g.phase==='revealed'&&!g.result?.canReopen||isHost&&g.phase==='judging');
  return {
    apiVersion:API_VERSION,phase:g.phase,players:g.players.map(({id,name,score,correct,wrong,buzzes})=>({id,name,score,correct,wrong,buzzes})),
    me:me?{id:me.id,name:me.name}:null,isHost,code,packId:p.id,packTitle:p.title,
    board:p.categories.map(c=>({id:c.id,title:c.title,questions:c.questions.map(q=>({id:q.id,points:q.points,used:g.used.includes(q.id)}))})),
    questionInstance:q?questionSerial(g):null,question:q?{id:q.id,question:q.question,points:q.points,category:q.category,...(show?{answer:q.answers[0],explanation:q.explanation}:{})}:null,
    answererId:g.answererId,answerText:g.answerText,deadline:g.deadline,paused:isPaused(g),pausedRemainingMs:isPaused(g)?g.pausedRemainingMs:null,excluded:[...g.excluded],result:g.result?{...g.result}:null,
    ...(g.phase==='intermission'?{intermission:{prompt:TOAST_PROMPTS[toastIndexOf(g)],number:toastIndexOf(g)+1,total:TOAST_PROMPTS.length}}:{}),
    round:g.round,lastBonusAt:bonusBaseline(g),mixCursor:mixCursorOf(g),mixed:mixedInfo(g),settings:{targetQuestions:0,theme:'forest',...g.settings},mini:viewMini(g,me,isHost,now),joinUrl,revision,serverTime:now
  };
}
