import { BarChart3, Fuel, Home, ReceiptIndianRupee, Warehouse, type LucideIcon } from 'lucide-react'

export interface NavItem {
  to: string
  label: string
  icon: LucideIcon
  end?: boolean
}

export const NAV_ITEMS: NavItem[] = [
  { to: '/', label: 'Home', icon: Home, end: true },
  { to: '/fuel', label: 'Fuel', icon: Fuel },
  { to: '/expenses', label: 'Expenses', icon: ReceiptIndianRupee },
  { to: '/analytics', label: 'Analytics', icon: BarChart3 },
  { to: '/garage', label: 'Garage', icon: Warehouse },
]
