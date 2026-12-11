/**
 * 《罗生门》对质台词生成（魔搭 API-Inference，OpenAI 兼容接口）
 * Node 服务端与 EdgeOne 边缘函数共用；模型只生成台词与动作提议，数值由前端规则层结算。
 */

export const DEFAULT_BASE_URL = 'https://api-inference.modelscope.cn/v1/chat/completions';
export const DEFAULT_MODEL = 'Qwen/Qwen3.8-Flash-Next';

const ACTIONS = new Set(['REVISE_ALIBI', 'COUNTER_ACCUSE', 'DEFLECT_LIE', 'LOCK_EVIDENCE', 'CRACK_CONFESS', 'EVADE_SOFT']);

/** 按人物性格区分的即兴表演切入角度，确保相同证据每次对质也有不同腔调与神态 */
const PERSONA_ANGLES = {
  jia: [
    '以整衣敛袖的小动作强自镇定，先以史官本分试探对方，再不情愿地递出新说辞',
    '语气微冷带一丝讥诮，话里话外提醒对方晋王府的权势，措辞老辣滴水不漏',
    '略作沉吟后再改口，故意用“细节记岔”或“一时疏忽”来轻描淡写掩饰破绽',
    '眉宇一紧后迅速恢复官场客套，以退为进把视线往旁人或琐节上引开',
    '压低声音靠近半步，半是辩解半是警告，句式短促有压迫感',
  ],
  wang: [
    '说话前先偷觑四周，声音带几分尖细颤抖，左遮右挡地把责任往外摘',
    '连连摆手急切申辩，用“老奴只是个传话的”“风雪里哪敢多看”来哭穷卖惨',
    '听出不对便骤然提高嗓门反咬一口，急着用自保的口吻撇清干系',
    '神色惶恐却暗藏机灵，话锋打转、欲言又止地把关键话抖落出来',
    '佝着身子急喘两声再开口，字句间满是“伴君如伴虎”的委屈与惊惧',
  ],
  shen: [
    '抱拳硬顶几句军规礼法，被戳中要害时才喉结滚动、咬牙松口',
    '作为武将本就不善圆谎，神情僵硬、额头见汗，字句干脆却藏不住心虚',
    '抬眼避开史官视线，先拿“值守军令”作盾，见瞒不住方才低声吐实',
    '手指紧按刀柄或衣角，语气先硬后软，透着害怕被牵连满门的惊惶',
    '苦笑一声叹口气，说话直言直语、带出禁军值夜的粗粝感与迫不得已',
  ],
  lou: [
    '贼眉鼠眼地搓着手干笑两声，拿市井泼皮的混账话胡搅蛮缠、试图把脏水泼回别人身上',
    '眼珠滴溜溜乱转，先拍胸脯赌咒发誓，话尾却不自觉发虚走音',
    '缩着脖子打哈哈装糊涂，故意扯起赌摊闲话想岔开正题，被盯紧了才急赤白脸反咬',
    '嘴角抽动却硬撑着市井老油条的架子，左推右挡、句句透着贼喊捉贼的狡猾',
    '冷汗顺着鬓角滑下，双手攥紧袖口，口中急促辩解却越描越黑',
  ],
  su: [
    '垂眸轻叹、指尖攥紧粗布衣角，声线柔弱却字字真切，透着被屈打成招后的绝望与委屈',
    '听见转机时微微抬眼，眼眶泛红、声音微颤，鼓起勇气道出当夜被忽略的细节',
    '面对污蔑时忍不住泪落，语气从怯懦转为悲愤，恳求大人明察秋毫还自己与无辜客商清白',
    '低头瑟缩片刻，回想起当夜风声雨声，声音清亮而克制地把前因后果娓娓道来',
    '咬住下唇忍着泪意，话语朴实不绕弯子，透着江南小户女子的隐忍与凄楚',
  ],
  zhu: [
    '习惯性地按了按腰间铁尺，先搬出“旧案已画押结卷”的官场规矩试图敷衍过去',
    '眉头紧锁、嗓音低沉，拿办案多年的老资历打官腔，实则心虚护着原审知县的体面',
    '干咳两声避开目光，话里半推半就地把疏漏推给“当夜雨大”“人手不足”',
    '见实锤摆在眼前，脸色骤变、额头渗汗，语气由硬转软、不情愿地松口认账',
    '抱拳长叹一声，卸下公门老油条的架势，低声道出衙门里身不由己的苦衷',
  ],
  li: [
    '强作镇定地抚平官袍补子，先拿“一番救驾忠心”给自己贴金，被追问药性时语气骤急',
    '眉梢一挑、抢白辩解，竭力把江湖偏方吹成仙丹妙药，见证物露馅便急着替自己开脱',
    '额头微汗、说话语速加快，嘴上喊着“下官人微言轻”，眼神却心虚闪烁',
    '脸色涨红、猛地拍袖喊冤，急着撇清干系、替自己辩解脱罪',
    '声音发颤、气势骤泄，从自负邀功变成惊惶求饶，句句透着小官闯下大祸的恐慌',
  ],
  cui: [
    '垂着眼皮缓声慢语，嗓音阴冷尖细，拿司礼监与御药房的宫规挡箭，滴水不漏',
    '嘴角扯出一丝冷笑，轻描淡写把寒药说成“清热通腑”，话里暗藏宫闱背景的威慑',
    '听到外臣反咬时细眼微眯、骤然变脸，冷哼一声反唇相讥、寸步不让',
    '脸色发青却仍端着老太监的城府，半遮半掩地暗示内殿另有主子拿主意',
    '袖中指尖微颤，察觉大势已去方才撕破脸皮，把深藏心底的隐秘和盘托出',
  ],
  fang: [
    '慢条斯理地捋着花白长须，先搬出“大局为重”“安抚中外人心”的阁臣官腔打太极',
    '眉头深锁、轻叹一声，以老成持重的长者口吻把失察轻描淡写为“一时权宜”',
    '眼神游移、避重就轻，先称“内廷汤药非外朝所知”，见铁证在前才改口认下',
    '老脸骤白却仍维持首辅仪态，话里透出既怕后宫党争又怕史笔留骂名的两难',
    '长吁短叹、颓然垂首，卸下官场圆滑，沉声认下自己纵容姑息、拟赏遮丑之过',
  ],
  chang: [
    '抱拳挺直腰背，先拿北门禁军常规轮值的军令挡箭，眼神警惕地打量史官手中的证物',
    '眉峰微蹙、喉结轻动，话语沉稳克制却暗藏防备，生怕背上卖主求荣的骂名',
    '听到秦王府旧将反咬时脸色骤冷，冷哼一声咬牙反击，字句间透着兔死狗烹的寒意',
    '额头见汗、手指紧扣腰带铜扣，先试图把换防推作“孤营迫于威逼”，再不情愿松口',
    '长叹一声松开拳头，卸下武将硬撑的架子，沉声抖出初三亥时密令与北门落闸的实情',
  ],
  yuchi: [
    '虎目圆睁、声如洪钟，先以战场悍将的霸气喝断史官，一口咬定东宫作乱在先',
    '大手按住腰间横刀刀柄，语气粗豪直率、毫不客气，反呛史官不知当日生死一线',
    '听见实证戳破时冷笑一声、脖子一梗，干脆把锅顺势甩向守门将领或朝堂重臣',
    '浓眉倒竖、怒意上涌，护主心切地替秦王辩护，字句短促凌厉极具沙场压迫感',
    '索性拍案大笑、破罐破摔，以“敢作敢当”的豪烈口吻将设伏射杀与披甲闯海池和盘托出',
  ],
  chen: [
    '整袖垂眸、慢条斯理，以南陈皇室遗贵与门下侍中的从容仪态大谈“社稷大义”',
    '轻捋长须、话锋温润却滴水不漏，擅长把兵变逼宫粉饰成“圣断平乱、顺天授玺”',
    '听见北门密令牵连门下省时眼皮微跳，仍强压惊色，辩称提前备诏乃为防京师大乱',
    '微微摇头轻叹，语气诚恳老辣，借“成王败寇、史册安民”之理反劝史官莫要深究',
    '闭目沉吟片刻后睁眼直视史官，卸下冠冕堂皇的官话，低声道出海池血甲惊驾的真相',
  ],
  wangjun: [
    '腆着脸拍胸脯喊冤，拿“大义灭亲”“忠君报国”往自己脸上贴金，眼珠却心虚乱转',
    '嗓音发尖发急，嘴上硬撑军中副统制的架子，被证据戳到痛处便急赤白脸把锅甩给上峰',
    '喉结连滚、额头冒汗，支支吾吾拿“行军记岔了日期”敷衍，字句透着市井军痞的贪鄙油滑',
    '听见旧主岳家军名号便浑身一颤，色厉内荏地扯高嗓门反咬主审官早知状纸内情',
    '双膝发软、彻底撕破脸皮，以小人物替权贵当脏刀的委屈与惊惶把收银构陷全盘托出',
  ],
  moqi: [
    '冷着脸拂袖整冠，以御史中丞的高傲官腔先拿“国法森严”“军国大狱”压人',
    '眼皮微垂、语带森寒讥诮，轻描淡写把严刑罗织说成“循律用讯”，透着酷吏老辣城府',
    '眉峰骤沉、冷笑反唇相讥，动辄搬出秦相爷与朝廷和议大局暗中威慑问案御史',
    '脸色发青却仍硬顶体面，见实锤难辩便冷酷地寻隙卸责、拒不独自担罪',
    '指节叩案、气势终于折断，在铁证与密札抄本前露出酷吏沦为权相鹰犬的怨毒与不甘',
  ],
  zhou: [
    '垂眸轻叹、双手拢入官袖，语气儒雅克制却难掩良心煎熬，先以大理寺规制小心回护',
    '眉宇紧锁、神色沉郁，言语间欲言又止，透出夹在酷吏与忠良之间进退维谷的压抑',
    '听见同僚当面甩锅时脸色骤白，指尖微颤，压抑多月的悲愤终于冲破官场隐忍',
    '摘帽垂首、声音微哑，坦承自己畏惧权相淫威违心用印，字句间满是读书人的愧悔',
    '目光转清、语气陡然决绝，宁可挂冠弃官也要当堂摊开血供底证与除夕密札原话',
  ],
  zhao: [
    '垂眸摩挲袖中玉玺绶带，语声阴柔却暗藏刀锋，先搬出“始皇近侍行符玺事”的身份压人',
    '细眼微眯、扯出一抹冷笑，把扣留原诏轻描淡写为“奉命权宜”，话里暗藏推责机锋',
    '察觉被同伙反咬时骤然压低嗓音，言辞刁钻狠辣，句句拿秦法与二世威权敲打史官',
    '神色不动如山、手指轻敲竹简，话里话外反讽他人贪恋权位，试图把水搅浑',
    '彻底撕下恭顺面具，嗓音微尖而凌厉，冷酷直陈“扶苏立则吾辈无活路”的宫廷丛林法则',
  ],
  lisi: [
    '缓步整肃玄黑朝服，以辅佐始皇一统六国的老相国威仪打官腔，先称一切皆为“安天下大局”',
    '眉头紧锁、轻叹一声，拿“六国初定、大军在外”为秘不发丧与鲍鱼乱臭辩护，语气老成沉重',
    '见铁证在前老脸骤白，指尖微颤却仍强撑法家宗师体面，极力将主谋之责往外撇清',
    '闭目默然片刻方才开口，言语间透出既畏蒙恬夺相又惧史笔千秋骂名的煎熬与羞愧',
    '仰天长叹、垂首泄气，卸下所有官场遮掩，悲怆认下自己因贪生恋位而洒泪副署伪诏之耻',
  ],
  huhai: [
    '扬起下巴故作储君威严，拿“父皇最宠本公子”自夸，被追问细节时眼神却止不住闪烁',
    '听出质疑便急躁拍案、声音拔高，色厉内荏地把兄长扶苏贬作“忤逆不孝”，试图掩饰心虚',
    '见人当面反咬自己时脸色霎白、语速失控，气急败坏地急着撇清主谋罪责',
    '额头冷汗涔涔、手忙脚乱攥紧衣袖，把扣诏拟伪的责任拼命往外推脱',
    '防线崩塌后彻底慌了神，连连摆手求饶辩解，言语间尽显二十岁少公子色厉内荏的懦弱惊惶',
  ],
  han: [
    '挺直金吾卫甲胄硬顶几句朝廷礼例，一被问及石榴树与仗院帷幕便不自觉抬手拭汗',
    '武将出身不善粉饰，先拿“常例换防”“偶感风寒”强撑，被实证顶住便骤然急声卸责',
    '喉结微动、眼神飘向殿门，字句干脆却透着事败惧诛满门的惊惶与懊丧',
    '咬牙握紧腰间刀环，从强硬抵赖转为激愤自辩，句式短促带军伍粗粝感',
    '垂首苦笑一声长叹，承认一介武夫卷入南衙北司死斗，败在一阵天意难测的朔风里',
  ],
  qiu: [
    '微微眯起细眼、语调阴冷从容，字里行间暗藏神策军五百横刀与北司虎符的无形威慑',
    '嘴角扯出一抹讥诮冷笑，把破帷劫驾说成“舍命保驾”，拿王涯画押供状反压史官',
    '听见外臣与武夫当面反咬时骤然变脸，嗓音尖寒刻薄、步步紧逼地掀桌亮出密约草稿',
    '抚平蟒纹宦袍袖口，半是傲慢半是警告，毫不避讳北司权柄早已凌驾天子与南衙之上',
    '撕下恭顺内侍的假面，冷声直陈宫廷弱肉强食的铁律，迫使史官掂量手中那支史笔的分量',
  ],
  shu: [
    '轻抚绯袍玉带、保持当朝宰相的清高仪度，先以“朝仪常例”“南衙清流”撇清密谋干系',
    '眉峰一凛、言辞犀利如刀，极力将话锋引向当夜变故与百官蒙冤之惨状',
    '见焦黑密约私印摆在案前脸色骤白，略作沉吟后方才承认共谋除阉、仍力辩绝非谋逆',
    '声线清朗却压着悲愤颤意，痛陈老宰相王涯政事堂饮茶蒙冤屈招之惨状，求史官秉笔直书',
    '长叹合目、卸下官场机锋，坦然认下甘露筹谋之责，字句间满是士大夫除阉未竟的悲壮',
  ],
  pufu: [
    '频频拿帕子揩去鬓角暑汗，先拿“两淮商疲课重”“循历任旧例”打圆场，眼神却心虚发飘',
    '说话前先偷觑堂上神色，嗓音微颤发虚，极力把自己摘成按章签押的糊涂老官',
    '见运库朱签摆在案前顿时腿软，急赤白脸地喊冤求饶、极力撇清大头分肥之责',
    '拱手苦笑、满脸委屈求饶，絮叨“扬州差务开销太大、卑职不过分些残羹”，透着贪官色厉内荏',
    '汗湿官领、彻底崩溃认账，话语断续却不敢再护同僚，一五一十抖落预提盐引的黑幕',
  ],
  gaoheng: [
    '慢条斯理地摩挲翡翠扳指，以总管内务府大臣与国舅爷的傲慢威仪拿“南巡差务”“圣恩体面”压人',
    '眼皮微垂、冷笑一声，轻描淡写把巨额汇票说成“内务府公办采买”，口风森严老辣滴水不漏',
    '听见同僚反咬时骤然眸光一寒，声色俱厉地反斥对方污蔑椒房外戚，步步紧逼试探章京底气',
    '脸色阴沉却仍强端显贵架子，见实据逼近便冷酷地矢口否认、把过错往外推',
    '摘下朝珠重重拍案，防线崩裂后露出权贵倾颓前的惊怒与怨毒，终于认下截留盐利与暗中递信',
  ],
  lujianzeng: [
    '微捋花白长须、轻摇折扇保持江南文坛名宿的清高风度，先以“老迈致仕、闭门校书”挡箭',
    '神色沉郁、语带机锋，既极力回护京师姻亲与文士清名，又暗含对盐政权贵卸磨杀驴的冷意',
    '听见被当面扣罪时指尖微颤，悲愤难抑，终究决定亮出保命底牌',
    '闭目长叹、声线沙哑沧桑，痛陈盛世盐场积弊已深、老臣夹在权贵与皇威之间进退两难',
    '摘帽垂首、老泪纵横，卸下文人清高遮掩，坦然招认得茶盐暗信后焚册留账的始末',
  ],
  zhouyi: [
    '搓着手连声喊冤，先搬出太医院温补旧方与医者仁心表白清白，眼底却藏不住慌乱',
    '额头沁出细汗、嗓音发抖，语速骤快地辩称只管照方抓药、不敢过问中书省朝政',
    '见药渣与朱签亮出便双膝发软，急忙改口喊冤、辩称自己系受人威逼',
    '喉结滚动、偷觑堂外细雨，言语间满是夹在权相与圣意之间苟活的小吏惊惶',
    '连连叩首痛哭失声，卸下所有遮掩，急切抖出当年换方与受逼封口的实情',
  ],
  chenning: [
    '整袖冷笑、眉目阴鸷，以明初酷吏与中书省心腹的老辣架势先拿国法体例压人',
    '眼皮微垂、语调森寒讥诮，轻描淡写把弹劾构陷说成“风闻言事”，句句滴水不漏',
    '听见旧部攀咬时指节轻叩公案，反唇相讥把失职之过往旁处推，口风严密',
    '脸色发青却仍硬撑淮西权臣威仪，话里话外暗讽问案御史莫要轻易触碰奉天殿深宫旧事',
    '大势已去时索性冷笑撕破伪装，字句狠厉地直陈党争你死我活、成王败寇的官场铁律',
  ],
  tujie: [
    '微微拱手、神色克制紧绷，先以“大义灭亲首告逆谋”的清流姿态极力撇清旧年瓜葛',
    '听见奉天殿面奏四字便眼神微敛，拿“外臣不敢妄揣圣意”小心挡箭，字句极其谨慎',
    '见人当面反咬自己经手旧档时脸色骤变，压抑不住惊怒而亮出实情自保',
    '额角见汗、呼吸略促，在旧稿批墨与药档暗押铁证前辩无可辩，语调从端庄转为苦涩',
    '闭目长叹、卸下首告功臣的假面，沉声道出当年隐匿旧档与今朝借废相大局搏命自保的实情',
  ],
};

