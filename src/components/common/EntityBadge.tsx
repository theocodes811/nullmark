import {
  CreditCard,
  FileBadge,
  Fingerprint,
  Globe,
  KeyRound,
  Mail,
  Phone,
} from 'lucide-react';
import type { EntityType } from '../../engine/entityTypes';
import { ENTITY_UI_META } from '../../utils/entityMetadata';

export function EntityIcon({
  type,
  size = 13,
}: {
  type: EntityType;
  size?: number;
}) {
  switch (type) {
    case 'EMAIL':
      return <Mail size={size} aria-hidden="true" />;
    case 'PHONE':
      return <Phone size={size} aria-hidden="true" />;
    case 'IP_ADDRESS':
      return <Globe size={size} aria-hidden="true" />;
    case 'PAN':
      return <FileBadge size={size} aria-hidden="true" />;
    case 'AADHAAR':
      return <Fingerprint size={size} aria-hidden="true" />;
    case 'CREDIT_CARD':
      return <CreditCard size={size} aria-hidden="true" />;
    case 'SECRET':
      return <KeyRound size={size} aria-hidden="true" />;
  }
}

export function EntityBadge({
  type,
  showLabel = true,
}: {
  type: EntityType;
  showLabel?: boolean;
}) {
  const meta = ENTITY_UI_META[type];
  return (
    <span
      className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[11px] font-medium border whitespace-nowrap"
      style={{
        backgroundColor: meta.bgTint,
        borderColor: meta.borderColor,
        color: meta.colorHex,
      }}
    >
      <EntityIcon type={type} size={11} />
      <span>{showLabel ? meta.label : meta.shortTag}</span>
    </span>
  );
}
