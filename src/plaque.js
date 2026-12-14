import { hasTreeBadge } from './manual-badges.js';
import { plaqueMetalForSex } from './plaque-metal.js';
import { historicalPortraitCrop } from './historical-distinction.js';
import { displayPhotoCount } from './gedcom.js';

const CACHE = new Map();
const IMAGES = new Map();

export const PLAQUE_NAME_START_RATIO = 0.061;
export const PLAQUE_DATE_START_RATIO = 0.049;
export const PLAQUE_DATE_MIN_RATIO = 0.035;

// Preserve the entire original nameplate coordinate system. The new frame
// grows upward, not sideways into the neighboring person or down into text.
export function plaqueArtworkGeometry(w) {
  const baseHeight = Math.round(w * 0.90);
  const barTop = baseHeight * 0.625;
  const barWidth = w * (0.88 + 0.062 * 0.90);
  const rx = barWidth / (2 * 1.10);
  const ry = rx * (0.305 * 0.90 / 0.225);
  const originalCenterY = barTop + w * 0.016 - ry * 1.075;
  const topPadding = Math.ceil(Math.max(0, ry * 1.075 - originalCenterY + w * 0.045));
  return {baseHeight, topPadding, height:baseHeight+topPadding, barTop:barTop+topPadding, barWidth,
    portrait:{cx:w/2,cy:originalCenterY+topPadding,rx,ry}};
}

// Give the larger finial transparent bleed around the fixed plaque anchor.
export const PHONE_NAMEPLATE_SCALE = 1.30;

export function phoneNameplateBounds(artwork, size) {
  const top = artwork.barTop - artwork.height / 2;
  const edge = PHONE_NAMEPLATE_SCALE * size * .472;
  return {left:-edge,right:edge,top:top-size*.012,bottom:top+PHONE_NAMEPLATE_SCALE*artwork.baseHeight*.319};
}

export function plaqueTexturePadding(person, size, phone = false) {
  const bleed = hasTreeBadge(person,'military') ? Math.ceil(size * .045) : 0;
  const side = phone ? Math.ceil(size * .15) : 0;
  return { left: Math.max(bleed,side), right:side, top:bleed, bottom:phone ? Math.ceil(size*.075) : 0 };
}

export function plaqueTexture(person, size = 520, phone = false, portraitOnly = false) {
  const metal = plaqueMetalForSex(person.sex);
  const photoCount = displayPhotoCount(person);
  const key = [
    person.id,
    person.photo || '',
    historicalPortraitCrop(person)?.join(',') || '',
    photoCount,
    person.name || '',
    person.sex || 'U',
    person.birth?.date || '',
    person.death?.date || '',
    hasTreeBadge(person,'royalty'),
    hasTreeBadge(person,'nobility'),
    hasTreeBadge(person,'settlement'),
    hasTreeBadge(person,'filles-du-roi'),
    Boolean(person.ancestryResearch),
    hasTreeBadge(person,'clergy'),
    hasTreeBadge(person,'military'),
    hasTreeBadge(person,'indigenous'),
    size,
    phone,
    portraitOnly,
  ].join('|');
  if (CACHE.has(key)) return CACHE.get(key);

  const canvas = document.createElement('canvas');
  const padding = plaqueTexturePadding(person, size, phone);
  canvas.width = size + padding.left + padding.right;
  const artwork = plaqueArtworkGeometry(size);
  // A pendant needs transparent texture below the normal plaque. The
  // projection still uses the standard artwork geometry and anchor.
  canvas.height = padding.top + artwork.height + Math.max(padding.bottom,hasTreeBadge(person,'indigenous') ? Math.ceil(size * .45) : 0);
  const ctx = canvas.getContext('2d');
  ctx.translate(padding.left, padding.top);
  const noble = hasTreeBadge(person,'nobility');
  ctx.save();
  ctx.save();
  // Dim the portrait and nameplate themselves, never their compositing alpha.
  // This also keeps the heraldic badges in color.
  if (person.ancestryResearch) ctx.filter = 'grayscale(1) brightness(.90)';
  drawPortrait(ctx, size, artwork.portrait, person, metal);
  ctx.restore();
  // Keep the corner standard visible over the outer rim, before the nameplate.
  if (hasTreeBadge(person,'military')) drawMilitaryStandard(ctx, size, artwork);
  // Mount the fleur along the lower-left rim and tuck its stem under the plate.
  if (noble) drawNobleFleur(ctx, size, artwork);
  if (hasTreeBadge(person,'settlement')) drawSettlementShip(ctx, size, artwork, noble);
  if (!portraitOnly) {
    ctx.save();
    if (person.ancestryResearch) ctx.filter = 'grayscale(1) brightness(.90)';
    ctx.translate(0, artwork.topPadding);
    if (phone) {
      // Grow away from the portrait: the nameplate keeps its original top/center.
      const grow = PHONE_NAMEPLATE_SCALE - 1;
      ctx.translate(-size * grow / 2, -artwork.baseHeight * .625 * grow);
      ctx.scale(PHONE_NAMEPLATE_SCALE, PHONE_NAMEPLATE_SCALE);
    }
    drawWoodPlaque(ctx, size, artwork.baseHeight, metal);
    drawText(ctx, size, artwork.baseHeight, person, metal, phone);
    ctx.restore();
  }
  if (hasTreeBadge(person,'royalty')) drawRoyalCrown(ctx, size, artwork.portrait);
  if (hasTreeBadge(person,'clergy')) drawClergyMitre(ctx, size, artwork.portrait, hasTreeBadge(person,'royalty'));

  if (hasTreeBadge(person,'filles-du-roi')) drawTrousseauChest(ctx, size, artwork.portrait);
  if (hasTreeBadge(person,'indigenous')) drawEagleFeather(ctx, size, artwork);
  if (photoCount > 0) {
    // When nobility moves the ship to the right, keep the photo count above it.
    const sharingSide = noble && hasTreeBadge(person,'settlement');
    const x = size * (sharingSide ? .89 : .79);
    const y = artwork.barTop - size * (sharingSide ? .392 : .085);
    ctx.save();
    ctx.font = 'bold ' + Math.round(size * .105) + 'px Georgia, serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = size * .016; ctx.strokeStyle = '#17100a';
    ctx.strokeText(String(photoCount), x, y);
    ctx.fillStyle = '#ffd45c'; ctx.fillText(String(photoCount), x, y);
    ctx.restore();
  }
  ctx.restore();
  CACHE.set(key, canvas);
  return canvas;
}