const GENERIC_ANGLES = [
  '神色微凝、先整衣敛袖强自镇定，试探问案官手上还有多少实据，再不情愿地开口回应',
  '眉宇一紧后迅速压下心慌，语气先硬后软，试图拿细节琐事或礼法常理来遮掩破绽',
  '眼神略微闪躲、指尖轻攥袖口，字句间既想自保脱身，又暗藏对同案之人的忌惮',
  '冷笑或长叹一声后再接话，语速时缓时急，透着公堂之上寸步不让的心理博弈',
  '额角微汗却仍竭力维持体面，先反问一句试探虚实，话锋一转才把关键原委带出',
];

function pickAngle(speakerId) {
  const pool = PERSONA_ANGLES[speakerId] || GENERIC_ANGLES;
  return pool[Math.floor(Math.random() * pool.length)];
}

function extractJson(text) {
  const s = text.indexOf('{');
  const e = text.lastIndexOf('}');
  if (s === -1 || e <= s) return null;
  try {
    return JSON.parse(text.slice(s, e + 1));
  } catch {
    return null;
  }
}

const COMPOUND_SURNAMES = ['万俟', '尉迟', '司马', '上官', '欧阳', '诸葛', '皇甫'];
const NON_SURNAME_PREFIXES = ['同州', '富民', '女奴', '中尉', '小'];
const GENERIC_SURNAME_SUFFIXES = ['大人', '老爷', '老贼'];

