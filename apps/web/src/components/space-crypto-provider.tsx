import { createContext, useContext, type ReactNode } from 'react';
import { useSpaceCryptoSession } from '../lib/space-crypto';
type Session=ReturnType<typeof useSpaceCryptoSession>;
const Context=createContext<Session|null>(null);
export function SpaceCryptoProvider({spaceId,children}:{spaceId:string;children:ReactNode}){
  const session=useSpaceCryptoSession(spaceId);
  return <Context.Provider value={session}>{children}</Context.Provider>;
}
export function useSpaceCrypto(){
  const session=useContext(Context);
  if(!session)throw new Error('SpaceCryptoProvider missing');
  return session;
}
