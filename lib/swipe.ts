// Pure swipe classifier. Vertical movement, diagonal drags and short taps
// must never record a private legislative position.
export type SwipeAxis='pending'|'horizontal'|'vertical';
export type SwipePosition='SUPPORT'|'OPPOSE';
export function classifyAxis(dx:number,dy:number):SwipeAxis{
 const x=Math.abs(dx),y=Math.abs(dy);
 if(x<12&&y<12)return 'pending';
 return x>=Math.max(12,y*1.4)?'horizontal':y>=12?'vertical':'pending';
}
export function swipeThreshold(width:number):number{
 return Math.max(72,Math.min(140,(Number.isFinite(width)&&width>0?width:320)*.26));
}
export function resolveSwipe(dx:number,dy:number,width:number,axis:SwipeAxis):SwipePosition|null{
 if(axis!=='horizontal'||!Number.isFinite(dx)||!Number.isFinite(dy))return null;
 if(Math.abs(dx)<swipeThreshold(width)||Math.abs(dx)<Math.abs(dy)*1.5)return null;
 return dx>0?'SUPPORT':'OPPOSE';
}
export function swipeOffset(dx:number,width:number):number{
 const limit=Math.min(260,Math.max(72,width*.65));return Math.max(-limit,Math.min(limit,dx));
}
