
import assert from 'node:assert/strict';
import test from 'node:test';
import {compressBrowserPhoto, compressFieldPhoto, compressSitePhoto, encodePhotoCanvas, isHeifPhoto} from '../services/photoImage.ts';

test('Canvas encoding rejects substituted formats, empty results and encoder errors', async () => {
  const stub = (toBlob: HTMLCanvasElement['toBlob']) => ({toBlob}) as HTMLCanvasElement;
  for (const blob of [null, new Blob(['png'], {type:'image/png'}), new Blob([], {type:'image/webp'})]) {
    assert.equal(await encodePhotoCanvas(stub(cb => cb(blob)), 'image/webp', .85), null);
  }
  assert.equal(await encodePhotoCanvas(stub(() => { throw Error('unsupported'); }), 'image/webp', .85), null);
  const jpeg = new Blob(['jpeg'], {type:'image/jpeg'});
  assert.equal(await encodePhotoCanvas(stub(cb => cb(jpeg)), 'image/jpeg', .85), jpeg);
});

test('HEIC bitmap failure and WebP substitution fall back to native image decoding and bounded JPEG', async t => {
  const calls: {type:string; quality:number; width:number; height:number}[] = [];
  const fakeCanvas = {
    width:0, height:0,
    getContext:() => ({fillStyle:'',fillRect(){},drawImage(){}}),
    toBlob(callback: BlobCallback, type: string, quality: number) {
      calls.push({type,quality,width:this.width,height:this.height});
      const length = quality === .85 ? 512001 : 30;
      callback(type === 'image/webp' ? new Blob(['png'], {type:'image/png'}) : new Blob([new Uint8Array(length)],{type}));
    },
  };
  class NativeImage {
    naturalWidth=2000;
    naturalHeight=4000;
    onload?: () => void;
    set src(_url: string) {queueMicrotask(() => this.onload?.());}
  }
  for (const [key,value] of Object.entries({Image:NativeImage,createImageBitmap:() => {throw Error('decoder unavailable');},document:{createElement:() => fakeCanvas}})) {
    const before=Object.getOwnPropertyDescriptor(globalThis,key);
    Object.defineProperty(globalThis,key,{value,configurable:true,writable:true});
    t.after(() => {if(before)Object.defineProperty(globalThis,key,before);else Reflect.deleteProperty(globalThis,key);});
  }
  const file=new File(['photo'],'camera.HEIC');
  assert.ok(isHeifPhoto(file));
  const result=await compressBrowserPhoto(file,{types:['image/webp','image/jpeg'],sizes:[1600,1280],qualities:[.85,.7],maxBytes:512000});
  assert.deepEqual({type:result.blob.type,size:result.blob.size,width:result.width,height:result.height},{type:'image/jpeg',size:30,width:800,height:1600});
  assert.deepEqual(calls.map(x => [x.type,x.quality]),[['image/webp',.85],['image/jpeg',.85],['image/jpeg',.7]]);
  assert.equal(fakeCanvas.width,0);
});

test('field photos use 1280px and adaptive target while docking retains its existing budget',async t=>{
 const qualities:{type:string;width:number;quality:number}[]=[];
 const canvas={width:0,height:0,
  getContext:()=>({fillStyle:'',fillRect(){},drawImage(){}}),
  toBlob(callback:BlobCallback,type:string,quality:number){
    qualities.push({type,width:this.width,quality});
    const size=quality>.8?190*1024:110*1024;
    callback(new Blob([new Uint8Array(size)],{type}));
  },
 };
 for(const [key,value] of Object.entries({
  createImageBitmap:async()=>({width:2560,height:1280,close(){}}),
  document:{createElement:()=>canvas},
 })){
  const before=Object.getOwnPropertyDescriptor(globalThis,key);
  Object.defineProperty(globalThis,key,{value,configurable:true,writable:true});
  t.after(()=>{if(before)Object.defineProperty(globalThis,key,before);else Reflect.deleteProperty(globalThis,key);});
 }
 const file=new File(['photo'],'camera.jpg',{type:'image/jpeg'});
 const field=await compressFieldPhoto(file);
 assert.equal(field.width,1280);assert.equal(field.height,640);assert.equal(field.blob.size,110*1024);
 assert.deepEqual(qualities.map(({width,quality})=>[width,quality]),[[1280,.86],[1280,.78]]);
 const site=await compressSitePhoto(file);
 assert.equal(site.width,1600);assert.equal(site.blob.size,190*1024);
});
