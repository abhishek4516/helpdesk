import {
  LayoutGrid, Ticket, Users, Building2, Forward, ArrowRightLeft,
  LogOut, Search, Bell, Settings, HelpCircle, Menu, Sun, Moon,
  X, Check, Plus, ChevronRight, ArrowRight, Clock, TrendingUp,
  CheckCircle2, Activity, List, Calendar, ArrowLeft, User,
  type LucideIcon,
} from "lucide-react";

const map = {
  grid: LayoutGrid,
  ticket: Ticket,
  users: Users,
  building: Building2,
  forward: Forward,
  transfer: ArrowRightLeft,
  logout: LogOut,
  search: Search,
  bell: Bell,
  settings: Settings,
  help: HelpCircle,
  menu: Menu,
  sun: Sun,
  moon: Moon,
  close: X,
  check: Check,
  plus: Plus,
  chevron: ChevronRight,
  arrow: ArrowRight,
  clock: Clock,
  trend: TrendingUp,
  checkCircle: CheckCircle2,
  activity: Activity,
  list: List,
  calendar: Calendar,
  back: ArrowLeft,
  user: User,
} satisfies Record<string, LucideIcon>;

export type IconName = keyof typeof map;

export function Icon({
  name,
  size = 20,
  className,
  strokeWidth = 1.5,
}: {
  name: IconName;
  size?: number;
  className?: string;
  strokeWidth?: number;
}) {
  const C = map[name];
  return <C size={size} strokeWidth={strokeWidth} className={className} aria-hidden />;
}