function drawRoyalCrown(ctx, w, {cx, cy, rx, ry}) {
  // Fit the crown to the oval's shoulders, within the existing artwork bounds.
  ctx.save();
  ctx.translate(cx, Math.max(w * .018, cy - ry - w * .050));
  ctx.scale(rx * 1.10, w);
  const gold = ctx.createLinearGradient(0, 0, 0, .206);
  gold.addColorStop(0, '#fff2a1'); gold.addColorStop(.42, '#f5cb53');
  gold.addColorStop(.77, '#b97a20'); gold.addColorStop(1, '#ffd66b');
  ctx.fillStyle=gold; ctx.strokeStyle='#492a10'; ctx.lineWidth=.026; ctx.lineJoin='round';
  ctx.beginPath();
  ctx.moveTo(-.65,.185); ctx.lineTo(-.82,.050); ctx.lineTo(-.49,.105);
  ctx.lineTo(-.41,.028); ctx.lineTo(-.19,.096); ctx.lineTo(0,.003);
  ctx.lineTo(.19,.096); ctx.lineTo(.41,.028); ctx.lineTo(.49,.105);
  ctx.lineTo(.82,.050); ctx.lineTo(.65,.185);
  ctx.quadraticCurveTo(0,.226,-.65,.185); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.strokeStyle='#fff0a4'; ctx.lineWidth=.012;
  ctx.beginPath(); ctx.moveTo(-.64,.16); ctx.quadraticCurveTo(0,.192,.64,.16); ctx.stroke();
  for(const x of [-.44,0,.44]) {
    ctx.fillStyle=x===0?'#861c29':'#b13339';ctx.strokeStyle='#6b3810';ctx.lineWidth=.01;
    ctx.beginPath();ctx.moveTo(x,.116);ctx.lineTo(x+.042,.137);ctx.lineTo(x,.158);ctx.lineTo(x-.042,.137);ctx.closePath();ctx.fill();ctx.stroke();
  }
  ctx.restore();
}

function drawNobleFleur(ctx,w,{barTop}) {
  ctx.save(); ctx.translate(w*.268, barTop-w*.205); ctx.scale(w*.39,w*.39);
  const gold = ctx.createLinearGradient(-.48,-.60,.45,.55);
  gold.addColorStop(0,'#fff3ad'); gold.addColorStop(.50,'#edbe55'); gold.addColorStop(1,'#af6e1a');
  ctx.fillStyle=gold;ctx.strokeStyle='#432908';ctx.lineWidth=.065;ctx.lineJoin='round';
  ctx.beginPath();
  ctx.moveTo(0,-.62);ctx.quadraticCurveTo(.32,-.32,.13,.14);
  ctx.bezierCurveTo(.30,-.42,.70,-.34,.59,-.04);ctx.quadraticCurveTo(.51,.15,.35,.11);
  ctx.quadraticCurveTo(.41,-.06,.30,-.04);ctx.quadraticCurveTo(.20,.02,.17,.25);
  ctx.lineTo(.28,.25);ctx.lineTo(.28,.38);ctx.lineTo(.12,.38);ctx.lineTo(0,.58);
  ctx.lineTo(-.12,.38);ctx.lineTo(-.28,.38);ctx.lineTo(-.28,.25);ctx.lineTo(-.17,.25);
  ctx.quadraticCurveTo(-.20,.02,-.30,-.04);ctx.quadraticCurveTo(-.41,-.06,-.35,.11);
  ctx.quadraticCurveTo(-.51,.15,-.59,-.04);ctx.bezierCurveTo(-.70,-.34,-.30,-.42,-.13,.14);
  ctx.quadraticCurveTo(-.32,-.32,0,-.62);ctx.closePath();ctx.fill();ctx.stroke();
  ctx.restore();
}

function drawClergyMitre(ctx,w,{cx,cy,ry},crowned) {
  ctx.save();ctx.translate(cx-w*.30,Math.max(w*(crowned ? .39 : .24),cy-ry*(crowned ? .47 : .76)));ctx.scale(w*.175,w*.175);
  ctx.fillStyle='#f3e7ca';ctx.strokeStyle='#6b4926';ctx.lineWidth=.055;
  ctx.beginPath();ctx.moveTo(-.55,.45);ctx.lineTo(-.55,-.03);ctx.quadraticCurveTo(-.40,-.37,0,-.76);ctx.quadraticCurveTo(.40,-.37,.55,-.03);ctx.lineTo(.55,.45);ctx.closePath();ctx.fill();ctx.stroke();
  ctx.fillStyle='#c29a4d';ctx.fillRect(-.55,.24,1.1,.21);ctx.fillRect(-.065,-.48,.13,.72);
  ctx.fillStyle='#8a3833';ctx.fillRect(-.30,-.14,.60,.12);ctx.fillRect(-.06,-.33,.12,.49);
  ctx.restore();
}