/** 按官职/身份提取高区分度称谓关键词（结合姓氏组合，防止泛称误伤） */
const NPC_TITLE_MENTION_RULES = [
  { re: /首辅/, globals: ['内阁首辅', '首辅', '阁老'], surnameSuffixes: ['阁老', '首辅', '相'] },
  { re: /大学士/, globals: ['大学士', '阁老'], surnameSuffixes: ['阁老', '学士', '相'] },
  { re: /丞相/, globals: ['左丞相', '丞相'], surnameSuffixes: ['丞相', '相国', '相'] },
  { re: /宰相|同平章事/, globals: ['当朝宰相', '宰相'], surnameSuffixes: ['宰相', '相公', '相'] },
  { re: /侍中/, globals: ['侍中'], surnameSuffixes: ['侍中'] },
  { re: /国舅/, globals: ['国舅爷', '国舅', '内务府大臣'], surnameSuffixes: ['国舅'] },
  { re: /盐政/, globals: ['两淮盐政', '盐政'], surnameSuffixes: ['盐政'] },
  { re: /盐运使/, globals: ['盐运使', '运使'], surnameSuffixes: ['运使'] },
  { re: /鸿胪寺丞/, globals: ['鸿胪寺丞', '寺丞'], surnameSuffixes: ['寺丞'] },
  { re: /司礼监/, globals: ['司礼监'], surnameSuffixes: ['公公', '太监'] },
  { re: /太监|内侍|都知/, globals: [], surnameSuffixes: ['公公', '太监'] },
  { re: /中车府令/, globals: ['中车府令'], surnameSuffixes: ['府令', '公公'] },
  { re: /护军中尉/, globals: ['护军中尉', '中尉'], surnameSuffixes: ['中尉', '公公'] },
  { re: /少公子/, globals: ['少公子'], surnameSuffixes: ['公子'] },
  { re: /忠国公/, globals: ['忠国公'], surnameSuffixes: ['国公'] },
  { re: /大将军/, globals: ['大将军'], surnameSuffixes: ['大将军', '将军'] },
  { re: /将军/, globals: [], surnameSuffixes: ['将军'] },
  { re: /副将/, globals: ['中军副将', '副将'], surnameSuffixes: ['副将'] },
  { re: /中郎将/, globals: ['中郎将'], surnameSuffixes: ['中郎将', '将军'] },
  { re: /副统制/, globals: ['副统制'], surnameSuffixes: ['统制'] },
  { re: /大理卿/, globals: ['大理卿'], surnameSuffixes: ['大理卿', '正卿'] },
  { re: /御史中丞/, globals: ['御史中丞', '中丞'], surnameSuffixes: ['中丞'] },
  { re: /长史/, globals: ['长史'], surnameSuffixes: ['长史'] },
  { re: /太医|御医|尚药奉御/, globals: [], surnameSuffixes: ['太医', '御医'] },
  { re: /尚食奉御|光禄少卿/, globals: ['光禄少卿', '尚食奉御'], surnameSuffixes: ['少卿'] },
  { re: /将作大匠/, globals: ['将作大匠'], surnameSuffixes: ['大匠'] },
  { re: /正主考|左庶子/, globals: ['正主考', '左庶子'], surnameSuffixes: ['主考'] },
  { re: /同考房官/, globals: ['同考房官', '房官'], surnameSuffixes: ['房官'] },
  { re: /大司农/, globals: ['大司农'], surnameSuffixes: ['司农'] },
  { re: /廷尉正/, globals: ['廷尉正'], surnameSuffixes: ['廷尉'] },
  { re: /提调/, globals: ['军需局提调', '提调'], surnameSuffixes: ['提调'] },
  { re: /知府/, globals: ['知府'], surnameSuffixes: ['知府', '府台'] },
  { re: /知县/, globals: [], surnameSuffixes: ['知县', '县令'] },
  { re: /郡丞/, globals: ['郡丞'], surnameSuffixes: ['郡丞'] },
  { re: /狱掾/, globals: ['狱掾'], surnameSuffixes: ['狱掾'] },
  { re: /捕头/, globals: ['总捕头'], surnameSuffixes: ['捕头'] },
  { re: /审刑院判官/, globals: ['判官'], surnameSuffixes: ['判官'] },
  { re: /推官/, globals: ['推官'], surnameSuffixes: ['推官'] },
  { re: /师爷/, globals: ['师爷'], surnameSuffixes: ['师爷'] },
  { re: /门丁/, globals: ['门丁'], surnameSuffixes: ['门丁'] },
  { re: /仵作/, globals: ['仵作'], surnameSuffixes: ['仵作'] },
  { re: /庙官/, globals: ['庙官'], surnameSuffixes: ['庙官'] },
  { re: /货郎/, globals: ['旧货郎', '货郎'], surnameSuffixes: ['货郎'] },
  { re: /窑主/, globals: ['窑主', '赵黑子'], surnameSuffixes: ['窑主'] },
  { re: /草鞋匠/, globals: ['草鞋匠'], surnameSuffixes: [] },
  { re: /秀才/, globals: ['秀才'], surnameSuffixes: ['秀才'] },
  { re: /主事/, globals: [], surnameSuffixes: ['主事'] },
  { re: /经历/, globals: [], surnameSuffixes: ['经历'] },
  { re: /太常/, globals: ['太常'], surnameSuffixes: ['太常'] },
  { re: /校尉/, globals: [], surnameSuffixes: ['校尉'] },
  { re: /舍人/, globals: [], surnameSuffixes: ['舍人'] },
  { re: /里正/, globals: ['里正'], surnameSuffixes: ['里正'] },
  { re: /里老/, globals: ['里老'], surnameSuffixes: ['里老'] },
];

