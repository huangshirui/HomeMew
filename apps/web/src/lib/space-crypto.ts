import { useCallback, useEffect, useRef, useState } from 'react';
import { apiRequest } from './api-client';

export type CryptoContext={spaceId:string;modelKey:string;recordId:string;fieldKey:string};
export type FileContext={spaceId:string;fileId:string};
export type BrowserCryptoSdk={
  unlock(spaceId:string,password:string,config:unknown):Promise<void>;
  lockAll():void;
  isUnlocked(spaceId:string):boolean;
  encryptText(context:CryptoContext,text:string):Promise<string>;
  decryptText(context:CryptoContext,wire:string):Promise<string>;
  encryptFile(context:FileContext,bytes:Uint8Array):Promise<Uint8Array>;
  decryptFile(context:FileContext,bytes:Uint8Array,originalSize:number):Promise<Uint8Array>;
};
type SdkModule={createBrowserCryptoSdk():BrowserCryptoSdk};
const idleMs=5*60*1000;
const sdkAsset='/crypto/browser.mjs';
// Build generates these files from the pinned canonical LifeSpace SDK. The
// browser imports ONLY the same-origin generated asset, never a runtime CDN.
async function loadSdk():Promise<BrowserCryptoSdk>{
  const sdk=await import(/* @vite-ignore */ sdkAsset) as SdkModule;
  return sdk.createBrowserCryptoSdk();
}
export function useSpaceCrypto(spaceId:string,modelKey:string){
  const sdk=useRef<BrowserCryptoSdk|null>(null);
  const generation=useRef(0),lastUse=useRef(0);
  const [unlocked,setUnlocked]=useState(false),[unlocking,setUnlocking]=useState(false),[lockEpoch,setLockEpoch]=useState(0);
  const lock=useCallback(()=>{
    generation.current++;sdk.current?.lockAll();sdk.current=null;lastUse.current=0;
    setUnlocked(false);setUnlocking(false);setLockEpoch(v=>v+1);
  },[]);
  const touch=useCallback(()=>{if(sdk.current&&lastUse.current)lastUse.current=Date.now();},[]);
  const current=useCallback(()=>{
    if(!sdk.current||!sdk.current.isUnlocked(spaceId)||Date.now()-lastUse.current>=idleMs){
      lock();throw new Error('空间已锁定，请重新解锁');
    }
    touch();return sdk.current;
  },[spaceId,lock,touch]);
  const unlock=useCallback(async(password:string)=>{
    lock();const g=generation.current;setUnlocking(true);
    let instance:BrowserCryptoSdk|null=null;
    try{
      const config=await apiRequest<unknown>('/api/lifespace/core/v1/spaces/'+encodeURIComponent(spaceId)+'/encryption?modelKey='+encodeURIComponent(modelKey));
      if(!config)throw new Error('请先在 LifeSpace 账户中心为此空间启用客户端加密');
      if(g!==generation.current)throw new Error('解锁已取消');
      instance=await loadSdk();
      if(g!==generation.current){instance.lockAll();throw new Error('解锁已取消');}
      sdk.current=instance;
      await instance.unlock(spaceId,password,config);
      if(g!==generation.current){instance.lockAll();throw new Error('解锁已取消');}
      lastUse.current=Date.now();setUnlocked(true);
    }catch(e){instance?.lockAll();if(g===generation.current){sdk.current=null;setUnlocked(false);}throw e;}
    finally{if(g===generation.current)setUnlocking(false);}
  },[spaceId,modelKey,lock]);
  useEffect(()=>{
    const tick=()=>{if(lastUse.current&&Date.now()-lastUse.current>=idleMs)lock();};
    const activity=()=>{tick();touch();};
    const hidden=()=>{if(document.visibilityState==='hidden')lock();};
    const timer=window.setInterval(tick,1000);
    window.addEventListener('pagehide',lock);window.addEventListener('pointerdown',activity);window.addEventListener('keydown',activity);
    document.addEventListener('visibilitychange',hidden);
    return()=>{window.clearInterval(timer);window.removeEventListener('pagehide',lock);window.removeEventListener('pointerdown',activity);window.removeEventListener('keydown',activity);document.removeEventListener('visibilitychange',hidden);lock();};
  },[spaceId,modelKey,lock,touch]);
  return {unlocked,unlocking,unlock,lock,current,generation,lockEpoch};
}