// The finial, cloth and pole sit in front of the rim; the nameplate paints
// last. Keep the centerline (the ancestor-control lane) free at the top.
function drawMilitaryStandard(ctx, w, {barTop}) {
  ctx.save();
  ctx.scale(w,w);
  ctx.translate(.09,0);
  ctx.lineJoin='round'; ctx.lineCap='round';
  const gold=ctx.createLinearGradient(-.028,0,.031,0);
  gold.addColorStop(0,'#6a3507'); gold.addColorStop(.24,'#c9820d');
  gold.addColorStop(.49,'#fff1a0'); gold.addColorStop(.67,'#f5bf27');
  gold.addColorStop(1,'#8f490c');
  const red=ctx.createLinearGradient(.10,.10,.21,.231);
  red.addColorStop(0,'#ff6659'); red.addColorStop(.36,'#ef3036');
  red.addColorStop(.68,'#cf1827'); red.addColorStop(1,'#ae1423');
  // Grow only the cloth. The staff, corner mount and ancestor control stay put.
  ctx.save();ctx.translate(0,-.069);ctx.scale(1.10,1.09);
  ctx.translate(.007,.154);ctx.scale(1.25,1.25);ctx.translate(-.007,-.154);
  ctx.shadowColor='#4c2022'; ctx.shadowBlur=w*.009; ctx.shadowOffsetY=w*.006;
  ctx.beginPath(); ctx.moveTo(.007,.154);
  ctx.bezierCurveTo(.123,.101,.205,.130,.269,.133);
  ctx.bezierCurveTo(.345,.137,.372,.118,.406,.105);
  ctx.quadraticCurveTo(.391,.132,.343,.158);
  ctx.quadraticCurveTo(.375,.170,.410,.177);
  ctx.bezierCurveTo(.315,.216,.243,.189,.190,.185);
  ctx.bezierCurveTo(.105,.177,.060,.208,.007,.213);
  ctx.closePath(); ctx.fillStyle=red; ctx.strokeStyle='#5c2118'; ctx.lineWidth=.007; ctx.fill();ctx.stroke();
  ctx.shadowBlur=0; ctx.shadowOffsetY=0;
  ctx.strokeStyle='#ffc35e'; ctx.lineWidth=.004;
  ctx.beginPath();ctx.moveTo(.020,.155);
  ctx.bezierCurveTo(.145,.107,.201,.133,.276,.138);
  ctx.bezierCurveTo(.333,.141,.369,.124,.391,.118);
  ctx.moveTo(.019,.202);ctx.bezierCurveTo(.096,.187,.130,.170,.194,.177);
  ctx.bezierCurveTo(.268,.192,.325,.202,.393,.177);ctx.stroke();
  ctx.restore();
  ctx.save();ctx.transform(1.50,0,0,1,.00025,0);
  ctx.fillStyle=gold;ctx.strokeStyle='#5c3716';ctx.lineWidth=.005;
  ctx.beginPath();ctx.roundRect(-.017,.139,.033,barTop/w-.134,.008);ctx.fill();ctx.stroke();
  ctx.beginPath();ctx.ellipse(0,.140,.023,.018,0,0,Math.PI*2);ctx.fill();ctx.stroke();
  ctx.beginPath();ctx.roundRect(-.024,barTop/w-.010,.048,.016,.008);ctx.fill();ctx.stroke();
  ctx.restore();
  // Scale around the talons, preserving contact with the pole cap.
  ctx.translate(0,.132);ctx.scale(1.25,1.25);ctx.translate(0,-.132);

  // Render the sculpted aquila at the same pole cap. The bundled image is
  // lazy-loaded through the ordinary plaque cache and redraw path.
  const eagle = loadImage(new URL('../assets/military-eagle-finial.png', import.meta.url).href);
  if (eagle.complete && eagle.naturalWidth && eagle.naturalHeight) {
    const width=.187, height=width*eagle.naturalHeight/eagle.naturalWidth;
    ctx.drawImage(eagle,-.084,.132-height,width,height);
    ctx.restore();
    return;
  }
  // A broad-chested raptor with raised, fingered wings and a hooked bill.
  // Keep the eagle compact and both talons on the tip of the staff.
  const feathers=ctx.createLinearGradient(-.073,.038,.105,.107);
  feathers.addColorStop(0,'#ffe08a');feathers.addColorStop(.38,'#d69424');
  feathers.addColorStop(1,'#894708');
  ctx.fillStyle=feathers;ctx.strokeStyle='#513015';ctx.lineWidth=.0055;
  ctx.beginPath();ctx.moveTo(-.009,.071);
  ctx.quadraticCurveTo(-.042,.062,-.067,.032);
  ctx.quadraticCurveTo(-.079,.034,-.067,.056);ctx.lineTo(-.075,.052);
  ctx.quadraticCurveTo(-.079,.065,-.064,.077);ctx.lineTo(-.071,.075);
  ctx.quadraticCurveTo(-.069,.091,-.052,.096);ctx.lineTo(-.058,.094);
  ctx.quadraticCurveTo(-.049,.108,-.029,.103);
  ctx.quadraticCurveTo(-.020,.111,-.003,.092);ctx.closePath();ctx.fill();ctx.stroke();
  ctx.beginPath();ctx.moveTo(.011,.067);
  ctx.quadraticCurveTo(.056,.057,.095,.033);
  ctx.quadraticCurveTo(.107,.037,.091,.059);ctx.lineTo(.100,.054);
  ctx.quadraticCurveTo(.099,.071,.082,.080);ctx.lineTo(.091,.077);
  ctx.quadraticCurveTo(.086,.093,.066,.099);ctx.lineTo(.074,.098);
  ctx.quadraticCurveTo(.057,.111,.037,.104);
  ctx.quadraticCurveTo(.019,.112,.005,.092);ctx.closePath();ctx.fill();ctx.stroke();
  ctx.strokeStyle='#754210';ctx.lineWidth=.0035;
  ctx.beginPath();
  for(const [x,y,cx,cy,ex,ey] of [[-.024,.074,-.046,.066,-.067,.048],[-.027,.082,-.049,.080,-.066,.066],[-.026,.091,-.044,.095,-.054,.084],[.029,.074,.061,.069,.094,.047],[.031,.083,.055,.083,.081,.071],[.033,.091,.055,.098,.068,.086]]){ctx.moveTo(x,y);ctx.quadraticCurveTo(cx,cy,ex,ey);}
  ctx.stroke();
  const breast=ctx.createLinearGradient(-.026,.034,.043,.099);
  breast.addColorStop(0,'#936019');breast.addColorStop(.58,'#edba49');breast.addColorStop(1,'#a55d0c');
  ctx.fillStyle=breast;ctx.strokeStyle='#563016';ctx.lineWidth=.0047;
  ctx.beginPath();ctx.moveTo(-.024,.104);
  ctx.quadraticCurveTo(-.030,.083,-.018,.067);
  ctx.quadraticCurveTo(-.010,.056,-.002,.050);ctx.quadraticCurveTo(-.007,.032,.005,.021);
  ctx.quadraticCurveTo(.022,.007,.045,.018);ctx.lineTo(.052,.022);
  ctx.lineTo(.047,.040);ctx.quadraticCurveTo(.031,.037,.026,.043);
  ctx.quadraticCurveTo(.039,.062,.034,.081);ctx.quadraticCurveTo(.030,.099,.009,.112);
  ctx.lineTo(-.011,.124);ctx.lineTo(-.030,.119);ctx.closePath();ctx.fill();ctx.stroke();
  ctx.fillStyle='#ffd765';ctx.beginPath();ctx.moveTo(.048,.024);
  ctx.quadraticCurveTo(.066,.024,.071,.034);
  ctx.quadraticCurveTo(.075,.048,.061,.053);ctx.lineTo(.062,.043);
  ctx.quadraticCurveTo(.058,.037,.047,.038);ctx.closePath();ctx.fill();ctx.stroke();
  ctx.strokeStyle='#57331b';ctx.lineWidth=.004;
  ctx.beginPath();ctx.moveTo(.025,.027);ctx.lineTo(.045,.029);ctx.stroke();
  ctx.fillStyle='#2e1a0a';ctx.beginPath();ctx.arc(.037,.033,.0041,0,Math.PI*2);ctx.fill();
  ctx.strokeStyle='#82460f';ctx.lineWidth=.006;
  ctx.beginPath();ctx.moveTo(-.008,.104);ctx.lineTo(-.009,.120);ctx.quadraticCurveTo(-.027,.126,-.018,.137);
  ctx.moveTo(.010,.099);ctx.lineTo(.011,.120);ctx.quadraticCurveTo(.024,.125,.020,.135);ctx.stroke();
  ctx.restore();
}