function extractSurname(name) {
  const s = String(name || '').trim();
  if (s.length < 2 || s.length > 4) return '';
  if (NON_SURNAME_PREFIXES.some((p) => s.startsWith(p))) return '';
  for (const cs of COMPOUND_SURNAMES) {
    if (s.startsWith(cs)) return cs;
  }
  return s[0];
}

/** 提取某证人对应的姓名与高区分度官职/别称匹配词 */
export function extractNpcMentionTokens(npc, caseNpcs = []) {
  const tokens = new Set();
  const name = String(npc?.name || '').trim();
  const title = String(npc?.title || '').trim();
  if (name) tokens.add(name);

  const surname = extractSurname(name);
  const sameSurnameCount = surname
    ? caseNpcs.filter((n) => extractSurname(n?.name) === surname).length
    : 0;

  for (const rule of NPC_TITLE_MENTION_RULES) {
    if (rule.re.test(title)) {
      for (const g of rule.globals) tokens.add(g);
      if (surname && sameSurnameCount === 1) {
        for (const sf of rule.surnameSuffixes) tokens.add(`${surname}${sf}`);
      }
    }
  }
  if (surname && sameSurnameCount === 1 && !/(氏|女|之父|家主|婆)$/.test(name)) {
    for (const gs of GENERIC_SURNAME_SUFFIXES) tokens.add(`${surname}${gs}`);
  }
  return [...tokens];
}

