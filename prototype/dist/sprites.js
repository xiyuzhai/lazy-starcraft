// Animation registration uses one scale and one ground baseline per direction.
// Cropping/resizing each frame independently makes feet and torsos jitter.
export class SpriteAtlas {
  constructor(image,columns,rows,{ground=true,deathColumn=-1}={}){
    this.image=image;this.columns=columns;this.rows=rows;this.cw=image.width/columns;this.ch=image.height/rows;this.ground=ground;this.frames=[];this.anchors=[];
    const heights=[];
    for(let row=0;row<rows;row++){
      const baselines=[];let anchor=this.cw/2;
      for(let col=0;col<columns;col++){
        const canvas=document.createElement('canvas');canvas.width=Math.floor(this.cw);canvas.height=Math.floor(this.ch);const c=canvas.getContext('2d',{willReadFrequently:true});
        c.drawImage(image,col*this.cw,row*this.ch,this.cw,this.ch,0,0,canvas.width,canvas.height);
        const {data}=c.getImageData(0,0,canvas.width,canvas.height);let x0=canvas.width,x1=0,y0=canvas.height,y1=0;
        for(let y=0;y<canvas.height;y++)for(let x=0;x<canvas.width;x++)if(data[(y*canvas.width+x)*4+3]>220){x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);}
        if(x0>x1){x0=0;x1=canvas.width;y0=0;y1=canvas.height;}
        if(col!==deathColumn){baselines.push(y1);heights.push(y1-y0);}
        if(col===0){let sum=0,count=0;for(let y=y0;y<y0+(y1-y0)*.3;y++)for(let x=x0;x<=x1;x++)if(data[(y*canvas.width+x)*4+3]>220){sum+=x;count++;}if(count)anchor=sum/count;}
        this.frames.push({canvas,x0,x1,y0,y1});
      }
      baselines.sort((a,b)=>a-b);this.anchors.push({x:anchor,y:baselines[Math.floor(baselines.length/2)]});
    }
    heights.sort((a,b)=>a-b);this.height=heights[Math.floor(heights.length/2)]||this.ch;
  }
  draw(c,row,col,x,y,height,alpha=1){
    const f=this.frames[row*this.columns+col],a=this.anchors[row],scale=height/this.height;c.save();c.globalAlpha*=alpha;
    c.drawImage(f.canvas,x-a.x*scale,y-a.y*scale,f.canvas.width*scale,f.canvas.height*scale);c.restore();
  }
  effect(c,row,col,x,y,size,angle=0,alpha=1){
    const f=this.frames[row*this.columns+col];c.save();c.translate(x,y);c.rotate(angle);c.globalAlpha*=alpha;
    // All FX frames share the same cell footprint, preserving expansion over time.
    c.drawImage(f.canvas,-size/2,-size/2,size,size);c.restore();
  }
}