function drawSettlementShip(ctx,w,{barTop},noble) {
  // Keep the light wooden hull on the nameplate. The ship is a cutout,
  // with contrast on its own edges rather than a surrounding badge field.
  ctx.save();
  ctx.translate(w*(noble ? .720 : .262),barTop-w*.334*.309);
  ctx.scale(w*.334,w*.334);
  ctx.lineCap='round'; ctx.lineJoin='round';
  ctx.strokeStyle='#533b26'; ctx.lineWidth=.030;
  ctx.beginPath();
  ctx.moveTo(-.66,.095); ctx.lineTo(-.21,-.51); ctx.lineTo(.04,-.69);
  ctx.lineTo(.34,-.503); ctx.lineTo(.63,.04);
  ctx.moveTo(-.35,.155); ctx.lineTo(-.21,-.51); ctx.lineTo(.13,.16);
  ctx.moveTo(-.18,.155); ctx.lineTo(.04,-.69); ctx.lineTo(.31,.16);
  ctx.moveTo(.13,.155); ctx.lineTo(.34,-.503); ctx.lineTo(.53,.11);
  ctx.moveTo(-.21,-.51); ctx.lineTo(-.21,.15);
  ctx.moveTo(.04,-.69); ctx.lineTo(.04,.15);
  ctx.moveTo(.34,-.503); ctx.lineTo(.34,.15);
  ctx.stroke();
  ctx.strokeStyle='#dcc69e'; ctx.lineWidth=.013; ctx.stroke();

  const sail=ctx.createLinearGradient(-.16,-.62,.25,.16);
  sail.addColorStop(0,'#fff5d8'); sail.addColorStop(.60,'#e7d4a4'); sail.addColorStop(1,'#aa9161');
  ctx.strokeStyle='#725836'; ctx.lineWidth=.019; ctx.fillStyle=sail;
  const square=(x,y,half,h) => {
    ctx.beginPath(); ctx.moveTo(x-half,y);
    ctx.quadraticCurveTo(x,y-.020,x+half,y+.021);
    ctx.quadraticCurveTo(x+half*.74,y+h*.50,x+half*.85,y+h);
    ctx.quadraticCurveTo(x-half*.05,y+h*.77,x-half*.87,y+h*.96);
    ctx.quadraticCurveTo(x-half*1.07,y+h*.51,x-half,y);
    ctx.fill();ctx.stroke();
  };
  square(-.214,-.373,.112,.133); square(-.212,-.198,.155,.239);
  square(.038,-.528,.109,.138); square(.038,-.360,.14,.164); square(.043,-.159,.17,.218);
  square(.337,-.383,.101,.142); square(.345,-.196,.133,.221);
  ctx.beginPath();
  ctx.moveTo(-.58,.074); ctx.lineTo(-.267,-.451);
  ctx.quadraticCurveTo(-.38,-.15,-.34,.067);ctx.quadraticCurveTo(-.48,.10,-.58,.074);
  ctx.fill();ctx.stroke();
  ctx.fillStyle='#903e32';ctx.beginPath();
  ctx.moveTo(.041,-.688);ctx.quadraticCurveTo(.130,-.663,.218,-.696);ctx.lineTo(.165,-.634);
  ctx.quadraticCurveTo(.100,-.623,.041,-.649);ctx.fill();

  const hull=ctx.createLinearGradient(0,.028,0,.331);
  hull.addColorStop(0,'#f0cf91'); hull.addColorStop(.45,'#c98f55'); hull.addColorStop(1,'#8e5734');
  ctx.strokeStyle='#392c1c';ctx.lineWidth=.031;ctx.fillStyle=hull;
  ctx.beginPath();
  ctx.moveTo(-.656,.071);ctx.quadraticCurveTo(-.56,.132,-.384,.147);
  ctx.lineTo(.383,.127); ctx.lineTo(.466,.079); ctx.lineTo(.606,.056);
  ctx.lineTo(.579,.212); ctx.quadraticCurveTo(.36,.327,-.323,.313);
  ctx.quadraticCurveTo(-.529,.273,-.656,.071);ctx.closePath();ctx.fill();ctx.stroke();
  ctx.strokeStyle='#ffe3a4';ctx.lineWidth=.023;ctx.beginPath();
  ctx.moveTo(-.541,.181);ctx.quadraticCurveTo(-.18,.249,.365,.189);
  ctx.lineTo(.553,.131);ctx.stroke();
  ctx.strokeStyle='#784723';ctx.lineWidth=.019;ctx.beginPath();
  ctx.moveTo(-.400,.258);ctx.quadraticCurveTo(-.105,.297,.350,.250);ctx.stroke();
  ctx.restore();
}