/** 计算本轮未被授权提及的其他同案证人及其专属禁用匹配词 */
function collectUnauthorizedNpcSpecs(context = {}) {
  const caseNpcs = Array.isArray(context.caseNpcs) ? context.caseNpcs.filter((n) => n && n.id && n.name) : [];
  if (!caseNpcs.length) return [];

  const speakerNpcId = context.speakerNpcId || context.speaker?.id || '';
  const selectedNpcIds = Array.isArray(context.selectedNpcIds) ? context.selectedNpcIds.filter(Boolean) : [];
  const cardNpcIds = [context.cardA?.npcId, context.cardB?.npcId].filter(Boolean);
  const accuseNpcId = context.accuseNpcId || '';
  const accuseName = String(context.accuseName || '').trim();

  const authorizedIds = new Set([speakerNpcId, ...selectedNpcIds, ...cardNpcIds, accuseNpcId].filter(Boolean));
  if (accuseName) {
    for (const n of caseNpcs) {
      if (n.name === accuseName) authorizedIds.add(n.id);
    }
  }

  const allowedCorpus = [
    context.coreFacts,
    context.mustSay,
    context.newText,
    context.fallbackDialogue,
    context.cardA?.label,
    context.cardA?.text,
    context.cardB?.label,
    context.cardB?.text,
    ...(Array.isArray(context.allowedTexts) ? context.allowedTexts : []),
  ]
    .filter((v) => typeof v === 'string' && v.trim())
    .join('\n');

  const tokenMap = new Map(caseNpcs.map((n) => [n.id, extractNpcMentionTokens(n, caseNpcs)]));

  // 若某个证人的姓名或核心称谓已出现在 coreFacts / newText / fallbackDialogue / 选中两张卡中，则本轮合法授权提及该证人
  for (const n of caseNpcs) {
    if (authorizedIds.has(n.id)) continue;
    const toks = tokenMap.get(n.id) || [];
    if (toks.some((t) => allowedCorpus.includes(t))) {
      authorizedIds.add(n.id);
    }
  }

  // 与已授权证人共享的称谓词（例如同案双御史中丞）一律剔除，绝不误伤
  const authorizedTokens = new Set();
  for (const nid of authorizedIds) {
    for (const t of tokenMap.get(nid) || []) authorizedTokens.add(t);
  }

  const specs = [];
  for (const n of caseNpcs) {
    if (authorizedIds.has(n.id)) continue;
    const forbiddenTokens = (tokenMap.get(n.id) || []).filter((t) => t && !authorizedTokens.has(t));
    if (forbiddenTokens.length) {
      specs.push({ npcId: n.id, npcName: n.name, npcTitle: n.title || '', tokens: forbiddenTokens });
    }
  }
  return specs;
}

