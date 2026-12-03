import { useEffect } from 'react';
import { useBlocker } from 'react-router-dom';
import { confirmContentLeave, hasPendingContent } from '../lib/content-pending';

/** Single app-wide blocker; each Content instance owns its pending registration. */
export function ContentNavigationGuard(){
  const blocker=useBlocker(()=>hasPendingContent());
  useEffect(()=>{
    if(blocker.state!=='blocked')return;
    if(confirmContentLeave())blocker.proceed();else blocker.reset();
  },[blocker]);
  return null;
}
