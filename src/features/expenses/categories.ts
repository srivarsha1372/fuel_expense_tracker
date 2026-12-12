import {
  Car,
  CircleDot,
  Cog,
  Droplets,
  FileBadge,
  MoreHorizontal,
  Package,
  ShieldCheck,
  Sparkles,
  Wrench,
  type LucideIcon,
} from 'lucide-react'
import type { ExpenseCategory } from '@/types/domain'

export const CATEGORY_META: Record<ExpenseCategory, { label: string; icon: LucideIcon }> = {
  service: { label: 'Service', icon: Wrench },
  repair: { label: 'Repair', icon: Cog },
  parts: { label: 'Parts', icon: Package },
  tyres: { label: 'Tyres', icon: CircleDot },
  insurance: { label: 'Insurance', icon: ShieldCheck },
  registration: { label: 'RTO & PUC', icon: FileBadge },
  accessories: { label: 'Accessories', icon: Sparkles },
  parking_toll: { label: 'Parking & toll', icon: Car },
  washing: { label: 'Washing', icon: Droplets },
  other: { label: 'Other', icon: MoreHorizontal },
}