// A traveling trousseau chest distinguishes the Filles du Roi from both
// royalty and the more general Atlantic passage symbol.
function drawTrousseauChest(ctx, w, {cy,ry}) {
  ctx.save();
  ctx.translate(w*.842,cy+ry*.015);
  ctx.scale(w*.215,w*.215);
  ctx.lineJoin='round'; ctx.lineWidth=.068; ctx.strokeStyle='#342716';
  const lid=ctx.createLinearGradient(0,-.58,0,.44);
  lid.addColorStop(0,'#6a9c96'); lid.addColorStop(.36,'#36746d'); lid.addColorStop(1,'#1c4948');
  ctx.fillStyle=lid;
  ctx.beginPath();
  ctx.moveTo(-.57,.40); ctx.lineTo(-.57,-.27);
  ctx.quadraticCurveTo(-.54,-.54,0,-.54);
  ctx.quadraticCurveTo(.54,-.54,.57,-.27);
  ctx.lineTo(.57,.40); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.lineWidth=.067; ctx.strokeStyle='#efca7e';
  ctx.beginPath(); ctx.moveTo(-.51,-.145); ctx.lineTo(.51,-.145);
  ctx.moveTo(-.37,-.405); ctx.lineTo(-.37,.36);
  ctx.moveTo(.37,-.405); ctx.lineTo(.37,.36); ctx.stroke();
  ctx.fillStyle='#f4d68b'; ctx.fillRect(-.117,-.09,.234,.27);
  ctx.fillStyle='#46351a'; ctx.beginPath(); ctx.arc(0,.001,.042,0,2*Math.PI); ctx.fill();
  ctx.fillRect(-.022,.014,.044,.069);
  ctx.restore();
}

function drawEagleFeather(ctx,w,artwork) {
  // Anchor to the underside of the right cap. Grow the entire feather by
  // 15% and hang it below the nameplate without moving the person's card.
  const plateBottom=artwork.barTop+artwork.baseHeight*.31;
  ctx.save();ctx.translate(w*.936,plateBottom-w*.012);ctx.rotate(.042);ctx.scale(w*.9545,w*1.38);
  ctx.fillStyle='#b28851';ctx.strokeStyle='#483421';ctx.lineWidth=.009;
  ctx.beginPath();ctx.arc(0,.005,.030,0,2*Math.PI);ctx.fill();ctx.stroke();
  ctx.lineJoin='round';ctx.strokeStyle='#462d1f';ctx.lineWidth=.012;
  ctx.beginPath();ctx.moveTo(0,0);ctx.quadraticCurveTo(.013,.037,.006,.084);ctx.stroke();
  ctx.fillStyle='#f9eed5';ctx.beginPath();ctx.moveTo(.006,.073);
  ctx.bezierCurveTo(-.067,.121,-.094,.267,-.016,.349);
  ctx.bezierCurveTo(.065,.281,.093,.159,.006,.073);ctx.fill();ctx.stroke();
  ctx.fillStyle='#594231';ctx.beginPath();ctx.moveTo(-.061,.270);ctx.quadraticCurveTo(-.005,.297,.041,.260);
  ctx.quadraticCurveTo(.024,.315,-.016,.349);ctx.quadraticCurveTo(-.047,.329,-.061,.270);ctx.fill();
  ctx.strokeStyle='#79583e';ctx.lineWidth=.005;ctx.beginPath();ctx.moveTo(.006,.074);ctx.quadraticCurveTo(.003,.206,-.016,.344);ctx.stroke();
  for(let y=.131;y<.27;y+=.034){
    ctx.beginPath();ctx.moveTo(-.004,y+.026);ctx.lineTo(-.043,y);ctx.moveTo(.001,y+.037);ctx.lineTo(.034,y+.015);ctx.stroke();
  }
  ctx.restore();
}