/** 检测 AI 生成对白是否越界提及未授权的同案其他证人；命中返回详情，否则返回 null */
export function findUnauthorizedNpcMention(dialogue, context = {}) {
  const text = String(dialogue || '').trim();
  if (!text) return null;
  const specs = collectUnauthorizedNpcSpecs(context);
  for (const spec of specs) {
    for (const token of spec.tokens) {
      if (text.includes(token)) {
        return { npcId: spec.npcId, npcName: spec.npcName, token };
      }
    }
  }
  return null;
}

/** 纯函数判断：AI 生成台词是否擅自点名或影射未授权的同案其他证人 */
export function hasUnauthorizedNpcMention(dialogue, context = {}) {
  return Boolean(findUnauthorizedNpcMention(dialogue, context));
}

function finalizeClashDialogue(parsed, modelName, body) {
  if (!parsed || typeof parsed.dialogue !== 'string' || !parsed.dialogue.trim()) {
    return { ok: false, reason: '模型输出无法解析' };
  }
  const dialogue = parsed.dialogue.trim().slice(0, 160);
  const proposedAction = ACTIONS.has(parsed.proposedAction) ? parsed.proposedAction : 'EVADE_SOFT';

  const violation = findUnauthorizedNpcMention(dialogue, body);
  if (violation) {
    console.warn(
      `[clashCore] 拦截 AI 越界提及未授权证人「${violation.npcName}」(命中词: ${violation.token})，已安全回退确定性台词`
    );
    const fallback = typeof body?.fallbackDialogue === 'string' ? body.fallbackDialogue.trim() : '';
    if (fallback) {
      return {
        ok: true,
        modelName: `${modelName} (fallback)`,
        dialogue: fallback,
        proposedAction: ACTIONS.has(body?.fallbackAction) ? body.fallbackAction : proposedAction,
        fallbackUsed: true,
        fallbackReason: `unauthorized-npc-mention:${violation.npcId}:${violation.token}`,
      };
    }
    return {
      ok: false,
      reason: `AI 越界提及未授权证人「${violation.npcName}」`,
    };
  }

  return {
    ok: true,
    modelName,
    dialogue,
    proposedAction,
  };
}

