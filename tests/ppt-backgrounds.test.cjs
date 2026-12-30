const test=require('node:test');
const assert=require('node:assert/strict');
require('../ppt-legacy.js');
require('../visual-group.js');
require('../pptx-layout.js');
const P='http://schemas.openxmlformats.org/presentationml/2006/main';
const A='http://schemas.openxmlformats.org/drawingml/2006/main';
const R='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
class Element{
 constructor(ns,name,attrs={},children=[]){this.namespaceURI=ns;this.localName=name;this.attrs=attrs;this.children=children;}
 getAttribute(k){return this.attrs[k]??null;}
 getAttributeNS(ns,k){return this.attrs[ns+'|'+k]??null;}
 getElementsByTagNameNS(ns,k){return this.children.flatMap(c=>[...(c.namespaceURI===ns&&c.localName===k?[c]:[]),...c.getElementsByTagNameNS(ns,k)]);}
}
const e=(ns,n,a,c)=>new Element(ns,n,a,c);
function transform(x,y,w,h,extra={}){return e(A,'xfrm',extra,[e(A,'off',{x:String(x),y:String(y)}),e(A,'ext',{cx:String(w),cy:String(h)})]);}
function pic(id,x,y,w,h,ext=[]){
 return e(P,'pic',{},[e(P,'blipFill',{},[e(A,'blip',{[R+'|embed']:id},ext)]),e(P,'spPr',{},[transform(x,y,w,h)])]);
}
function slide(shapes){
 const tree=e(P,'spTree',{},shapes),doc=e(P,'sld',{},[tree]);
 const rel=new Map([['bg','../media/bg.png'],['product','../media/product.png'],['small','../media/small.jpg']]);
 const media=new Map(['bg.png','product.png','small.jpg'].map(n=>['ppt/media/'+n,{}]));
 return SableVisualGroup.visibleSlide(doc,rel,media,{w:1000,h:600});
}
test('full-slide PNG without preset geometry or with blip effects is never a product',()=>{
 const s=slide([pic('bg',10,6,980,588,[e(A,'alphaModFix',{amt:'80000'})]),pic('product',600,50,250,450)]);
 assert.equal(s.hasBackdrop,true);assert.deepEqual(s.paths,['ppt/media/product.png']);
 assert(s.backgrounds.has('ppt/media/bg.png'));assert.deepEqual(s.placements.map(p=>p.path),s.paths);
});
test('background inside a scaled group is excluded',()=>{
 const xf=e(A,'xfrm',{},[e(A,'off',{x:'0',y:'0'}),e(A,'ext',{cx:'1000',cy:'600'}),e(A,'chOff',{x:'0',y:'0'}),e(A,'chExt',{cx:'500',cy:'300'})]);
 const group=e(P,'grpSp',{},[e(P,'grpSpPr',{},[xf]),pic('bg',0,0,500,300)]);
 const s=slide([group,pic('product',100,100,200,300)]);
 assert.deepEqual(s.paths,['ppt/media/product.png']);assert(s.backgrounds.has('ppt/media/bg.png'));
});
test('a slide containing only a background yields no product',()=>{
 const s=slide([pic('bg',0,0,1000,600)]);assert.deepEqual(s.paths,[]);assert.equal(s.placements,null);
});
test('small products and rotated bounding boxes are not backgrounds',()=>{
 assert.equal(SableVisualGroup.frameCoversSlide([200,0,0,400,700,10],{w:1000,h:600}),false);
 assert.equal(SableVisualGroup.frameCoversSlide([707,707,-424,424,358.5,-265.5],{w:1000,h:600}),false);
 assert.equal(SableVisualGroup.frameCoversSlide([-1000,0,0,-600,1000,600],{w:1000,h:600}),true);
});
test('binary PPT uses the same full-frame rule regardless of image encoding',()=>{
 assert.equal(SableLegacyPpt.fullFrame([10,6,990,594],[1000,600]),true);
 assert.equal(SableLegacyPpt.fullFrame([600,0,900,500],[1000,600]),false);
 assert.equal(SableLegacyPpt.fullFrame([0,0,1000,600],[1000,600],180*65536),true);
});

test('a later full-slide translucent layer hides old product candidates and placements',()=>{
 const s=slide([pic('small',400,40,400,500),pic('bg',0,0,1000,600,[e(A,'alphaModFix',{amt:'75000'})]),pic('product',600,50,250,450)]);
 assert.deepEqual(s.paths,['ppt/media/product.png']);
 assert.deepEqual(s.placements.map(p=>p.path),['ppt/media/product.png']);
});
test('a later full-slide PNG inside a group also cuts off older artwork',()=>{
 const xf=e(A,'xfrm',{},[e(A,'off',{x:'0',y:'0'}),e(A,'ext',{cx:'1000',cy:'600'}),e(A,'chOff',{x:'0',y:'0'}),e(A,'chExt',{cx:'500',cy:'300'})]);
 const group=e(P,'grpSp',{},[e(P,'grpSpPr',{},[xf]),pic('bg',0,0,500,300),pic('product',300,25,125,225)]);
 const s=slide([pic('small',400,40,400,500),group]);
 assert.deepEqual(s.paths,['ppt/media/product.png']);
 assert.deepEqual(s.placements.map(p=>p.path),s.paths);
});