function drawPortrait(ctx, w, {cx,cy,rx,ry}, person, metal) {
  drawMetalFrame(ctx, cx, cy, rx, ry, w, metal);

  ctx.save();
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx * 0.845, ry * 0.845, 0, 0, Math.PI * 2);
  ctx.clip();
  const image = person.photo ? loadImage(person.photo) : null;
  if (image?.complete && image.naturalWidth) {
    // A translucent source (such as a cutout PNG) still needs a solid
    // backing inside the portrait opening; keep the exterior transparent.
    ctx.fillStyle = '#e8d1a5';
    ctx.fillRect(cx - rx, cy - ry, rx * 2, ry * 2);
    drawCover(ctx, image, cx - rx * 0.845, cy - ry * 0.845, rx * 1.69, ry * 1.69, historicalPortraitCrop(person));
  } else {
    drawFallbackPortrait(ctx, cx, cy, rx * 0.845, ry * 0.845, person.sex);
  }

  const vignette = ctx.createRadialGradient(
    cx - rx * 0.12,
    cy - ry * 0.15,
    rx * 0.18,
    cx,
    cy,
    rx * 1.16,
  );
  vignette.addColorStop(0.48, 'rgba(35,22,12,0)');
  vignette.addColorStop(0.82, 'rgba(40,24,12,.08)');
  vignette.addColorStop(1, 'rgba(24,13,7,.40)');
  ctx.fillStyle = vignette;
  ctx.fillRect(cx - rx, cy - ry, rx * 2, ry * 2);

  const glass = ctx.createRadialGradient(
    cx - rx * 0.48,
    cy - ry * 0.58,
    0,
    cx - rx * 0.02,
    cy - ry * 0.02,
    rx * 1.38,
  );
  glass.addColorStop(0, 'rgba(255,255,244,.64)');
  glass.addColorStop(0.17, 'rgba(255,255,250,.20)');
  glass.addColorStop(0.48, 'rgba(255,255,255,.015)');
  glass.addColorStop(0.82, 'rgba(68,42,20,.06)');
  glass.addColorStop(1, 'rgba(24,13,7,.31)');
  ctx.fillStyle = glass;
  ctx.fillRect(cx - rx, cy - ry, rx * 2, ry * 2);

  ctx.strokeStyle = 'rgba(255,252,234,.78)';
  ctx.lineWidth = Math.max(2, w * 0.005);
  ctx.beginPath();
  ctx.ellipse(cx - rx * 0.13, cy - ry * 0.18, rx * 0.60, ry * 0.67, -0.16, Math.PI * 1.07, Math.PI * 1.60);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255,255,248,.28)';
  ctx.lineWidth = Math.max(1.4, w * 0.0032);
  ctx.beginPath();
  ctx.ellipse(cx + rx * 0.08, cy + ry * 0.02, rx * 0.78, ry * 0.79, 0.08, Math.PI * 1.58, Math.PI * 1.94);
  ctx.stroke();
  ctx.restore();
}

function drawMetalFrame(ctx, cx, cy, rx, ry, w, metal) {
  ctx.save();
  ctx.shadowColor = 'rgba(55,31,12,.48)';
  ctx.shadowBlur = w * 0.032;
  ctx.shadowOffsetY = w * 0.016;

  const gradient = ctx.createLinearGradient(cx - rx, cy - ry, cx + rx, cy + ry);
  gradient.addColorStop(0, metal.dark);
  gradient.addColorStop(0.18, metal.mid);
  gradient.addColorStop(0.42, metal.bright);
  gradient.addColorStop(0.65, metal.mid);
  gradient.addColorStop(0.84, metal.light);
  gradient.addColorStop(1, metal.edge);
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx * 1.10, ry * 1.075, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.globalCompositeOperation = 'destination-out';
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx * 0.855, ry * 0.855, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalCompositeOperation = 'source-over';

  ctx.strokeStyle = metal.finial && metal.id === 'oil-rubbed-bronze' ? metal.finial[0] : metal.bright;
  ctx.globalAlpha = 0.78;
  ctx.lineWidth = Math.max(1.8, w * 0.0045);
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx * 1.015, ry * 0.995, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.globalAlpha = 1;

  ctx.strokeStyle = metal.line;
  ctx.lineWidth = Math.max(1.2, w * 0.003);
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx * 0.90, ry * 0.90, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  drawOrnament(ctx, cx, cy - ry * 1.02, 0, w, metal);
  drawOrnament(ctx, cx, cy + ry * 1.02, Math.PI, w, metal);
  drawOrnament(ctx, cx - rx * 1.02, cy, -Math.PI / 2, w * 0.72, metal);
  drawOrnament(ctx, cx + rx * 1.02, cy, Math.PI / 2, w * 0.72, metal);
}