export function buildMessages(body) {
  const sp = body.speaker || {};
  const intent = body.coreFacts || body.mustSay || '';
  const angle = pickAngle(sp.id);
  const recent = Array.isArray(body.recentReplies) ? body.recentReplies.filter(Boolean).slice(-3) : [];
  const labelA = body.cardA?.label || '证据甲';
  const labelB = body.cardB?.label || '证据乙';
  const speakerRevised = Array.isArray(body.speakerRevisedTestimonies)
    ? body.speakerRevisedTestimonies.filter(Boolean)
    : [];
  const otherRevised = Array.isArray(body.otherRevisedTestimonies)
    ? body.otherRevisedTestimonies.filter(Boolean)
    : [];

  const formatRevisedEntry = (item) => {
    if (typeof item === 'string') return `- ${item}`;
    const prefix = [item.npcName, item.timeLabel].filter(Boolean).join(' · ');
    const tag = item.bluffed ? '（此前辩解口径）' : '（已当堂改口承认）';
    const bodyText = item.text || item.summary || '';
    return `- ${prefix ? `【${prefix}】` : ''}${tag}：${bodyText}`;
  };

  const revisedRuleBlock = speakerRevised.length
    ? `\n【你此前已当堂改口/承认的既定证词（严禁推翻或否认）】：\n${speakerRevised.map(formatRevisedEntry).join('\n')}`
    : '';
  const otherRevisedBlock = otherRevised.length
    ? `\n【本轮所涉他方已当堂改口的证词参考】：\n${otherRevised.map(formatRevisedEntry).join('\n')}`
    : '';

  const situation = {
    hit: body.willConfess
      ? `证据已彻底击穿你的防线，你必须当场吐露全部核心实情，不能再遮掩。\n核心事实意图：${intent}`
      : `这两份材料当面戳穿了你口供的漏洞，你无法硬顶，必须按下列核心事实改口认账${body.accuseName ? `，并顺势把责任推给${body.accuseName}` : ''}。\n核心事实意图：${intent}`,
    bluff: `这两份材料虽戳中你原话的漏洞，但你此刻口风仍紧、心存侥幸，**绝不能承认真相或供出同伙**！你必须老辣地改口编出一段体面但仍是假话的官腔辩解来硬圆过去。\n硬圆谎意图（严禁透露真相）：${intent}`,
    bluff_hold: `史官再次拿【${labelA}】和【${labelB}】来逼问，但你刚才已经用体面假话圆了过去，此刻口风仍紧，必须冷笑坚持刚才的假口供，讥讽对方拿不出新实据就别白费口舌，绝不松口。`,
    repeat: `史官又一次拿【${labelA}】和【${labelB}】冷饭重炒，这件事你方才早已应对过，必须紧扣这两件具体旧事不耐烦地敷衍或呛声回去，不得透露新信息。`,
    locked: `你此刻口风严实、料定史官拿你没办法，面对【${labelA}】和【${labelB}】干脆闭口拒答，只用极短的讽刺或冷淡动作挡回去。`,
    miss: `史官拿【${labelA}】和【${labelB}】试图拼凑矛盾，但按当前卷宗这两处尚构不成直接破绽。你必须紧扣这两份具体材料的原文，先用一句清晰具体的古风说理**正面点破这两处为何在逻辑上并不冲突**（例如：同一时辰内先后相容如先弥留后驾崩、事由/视角各异、或虽有关联却尚无实据推翻原话），切忌只抛“风马牛不相及/南辕北辙”这类空洞套话敷衍；同时绝不改口也不吐露新线索，**严禁为了强辩“不矛盾”而推翻、否认或违背你此前已经改口承认过的事实、时间、地点与指认过的人名**。`,
  }[body.outcome] || '针对眼下两件材料从容搪塞。';

  const antiRepeatRule = recent.length
    ? `\n禁令（防复读）：以下是你刚才已经说过的几句话，**严禁使用相近的开头、神态动作或相同句式**：\n${recent.map((r, i) => `- 之前第${i + 1}句：${r}`).join('\n')}`
    : '';

  const unauthorizedSpecs = collectUnauthorizedNpcSpecs(body);
  const noCrossAccuseLine = unauthorizedSpecs.length
    ? `\n禁令（严禁越界攀咬）：本轮核心事实与两张卡片均未涉及以下同案证人，**严禁以姓名、姓氏尊称或官职别称提及、影射或攀咬**：${unauthorizedSpecs
        .map((u) => `${u.npcName}${u.npcTitle ? `（${u.npcTitle}）` : ''}`)
        .join('、')}。`
    : '';

  const eraSetting = body.eraSetting || '北宋开宝九年';
  const interrogatorRole = body.interrogatorRole || '奉命修撰《太祖实录》的史官';
  const system = `你在扮演古风推理游戏《羅生門》卷宗《${body.caseTitle || '烛影斧声'}》中的人物：${sp.name}（${sp.title}），${eraSetting}。
隐秘动机：${sp.secretMotive || '保身避祸'}。
当前心理：口供破绽 ${sp.crack ?? 20}/100，口风 ${sp.guard ?? 50}/100${sp.confessed ? '（已招供）' : ''}。
此前经历：${(sp.memory || []).join('；') || '首次接受当堂勘问'}。${revisedRuleBlock}${otherRevisedBlock}
对话对象是${interrogatorRole}。
本次情形：${situation}
本次即兴表演切入点（第 ${body.turn || 1} 轮 · 随心微调神态）：${angle}。${antiRepeatRule}${noCrossAccuseLine}
铁律要求：
1. **严禁照抄参考句原文或固定模板！** 每次必须用符合时代背景（${eraSetting}）的人物措辞、句式节奏与独特神态动作即兴演绎，但上述「核心事实意图」必须准确表达、不可篡改关键事实与立场。
2. 必须贴合本次拿出的两份具体材料【${labelA}】【${labelB}】来回话，如果问案官附了追问，务必正面拆招或接话；禁止说空洞套话，且**严禁提及本次未出示的密笺、暗档或其他物证**。
3. **严禁在任何回复（尤其是问偏拒答时）中推翻、否认或违背你此前已经改口承认的事实与人名**，亦不得篡改卡片上已写明的现行证词！
4. **严禁越界加戏攀咬其他证人！** 只能严格围绕本轮「核心事实意图」（及如有明确指认对象时对应的被指认者）润色，**严禁私自点名、影射或攀咬核心事实与当前选中两张卡均未提及的同案其他证人（包括其姓名及官职别称，如“阁老/首辅”等）**。
5. 全长 45-85 字，通俗古代白话夹少量古风用语，必须带一处神态/小动作（可用括号写在开头或融进句子）与“……”对话引号；禁止编造与事实意图相悖的新情节。
只输出 JSON：{"proposedAction":"REVISE_ALIBI|COUNTER_ACCUSE|DEFLECT_LIE|LOCK_EVIDENCE|CRACK_CONFESS|EVADE_SOFT","dialogue":"..."}`;

  const user = `问案官亮出第一张：【${body.cardA?.label}】——${body.cardA?.text}\n紧接着拍出第二张：【${body.cardB?.label}】——${body.cardB?.text}${
    body.question ? `\n问案官沉声追问：“${body.question}”` : '\n（问案官并未多言，只把这两份东西摆在你面前冷冷看着你）'
  }\n请即兴演绎并直接输出 JSON。`;

  return [
    { role: 'system', content: system },
    { role: 'user', content: user },
  ];
}

