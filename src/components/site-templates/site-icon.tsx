import {
  Aperture, Armchair, Briefcase, Building2, Cog, Film, Fuel, Gauge, Image, KeyRound, Lamp, Landmark, Mic, Ruler, Sofa, Ticket,
  Ambulance, Award, Baby, BedDouble, Bike, Bone, BookOpen, Brain, Brush, Cake, Calculator, CalendarDays, Camera, Car, Check,
  ChefHat, Clock, Coffee, Droplets, Dumbbell, Eye, Flame, Flower2, Gem, Gift, GraduationCap, Hammer, HeartPulse, House,
  IceCreamCone, Laptop, Leaf, Lightbulb, Luggage, Map, MapPin, MessageCircle, Microscope, Mountain, Music, Package,
  Paintbrush, PartyPopper, PenTool, Phone, Pill, Pizza, Plane, Salad, Scissors, ShieldCheck, Shirt, ShoppingBag, Smartphone,
  Snowflake, Soup, Sparkles, SprayCan, Star, Stethoscope, Store, Sun, Syringe, Tag, Timer, TreePalm, Trophy, Truck, Users,
  Utensils, Wine, Wrench, Zap, type LucideIcon,
} from "lucide-react";
import type { ArtIcon } from "@/lib/site-templates/types";

const ICONS: Record<ArtIcon, LucideIcon> = {
  dumbbell: Dumbbell, "heart-pulse": HeartPulse, flame: Flame, trophy: Trophy, bike: Bike, timer: Timer,
  utensils: Utensils, "chef-hat": ChefHat, coffee: Coffee, pizza: Pizza, soup: Soup, cake: Cake, salad: Salad, wine: Wine,
  "ice-cream": IceCreamCone, stethoscope: Stethoscope, pill: Pill, microscope: Microscope, baby: Baby, brain: Brain, eye: Eye,
  bone: Bone, syringe: Syringe, ambulance: Ambulance, scissors: Scissors, sparkles: Sparkles, flower: Flower2,
  droplets: Droplets, brush: Brush, gem: Gem, book: BookOpen, graduation: GraduationCap, calculator: Calculator,
  laptop: Laptop, pen: PenTool, lightbulb: Lightbulb, music: Music, bed: BedDouble, plane: Plane, mountain: Mountain,
  palm: TreePalm, luggage: Luggage, map: Map, camera: Camera, sun: Sun, "shopping-bag": ShoppingBag, shirt: Shirt,
  smartphone: Smartphone, tag: Tag, package: Package, gift: Gift, store: Store, truck: Truck, wrench: Wrench, zap: Zap,
  home: House, spray: SprayCan, snowflake: Snowflake, hammer: Hammer, paint: Paintbrush, shield: ShieldCheck, car: Car,
  users: Users, clock: Clock, leaf: Leaf, star: Star, calendar: CalendarDays, phone: Phone, message: MessageCircle,
  "map-pin": MapPin, check: Check, award: Award, party: PartyPopper,
  building: Building2, key: KeyRound, ruler: Ruler, landmark: Landmark, aperture: Aperture, film: Film, image: Image,
  gauge: Gauge, fuel: Fuel, cog: Cog, sofa: Sofa, lamp: Lamp, armchair: Armchair, ticket: Ticket, mic: Mic, briefcase: Briefcase,
};

export function SiteIcon({ name, className, strokeWidth }: { name: ArtIcon; className?: string; strokeWidth?: number }) {
  const Icon = ICONS[name] ?? Star;
  return <Icon className={className} strokeWidth={strokeWidth} aria-hidden />;
}

export function hasSiteIcon(name: string): name is ArtIcon {
  return Object.hasOwn(ICONS, name);
}
