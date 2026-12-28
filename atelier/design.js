export const palette = {
  stone: { primary:'#ddd5c7', secondary:'#29282a' },
  rust: { primary:'#c64521', secondary:'#f0cf9b' },
  moss: { primary:'#75917e', secondary:'#1e3131' },
  iris: { primary:'#8475ca', secondary:'#d4d8fb' }
};

export const fields = {
  material: { title:'布料|Fabric', options:[
    ['affordable',16,'棉混紡|Cotton blend','啞面吸光，留更多預算做剪裁。深色舞台上摺線較淡。|Matte and economical. Folds can disappear on a dark stage.'],
    ['technical',24,'輕量塔夫綢|Light taffeta','挺身、轉動時有輪廓。近距離表演要留意摩擦聲。|Crisp volume in turns. Listen for rustling in quiet passages.'],
    ['premium',34,'緞面斜紋布|Satin twill','追光下有明顯光澤，近鏡時局部容易過亮。|Catches a spotlight. Highlights may blow out on camera.']
  ]},
  silhouette: {title:'剪裁|Cut',options:[
    ['relaxed',10,'直身剪裁|Straight cut','輪廓俐落，節省工時。轉身時下襬展幅較小。|A clean line with less sewing time and a smaller sweep.'],
    ['oversized',14,'外展下襬|Flared hem','轉圈時輪廓放大。跪地前要試下襬會否堆在膝邊。|More sweep in turns. Check for bunching when kneeling.'],
    ['tailored',18,'收窄下襬|Tapered hem','線條貼身、較少飄動。需要仔細試跨步幅度。|A close, controlled line. Test the longest stride in rehearsal.']
  ]},
  hem: {title:'垂片|Drape', options:[
    ['none',0,'省去外層|No outer drape','減少身後牽絆，背面少了隨動的層次。|Less to catch behind the dancer, less movement from the back.'],
    ['short',12,'短垂片|Short drape','保留分層效果，轉身時尾端畫出的弧線較短。|Keeps the layers, with a shorter arc when turning.'],
    ['long',20,'長垂片|Long drape','背面有延伸感，低身轉動要留意尾端位置。|A trailing line from behind. Check the edge during low turns.']
  ]},
  palette: {title:'配色|Colour',options:[
    ['stone',0,'月白 × 墨黑|Chalk & ink','暗背景上清晰，白色追光下要保留紋理。|Clear against black. Watch the highlights under white light.'],
    ['rust',4,'赤陶 × 淺金|Clay & gold','暖色搶眼，在冷藍燈下會顯暗。需額外試染。|Warm contrast that darkens in blue light. Needs a dye test.'],
    ['moss',0,'苔綠 × 松青|Moss & pine','低調、適合近鏡，遠看肩線較易融入暗景。|Subtle in close-up. Shoulders may merge with a dark set.'],
    ['iris',4,'鳶尾 × 銀灰|Iris & silver','與藍光相融，色塊對比可能減弱。需額外試染。|Blends with blue lighting, reducing contrast. Needs a dye test.']
  ]},
  trim:{title:'飾件|Trims',options:[
    ['plain',0,'保留素面|Plain finish','視線集中在身體動作，近鏡缺少焦點。|Draws attention to movement, with less detail for close-ups.'],
    ['statement',16,'頭飾與胸扣|Headpiece & clasp','近鏡有焦點，甩頭前需測試固定方式。|A focal point on camera. Test the fastening during head turns.']
  ]}
};
export const defaults = { material:'technical', silhouette:'relaxed', hem:'short', palette:'stone', trim:'plain' };
export const keys = Object.keys(fields);
export const option = (design,key) => fields[key].options.find(item=>item[0]===design[key]);
export const cost = design => 42 + keys.reduce((sum,key)=>sum+option(design,key)[1],0);
export const same = (a,b) => keys.every(k=>a[k]===b[k]);
export function model(design){
  const details=[];
  if(design.hem!=='none') details.push('layered');
  if(design.trim==='statement') details.push('statement');
  return {...design,details};
}

// A rehearsal request and a workshop observation. No score is assigned.
export function review(d){
  let motion;
  if(d.hem==='long') motion='我加了一個低身轉圈。長垂片的弧線很美，但我擔心起身時踩到尾端。能保留動感，又給腳留空間嗎？|I added a low turn. I love the long arc, but I might step on the drape as I rise. Can we keep the motion and clear my feet?';
  else if(d.silhouette==='tailored') motion='最後一段我要跨大步。收窄的線條很乾淨，但我怕腿伸不開。你會在哪裏留活動量？|I take a long stride in the finale. The taper looks sharp, but where will I have room to stretch?';
  else if(d.hem==='none') motion='導演會從背後拍轉圈。沒有外層，腳步很清楚。我也想讓觀眾看見風從背後掃過，可以怎樣做？|The turn will be filmed from behind. My steps are clear without a drape. How could we show a gust passing across my back?';
  else if(d.silhouette==='oversized') motion='我喜歡外展的弧線。現在加了一段跪地動作，怎樣避免布料堆在膝邊？|I like the sweep. We added a kneeling sequence. How can we prevent the fabric bunching at my knees?';
  else motion='最後的轉身改成背對觀眾。短垂片讓我容易移動，但我想讓最後一排也看得見風的軌跡。你會怎樣改？|I now finish facing away. The short drape helps me move, but I want the back row to see the path of the wind. What would you change?';
  const fabric={
    premium:'緞面會反光。試拍時檢查聚光燈下的摺線。|Check whether the satin loses fold detail under a spotlight.',
    technical:'安靜的開場能聽見布料摩擦。試走兩步，收音比較。|Record a few steps to check taffeta noise in the quiet opening.',
    affordable:'棉混紡表面啞光。從觀眾席試看肩膀與背景的分界。|Check the matte shoulder line against the set from the back row.'
  };
  return [motion,fabric[d.material],fields.palette.options.find(item=>item[0]===d.palette)[3],option(d,'trim')[3]];
}