function drawOrnament(ctx, x, y, rotation, w, metal) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rotation);
  ctx.strokeStyle = metal.line;
  ctx.fillStyle = metal.mid;
  if (metal.finial) {
    const polish = ctx.createLinearGradient(-w * .034, -w * .030, w * .029, w * .057);
    polish.addColorStop(0, metal.finial[0]);
    polish.addColorStop(.36, metal.finial[1]);
    polish.addColorStop(.50, metal.finial[0]);
    polish.addColorStop(.72, metal.finial[1]);
    polish.addColorStop(1, metal.finial[2]);
    ctx.fillStyle = polish;
  }
  ctx.lineWidth = Math.max(2, w * 0.005);
  ctx.beginPath();
  ctx.moveTo(0, -w * 0.028);
  ctx.bezierCurveTo(-w * 0.018, -w * 0.010, -w * 0.038, w * 0.006, -w * 0.055, w * 0.025);
  ctx.bezierCurveTo(-w * 0.024, w * 0.018, -w * 0.014, w * 0.045, 0, w * 0.060);
  ctx.bezierCurveTo(w * 0.014, w * 0.045, w * 0.024, w * 0.018, w * 0.055, w * 0.025);
  ctx.bezierCurveTo(w * 0.038, w * 0.006, w * 0.018, -w * 0.010, 0, -w * 0.028);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawFallbackPortrait(ctx, cx, cy, rx, ry, sex) {
  const paper = ctx.createRadialGradient(cx - rx * 0.35, cy - ry * 0.45, 4, cx, cy, rx * 1.25);
  paper.addColorStop(0, '#ead8ae');
  paper.addColorStop(0.62, '#9c805a');
  paper.addColorStop(1, '#4d3e2e');
  ctx.fillStyle = paper;
  ctx.fillRect(cx - rx, cy - ry, rx * 2, ry * 2);
  ctx.fillStyle = 'rgba(49,39,29,.82)';
  ctx.beginPath();
  ctx.ellipse(cx, cy - ry * 0.16, rx * 0.29, ry * 0.30, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(cx, cy + ry * 0.72, rx * 0.74, ry * 0.58, 0, Math.PI, Math.PI * 2);
  ctx.fill();
  if (String(sex).toUpperCase() === 'F') {
    ctx.beginPath();
    ctx.ellipse(cx, cy - ry * 0.2, rx * 0.42, ry * 0.39, 0, Math.PI, Math.PI * 2);
    ctx.fill();
  }
}

function drawWoodPlaque(ctx, w, h, metal) {
  const x = w * 0.06;
  const y = h * 0.625;
  const width = w * 0.88;
  const height = h * 0.31;
  const radius = w * 0.028;
  const capWidth = w * 0.062;

  ctx.save();
  ctx.shadowColor = 'rgba(42,24,12,.46)';
  ctx.shadowBlur = w * 0.024;
  ctx.shadowOffsetY = w * 0.016;

  roundedRectPath(ctx, x, y, width, height, radius);
  const wood = ctx.createLinearGradient(0, y, 0, y + height);
  wood.addColorStop(0, '#74461f');
  wood.addColorStop(0.20, '#9a6330');
  wood.addColorStop(0.52, '#6d3d1b');
  wood.addColorStop(0.82, '#4b2915');
  wood.addColorStop(1, '#2f1a10');
  ctx.fillStyle = wood;
  ctx.fill();
  ctx.strokeStyle = '#2a170d';
  ctx.lineWidth = Math.max(2, w * 0.007);
  ctx.stroke();

  roundedRectPath(ctx, x + w * 0.014, y + h * 0.018, width - w * 0.028, height - h * 0.036, radius * 0.72);
  ctx.strokeStyle = metal.rule;
  ctx.lineWidth = Math.max(1.2, w * 0.0035);
  ctx.stroke();

  ctx.globalAlpha = 0.20;
  ctx.strokeStyle = '#d4a66e';
  ctx.lineWidth = Math.max(0.8, w * 0.0024);
  for (let i = 0; i < 5; i += 1) {
    const gy = y + height * (0.18 + i * 0.16);
    ctx.beginPath();
    ctx.moveTo(x + capWidth * 0.70, gy);
    ctx.bezierCurveTo(
      x + width * 0.34,
      gy - h * 0.010,
      x + width * 0.62,
      gy + h * 0.012,
      x + width - capWidth * 0.70,
      gy - h * 0.004,
    );
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  drawMetalCap(ctx, x - capWidth * 0.45, y - h * 0.006, capWidth, height + h * 0.012, w, metal);
  drawMetalCap(ctx, x + width - capWidth * 0.55, y - h * 0.006, capWidth, height + h * 0.012, w, metal);
  ctx.restore();
}

function drawMetalCap(ctx, x, y, width, height, w, metal) {
  const radius = width * 0.32;
  roundedRectPath(ctx, x, y, width, height, radius);
  const gradient = ctx.createLinearGradient(x, y, x + width, y);
  gradient.addColorStop(0, metal.dark);
  gradient.addColorStop(0.18, metal.mid);
  gradient.addColorStop(0.43, metal.bright);
  gradient.addColorStop(0.62, metal.mid);
  gradient.addColorStop(0.84, metal.light);
  gradient.addColorStop(1, metal.edge);
  ctx.fillStyle = gradient;
  ctx.fill();
  ctx.strokeStyle = metal.edge;
  ctx.lineWidth = Math.max(1.6, w * 0.0045);
  ctx.stroke();

  const rivetRadius = Math.max(2.2, w * 0.010);
  [0.22, 0.78].forEach(position => {
    const cx = x + width * 0.5;
    const cy = y + height * position;
    const rivet = ctx.createRadialGradient(cx - rivetRadius * 0.3, cy - rivetRadius * 0.3, 1, cx, cy, rivetRadius);
    rivet.addColorStop(0, metal.bright);
    rivet.addColorStop(0.45, metal.mid);
    rivet.addColorStop(1, metal.dark);
    ctx.fillStyle = rivet;
    ctx.beginPath();
    ctx.arc(cx, cy, rivetRadius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = metal.edge;
    ctx.lineWidth = Math.max(1, w * 0.0025);
    ctx.stroke();
  });
}

function roundedRectPath(ctx, x, y, width, height, radius) {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + width - r, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + r);
  ctx.lineTo(x + width, y + height - r);
  ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  ctx.lineTo(x + r, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawText(ctx, w, h, person, metal, phone) {
  const maxWidth = w * (phone ? .796 : .74);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(25,14,7,.72)';
  ctx.shadowBlur = w * 0.006;
  ctx.shadowOffsetY = w * 0.003;

  let name = fitWrappedText(ctx, person.name || 'Unknown', {
    maxWidth,
    maxLines: 2,
    startSize: w * (phone ? .095 : PLAQUE_NAME_START_RATIO),
    minSize: w * 0.035,
    weight: 700,
  });
  if (phone && name.lines.length > 1 && name.fontSize > w * .073) {
    name = fitWrappedText(ctx, person.name || 'Unknown', {maxWidth,maxLines:2,startSize:w*.073,minSize:w*.035,weight:700});
  }
  ctx.fillStyle = phone ? '#fff4d8' : '#f3dfac';
  ctx.font = `700 ${name.fontSize}px Arial, Helvetica, sans-serif`;
  const nameLineHeight = name.fontSize * 1.02;
  const nameCenterY = h * (phone ? .724 : .735);
  const firstNameY = nameCenterY - ((name.lines.length - 1) * nameLineHeight) / 2;
  name.lines.forEach((line, index) => {
    ctx.fillText(line, w * 0.5, firstNameY + index * nameLineHeight);
  });

  ctx.save();
  ctx.shadowColor = 'transparent';
  ctx.strokeStyle = metal.rule;
  ctx.lineWidth = Math.max(1.2, w * 0.0031);
  ctx.beginPath();
  ctx.moveTo(w * 0.22, h * 0.805);
  ctx.lineTo(w * 0.78, h * 0.805);
  ctx.stroke();
  ctx.restore();

  const dates = `${person.birth?.date || '?'}${person.death?.date ? ` – ${person.death.date}` : ' –'}`;
  let date = fitWrappedText(ctx, dates, {
    maxWidth,
    maxLines: 2,
    startSize: w * (phone ? .071 : PLAQUE_DATE_START_RATIO),
    minSize: w * PLAQUE_DATE_MIN_RATIO,
    weight: 600,
  });
  if (phone && date.lines.length > 1 && date.fontSize > w * .054) {
    date = fitWrappedText(ctx, dates, {maxWidth,maxLines:2,startSize:w*.054,minSize:w*PLAQUE_DATE_MIN_RATIO,weight:600});
  }
  ctx.fillStyle = phone ? '#fff0ca' : '#f0dca8';
  ctx.font = `600 ${date.fontSize}px Arial, Helvetica, sans-serif`;
  const dateLineHeight = date.fontSize * 1.02;
  const dateCenterY = h * 0.864;
  const firstDateY = dateCenterY - ((date.lines.length - 1) * dateLineHeight) / 2;
  date.lines.forEach((line, index) => {
    ctx.fillText(line, w * 0.5, firstDateY + index * dateLineHeight);
  });
}

function fitWrappedText(ctx, text, { maxWidth, maxLines, startSize, minSize, weight }) {
  let fontSize = startSize;
  let lines = [String(text || '')];
  while (fontSize >= minSize) {
    ctx.font = `${weight} ${fontSize}px Arial, Helvetica, sans-serif`;
    lines = wrapWords(ctx, String(text || ''), maxWidth);
    if (lines.length <= maxLines && lines.every(line => ctx.measureText(line).width <= maxWidth)) {
      return { lines, fontSize };
    }
    fontSize -= 1;
  }

  ctx.font = `${weight} ${minSize}px Arial, Helvetica, sans-serif`;
  lines = wrapWords(ctx, String(text || ''), maxWidth);
  while (lines.length > maxLines) {
    const tail = lines.pop();
    lines[lines.length - 1] = `${lines[lines.length - 1]} ${tail}`.trim();
  }

  let fallbackSize = minSize;
  while (fallbackSize > 8 && lines.some(line => ctx.measureText(line).width > maxWidth)) {
    fallbackSize -= 1;
    ctx.font = `${weight} ${fallbackSize}px Arial, Helvetica, sans-serif`;
  }
  return { lines, fontSize: fallbackSize };
}

function wrapWords(ctx, text, maxWidth) {
  const words = String(text || '').trim().split(/\s+/).filter(Boolean);
  if (!words.length) return [''];
  const lines = [];
  let line = '';
  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (!line || ctx.measureText(candidate).width <= maxWidth) {
      line = candidate;
      continue;
    }
    lines.push(line);
    line = word;
  }
  if (line) lines.push(line);
  return lines;
}

function loadImage(src) {
  if (IMAGES.has(src)) return IMAGES.get(src);
  const image = new Image();
  image.decoding = 'async';
  if (src.startsWith('https://upload.wikimedia.org/')) image.crossOrigin = 'anonymous';
  image.onload = () => {
    CACHE.clear();
    window.dispatchEvent(new Event('ancestry-photo-loaded'));
  };
  image.src = src;
  IMAGES.set(src, image);
  return image;
}

function drawCover(ctx, image, x, y, w, h, crop) {
  const [left, top, width, height] = crop || [0, 0, 1, 1];
  const sourceWidth = image.naturalWidth * width;
  const sourceHeight = image.naturalHeight * height;
  const scale = Math.max(w / sourceWidth, h / sourceHeight);
  const sw = w / scale;
  const sh = h / scale;
  const sx = image.naturalWidth * left + (sourceWidth - sw) / 2;
  const sy = image.naturalHeight * top + Math.max(0, (sourceHeight - sh) * (crop ? .5 : .25));
  ctx.drawImage(image, sx, sy, sw, sh, x, y, w, h);
}
