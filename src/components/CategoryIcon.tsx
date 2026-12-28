import {
  Car,
  Clapperboard,
  HeartPulse,
  MoreHorizontal,
  Plane,
  ReceiptText,
  ShoppingBag,
  ShoppingBasket,
  Utensils,
} from 'lucide-react'
import type { CategoryId } from '../types'

interface CategoryIconProps {
  category: CategoryId
  size?: number
  strokeWidth?: number
}

export function CategoryIcon({ category, size = 18, strokeWidth = 1.9 }: CategoryIconProps) {
  switch (category) {
    case 'food':
      return <Utensils size={size} strokeWidth={strokeWidth} />
    case 'groceries':
      return <ShoppingBasket size={size} strokeWidth={strokeWidth} />
    case 'transport':
      return <Car size={size} strokeWidth={strokeWidth} />
    case 'bills':
      return <ReceiptText size={size} strokeWidth={strokeWidth} />
    case 'shopping':
      return <ShoppingBag size={size} strokeWidth={strokeWidth} />
    case 'health':
      return <HeartPulse size={size} strokeWidth={strokeWidth} />
    case 'entertainment':
      return <Clapperboard size={size} strokeWidth={strokeWidth} />
    case 'travel':
      return <Plane size={size} strokeWidth={strokeWidth} />
    case 'other':
    default:
      return <MoreHorizontal size={size} strokeWidth={strokeWidth} />
  }
}