const DASHSCOPE_CHAT_URL = 'https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions';
const DEFAULT_DASHSCOPE_MODEL = 'qwen-plus';

/** 调用模型；支持魔搭与阿里云百炼个人 Key，无魔搭密钥时支持本地 Google AI Ultra；失败返回 { ok:false, reason } */
export async function generateClash(body, env, fetchImpl = fetch) {
  const userKey = String(body.userApiKey || '').trim();
  const userProvider = body.userProvider === 'dashscope' ? 'dashscope' : 'modelscope';
  const userModel = String(body.userModel || '').trim();

  const useDashScope = Boolean(userKey && userProvider === 'dashscope');
  const openAiKey = useDashScope ? userKey : userKey || env.MODELSCOPE_API_KEY || '';
  const geminiApiKey = !openAiKey ? env.GEMINI_API_KEY || '' : '';
  if (!openAiKey && !geminiApiKey) return { ok: false, reason: '未配置推理密钥' };

  const messages = buildMessages(body);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), geminiApiKey ? 45_000 : 8500);
  try {
    if (geminiApiKey) {
      const gModel = env.GEMINI_CASE_MODEL || 'gemini-4-hydrogen';
      const thinkingLevel = String(env.GEMINI_THINKING_LEVEL || 'HIGH').toUpperCase();
      const systemMsg = messages
        .filter((m) => m.role === 'system')
        .map((m) => m.content)
        .join('\n\n');
      const userContents = messages
        .filter((m) => m.role !== 'system')
        .map((m) => ({ role: 'user', parts: [{ text: m.content }] }));
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(gModel)}:generateContent?key=${encodeURIComponent(geminiApiKey)}`;
      const resp = await fetchImpl(url, {
        method: 'POST',
        signal: controller.signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemMsg }] },
          contents: userContents,
          generationConfig: {
            temperature: 0.92,
            topP: 0.92,
            maxOutputTokens: 16384,
            responseMimeType: 'application/json',
            thinkingConfig: { thinkingLevel },
          },
        }),
      });
      if (!resp.ok) return { ok: false, reason: `Gemini 上游 ${resp.status}` };
      const json = await resp.json();
      const parts = json?.candidates?.[0]?.content?.parts || [];
      const content = parts
        .filter((p) => !p?.thought && typeof p?.text === 'string')
        .map((p) => p.text)
        .join('');
      const parsed = extractJson(content);
      return finalizeClashDialogue(parsed, `${gModel} (${thinkingLevel})`, body);
    }

    const baseUrl = useDashScope ? DASHSCOPE_CHAT_URL : env.MODELSCOPE_BASE_URL || DEFAULT_BASE_URL;
    const model = useDashScope
      ? userModel || DEFAULT_DASHSCOPE_MODEL
      : userModel || env.MODELSCOPE_MODEL || DEFAULT_MODEL;

    const resp = await fetchImpl(baseUrl, {
      method: 'POST',
      signal: controller.signal,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${openAiKey}` },
      body: JSON.stringify({
        model,
        temperature: 0.92,
        top_p: 0.92,
        presence_penalty: 0.45,
        max_tokens: 260,
        ...(useDashScope ? {} : { enable_thinking: false }),
        messages,
      }),
    });
    if (!resp.ok) return { ok: false, reason: `上游 ${resp.status}` };
    const json = await resp.json();
    const parsed = extractJson(json?.choices?.[0]?.message?.content || '');
    return finalizeClashDialogue(parsed, model, body);
  } catch {
    return { ok: false, reason: '推理超时' };
  } finally {
    clearTimeout(timer);
  }
}
