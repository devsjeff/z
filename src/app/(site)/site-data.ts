import {
  Briefcase,
  Building2,
  Camera,
  Car,
  ChefHat,
  Dumbbell,
  GraduationCap,
  Hotel,
  type LucideIcon,
  PartyPopper,
  Scissors,
  Sofa,
  Stethoscope,
  Store,
  UtensilsCrossed,
  Wrench,
  CakeSlice,
  Gem,
  Landmark,
  Shirt,
  Sprout,
} from "lucide-react";
import type { BusinessCategory } from "@/lib/domain/page-templates";

/** Icons for business categories on the public site. Text content lives in content.ts. */
export const CATEGORY_ICON: Partial<Record<BusinessCategory, LucideIcon>> & Record<string, LucideIcon | undefined> = {
  gym_fitness: Dumbbell,
  restaurant: UtensilsCrossed,
  hospital_clinic: Stethoscope,
  catering: ChefHat,
  salon_spa: Scissors,
  coaching_education: GraduationCap,
  hotel_travel: Hotel,
  retail_shop: Store,
  home_services: Wrench,
  real_estate: Building2,
  photography: Camera,
  automobile: Car,
  interior_design: Sofa,
  event_planner: PartyPopper,
  jewellery_shop: Gem,
  sweets_bakery: CakeSlice,
  boutique_tailor: Shirt,
  agri_store: Sprout,
  banquet_hall: Landmark,
};

export function categoryIcon(category: string): LucideIcon {
  return CATEGORY_ICON[category] ?? Briefcase;
}
