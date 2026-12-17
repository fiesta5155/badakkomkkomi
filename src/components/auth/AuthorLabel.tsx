import { useContext } from 'react';
import { FirebaseAuthContext } from '../../hooks/useFirebaseAuth';
import { isOfficeId, offices } from '../../config/offices';

export function AuthorLabel({name, officeId, uid}:{name:string; officeId?:string; uid?:string}) {
  // The authenticated profile is already loaded once by the account provider.
  const profile = useContext(FirebaseAuthContext)?.profile;
  const current = uid && profile?.uid === uid ? profile : undefined;
  const displayOffice = current?.officeId ?? officeId;
  const office = isOfficeId(displayOffice) ? offices[displayOffice] : undefined;
  return <span className="inline-flex max-w-full flex-wrap items-center gap-x-1.5 gap-y-0.5">
    {office && <span className="rounded bg-sky-100 px-1.5 py-0.5 text-[10px] font-semibold text-[#003360]" title={office.name}>{office.short}</span>}
    <span className="min-w-0 [overflow-wrap:anywhere]">{current?.realName ?? name}</span>
  </span>;
}
